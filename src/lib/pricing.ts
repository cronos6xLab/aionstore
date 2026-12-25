import type {
  Aroma,
  BottleModel,
  BottleSize,
  CartItem,
  ConcentrationKey,
  CustomerCheckoutInput,
  Order,
  PromoAromaSelection,
  PromoCode,
  ShippingAddress,
  StoreConfig,
} from '../types';

export const MEXICAN_STATES: string[] = [
  'Aguascalientes',
  'Baja California',
  'Baja California Sur',
  'Campeche',
  'Chiapas',
  'Chihuahua',
  'Ciudad de México',
  'Coahuila',
  'Colima',
  'Durango',
  'Estado de México',
  'Guanajuato',
  'Guerrero',
  'Hidalgo',
  'Jalisco',
  'Michoacán',
  'Morelos',
  'Nayarit',
  'Nuevo León',
  'Oaxaca',
  'Puebla',
  'Querétaro',
  'Quintana Roo',
  'San Luis Potosí',
  'Sinaloa',
  'Sonora',
  'Tabasco',
  'Tamaulipas',
  'Tlaxcala',
  'Veracruz',
  'Yucatán',
  'Zacatecas',
];

export function formatShippingAddressLine(addr: ShippingAddress): string {
  const numPart = addr.interiorNumber.trim()
    ? `#${addr.exteriorNumber.trim()} Int. ${addr.interiorNumber.trim()}`
    : `#${addr.exteriorNumber.trim()}`;
  const refPart = addr.references.trim() ? ` (Ref: ${addr.references.trim()})` : '';
  return `${addr.street.trim()} ${numPart}, Col. ${addr.neighborhood.trim()}, C.P. ${addr.postalCode.trim()}, ${addr.city.trim()}, ${addr.state.trim()}${refPart}`;
}

export function formatMXN(amount: number): string {
  return new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(amount) ? amount : 0);
}

export function getUnitBasePrice(
  config: StoreConfig,
  size: BottleSize,
  conc: ConcentrationKey,
  bottle?: BottleModel
): number {
  const baseConc = config.concPrices?.[size]?.[conc] ?? 0;
  const extra = bottle?.extra ?? 0;
  return baseConc + extra;
}

export function calculatePackageTotal(
  basePrice: number,
  payFor: number,
  feromonasRate: number,
  selections: PromoAromaSelection[]
): number {
  const feromonasCount = selections.reduce(
    (sum, item) => sum + (item.withFeromonas ? item.quantity : 0),
    0
  );
  const paidFeromonas = Math.min(feromonasCount, payFor);
  return basePrice * payFor + paidFeromonas * basePrice * feromonasRate;
}

export function calculateDiscount(subtotal: number, coupon: PromoCode | null): number {
  if (!coupon || !coupon.active || subtotal <= 0) return 0;
  if (coupon.type === 'percent') {
    return Math.min(subtotal, subtotal * (coupon.discount / 100));
  }
  return Math.min(subtotal, coupon.discount);
}

export function getTotalCartUnits(items: CartItem[]): number {
  return items.reduce((sum, item) => {
    if (item.type === 'promo') {
      return sum + Math.max(1, Math.round(item.required || 1));
    }
    return sum + Math.max(1, Math.round(item.quantity || 1));
  }, 0);
}

export function getCarrierTrackingUrl(carrier: string, trackingNumber: string): string {
  const num = trackingNumber.trim().replace(/\s+/g, '');
  if (!num) return '';
  const enc = encodeURIComponent(num);
  const c = carrier.trim().toLowerCase();
  if (c.includes('estafeta')) {
    return `https://cs.estafeta.com/es/Tracking/searchByGet?wayBill=${enc}&wayBillType=0&isParcelCv=False`;
  }
  if (c.includes('dhl')) {
    return `https://www.dhl.com/mx-es/home/rastreo.html?tracking-id=${enc}`;
  }
  if (c.includes('fedex')) {
    return `https://www.fedex.com/fedextrack/?trknbr=${enc}`;
  }
  if (c.includes('redpack')) {
    return `https://www.redpack.com.mx/es/rastreo/?guias=${enc}`;
  }
  if (c.includes('j&t') || c.includes('jt')) {
    return `https://www.jtexpress.mx/trajectoryQuery?waybillNo=${enc}`;
  }
  if (c.includes('paquetexpress')) {
    return `https://www.paquetexpress.com.mx/rastreo/${enc}`;
  }
  if (c.includes('correos') || c.includes('sepomex')) {
    return `https://www.correosdemexico.gob.mx/SSLServicios/SeguimientoEnvio/Seguimiento.aspx`;
  }
  if (c.includes('ups')) {
    return `https://www.ups.com/track?loc=es_MX&tracknum=${enc}`;
  }
  return `https://t.17track.net/es#nums=${enc}`;
}

export function calculateCartTotals(
  items: CartItem[],
  coupon: PromoCode | null,
  config: StoreConfig
) {
  const subtotal = items.reduce((sum, item) => sum + item.total, 0);
  const discount = calculateDiscount(subtotal, coupon);
  const subtotalAfterDiscount = Math.max(0, subtotal - discount);
  const hasFreeShippingPromo = items.some(
    (item) =>
      item.type === 'promo' &&
      (config.packages?.[item.volume]?.freeShipping ?? true)
  );
  const freeShipping =
    items.length > 0 &&
    (subtotalAfterDiscount >= config.freeShippingThreshold || hasFreeShippingPromo);
  const shippingCost = items.length === 0 || freeShipping ? 0 : config.shippingCost;
  const total = subtotalAfterDiscount + shippingCost;
  const missingForFreeShipping = Math.max(
    0,
    config.freeShippingThreshold - subtotalAfterDiscount
  );
  const freeShippingProgress =
    config.freeShippingThreshold > 0
      ? Math.min(100, (subtotalAfterDiscount / config.freeShippingThreshold) * 100)
      : 100;

  return {
    subtotal,
    discount,
    subtotalAfterDiscount,
    freeShipping,
    shippingCost,
    total,
    missingForFreeShipping,
    freeShippingProgress,
  };
}

export function generateOrderFolio(): string {
  const now = new Date();
  const yy = String(now.getFullYear()).slice(-2);
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `AION-${yy}${mm}${dd}-${rand}`;
}

export function buildWhatsAppOrderMessage(
  folio: string,
  customer: CustomerCheckoutInput,
  items: CartItem[],
  totals: {
    subtotal: number;
    discount: number;
    shippingCost: number;
    freeShipping: boolean;
    total: number;
  },
  couponCode: string
): string {
  const now = new Date();
  const fecha = now.toLocaleDateString('es-MX', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
  const hora = now.toLocaleTimeString('es-MX', {
    hour: '2-digit',
    minute: '2-digit',
  });

  let msg = `*NUEVO PEDIDO — Aion Perfumes*\n`;
  msg += `Folio: *${folio}*\n`;
  msg += `Fecha: ${fecha} · ${hora}\n`;
  msg += `Cliente: ${customer.customerName}\n`;
  msg += `Teléfono: ${customer.customerPhone}\n`;
  if (customer.customerAddress.trim()) {
    msg += `Entrega: ${customer.customerAddress.trim()}\n`;
  }
  if (customer.customerNotes.trim()) {
    msg += `Notas: ${customer.customerNotes.trim()}\n`;
  }
  msg += `━━━━━━━━━━━━━━━━━━━━━\n\n`;

  items.forEach((item, index) => {
    if (item.type === 'individual') {
      msg += `*${index + 1}. [${item.aromaCodigo}] ${item.aromaNombre}*\n`;
      msg += `   ${item.modelName} · ${item.concentrationLabel}`;
      if (item.withFeromonas) msg += ` · +Feromonas`;
      msg += ` ×${item.quantity}\n`;
      msg += `   ${formatMXN(item.total)} MXN\n\n`;
    } else if (item.type === 'promo') {
      msg += `*${index + 1}. PAQUETE ${item.required}×${item.payFor} (${item.volume})*\n`;
      msg += `   Frasco: ${item.modelName} · ${item.concentrationLabel}\n`;
      item.aromas.forEach((a) => {
        msg += `   • ${a.codigo} ${a.nombre} ×${a.quantity}${a.withFeromonas ? ' (+Feromonas)' : ''}\n`;
      });
      msg += `   Total paquete: ${formatMXN(item.total)} MXN\n\n`;
    } else if (item.type === 'bodycare') {
      msg += `*${index + 1}. ${item.productName}*\n`;
      msg += `   Aroma: [${item.aromaCodigo}] ${item.aromaNombre} ×${item.quantity}\n`;
      msg += `   ${formatMXN(item.total)} MXN\n\n`;
    }
  });

  msg += `━━━━━━━━━━━━━━━━━━━━━\n`;
  if (couponCode && totals.discount > 0) {
    msg += `Cupón ${couponCode}: -${formatMXN(totals.discount)}\n`;
  }
  msg += `Envío: ${totals.freeShipping ? '*GRATIS*' : formatMXN(totals.shippingCost)}\n`;
  msg += `*TOTAL: ${formatMXN(totals.total)} MXN*\n`;
  return msg;
}

export function buildWhatsAppUrl(phoneNumber: string, message: string): string {
  const cleanNumber = phoneNumber.replace(/[^0-9]/g, '');
  return `https://wa.me/${cleanNumber}?text=${encodeURIComponent(message)}`;
}

export function buildWhatsAppSupportUrl(
  storeWhatsappNumber: string,
  context?: string
): string {
  const baseText = context
    ? `Hola equipo de Aion Perfumes, necesito soporte con ${context}.`
    : 'Hola equipo de Aion Perfumes, tengo una consulta sobre los perfumes o mi pedido.';
  return buildWhatsAppUrl(storeWhatsappNumber, baseText);
}

export function buildWhatsAppOrderNotificationOptInUrl(
  storeWhatsappNumber: string,
  params: {
    folio: string;
    customerName: string;
    paymentStatusLabel: string;
    total: number;
    shippingAddress?: string;
  }
): string {
  let msg = `Hola Aion Perfumes, deseo activar las notificaciones por WhatsApp para mi pedido.\n\n`;
  msg += `Folio: *${params.folio}*\n`;
  if (params.customerName) msg += `Cliente: ${params.customerName}\n`;
  msg += `Estado del pago: ${params.paymentStatusLabel}\n`;
  msg += `Total: ${formatMXN(params.total)} MXN\n`;
  if (params.shippingAddress) {
    msg += `Dirección registrada: ${params.shippingAddress}\n`;
  }
  msg += `\nPor favor envíenme por este medio las actualizaciones y guía de envío.`;
  return buildWhatsAppUrl(storeWhatsappNumber, msg);
}

export function buildCustomerFollowUpUrl(order: Order): string {
  const cleanPhone = order.customerPhone.replace(/[^0-9]/g, '');
  const fullPhone = cleanPhone.length === 10 ? `52${cleanPhone}` : cleanPhone;

  let text = `Hola ${order.customerName}, te escribimos de *Aion Perfumes* sobre tu pedido *${order.folio}*:\n\n`;

  if (order.status === 'confirmado') {
    text += `✅ Tu pago ha sido confirmado (${formatMXN(order.total)} MXN). Ya estamos preparando tus fragancias.`;
  } else if (order.status === 'preparando') {
    text += `🧪 Tu pedido está en preparación artesanal. Te avisaremos en cuanto salga a paquetería.`;
  } else if (order.status === 'enviado') {
    text += `📦 ¡Tu pedido ya fue enviado!`;
    if (order.customerAddress) {
      text += `\nDestino: ${order.customerAddress}`;
    }
    if (order.trackingCarrier?.trim()) {
      text += `\nPaquetería: ${order.trackingCarrier.trim()}`;
    }
    if (order.trackingNumber?.trim()) {
      text += `\nNúmero de guía: *${order.trackingNumber.trim()}*`;
      const trackUrl = getCarrierTrackingUrl(
        order.trackingCarrier || '',
        order.trackingNumber
      );
      if (trackUrl) {
        text += `\nRastreo: ${trackUrl}`;
      }
    }
  } else if (order.status === 'entregado') {
    text += `✨ Tu pedido fue marcado como entregado. ¡Gracias por elegir Aion Perfumes! Si tienes cualquier duda, escríbenos por aquí.`;
  } else if (order.status === 'cancelado') {
    text += `Tu pedido *${order.folio}* fue actualizado a cancelado. Si requieres asistencia, estamos para ayudarte por este medio.`;
  } else {
    text += `Estado actual: pendiente (${formatMXN(order.total)} MXN). Si tienes alguna duda con tu pago o envío, respóndenos por aquí.`;
  }

  return `https://wa.me/${fullPhone}?text=${encodeURIComponent(text)}`;
}

function escapeCsvCell(val: unknown): string {
  let str = String(val ?? '');
  // Neutralize spreadsheet formula triggers (=, +, -, @, tab, CR) even after leading whitespace
  if (/^[\s]*[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportOrdersToCsv(orders: Order[]): string {
  const escape = escapeCsvCell;
  const header =
    'folio,fecha,cliente,telefono,direccion,articulos,cupon,subtotal,descuento,envio,total,estado,paqueteria,guia_rastreo,notas_admin';
  const rows = orders.map((o) => {
    let dateStr = '';
    if (o.createdAt instanceof Date) {
      dateStr = o.createdAt.toISOString();
    } else if (o.createdAt && typeof o.createdAt === 'object' && 'seconds' in o.createdAt) {
      dateStr = new Date(o.createdAt.seconds * 1000).toISOString();
    }
    const itemsSummary = (o.items || [])
      .map((item) => {
        if (item.type === 'individual') {
          return `[${item.aromaCodigo}] ${item.aromaNombre} (${item.modelName} ${item.concentrationLabel}) x${item.quantity}`;
        }
        if (item.type === 'promo') {
          return `Paquete ${item.required}x${item.payFor} ${item.volume} (${item.aromas.map((a) => `${a.codigo}x${a.quantity}`).join(' ')})`;
        }
        return `${item.productName} [${item.aromaCodigo}] x${item.quantity}`;
      })
      .join(' | ');
    return [
      escape(o.folio),
      escape(dateStr),
      escape(o.customerName),
      escape(o.customerPhone),
      escape(o.customerAddress),
      escape(itemsSummary),
      escape(o.couponCode),
      escape(o.subtotal.toFixed(2)),
      escape(o.discount.toFixed(2)),
      escape(o.shippingCost.toFixed(2)),
      escape(o.total.toFixed(2)),
      escape(o.status),
      escape(o.trackingCarrier || ''),
      escape(o.trackingNumber || ''),
      escape(o.adminNotes),
    ].join(',');
  });
  return [header, ...rows].join('\n');
}

export function sanitizeDocId(raw: string): string {
  const cleaned = raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '_')
    .slice(0, 80);
  return cleaned || `ID_${Date.now()}`;
}

export function parseAromasCsv(
  csvText: string
): Array<Omit<Aroma, 'id' | 'updatedAt'>> {
  const lines = csvText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];

  const splitCsvLine = (line: string): string[] => {
    const result: string[] = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i += 1) {
      const char = line[i];
      if (char === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          inQuotes = !inQuotes;
        }
      } else if ((char === ',' || char === ';') && !inQuotes) {
        result.push(current.trim());
        current = '';
      } else {
        current += char;
      }
    }
    result.push(current.trim());
    return result;
  };

  const firstCols = splitCsvLine(lines[0]).map((c) => c.toLowerCase());
  const hasHeader =
    firstCols.some((c) => c.includes('codigo') || c.includes('código')) &&
    firstCols.some((c) => c.includes('nombre'));

  const startIdx = hasHeader ? 1 : 0;
  const parsed: Array<Omit<Aroma, 'id' | 'updatedAt'>> = [];

  for (let i = startIdx; i < lines.length; i += 1) {
    const cols = splitCsvLine(lines[i]);
    const codigo = (cols[0] || '').trim().toUpperCase().slice(0, 40);
    const nombre = (cols[1] || '').trim().slice(0, 160);
    const brand = (cols[2] || 'AION').trim().slice(0, 100);
    const familia = (cols[3] || 'Oriental').trim().slice(0, 80);
    const caracter = (cols[4] || '').trim().slice(0, 240);
    const availRaw = (cols[5] || 'true').trim().toLowerCase();
    const available = !['false', '0', 'no', 'agotado'].includes(availRaw);

    if (codigo && nombre) {
      parsed.push({
        codigo,
        nombre,
        brand,
        familia,
        caracter_energetico: caracter,
        available,
      });
    }
  }
  return parsed;
}

export function exportAromasToCsv(aromas: Aroma[]): string {
  const escape = escapeCsvCell;
  const header = 'codigo,nombre,brand,familia,caracter_energetico,available';
  const rows = aromas.map((a) =>
    [
      escape(a.codigo),
      escape(a.nombre),
      escape(a.brand),
      escape(a.familia),
      escape(a.caracter_energetico || ''),
      a.available ? 'true' : 'false',
    ].join(',')
  );
  return [header, ...rows].join('\n');
}

export async function compressImageFileToDataUrl(
  file: File,
  maxDimension = 600,
  quality = 0.78
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer el archivo de imagen.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Formato de imagen no válido.'));
      img.onload = () => {
        const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('No se pudo procesar la imagen.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        if (dataUrl.length > 190000) {
          resolve(canvas.toDataURL('image/jpeg', 0.55));
        } else {
          resolve(dataUrl);
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
