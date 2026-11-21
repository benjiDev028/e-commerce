import { useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Receipt } from "lucide-react";
import { adminFeeApi, feeApi } from "../../../lib/api/fee.api";
import { formatPrice } from "../../../utils/formatPrice";
import { apiErrorMessage } from "../../../utils/apiErrors";

const pct = (v) => `${Number(v).toLocaleString("fr-FR", { maximumFractionDigits: 2 })} %`;
const when = (d) => new Date(d).toLocaleString("fr-FR", { dateStyle: "medium", timeStyle: "short" });
const EXAMPLE_PRICE = "20.00";

/**
 * Frais de service payés par le client (MaishaPay + Zariha) : grille versionnée.
 * Un changement s'applique aux commandes passées après sa date d'effet ; les
 * commandes existantes gardent leurs taux (jamais de rétroactivité).
 */
export default function ServiceFeesPanel() {
  const qc = useQueryClient();
  const { data: history = [], isLoading } = useQuery({ queryKey: ["admin-fees"], queryFn: adminFeeApi.history });
  const now = Date.now();
  const current = history.find((h) => new Date(h.effective_from).getTime() <= now);
  const upcoming = history.filter((h) => new Date(h.effective_from).getTime() > now);

  const [form, setForm] = useState(null); // { maishapay_pct, zariha_pct, effective_from, note }
  const open = () => setForm({
    maishapay_pct: String(Number(current?.maishapay_pct ?? 3.5)),
    zariha_pct: String(Number(current?.zariha_pct ?? 0)),
    effective_from: "",
    note: "",
  });

  const refresh = () => qc.invalidateQueries({ queryKey: ["admin-fees"] });
  const scheduleMut = useMutation({
    mutationFn: adminFeeApi.schedule,
    onSuccess: () => { toast.success("Changement de frais enregistré"); setForm(null); refresh(); },
    onError: (err) => toast.error(apiErrorMessage(err, "Enregistrement impossible")),
  });
  const cancelMut = useMutation({
    mutationFn: adminFeeApi.cancel,
    onSuccess: () => { toast.success("Changement annulé"); refresh(); },
    onError: (err) => toast.error(apiErrorMessage(err, "Annulation impossible")),
  });

  const m = Number(form?.maishapay_pct), z = Number(form?.zariha_pct);
  const formError = !form ? null
    : form.maishapay_pct === "" || Number.isNaN(m) || m < 0 || m >= 20 ? "Frais MaishaPay : entre 0 et 19,99 %"
    : form.zariha_pct === "" || Number.isNaN(z) || z < 0 || z > 50 ? "Frais Zariha : entre 0 et 50 %"
    : form.effective_from && new Date(form.effective_from).getTime() < Date.now() ? "La date d'effet ne peut pas être passée"
    : null;

  // Aperçu calculé par le serveur (même règle que les prix affichés)
  const [previewRates, setPreviewRates] = useState(null);
  useEffect(() => {
    if (!form || formError) { setPreviewRates(null); return undefined; }
    const t = setTimeout(() => setPreviewRates({ maishapay_pct: m.toFixed(2), zariha_pct: z.toFixed(2) }), 300);
    return () => clearTimeout(t);
  }, [form, formError, m, z]);
  const { data: preview } = useQuery({
    queryKey: ["fee-preview-admin", previewRates],
    queryFn: () => feeApi.preview(EXAMPLE_PRICE, previewRates),
    enabled: !!previewRates,
  });

  const submit = () => scheduleMut.mutate({
    maishapay_pct: m.toFixed(2),
    zariha_pct: z.toFixed(2),
    // datetime-local → ISO avec fuseau (exigé par le serveur) ; vide = immédiat
    ...(form.effective_from ? { effective_from: new Date(form.effective_from).toISOString() } : {}),
    ...(form.note.trim() ? { note: form.note.trim() } : {}),
  });

  return (
    <div className="bg-white border border-stone-100 p-6 flex flex-col gap-4">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div className="flex items-center gap-4">
          <div className="w-9 h-9 bg-stone-100 flex items-center justify-center">
            <Receipt size={14} strokeWidth={1.5} className="text-stone-500" />
          </div>
          <div>
            <h2 className="text-sm font-medium text-stone-900">Frais de service (payés par le client)</h2>
            <p className="text-xs text-stone-400 mt-0.5">
              {current
                ? <>MaishaPay <strong className="text-stone-900">{pct(current.maishapay_pct)}</strong>
                    {" · "}Zariha <strong className="text-stone-900">{pct(current.zariha_pct)}</strong>
                    {" · "}depuis le {when(current.effective_from)}</>
                : isLoading ? "Chargement…" : "Aucun taux enregistré"}
            </p>
          </div>
        </div>
        {!form && (
          <button onClick={open} disabled={isLoading}
            className="border border-stone-200 text-stone-600 px-4 py-2 text-xs font-medium hover:bg-stone-50 transition-colors disabled:opacity-40">
            Programmer un changement
          </button>
        )}
      </div>

      {upcoming.map((u) => (
        <div key={u.id} className="flex items-center justify-between gap-3 bg-amber-50 border border-amber-100 px-4 py-2.5 text-xs text-amber-800">
          <span>
            Prévu le <strong>{when(u.effective_from)}</strong> : MaishaPay {pct(u.maishapay_pct)} · Zariha {pct(u.zariha_pct)}
            {u.note ? ` — ${u.note}` : ""}
          </span>
          <button onClick={() => cancelMut.mutate(u.id)} disabled={cancelMut.isPending}
            className="text-amber-900 underline hover:no-underline disabled:opacity-40">Annuler</button>
        </div>
      ))}

      {form && (
        <div className="border border-stone-100 p-4 flex flex-col gap-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex flex-col gap-1 text-xs text-stone-600">
              Frais MaishaPay (%)
              <input type="number" min="0" max="19.99" step="0.01" value={form.maishapay_pct}
                onChange={(e) => setForm((f) => ({ ...f, maishapay_pct: e.target.value }))}
                className="border border-stone-200 px-3 py-2 text-sm text-stone-900 focus:outline-none focus:border-stone-400" />
              <span className="text-[11px] text-stone-400">Taux prélevé par MaishaPay sur le montant payé.</span>
            </label>
            <label className="flex flex-col gap-1 text-xs text-stone-600">
              Frais Zariha (%)
              <input type="number" min="0" max="50" step="0.01" value={form.zariha_pct}
                onChange={(e) => setForm((f) => ({ ...f, zariha_pct: e.target.value }))}
                className="border border-stone-200 px-3 py-2 text-sm text-stone-900 focus:outline-none focus:border-stone-400" />
              <span className="text-[11px] text-stone-400">Part de la plateforme, payée par le client.</span>
            </label>
            <label className="flex flex-col gap-1 text-xs text-stone-600">
              Date d'effet
              <input type="datetime-local" value={form.effective_from}
                onChange={(e) => setForm((f) => ({ ...f, effective_from: e.target.value }))}
                className="border border-stone-200 px-3 py-2 text-sm text-stone-900 focus:outline-none focus:border-stone-400" />
              <span className="text-[11px] text-stone-400">Vide = immédiatement. Les commandes déjà passées gardent leurs taux.</span>
            </label>
            <label className="flex flex-col gap-1 text-xs text-stone-600">
              Note (facultatif)
              <input type="text" maxLength={255} value={form.note}
                onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))}
                className="border border-stone-200 px-3 py-2 text-sm text-stone-900 focus:outline-none focus:border-stone-400" />
            </label>
          </div>
          {preview && !formError && (
            <p className="text-xs text-stone-500">
              Produit à {formatPrice(Number(EXAMPLE_PRICE), "USD")} (prix boutique) : le client paiera{" "}
              <strong className="text-stone-900">{formatPrice(Number(preview.client_price), "USD")}</strong>,
              dont {formatPrice(Number(preview.service_fee), "USD")} de frais de service.
            </p>
          )}
          {formError && <p className="text-xs text-red-600">{formError}</p>}
          <div className="flex items-center gap-3">
            <button onClick={submit} disabled={!!formError || scheduleMut.isPending}
              className="bg-stone-900 text-white text-xs px-4 py-2 hover:bg-stone-700 transition-colors disabled:opacity-40">
              Enregistrer
            </button>
            <button onClick={() => setForm(null)} className="text-xs text-stone-500 hover:text-stone-900">Annuler</button>
          </div>
        </div>
      )}

      {history.length > 1 && (
        <details className="text-xs text-stone-500">
          <summary className="cursor-pointer hover:text-stone-900">Historique ({history.length})</summary>
          <table className="w-full mt-3">
            <thead>
              <tr className="text-left text-[11px] uppercase tracking-wider text-stone-400">
                <th className="py-1.5 font-normal">Date d'effet</th>
                <th className="py-1.5 font-normal">MaishaPay</th>
                <th className="py-1.5 font-normal">Zariha</th>
                <th className="py-1.5 font-normal">Note</th>
              </tr>
            </thead>
            <tbody>
              {history.map((h) => (
                <tr key={h.id} className="border-t border-stone-50">
                  <td className="py-1.5">{when(h.effective_from)}</td>
                  <td className="py-1.5">{pct(h.maishapay_pct)}</td>
                  <td className="py-1.5">{pct(h.zariha_pct)}</td>
                  <td className="py-1.5">{h.note ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      )}
    </div>
  );
}
