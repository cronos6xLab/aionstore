import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  DEFAULT_AROMAS,
  DEFAULT_BODY_CARE,
  DEFAULT_BOTTLES,
  DEFAULT_PROMO_CODES,
  DEFAULT_STORE_CONFIG,
} from '../data/defaults';
import type {
  Aroma,
  BodyCareProduct,
  BottleModel,
  CartItem,
  CustomerCheckoutInput,
  Order,
  OrderStatus,
  PromoCode,
  StoreConfig,
} from '../types';
import { db, handleFirestoreError, OperationType } from './firebase';
import { generateOrderFolio, sanitizeDocId } from './pricing';

export const BOOTSTRAPPED_ADMIN_EMAIL = 'cronos6xlab@gmail.com';

export async function checkIsAdminUser(
  uid: string,
  email?: string | null,
  emailVerified?: boolean
): Promise<boolean> {
  if (!emailVerified) return false;
  if (email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL) return true;
  try {
    const snap = await getDoc(doc(db, 'admins', uid));
    return snap.exists();
  } catch {
    return false;
  }
}

export function subscribeStoreConfig(
  onData: (config: StoreConfig, existsInDb: boolean) => void
): Unsubscribe {
  const ref = doc(db, 'storeConfig', 'main');
  return onSnapshot(
    ref,
    (snap) => {
      if (snap.exists()) {
        const data = snap.data() as Partial<StoreConfig>;
        onData(
          {
            ...DEFAULT_STORE_CONFIG,
            ...data,
            concPrices: {
              '30ml': {
                ...DEFAULT_STORE_CONFIG.concPrices['30ml'],
                ...(data.concPrices?.['30ml'] ?? {}),
              },
              '100ml': {
                ...DEFAULT_STORE_CONFIG.concPrices['100ml'],
                ...(data.concPrices?.['100ml'] ?? {}),
              },
            },
            packages: {
              '30ml': {
                ...DEFAULT_STORE_CONFIG.packages['30ml'],
                ...(data.packages?.['30ml'] ?? {}),
              },
              '100ml': {
                ...DEFAULT_STORE_CONFIG.packages['100ml'],
                ...(data.packages?.['100ml'] ?? {}),
              },
            },
          },
          true
        );
      } else {
        onData(DEFAULT_STORE_CONFIG, false);
      }
    },
    (error) => {
      console.warn('StoreConfig listener fallback:', error.message);
      onData(DEFAULT_STORE_CONFIG, false);
    }
  );
}

export function subscribeAromas(
  onData: (aromas: Aroma[], fromDb: boolean) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'aromas'),
    (snap) => {
      if (snap.empty) {
        onData(DEFAULT_AROMAS, false);
        return;
      }
      const list: Aroma[] = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<Aroma, 'id'>) }))
        .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
      onData(list, true);
    },
    (error) => {
      console.warn('Aromas listener fallback:', error.message);
      onData(DEFAULT_AROMAS, false);
    }
  );
}

export function subscribeBottles(
  onData: (bottles: BottleModel[], fromDb: boolean) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'bottles'),
    (snap) => {
      if (snap.empty) {
        onData(DEFAULT_BOTTLES, false);
        return;
      }
      const list: BottleModel[] = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<BottleModel, 'id'>) }))
        .sort((a, b) => a.sortOrder - b.sortOrder);
      onData(list, true);
    },
    (error) => {
      console.warn('Bottles listener fallback:', error.message);
      onData(DEFAULT_BOTTLES, false);
    }
  );
}

export function subscribeBodyCare(
  onData: (products: BodyCareProduct[], fromDb: boolean) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'bodyCare'),
    (snap) => {
      if (snap.empty) {
        onData(DEFAULT_BODY_CARE, false);
        return;
      }
      const list: BodyCareProduct[] = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<BodyCareProduct, 'id'>) }))
        .sort((a, b) => a.sortOrder - b.sortOrder);
      onData(list, true);
    },
    (error) => {
      console.warn('BodyCare listener fallback:', error.message);
      onData(DEFAULT_BODY_CARE, false);
    }
  );
}

export function subscribePromoCodes(
  onData: (codes: PromoCode[], fromDb: boolean) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'promoCodes'),
    (snap) => {
      if (snap.empty) {
        onData(DEFAULT_PROMO_CODES, false);
        return;
      }
      const list: PromoCode[] = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<PromoCode, 'id'>) }))
        .sort((a, b) => a.code.localeCompare(b.code));
      onData(list, true);
    },
    (error) => {
      console.warn('PromoCodes listener fallback:', error.message);
      onData(DEFAULT_PROMO_CODES, false);
    }
  );
}

export function subscribeOrders(
  onData: (orders: Order[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = query(collection(db, 'orders'), orderBy('createdAt', 'desc'));
  return onSnapshot(
    q,
    (snap) => {
      const list: Order[] = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<Order, 'id'>),
      }));
      onData(list);
    },
    (error) => {
      if (onError) onError(error);
      try {
        handleFirestoreError(error, OperationType.LIST, 'orders');
      } catch {
        // Logged via handleFirestoreError
      }
    }
  );
}

// ============================================================================
// PUBLIC CHECKOUT ORDER CREATION
// ============================================================================
export async function createCustomerOrder(params: {
  customer: CustomerCheckoutInput;
  items: CartItem[];
  subtotal: number;
  discount: number;
  couponCode: string;
  shippingCost: number;
  freeShipping: boolean;
  total: number;
}): Promise<{ id: string; folio: string }> {
  const folio = generateOrderFolio();
  const orderId = sanitizeDocId(`${folio}_${Date.now().toString(36)}`);
  const path = `orders/${orderId}`;

  const payload = {
    folio,
    customerName: params.customer.customerName.trim().slice(0, 120),
    customerPhone: params.customer.customerPhone.trim().slice(0, 30),
    customerAddress: params.customer.customerAddress.trim().slice(0, 300),
    customerNotes: params.customer.customerNotes.trim().slice(0, 500),
    items: params.items.slice(0, 50),
    subtotal: Math.max(0, Number(params.subtotal.toFixed(2))),
    discount: Math.max(0, Number(params.discount.toFixed(2))),
    couponCode: params.couponCode.trim().toUpperCase().slice(0, 30),
    shippingCost: Math.max(0, Number(params.shippingCost.toFixed(2))),
    freeShipping: Boolean(params.freeShipping),
    total: Math.max(0, Number(params.total.toFixed(2))),
    status: 'pendiente' as OrderStatus,
    adminNotes: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'orders', orderId), payload);
    return { id: orderId, folio };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

// ============================================================================
// ADMIN MUTATIONS
// ============================================================================
export async function seedDefaultCatalogToFirestore(): Promise<void> {
  try {
    const batch = writeBatch(db);
    const ts = serverTimestamp();

    batch.set(doc(db, 'storeConfig', 'main'), {
      whatsappNumber: DEFAULT_STORE_CONFIG.whatsappNumber,
      heroTitle: DEFAULT_STORE_CONFIG.heroTitle,
      heroSubtitle: DEFAULT_STORE_CONFIG.heroSubtitle,
      heroImage: DEFAULT_STORE_CONFIG.heroImage,
      ratingText: DEFAULT_STORE_CONFIG.ratingText,
      freeShippingThreshold: DEFAULT_STORE_CONFIG.freeShippingThreshold,
      shippingCost: DEFAULT_STORE_CONFIG.shippingCost,
      feromonasRate: DEFAULT_STORE_CONFIG.feromonasRate,
      announcements: DEFAULT_STORE_CONFIG.announcements,
      concPrices: DEFAULT_STORE_CONFIG.concPrices,
      packages: DEFAULT_STORE_CONFIG.packages,
      legalNotice: DEFAULT_STORE_CONFIG.legalNotice,
      availabilityNotice: DEFAULT_STORE_CONFIG.availabilityNotice,
      updatedAt: ts,
    });

    DEFAULT_AROMAS.forEach((a) => {
      batch.set(doc(db, 'aromas', sanitizeDocId(a.id)), {
        codigo: a.codigo,
        nombre: a.nombre,
        brand: a.brand,
        familia: a.familia,
        caracter_energetico: a.caracter_energetico,
        available: a.available,
        updatedAt: ts,
      });
    });

    DEFAULT_BOTTLES.forEach((b) => {
      batch.set(doc(db, 'bottles', sanitizeDocId(b.id)), {
        size: b.size,
        name: b.name,
        extra: b.extra,
        image: b.image,
        active: b.active,
        sortOrder: b.sortOrder,
        updatedAt: ts,
      });
    });

    DEFAULT_BODY_CARE.forEach((p) => {
      batch.set(doc(db, 'bodyCare', sanitizeDocId(p.id)), {
        name: p.name,
        description: p.description,
        price: p.price,
        image: p.image,
        active: p.active,
        sortOrder: p.sortOrder,
        updatedAt: ts,
      });
    });

    DEFAULT_PROMO_CODES.forEach((c) => {
      batch.set(doc(db, 'promoCodes', sanitizeDocId(c.code)), {
        code: c.code,
        discount: c.discount,
        type: c.type,
        description: c.description,
        active: c.active,
        updatedAt: ts,
      });
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'storeConfig/main');
  }
}

export async function saveStoreConfig(config: StoreConfig): Promise<void> {
  const cleanPhone = config.whatsappNumber.replace(/[^0-9]/g, '').slice(0, 20);
  if (cleanPhone.length < 8) {
    throw new Error('El número de WhatsApp debe tener al menos 8 dígitos.');
  }
  try {
    await setDoc(doc(db, 'storeConfig', 'main'), {
      whatsappNumber: cleanPhone,
      heroTitle: config.heroTitle.trim().slice(0, 100) || 'Perfume Concentrado',
      heroSubtitle: config.heroSubtitle.trim().slice(0, 120) || 'Alta Concentración',
      heroImage: config.heroImage.trim().slice(0, 200000),
      ratingText: config.ratingText.trim().slice(0, 60),
      freeShippingThreshold: Math.max(0, Number(config.freeShippingThreshold) || 0),
      shippingCost: Math.max(0, Number(config.shippingCost) || 0),
      feromonasRate: Math.max(0, Math.min(1, Number(config.feromonasRate) || 0)),
      announcements: config.announcements
        .map((a) => a.trim().slice(0, 160))
        .filter(Boolean)
        .slice(0, 10),
      concPrices: config.concPrices,
      packages: config.packages,
      legalNotice: config.legalNotice.trim().slice(0, 1200),
      availabilityNotice: config.availabilityNotice.trim().slice(0, 800),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'storeConfig/main');
  }
}

export async function saveAroma(
  aroma: Omit<Aroma, 'id' | 'updatedAt'>,
  existingId?: string
): Promise<void> {
  const docId = sanitizeDocId(existingId || aroma.codigo);
  try {
    await setDoc(doc(db, 'aromas', docId), {
      codigo: aroma.codigo.trim().toUpperCase().slice(0, 40),
      nombre: aroma.nombre.trim().slice(0, 160),
      brand: aroma.brand.trim().slice(0, 100),
      familia: aroma.familia.trim().slice(0, 80),
      caracter_energetico: (aroma.caracter_energetico || '').trim().slice(0, 240),
      available: Boolean(aroma.available),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `aromas/${docId}`);
  }
}

export async function batchImportAromas(
  aromas: Array<Omit<Aroma, 'id' | 'updatedAt'>>
): Promise<number> {
  try {
    const chunkSize = 400;
    let total = 0;
    for (let i = 0; i < aromas.length; i += chunkSize) {
      const chunk = aromas.slice(i, i + chunkSize);
      const batch = writeBatch(db);
      const ts = serverTimestamp();
      chunk.forEach((a) => {
        const id = sanitizeDocId(a.codigo);
        batch.set(doc(db, 'aromas', id), {
          codigo: a.codigo.trim().toUpperCase().slice(0, 40),
          nombre: a.nombre.trim().slice(0, 160),
          brand: a.brand.trim().slice(0, 100),
          familia: a.familia.trim().slice(0, 80),
          caracter_energetico: (a.caracter_energetico || '').trim().slice(0, 240),
          available: Boolean(a.available),
          updatedAt: ts,
        });
        total += 1;
      });
      await batch.commit();
    }
    return total;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'aromas');
  }
}

export async function deleteAroma(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'aromas', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `aromas/${id}`);
  }
}

export async function saveBottleModel(bottle: BottleModel): Promise<void> {
  const docId = sanitizeDocId(bottle.id || `${bottle.size}_${Date.now()}`);
  try {
    await setDoc(doc(db, 'bottles', docId), {
      size: bottle.size,
      name: bottle.name.trim().slice(0, 100),
      extra: Math.max(0, Number(bottle.extra) || 0),
      image: bottle.image.trim().slice(0, 200000),
      active: Boolean(bottle.active),
      sortOrder: Math.max(0, Math.min(1000, Number(bottle.sortOrder) || 0)),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `bottles/${docId}`);
  }
}

export async function deleteBottleModel(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'bottles', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `bottles/${id}`);
  }
}

export async function saveBodyCareProduct(product: BodyCareProduct): Promise<void> {
  const docId = sanitizeDocId(product.id || `bc_${Date.now()}`);
  try {
    await setDoc(doc(db, 'bodyCare', docId), {
      name: product.name.trim().slice(0, 120),
      description: (product.description || '').trim().slice(0, 240),
      price: Math.max(0, Number(product.price) || 0),
      image: product.image.trim().slice(0, 200000),
      active: Boolean(product.active),
      sortOrder: Math.max(0, Math.min(1000, Number(product.sortOrder) || 0)),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `bodyCare/${docId}`);
  }
}

export async function deleteBodyCareProduct(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'bodyCare', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `bodyCare/${id}`);
  }
}

export async function savePromoCode(promo: PromoCode): Promise<void> {
  const cleanCode = promo.code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 30);
  if (cleanCode.length < 2) {
    throw new Error('El código promocional debe tener al menos 2 caracteres válidos.');
  }
  const docId = sanitizeDocId(cleanCode);
  try {
    await setDoc(doc(db, 'promoCodes', docId), {
      code: cleanCode,
      discount: Math.max(1, Number(promo.discount) || 1),
      type: promo.type === 'fixed' ? 'fixed' : 'percent',
      description: promo.description.trim().slice(0, 120) || `${promo.discount}% de descuento`,
      active: Boolean(promo.active),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `promoCodes/${docId}`);
  }
}

export async function deletePromoCode(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'promoCodes', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `promoCodes/${id}`);
  }
}

export async function updateOrderStatusAndNotes(
  orderId: string,
  status: OrderStatus,
  adminNotes: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'orders', orderId), {
      status,
      adminNotes: adminNotes.trim().slice(0, 1000),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `orders/${orderId}`);
  }
}

export async function deleteOrder(orderId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'orders', orderId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `orders/${orderId}`);
  }
}
