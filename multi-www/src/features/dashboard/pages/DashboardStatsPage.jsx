import { useState } from "react";
import { useQuery, keepPreviousData } from "@tanstack/react-query";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { ArrowUpRight, ArrowDownRight, Minus, Info } from "lucide-react";
import { orderApi } from "../../../lib/api/order.api";
import { formatPrice } from "../../../utils/formatPrice";
import { cn } from "../../../utils/cn";

// Couleur unique des séries (accent du site, validée : contraste ≥ 3:1 sur fond clair).
const SERIES = "#C26840";
const GRID = "#F0ECE6";
const AXIS = "#A8A29E";

const PERIODS = [
  { days: 7, label: "7 jours" },
  { days: 30, label: "30 jours" },
  { days: 90, label: "90 jours" },
  { days: 365, label: "12 mois" },
];

const STATUS_LABELS = {
  PENDING: "En attente", CONFIRMED: "Confirmées", SHIPPED: "Expédiées", DELIVERED: "Livrées", CANCELLED: "Annulées",
};

const num = (v) => Number(v ?? 0);

function fmtDay(iso, weekly) {
  const d = new Date(`${iso}T00:00:00`);
  const label = d.toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
  return weekly ? `Sem. du ${label}` : label;
}

// Variation vs période précédente. `inverse` : une baisse est une bonne nouvelle.
function Delta({ current, previous, inverse = false, suffix = "%" , absolute = false }) {
  const c = num(current);
  const p = num(previous);
  if (!p && !c) return <span className="text-xs text-stone-400">—</span>;
  if (!p) return <span className="text-xs text-stone-400">Nouveau sur la période</span>;
  const diff = absolute ? c - p : ((c - p) / p) * 100;
  const rounded = Math.round(diff * 10) / 10;
  if (rounded === 0) {
    return <span className="inline-flex items-center gap-1 text-xs text-stone-500"><Minus size={12} /> stable</span>;
  }
  const up = rounded > 0;
  const good = inverse ? !up : up;
  const Icon = up ? ArrowUpRight : ArrowDownRight;
  return (
    <span className={cn("inline-flex items-center gap-0.5 text-xs font-medium", good ? "text-green-700" : "text-red-700")}>
      <Icon size={13} strokeWidth={2} />
      {up ? "+" : ""}{rounded.toLocaleString("fr-FR")}{suffix}
      <span className="text-stone-400 font-normal ml-1 hidden sm:inline">vs période préc.</span>
    </span>
  );
}

function Tile({ label, value, hint, children }) {
  return (
    <div className="bg-white border border-stone-100 p-5 flex flex-col gap-2">
      <span className="text-[10px] text-stone-400 font-medium tracking-wide uppercase flex items-center gap-1">
        {label}
        {hint && <span title={hint} className="cursor-help"><Info size={11} /></span>}
      </span>
      <p className="text-2xl font-light tracking-tight text-stone-900">{value}</p>
      {children}
    </div>
  );
}

function ChartTooltip({ active, payload, currency, weekly }) {
  if (!active || !payload?.length) return null;
  const row = payload[0].payload;
  return (
    <div className="bg-white border border-stone-200 px-3 py-2 text-xs shadow-sm">
      <p className="text-stone-500 mb-1">{fmtDay(row.date, weekly)}</p>
      <p className="text-stone-900 font-medium">{formatPrice(num(row.revenue), currency)}</p>
      <p className="text-stone-500">{row.orders} commande{row.orders > 1 ? "s" : ""}</p>
    </div>
  );
}

// Barres horizontales simples (une seule série, valeurs écrites).
function RankList({ rows, valueKey, format, empty }) {
  const max = Math.max(...rows.map((r) => num(r[valueKey])), 0);
  if (!rows.length) return <p className="text-xs text-stone-400 py-6 text-center">{empty}</p>;
  return (
    <ul className="flex flex-col gap-3">
      {rows.map((r) => (
        <li key={r.label}>
          <div className="flex justify-between text-xs mb-1">
            <span className="text-stone-700">{r.label}</span>
            <span className="text-stone-900 font-medium">{format(r)}</span>
          </div>
          <div className="h-2 bg-stone-100">
            <div className="h-2 rounded-r" style={{ width: `${max ? (num(r[valueKey]) / max) * 100 : 0}%`, background: SERIES }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

function Panel({ title, subtitle, children, className }) {
  return (
    <div className={cn("bg-white border border-stone-100", className)}>
      <div className="px-6 py-4 border-b border-stone-100">
        <h2 className="text-sm font-medium text-stone-900">{title}</h2>
        {subtitle && <p className="text-xs text-stone-400 mt-0.5">{subtitle}</p>}
      </div>
      <div className="p-6">{children}</div>
    </div>
  );
}

export default function DashboardStatsPage() {
  const [days, setDays] = useState(30);
  const { data, isLoading, isError, isFetching } = useQuery({
    queryKey: ["tenant-analytics", days],
    queryFn: () => orderApi.getTenantAnalytics(days),
    placeholderData: keepPreviousData,
  });

  const cur = data?.currency ?? "USD";
  const k = data?.kpis ?? {};
  const prev = data?.previous ?? {};
  const weekly = data?.period?.granularity === "week";
  const series = (data?.series ?? []).map((r) => ({ ...r, revenue: num(r.revenue) }));
  const hasSales = num(k.orders) > 0 || num(k.revenue) > 0;
  const money = (v) => formatPrice(num(v), cur);

  return (
    <div className="flex flex-col gap-6">
      {/* Titre + période (filtres en une ligne au-dessus des graphiques) */}
      <div className="flex items-end justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-2xl font-light text-stone-900 tracking-wide">Statistiques</h1>
          <p className="text-sm text-stone-400 mt-1">
            Vos ventes{data?.period ? ` du ${new Date(data.period.from).toLocaleDateString("fr-FR")} au ${new Date(data.period.to).toLocaleDateString("fr-FR")}` : ""}, comparées à la période précédente.
          </p>
        </div>
        <div className="flex border border-stone-200" role="tablist" aria-label="Période">
          {PERIODS.map((p) => (
            <button
              key={p.days}
              role="tab"
              aria-selected={days === p.days}
              onClick={() => setDays(p.days)}
              className={cn("text-xs px-4 py-2 transition-colors",
                days === p.days ? "bg-stone-900 text-white" : "text-stone-600 hover:bg-stone-50")}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {isError && (
        <p className="text-sm text-red-700 bg-red-50 border border-red-100 px-4 py-3">
          Statistiques indisponibles pour le moment. Réessayez dans un instant.
        </p>
      )}

      {/* Indicateurs */}
      <div className={cn("grid grid-cols-2 lg:grid-cols-3 gap-4 transition-opacity", isFetching && "opacity-60")}>
        <Tile label="Chiffre d'affaires" value={isLoading ? "—" : money(k.revenue)}
          hint="Total des commandes payées et non annulées sur la période.">
          <Delta current={k.revenue} previous={prev.revenue} />
        </Tile>
        <Tile label="Commandes" value={isLoading ? "—" : num(k.orders)}
          hint="Commandes passées sur la période, hors annulations.">
          <Delta current={k.orders} previous={prev.orders} />
        </Tile>
        <Tile label="Panier moyen" value={isLoading ? "—" : money(k.average_basket)}
          hint="Chiffre d'affaires divisé par le nombre de commandes payées.">
          <Delta current={k.average_basket} previous={prev.average_basket} />
        </Tile>
        <Tile label="Taux d'annulation" value={isLoading ? "—" : `${num(k.cancellation_rate).toLocaleString("fr-FR")} %`}
          hint="Commandes annulées / toutes les commandes de la période.">
          <Delta current={k.cancellation_rate} previous={prev.cancellation_rate} inverse absolute suffix=" pt" />
        </Tile>
        <Tile label="Délai de livraison" value={isLoading || k.avg_delivery_hours == null ? "—" : formatHours(k.avg_delivery_hours)}
          hint="Temps moyen entre la commande et la livraison confirmée.">
          {k.avg_delivery_hours != null && prev.avg_delivery_hours != null
            ? <Delta current={k.avg_delivery_hours} previous={prev.avg_delivery_hours} inverse />
            : <span className="text-xs text-stone-400">Commandes livrées uniquement</span>}
        </Tile>
        <Tile label="Clients" value={isLoading ? "—" : num(k.customers)}
          hint="Clients distincts ; récurrents = au moins 2 commandes sur la période.">
          <span className="text-xs text-stone-500">dont {num(k.repeat_customers)} récurrent{num(k.repeat_customers) > 1 ? "s" : ""}</span>
        </Tile>
      </div>

      {num(k.awaiting_payment) > 0 && (
        <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 px-4 py-3">
          {k.awaiting_payment} commande{k.awaiting_payment > 1 ? "s" : ""} en attente de paiement : non comptée{k.awaiting_payment > 1 ? "s" : ""} dans le chiffre d'affaires.
        </p>
      )}

      {/* Chiffre d'affaires dans le temps */}
      <Panel title="Chiffre d'affaires" subtitle={weekly ? "Par semaine" : "Par jour"}>
        {!isLoading && !hasSales ? (
          <p className="text-sm text-stone-400 text-center py-16">Aucune vente sur cette période.</p>
        ) : (
          <>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={series} margin={{ top: 4, right: 4, left: 0, bottom: 0 }} barCategoryGap={days <= 7 ? "30%" : "12%"}>
                  <CartesianGrid vertical={false} stroke={GRID} />
                  <XAxis dataKey="date" tickFormatter={(d) => fmtDay(d, false)} tick={{ fontSize: 10, fill: AXIS }}
                    axisLine={false} tickLine={false} minTickGap={24} />
                  <YAxis tick={{ fontSize: 10, fill: AXIS }} axisLine={false} tickLine={false} width={48}
                    tickFormatter={(v) => num(v).toLocaleString("fr-FR")} />
                  <Tooltip cursor={{ fill: "#F5F1EB" }} content={<ChartTooltip currency={cur} weekly={weekly} />} />
                  <Bar dataKey="revenue" fill={SERIES} radius={[4, 4, 0, 0]} maxBarSize={36} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <details className="mt-4 text-xs">
              <summary className="cursor-pointer text-stone-500 hover:text-stone-900">Voir les données</summary>
              <table className="w-full mt-3">
                <thead>
                  <tr className="text-left text-stone-400 border-b border-stone-100">
                    <th className="py-2 font-medium">{weekly ? "Semaine du" : "Jour"}</th>
                    <th className="py-2 font-medium text-right">Commandes</th>
                    <th className="py-2 font-medium text-right">Chiffre d'affaires</th>
                  </tr>
                </thead>
                <tbody>
                  {series.filter((r) => r.orders || r.revenue).map((r) => (
                    <tr key={r.date} className="border-b border-stone-50">
                      <td className="py-1.5 text-stone-600">{fmtDay(r.date, false)}</td>
                      <td className="py-1.5 text-right text-stone-600">{r.orders}</td>
                      <td className="py-1.5 text-right text-stone-900">{money(r.revenue)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </details>
          </>
        )}
      </Panel>

      {/* Produits */}
      <Panel title="Meilleurs produits" subtitle="Classés par chiffre d'affaires (commandes payées)">
        {(data?.top_products ?? []).length === 0 ? (
          <p className="text-xs text-stone-400 py-6 text-center">Aucun produit vendu sur cette période.</p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-[10px] uppercase tracking-wide text-stone-400 border-b border-stone-100">
                <th className="pb-2 font-medium w-8">#</th>
                <th className="pb-2 font-medium">Produit</th>
                <th className="pb-2 font-medium text-right">Vendus</th>
                <th className="pb-2 font-medium text-right w-1/3">Chiffre d'affaires</th>
              </tr>
            </thead>
            <tbody>
              {data.top_products.map((p, i) => {
                const max = num(data.top_products[0].revenue);
                return (
                  <tr key={p.product_id} className="border-b border-stone-50 last:border-0">
                    <td className="py-2.5 text-stone-400 text-xs">{i + 1}</td>
                    <td className="py-2.5 text-stone-800">{p.name}</td>
                    <td className="py-2.5 text-right text-stone-600">{p.qty}</td>
                    <td className="py-2.5">
                      <div className="flex items-center justify-end gap-3">
                        <div className="h-1.5 bg-stone-100 flex-1 max-w-[120px] hidden sm:block">
                          <div className="h-1.5 rounded-r" style={{ width: `${max ? (num(p.revenue) / max) * 100 : 0}%`, background: SERIES }} />
                        </div>
                        <span className="text-stone-900 font-medium whitespace-nowrap">{money(p.revenue)}</span>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </Panel>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Panel title="Moyens de paiement" subtitle="Chiffre d'affaires par moyen (commandes payées)">
          <RankList rows={data?.payment_methods ?? []} valueKey="revenue" empty="Aucun paiement sur cette période."
            format={(r) => `${money(r.revenue)} · ${r.orders} cmd`} />
        </Panel>
        <Panel title="Villes" subtitle="Les 5 villes qui commandent le plus">
          <RankList rows={data?.top_cities ?? []} valueKey="orders" empty="Aucune adresse renseignée."
            format={(r) => `${r.orders} commande${r.orders > 1 ? "s" : ""}`} />
        </Panel>
        <Panel title="Mode de livraison">
          <div className="grid grid-cols-2 gap-4">
            {["Livraison à domicile", "Retrait en boutique"].map((label) => {
              const row = (data?.delivery_methods ?? []).find((d) => d.label === label);
              const total = (data?.delivery_methods ?? []).reduce((s, d) => s + d.orders, 0);
              const n = row?.orders ?? 0;
              return (
                <div key={label}>
                  <p className="text-2xl font-light text-stone-900">{total ? Math.round((n / total) * 100) : 0} %</p>
                  <p className="text-xs text-stone-500 mt-1">{label}</p>
                  <p className="text-xs text-stone-400">{n} commande{n > 1 ? "s" : ""}</p>
                </div>
              );
            })}
          </div>
        </Panel>
        <Panel title="Suivi des commandes" subtitle="Statut actuel des commandes de la période">
          <ul className="flex flex-col divide-y divide-stone-50 text-sm">
            {Object.entries(STATUS_LABELS).map(([key, label]) => (
              <li key={key} className="flex justify-between py-2">
                <span className="text-stone-600">{label}</span>
                <span className="text-stone-900 font-medium">{num(data?.statuses?.[key])}</span>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </div>
  );
}

function formatHours(h) {
  const hours = num(h);
  if (hours < 48) return `${Math.round(hours)} h`;
  return `${(hours / 24).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} j`;
}
