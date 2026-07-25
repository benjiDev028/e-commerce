import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { FileText, Clock, CheckCircle, XCircle } from "lucide-react";
import { adminApplicationApi } from "../../../lib/api/admin.api";
import { ROUTES } from "../../../constants/routes";
import { cn } from "../../../utils/cn";

function fmtDate(iso) {
  return new Date(iso).toLocaleDateString("fr-CA", {
    day: "2-digit", month: "short", year: "numeric",
  });
}

const STATUS_LABEL = {
  pending:  "En attente",
  approved: "Approuvée",
  rejected: "Refusée",
};

const STATUS_STYLE = {
  pending:  "bg-amber-50 text-amber-700",
  approved: "bg-green-50 text-green-700",
  rejected: "bg-red-50 text-red-700",
};

const STATUS_ICON = {
  pending:  Clock,
  approved: CheckCircle,
  rejected: XCircle,
};

const TABS = [
  { key: null,       label: "Toutes" },
  { key: "pending",  label: "En attente" },
  { key: "approved", label: "Approuvées" },
  { key: "rejected", label: "Refusées" },
];

export default function AdminShopApplicationsPage() {
  const [activeTab, setActiveTab] = useState(null);
  const [page, setPage] = useState(1);
  const limit = 20;

  const { data: stats } = useQuery({
    queryKey: ["admin-application-stats"],
    queryFn: adminApplicationApi.getStats,
    staleTime: 30_000,
  });

  const { data, isLoading } = useQuery({
    queryKey: ["admin-applications", activeTab, page],
    queryFn: () => adminApplicationApi.getAll({ status: activeTab ?? undefined, page, limit }),
    staleTime: 30_000,
  });

  const applications = data?.data ?? [];
  const total = data?.total ?? 0;
  const totalPages = Math.ceil(total / limit);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-light text-stone-900 tracking-wide">Demandes boutiques</h1>
        <p className="text-xs text-stone-400 mt-1">Instruire les candidatures des futurs vendeurs.</p>
      </div>

      {/* Stats */}
      {stats && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[
            { label: "Total",        value: stats.total,    color: "text-stone-900" },
            { label: "En attente",   value: stats.pending,  color: "text-amber-600" },
            { label: "Approuvées",   value: stats.approved, color: "text-green-600" },
            { label: "Refusées",     value: stats.rejected, color: "text-red-600" },
          ].map(({ label, value, color }) => (
            <div key={label} className="bg-white border border-stone-100 px-5 py-4">
              <p className="text-xs text-stone-400 mb-1">{label}</p>
              <p className={cn("text-2xl font-light", color)}>{value}</p>
            </div>
          ))}
        </div>
      )}

      {/* Tabs */}
      <div className="flex items-center gap-1 border-b border-stone-100">
        {TABS.map((tab) => (
          <button
            key={tab.key ?? "all"}
            onClick={() => { setActiveTab(tab.key); setPage(1); }}
            className={cn(
              "px-4 py-2.5 text-xs font-medium tracking-wide border-b-2 -mb-px transition-colors",
              activeTab === tab.key
                ? "border-stone-900 text-stone-900"
                : "border-transparent text-stone-400 hover:text-stone-700"
            )}
          >
            {tab.label}
            {tab.key === "pending" && stats?.pending > 0 && (
              <span className="ml-1.5 bg-amber-500 text-white text-[9px] px-1.5 py-0.5 rounded-full font-bold">
                {stats.pending}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* Liste */}
      <div className="bg-white border border-stone-100">
        {isLoading ? (
          <div className="divide-y divide-stone-50">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="px-6 py-4 animate-pulse flex gap-4">
                <div className="h-3 bg-stone-100 w-1/4 rounded" />
                <div className="h-3 bg-stone-100 w-1/3 rounded" />
                <div className="h-3 bg-stone-100 w-1/5 rounded ml-auto" />
              </div>
            ))}
          </div>
        ) : applications.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <FileText size={32} strokeWidth={1} className="text-stone-200 mb-3" />
            <p className="text-sm text-stone-400">Aucune demande</p>
          </div>
        ) : (
          <div className="divide-y divide-stone-50">
            {applications.map((app) => {
              const Icon = STATUS_ICON[app.status] ?? Clock;
              return (
                <div
                  key={app.id}
                  className="flex items-center justify-between px-6 py-4 hover:bg-stone-50 transition-colors"
                >
                  <div className="flex items-center gap-4 min-w-0">
                    <Icon size={14} strokeWidth={1.5} className={
                      app.status === "pending" ? "text-amber-500" :
                      app.status === "approved" ? "text-green-500" : "text-red-500"
                    } />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-stone-900 truncate">{app.shop_name}</p>
                      <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                        {app.categories?.slice(0, 3).map((cat) => (
                          <span key={cat} className="text-[10px] bg-stone-100 text-stone-500 px-1.5 py-0.5">
                            {cat}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-4 shrink-0">
                    <p className="text-[11px] text-stone-400">{fmtDate(app.created_at)}</p>
                    <span className={cn("text-[10px] px-2 py-0.5 font-medium", STATUS_STYLE[app.status])}>
                      {STATUS_LABEL[app.status] ?? app.status}
                    </span>
                    <Link
                      to={ROUTES.ADMIN_APPLICATION_DETAIL(app.id)}
                      className="text-xs text-stone-500 border border-stone-200 px-2.5 py-1 hover:bg-stone-900 hover:text-white hover:border-stone-900 transition-colors"
                    >
                      Voir
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between px-6 py-3 border-t border-stone-100">
            <p className="text-xs text-stone-400">{total} demandes</p>
            <div className="flex items-center gap-2">
              <button
                disabled={page === 1}
                onClick={() => setPage((p) => p - 1)}
                className="text-xs px-3 py-1.5 border border-stone-200 text-stone-500 hover:bg-stone-50 disabled:opacity-40"
              >
                Précédent
              </button>
              <span className="text-xs text-stone-400">{page} / {totalPages}</span>
              <button
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="text-xs px-3 py-1.5 border border-stone-200 text-stone-500 hover:bg-stone-50 disabled:opacity-40"
              >
                Suivant
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
