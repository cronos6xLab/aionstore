export type BottleSize = '30ml' | '100ml';

export type ConcentrationKey = 'edp' | '33' | '42' | '50';

export interface ConcentrationMeta {
  key: ConcentrationKey;
  label: string;
  desc: string;
  intensity: number;
  longevity: string;
}

export interface PackageRule {
  active: boolean;
  required: number;
  payFor: number;
  badge: string;
  freeShipping: boolean;
}

export interface StoreConfig {
  whatsappNumber: string;
  heroTitle: string;
  heroSubtitle: string;
  heroImage: string;
  ratingText: string;
  freeShippingThreshold: number;
  shippingCost: number;
  feromonasRate: number;
  announcements: string[];
  concPrices: Record<BottleSize, Record<ConcentrationKey, number>>;
  packages: Record<BottleSize, PackageRule>;
  legalNotice: string;
  availabilityNotice: string;
  updatedAt?: unknown;
}

export interface Aroma {
  id: string;
  codigo: string;
  nombre: string;
  brand: string;
  familia: string;
  caracter_energetico: string;
  available: boolean;
  updatedAt?: unknown;
}

export interface BottleModel {
  id: string;
  size: BottleSize;
  name: string;
  extra: number;
  image: string;
  active: boolean;
  sortOrder: number;
  updatedAt?: unknown;
}

export interface BodyCareProduct {
  id: string;
  name: string;
  description: string;
  price: number;
  image: string;
  active: boolean;
  sortOrder: number;
  updatedAt?: unknown;
}

export interface PromoCode {
  id: string;
  code: string;
  discount: number;
  type: 'percent' | 'fixed';
  description: string;
  active: boolean;
  updatedAt?: unknown;
}

export interface PromoAromaSelection {
  codigo: string;
  nombre: string;
  brand: string;
  quantity: number;
  withFeromonas: boolean;
}

export interface IndividualCartItem {
  id: string;
  type: 'individual';
  size: BottleSize;
  modelId: string;
  modelName: string;
  modelImage: string;
  concentrationKey: ConcentrationKey;
  concentrationLabel: string;
  aromaCodigo: string;
  aromaNombre: string;
  aromaBrand: string;
  withFeromonas: boolean;
  quantity: number;
  unitPrice: number;
  total: number;
}

export interface PromoCartItem {
  id: string;
  type: 'promo';
  volume: BottleSize;
  modelId: string;
  modelName: string;
  modelImage: string;
  concentrationKey: ConcentrationKey;
  concentrationLabel: string;
  required: number;
  payFor: number;
  basePrice: number;
  aromas: PromoAromaSelection[];
  total: number;
}

export interface BodyCareCartItem {
  id: string;
  type: 'bodycare';
  productId: string;
  productName: string;
  productImage: string;
  aromaCodigo: string;
  aromaNombre: string;
  quantity: number;
  unitPrice: number;
  total: number;
}

export type CartItem = IndividualCartItem | PromoCartItem | BodyCareCartItem;

export type OrderStatus =
  | 'pendiente'
  | 'nuevo'
  | 'confirmado'
  | 'preparando'
  | 'enviado'
  | 'entregado'
  | 'cancelado';

export interface Order {
  id: string;
  folio: string;
  customerName: string;
  customerPhone: string;
  customerAddress: string;
  customerNotes: string;
  items: CartItem[];
  subtotal: number;
  discount: number;
  couponCode: string;
  shippingCost: number;
  freeShipping: boolean;
  total: number;
  status: OrderStatus;
  adminNotes: string;
  createdAt?: { seconds: number; nanoseconds: number } | Date | null;
  updatedAt?: { seconds: number; nanoseconds: number } | Date | null;
}

export interface CustomerCheckoutInput {
  customerName: string;
  customerPhone: string;
  customerAddress: string;
  customerNotes: string;
}
