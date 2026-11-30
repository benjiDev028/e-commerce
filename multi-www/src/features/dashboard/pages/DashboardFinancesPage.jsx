import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { TrendingUp, Clock, Wallet, ArrowRight, ExternalLink, Send, Lock, AlertTriangle } from "lucide-react";
import { ROUTES } from "../../../constants/routes";
import { formatPrice } from "../../../utils/formatPrice";
import { cn } from "../../../utils/cn";
import { tenantApi } from "../../../lib/api/tenant.api";
import { financeApi } from "../../../lib/api/finance.api";
import Modal from "../../../components/ui/Modal";
import DrcPhoneInput from "../../../components/ui/DrcPhoneInput";
import { authErrorMessage } from "../../../utils/authErrors";
import { DRC_PHONE_ERROR, formatDrcMobile, isValidDrcMobile, normalizeDrcMobile } from "../../../utils/identity";
import ExportPanel from "../../../components/ui/ExportPanel";
import { exportApi } from "../../../lib/api/export.api";

const LIMIT = 20;

const TX_STATUS = {
  pending:   { label: "Bloqué",     cls: "bg-amber-50 text-amber-700" },
  available: { label: "Disponible", cls: "bg-green-50 text-green-700" },
  cancelled: { label: "Annulé",     cls: "bg-red-50 text-red-700" },
  cash:      { label: "Espèces",    cls: "bg-stone-100 text-stone-600" },
};

const PAYOUT_STATUS = {
  pending:   { label: "En attente", cls: "bg-amber-50 text-amber-700" },
  completed: { label: "Versé",      cls: "bg-green-50 text-green-700" },
  rejected:  { label: "Refusé",     cls: "bg-red-50 text-red-700" },
};

// ─── Composants ───────────────────────────────────────────────────────────────

function KpiCard({ icon: Icon, label, value, sub, highlight }) {
  return (
    <div className="bg-white border border-stone-100 p-6 flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <span className="text-xs text-stone-400 font-medium tracking-wide uppercase">
          {label}
        </span>
        <div className="w-8 h-8 bg-stone-100 flex items-center justify-center">
          <Icon size={14} strokeWidth={1.5} className="text-stone-500" />
        </div>
      </div>
      <p className={cn("text-2xl font-light tracking-tight", highlight ? "text-green-700" : "text-stone-900")}>
        {value}
      </p>
      <p className="text-xs text-stone-400">{sub}</p>
    </div>
  );
}

function formatShortDate(iso) {
  return new Date(iso).toLocaleDateString("fr-FR", {
    day: "numeric", month: "short", year: "numeric",
  });
}

function PayoutModal({ available, minimum, currency, onClose, onSubmit, isPending }) {
  const [amount, setAmount] = useState(String(available));
  const [phone, setPhone] = useState("");
  const value = Number(amount);
  const phoneOk = isValidDrcMobile(phone);
  const valid = value >= minimum && value > 0 && value <= available && phoneOk;

  return (
    <Modal title="Demander un versement" onClose={onClose} size="sm">
      <div className="p-6 flex flex-col gap-4">
        <h3 className="text-sm font-semibold text-stone-900">Demander un versement</h3>
        <p className="text-xs text-stone-500">
          Disponible : <strong className="text-stone-900">{formatPrice(available, currency)}</strong>.
          Minimum {formatPrice(minimum, currency)}. Le montant est réservé dès la demande, puis versé
          par Mobile Money après validation.
        </p>
        <label className="flex flex-col gap-1.5 text-xs text-stone-600">
          Montant ({currency})
          <input
            type="number" min="0" step="0.01" max={available}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="border border-stone-200 px-3 py-2 text-sm text-stone-900 focus:outline-none focus:border-stone-400"
          />
        </label>
        <div className="flex flex-col gap-1.5 text-xs text-stone-600">
          <label htmlFor="payout-phone">Numéro Mobile Money</label>
          <DrcPhoneInput
            id="payout-phone"
            value={phone}
            onChange={setPhone}
            invalid={!!phone && phone.length >= 13 && !phoneOk}
            showOperator
          />
          {!!phone && phone.length >= 13 && !phoneOk && <p className="text-red-500">{DRC_PHONE_ERROR}</p>}
        </div>
        <div className="flex items-center gap-3 pt-1">
          <button
            onClick={() => onSubmit({ amount: value, phone_number: normalizeDrcMobile(phone), currency })}
            disabled={!valid || isPending}
            className="bg-stone-900 text-white text-xs px-4 py-2 hover:bg-stone-700 transition-colors disabled:opacity-40"
          >
            Confirmer la demande
          </button>
          <button onClick={onClose} className="text-xs text-stone-500 hover:text-stone-900">Annuler</button>
        </div>
      </div>
    </Modal>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function DashboardFinancesPage() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [showPayout, setShowPayout] = useState(false);

  const { data: tenant } = useQuery({
    queryKey: ["my-tenant"],
    queryFn: tenantApi.getMyTenant,
    staleTime: 5 * 60 * 1000,
  });
  const tenantId = tenant?.id;

  const { data: balance, isLoading: balanceLoading } = useQuery({
    queryKey: ["finance-balance", tenantId],
    queryFn: () => financeApi.getBalance(tenantId),
    enabled: !!tenantId,
  });

  const { data: txData, isLoading: txLoading } = useQuery({
    queryKey: ["finance-transactions", tenantId],
    queryFn: () => financeApi.getTransactions(tenantId, { limit: LIMIT }),
    enabled: !!tenantId,
  });

  const { data: payoutData } = useQuery({
    queryKey: ["finance-payouts", tenantId],
    queryFn: () => financeApi.getPayouts(tenantId, { limit: LIMIT }),
    enabled: !!tenantId,
  });

  const { data: commission } = useQuery({
    queryKey: ["finance-commission"],
    queryFn: financeApi.getCommission,
    staleTime: 5 * 60 * 1000,
  });

  const payoutMutation = useMutation({
    mutationFn: (data) => financeApi.requestPayout(tenantId, data),
    onSuccess: () => {
      toast.success("Demande de versement envoyée");
      setShowPayout(false);
      qc.invalidateQueries({ queryKey: ["finance-balance", tenantId] });
      qc.invalidateQueries({ queryKey: ["finance-payouts", tenantId] });
    },
    onError: (err) => toast.error(authErrorMessage(err, "Demande impossible, réessayez.")),
  });

  const currency     = balance?.currency ?? "USD";
  const available    = Number(balance?.available_amount ?? 0);
  const totalEarned  = Number(balance?.total_earned ?? 0);
  const transactions = txData?.data ?? [];
  const payouts      = payoutData?.data ?? [];
  const pending      = payouts.filter((p) => p.status === "pending");
  const pendingTotal = pending.reduce((sum, p) => sum + Number(p.amount), 0);
  const blocked       = Number(balance?.pending_amount ?? 0);
  const commissionDue = Number(balance?.commission_due ?? 0);
  const minimum       = Number(commission?.min_payout_amount ?? 0);
  const holdDays      = commission?.payout_hold_days;
  const fmt = (v) => (balanceLoading || !tenantId ? "—" : formatPrice(v, currency));

  return (
    <div className="flex flex-col gap-8">

      {/* Titre */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-light text-stone-900 tracking-wide">Finances</h1>
          <p className="text-sm text-stone-400 mt-1">Solde, commissions et historique des versements.</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => navigate(ROUTES.DASHBOARD_REFUNDS)}
            className="flex items-center gap-2 border border-stone-200 text-stone-600 px-4 py-2.5 text-xs font-medium hover:bg-stone-50 hover:border-stone-400 transition-colors"
          >
            Remboursements
            <ArrowRight size={12} strokeWidth={1.5} />
          </button>
          <button
            onClick={() => setShowPayout(true)}
            disabled={available < Math.max(minimum, 0.01) || pending.length > 0}
            title={
              pending.length > 0 ? "Une demande est déjà en attente"
              : available < minimum ? `Minimum de retrait : ${formatPrice(minimum, currency)}`
              : undefined
            }
            className="flex items-center gap-2 bg-stone-900 text-white px-4 py-2.5 text-xs font-medium hover:bg-stone-700 transition-colors disabled:opacity-40"
          >
            <Send size={12} strokeWidth={1.5} />
            Demander un versement
          </button>
        </div>
      </div>

      {/* KPI cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard icon={Wallet} label="Disponible" value={fmt(available)} sub="Retirable maintenant" highlight />
        <KpiCard icon={Lock} label="Bloqué" value={fmt(blocked)}
          sub={holdDays != null ? `Disponible ${holdDays} j après la livraison` : "Disponible après la livraison"} />
        <KpiCard icon={Clock} label="Versement en cours" value={fmt(pendingTotal)}
          sub={pending.length ? "En cours de validation" : "Aucune demande en cours"} />
        <KpiCard icon={TrendingUp} label="Total gagné" value={fmt(totalEarned)} sub="Net, depuis l'ouverture" />
      </div>

      {commissionDue > 0 && (
        <div className="flex items-start gap-3 border border-amber-200 bg-amber-50 px-5 py-4">
          <AlertTriangle size={16} strokeWidth={1.5} className="text-amber-600 mt-0.5 shrink-0" />
          <p className="text-sm text-amber-800">
            <strong>{formatPrice(commissionDue, currency)}</strong> à reprendre suite à des remboursements clients
            sur des sommes déjà débloquées. Ce montant est déduit automatiquement de vos prochains paiements.
          </p>
        </div>
      )}

      {/* Conditions */}
      <div className="bg-white border border-stone-100 p-6">
        <h2 className="text-sm font-medium text-stone-900 mb-4">Vos conditions</h2>
        {commission ? (
          <dl className="grid grid-cols-2 lg:grid-cols-4 gap-4 text-sm">
            <div><dt className="text-xs text-stone-400">Commission plateforme</dt>
              <dd className="text-xl font-light text-stone-900">{Number(commission.platform_commission_pct)} %</dd></div>
            <div><dt className="text-xs text-stone-400">Frais de paiement en ligne</dt>
              <dd className="text-xl font-light text-stone-900">{Number(commission.maishapay_fee_pct)} %</dd></div>
            <div><dt className="text-xs text-stone-400">Délai après livraison</dt>
              <dd className="text-xl font-light text-stone-900">{commission.payout_hold_days} j</dd></div>
            <div><dt className="text-xs text-stone-400">Retrait minimum</dt>
              <dd className="text-xl font-light text-stone-900">{formatPrice(minimum, currency)}</dd></div>
          </dl>
        ) : <p className="text-xs text-stone-400">Chargement…</p>}
        <p className="text-xs text-stone-400 mt-4 leading-relaxed">
          Tous les paiements sont en ligne (Mobile Money ou carte), y compris « à la livraison » via le lien
          envoyé au client. Vous recevez le prix moins la commission et les frais de paiement ; l'argent est
          bloqué jusqu'à la livraison puis {holdDays ?? "quelques"} jours (réclamations client).
        </p>
      </div>

      {/* Demandes de versement */}
      {payouts.length > 0 && (
        <div className="bg-white border border-stone-100 overflow-x-auto">
          <div className="px-6 py-4 border-b border-stone-100">
            <h2 className="text-sm font-medium text-stone-900">Demandes de versement</h2>
          </div>
          <table className="table-cards w-full">
            <thead>
              <tr className="border-b border-stone-50">
                {["Date", "Montant", "Numéro", "Statut", "Référence"].map((h) => (
                  <th key={h} className="text-left text-[10px] font-medium text-stone-400 uppercase tracking-wide px-6 py-3.5">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {payouts.map((p) => {
                const st = PAYOUT_STATUS[p.status] ?? { label: p.status, cls: "bg-stone-50 text-stone-500" };
                return (
                  <tr key={p.id} className="border-b border-stone-50 last:border-0">
                    <td className="px-6 py-3.5 text-xs text-stone-500">{formatShortDate(p.requested_at)}</td>
                    <td className="px-6 py-3.5 text-sm text-stone-900">{formatPrice(Number(p.amount), p.currency)}</td>
                    <td className="px-6 py-3.5 text-xs text-stone-500 font-mono">{p.phone_number ? formatDrcMobile(p.phone_number) : "—"}</td>
                    <td className="px-6 py-3.5"><span className={cn("text-xs px-2.5 py-1 font-medium", st.cls)}>{st.label}</span></td>
                    <td className="px-6 py-3.5 text-xs text-stone-500">{p.provider_reference ?? p.admin_notes ?? "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Historique des paiements reçus */}
      <div className="bg-white border border-stone-100 overflow-x-auto">
        <div className="px-6 py-4 border-b border-stone-100">
          <h2 className="text-sm font-medium text-stone-900">Paiements reçus</h2>
        </div>
        <table className="table-cards w-full">
          <thead>
            <tr className="border-b border-stone-50">
              {["Date", "Commande", "Montant brut", "Commission + frais", "Net", "Statut"].map((h) => (
                <th key={h} className="text-left text-[10px] font-medium text-stone-400 uppercase tracking-wide px-6 py-3.5">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {transactions.map((t) => (
              <tr key={t.id} className="border-b border-stone-50 last:border-0 hover:bg-stone-50/50 transition-colors">
                <td className="px-6 py-3.5 text-xs text-stone-500">{formatShortDate(t.created_at)}</td>
                <td className="px-6 py-3.5">
                  <button
                    onClick={() => navigate(ROUTES.DASHBOARD_ORDER_DETAIL(t.order_id))}
                    className="flex items-center gap-1.5 text-xs font-medium text-stone-700 hover:text-stone-900 hover:underline underline-offset-2 transition-colors font-mono"
                  >
                    #{t.order_id.slice(-8).toUpperCase()}
                    <ExternalLink size={10} strokeWidth={1.5} />
                  </button>
                </td>
                <td className="px-6 py-3.5 text-sm text-stone-700">{formatPrice(Number(t.gross_amount), t.currency)}</td>
                <td className="px-6 py-3.5 text-xs text-stone-500">
                  −{formatPrice(Number(t.platform_fee_amount) + Number(t.maishapay_fee_amount), t.currency)}
                </td>
                <td className="px-6 py-3.5 text-sm font-medium text-stone-900">
                  {t.collection === "cash" ? "—" : formatPrice(Number(t.tenant_net_amount), t.currency)}
                </td>
                <td className="px-6 py-3.5">
                  <span className={cn("text-xs px-2.5 py-1 font-medium", (TX_STATUS[t.status] ?? TX_STATUS.cash).cls)}>
                    {(TX_STATUS[t.status] ?? { label: t.status }).label}
                  </span>
                  {t.status === "pending" && (
                    <p className="text-[10px] text-stone-400 mt-1">
                      {t.release_at ? `jusqu'au ${formatShortDate(t.release_at)}` : "en attente de livraison"}
                    </p>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!txLoading && transactions.length === 0 && (
          <p className="text-xs text-stone-400 text-center py-10">Aucun paiement reçu pour l'instant.</p>
        )}
      </div>

      {tenantId && (
        <ExportPanel
          title="Exports de ma boutique"
          subtitle="Pour votre comptabilité et le suivi de vos ventes."
          datasets={[
            { key: "orders", label: "Commandes", description: "Statut, client, montants, délais de livraison",
              filename: "commandes", download: (p) => exportApi.shopOrders("orders", p) },
            { key: "items", label: "Articles vendus", description: "Produit par produit : quantités et chiffre d'affaires",
              filename: "articles", download: (p) => exportApi.shopOrders("items", p) },
            { key: "transactions", label: "Paiements reçus", description: "Brut, commission, frais, net, statut (bloqué / disponible)",
              filename: "paiements", download: (p) => exportApi.shopFinance(tenantId, "transactions", p) },
            { key: "payouts", label: "Versements", description: "Demandes de versement et références",
              filename: "versements", download: (p) => exportApi.shopFinance(tenantId, "payouts", p) },
          ]}
        />
      )}

      {showPayout && (
        <PayoutModal
          available={available}
          minimum={minimum}
          currency={currency}
          onClose={() => setShowPayout(false)}
          onSubmit={(data) => payoutMutation.mutate(data)}
          isPending={payoutMutation.isPending}
        />
      )}
    </div>
  );
}
