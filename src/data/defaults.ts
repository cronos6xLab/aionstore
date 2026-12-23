import type {
  Aroma,
  BodyCareProduct,
  BottleModel,
  ConcentrationMeta,
  PromoCode,
  StoreConfig,
} from '../types';

export const GENERATED_IMAGES = {
  hero: '/src/assets/images/hero_aion_perfumes_1795505552516.jpg',
  bottleClassic: '/src/assets/images/bottle_classic_minimal_1795505552229.jpg',
  bottleGold: '/src/assets/images/bottle_gold_signature_1795505551962.jpg',
  bottleCrystal: '/src/assets/images/bottle_crystal_artisan_1795505551828.jpg',
  bodyCream: '/src/assets/images/bodycare_organic_cream_1795505550234.jpg',
  bodyDeo: '/src/assets/images/bodycare_organic_deo_1795505551871.jpg',
} as const;

export const CONCENTRATIONS: ConcentrationMeta[] = [
  {
    key: 'edp',
    label: 'EDP',
    desc: 'Eau de Parfum 24%',
    intensity: 1,
    longevity: '6–8 h',
  },
  {
    key: '33',
    label: 'Parfum',
    desc: 'Concentración 33%',
    intensity: 2,
    longevity: '8–10 h',
  },
  {
    key: '42',
    label: 'Parfum Premium',
    desc: 'Alta concentración 42%',
    intensity: 3,
    longevity: '10–12 h',
  },
  {
    key: '50',
    label: 'Extrait',
    desc: 'Máxima intensidad 50%',
    intensity: 4,
    longevity: '12+ h',
  },
];

export const DEFAULT_STORE_CONFIG: StoreConfig = {
  whatsappNumber: '528138917727',
  heroTitle: 'Perfume Concentrado',
  heroSubtitle: 'Longevidad · Alta Estela · Inspiración de Alta Perfumería',
  heroImage: GENERATED_IMAGES.hero,
  ratingText: '4.8 (1,623 reseñas verificadas)',
  freeShippingThreshold: 1200,
  shippingCost: 149,
  feromonasRate: 0.06,
  announcements: [
    'Envío gratis superando $1,200 MXN o en cualquier paquete',
    'Alta concentración · Larga duración · Alta estela',
    'Aromas inspirados en las mejores casas del mundo',
    'Cuidado corporal orgánico personalizable con tu aroma favorito',
  ],
  concPrices: {
    '30ml': { edp: 126, '33': 168, '42': 210, '50': 252 },
    '100ml': { edp: 420, '33': 504, '42': 630, '50': 756 },
  },
  packages: {
    '30ml': {
      active: true,
      required: 6,
      payFor: 5,
      badge: 'Más vendido',
      freeShipping: true,
    },
    '100ml': {
      active: true,
      required: 4,
      payFor: 3,
      badge: 'Ahorro 25%',
      freeShipping: true,
    },
  },
  legalNotice:
    'En Aion Perfumes comercializamos perfumes inspirados en diseñadores y casas reconocidas conforme al Art. 213 de la Ley de Propiedad Industrial. No somos titulares de las marcas registradas; todos los nombres de diseñadores pertenecen a sus respectivos propietarios. Nuestros productos son interpretaciones olfativas de alta concentración.',
  availabilityNotice:
    'Algunos aromas están sujetos a disponibilidad en tienda. Si algún aroma seleccionado se agota temporalmente, te contactaremos por WhatsApp para ofrecerte alternativas de la misma familia olfativa.',
};

export const DEFAULT_BOTTLES: BottleModel[] = [
  { id: '30-1', size: '30ml', name: 'Frasco Clásico 30ml', extra: 0, image: GENERATED_IMAGES.bottleClassic, active: true, sortOrder: 1 },
  { id: '30-2', size: '30ml', name: 'Frasco Elegante 30ml', extra: 15, image: GENERATED_IMAGES.bottleClassic, active: true, sortOrder: 2 },
  { id: '30-3', size: '30ml', name: 'Frasco Dorado 30ml', extra: 30, image: GENERATED_IMAGES.bottleGold, active: true, sortOrder: 3 },
  { id: '30-4', size: '30ml', name: 'Frasco Cristal 30ml', extra: 45, image: GENERATED_IMAGES.bottleCrystal, active: true, sortOrder: 4 },
  { id: '30-5', size: '30ml', name: 'Frasco Premium 30ml', extra: 60, image: GENERATED_IMAGES.bottleGold, active: true, sortOrder: 5 },
  { id: '30-6', size: '30ml', name: 'Frasco Signature 30ml', extra: 75, image: GENERATED_IMAGES.bottleCrystal, active: true, sortOrder: 6 },
  { id: '100-1', size: '100ml', name: 'Frasco Clásico 100ml', extra: 0, image: GENERATED_IMAGES.bottleClassic, active: true, sortOrder: 1 },
  { id: '100-2', size: '100ml', name: 'Frasco Elegante 100ml', extra: 30, image: GENERATED_IMAGES.bottleClassic, active: true, sortOrder: 2 },
  { id: '100-3', size: '100ml', name: 'Frasco Dorado 100ml', extra: 60, image: GENERATED_IMAGES.bottleGold, active: true, sortOrder: 3 },
  { id: '100-4', size: '100ml', name: 'Frasco Cristal 100ml', extra: 90, image: GENERATED_IMAGES.bottleCrystal, active: true, sortOrder: 4 },
  { id: '100-5', size: '100ml', name: 'Frasco Premium 100ml', extra: 120, image: GENERATED_IMAGES.bottleGold, active: true, sortOrder: 5 },
  { id: '100-6', size: '100ml', name: 'Frasco Signature 100ml', extra: 150, image: GENERATED_IMAGES.bottleCrystal, active: true, sortOrder: 6 },
];

export const DEFAULT_BODY_CARE: BodyCareProduct[] = [
  {
    id: 'crema',
    name: 'Crema Corporal 50ml',
    description: 'Hidratación profunda de absorción rápida perfumada con tu aroma favorito.',
    price: 129,
    image: GENERATED_IMAGES.bodyCream,
    active: true,
    sortOrder: 1,
  },
  {
    id: 'deo-rollon',
    name: 'Desodorante Roll-on 50ml',
    description: 'Fórmula suave sin aluminio con fijación prolongada de tu fragancia.',
    price: 129,
    image: GENERATED_IMAGES.bodyDeo,
    active: true,
    sortOrder: 2,
  },
  {
    id: 'balsamo',
    name: 'Bálsamo Orgánico Corporal',
    description: 'Manteca botánica nutritiva ideal para potenciar la estela del perfume.',
    price: 149,
    image: GENERATED_IMAGES.bodyCream,
    active: true,
    sortOrder: 3,
  },
  {
    id: 'deo-barra',
    name: 'Desodorante Orgánico en Barra',
    description: 'Protección natural de larga duración con textura seca y aroma personalizable.',
    price: 139,
    image: GENERATED_IMAGES.bodyDeo,
    active: true,
    sortOrder: 4,
  },
];

export const DEFAULT_PROMO_CODES: PromoCode[] = [
  { id: 'A10N', code: 'A10N', discount: 10, type: 'percent', description: '10% de descuento', active: true },
  { id: 'RC64', code: 'RC64', discount: 10, type: 'percent', description: '10% de descuento', active: true },
  { id: 'J10EC', code: 'J10EC', discount: 10, type: 'percent', description: '10% de descuento', active: true },
  { id: 'HT10', code: 'HT10', discount: 10, type: 'percent', description: '10% de descuento', active: true },
  { id: 'AT10', code: 'AT10', discount: 10, type: 'percent', description: '10% de descuento', active: true },
  { id: 'PECH10', code: 'PECH10', discount: 10, type: 'percent', description: '10% de descuento', active: true },
  { id: 'DT10', code: 'DT10', discount: 10, type: 'percent', description: '10% de descuento', active: true },
  { id: 'DOSH10', code: 'DOSH10', discount: 10, type: 'percent', description: '10% de descuento', active: true },
  { id: 'L10S', code: 'L10S', discount: 10, type: 'percent', description: '10% de descuento', active: true },
  { id: 'HAMMSYK', code: 'HAMMSYK', discount: 10, type: 'percent', description: '10% de descuento', active: true },
  { id: 'AION15X', code: 'AION15X', discount: 1, type: 'percent', description: '1% de descuento', active: true },
  { id: 'MOM10', code: 'MOM10', discount: 10, type: 'percent', description: '10% de descuento', active: true },
];

export const DEFAULT_AROMAS: Aroma[] = [
  { id: 'D0302NA', codigo: 'D0302NA', nombre: '9AM POUR FEMME DE AFNAN', brand: 'AFNAN', familia: 'Oriental', caracter_energetico: 'Cálido, sensual, femenino, nocturno', available: true },
  { id: 'C0208NA', codigo: 'C0208NA', nombre: '9PM DE AFNAN', brand: 'AFNAN', familia: 'Ámbar Vainilla', caracter_energetico: 'Seductor, cálido, envolvente, nocturno', available: true },
  { id: 'C0271NA', codigo: 'C0271NA', nombre: '9PM ELIXIR BY AFNAN', brand: 'AFNAN', familia: 'Oriental Especiada', caracter_energetico: 'Intenso, opulento, nocturno, magnético', available: true },
  { id: 'DP02864', codigo: 'DP02864', nombre: 'MILLION GOLD FOR HER', brand: 'RABANNE', familia: 'Floral', caracter_energetico: 'Cálido, floral, oro, nocturno', available: true },
  { id: 'U0540MF', codigo: 'U0540MF', nombre: 'BACCARAT ROUGE 540', brand: 'MAISON FRANCIS KURKDJIAN', familia: 'Ámbar Floral', caracter_energetico: 'Luminoso, dulce resinoso, lujoso, unisex', available: true },
  { id: 'C0118DI', codigo: 'C0118DI', nombre: 'SAUVAGE ELIXIR', brand: 'DIOR', familia: 'Aromática Especiada', caracter_energetico: 'Fresco especiado, masculino, potente, nocturno', available: true },
  { id: 'C0315CR', codigo: 'C0315CR', nombre: 'AVENTUS', brand: 'CREED', familia: 'Chipre Frutal', caracter_energetico: 'Elegante, ahumado cítrico, liderazgo, versátil', available: true },
  { id: 'D0412YS', codigo: 'D0412YS', nombre: 'LIBRE INTENSE', brand: 'YVES SAINT LAURENT', familia: 'Ámbar Fougère', caracter_energetico: 'Audaz, lavanda avainillada, elegante, tarde-noche', available: true },
  { id: 'U0812LT', codigo: 'U0812LT', nombre: 'KHAMRAH', brand: 'LATTAFA', familia: 'Ámbar Vainilla', caracter_energetico: 'Gourmand especiado, canela, cálido, festivo', available: true },
  { id: 'C0440JP', codigo: 'C0440JP', nombre: 'LE MALE ELIXIR', brand: 'JEAN PAUL GAULTIER', familia: 'Oriental Especiada', caracter_energetico: 'Miel, tabaco suave, adictivo, nocturno', available: true },
  { id: 'D0518CH', codigo: 'D0518CH', nombre: 'GOOD GIRL BLUSH', brand: 'CAROLINA HERRERA', familia: 'Floral', caracter_energetico: 'Romántico, empolvado, femenino, diario', available: true },
  { id: 'U0610LV', codigo: 'U0610LV', nombre: 'IMAGINATION', brand: 'LOUIS VUITTON', familia: 'Cítrica Aromática', caracter_energetico: 'Limpio, té negro cítrico, sofisticado, diario', available: true },
];
