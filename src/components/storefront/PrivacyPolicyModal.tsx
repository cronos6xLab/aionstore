import { ExternalLink, Lock, ShieldCheck, X } from 'lucide-react';
import { buildWhatsAppSupportUrl } from '../../lib/pricing';
import { BrandLogo } from '../BrandLogo';

interface PrivacyPolicyModalProps {
  open: boolean;
  onClose: () => void;
  whatsappNumber: string;
}

export function PrivacyPolicyModal({
  open,
  onClose,
  whatsappNumber,
}: PrivacyPolicyModalProps) {
  if (!open) return null;

  const arcoUrl = buildWhatsAppSupportUrl(
    whatsappNumber,
    'una solicitud de derechos ARCO / Aviso de Privacidad'
  );

  return (
    <div
      className="fixed inset-0 z-50 bg-[#131316]/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white w-full sm:max-w-2xl rounded-t-[16px] sm:rounded-[16px] max-h-[90dvh] flex flex-col overflow-hidden border border-[#d9d9de] shadow-clerk-modal"
      >
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-[#d9d9de] flex items-center justify-between gap-4 bg-[#f7f7f8]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-[8px] bg-[#212126] text-[#5de3ff] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-lg sm:text-xl font-semibold text-[#131316] tracking-[-0.015em] truncate">
                Aviso de Privacidad Integral
              </h3>
              <p className="text-xs text-[#5e5f6e]">
                Aion Parfum · Protección de Datos Personales (LFPDPPP)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar aviso de privacidad"
            className="w-9 h-9 rounded-[6px] bg-white border border-[#d9d9de] text-[#5e5f6e] hover:text-[#131316] hover:border-[#9394a1] flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Legal Content */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-5 text-sm text-[#5e5f6e] leading-relaxed">
          <div className="flex items-center justify-between gap-4 pb-4 border-b border-[#eeeef0]">
            <BrandLogo variant="light" className="h-8" />
            <span className="font-mono text-[11px] text-[#747686] tracking-[0.06em]">
              ACTUALIZACIÓN · 2026
            </span>
          </div>

          <section className="space-y-2">
            <h4 className="text-sm font-semibold text-[#131316] tracking-[-0.01em]">
              1. Identidad y domicilio del responsable
            </h4>
            <p>
              <strong className="text-[#131316]">Aion Parfum</strong> (en adelante &ldquo;Aion Perfumes&rdquo;),
              con operación comercial en México, es responsable del uso, resguardo y protección de los
              datos personales que nos proporciones al navegar, configurar pedidos, realizar pagos o
              dejar reseñas en nuestra tienda en línea, de conformidad con la Ley Federal de Protección
              de Datos Personales en Posesión de los Particulares (LFPDPPP).
            </p>
          </section>

          <section className="space-y-2">
            <h4 className="text-sm font-semibold text-[#131316] tracking-[-0.01em]">
              2. Datos personales que recabamos
            </h4>
            <p>Para procesar y entregar tu pedido sin contratiempos, podemos solicitar:</p>
            <ul className="list-disc pl-5 space-y-1">
              <li>
                <strong className="text-[#131316]">Datos de identificación y contacto:</strong> nombre
                completo de quien recibe, correo electrónico y número telefónico / WhatsApp.
              </li>
              <li>
                <strong className="text-[#131316]">Datos de domicilio de entrega:</strong> calle, número
                exterior e interior, colonia, código postal, ciudad, estado y referencias de domicilio.
              </li>
              <li>
                <strong className="text-[#131316]">Datos de reseñas (opcionales):</strong> nombre público,
                calificación, comentario y, si deseas incluirlo, folio de pedido (el cual nunca se muestra
                públicamente).
              </li>
            </ul>
            <p className="text-xs text-[#747686]">
              No recabamos datos personales sensibles ni almacenamos números completos de tarjeta bancaria
              o códigos CVV en nuestros servidores.
            </p>
          </section>

          <section className="space-y-2">
            <h4 className="text-sm font-semibold text-[#131316] tracking-[-0.01em]">
              3. Finalidades del tratamiento
            </h4>
            <p>
              <strong className="text-[#131316]">Finalidades primarias (necesarias):</strong> procesar tu
              compra, generar comprobantes de pago, coordinar la preparación y el envío con servicios de
              paquetería, brindarte seguimiento y soporte vía WhatsApp, y atender aclaraciones o garantías.
            </p>
            <p>
              <strong className="text-[#131316]">Finalidades secundarias (opcionales):</strong> mostrar tu
              reseña publicada en la tienda (sin exhibir datos privados) y enviarte avisos sobre
              disponibilidad de aromas o promociones únicamente si nos contactas o lo autorizas.
            </p>
          </section>

          <section className="bg-[#212126] text-white rounded-[12px] p-4 shadow-clerk-dark space-y-2">
            <div className="flex items-center gap-2 text-xs font-mono tracking-[0.06em] text-[#5de3ff]">
              <Lock className="w-3.5 h-3.5" />
              <span>PAGOS CIFRADOS Y TRANSFERENCIAS</span>
            </div>
            <p className="text-xs text-[#9394a1] leading-relaxed">
              Los pagos con tarjeta, Apple Pay, Google Pay y fichas OXXO se procesan directamente en la
              infraestructura certificada PCI-DSS de <strong className="text-white">Stripe</strong>. Tus
              datos de envío se comparten exclusivamente con las empresas de mensajería encargadas de
              entregar tu paquete y con los servicios de nube (Firebase) bajo reglas estrictas de acceso
              restringido. No vendemos ni rentamos tus datos a terceros.
            </p>
          </section>

          <section className="space-y-2">
            <h4 className="text-sm font-semibold text-[#131316] tracking-[-0.01em]">
              4. Derechos ARCO y revocación del consentimiento
            </h4>
            <p>
              Tienes derecho a conocer qué datos personales tenemos de ti, para qué los utilizamos y las
              condiciones de uso (<strong className="text-[#131316]">Acceso</strong>); solicitar la
              corrección de tu información (<strong className="text-[#131316]">Rectificación</strong>);
              pedir que la eliminemos de nuestros registros (<strong className="text-[#131316]">Cancelación</strong>);
              así como oponerte a su uso para fines específicos (<strong className="text-[#131316]">Oposición</strong>).
              Puedes ejercer tus derechos ARCO en cualquier momento escribiéndonos directamente por nuestra
              línea oficial de atención.
            </p>
          </section>

          <section className="space-y-2">
            <h4 className="text-sm font-semibold text-[#131316] tracking-[-0.01em]">
              5. Almacenamiento local y cambios al aviso
            </h4>
            <p>
              Utilizamos almacenamiento local del navegador (<span className="font-mono text-xs text-[#131316]">localStorage</span> y{' '}
              <span className="font-mono text-xs text-[#131316]">sessionStorage</span>) únicamente para conservar
              los productos de tu carrito y verificar tu sesión de pago al regresar de Stripe. Cualquier
              actualización a este Aviso de Privacidad estará disponible permanentemente en esta misma sección.
            </p>
          </section>
        </div>

        {/* Footer */}
        <div className="px-5 sm:px-6 py-4 border-t border-[#d9d9de] bg-[#f7f7f8] flex flex-col sm:flex-row items-center justify-between gap-3">
          <a
            href={arcoUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs font-medium text-[#6c47ff] hover:underline inline-flex items-center gap-1.5"
          >
            <span>Ejercer derechos ARCO por WhatsApp</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
          <button
            type="button"
            onClick={onClose}
            className="w-full sm:w-auto min-h-[40px] px-5 py-2 bg-[#6c47ff] hover:bg-[#5b38eb] text-white text-sm font-medium rounded-[6px] shadow-clerk-violet transition-colors cursor-pointer"
          >
            Entendido
          </button>
        </div>
      </div>
    </div>
  );
}
