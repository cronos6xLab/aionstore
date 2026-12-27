import Stripe from 'stripe';
import firebaseConfig from '../../firebase-applet-config.json' with { type: 'json' };
import {
  DEFAULT_BODY_CARE,
  DEFAULT_BOTTLES,
  DEFAULT_PROMO_CODES,
  DEFAULT_STORE_CONFIG,
} from '../data/defaults.ts';
import {
  calculateCartTotals,
  calculatePackageTotal,
  generateOrderFolio,
  getUnitBasePrice,
  sanitizeDocId,
} from '../lib/pricing.ts';
import type {
  BodyCareProduct,
  BottleModel,
  BottleSize,
  CartItem,
  ConcentrationKey,
  CustomerCheckoutInput,
  PaymentStatus,
  PromoCode,
  ShippingAddress,
  StoreConfig,
} from '../types.ts';
import { deriveCollaboratorChannelId } from './collaboratorCore.ts';
import { syncStripePaymentToFirestore } from './firestoreAdminSync.ts';
import { checkRateLimit } from './rateLimit.ts';
import { recordServerTelemetry } from './telemetryCore.ts';
import {
  sendTelegramOrderCreatedNotification,
  sendTelegramPaymentStatusNotification,
} from './telegramCore.ts';

const VALID_SIZES = new Set<BottleSize>(['30ml', '100ml']);
const VALID_CONCS = new Set<ConcentrationKey>(['edp', '33', '42', '50']);
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const POSTAL_REGEX = /^[0-9]{5}$/;
const SESSION_ID_REGEX = /^cs_(test|live)_[a-zA-Z0-9]{10,160}$/;
const HOST_REGEX = /^[a-zA-Z0-9.-]+(:[0-9]{1,5})?$/;

export function getStripeMode(): 'test' | 'live' | 'unconfigured' {
  const key = (process.env.STRIPE_SECRET_KEY || '').trim();
  if (key.startsWith('sk_live_') || key.startsWith('rk_live_')) return 'live';
  if (key.startsWith('sk_test_') || key.startsWith('rk_test_')) return 'test';
  return 'unconfigured';
}

export function getStripeClient(): Stripe | null {
  const key = (process.env.STRIPE_SECRET_KEY || '').trim();
  if (
    !key ||
    (!key.startsWith('sk_test_') &&
      !key.startsWith('sk_live_') &&
      !key.startsWith('rk_test_') &&
      !key.startsWith('rk_live_'))
  ) {
    return null;
  }
  return new Stripe(key);
}

interface FirestoreValue {
  stringValue?: string;
  integerValue?: string;
  doubleValue?: number;
  booleanValue?: boolean;
  arrayValue?: { values?: FirestoreValue[] };
  mapValue?: { fields?: Record<string, FirestoreValue> };
}

function decodeFirestoreValue(val: FirestoreValue | undefined): unknown {
  if (!val) return undefined;
  if ('stringValue' in val) return val.stringValue;
  if ('booleanValue' in val) return val.booleanValue;
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('integerValue' in val) return Number(val.integerValue);
  if ('arrayValue' in val) {
    return (val.arrayValue?.values || []).map((v) => decodeFirestoreValue(v));
  }
  if ('mapValue' in val) {
    const out: Record<string, unknown> = {};
    const fields = val.mapValue?.fields || {};
    for (const [k, v] of Object.entries(fields)) {
      out[k] = decodeFirestoreValue(v);
    }
    return out;
  }
  return undefined;
}

function decodeFirestoreDoc(docObj: {
  name?: string;
  fields?: Record<string, FirestoreValue>;
}): Record<string, unknown> {
  const id = docObj.name ? docObj.name.split('/').pop() || '' : '';
  const out: Record<string, unknown> = { id };
  for (const [k, v] of Object.entries(docObj.fields || {})) {
    out[k] = decodeFirestoreValue(v);
  }
  return out;
}

interface FirestoreDoc {
  name?: string;
  fields?: Record<string, FirestoreValue>;
}

async function fetchFirestoreJson(relativePath: string): Promise<unknown | null> {
  const projectId = firebaseConfig.projectId;
  const dbId = firebaseConfig.firestoreDatabaseId || '(default)';
  const apiKey = firebaseConfig.apiKey;
  if (!projectId || !apiKey) return null;

  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/${encodeURIComponent(dbId)}/documents/${relativePath}?key=${encodeURIComponent(
    apiKey
  )}`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 6000);
  try {
    const resp = await fetch(url, { signal: controller.signal });
    if (!resp.ok) return null;
    return await resp.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

async function fetchFirestoreCollection(
  collectionId: 'bottles' | 'bodyCare'
): Promise<FirestoreDoc[] | null> {
  const projectId = firebaseConfig.projectId;
  const dbId = firebaseConfig.firestoreDatabaseId || '(default)';
  const apiKey = firebaseConfig.apiKey;
  if (!projectId || !apiKey) return null;

  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/${encodeURIComponent(dbId)}/documents:runQuery?key=${encodeURIComponent(apiKey)}`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 6000);
  try {
    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId }],
        },
      }),
      signal: controller.signal,
    });
    if (!resp.ok) return null;
    const rows = (await resp.json()) as Array<{ document?: FirestoreDoc }>;
    if (!Array.isArray(rows)) return null;
    return rows
      .map((row) => row?.document)
      .filter((doc): doc is FirestoreDoc => Boolean(doc && doc.fields));
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

async function fetchSinglePromoCode(cleanCode: string): Promise<PromoCode | null> {
  const docId = sanitizeDocId(cleanCode);
  const raw = await fetchFirestoreJson(`promoCodes/${encodeURIComponent(docId)}`);
  if (raw && typeof raw === 'object' && 'fields' in raw) {
    const decoded = decodeFirestoreDoc(raw as FirestoreDoc) as unknown as PromoCode;
    if (decoded && typeof decoded.code === 'string' && typeof decoded.discount === 'number') {
      return decoded;
    }
  }
  return null;
}

async function loadAuthoritativeCatalog(): Promise<{
  config: StoreConfig;
  bottles: BottleModel[];
  bodyCare: BodyCareProduct[];
  catalogSeeded: boolean;
}> {
  const [cfgDoc, bottlesDocs, bodyCareDocs] = await Promise.all([
    fetchFirestoreJson('storeConfig/main'),
    fetchFirestoreCollection('bottles'),
    fetchFirestoreCollection('bodyCare'),
  ]);

  let catalogSeeded = false;
  let config: StoreConfig = DEFAULT_STORE_CONFIG;
  if (cfgDoc && typeof cfgDoc === 'object' && 'fields' in cfgDoc) {
    catalogSeeded = true;
    const parsed = decodeFirestoreDoc(cfgDoc as FirestoreDoc) as Partial<StoreConfig>;
    config = {
      ...DEFAULT_STORE_CONFIG,
      ...parsed,
      concPrices: {
        '30ml': {
          ...DEFAULT_STORE_CONFIG.concPrices['30ml'],
          ...(parsed.concPrices?.['30ml'] ?? {}),
        },
        '100ml': {
          ...DEFAULT_STORE_CONFIG.concPrices['100ml'],
          ...(parsed.concPrices?.['100ml'] ?? {}),
        },
      },
      packages: {
        '30ml': {
          ...DEFAULT_STORE_CONFIG.packages['30ml'],
          ...(parsed.packages?.['30ml'] ?? {}),
        },
        '100ml': {
          ...DEFAULT_STORE_CONFIG.packages['100ml'],
          ...(parsed.packages?.['100ml'] ?? {}),
        },
      },
    };
  }

  let bottles: BottleModel[] = DEFAULT_BOTTLES;
  if (bottlesDocs && bottlesDocs.length > 0) {
    bottles = bottlesDocs.map((d) => decodeFirestoreDoc(d) as unknown as BottleModel);
  }

  let bodyCare: BodyCareProduct[] = DEFAULT_BODY_CARE;
  if (bodyCareDocs && bodyCareDocs.length > 0) {
    bodyCare = bodyCareDocs.map((d) => decodeFirestoreDoc(d) as unknown as BodyCareProduct);
  }

  return { config, bottles, bodyCare, catalogSeeded };
}

function validateCustomerInput(
  raw: unknown
): { ok: true; data: CustomerCheckoutInput } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'Datos de envío incompletos.' };
  }
  const obj = raw as Record<string, unknown>;
  const customerName = String(obj.customerName ?? '').trim().slice(0, 120);
  const customerEmail = String(obj.customerEmail ?? '').trim().toLowerCase().slice(0, 160);
  const customerPhone = String(obj.customerPhone ?? '').trim().slice(0, 30);
  const customerNotes = String(obj.customerNotes ?? '').trim().slice(0, 500);

  if (customerName.length < 3) {
    return { ok: false, error: 'Ingresa tu nombre completo.' };
  }
  if (!EMAIL_REGEX.test(customerEmail)) {
    return { ok: false, error: 'Ingresa un correo electrónico válido.' };
  }
  if (customerPhone.replace(/[^0-9]/g, '').length < 10) {
    return { ok: false, error: 'Ingresa un teléfono de 10 dígitos para entrega y notificaciones.' };
  }

  const rawAddr = obj.shippingAddress;
  if (!rawAddr || typeof rawAddr !== 'object') {
    return { ok: false, error: 'Completa tu dirección de envío.' };
  }
  const addrObj = rawAddr as Record<string, unknown>;
  const shippingAddress: ShippingAddress = {
    street: String(addrObj.street ?? '').trim().slice(0, 160),
    exteriorNumber: String(addrObj.exteriorNumber ?? '').trim().slice(0, 30),
    interiorNumber: String(addrObj.interiorNumber ?? '').trim().slice(0, 30),
    neighborhood: String(addrObj.neighborhood ?? '').trim().slice(0, 120),
    postalCode: String(addrObj.postalCode ?? '').replace(/[^0-9]/g, '').slice(0, 5),
    city: String(addrObj.city ?? '').trim().slice(0, 100),
    state: String(addrObj.state ?? '').trim().slice(0, 60),
    references: String(addrObj.references ?? '').trim().slice(0, 300),
  };

  if (shippingAddress.street.length < 2) return { ok: false, error: 'Ingresa el nombre de la calle.' };
  if (shippingAddress.exteriorNumber.length < 1) return { ok: false, error: 'Ingresa el número exterior.' };
  if (shippingAddress.neighborhood.length < 2) return { ok: false, error: 'Ingresa la colonia.' };
  if (!POSTAL_REGEX.test(shippingAddress.postalCode)) {
    return { ok: false, error: 'El código postal debe tener exactamente 5 dígitos.' };
  }
  if (shippingAddress.city.length < 2) return { ok: false, error: 'Ingresa tu ciudad o municipio.' };
  if (shippingAddress.state.length < 2) return { ok: false, error: 'Selecciona tu estado.' };
  if (shippingAddress.references.length < 3) {
    return { ok: false, error: 'Agrega referencias de entrega (ej. color de fachada, entre calles).' };
  }

  const numPart = shippingAddress.interiorNumber
    ? `#${shippingAddress.exteriorNumber} Int. ${shippingAddress.interiorNumber}`
    : `#${shippingAddress.exteriorNumber}`;
  const customerAddress =
    `${shippingAddress.street} ${numPart}, Col. ${shippingAddress.neighborhood}, C.P. ${shippingAddress.postalCode}, ${shippingAddress.city}, ${shippingAddress.state} (Ref: ${shippingAddress.references})`.slice(
      0,
      500
    );

  return {
    ok: true,
    data: {
      customerName,
      customerEmail,
      customerPhone,
      customerAddress,
      shippingAddress,
      customerNotes,
    },
  };
}

function recalculateVerifiedItems(
  rawItems: unknown,
  catalog: {
    config: StoreConfig;
    bottles: BottleModel[];
    bodyCare: BodyCareProduct[];
  }
): { ok: true; items: CartItem[] } | { ok: false; error: string } {
  if (!Array.isArray(rawItems) || rawItems.length === 0 || rawItems.length > 50) {
    return { ok: false, error: 'Tu carrito está vacío o excede el límite permitido.' };
  }

  const verified: CartItem[] = [];

  for (const raw of rawItems) {
    if (!raw || typeof raw !== 'object') {
      return { ok: false, error: 'Artículo inválido en el carrito.' };
    }
    const item = raw as Record<string, unknown>;
    const type = item.type;

    if (type === 'individual') {
      const size = item.size as BottleSize;
      const conc = item.concentrationKey as ConcentrationKey;
      const qty = Math.floor(Number(item.quantity));
      if (!VALID_SIZES.has(size) || !VALID_CONCS.has(conc) || !Number.isFinite(qty) || qty < 1 || qty > 50) {
        return { ok: false, error: 'Configuración de perfume inválida.' };
      }
      const bottle = catalog.bottles.find((b) => b.id === String(item.modelId || '') && b.size === size);
      const baseUnit = getUnitBasePrice(catalog.config, size, conc, bottle);
      const withFeromonas = Boolean(item.withFeromonas);
      const unitPrice = Number(
        (withFeromonas ? baseUnit * (1 + catalog.config.feromonasRate) : baseUnit).toFixed(2)
      );
      const total = Number((unitPrice * qty).toFixed(2));
      if (total <= 0) return { ok: false, error: 'Precio inválido para el perfume seleccionado.' };

      verified.push({
        id: String(item.id || `ind_${verified.length}`).slice(0, 80),
        type: 'individual',
        size,
        modelId: bottle?.id || String(item.modelId || '').slice(0, 80),
        modelName: (bottle?.name || String(item.modelName || 'Frasco Aion')).slice(0, 100),
        modelImage: String(bottle?.image || item.modelImage || '').slice(0, 2000),
        concentrationKey: conc,
        concentrationLabel: String(item.concentrationLabel || conc).slice(0, 60),
        aromaCodigo: String(item.aromaCodigo || '').trim().slice(0, 40),
        aromaNombre: String(item.aromaNombre || 'Fragancia Aion').trim().slice(0, 160),
        aromaBrand: String(item.aromaBrand || '').trim().slice(0, 100),
        withFeromonas,
        quantity: qty,
        unitPrice,
        total,
      });
    } else if (type === 'promo') {
      const volume = item.volume as BottleSize;
      const conc = item.concentrationKey as ConcentrationKey;
      if (!VALID_SIZES.has(volume) || !VALID_CONCS.has(conc)) {
        return { ok: false, error: 'Configuración de paquete inválida.' };
      }
      const pkgRule = catalog.config.packages[volume];
      if (!pkgRule || !pkgRule.active) {
        return { ok: false, error: `El paquete para ${volume} no está disponible.` };
      }
      const rawAromas = Array.isArray(item.aromas) ? item.aromas : [];
      const aromas = rawAromas.slice(0, 20).map((a) => {
        const ao = (a && typeof a === 'object' ? a : {}) as Record<string, unknown>;
        return {
          codigo: String(ao.codigo || '').trim().slice(0, 40),
          nombre: String(ao.nombre || '').trim().slice(0, 160),
          brand: String(ao.brand || '').trim().slice(0, 100),
          quantity: Math.max(1, Math.min(20, Math.floor(Number(ao.quantity) || 1))),
          withFeromonas: Boolean(ao.withFeromonas),
        };
      });
      const totalUnits = aromas.reduce((s, a) => s + a.quantity, 0);
      if (totalUnits !== pkgRule.required) {
        return { ok: false, error: `El paquete requiere exactamente ${pkgRule.required} aromas.` };
      }
      const bottle = catalog.bottles.find((b) => b.id === String(item.modelId || '') && b.size === volume);
      const basePrice = getUnitBasePrice(catalog.config, volume, conc, bottle);
      const total = Number(
        calculatePackageTotal(basePrice, pkgRule.payFor, catalog.config.feromonasRate, aromas).toFixed(2)
      );
      if (total <= 0) return { ok: false, error: 'Precio inválido para el paquete seleccionado.' };

      verified.push({
        id: String(item.id || `promo_${verified.length}`).slice(0, 80),
        type: 'promo',
        volume,
        modelId: bottle?.id || String(item.modelId || '').slice(0, 80),
        modelName: (bottle?.name || String(item.modelName || 'Frasco Aion')).slice(0, 100),
        modelImage: String(bottle?.image || item.modelImage || '').slice(0, 2000),
        concentrationKey: conc,
        concentrationLabel: String(item.concentrationLabel || conc).slice(0, 60),
        required: pkgRule.required,
        payFor: pkgRule.payFor,
        basePrice,
        aromas,
        total,
      });
    } else if (type === 'bodycare') {
      const qty = Math.floor(Number(item.quantity));
      if (!Number.isFinite(qty) || qty < 1 || qty > 50) {
        return { ok: false, error: 'Cantidad inválida en cuidado corporal.' };
      }
      const product = catalog.bodyCare.find((p) => p.id === String(item.productId || ''));
      if (!product || !product.active) {
        return { ok: false, error: 'Producto de cuidado corporal no disponible.' };
      }
      const unitPrice = Number(product.price.toFixed(2));
      const total = Number((unitPrice * qty).toFixed(2));
      if (total <= 0) return { ok: false, error: 'Precio inválido para producto corporal.' };

      verified.push({
        id: String(item.id || `bc_${verified.length}`).slice(0, 80),
        type: 'bodycare',
        productId: product.id,
        productName: product.name.slice(0, 120),
        productImage: product.image.slice(0, 2000),
        aromaCodigo: String(item.aromaCodigo || '').trim().slice(0, 40),
        aromaNombre: String(item.aromaNombre || '').trim().slice(0, 160),
        quantity: qty,
        unitPrice,
        total,
      });
    } else {
      return { ok: false, error: 'Tipo de artículo desconocido en el carrito.' };
    }
  }

  return { ok: true, items: verified };
}

function isTrustedRequestHost(host: string): boolean {
  if (!HOST_REGEX.test(host)) return false;
  const hostname = host.split(':')[0].toLowerCase();
  if (hostname === 'localhost' || hostname === '127.0.0.1') return true;
  if (
    hostname.endsWith('.vercel.app') ||
    hostname.endsWith('.run.app') ||
    hostname.endsWith('.aistudio.google.com')
  ) {
    return true;
  }
  const extraAllowed = (process.env.ALLOWED_HOSTS || '')
    .split(',')
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);
  return extraAllowed.includes(hostname);
}

export function resolveRequestBaseUrl(headers: Record<string, string | string[] | undefined>): string {
  const configuredUrl = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
  if (configuredUrl && /^https?:\/\/[a-zA-Z0-9.-]+(:[0-9]{1,5})?$/.test(configuredUrl)) {
    return configuredUrl;
  }

  // Prefer platform-injected immutable Vercel hostnames over untrusted request headers
  const vercelProdHost = (process.env.VERCEL_PROJECT_PRODUCTION_URL || '').trim();
  if (vercelProdHost && HOST_REGEX.test(vercelProdHost)) {
    return `https://${vercelProdHost}`;
  }
  const vercelDeployHost = (process.env.VERCEL_URL || '').trim();
  if (vercelDeployHost && HOST_REGEX.test(vercelDeployHost)) {
    return `https://${vercelDeployHost}`;
  }

  const rawForwarded = headers['x-forwarded-host'];
  const forwardedHost = (Array.isArray(rawForwarded) ? rawForwarded[0] : rawForwarded || '')
    .split(',')[0]
    .trim();
  const rawHost = headers.host;
  const host = forwardedHost || (Array.isArray(rawHost) ? rawHost[0] : rawHost || '').trim();
  if (host && isTrustedRequestHost(host)) {
    const isLocal = host.startsWith('localhost') || host.startsWith('127.0.0.1');
    const rawProto = headers['x-forwarded-proto'];
    const forwardedProto = (Array.isArray(rawProto) ? rawProto[0] : rawProto || '')
      .split(',')[0]
      .trim();
    const proto = isLocal ? 'http' : forwardedProto === 'http' ? 'http' : 'https';
    return `${proto}://${host}`;
  }
  return `http://localhost:${Number(process.env.PORT) || 3000}`;
}

export interface ApiResult {
  status: number;
  body: Record<string, unknown>;
}

export function handleStripeStatus(): ApiResult {
  const mode = getStripeMode();
  return {
    status: 200,
    body: {
      configured: mode !== 'unconfigured',
      mode,
    },
  };
}

export async function handleCreateCheckoutSession(
  body: Record<string, unknown> | undefined,
  headers: Record<string, string | string[] | undefined>,
  remoteAddr?: string
): Promise<ApiResult> {
  const rate = checkRateLimit('stripe_checkout', headers, remoteAddr, 12, 10 * 60 * 1000);
  if (!rate.allowed) {
    return {
      status: 429,
      body: {
        error: `Demasiados intentos de pago seguidos. Por favor espera ${rate.retryAfterSec} segundos e inténtalo de nuevo.`,
      },
    };
  }

  const stripe = getStripeClient();
  if (!stripe) {
    return {
      status: 503,
      body: {
        error:
          'La clave secreta de Stripe aún no está configurada o no empieza con sk_test_ / sk_live_. Agrégala como STRIPE_SECRET_KEY en Settings → Secrets (o Environment Variables en Vercel) y vuelve a desplegar.',
        code: 'STRIPE_NOT_CONFIGURED',
      },
    };
  }

  const customerCheck = validateCustomerInput(body?.customer);
  if (!customerCheck.ok) {
    return { status: 400, body: { error: customerCheck.error } };
  }
  const customer = customerCheck.data;

  const rawCustomerAccessCode = String(body?.customerAccessCode || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '');
  const customerAccessCode =
    rawCustomerAccessCode.length >= 10 && rawCustomerAccessCode.length <= 32
      ? rawCustomerAccessCode
      : '';

  try {
    const catalog = await loadAuthoritativeCatalog();
    const itemsCheck = recalculateVerifiedItems(body?.items, catalog);
    if (!itemsCheck.ok) {
      return { status: 400, body: { error: itemsCheck.error } };
    }
    const verifiedItems = itemsCheck.items;

    const rawCoupon = String(body?.couponCode || '')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9_-]/g, '')
      .slice(0, 30);

    let matchedCoupon: PromoCode | null = null;
    if (rawCoupon) {
      const directPromo = await fetchSinglePromoCode(rawCoupon);
      if (directPromo && directPromo.active) {
        matchedCoupon = directPromo;
      } else if (!catalog.catalogSeeded) {
        matchedCoupon =
          DEFAULT_PROMO_CODES.find((c) => c.code.toUpperCase() === rawCoupon && c.active) || null;
      }

      if (!matchedCoupon) {
        return {
          status: 400,
          body: {
            error: `El código promocional "${rawCoupon}" no es válido o ya no está activo. Quítalo o verifica el código antes de continuar.`,
          },
        };
      }
    }

    const checkoutReads =
      1 + catalog.bottles.length + catalog.bodyCare.length + (rawCoupon ? 1 : 0);
    recordServerTelemetry(
      {
        apiCheckoutCalls: 1,
        readsFromOrdersAndCoupons: checkoutReads,
        estFirestoreReads: checkoutReads,
      },
      {
        process: 'Validación de checkout Stripe',
        source: 'firestore',
        reads: checkoutReads,
        writes: 0,
        savedReads: 0,
        detail: `${verifiedItems.length} artículo(s) verificados en servidor${rawCoupon ? ' + cupón' : ''}`,
      }
    );

    const totals = calculateCartTotals(verifiedItems, matchedCoupon, catalog.config);
    if (totals.total < 10) {
      return {
        status: 400,
        body: { error: 'El monto mínimo de cobro en línea es de $10.00 MXN.' },
      };
    }

    const folio = generateOrderFolio();
    const orderId = sanitizeDocId(`${folio}_${Date.now().toString(36)}`);
    const collabChannelId = matchedCoupon
      ? deriveCollaboratorChannelId(matchedCoupon.code) || ''
      : '';

    const lineItems: Stripe.Checkout.SessionCreateParams.LineItem[] = verifiedItems.map((item) => {
      if (item.type === 'individual') {
        const name = item.aromaNombre || 'Fragancia Aion';
        const desc = `${item.modelName} (${item.size}) · ${item.concentrationLabel}${
          item.withFeromonas ? ' · +Feromonas' : ''
        }`;
        return {
          quantity: item.quantity,
          price_data: {
            currency: 'mxn',
            unit_amount: Math.round(item.unitPrice * 100),
            product_data: { name: name.slice(0, 120), description: desc.slice(0, 240) },
          },
        };
      }
      if (item.type === 'promo') {
        const name = `Paquete ${item.required}×${item.payFor} (${item.volume}) · ${item.modelName}`;
        const aromasDesc = item.aromas
          .map((a) => `${a.nombre} ×${a.quantity}${a.withFeromonas ? ' (+Fero)' : ''}`)
          .join(', ');
        return {
          quantity: 1,
          price_data: {
            currency: 'mxn',
            unit_amount: Math.round(item.total * 100),
            product_data: {
              name: name.slice(0, 120),
              description: `${item.concentrationLabel} · ${aromasDesc}`.slice(0, 240),
            },
          },
        };
      }
      return {
        quantity: item.quantity,
        price_data: {
          currency: 'mxn',
          unit_amount: Math.round(item.unitPrice * 100),
          product_data: {
            name: item.productName.slice(0, 120),
            description: `Aroma: ${item.aromaNombre}`.slice(0, 240),
          },
        },
      };
    });

    const lineItemsTotalCentavos = lineItems.reduce(
      (sum, li) => sum + (li.price_data?.unit_amount || 0) * (li.quantity || 1),
      0
    );

    let discounts: Stripe.Checkout.SessionCreateParams.Discount[] | undefined;
    const discountCentavos = Math.min(
      Math.round(totals.discount * 100),
      lineItemsTotalCentavos
    );
    if (matchedCoupon && discountCentavos > 0) {
      const couponDisplayName =
        matchedCoupon.type === 'percent'
          ? `Cupón ${matchedCoupon.code} (-${matchedCoupon.discount}%)`
          : `Cupón ${matchedCoupon.code}`;
      const stripeCoupon = await stripe.coupons.create({
        amount_off: discountCentavos,
        currency: 'mxn',
        duration: 'once',
        name: couponDisplayName.slice(0, 40),
      });
      discounts = [{ coupon: stripeCoupon.id }];
    }

    const shippingOptions: Stripe.Checkout.SessionCreateParams.ShippingOption[] = [
      {
        shipping_rate_data: {
          type: 'fixed_amount',
          fixed_amount: {
            amount: totals.freeShipping ? 0 : Math.round(totals.shippingCost * 100),
            currency: 'mxn',
          },
          display_name: totals.freeShipping
            ? 'Envío estándar GRATIS'
            : 'Envío estándar a domicilio',
        },
      },
    ];

    const baseUrl = resolveRequestBaseUrl(headers);
    const metadata: Record<string, string> = {
      folio,
      orderId,
      customerAccessCode,
      collabChannelId,
      customerName: customer.customerName.slice(0, 120),
      customerPhone: customer.customerPhone.slice(0, 30),
      shippingAddress: customer.customerAddress.slice(0, 480),
      couponCode: matchedCoupon?.code || '',
      itemCount: String(verifiedItems.length),
    };

    const baseParams: Stripe.Checkout.SessionCreateParams = {
      mode: 'payment',
      locale: 'es-419',
      customer_email: customer.customerEmail,
      client_reference_id: folio,
      line_items: lineItems,
      shipping_options: shippingOptions,
      discounts,
      metadata,
      success_url: `${baseUrl}/?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${baseUrl}/?checkout=cancelled&folio=${encodeURIComponent(folio)}`,
    };

    let session: Stripe.Checkout.Session;
    try {
      session = await stripe.checkout.sessions.create({
        ...baseParams,
        payment_method_options: {
          oxxo: { expires_after_days: 3 },
        },
      });
    } catch (oxxoErr) {
      const msg = oxxoErr instanceof Error ? oxxoErr.message : '';
      if (msg.toLowerCase().includes('oxxo')) {
        session = await stripe.checkout.sessions.create(baseParams);
      } else {
        throw oxxoErr;
      }
    }

    await sendTelegramOrderCreatedNotification({
      folio,
      customer,
      items: verifiedItems,
      subtotal: Number(totals.subtotal.toFixed(2)),
      discount: Number(totals.discount.toFixed(2)),
      couponCode: matchedCoupon?.code || '',
      shippingCost: Number(totals.shippingCost.toFixed(2)),
      freeShipping: totals.freeShipping,
      total: Number(totals.total.toFixed(2)),
    });

    return {
      status: 200,
      body: {
        sessionId: session.id,
        url: session.url,
        folio,
        orderId,
        collabChannelId,
        couponCode: matchedCoupon?.code || '',
        items: verifiedItems,
        customer,
        totals: {
          subtotal: Number(totals.subtotal.toFixed(2)),
          discount: Number(totals.discount.toFixed(2)),
          shippingCost: Number(totals.shippingCost.toFixed(2)),
          freeShipping: totals.freeShipping,
          total: Number(totals.total.toFixed(2)),
        },
      },
    };
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : 'unknown';
    console.error('Stripe checkout session error:', rawMsg);
    const isAuthErr =
      rawMsg.toLowerCase().includes('invalid api key') ||
      rawMsg.toLowerCase().includes('expired api key');
    return {
      status: isAuthErr ? 401 : 500,
      body: {
        error: isAuthErr
          ? 'Stripe rechazó la clave API configurada. Verifica que STRIPE_SECRET_KEY sea una clave secreta válida (sk_test_... o sk_live_...).'
          : 'Stripe no pudo crear la sesión de pago en este momento. Verifica tu cuenta de Stripe e inténtalo nuevamente.',
      },
    };
  }
}

export async function handleVerifySession(
  sessionIdRaw: string,
  headers: Record<string, string | string[] | undefined> = {},
  remoteAddr?: string
): Promise<ApiResult> {
  const rate = checkRateLimit('stripe_verify', headers, remoteAddr, 60, 5 * 60 * 1000);
  if (!rate.allowed) {
    return {
      status: 429,
      body: {
        error: `Demasiadas consultas de verificación. Intenta de nuevo en ${rate.retryAfterSec} segundos.`,
      },
    };
  }

  const stripe = getStripeClient();
  if (!stripe) {
    return { status: 503, body: { error: 'Stripe no está configurado en el servidor.' } };
  }

  const sessionId = sessionIdRaw.trim();
  if (!SESSION_ID_REGEX.test(sessionId)) {
    return { status: 400, body: { error: 'Identificador de sesión de pago inválido.' } };
  }

  try {
    const session = await stripe.checkout.sessions.retrieve(sessionId, {
      expand: ['payment_intent'],
    });

    const paymentIntent =
      session.payment_intent && typeof session.payment_intent === 'object'
        ? (session.payment_intent as Stripe.PaymentIntent)
        : null;

    const oxxoDetails = paymentIntent?.next_action?.oxxo_display_details;
    const isOxxoPending =
      session.payment_status === 'unpaid' &&
      (Boolean(oxxoDetails) ||
        paymentIntent?.status === 'requires_action' ||
        paymentIntent?.payment_method_types?.includes('oxxo'));

    let paymentStatus: PaymentStatus = 'pendiente_pago';
    if (session.payment_status === 'paid') {
      paymentStatus = 'pagado';
    } else if (session.status === 'expired') {
      paymentStatus = 'fallido';
    } else if (isOxxoPending) {
      paymentStatus = 'oxxo_pendiente';
    }

    const rawVoucherUrl = oxxoDetails?.hosted_voucher_url || '';
    let safeVoucherUrl = '';
    if (rawVoucherUrl) {
      try {
        const parsedVoucher = new URL(rawVoucherUrl);
        if (
          parsedVoucher.protocol === 'https:' &&
          (parsedVoucher.hostname === 'stripe.com' ||
            parsedVoucher.hostname.endsWith('.stripe.com'))
        ) {
          safeVoucherUrl = parsedVoucher.toString();
        }
      } catch {
        safeVoucherUrl = '';
      }
    }

    const folio = session.metadata?.folio || session.client_reference_id || '';
    const orderId = session.metadata?.orderId || '';
    const customerAccessCode = session.metadata?.customerAccessCode || '';
    const collabChannelId = session.metadata?.collabChannelId || '';
    const amountTotal = Number(((session.amount_total || 0) / 100).toFixed(2));
    const currency = (session.currency || 'mxn').toUpperCase();
    const customerName = session.metadata?.customerName || session.customer_details?.name || '';
    const customerPhone = session.metadata?.customerPhone || '';
    const couponCode = session.metadata?.couponCode || '';
    const shippingAddress = session.metadata?.shippingAddress || '';

    let firestoreSynced = false;
    if (
      paymentStatus === 'pagado' ||
      paymentStatus === 'oxxo_pendiente' ||
      paymentStatus === 'fallido'
    ) {
      const syncResult = await syncStripePaymentToFirestore({
        orderId,
        customerAccessCode,
        collabChannelId,
        paymentStatus,
        promoteOrderStatus: paymentStatus === 'pagado' ? 'confirmado' : undefined,
      });
      firestoreSynced = syncResult.synced;
    }

    if (paymentStatus === 'pagado' || paymentStatus === 'oxxo_pendiente') {
      await sendTelegramPaymentStatusNotification({
        sessionId: session.id,
        folio,
        paymentStatus,
        amountTotal,
        currency,
        customerName,
        customerPhone,
        couponCode,
        shippingAddress,
      });
    }

    return {
      status: 200,
      body: {
        sessionId: session.id,
        folio,
        orderId,
        paymentStatus,
        stripePaymentStatus: session.payment_status,
        sessionStatus: session.status,
        amountTotal,
        currency,
        customerName,
        shippingAddress,
        oxxoVoucherUrl: safeVoucherUrl,
        firestoreSynced,
      },
    };
  } catch (err) {
    console.error('Stripe verify session error:', err instanceof Error ? err.message : 'unknown');
    return { status: 404, body: { error: 'No se encontró la sesión de pago en Stripe.' } };
  }
}

export async function handleStripeWebhook(
  rawBody: Buffer,
  signature: string
): Promise<ApiResult> {
  const stripe = getStripeClient();
  const webhookSecret = (process.env.STRIPE_WEBHOOK_SECRET || '').trim();
  if (!stripe || !webhookSecret) {
    return {
      status: 503,
      body: { error: 'STRIPE_WEBHOOK_SECRET no está configurado en el servidor.' },
    };
  }
  if (!signature) {
    return { status: 400, body: { error: 'Falta firma de Stripe (stripe-signature).' } };
  }

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
  } catch (err) {
    console.warn('Stripe webhook signature verification failed:', err instanceof Error ? err.message : 'invalid');
    return { status: 400, body: { error: 'Firma de webhook de Stripe inválida.' } };
  }

  const relevantTypes = new Set([
    'checkout.session.completed',
    'checkout.session.async_payment_succeeded',
    'checkout.session.async_payment_failed',
    'checkout.session.expired',
  ]);

  if (!relevantTypes.has(event.type)) {
    return { status: 200, body: { received: true, ignored: true } };
  }

  const session = event.data.object as Stripe.Checkout.Session;
  let paymentStatus: PaymentStatus | null = null;
  if (
    event.type === 'checkout.session.async_payment_succeeded' ||
    (event.type === 'checkout.session.completed' && session.payment_status === 'paid')
  ) {
    paymentStatus = 'pagado';
  } else if (
    event.type === 'checkout.session.completed' &&
    session.payment_status === 'unpaid' &&
    session.payment_method_types?.includes('oxxo')
  ) {
    paymentStatus = 'oxxo_pendiente';
  } else if (
    event.type === 'checkout.session.async_payment_failed' ||
    event.type === 'checkout.session.expired'
  ) {
    paymentStatus = 'fallido';
  }

  if (!paymentStatus) {
    return { status: 200, body: { received: true } };
  }

  const folio = session.metadata?.folio || session.client_reference_id || '';
  const orderId = session.metadata?.orderId || '';
  const customerAccessCode = session.metadata?.customerAccessCode || '';
  const collabChannelId = session.metadata?.collabChannelId || '';
  const amountTotal = Number(((session.amount_total || 0) / 100).toFixed(2));
  const currency = (session.currency || 'mxn').toUpperCase();
  const customerName = session.metadata?.customerName || session.customer_details?.name || '';
  const customerPhone = session.metadata?.customerPhone || '';
  const couponCode = session.metadata?.couponCode || '';
  const shippingAddress = session.metadata?.shippingAddress || '';

  const syncResult = await syncStripePaymentToFirestore({
    orderId,
    customerAccessCode,
    collabChannelId,
    paymentStatus,
    promoteOrderStatus: paymentStatus === 'pagado' ? 'confirmado' : undefined,
  });

  if (paymentStatus === 'pagado' || paymentStatus === 'oxxo_pendiente') {
    await sendTelegramPaymentStatusNotification({
      sessionId: session.id,
      folio,
      paymentStatus,
      amountTotal,
      currency,
      customerName,
      customerPhone,
      couponCode,
      shippingAddress,
    });
  }

  return {
    status: 200,
    body: {
      received: true,
      eventType: event.type,
      paymentStatus,
      firestoreSynced: syncResult.synced,
    },
  };
}
