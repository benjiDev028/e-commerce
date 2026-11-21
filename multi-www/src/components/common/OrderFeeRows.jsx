import { formatPrice } from "../../utils/formatPrice";

const pct = (v) => `${Number(v).toLocaleString("fr-FR", { maximumFractionDigits: 2 })} %`;

/**
 * Lignes de pied de tableau (après « Total ») : ce que le client a payé se
 * décompose en prix fixés par la boutique + frais de service.
 * showSplit : détail MaishaPay / Zariha (admin).
 * Rien pour les commandes antérieures aux frais client.
 */
export default function OrderFeeRows({ order, colSpan = 4, showSplit = false }) {
  if (order?.seller_subtotal == null) return null;
  const cur = order.currency ?? "USD";
  const row = (label, amount, strong = false) => (
    <tr key={label} className="bg-stone-50/50">
      <td colSpan={colSpan} className={`px-6 py-2 text-xs text-right ${strong ? "text-stone-900 font-medium" : "text-stone-500"}`}>{label}</td>
      <td className={`px-6 py-2 text-xs ${strong ? "text-stone-900 font-semibold" : "text-stone-500"}`}>{formatPrice(Number(amount ?? 0), cur)}</td>
    </tr>
  );
  return (
    <>
      {row("dont frais de service (payés par le client)", order.service_fee_amount)}
      {showSplit && order.maishapay_fee_amount != null &&
        row(`· MaishaPay ${pct(order.maishapay_fee_pct ?? 0)}`, order.maishapay_fee_amount)}
      {showSplit && order.zariha_fee_amount != null &&
        row(`· Zariha ${pct(order.zariha_fee_pct ?? 0)}`, order.zariha_fee_amount)}
      {row("Prix fixés par la boutique", order.seller_subtotal, true)}
    </>
  );
}
