import { useNavigate } from "react-router-dom";
import { TrendingUp, Clock, Wallet, ArrowRight, ExternalLink } from "lucide-react";
import { ROUTES } from "../../../constants/routes";
import { formatPrice } from "../../../utils/formatPrice";
import { cn } from "../../../utils/cn";

// ─── Palier de commission ─────────────────────────────────────────────────────

const TIERS = [
  { min: 0,    max: 500,  rate: 8,  label: "0 – 500 $" },
  { min: 500,  max: 2000, rate: 6,  label: "500 – 2 000 $" },
  { min: 2000, max: 5000, rate: 4,  label: "2 000 – 5 000 $" },
  { min: 5000, max: null, rate: 2,  label: "5 000 $+" },
];

function getCurrentTier(volume) {
  return TIERS.find((t) => volume >= t.min && (t.max === null || volume < t.max)) ?? TIERS[0];
}

function getNextTier(volume) {
  const idx = TIERS.findIndex((t) => volume >= t.min && (t.max === null || volume < t.max));
  return idx < TIERS.length - 1 ? TIERS[idx + 1] : null;
}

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

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function DashboardFinancesPage() {
  const navigate  = useNavigate();
  const currency  = "USD";
  const volume    = 0;
  const current   = getCurrentTier(volume);
  const next      = getNextTier(volume);
  const progress  = next
    ? ((volume - current.min) / (current.max - current.min)) * 100
    : 100;

  return (
    <div className="flex flex-col gap-8">

      {/* Titre */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-light text-stone-900 tracking-wide">Finances</h1>
          <p className="text-sm text-stone-400 mt-1">Solde, commissions et historique des versements.</p>
        </div>
        <button
          onClick={() => navigate(ROUTES.DASHBOARD_REFUNDS)}
          className="flex items-center gap-2 border border-stone-200 text-stone-600 px-4 py-2.5 text-xs font-medium hover:bg-stone-50 hover:border-stone-400 transition-colors"
        >
          Initier un remboursement
          <ArrowRight size={12} strokeWidth={1.5} />
        </button>
      </div>

      {/* KPI cards */}
      <div className="grid grid-cols-3 gap-4">
        <KpiCard icon={Wallet}    label="Solde disponible" value="—" sub="Versable"                       highlight />
        <KpiCard icon={Clock}     label="En attente"        value="—" sub="Prochaine période de versement" />
        <KpiCard icon={TrendingUp} label="Total reçu"       value="—" sub="Depuis l'ouverture" />
      </div>

      {/* Commission */}
      <div className="bg-white border border-stone-100 p-6">
        <h2 className="text-sm font-medium text-stone-900 mb-5">Taux de commission</h2>

        <div className="grid grid-cols-4 gap-3 mb-6">
          {TIERS.map((tier) => {
            const isCurrent = tier === current;
            return (
              <div
                key={tier.rate}
                className={cn(
                  "border p-4 flex flex-col gap-1.5 transition-colors",
                  isCurrent
                    ? "border-stone-900 bg-stone-50"
                    : "border-stone-100"
                )}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs text-stone-400">{tier.label}</span>
                  {isCurrent && (
                    <span className="text-[10px] bg-stone-900 text-white px-1.5 py-0.5 font-medium">
                      Actuel
                    </span>
                  )}
                </div>
                <p className="text-xl font-light text-stone-900">{tier.rate}%</p>
              </div>
            );
          })}
        </div>

        {/* Barre de progression vers le palier suivant */}
        {next && (
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between text-xs text-stone-500">
              <span>
                Volume ce mois : <strong className="text-stone-900">{formatPrice(volume, currency)}</strong>
              </span>
              <span>
                Prochain palier à {formatPrice(current.max, currency)} →{" "}
                <strong className="text-stone-900">{next.rate}%</strong>
              </span>
            </div>
            <div className="h-1.5 bg-stone-100 w-full overflow-hidden">
              <div
                className="h-full bg-stone-900 transition-all"
                style={{ width: `${Math.min(progress, 100)}%` }}
              />
            </div>
            <p className="text-xs text-stone-400">
              Encore {formatPrice(current.max - volume, currency)} pour passer au taux {next.rate}%.
            </p>
          </div>
        )}

        {!next && (
          <p className="text-xs text-green-700 bg-green-50 border border-green-100 px-4 py-2.5 inline-block">
            Vous bénéficiez du taux le plus bas (2%). Continuez comme ça !
          </p>
        )}
      </div>

      {/* Historique des versements */}
      <div className="bg-white border border-stone-100">
        <div className="px-6 py-4 border-b border-stone-100">
          <h2 className="text-sm font-medium text-stone-900">Historique des versements</h2>
        </div>
        <table className="w-full">
          <thead>
            <tr className="border-b border-stone-50">
              {["Date", "Commande", "Montant brut", "Commission", "Net reçu"].map((h) => (
                <th
                  key={h}
                  className="text-left text-[10px] font-medium text-stone-400 uppercase tracking-wide px-6 py-3.5"
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[].map((s) => {
              const commission = s.gross * (s.rate / 100);
              return (
                <tr key={s.id} className="border-b border-stone-50 last:border-0 hover:bg-stone-50/50 transition-colors">
                  <td className="px-6 py-3.5 text-xs text-stone-500">
                    {formatShortDate(s.date)}
                  </td>
                  <td className="px-6 py-3.5">
                    <button
                      onClick={() => navigate(ROUTES.DASHBOARD_ORDER_DETAIL(s.order_id))}
                      className="flex items-center gap-1.5 text-xs font-medium text-stone-700 hover:text-stone-900 hover:underline underline-offset-2 transition-colors font-mono"
                    >
                      #{s.order_id.slice(-8).toUpperCase()}
                      <ExternalLink size={10} strokeWidth={1.5} />
                    </button>
                  </td>
                  <td className="px-6 py-3.5 text-sm text-stone-700">
                    {formatPrice(s.gross, s.currency)}
                  </td>
                  <td className="px-6 py-3.5 text-xs text-stone-500">
                    {s.rate}% — {formatPrice(commission, s.currency)}
                  </td>
                  <td className="px-6 py-3.5 text-sm font-medium text-green-700">
                    {formatPrice(s.net, s.currency)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

    </div>
  );
}
