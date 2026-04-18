import { useState } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  ArrowLeft, UserCheck, Store, ChevronRight, Mail, Phone, Calendar,
  Shield, ShieldAlert, RefreshCw, Trash2, Pencil, Ban, CheckCircle,
} from "lucide-react";
import { adminUserApi } from "../../../lib/api/admin.api";
import { ROUTES } from "../../../constants/routes";
import { cn } from "../../../utils/cn";

// ─── Mock fallback (par id) ───────────────────────────────────────────────────

const MOCK_BY_ID = {
  u1: { id: "u1", first_name: "Marie",    last_name: "Tremblay", email: "marie.tremblay@email.com", role: "owner",    is_active: true,  created_at: "2026-03-10T09:00:00Z", phone_number: "+1 514-555-0101", email_verified: true },
  u2: { id: "u2", first_name: "Luc",      last_name: "Bergeron", email: "luc.bergeron@email.com",   role: "owner",    is_active: true,  created_at: "2026-03-12T10:30:00Z", phone_number: null, email_verified: true },
  u3: { id: "u3", first_name: "Sophie",   last_name: "Leblanc",  email: "sophie.leblanc@email.com", role: "customer", is_active: true,  created_at: "2026-04-01T14:00:00Z", phone_number: "+1 438-555-0203", email_verified: false },
  u5: { id: "u5", first_name: "Julie",    last_name: "Morin",    email: "julie.morin@email.com",    role: "customer", is_active: false, created_at: "2026-04-10T11:00:00Z", phone_number: null, email_verified: true },
};
const MOCK_TENANT = {
  u1: { id: "t1", name: "Atelier du Nord",  status: "active",  products: 24, revenue: 12_430 },
  u2: { id: "t2", name: "BioMarché Québec", status: "pending", products: 0,  revenue: 0 },
};
const MOCK_ORDERS = [
  { id: "7F3A91BC", amount: 187.50, status: "PENDING",   date: "2026-04-18T09:14:00Z" },
  { id: "C4A7B290", amount:  38.75, status: "DELIVERED", date: "2026-04-12T10:05:00Z" },
  { id: "E1F9D53B", amount:  89.00, status: "DELIVERED", date: "2026-04-10T13:50:00Z" },
];

const ROLE_STYLE   = { admin: "bg-red-50 text-red-700", owner: "bg-indigo-50 text-indigo-700", customer: "bg-stone-100 text-stone-600" };
const ROLE_LABEL   = { admin: "Admin", owner: "Vendeur", customer: "Client" };
const TENANT_STYLE = { active: "bg-green-50 text-green-700", pending: "bg-amber-50 text-amber-700", suspended: "bg-red-50 text-red-700" };
const TENANT_LABEL = { active: "Active", pending: "En attente", suspended: "Suspendue" };
const ORDER_STYLE  = { PENDING: "bg-amber-50 text-amber-700", CONFIRMED: "bg-blue-50 text-blue-700", SHIPPED: "bg-indigo-50 text-indigo-700", DELIVERED: "bg-green-50 text-green-700", CANCELLED: "bg-red-50 text-red-700" };
const ORDER_LABEL  = { PENDING: "En attente", CONFIRMED: "Confirmée", SHIPPED: "Expédiée", DELIVERED: "Livrée", CANCELLED: "Annulée" };

function fmt(n)    { return new Intl.NumberFormat("fr-CA", { style: "currency", currency: "CAD" }).format(n); }
function fmtDate(iso) { return new Date(iso).toLocaleDateString("fr-CA", { day: "2-digit", month: "long", year: "numeric" }); }
function initials(u) { return `${u.first_name?.[0] ?? u.email?.[0] ?? "?"}${u.last_name?.[0] ?? ""}`.toUpperCase(); }

// Trouve l'user dans le cache de la liste (évite un appel réseau si getById pas dispo)
function getUserFromCache(qc, id) {
  const pages = qc.getQueriesData({ queryKey: ["admin-users"] });
  for (const [, data] of pages) {
    const list = Array.isArray(data) ? data : data?.items ?? [];
    const found = list.find((u) => u.id === id);
    if (found) return found;
  }
  return null;
}

// ─── Modals ───────────────────────────────────────────────────────────────────

function ConfirmModal({ action, user, onConfirm, onCancel, isPending }) {
  const name = user?.first_name ?? user?.email ?? "cet utilisateur";
  const cfg = {
    delete:          { title: "Supprimer l'utilisateur",   body: `Supprimer définitivement ${name} ? Action irréversible.`, btn: "Supprimer",  cls: "bg-red-600 hover:bg-red-700" },
    ban:             { title: "Bannir l'utilisateur",      body: `Bannir ${name} ? Le compte sera désactivé.`,              btn: "Bannir",     cls: "bg-red-600 hover:bg-red-700" },
    suspend:         { title: "Suspendre l'utilisateur",   body: `Suspendre temporairement ${name} ?`,                     btn: "Suspendre",  cls: "bg-amber-600 hover:bg-amber-700" },
    "promote-admin": { title: "Promouvoir administrateur", body: `Donner les droits admin à ${name} ? Accès complet à la plateforme.`, btn: "Promouvoir", cls: "bg-stone-900 hover:bg-stone-700" },
  };
  const c = cfg[action]; if (!c) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <div className="bg-white w-full max-w-sm mx-4 p-6 shadow-xl">
        <h3 className="text-sm font-semibold text-stone-900">{c.title}</h3>
        <p className="text-xs text-stone-500 mt-2 leading-relaxed">{c.body}</p>
        <div className="flex items-center gap-3 mt-5">
          <button onClick={onConfirm} disabled={isPending} className={cn("text-white text-xs px-4 py-2 transition-colors disabled:opacity-50", c.cls)}>
            {isPending ? "En cours…" : c.btn}
          </button>
          <button onClick={onCancel} className="text-xs text-stone-400 hover:text-stone-900 transition-colors">Annuler</button>
        </div>
      </div>
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function AdminUserDetailPage() {
  const { id } = useParams();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [modal, setModal] = useState(null);

  // Essaie d'abord le cache de la liste, puis l'API, puis le mock
  const cachedUser = getUserFromCache(qc, id);

  const { data: user, isLoading } = useQuery({
    queryKey: ["admin-user", id],
    queryFn: () => adminUserApi.getById(id),
    placeholderData: cachedUser ?? MOCK_BY_ID[id] ?? null,
    enabled: !cachedUser, // skip si déjà en cache
    retry: false,
  });

  const resolvedUser = cachedUser ?? user ?? MOCK_BY_ID[id];
  const tenant = MOCK_TENANT[id] ?? null;

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["admin-users"] });
    qc.removeQueries({ queryKey: ["admin-user", id] });
  };

  const notImpl = () => toast.error("Non disponible — backend en cours de développement");

  const promoteMutation = useMutation({
    mutationFn: (role) => role === "owner" ? adminUserApi.promoteToOwner(id) : adminUserApi.promoteToAdmin(id),
    onSuccess: (_, role) => {
      toast.success(role === "owner" ? "Promu vendeur" : "Promu administrateur");
      invalidate(); setModal(null);
    },
    onError: (err) => { if (err.message === "not_implemented") notImpl(); else toast.error("Échec de la promotion"); },
  });

  const handleConfirm = () => {
    if (modal === "delete")        { notImpl(); setModal(null); }
    if (modal === "ban")           { notImpl(); setModal(null); }
    if (modal === "suspend")       { notImpl(); setModal(null); }
    if (modal === "promote-admin") promoteMutation.mutate("admin");
  };

  if (isLoading && !resolvedUser) return <div className="flex items-center justify-center h-64 text-sm text-stone-400">Chargement…</div>;
  if (!resolvedUser) return <div className="flex items-center justify-center h-64 text-sm text-stone-400">Utilisateur introuvable</div>;

  const u = resolvedUser;

  return (
    <div className="space-y-6">

      {["delete", "ban", "suspend", "promote-admin"].includes(modal) && (
        <ConfirmModal action={modal} user={u} onConfirm={handleConfirm}
          onCancel={() => setModal(null)} isPending={promoteMutation.isPending} />
      )}

      <Link to={ROUTES.ADMIN_USERS} className="inline-flex items-center gap-1.5 text-xs text-stone-400 hover:text-stone-900 transition-colors">
        <ArrowLeft size={13} strokeWidth={1.5} /> Retour aux utilisateurs
      </Link>

      {/* Header card */}
      <div className="bg-white border border-stone-100 p-6">
        <div className="flex items-start gap-5 flex-wrap">
          <div className={cn("w-14 h-14 text-white text-base font-medium flex items-center justify-center shrink-0",
            u.role === "admin" ? "bg-red-500" : "bg-stone-900")}>
            {initials(u)}
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-3 flex-wrap">
              <h1 className="text-base font-semibold text-stone-900">
                {u.first_name || u.last_name ? `${u.first_name ?? ""} ${u.last_name ?? ""}`.trim() : u.email}
              </h1>
              <span className={cn("text-[10px] font-medium px-2 py-0.5", ROLE_STYLE[u.role])}>{ROLE_LABEL[u.role] ?? u.role}</span>
              <span className={cn("text-[10px] font-medium px-2 py-0.5", u.is_active ? "bg-green-50 text-green-700" : "bg-stone-100 text-stone-500")}>
                {u.is_active ? "Actif" : "Inactif"}
              </span>
              {u.email_verified === false && (
                <span className="text-[10px] font-medium px-2 py-0.5 bg-amber-50 text-amber-700">Email non vérifié</span>
              )}
            </div>
            <div className="mt-2 flex flex-wrap gap-4">
              <span className="flex items-center gap-1.5 text-xs text-stone-500"><Mail size={12} strokeWidth={1.5} className="text-stone-400" />{u.email}</span>
              {u.phone_number && <span className="flex items-center gap-1.5 text-xs text-stone-500"><Phone size={12} strokeWidth={1.5} className="text-stone-400" />{u.phone_number}</span>}
              <span className="flex items-center gap-1.5 text-xs text-stone-400"><Calendar size={12} strokeWidth={1.5} />Inscrit le {fmtDate(u.created_at)}</span>
            </div>
          </div>

          {/* Actions */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {u.role === "customer" && (
              <button onClick={() => promoteMutation.mutate("owner")} disabled={promoteMutation.isPending}
                className="flex items-center gap-1.5 border border-indigo-200 text-indigo-700 text-xs px-3 py-2 hover:bg-indigo-50 transition-colors disabled:opacity-50">
                <UserCheck size={12} strokeWidth={1.5} />
                {promoteMutation.isPending ? "En cours…" : "Promouvoir vendeur"}
              </button>
            )}
            {(u.role === "customer" || u.role === "owner") && (
              <button onClick={() => setModal("promote-admin")}
                className="flex items-center gap-1.5 border border-red-200 text-red-700 text-xs px-3 py-2 hover:bg-red-50 transition-colors">
                <Shield size={12} strokeWidth={1.5} /> Promouvoir admin
              </button>
            )}
            {u.is_active ? (
              <button onClick={() => setModal("suspend")}
                className="flex items-center gap-1.5 border border-amber-200 text-amber-700 text-xs px-3 py-2 hover:bg-amber-50 transition-colors">
                <ShieldAlert size={12} strokeWidth={1.5} /> Suspendre
              </button>
            ) : (
              <button onClick={notImpl}
                className="flex items-center gap-1.5 border border-green-200 text-green-700 text-xs px-3 py-2 hover:bg-green-50 transition-colors">
                <RefreshCw size={12} strokeWidth={1.5} /> Réactiver
              </button>
            )}
            <button onClick={() => setModal("ban")}
              className="flex items-center gap-1.5 border border-red-200 text-red-600 text-xs px-3 py-2 hover:bg-red-50 transition-colors">
              <Ban size={12} strokeWidth={1.5} /> Bannir
            </button>
            <button onClick={() => setModal("delete")}
              className="flex items-center gap-1.5 border border-red-200 text-red-600 text-xs px-3 py-2 hover:bg-red-50 transition-colors">
              <Trash2 size={12} strokeWidth={1.5} /> Supprimer
            </button>
          </div>
        </div>
      </div>

      {/* Body */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

        {/* Boutique (owner) */}
        {u.role === "owner" && (
          <div className="bg-white border border-stone-100">
            <div className="px-5 py-4 border-b border-stone-100 flex items-center gap-2">
              <Store size={14} strokeWidth={1.5} className="text-stone-500" />
              <span className="text-sm font-medium text-stone-900">Boutique</span>
            </div>
            {tenant ? (
              <div className="px-5 py-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-stone-900">{tenant.name}</p>
                    <p className="text-[11px] text-stone-400 mt-0.5">ID : {tenant.id}</p>
                  </div>
                  <span className={cn("text-[10px] font-medium px-2 py-0.5", TENANT_STYLE[tenant.status])}>{TENANT_LABEL[tenant.status]}</span>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="bg-stone-50 px-3 py-2.5"><p className="text-xs font-semibold text-stone-900">{tenant.products}</p><p className="text-[10px] text-stone-400 mt-0.5">Produits</p></div>
                  <div className="bg-stone-50 px-3 py-2.5"><p className="text-xs font-semibold text-stone-900">{fmt(tenant.revenue)}</p><p className="text-[10px] text-stone-400 mt-0.5">Revenus totaux</p></div>
                </div>
                <Link to={ROUTES.ADMIN_TENANT_DETAIL(tenant.id)} className="flex items-center gap-0.5 text-xs text-stone-400 hover:text-stone-900 transition-colors">
                  Voir la boutique <ChevronRight size={12} />
                </Link>
              </div>
            ) : (
              <div className="px-5 py-6 text-center text-xs text-stone-400">Aucune boutique enregistrée</div>
            )}
          </div>
        )}

        {/* Commandes */}
        <div className="bg-white border border-stone-100">
          <div className="px-5 py-4 border-b border-stone-100">
            <span className="text-sm font-medium text-stone-900">Commandes récentes</span>
          </div>
          <div className="divide-y divide-stone-50">
            {MOCK_ORDERS.map((o) => (
              <div key={o.id} className="flex items-center gap-4 px-5 py-3.5">
                <span className="text-xs font-mono text-stone-400 shrink-0">#{o.id}</span>
                <span className="flex-1 text-xs font-medium text-stone-900">{fmt(o.amount)}</span>
                <span className={cn("text-[10px] font-medium px-2 py-0.5 shrink-0", ORDER_STYLE[o.status])}>{ORDER_LABEL[o.status]}</span>
                <span className="text-[10px] text-stone-400 shrink-0">{new Date(o.date).toLocaleDateString("fr-CA")}</span>
              </div>
            ))}
          </div>
          <div className="px-5 py-3 border-t border-stone-50">
            <p className="text-[11px] text-stone-400">
              Total : <span className="font-medium text-stone-700">{fmt(MOCK_ORDERS.reduce((s, o) => s + o.amount, 0))}</span>
            </p>
          </div>
        </div>

      </div>
    </div>
  );
}
