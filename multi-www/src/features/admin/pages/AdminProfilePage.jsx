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
            </span>
          </div>
        </div>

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
    </div>
  );
}
