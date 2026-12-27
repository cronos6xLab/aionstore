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

export type PaymentMethod = 'stripe' | 'whatsapp';

export type PaymentStatus =
  | 'pendiente_pago'
  | 'oxxo_pendiente'
  | 'pagado'
  | 'fallido'
  | 'reembolsado';

export interface ShippingAddress {
  street: string;
  exteriorNumber: string;
  interiorNumber: string;
  neighborhood: string;
  postalCode: string;
  city: string;
  state: string;
  references: string;
}

export interface Order {
  id: string;
  folio: string;
  customerName: string;
  customerEmail?: string;
  customerPhone: string;
  customerAddress: string;
  shippingAddress?: ShippingAddress;
  customerNotes: string;
  items: CartItem[];
  subtotal: number;
  discount: number;
  couponCode: string;
  shippingCost: number;
  freeShipping: boolean;
  total: number;
  paymentMethod?: PaymentMethod;
  paymentStatus?: PaymentStatus;
  stripeSessionId?: string;
  customerAccessCode?: string;
  trackingCarrier?: string;
  trackingNumber?: string;
  status: OrderStatus;
  adminNotes: string;
  createdAt?: { seconds: number; nanoseconds: number } | Date | null;
  updatedAt?: { seconds: number; nanoseconds: number } | Date | null;
}

export interface CustomerCheckoutInput {
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  customerAddress: string;
  shippingAddress: ShippingAddress;
  customerNotes: string;
}

export type ReviewStatus = 'pending' | 'approved' | 'rejected';

export interface Review {
  id: string;
  authorName: string;
  orderFolio: string;
  aromaName: string;
  rating: number;
  comment: string;
  status: ReviewStatus;
  verifiedPurchase: boolean;
  createdAt?: { seconds: number; nanoseconds: number } | Date | null;
  updatedAt?: { seconds: number; nanoseconds: number } | Date | null;
}

export interface ReviewInput {
  authorName: string;
  orderFolio: string;
  aromaName: string;
  rating: number;
  comment: string;
}

export interface Collaborator {
  id: string;
  name: string;
  promoCode: string;
  commissionRate: number;
  accessCode: string;
  active: boolean;
  notes: string;
  createdAt?: { seconds: number; nanoseconds: number } | Date | null;
  updatedAt?: { seconds: number; nanoseconds: number } | Date | null;
}

export interface CollaboratorSale {
  id: string;
  folio: string;
  promoCode: string;
  subtotal: number;
  discount: number;
  netSale: number;
  total: number;
  itemCount: number;
  itemsSummary: string;
  paymentStatus: PaymentStatus;
  orderStatus: OrderStatus;
  createdAt?: { seconds: number; nanoseconds: number } | Date | null;
  updatedAt?: { seconds: number; nanoseconds: number } | Date | null;
}

export interface CustomerPortalReorderSpec {
  type: 'individual' | 'promo' | 'bodycare';
  size?: BottleSize;
  volume?: BottleSize;
  modelId?: string;
  concentrationKey?: ConcentrationKey;
  aromaNombre?: string;
  withFeromonas?: boolean;
  productId?: string;
  promoAromas?: Array<{
    nombre: string;
    quantity: number;
    withFeromonas: boolean;
  }>;
}

export interface CustomerPortalOrderItem {
  label: string;
  detail: string;
  quantity: number;
  total: number;
  reorderSpec?: CustomerPortalReorderSpec;
}

export interface CustomerPortalOrder {
  id: string;
  folio: string;
  customerAccessCode: string;
  customerFirstName: string;
  destinationSummary: string;
  itemsSummary: CustomerPortalOrderItem[];
  subtotal: number;
  discount: number;
  couponCode: string;
  shippingCost: number;
  freeShipping: boolean;
  total: number;
  paymentStatus: PaymentStatus;
  orderStatus: OrderStatus;
  trackingCarrier?: string;
  trackingNumber?: string;
  createdAt?: { seconds: number; nanoseconds: number } | Date | null;
  updatedAt?: { seconds: number; nanoseconds: number } | Date | null;
}

export interface SiteTelemetryDay {
  dateKey: string;
  visits: number;
  uniqueVisitors: number;
  pageViewsInicio: number;
  pageViewsPerfumes: number;
  pageViewsBodyCare: number;
  pageViewsReviews: number;
  pageViewsCollab: number;
  pageViewsAdmin: number;
  aromaSearches: number;
  aromaCacheHits: number;
  apiCatalogMediaCalls: number;
  apiCatalogAromasCalls: number;
  apiCollabLoginCalls: number;
  apiCheckoutCalls: number;
  ordersCreated: number;
  reviewsSubmitted: number;
  rateLimitBlocks: number;
  estFirestoreReads: number;
  estFirestoreWrites: number;
  readsFromMedia: number;
  readsFromAromas: number;
  readsFromAdmin: number;
  readsFromCollab: number;
  readsFromOrdersAndCoupons: number;
  readsSavedByCache: number;
  updatedAt?: string | null;
}

export interface TelemetryLiveEvent {
  id: string;
  timestamp: string;
  process: string;
  source: 'cache' | 'firestore' | 'blocked' | 'client';
  reads: number;
  writes: number;
  savedReads: number;
  detail: string;
}

export interface CatalogSnapshotHealth {
  exists: boolean;
  chunkCount: number;
  totalCount: number;
  availableCount: number;
  version: number | null;
  updatedAt: string | null;
}

export interface ServerCacheDiagnostics {
  aromasWarm: boolean;
  aromasCount: number;
  aromasFromSnapshot: boolean;
  aromasCachedAt: number | null;
  aromasExpiresAt: number | null;
  mediaWarm: boolean;
  mediaCachedAt: number | null;
  mediaExpiresAt: number | null;
  rateLimitActiveBuckets: number;
  rateLimitBlockedSinceBoot: number;
  serverStartedAt: number;
}

export interface AdminTelemetryPayload {
  projectId: string;
  databaseId: string;
  todayDateKey: string;
  quotaResetAtIso: string;
  quotaResetInSeconds: number;
  dailyReadQuota: number;
  dailyWriteQuota: number;
  days: SiteTelemetryDay[];
  snapshotHealth: CatalogSnapshotHealth;
  serverDiagnostics: ServerCacheDiagnostics;
  liveEvents: TelemetryLiveEvent[];
  warning?: string;
}



