import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import Stripe from 'stripe';
import firebaseConfig from './firebase-applet-config.json' with { type: 'json' };
import {
  DEFAULT_BODY_CARE,
  DEFAULT_BOTTLES,
  DEFAULT_PROMO_CODES,
  DEFAULT_STORE_CONFIG,
} from './src/data/defaults.ts';
import {
  calculateCartTotals,
  calculatePackageTotal,
  generateOrderFolio,
  getUnitBasePrice,
} from './src/lib/pricing.ts';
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
} from './src/types.ts';

const ROOT_DIR = import.meta.dirname;
const PORT = Number(process.env.PORT) || 3000;
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

const VALID_SIZES = new Set<BottleSize>(['30ml', '100ml']);
const VALID_CONCS = new Set<ConcentrationKey>(['edp', '33', '42', '50']);
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const POSTAL_REGEX = /^[0-9]{5}$/;
const SESSION_ID_REGEX = /^cs_(test|live)_[a-zA-Z0-9]{10,160}$/;
const HOST_REGEX = /^[a-zA-Z0-9.-]+(:[0-9]{1,5})?$/;

function getStripeClient(): Stripe | null {
  const key = (process.env.STRIPE_SECRET_KEY || '').trim();
  if (!key || (!key.startsWith('sk_test_') && !key.startsWith('sk_live_') && !key.startsWith('rk_'))) {
    return null;
  }
  return new Stripe(key);
}

function getStripeMode(): 'test' | 'live' | 'unconfigured' {
  const key = (process.env.STRIPE_SECRET_KEY || '').trim();
  if (key.startsWith('sk_live_') || key.startsWith('rk_live_')) return 'live';
  if (key.startsWith('sk_test_') || key.startsWith('rk_test_')) return 'test';
  return 'unconfigured';
}

// -----------------------------------------------------------------------------
// Authoritative Catalog Loader via Firestore Public REST API (with defaults fallback)
// Ensures Stripe always charges real server-verified catalog prices.
// -----------------------------------------------------------------------------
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

function decodeFirestoreDoc(docObj: { name?: string; fields?: Record<string, FirestoreValue> }): Record<string, unknown> {
  const id = docObj.name ? docObj.name.split('/').pop() || '' : '';
  const out: Record<string, unknown> = { id };
  for (const [k, v] of Object.entries(docObj.fields || {})) {
    out[k] = decodeFirestoreValue(v);
  }
  return out;
}

async function fetchFirestoreJson(relativePath: string): Promise<unknown | null> {
  const projectId = firebaseConfig.projectId;
  const dbId = firebaseConfig.firestoreDatabaseId || '(default)';
  const apiKey = firebaseConfig.apiKey;
  if (!projectId || !apiKey) return null;

  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/${encodeURIComponent(dbId)}/documents/${relativePath}?key=${encodeURIComponent(apiKey)}`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3500);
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

async function loadAuthoritativeCatalog(): Promise<{
  config: StoreConfig;
  bottles: BottleModel[];
  bodyCare: BodyCareProduct[];
  promoCodes: PromoCode[];
}> {
  const [cfgDoc, bottlesList, bodyCareList, promoList] = await Promise.all([
    fetchFirestoreJson('storeConfig/main'),
    fetchFirestoreJson('bottles'),
    fetchFirestoreJson('bodyCare'),
    fetchFirestoreJson('promoCodes'),
  ]);

  let config: StoreConfig = DEFAULT_STORE_CONFIG;
  if (cfgDoc && typeof cfgDoc === 'object' && 'fields' in cfgDoc) {
    const parsed = decodeFirestoreDoc(cfgDoc as { name?: string; fields?: Record<string, FirestoreValue> }) as Partial<StoreConfig>;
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
  if (bottlesList && typeof bottlesList === 'object' && 'documents' in bottlesList) {
    const docs = (bottlesList as { documents?: Array<{ name?: string; fields?: Record<string, FirestoreValue> }> }).documents || [];
    if (docs.length > 0) {
      bottles = docs.map((d) => decodeFirestoreDoc(d) as unknown as BottleModel);
    }
  }

  let bodyCare: BodyCareProduct[] = DEFAULT_BODY_CARE;
  if (bodyCareList && typeof bodyCareList === 'object' && 'documents' in bodyCareList) {
    const docs = (bodyCareList as { documents?: Array<{ name?: string; fields?: Record<string, FirestoreValue> }> }).documents || [];
    if (docs.length > 0) {
      bodyCare = docs.map((d) => decodeFirestoreDoc(d) as unknown as BodyCareProduct);
    }
  }

  let promoCodes: PromoCode[] = DEFAULT_PROMO_CODES;
  if (promoList && typeof promoList === 'object' && 'documents' in promoList) {
    const docs = (promoList as { documents?: Array<{ name?: string; fields?: Record<string, FirestoreValue> }> }).documents || [];
    if (docs.length > 0) {
      promoCodes = docs.map((d) => decodeFirestoreDoc(d) as unknown as PromoCode);
    }
  }

  return { config, bottles, bodyCare, promoCodes };
}

function validateCustomerInput(raw: unknown): { ok: true; data: CustomerCheckoutInput } | { ok: false; error: string } {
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
  if (!POSTAL_REGEX.test(shippingAddress.postalCode)) return { ok: false, error: 'El código postal debe tener exactamente 5 dígitos.' };
  if (shippingAddress.city.length < 2) return { ok: false, error: 'Ingresa tu ciudad o municipio.' };
  if (shippingAddress.state.length < 2) return { ok: false, error: 'Selecciona tu estado.' };
  if (shippingAddress.references.length < 3) return { ok: false, error: 'Agrega referencias de entrega (ej. color de fachada, entre calles).' };

  const numPart = shippingAddress.interiorNumber
    ? `#${shippingAddress.exteriorNumber} Int. ${shippingAddress.interiorNumber}`
    : `#${shippingAddress.exteriorNumber}`;
  const customerAddress = `${shippingAddress.street} ${numPart}, Col. ${shippingAddress.neighborhood}, C.P. ${shippingAddress.postalCode}, ${shippingAddress.city}, ${shippingAddress.state} (Ref: ${shippingAddress.references})`.slice(0, 500);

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
      const unitPrice = Number((withFeromonas ? baseUnit * (1 + catalog.config.feromonasRate) : baseUnit).toFixed(2));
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

function resolveBaseUrl(req: Request): string {
  const configuredUrl = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
  if (configuredUrl && /^https?:\/\/[a-zA-Z0-9.-]+(:[0-9]{1,5})?$/.test(configuredUrl)) {
    return configuredUrl;
  }
  const forwardedHost = String(req.headers['x-forwarded-host'] || '').split(',')[0].trim();
  const host = forwardedHost || String(req.headers.host || '').trim();
  if (host && HOST_REGEX.test(host)) {
    const isLocal = host.startsWith('localhost') || host.startsWith('127.0.0.1');
    const proto = isLocal
      ? 'http'
      : String(req.headers['x-forwarded-proto'] || 'https').split(',')[0].trim() === 'http'
      ? 'http'
      : 'https';
    return `${proto}://${host}`;
  }
  return `http://localhost:${PORT}`;
}

export const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '512kb' }));

// Health / Stripe availability status (never returns any secret value)
app.get('/api/stripe/status', (_req: Request, res: Response) => {
  const mode = getStripeMode();
  res.json({
    configured: mode !== 'unconfigured',
    mode,
  });
});

// Create authoritative Stripe Checkout Session
app.post('/api/stripe/create-checkout-session', async (req: Request, res: Response) => {
  const stripe = getStripeClient();
  if (!stripe) {
    res.status(503).json({
      error:
        'La pasarela de Stripe aún no tiene clave configurada. Agrega STRIPE_SECRET_KEY en Settings → Secrets (o Environment Variables en Vercel).',
      code: 'STRIPE_NOT_CONFIGURED',
    });
    return;
  }

  const customerCheck = validateCustomerInput(req.body?.customer);
  if (!customerCheck.ok) {
    res.status(400).json({ error: customerCheck.error });
    return;
  }
  const customer = customerCheck.data;

  try {
    const catalog = await loadAuthoritativeCatalog();
    const itemsCheck = recalculateVerifiedItems(req.body?.items, catalog);
    if (!itemsCheck.ok) {
      res.status(400).json({ error: itemsCheck.error });
      return;
    }
    const verifiedItems = itemsCheck.items;

    const rawCoupon = String(req.body?.couponCode || '').trim().toUpperCase().slice(0, 30);
    const matchedCoupon = rawCoupon
      ? catalog.promoCodes.find((c) => c.code.toUpperCase() === rawCoupon && c.active) || null
      : null;

    const totals = calculateCartTotals(verifiedItems, matchedCoupon, catalog.config);
    if (totals.total < 10) {
      res.status(400).json({ error: 'El monto mínimo de cobro en línea es de $10.00 MXN.' });
      return;
    }

    const folio = generateOrderFolio();

    // Build Stripe Checkout line items (MXN centavos)
    const lineItems: Stripe.Checkout.SessionCreateParams.LineItem[] = verifiedItems.map((item) => {
      if (item.type === 'individual') {
        const name = `[${item.aromaCodigo}] ${item.aromaNombre}`;
        const desc = `${item.modelName} (${item.size}) · ${item.concentrationLabel}${item.withFeromonas ? ' · +Feromonas' : ''}`;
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
          .map((a) => `${a.codigo} ${a.nombre} ×${a.quantity}${a.withFeromonas ? ' (+Fero)' : ''}`)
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
            description: `Aroma: [${item.aromaCodigo}] ${item.aromaNombre}`.slice(0, 240),
          },
        },
      };
    });

    // Apply exact coupon discount via one-time Stripe coupon if active
    let discounts: Stripe.Checkout.SessionCreateParams.Discount[] | undefined;
    const discountCentavos = Math.round(totals.discount * 100);
    if (matchedCoupon && discountCentavos > 0) {
      const stripeCoupon = await stripe.coupons.create({
        amount_off: discountCentavos,
        currency: 'mxn',
        duration: 'once',
        name: `Cupón ${matchedCoupon.code}`.slice(0, 40),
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
          display_name: totals.freeShipping ? 'Envío estándar GRATIS' : 'Envío estándar a domicilio',
        },
      },
    ];

    const baseUrl = resolveBaseUrl(req);
    const metadata: Record<string, string> = {
      folio,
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
      // Dynamic payment methods configured in Stripe Dashboard (Card, Apple Pay, Google Pay, OXXO)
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

    res.json({
      sessionId: session.id,
      url: session.url,
      folio,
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
    });
  } catch (err) {
    console.error('Stripe checkout session error:', err instanceof Error ? err.message : 'unknown');
    res.status(500).json({
      error: 'No se pudo iniciar la sesión de pago con Stripe. Verifica tu configuración e inténtalo nuevamente.',
    });
  }
});

// Verify a Stripe Checkout Session directly with Stripe
app.get('/api/stripe/verify-session', async (req: Request, res: Response) => {
  const stripe = getStripeClient();
  if (!stripe) {
    res.status(503).json({ error: 'Stripe no está configurado en el servidor.' });
    return;
  }

  const sessionId = String(req.query.session_id || '').trim();
  if (!SESSION_ID_REGEX.test(sessionId)) {
    res.status(400).json({ error: 'Identificador de sesión de pago inválido.' });
    return;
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
    const safeVoucherUrl = rawVoucherUrl.startsWith('https://') ? rawVoucherUrl : '';

    res.json({
      sessionId: session.id,
      folio: session.metadata?.folio || session.client_reference_id || '',
      paymentStatus,
      stripePaymentStatus: session.payment_status,
      sessionStatus: session.status,
      amountTotal: Number(((session.amount_total || 0) / 100).toFixed(2)),
      currency: (session.currency || 'mxn').toUpperCase(),
      customerName: session.metadata?.customerName || session.customer_details?.name || '',
      shippingAddress: session.metadata?.shippingAddress || '',
      oxxoVoucherUrl: safeVoucherUrl,
    });
  } catch (err) {
    console.error('Stripe verify session error:', err instanceof Error ? err.message : 'unknown');
    res.status(404).json({ error: 'No se encontró la sesión de pago en Stripe.' });
  }
});

// Mount Vite middleware in dev or serve static production bundle
async function startServer() {
  const httpServer = http.createServer(app);

  if (!IS_PRODUCTION) {
    const { createServer: createViteServer } = await import('vite');
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: hmrDisabled ? false : { server: httpServer },
        watch: hmrDisabled ? null : {},
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(ROOT_DIR, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Aion Perfumes server running on port ${PORT} (Stripe: ${getStripeMode()})`);
  });
}

if (!process.env.VERCEL) {
  void startServer();
}

export default app;
