import { useNavigate, Link } from "react-router-dom";
import {
  Store,
  Package,
  CreditCard,
  UserPlus,
  AlertTriangle,
  XCircle,
  CheckCircle,
  ShieldCheck,
  ArrowRight,
  Bell,
} from "lucide-react";
import { useAdminNotificationStore } from "../../../store/adminNotificationStore";
import { cn } from "../../../utils/cn";
import { ROUTES } from "../../../constants/routes";

/**
 * Mapping des types de notification admin → icône + couleur + libellé
 * (Sync avec NotificationDropdown.NOTIFICATION_CONFIG)
 */
const NOTIFICATION_CONFIG = {
  tenant_pending:    { icon: Store,          color: "bg-amber-500",  label: "Boutique en attente",    bg: "bg-amber-50",   border: "border-amber-200", text: "text-amber-900" },
  tenant_approved:   { icon: CheckCircle,    color: "bg-green-500",  label: "Boutique validée",       bg: "bg-green-50",   border: "border-green-200", text: "text-green-900" },
  tenant_rejected:   { icon: XCircle,        color: "bg-red-500",    label: "Boutique refusée",       bg: "bg-red-50",     border: "border-red-200",   text: "text-red-900" },
  tenant_suspended:  { icon: ShieldCheck,    color: "bg-red-500",    label: "Boutique suspendue",     bg: "bg-red-50",     border: "border-red-200",   text: "text-red-900" },
  refund_pending:    { icon: CreditCard,     color: "bg-blue-500",   label: "Remboursement en attente", bg: "bg-blue-50",    border: "border-blue-200",  text: "text-blue-900" },
  refund_processed:  { icon: CheckCircle,    color: "bg-green-500",  label: "Remboursement traité",   bg: "bg-green-50",   border: "border-green-200", text: "text-green-900" },
  refund_rejected:   { icon: XCircle,        color: "bg-red-500",    label: "Remboursement refusé",   bg: "bg-red-50",     border: "border-red-200",   text: "text-red-900" },
  owner_promoted:    { icon: UserPlus,       color: "bg-purple-500", label: "Nouveau vendeur",        bg: "bg-purple-50",  border: "border-purple-200", text: "text-purple-900" },
  payment_failed:    { icon: AlertTriangle,  color: "bg-red-500",    label: "Paiement échoué",        bg: "bg-red-50",     border: "border-red-200",   text: "text-red-900" },
  order_new:         { icon: Package,        color: "bg-indigo-500", label: "Nouvelle commande",      bg: "bg-indigo-50",  border: "border-indigo-200", text: "text-indigo-900" },
};

/**
 * Formate une date ISO en relatif (ex: "Il y a 2h", "Hier", "3 janv.")
 */
function formatRelativeDate(iso) {
  if (!iso) return "Date inconnue";
  const date = new Date(iso);
  const now = new Date();
  const diffMs = now - date;
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMins < 1) return "À l'instant";
  if (diffMins < 60) return `Il y a ${diffMins}min`;
  if (diffHours < 24) return `Il y a ${diffHours}h`;
  if (diffDays === 1) return "Hier";
  if (diffDays < 7) return `Il y a ${diffDays}j`;

  return date.toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
}

/**
 * Format date complète pour l'affichage détaillé
 */
function formatFullDate(iso) {
  if (!iso) return "Date inconnue";
  return new Date(iso).toLocaleString("fr-FR", {
    day: "numeric", month: "long", year: "numeric",
    hour: "2-digit", minute: "2-digit",
  });
}

/**
 * Rendu de l'icône selon la config
 */
function NotificationIcon({ type, unread }) {
  const config = NOTIFICATION_CONFIG[type] || {
    icon: Bell,
    color: "bg-stone-400",
    bg: "bg-stone-100",
    border: "border-stone-200",
    text: "text-stone-700",
    label: "Notification",
  };
  const Icon = config.icon;

  return (
    <div
      className={cn(
        "flex-shrink-0 w-10 h-10 rounded-xl flex items-center justify-center",
        config.bg,
        unread ? "" : "opacity-60"
      )}
      aria-hidden="true"
    >
      <Icon size={18} strokeWidth={2} className={config.color.replace("bg-", "text-")} />
    </div>
  );
}

export default function AdminNotificationsPage() {
  const navigate = useNavigate();
  const { notifications, unreadCount, markAsRead, markAllAsRead } = useAdminNotificationStore();
  const count = unreadCount();

  const handleClick = (notif) => {
    if (!notif.read) {
      markAsRead(notif.id);
    }
    if (notif.link) navigate(notif.link);
  };

  return (
    <div className="flex flex-col gap-6 max-w-3xl">

      {/* Titre + actions */}
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-light text-stone-900 tracking-wide">Notifications</h1>
          <p className="text-sm text-stone-400 mt-1">
            {count > 0
              ? `${count} non lue${count > 1 ? "s" : ""}`
              : "Tout est à jour"}
          </p>
        </div>
        {count > 0 && (
          <button
            onClick={() => markAllAsRead()}
            className="text-xs text-stone-500 border border-stone-200 px-4 py-2.5 hover:bg-stone-50 hover:text-stone-900 transition-colors shrink-0"
          >
            Tout marquer comme lu
          </button>
        )}
      </div>

      {/* Liste */}
      {notifications.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 bg-white border border-stone-100 text-center">
          <Bell size={36} strokeWidth={1} className="text-stone-200 mb-4" />
          <p className="text-sm font-medium text-stone-900 mb-1">Aucune notification</p>
          <p className="text-xs text-stone-400">Vous serez notifié des événements administratifs importants.</p>
        </div>
      ) : (
        <div className="bg-white border border-stone-100 divide-y divide-stone-50">
          {notifications.map((n) => {
            const config = NOTIFICATION_CONFIG[n.type] || {
              icon: Bell,
              color: "bg-stone-400",
              bg: "bg-stone-100",
              border: "border-stone-200",
              text: "text-stone-700",
              label: "Notification",
            };

            return (
              <button
                key={n.id}
                onClick={() => handleClick(n)}
                className={cn(
                  "w-full flex items-start gap-4 px-6 py-4 text-left transition-colors group",
                  "focus:outline-none focus:ring-2 focus:ring-accent-500 focus:ring-inset",
                  !n.read ? "bg-blue-50/30 hover:bg-blue-50/50" : "hover:bg-stone-50/70"
                )}
                aria-label={`${n.title}${!n.read ? ", non lu" : ", lu"} - ${formatRelativeDate(n.date)}`}
              >
                {/* Icône type */}
                <NotificationIcon type={n.type} unread={!n.read} />

                {/* Contenu */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2 flex-1 min-w-0">
                      <span className={cn(
                        "text-sm font-medium leading-snug truncate",
                        !n.read ? "text-stone-900" : "text-stone-600"
                      )}>
                        {n.title}
                      </span>
                      {!n.read && (
                        <span className="w-2 h-2 rounded-full bg-accent-500 flex-shrink-0" aria-hidden="true" />
                      )}
                    </div>
                    <time
                      className="text-[11px] text-stone-400 shrink-0 whitespace-nowrap mt-0.5"
                      dateTime={n.date}
                    >
                      {formatRelativeDate(n.date)}
                    </time>
                  </div>
                  <p className={cn(
                    "text-xs mt-1 leading-relaxed line-clamp-2",
                    !n.read ? "text-stone-700" : "text-stone-500"
                  )}>
                    {n.desc}
                  </p>
                  <p className="text-[10px] text-stone-300 mt-1.5">
                    {formatFullDate(n.date)}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Footer - lien vers page complète si besoin */}
      {notifications.length > 0 && (
        <div className="text-center">
          <Link
            to={ROUTES.ADMIN_NOTIFICATIONS}
            className="text-sm font-medium text-accent-600 hover:text-accent-700 transition-colors inline-flex items-center gap-1.5 py-2 px-3 rounded-lg hover:bg-accent-50"
          >
            <span>Voir l'historique complet</span>
            <ArrowRight size={14} strokeWidth={2} />
          </Link>
        </div>
      )}

    </div>
  );
}