import { useState } from "react";
import { toast } from "sonner";
import { FileText } from "lucide-react";
import { orderApi } from "../../lib/api/order.api";
import { saveBlob } from "../../lib/api/export.api";
import { cn } from "../../utils/cn";

/**
 * Télécharge la facture PDF d'une commande payée.
 * guest : { email } pour une commande sans compte (même vérification que le suivi).
 */
export default function InvoiceButton({ order, guest, className }) {
  const [loading, setLoading] = useState(false);
  if (!order || order.payment_status !== "PAID") return null;

  const download = async () => {
    setLoading(true);
    try {
      const pdf = guest
        ? await orderApi.guestInvoice({ order_code: order.order_code, email: guest.email })
        : await orderApi.invoice(order.id);
      saveBlob(pdf, `facture-zariha-${order.order_code}.pdf`);
    } catch {
      toast.error("Facture indisponible pour le moment, réessayez.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <button
      onClick={download}
      disabled={loading}
      className={cn(
        "inline-flex items-center gap-1.5 text-xs border border-stone-200 px-3 py-1.5 text-stone-700 hover:bg-stone-50 hover:border-stone-400 transition-colors disabled:opacity-50",
        className
      )}
    >
      <FileText size={12} strokeWidth={1.5} />
      {loading ? "Préparation…" : "Télécharger la facture"}
    </button>
  );
}
