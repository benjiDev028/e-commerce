<<<<<<< HEAD
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { User, Mail, Phone, Calendar, Shield, Eye, EyeOff, Lock } from "lucide-react";
import { authApi } from "../../../lib/api/auth.api";
import { useAuthStore } from "../../../store/authStore";
import { cn } from "../../../utils/cn";

// ─── Helpers ──────────────────────────────────────────────────────────────────

function fmtDate(iso) {
  return new Date(iso).toLocaleDateString("fr-CA", { day: "2-digit", month: "long", year: "numeric" });
}

function initials(u) {
  return [u?.first_name?.[0], u?.last_name?.[0]].filter(Boolean).join("").toUpperCase() || u?.email?.[0]?.toUpperCase() || "?";
}

// ─── Password form ────────────────────────────────────────────────────────────

function PasswordForm() {
  const [form, setForm] = useState({ current: "", next: "", confirm: "" });
  const [show, setShow] = useState({ current: false, next: false });
  const [saving, setSaving] = useState(false);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const toggle = (k) => () => setShow((s) => ({ ...s, [k]: !s[k] }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (form.next !== form.confirm) {
      toast.error("Les mots de passe ne correspondent pas");
      return;
    }
    if (form.next.length < 8) {
      toast.error("Le mot de passe doit contenir au moins 8 caractères");
      return;
    }
    setSaving(true);
    // Mock — endpoint non disponible côté backend
    await new Promise((r) => setTimeout(r, 600));
    setSaving(false);
    toast.success("Mot de passe mis à jour");
    setForm({ current: "", next: "", confirm: "" });
  };

  return (
    <form onSubmit={handleSubmit} className="bg-white border border-stone-100 p-6 space-y-5">
      <div className="flex items-center gap-2 mb-1">
        <Lock size={14} strokeWidth={1.5} className="text-stone-500" />
        <p className="text-sm font-medium text-stone-900">Changer le mot de passe</p>
      </div>

      {[
        { key: "current", label: "Mot de passe actuel",   showKey: "current" },
        { key: "next",    label: "Nouveau mot de passe",  showKey: "next" },
        { key: "confirm", label: "Confirmer le nouveau",  showKey: "next" },
      ].map(({ key, label, showKey }) => (
        <div key={key}>
          <label className="block text-xs font-medium text-stone-600 mb-1">{label}</label>
          <div className="relative">
            <input
              type={show[showKey] ? "text" : "password"}
              value={form[key]}
              onChange={set(key)}
              required
              className="w-full border border-stone-200 text-sm px-3 py-2 pr-9 outline-none focus:border-stone-900 bg-white"
            />
            {showKey === key && (
              <button
                type="button"
                onClick={toggle(showKey)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700 transition-colors"
              >
                {show[showKey] ? <EyeOff size={13} strokeWidth={1.5} /> : <Eye size={13} strokeWidth={1.5} />}
              </button>
            )}
          </div>
        </div>
      ))}

      <button
        type="submit"
        disabled={saving}
        className="bg-stone-900 text-white text-xs px-5 py-2.5 hover:bg-stone-700 transition-colors disabled:opacity-50"
      >
        {saving ? "Enregistrement…" : "Mettre à jour"}
      </button>
    </form>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function AdminProfilePage() {
  const storeUser = useAuthStore((s) => s.user);

  const { data: me } = useQuery({
    queryKey: ["admin-me"],
    queryFn: authApi.me,
    initialData: storeUser,
    staleTime: 5 * 60 * 1000,
  });

  const u = me ?? storeUser;

  if (!u) return <div className="flex items-center justify-center h-64 text-sm text-stone-400">Chargement…</div>;

  return (
    <div className="space-y-6 max-w-2xl">

      {/* Header */}
      <div>
        <h1 className="text-lg font-semibold text-stone-900">Profil</h1>
        <p className="text-xs text-stone-400 mt-0.5">Informations de votre compte administrateur</p>
      </div>

      {/* Info card */}
      <div className="bg-white border border-stone-100 p-6 space-y-6">
        {/* Avatar + nom */}
        <div className="flex items-center gap-5">
          <div className="w-14 h-14 bg-red-500 text-white text-base font-medium flex items-center justify-center shrink-0">
            {initials(u)}
          </div>
          <div>
            <p className="text-sm font-semibold text-stone-900">
              {[u.first_name, u.last_name].filter(Boolean).join(" ") || u.email}
            </p>
            <span className="inline-flex items-center gap-1 text-[10px] font-bold tracking-wider uppercase px-1.5 py-0.5 bg-red-500 text-white mt-1">
              <Shield size={9} strokeWidth={2} />
              Admin
=======
import { User, Mail, Phone, Shield, Calendar, Key } from "lucide-react";
import { useAuthStore } from "../../../store/authStore";

function fmtDate(iso) {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("fr-CA", {
    day: "2-digit", month: "long", year: "numeric",
  });
}

function InfoRow({ icon: Icon, label, value }) {
  return (
    <div className="flex items-start gap-4 py-4 border-b border-stone-50 last:border-0">
      <div className="w-8 h-8 bg-stone-50 flex items-center justify-center shrink-0 mt-0.5">
        <Icon size={14} strokeWidth={1.5} className="text-stone-400" />
      </div>
      <div>
        <p className="text-[10px] text-stone-400 uppercase tracking-wider mb-0.5">{label}</p>
        <p className="text-sm text-stone-800">{value || "—"}</p>
      </div>
    </div>
  );
}

export default function AdminProfilePage() {
  const user = useAuthStore((s) => s.user);

  if (!user) {
    return (
      <div className="flex items-center justify-center h-64">
        <p className="text-sm text-stone-400">Profil non disponible</p>
      </div>
    );
  }

  const fullName = [user.first_name, user.last_name].filter(Boolean).join(" ") || "—";

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-light text-stone-900 tracking-wide">Mon profil</h1>
        <p className="text-xs text-stone-400 mt-1">Informations du compte administrateur.</p>
      </div>

      <div className="bg-white border border-stone-100">
        {/* Avatar / header */}
        <div className="flex items-center gap-5 px-6 py-6 border-b border-stone-100">
          <div className="w-16 h-16 bg-stone-900 flex items-center justify-center text-white text-xl font-light tracking-wider shrink-0">
            {`${user.first_name?.[0] ?? user.email?.[0] ?? "A"}${user.last_name?.[0] ?? ""}`.toUpperCase()}
          </div>
          <div>
            <p className="text-base font-medium text-stone-900">{fullName}</p>
            <p className="text-xs text-stone-400 mt-0.5">{user.email}</p>
            <span className="inline-block mt-2 text-[10px] px-2 py-0.5 bg-red-50 text-red-700 font-medium uppercase tracking-wide">
              {user.role ?? "admin"}
>>>>>>> 2724f4ec (order cart)
            </span>
          </div>
        </div>

<<<<<<< HEAD
        {/* Infos */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {[
            { icon: Mail,     label: "Email",           value: u.email },
            { icon: Phone,    label: "Téléphone",       value: u.phone_number ?? "—" },
            { icon: User,     label: "Rôle",            value: "Administrateur" },
            { icon: Calendar, label: "Inscrit le",      value: fmtDate(u.created_at) },
          ].map(({ icon: Icon, label, value }) => (
            <div key={label} className="flex items-start gap-3 bg-stone-50 px-4 py-3">
              <Icon size={13} strokeWidth={1.5} className="text-stone-400 mt-0.5 shrink-0" />
              <div>
                <p className="text-[10px] text-stone-400">{label}</p>
                <p className="text-xs text-stone-800 mt-0.5 font-medium">{value}</p>
              </div>
            </div>
          ))}
        </div>

        {/* Statuts */}
        <div className="flex flex-wrap gap-2 pt-1">
          <span className={cn("text-[10px] font-medium px-2 py-0.5",
            u.is_active ? "bg-green-50 text-green-700" : "bg-stone-100 text-stone-500")}>
            {u.is_active ? "Compte actif" : "Compte inactif"}
          </span>
          <span className={cn("text-[10px] font-medium px-2 py-0.5",
            u.email_verified ? "bg-blue-50 text-blue-700" : "bg-amber-50 text-amber-700")}>
            {u.email_verified ? "Email vérifié" : "Email non vérifié"}
          </span>
        </div>
      </div>

      {/* Password */}
      <PasswordForm />
=======
        {/* Details */}
        <div className="px-6">
          <InfoRow icon={User}     label="Nom complet"  value={fullName} />
          <InfoRow icon={Mail}     label="Email"        value={user.email} />
          <InfoRow icon={Phone}    label="Téléphone"    value={user.phone_number} />
          <InfoRow icon={Shield}   label="Rôle"         value={user.role} />
          <InfoRow icon={Calendar} label="Membre depuis" value={fmtDate(user.created_at)} />
          <InfoRow
            icon={Key}
            label="Vérification email"
            value={user.email_verified ? "Vérifiée" : "Non vérifiée"}
          />
        </div>
      </div>

      <div className="bg-amber-50 border border-amber-100 px-5 py-4">
        <p className="text-xs text-amber-700">
          La modification du profil admin sera disponible dans une prochaine version.
          Pour toute modification urgente, contactez un super-administrateur.
        </p>
      </div>
>>>>>>> 2724f4ec (order cart)
    </div>
  );
}
