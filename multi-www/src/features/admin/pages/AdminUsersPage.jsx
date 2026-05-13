import { useState, useRef, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { useSearchParamState } from "../../../hooks/useSearchParamState";
import { useDebounce } from "../../../hooks/useDebounce";
import { toast } from "sonner";
import {
  Search, Plus, ChevronRight, UserCheck, MoreVertical,
  ShieldAlert, Ban, RefreshCw, Trash2, Shield, Pencil,
} from "lucide-react";
import { adminUserApi } from "../../../lib/api/admin.api";
import { ROUTES } from "../../../constants/routes";
import { cn } from "../../../utils/cn";
import StatusBadge from "../../../components/ui/StatusBadge";
import { TableSkeleton } from "../../../components/ui/Skeleton";
import Modal from "../../../components/ui/Modal";

// ─── Mock fallback (si backend indisponible) ──────────────────────────────────

const MOCK_USERS = [
  { id: "u1", first_name: "Marie",    last_name: "Tremblay", email: "marie.tremblay@email.com", role: "owner",    is_active: true,  created_at: "2026-03-10T09:00:00Z" },
  { id: "u2", first_name: "Luc",      last_name: "Bergeron", email: "luc.bergeron@email.com",   role: "owner",    is_active: true,  created_at: "2026-03-12T10:30:00Z" },
  { id: "u3", first_name: "Sophie",   last_name: "Leblanc",  email: "sophie.leblanc@email.com", role: "customer", is_active: true,  created_at: "2026-04-01T14:00:00Z" },
  { id: "u4", first_name: "Pierre",   last_name: "Gauthier", email: "p.gauthier@email.com",     role: "customer", is_active: true,  created_at: "2026-04-05T08:20:00Z" },
  { id: "u5", first_name: "Julie",    last_name: "Morin",    email: "julie.morin@email.com",    role: "customer", is_active: false, created_at: "2026-04-10T11:00:00Z" },
  { id: "u6", first_name: "André",    last_name: "Roy",      email: "andre.roy@email.com",      role: "owner",    is_active: true,  created_at: "2026-02-20T09:45:00Z" },
  { id: "u7", first_name: "Isabelle", last_name: "Côté",     email: "isa.cote@email.com",       role: "customer", is_active: false, created_at: "2026-04-15T16:30:00Z" },
  { id: "u8", first_name: "Marc",     last_name: "Fortin",   email: "marc.fortin@email.com",    role: "admin",    is_active: true,  created_at: "2026-01-05T09:00:00Z" },
];

// ─── Constants ────────────────────────────────────────────────────────────────

const ROLE_LABEL = { admin: "Admin", owner: "Vendeur", customer: "Client" };

function fmtDate(iso) {
  return new Date(iso).toLocaleDateString("fr-CA", { day: "2-digit", month: "short", year: "numeric" });
}
function initials(u) {
  return `${u.first_name?.[0] ?? u.email?.[0] ?? "?"}${u.last_name?.[0] ?? ""}`.toUpperCase();
}

// ─── Normalise la réponse backend (liste brute ou {items}) ───────────────────

function normalizeUsers(data) {
  if (!data) return [];
  if (Array.isArray(data)) return data;
  if (Array.isArray(data.data))  return data.data;   // { data: [], total, ... }
  if (Array.isArray(data.items)) return data.items;  // { items: [], ... }
  return [];
}

// ─── Action dropdown ──────────────────────────────────────────────────────────

function ActionMenu({ user, onAction }) {
  const [open, setOpen] = useState(false);
  const [openUp, setOpenUp] = useState(false);
  const ref = useRef(null);
  const btnRef = useRef(null);

  useEffect(() => {
    const h = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);

  const handleOpen = () => {
    if (btnRef.current) {
      const rect = btnRef.current.getBoundingClientRect();
      setOpenUp(window.innerHeight - rect.bottom < 220);
    }
    setOpen((v) => !v);
  };

  const act = (action) => { setOpen(false); onAction(user, action); };

  return (
    <div ref={ref} className="relative">
      <button
        ref={btnRef}
        onClick={handleOpen}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Actions"
        className="p-1 text-stone-400 hover:text-stone-900 transition-colors"
      >
        <MoreVertical size={14} strokeWidth={1.5} />
      </button>
      {open && (
        <div role="menu" className={`absolute right-0 w-52 bg-white border border-stone-100 shadow-lg z-50 py-1 ${openUp ? "bottom-full mb-1" : "top-full mt-1"}`}>
          <button role="menuitem" onClick={() => act("edit")} className="flex items-center gap-2.5 w-full px-3 py-2 text-xs text-stone-700 hover:bg-stone-50">
            <Pencil size={12} strokeWidth={1.5} className="text-stone-400" /> Modifier
          </button>

          {user.role === "customer" && (
            <button role="menuitem" onClick={() => act("promote-owner")} className="flex items-center gap-2.5 w-full px-3 py-2 text-xs text-indigo-700 hover:bg-indigo-50">
              <UserCheck size={12} strokeWidth={1.5} /> Promouvoir vendeur
            </button>
          )}
          {(user.role === "customer" || user.role === "owner") && (
            <button role="menuitem" onClick={() => act("promote-admin")} className="flex items-center gap-2.5 w-full px-3 py-2 text-xs text-red-700 hover:bg-red-50">
              <Shield size={12} strokeWidth={1.5} /> Promouvoir admin
            </button>
          )}

          <div className="border-t border-stone-100 my-1" />

          {user.is_active ? (
            <button role="menuitem" onClick={() => act("suspend")} className="flex items-center gap-2.5 w-full px-3 py-2 text-xs text-amber-700 hover:bg-amber-50">
              <ShieldAlert size={12} strokeWidth={1.5} /> Suspendre
            </button>
          ) : (
            <button role="menuitem" onClick={() => act("activate")} className="flex items-center gap-2.5 w-full px-3 py-2 text-xs text-green-700 hover:bg-green-50">
              <RefreshCw size={12} strokeWidth={1.5} /> Réactiver
            </button>
          )}
          <button role="menuitem" onClick={() => act("ban")} className="flex items-center gap-2.5 w-full px-3 py-2 text-xs text-red-600 hover:bg-red-50">
            <Ban size={12} strokeWidth={1.5} /> Bannir
          </button>

          <div className="border-t border-stone-100 my-1" />
          <button role="menuitem" onClick={() => act("delete")} className="flex items-center gap-2.5 w-full px-3 py-2 text-xs text-red-600 hover:bg-red-50">
            <Trash2 size={12} strokeWidth={1.5} /> Supprimer
          </button>
        </div>
      )}
    </div>
  );
}

// ─── Modals ───────────────────────────────────────────────────────────────────

function ConfirmModal({ action, user, onConfirm, onCancel, isPending }) {
  const cfg = {
    delete:          { title: "Supprimer l'utilisateur",   body: `Supprimer définitivement ${user?.first_name ?? user?.email} ? Action irréversible.`, btn: "Supprimer",  cls: "bg-red-600 hover:bg-red-700" },
    ban:             { title: "Bannir l'utilisateur",      body: `Bannir ${user?.first_name ?? user?.email} ? Le compte sera désactivé de façon permanente.`, btn: "Bannir", cls: "bg-red-600 hover:bg-red-700" },
    suspend:         { title: "Suspendre l'utilisateur",   body: `Suspendre temporairement ${user?.first_name ?? user?.email} ?`, btn: "Suspendre", cls: "bg-amber-600 hover:bg-amber-700" },
    "promote-admin": { title: "Promouvoir administrateur", body: `Accorder les droits admin à ${user?.first_name ?? user?.email} ? Accès complet à la plateforme.`, btn: "Promouvoir", cls: "bg-stone-900 hover:bg-stone-700" },
  };
  const c = cfg[action];
  if (!c) return null;
  return (
    <Modal title={c.title} onClose={onCancel} size="sm">
      <div className="p-6">
        <h3 className="text-sm font-semibold text-stone-900">{c.title}</h3>
        <p className="text-xs text-stone-500 mt-2 leading-relaxed">{c.body}</p>
        <div className="flex items-center gap-3 mt-5">
          <button onClick={onConfirm} disabled={isPending} className={cn("text-white text-xs px-4 py-2 transition-colors disabled:opacity-50", c.cls)}>
            {isPending ? "En cours…" : c.btn}
          </button>
          <button onClick={onCancel} className="text-xs text-stone-400 hover:text-stone-900 transition-colors">Annuler</button>
        </div>
      </div>
    </Modal>
  );
}

function EditModal({ user, onClose, onSave, isPending }) {
  const [form, setForm] = useState({ first_name: user.first_name ?? "", last_name: user.last_name ?? "", email: user.email });
  return (
    <Modal title="Modifier l'utilisateur" onClose={onClose} size="md">
      <div className="p-6">
        <h3 className="text-sm font-semibold text-stone-900 mb-4">Modifier l'utilisateur</h3>
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            {["first_name", "last_name"].map((f) => (
              <div key={f}>
                <label className="block text-xs font-medium text-stone-700 mb-1">{f === "first_name" ? "Prénom" : "Nom"}</label>
                <input value={form[f]} onChange={(e) => setForm((p) => ({ ...p, [f]: e.target.value }))}
                  className="w-full border border-stone-200 text-sm px-3 py-2.5 outline-none focus:border-stone-900 bg-white" />
              </div>
            ))}
          </div>
          <div>
            <label className="block text-xs font-medium text-stone-700 mb-1">Email</label>
            <input type="email" value={form.email} onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
              className="w-full border border-stone-200 text-sm px-3 py-2.5 outline-none focus:border-stone-900 bg-white" />
          </div>
          <p className="text-[11px] text-amber-600">⏳ Modification non disponible côté backend pour l'instant.</p>
        </div>
        <div className="flex items-center gap-3 mt-5">
          <button onClick={() => onSave(form)} disabled={isPending}
            className="bg-stone-900 text-white text-xs px-4 py-2 hover:bg-stone-700 transition-colors disabled:opacity-50">
            {isPending ? "Enregistrement…" : "Enregistrer"}
          </button>
          <button onClick={onClose} className="text-xs text-stone-400 hover:text-stone-900 transition-colors">Annuler</button>
        </div>
      </div>
    </Modal>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function AdminUsersPage() {
  const qc = useQueryClient();
  const [search, setSearch]       = useSearchParamState("q", "");
  const [roleFilter, setRoleFilter] = useSearchParamState("role", "all");
  const [page, setPage]           = useSearchParamState("page", "0");
  const pageNum = Number(page);
  const [searchInput, setSearchInput] = useState(search);
  const debouncedSearch = useDebounce(searchInput);
  useEffect(() => { setSearch(debouncedSearch); }, [debouncedSearch, setSearch]);
  const [modal, setModal] = useState(null); // { type, user }
  const LIMIT = 20;

  // ✅ Vraie API
  const { data: rawData, isLoading, isError } = useQuery({
    queryKey: ["admin-users", pageNum],
    queryFn: () => adminUserApi.getAll({ limit: LIMIT, offset: pageNum * LIMIT }),
    placeholderData: (prev) => prev,
    retry: 1,
  });

  // Normalise peu importe si le backend retourne [] ou { items: [] }
  const allUsers = isError ? MOCK_USERS : normalizeUsers(rawData);
  const usingMock = isError;

  // ─── Mutations ────────────────────────────────────────────────────────────

  const promoteMutation = useMutation({
    mutationFn: ({ userId, role }) =>
      role === "admin" ? adminUserApi.promoteToAdmin(userId) : adminUserApi.promoteToOwner(userId),
    onSuccess: (_, v) => {
      toast.success(v.role === "admin" ? "Promu administrateur" : "Promu vendeur");
      qc.invalidateQueries({ queryKey: ["admin-users"] });
      setModal(null);
    },
    onError: (err) => {
      if (err.message === "not_implemented") toast.error("Non disponible — backend en cours de développement");
      else toast.error("Échec de la promotion");
    },
  });

  const statusMutation = useMutation({
    mutationFn: ({ userId, status }) => adminUserApi.updateStatus(userId, status),
    onSuccess: () => { toast.success("Statut mis à jour"); qc.invalidateQueries({ queryKey: ["admin-users"] }); setModal(null); },
    onError: (err) => {
      if (err.message === "not_implemented") toast.error("Non disponible — backend en cours de développement");
      else toast.error("Échec de la mise à jour");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (userId) => adminUserApi.delete(userId),
    onSuccess: () => { toast.success("Utilisateur supprimé"); qc.invalidateQueries({ queryKey: ["admin-users"] }); setModal(null); },
    onError: (err) => {
      if (err.message === "not_implemented") toast.error("Non disponible — backend en cours de développement");
      else toast.error("Échec de la suppression");
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ userId, data }) => adminUserApi.update(userId, data),
    onSuccess: () => { toast.success("Modifié"); qc.invalidateQueries({ queryKey: ["admin-users"] }); setModal(null); },
    onError: (err) => {
      if (err.message === "not_implemented") toast.error("Non disponible — backend en cours de développement");
      else toast.error("Échec");
    },
  });

  const handleAction = (user, action) => {
    if (action === "edit")           return setModal({ type: "edit", user });
    if (action === "delete")         return setModal({ type: "delete", user });
    if (action === "ban")            return setModal({ type: "ban", user });
    if (action === "suspend")        return setModal({ type: "suspend", user });
    if (action === "promote-admin")  return setModal({ type: "promote-admin", user });
    if (action === "activate")       return statusMutation.mutate({ userId: user.id, status: "active" });
    if (action === "promote-owner")  return promoteMutation.mutate({ userId: user.id, role: "owner" });
  };

  const handleConfirm = () => {
    const { type, user } = modal;
    if (type === "delete")        deleteMutation.mutate(user.id);
    if (type === "ban")           statusMutation.mutate({ userId: user.id, status: "banned" });
    if (type === "suspend")       statusMutation.mutate({ userId: user.id, status: "suspended" });
    if (type === "promote-admin") promoteMutation.mutate({ userId: user.id, role: "admin" });
  };

  const isPending = promoteMutation.isPending || statusMutation.isPending || deleteMutation.isPending;

  // Filtre client-side
  const filtered = allUsers.filter((u) => {
    const matchRole = roleFilter === "all" || u.role === roleFilter;
    const q = searchInput.toLowerCase();
    return matchRole && (!q
      || (u.first_name ?? "").toLowerCase().includes(q)
      || (u.last_name  ?? "").toLowerCase().includes(q)
      || u.email.toLowerCase().includes(q));
  });

  const stats = {
    total:   allUsers.length,
    active:  allUsers.filter((u) => u.is_active).length,
    inactive: allUsers.filter((u) => !u.is_active).length,
  };

  return (
    <div className="space-y-6">

      {/* Modals */}
      {modal?.type === "edit" && (
        <EditModal user={modal.user} onClose={() => setModal(null)}
          onSave={(data) => updateMutation.mutate({ userId: modal.user.id, data })}
          isPending={updateMutation.isPending} />
      )}
      {["delete", "ban", "suspend", "promote-admin"].includes(modal?.type) && (
        <ConfirmModal action={modal.type} user={modal.user}
          onConfirm={handleConfirm} onCancel={() => setModal(null)} isPending={isPending} />
      )}

      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-semibold text-stone-900">Utilisateurs</h1>
          <p className="text-xs text-stone-400 mt-0.5">
            {stats.total} inscrits — {stats.active} actifs, {stats.inactive} inactifs
            {usingMock && <span className="ml-2 text-amber-500">· données de démonstration</span>}
          </p>
        </div>
        <Link to={ROUTES.ADMIN_USER_NEW}
          className="flex items-center gap-2 bg-stone-900 text-white text-xs px-4 py-2.5 hover:bg-stone-700 transition-colors">
          <Plus size={13} strokeWidth={1.5} />
          Nouvel utilisateur
        </Link>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2 border border-stone-200 bg-white px-3 py-2 w-64">
          <Search size={13} strokeWidth={1.5} className="text-stone-400 shrink-0" />
          <input type="text" placeholder="Nom, email…" value={searchInput}
            onChange={(e) => { setSearchInput(e.target.value); setPage("0"); }}
            className="flex-1 text-sm text-stone-900 placeholder-stone-400 outline-none bg-transparent" />
        </div>
        {["all", "customer", "owner", "admin"].map((r) => (
          <button key={r} onClick={() => { setRoleFilter(r); setPage("0"); }}
            className={cn("text-xs px-3 py-2 border transition-colors",
              roleFilter === r ? "bg-stone-900 text-white border-stone-900" : "bg-white text-stone-500 border-stone-200 hover:border-stone-400"
            )}>
            {r === "all" ? "Tous" : ROLE_LABEL[r]}
          </button>
        ))}
      </div>

      {/* Table */}
      <div className="bg-white border border-stone-100 overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-stone-100 bg-stone-50">
              <th className="text-left text-xs font-medium text-stone-500 px-5 py-3">Utilisateur</th>
              <th className="text-left text-xs font-medium text-stone-500 px-5 py-3">Email</th>
              <th className="text-left text-xs font-medium text-stone-500 px-5 py-3">Rôle</th>
              <th className="text-left text-xs font-medium text-stone-500 px-5 py-3">Statut</th>
              <th className="text-left text-xs font-medium text-stone-500 px-5 py-3">Inscrit le</th>
              <th className="text-right text-xs font-medium text-stone-500 px-5 py-3">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-50">
            {isLoading ? (
              <TableSkeleton rows={5} cols={6} />
            ) : filtered.length === 0 ? (
              <tr><td colSpan={6} className="px-5 py-12 text-center text-sm text-stone-400">Aucun utilisateur trouvé</td></tr>
            ) : filtered.map((u) => (
              <tr key={u.id} className={cn("hover:bg-stone-50 transition-colors", !u.is_active && "opacity-60")}>
                <td className="px-5 py-3.5">
                  <div className="flex items-center gap-3">
                    <div className={cn("w-7 h-7 text-white text-xs font-medium flex items-center justify-center shrink-0",
                      u.role === "admin" ? "bg-red-500" : "bg-stone-900")}>
                      {initials(u)}
                    </div>
                    <span className="text-xs font-medium text-stone-900">
                      {u.first_name || u.last_name ? `${u.first_name ?? ""} ${u.last_name ?? ""}`.trim() : "—"}
                    </span>
                  </div>
                </td>
                <td className="px-5 py-3.5 text-xs text-stone-500">{u.email}</td>
                <td className="px-5 py-3.5">
                  <StatusBadge type="role" status={u.role} />
                </td>
                <td className="px-5 py-3.5">
                  <StatusBadge type="active" status={u.is_active} />
                </td>
                <td className="px-5 py-3.5 text-xs text-stone-400">{fmtDate(u.created_at)}</td>
                <td className="px-5 py-3.5">
                  <div className="flex items-center justify-end gap-2">
                    <Link to={ROUTES.ADMIN_USER_DETAIL(u.id)}
                      className="flex items-center gap-0.5 text-[10px] text-stone-400 hover:text-stone-900 transition-colors">
                      Détail <ChevronRight size={11} />
                    </Link>
                    <ActionMenu user={u} onAction={handleAction} />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* Pagination */}
        {!isLoading && ((rawData?.total ?? allUsers.length) > LIMIT) && (
          <div className="flex items-center justify-between px-5 py-3 border-t border-stone-100">
            <button onClick={() => setPage(String(Math.max(0, pageNum - 1)))} disabled={pageNum === 0}
              className="text-xs text-stone-400 hover:text-stone-900 disabled:opacity-30 transition-colors">
              ← Précédent
            </button>
            <span className="text-xs text-stone-400">Page {pageNum + 1}</span>
            <button onClick={() => setPage(String(pageNum + 1))}
              className="text-xs text-stone-400 hover:text-stone-900 transition-colors">
              Suivant →
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
