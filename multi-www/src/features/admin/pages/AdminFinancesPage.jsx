import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useMutation, useQueryClient, keepPreviousData } from "@tanstack/react-query";
import { toast } from "sonner";
import { TrendingUp, Clock, Wallet, Send, ExternalLink, Download, Percent } from "lucide-react";
import { KpiCardSkeleton, TableSkeleton } from "../../../components/ui/Skeleton";
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from "recharts";
import { ROUTES } from "../../../constants/routes";
import { formatPrice } from "../../../utils/formatPrice";
import { cn } from "../../../utils/cn";
import { adminFinanceApi } from "../../../lib/api/finance.api";
import Modal from "../../../components/ui/Modal";
import ExportPanel from "../../../components/ui/ExportPanel";
import { exportApi } from "../../../lib/api/export.api";
import { apiErrorMessage } from "../../../utils/apiErrors";
import DuplicateChargesPanel from "../components/DuplicateChargesPanel";
import ServiceFeesPanel from "../components/ServiceFeesPanel";

// L'overview agrège sans devise : la plateforme encaisse en USD.
const CURRENCY = "USD";
const LIMIT = 20;

const TX_STATUS_LABEL = {
  pending: "Bloqué",
  available: "Disponible",
  cancelled: "Annulé (à rembourser)",
  cash: "Espèces",
};

// ─── Composants ───────────────────────────────────────────────────────────────

function KpiCard({ icon: Icon, label, value, sub, highlight, alert }) {
  return (
    <div className={cn(
      "bg-white border p-5 flex flex-col gap-3",
      alert ? "border-amber-200" : "border-stone-100"
    )}>
      <div className="flex items-center justify-between">
        <span className="text-[10px] text-stone-400 font-medium tracking-wide uppercase">{label}</span>
        <div className={cn("w-7 h-7 flex items-center justify-center", alert ? "bg-amber-50" : "bg-stone-100")}>
          <Icon size={13} strokeWidth={1.5} className={alert ? "text-amber-600" : "text-stone-500"} />
        </div>
      </div>
      <p className={cn("text-2xl font-light tracking-tight",
        highlight ? "text-green-700" : alert ? "text-amber-700" : "text-stone-900"
      )}>
        {value}
      </p>
      <p className="text-xs text-stone-400">{sub}</p>
    </div>
  );
}

function formatShortDate(iso) {
  return new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" });
}

function ReviewModal({ payout, decision, onConfirm, onCancel, isPending }) {
  const [reference, setReference] = useState("");
  const [notes, setNotes] = useState("");
  const isComplete = decision === "completed";
  const valid = isComplete ? reference.trim().length > 0 : notes.trim().length > 0;

  return (
    <Modal title={isComplete ? "Marquer comme versé" : "Refuser le versement"} onClose={onCancel} size="sm">
      <div className="p-6 flex flex-col gap-4">
        <h3 className="text-sm font-semibold text-stone-900">
          {isComplete ? "Marquer comme versé" : "Refuser le versement"}
        </h3>
        <p className="text-xs text-stone-500">
          Boutique #{payout.tenant_id} · {formatPrice(Number(payout.amount), payout.currency)} vers{" "}
          <span className="font-mono">{payout.phone_number ?? "—"}</span>.{" "}
          {isComplete
            ? "Effectuez d'abord le transfert Mobile Money, puis saisissez sa référence."
            : "Le montant sera recrédité sur le solde de la boutique."}
        </p>
        {isComplete && (
          <input
            value={reference}
            onChange={(e) => setReference(e.target.value)}
            placeholder="Référence du transfert (obligatoire)"
            className="border border-stone-200 px-3 py-2 text-sm text-stone-900 placeholder-stone-400 focus:outline-none focus:border-stone-400"
          />
        )}
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={3}
          placeholder={isComplete ? "Note interne (optionnelle)" : "Motif du refus (obligatoire)"}
          className="border border-stone-200 px-3 py-2 text-sm text-stone-900 placeholder-stone-400 focus:outline-none focus:border-stone-400 resize-none"
        />
        <div className="flex items-center gap-3">
          <button
            onClick={() => onConfirm({
              status: decision,
              provider_reference: reference.trim() || null,
              admin_notes: notes.trim() || null,
            })}
            disabled={!valid || isPending}
            className={cn(
              "text-white text-xs px-4 py-2 transition-colors disabled:opacity-40",
              isComplete ? "bg-green-700 hover:bg-green-800" : "bg-red-600 hover:bg-red-700"
            )}
          >
            Confirmer
          </button>
          <button onClick={onCancel} className="text-xs text-stone-500 hover:text-stone-900">Annuler</button>
        </div>
      </div>
    </Modal>
  );
}

const SETTING_FIELDS = [
  { key: "platform_commission_pct", label: "Commission plateforme (%)", max: 50, step: "0.01",
    hint: "Payée par la boutique, sur ses prix. 0 % possible pour attirer des vendeurs." },
  { key: "maishapay_fee_pct", label: "Frais MaishaPay — anciennes commandes (%)", max: 20, step: "0.01",
    hint: "Seulement pour les commandes passées avant les frais client. Les nouvelles utilisent « Frais de service » ci-dessus." },
  { key: "payout_hold_days", label: "Blocage après livraison (jours)", max: 60, step: "1",
    hint: "Délai de réclamation avant que l'argent soit retirable." },
  { key: "min_payout_amount", label: "Retrait minimum ($)", max: 10000, step: "0.01",
    hint: "Montant minimum d'une demande de versement." },
];

function SettingsModal({ current, onConfirm, onCancel, isPending }) {
  const [form, setForm] = useState(() =>
    Object.fromEntries(SETTING_FIELDS.map((f) => [f.key, String(Number(current[f.key]))]))
  );
  const values = Object.fromEntries(Object.entries(form).map(([k, v]) => [k, Number(v)]));
  const error = SETTING_FIELDS.map((f) => {
    const raw = form[f.key];
    const v = values[f.key];
    if (raw === "" || Number.isNaN(v)) return `${f.label} : valeur requise`;
    if (v < 0 || v > f.max) return `${f.label} : entre 0 et ${f.max}`;
    if (f.key === "payout_hold_days" && !Number.isInteger(v)) return "Le blocage se compte en jours entiers";
    return null;
  }).find(Boolean) ?? null;
  const unchanged = SETTING_FIELDS.every((f) => values[f.key] === Number(current[f.key]));
  const c = values.platform_commission_pct;

  return (
    <Modal title="Modifier les réglages" onClose={onCancel} size="sm">
      <div className="p-6 flex flex-col gap-4">
        <h3 className="text-sm font-semibold text-stone-900">Modifier les réglages</h3>
        <p className="text-xs text-stone-500">
          Les taux s'appliquent aux <strong>prochains paiements</strong> ; les transactions passées gardent les leurs.
        </p>
        {SETTING_FIELDS.map((f) => (
          <label key={f.key} className="flex flex-col gap-1 text-xs text-stone-600">
            {f.label}
            <input
              type="number" min="0" max={f.max} step={f.step}
              value={form[f.key]}
              onChange={(e) => setForm((p) => ({ ...p, [f.key]: e.target.value }))}
              className="border border-stone-200 px-3 py-2 text-sm text-stone-900 focus:outline-none focus:border-stone-400"
            />
            <span className="text-[11px] text-stone-400">{f.hint}</span>
          </label>
        ))}
        {!error && (
          <p className="text-xs text-stone-500">
            Produit à 100 $ (prix boutique) : la boutique reçoit <strong className="text-stone-900">{(100 - c).toFixed(2)} $</strong>,
            la plateforme garde <strong className="text-stone-900">{c.toFixed(2)} $</strong> de commission
            (les frais de service sont payés en plus par le client).
          </p>
        )}
        {error && <p className="text-xs text-red-600">{error}</p>}
        <div className="flex items-center gap-3">
          <button
            onClick={() => onConfirm(values)}
            disabled={!!error || unchanged || isPending}
            className="bg-stone-900 text-white text-xs px-4 py-2 hover:bg-stone-700 transition-colors disabled:opacity-40"
          >
            Enregistrer
          </button>
          <button onClick={onCancel} className="text-xs text-stone-500 hover:text-stone-900">Annuler</button>
        </div>
      </div>
    </Modal>
  );
}

function exportCSV(transactions) {
  const headers = ["Date", "Boutique", "Commande", "Montant brut", "Taux %", "Commission", "Frais MaishaPay", "Net plateforme", "Net owner", "Devise"];
  const rows = transactions.map((t) => [
    new Date(t.created_at).toLocaleDateString("fr-CA"),
    t.tenant_id,
    t.order_id,
    t.gross_amount,
    t.platform_fee_pct,
    t.platform_fee_amount,
    t.maishapay_fee_amount,
    t.platform_net_amount,
    t.tenant_net_amount,
    t.currency,
  ]);
  const csv = [headers, ...rows].map((r) => r.join(",")).join("\n");
  const blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `transactions-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function AdminFinancesPage() {
  const qc = useQueryClient();
  const [review, setReview] = useState(null); // { payout, decision }
  const [txPage, setTxPage] = useState(1);
  const [editSettings, setEditSettings] = useState(false);

  const { data: rates } = useQuery({
    queryKey: ["admin-finance-settings"],
    queryFn: adminFinanceApi.getSettings,
  });

  const settingsMutation = useMutation({
    mutationFn: adminFinanceApi.updateSettings,
    onSuccess: () => {
      toast.success("Réglages mis à jour");
      setEditSettings(false);
      qc.invalidateQueries({ queryKey: ["admin-finance-settings"] });
    },
    onError: (err) => {
      toast.error(apiErrorMessage(err, "Mise à jour impossible"));
    },
  });

  const { data: overview, isLoading: overviewLoading } = useQuery({
    queryKey: ["admin-finance-overview"],
    queryFn: adminFinanceApi.getOverview,
  });

  const { data: revenue = [] } = useQuery({
    queryKey: ["admin-finance-revenue", 30],
    queryFn: () => adminFinanceApi.getRevenue(30),
  });

  const { data: payoutData } = useQuery({
    queryKey: ["admin-finance-payouts", "pending"],
    queryFn: () => adminFinanceApi.getPayouts({ status: "pending", limit: 100 }),
  });

  const { data: txData, isLoading: txLoading } = useQuery({
    queryKey: ["admin-finance-transactions", txPage],
    queryFn: () => adminFinanceApi.getTransactions({ page: txPage, limit: LIMIT }),
    placeholderData: keepPreviousData,
  });

  const reviewMutation = useMutation({
    mutationFn: ({ id, data }) => adminFinanceApi.reviewPayout(id, data),
    onSuccess: (_, { data }) => {
      toast.success(data.status === "completed" ? "Versement marqué comme effectué" : "Versement refusé");
      setReview(null);
      qc.invalidateQueries({ queryKey: ["admin-finance-payouts"] });
      qc.invalidateQueries({ queryKey: ["admin-finance-overview"] });
    },
    onError: (err) => toast.error(apiErrorMessage(err, "Action impossible, réessayez.")),
  });

  const fmt = (v) => formatPrice(Number(v ?? 0), CURRENCY);
  const chartData = revenue.map((r) => ({
    day: new Date(r.date).toLocaleDateString("fr-FR", { day: "numeric", month: "short" }),
    commission: Number(r.platform_net),
  }));
  const payouts = payoutData?.data ?? [];
  const transactions = txData?.data ?? [];
  const txTotal = txData?.total ?? 0;
  const txPages = Math.max(1, Math.ceil(txTotal / LIMIT));

  return (
    <div className="space-y-6">

      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-semibold text-stone-900">Finances</h1>
          <p className="text-xs text-stone-400 mt-0.5">
            Commissions, versements et remboursements · toutes boutiques
          </p>
        </div>
        <Link
          to={ROUTES.ADMIN_REFUNDS}
          className="flex items-center gap-2 border border-stone-200 text-stone-600 px-4 py-2 text-xs font-medium hover:bg-stone-50 transition-colors"
        >
          Remboursements
        </Link>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {overviewLoading ? (
          Array.from({ length: 4 }).map((_, i) => <KpiCardSkeleton key={i} />)
        ) : (
          <>
            <KpiCard icon={TrendingUp} label="Revenus plateforme (30 j)" value={fmt(overview?.platform_revenue_30d)}
              sub={`Total : ${fmt(overview?.platform_revenue_total)}`} highlight />
            <KpiCard icon={Wallet} label="Volume transactions (30 j)" value={fmt(overview?.gmv_30d)}
              sub={`${overview?.transactions_count_30d ?? 0} paiements · total ${fmt(overview?.gmv_total)}`} />
            <KpiCard icon={Clock} label="Versements à traiter" value={overview?.pending_payouts ?? 0}
              sub={fmt(overview?.pending_payouts_amount)} alert={(overview?.pending_payouts ?? 0) > 0} />
            <KpiCard icon={Send} label="Déjà versé aux boutiques" value={fmt(overview?.tenant_payouts_total)}
              sub={`Frais MaishaPay (30 j) : ${fmt(overview?.maishapay_fees_30d)}`} />
          </>
        )}
      </div>

      {/* Clients débités deux fois (n'apparaît que s'il y en a) */}
      <DuplicateChargesPanel />

      {/* Frais de service payés par le client (grille versionnée) */}
      <ServiceFeesPanel />

      {/* Taux de commission */}
      <div className="bg-white border border-stone-100 p-6 flex items-center justify-between gap-4 flex-wrap">
        <div className="flex items-center gap-4">
          <div className="w-9 h-9 bg-stone-100 flex items-center justify-center">
            <Percent size={14} strokeWidth={1.5} className="text-stone-500" />
          </div>
          <div>
            <h2 className="text-sm font-medium text-stone-900">Réglages financiers</h2>
            <p className="text-xs text-stone-400 mt-0.5">
              {rates
                ? <>Commission <strong className="text-stone-900">{Number(rates.platform_commission_pct)} %</strong>
                    {" · "}frais de paiement <strong className="text-stone-900">{Number(rates.maishapay_fee_pct)} %</strong>
                    {" · "}blocage <strong className="text-stone-900">{rates.payout_hold_days} j</strong>
                    {" · "}retrait min. <strong className="text-stone-900">{fmt(rates.min_payout_amount)}</strong>
                    {rates.updated_at && <> · modifié le {formatShortDate(rates.updated_at)}</>}</>
                : "Chargement…"}
            </p>
          </div>
        </div>
        <button
          onClick={() => setEditSettings(true)}
          disabled={!rates}
          className="border border-stone-200 text-stone-600 px-4 py-2 text-xs font-medium hover:bg-stone-50 transition-colors disabled:opacity-40"
        >
          Modifier
        </button>
      </div>

      {/* Graphe commissions */}
      <div className="bg-white border border-stone-100 p-6">
        <h2 className="text-sm font-medium text-stone-900 mb-5">Revenus nets plateforme (30 derniers jours)</h2>
        <ResponsiveContainer width="100%" height={200}>
          <AreaChart data={chartData} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id="adminCommGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#1c1917" stopOpacity={0.12} />
                <stop offset="95%" stopColor="#1c1917" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#f5f5f4" />
            <XAxis dataKey="day" tick={{ fontSize: 10, fill: "#a8a29e" }} axisLine={false} tickLine={false} />
            <YAxis tick={{ fontSize: 10, fill: "#a8a29e" }} axisLine={false} tickLine={false} unit=" $" />
            <Tooltip
              contentStyle={{ fontSize: 11, border: "1px solid #e7e5e4", borderRadius: 0 }}
              formatter={(v) => [fmt(v), "Revenu net"]}
            />
            <Area type="monotone" dataKey="commission" stroke="#1c1917" strokeWidth={1.5} fill="url(#adminCommGrad)" dot={false} />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      {/* Versements à traiter */}
      <div className="bg-white border border-stone-100 overflow-x-auto">
        <div className="px-6 py-4 border-b border-stone-100">
          <h2 className="text-sm font-medium text-stone-900">Demandes de versement en attente</h2>
        </div>
        {payouts.length === 0 ? (
          <p className="text-xs text-stone-400 text-center py-8">Aucune demande en attente.</p>
        ) : (
          <table className="table-cards w-full text-sm">
            <thead>
              <tr className="border-b border-stone-100 bg-stone-50">
                {["Date", "Boutique", "Montant", "Numéro", ""].map((h) => (
                  <th key={h} className="text-left text-xs font-medium text-stone-500 px-5 py-3">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-50">
              {payouts.map((p) => (
                <tr key={p.id}>
                  <td className="px-5 py-3.5 text-xs text-stone-500">{formatShortDate(p.requested_at)}</td>
                  <td className="px-5 py-3.5">
                    <Link to={ROUTES.ADMIN_TENANT_DETAIL(p.tenant_id)} className="text-xs text-stone-700 hover:underline">
                      Boutique #{p.tenant_id}
                    </Link>
                  </td>
                  <td className="px-5 py-3.5 text-xs font-medium text-stone-900">{formatPrice(Number(p.amount), p.currency)}</td>
                  <td className="px-5 py-3.5 text-xs font-mono text-stone-600">{p.phone_number ?? "—"}</td>
                  <td className="px-5 py-3.5 text-right whitespace-nowrap">
                    <button onClick={() => setReview({ payout: p, decision: "completed" })}
                      className="text-xs text-green-700 hover:text-green-900 mr-4">Marquer versé</button>
                    <button onClick={() => setReview({ payout: p, decision: "rejected" })}
                      className="text-xs text-red-600 hover:text-red-800">Refuser</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Transactions */}
      <div className="bg-white border border-stone-100 overflow-x-auto">
        <div className="px-6 py-4 border-b border-stone-100 flex items-center justify-between">
          <h2 className="text-sm font-medium text-stone-900">Transactions</h2>
          <button
            onClick={() => exportCSV(transactions)}
            disabled={transactions.length === 0}
            className="flex items-center gap-1.5 text-xs text-stone-500 hover:text-stone-900 border border-stone-200 px-3 py-1.5 hover:bg-stone-50 transition-colors disabled:opacity-40"
          >
            <Download size={11} strokeWidth={1.5} />
            Exporter CSV
          </button>
        </div>
        <table className="table-cards w-full text-sm">
          <thead>
            <tr className="border-b border-stone-100 bg-stone-50">
              {["Date", "Boutique", "Commande", "Montant brut", "Taux · Commission", "Net owner", "Statut"].map((h) => (
                <th key={h} className="text-left text-xs font-medium text-stone-500 px-5 py-3">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-50">
            {txLoading ? (
              <TableSkeleton rows={5} cols={7} />
            ) : transactions.map((t) => (
              <tr key={t.id} className="hover:bg-stone-50 transition-colors">
                <td className="px-5 py-3.5 text-xs text-stone-500">{formatShortDate(t.created_at)}</td>
                <td className="px-5 py-3.5">
                  <Link to={ROUTES.ADMIN_TENANT_DETAIL(t.tenant_id)}
                    className="text-xs text-stone-700 hover:text-stone-900 hover:underline transition-colors">
                    Boutique #{t.tenant_id}
                  </Link>
                </td>
                <td className="px-5 py-3.5">
                  <Link to={ROUTES.ADMIN_ORDER_DETAIL(t.order_id)}
                    className="flex items-center gap-1 text-xs font-mono text-stone-600 hover:text-stone-900 hover:underline transition-colors">
                    #{t.order_id.slice(-8).toUpperCase()}
                    <ExternalLink size={9} strokeWidth={1.5} />
                  </Link>
                </td>
                <td className="px-5 py-3.5 text-xs text-stone-700">{formatPrice(Number(t.gross_amount), t.currency)}</td>
                <td className="px-5 py-3.5 text-xs text-stone-500">
                  {Number(t.platform_fee_pct)}% · <span className="text-red-600">−{formatPrice(Number(t.platform_fee_amount), t.currency)}</span>
                </td>
                <td className="px-5 py-3.5 text-xs font-medium text-green-700">
                  {t.collection === "cash" ? "—" : formatPrice(Number(t.tenant_net_amount), t.currency)}
                </td>
                <td className="px-5 py-3.5 text-xs text-stone-600">
                  {TX_STATUS_LABEL[t.status] ?? t.status}
                  {t.status === "pending" && t.release_at && (
                    <span className="block text-[10px] text-stone-400">→ {formatShortDate(t.release_at)}</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!txLoading && transactions.length === 0 && (
          <p className="text-xs text-stone-400 text-center py-8">Aucune transaction.</p>
        )}
        {txPages > 1 && (
          <div className="flex items-center justify-between px-6 py-3 border-t border-stone-100 text-xs text-stone-500">
            <span>{txTotal} transactions</span>
            <div className="flex items-center gap-3">
              <button onClick={() => setTxPage((p) => Math.max(1, p - 1))} disabled={txPage === 1}
                className="hover:text-stone-900 disabled:opacity-30">← Précédent</button>
              <span>{txPage} / {txPages}</span>
              <button onClick={() => setTxPage((p) => Math.min(txPages, p + 1))} disabled={txPage >= txPages}
                className="hover:text-stone-900 disabled:opacity-30">Suivant →</button>
            </div>
          </div>
        )}
      </div>

      <ExportPanel
        title="Exports pour l'équipe"
        subtitle="Fichiers complets, toutes boutiques, à analyser dans Excel ou Google Sheets."
        datasets={[
          { key: "transactions", label: "Transactions", description: "Chaque paiement : brut, commission, frais, net boutique, statut",
            download: (p) => exportApi.adminFinance("transactions", p) },
          { key: "orders", label: "Commandes", description: "Statut, paiement, client, ville, montants, délais de livraison", filename: "commandes",
            download: (p) => exportApi.adminOrders("orders", p) },
          { key: "items", label: "Articles vendus", description: "Produit par produit : quantités, prix, boutique",
            filename: "articles", download: (p) => exportApi.adminOrders("items", p) },
          { key: "payouts", label: "Versements aux boutiques", description: "Demandés, versés, refusés, avec référence et délai",
            filename: "versements", download: (p) => exportApi.adminFinance("payouts", p) },
          { key: "balances", label: "Soldes des boutiques", description: "Disponible, bloqué, commissions dues", periodic: false,
            filename: "soldes", download: (p) => exportApi.adminFinance("balances", p) },
        ]}
      />

      {editSettings && rates && (
        <SettingsModal
          current={rates}
          onCancel={() => setEditSettings(false)}
          onConfirm={(data) => settingsMutation.mutate(data)}
          isPending={settingsMutation.isPending}
        />
      )}

      {review && (
        <ReviewModal
          payout={review.payout}
          decision={review.decision}
          onCancel={() => setReview(null)}
          onConfirm={(data) => reviewMutation.mutate({ id: review.payout.id, data })}
          isPending={reviewMutation.isPending}
        />
      )}
    </div>
  );
}
