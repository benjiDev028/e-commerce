import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AlertTriangle } from "lucide-react";
import { adminFinanceApi } from "../../../lib/api/finance.api";
import { ROUTES } from "../../../constants/routes";
import { formatPrice } from "../../../utils/formatPrice";
import { apiErrorMessage } from "../../../utils/apiErrors";
import Modal from "../../../components/ui/Modal";

// Client débité deux fois : MaishaPay n'annule pas une ancienne tentative quand
// une nouvelle est lancée. L'argent en trop reste chez Zariha (jamais versé à la
// boutique) : l'admin le rend depuis l'espace MaishaPay puis le marque ici.
export default function DuplicateChargesPanel() {
  const qc = useQueryClient();
  const [target, setTarget] = useState(null); // { row, dup }
  const [reference, setReference] = useState("");

  const { data: rows = [] } = useQuery({
    queryKey: ["admin-duplicate-charges"],
    queryFn: adminFinanceApi.getDuplicateCharges,
  });

  const mutation = useMutation({
    mutationFn: () =>
      adminFinanceApi.markDuplicateRefunded(target.row.payment_id, {
        ref: target.dup.ref,
        refund_reference: reference.trim(),
      }),
    onSuccess: () => {
      toast.success("Remboursement enregistré");
      setTarget(null);
      setReference("");
      qc.invalidateQueries({ queryKey: ["admin-duplicate-charges"] });
    },
    onError: (err) => toast.error(apiErrorMessage(err, "Enregistrement impossible")),
  });

  const open = rows.flatMap((row) =>
    row.duplicates.filter((d) => !d.refunded_at).map((dup) => ({ row, dup }))
  );
  if (open.length === 0) return null;

  return (
    <div className="bg-white border border-red-200 overflow-x-auto">
      <div className="px-6 py-4 border-b border-red-100 flex items-start gap-3">
        <AlertTriangle size={16} strokeWidth={1.5} className="text-red-600 mt-0.5 shrink-0" />
        <div>
          <h2 className="text-sm font-medium text-stone-900">
            Payés deux fois · {open.length} à rembourser
          </h2>
          <p className="text-xs text-stone-500 mt-0.5">
            Le client a validé deux tentatives du même paiement. Renvoyez le montant en trop depuis
            l'espace MaishaPay, puis notez la référence ici. La boutique n'est pas concernée.
          </p>
        </div>
      </div>
      <table className="table-cards w-full text-sm">
        <thead>
          <tr className="border-b border-stone-100 bg-stone-50">
            {["Commande", "Client", "Montant en trop", "Moyen", "Détecté", ""].map((h) => (
              <th key={h} className="text-left text-xs font-medium text-stone-500 px-5 py-3">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-stone-50">
          {open.map(({ row, dup }) => (
            <tr key={`${row.payment_id}-${dup.ref}`}>
              <td className="px-5 py-3.5">
                <Link
                  to={ROUTES.ADMIN_ORDER_DETAIL(row.order_id)}
                  className="text-xs font-mono font-medium text-stone-900 hover:underline"
                >
                  #{row.order_code ?? row.order_id.slice(-8).toUpperCase()}
                </Link>
              </td>
              <td className="px-5 py-3.5 text-xs text-stone-600">
                <div>{row.customer_name || "—"}</div>
                <div className="text-stone-400">{row.phone_number || row.customer_email || ""}</div>
              </td>
              <td className="px-5 py-3.5 text-xs font-medium text-red-700">
                {formatPrice(Number(dup.amount), dup.currency || row.currency)}
              </td>
              <td className="px-5 py-3.5 text-xs text-stone-500">
                {row.payment_method === "CARD" ? "Carte" : "Mobile Money"}
                <div className="font-mono text-[10px] text-stone-400">{dup.provider_ref || dup.ref}</div>
              </td>
              <td className="px-5 py-3.5 text-xs text-stone-400">
                {dup.detected_at ? new Date(dup.detected_at).toLocaleString("fr-FR") : "—"}
              </td>
              <td className="px-5 py-3.5">
                <button
                  onClick={() => { setTarget({ row, dup }); setReference(""); }}
                  className="text-xs font-medium border border-stone-200 px-3 py-1.5 hover:bg-stone-900 hover:text-white hover:border-stone-900 transition-colors"
                >
                  Marquer remboursé
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {target && (
        <Modal title="Remboursement du double paiement" onClose={() => setTarget(null)} size="sm">
          <div className="p-6 space-y-4">
            <p className="text-xs text-stone-600 leading-relaxed">
              Renvoyez {formatPrice(Number(target.dup.amount), target.dup.currency || target.row.currency)} au
              client ({target.row.phone_number || target.row.customer_email || "voir la commande"}) depuis
              l'espace MaishaPay, puis indiquez la référence de l'opération.
            </p>
            <div>
              <label htmlFor="dup-ref" className="block text-xs font-medium text-stone-700 mb-1">
                Référence du remboursement
              </label>
              <input
                id="dup-ref"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                maxLength={255}
                className="w-full border border-stone-200 px-3 py-2 text-sm focus:outline-none focus:border-stone-500"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button onClick={() => setTarget(null)} className="text-xs px-4 py-2 border border-stone-200">
                Annuler
              </button>
              <button
                onClick={() => mutation.mutate()}
                disabled={!reference.trim() || mutation.isPending}
                className="text-xs px-4 py-2 bg-stone-900 text-white disabled:opacity-40"
              >
                {mutation.isPending ? "Enregistrement…" : "Confirmer"}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
