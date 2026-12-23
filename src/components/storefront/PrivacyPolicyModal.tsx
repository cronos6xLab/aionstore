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
      className="fixed inset-0 z-50 bg-[#161412]/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white w-full sm:max-w-2xl rounded-t-[18px] sm:rounded-[18px] max-h-[90dvh] flex flex-col overflow-hidden border border-[#E5E5E5] shadow-boutique-modal"
      >
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-[#E5E5E5] flex items-center justify-between gap-4 bg-[#F7F7F7]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-[10px] bg-[#161412] text-[#D4B47A] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="font-serif text-2xl font-semibold text-[#161412] leading-tight truncate">
                Aviso de Privacidad Integral
              </h3>
              <p className="text-xs text-[#555555]">
                Aion Parfum · Protección de Datos Personales (LFPDPPP)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar aviso de privacidad"
            className="w-9 h-9 rounded-[8px] bg-white border border-[#E5E5E5] text-[#555555] hover:text-[#161412] hover:border-[#BDBDBD] flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Legal Content */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-5 text-sm text-[#555555] leading-relaxed">
          <div className="flex items-center justify-between gap-4 pb-4 border-b border-[#EFEFEF]">
            <BrandLogo variant="light" className="h-8" />
            <span className="text-[11px] font-medium uppercase tracking-[0.08em] text-[#737373]">
              Actualización · 2026
            </span>
          </div>

          <section className="space-y-2">
            <h4 className="text-sm font-semibold text-[#161412]">
              1. Identidad y domicilio del responsable
            </h4>
            <p>
              <strong className="text-[#161412]">Aion Parfum</strong> (en adelante &ldquo;Aion Perfumes&rdquo;),
              con operación comercial en México, es responsable del uso, resguardo y protección de los
              datos personales que nos proporciones al navegar, configurar pedidos, realizar pagos o
              dejar reseñas en nuestra tienda en línea, de conformidad con la Ley Federal de Protección
              de Datos Personales en Posesión de los Particulares (LFPDPPP).
            </p>
          </section>

          <section className="space-y-2">
            <h4 className="text-sm font-semibold text-[#161412]">
              2. Datos personales que recabamos
            </h4>
            <p>Para procesar y entregar tu pedido sin contratiempos, podemos solicitar:</p>
            <ul className="list-disc pl-5 space-y-1">
              <li>
                <strong className="text-[#161412]">Datos de identificación y contacto:</strong> nombre
                completo de quien recibe, correo electrónico y número telefónico / WhatsApp.
              </li>
              <li>
                <strong className="text-[#161412]">Datos de domicilio de entrega:</strong> calle, número
                exterior e interior, colonia, código postal, ciudad, estado y referencias de domicilio.
              </li>
              <li>
                <strong className="text-[#161412]">Datos de reseñas (opcionales):</strong> nombre público,
                calificación, comentario y, si deseas incluirlo, folio de pedido (el cual nunca se muestra
                públicamente).
              </li>
            </ul>
            <p className="text-xs text-[#737373]">
              No recabamos datos personales sensibles ni almacenamos números completos de tarjeta bancaria
              o códigos CVV en nuestros servidores.
            </p>
          </section>

          <section className="space-y-2">
            <h4 className="text-sm font-semibold text-[#161412]">
              3. Finalidades del tratamiento
            </h4>
            <p>
              <strong className="text-[#161412]">Finalidades primarias (necesarias):</strong> procesar tu
              compra, generar comprobantes de pago, coordinar la preparación y el envío con servicios de
              paquetería, brindarte seguimiento y soporte vía WhatsApp, y atender aclaraciones o garantías.
            </p>
            <p>
              <strong className="text-[#161412]">Finalidades secundarias (opcionales):</strong> mostrar tu
              reseña publicada en la tienda (sin exhibir datos privados) y enviarte avisos sobre
              disponibilidad de aromas o promociones únicamente si nos contactas o lo autorizas.
            </p>
          </section>

          <section className="bg-[#1B1815] text-white rounded-[12px] p-4 shadow-boutique-dark space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.08em] text-[#D4B47A]">
              <Lock className="w-3.5 h-3.5" />
              <span>Pagos cifrados y transferencias</span>
            </div>
            <p className="text-xs text-[#C5C5C5] leading-relaxed">
              Los pagos con tarjeta, Apple Pay, Google Pay y fichas OXXO se procesan directamente en la
              infraestructura certificada PCI-DSS de <strong className="text-white">Stripe</strong>. Tus
              datos de envío se comparten exclusivamente con las empresas de mensajería encargadas de
              entregar tu paquete y con los servicios de nube (Firebase) bajo reglas estrictas de acceso
              restringido. No vendemos ni rentamos tus datos a terceros.
            </p>
          </section>

          <section className="space-y-2">
            <h4 className="text-sm font-semibold text-[#161412]">
              4. Derechos ARCO y revocación del consentimiento
            </h4>
            <p>
              Tienes derecho a conocer qué datos personales tenemos de ti, para qué los utilizamos y las
              condiciones de uso (<strong className="text-[#161412]">Acceso</strong>); solicitar la
              corrección de tu información (<strong className="text-[#161412]">Rectificación</strong>);
              pedir que la eliminemos de nuestros registros (<strong className="text-[#161412]">Cancelación</strong>);
              así como oponerte a su uso para fines específicos (<strong className="text-[#161412]">Oposición</strong>).
              Puedes ejercer tus derechos ARCO en cualquier momento escribiéndonos directamente por nuestra
              línea oficial de atención.
            </p>
          </section>

          <section className="space-y-2">
            <h4 className="text-sm font-semibold text-[#161412]">
              5. Almacenamiento local y cambios al aviso
            </h4>
            <p>
              Utilizamos almacenamiento local del navegador para conservar los productos de tu carrito y
              verificar tu sesión de pago al regresar de Stripe. Cualquier actualización a este Aviso de
              Privacidad estará disponible permanentemente en esta misma sección.
            </p>
          </section>
        </div>

        {/* Footer */}
        <div className="px-5 sm:px-6 py-4 border-t border-[#E5E5E5] bg-[#F7F7F7] flex flex-col sm:flex-row items-center justify-between gap-3">
          <a
            href={arcoUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs font-medium text-[#8C6A3B] hover:underline inline-flex items-center gap-1.5"
          >
            <span>Ejercer derechos ARCO por WhatsApp</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
          <button
            type="button"
            onClick={onClose}
            className="w-full sm:w-auto min-h-[40px] px-5 py-2 bg-[#161412] hover:bg-[#2B2621] text-white text-sm font-medium rounded-[8px] transition-colors cursor-pointer"
          >
            Entendido
          </button>
        </div>
      </div>
    </div>
  );
}
