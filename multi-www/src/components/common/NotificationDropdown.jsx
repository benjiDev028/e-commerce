import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Bell,
  Store,
  Package,
  CreditCard,
  UserPlus,
  AlertTriangle,
  XCircle,
  CheckCircle,
  Clock,
  Mail,
  ShieldCheck,
  ArrowRight,
} from "lucide-react";
import { cn } from "../../utils/cn";

/**
 * Mapping des types de notification → icône + couleur + libellé
 */
const NOTIFICATION_CONFIG = {
  // Admin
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

  // Owner (Dashboard)
  new_order:         { icon: Package,        color: "bg-indigo-500", label: "Nouvelle commande",      bg: "bg-indigo-50",  border: "border-indigo-200", text: "text-indigo-900" },
  order_confirmed:   { icon: CheckCircle,    color: "bg-green-500",  label: "Commande confirmée",     bg: "bg-green-50",   border: "border-green-200", text: "text-green-900" },
  order_shipped:     { icon: CreditCard,     color: "bg-blue-500",   label: "Commande expédiée",      bg: "bg-blue-50",    border: "border-blue-200",  text: "text-blue-900" },
  order_delivered:   { icon: CheckCircle,    color: "bg-green-500",  label: "Commande livrée",        bg: "bg-green-50",   border: "border-green-200", text: "text-green-900" },
  order_cancelled:   { icon: XCircle,        color: "bg-red-500",    label: "Commande annulée",       bg: "bg-red-50",     border: "border-red-200",   text: "text-red-900" },
  low_stock:         { icon: AlertTriangle,  color: "bg-amber-500",  label: "Stock faible",           bg: "bg-amber-50",   border: "border-amber-200", text: "text-amber-900" },
  out_of_stock:      { icon: XCircle,        color: "bg-red-500",    label: "Rupture de stock",       bg: "bg-red-50",     border: "border-red-200",   text: "text-red-900" },
  new_review:        { icon: Mail,           color: "bg-teal-500",   label: "Nouvel avis",            bg: "bg-teal-50",    border: "border-teal-200",  text: "text-teal-900" },
  payout_ready:      { icon: CreditCard,     color: "bg-green-500",  label: "Paiement disponible",    bg: "bg-green-50",   border: "border-green-200", text: "text-green-900" },
  payout_sent:       { icon: CheckCircle,    color: "bg-green-500",  label: "Paiement envoyé",        bg: "bg-green-50",   border: "border-green-200", text: "text-green-900" },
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

  // Format date locale (ex: "3 janv.")
  return date.toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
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

/**
 * Composant NotificationDropdown réutilisable
 *
 * @param {Object} props
 * @param {Function} props.useStore - Hook Zustand retournant { notifications, unreadCount, markAsRead, markAllAsRead }
 * @param {string} props.allNotificationsRoute - Route vers la page complète des notifications
 * @param {number} props.previewLimit - Nombre de notifications à afficher (défaut: 5)
 * @param {string} props.title - Titre du dropdown (défaut: "Notifications")
 * @param {string} props.emptyMessage - Message quand aucune notification
 */
export default function NotificationDropdown({
  useStore,
  allNotificationsRoute,
  previewLimit = 5,
  title = "Notifications",
  emptyMessage = "Aucune notification pour le moment",
}) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  const { notifications, unreadCount, markAsRead, markAllAsRead } = useStore();
  const count = unreadCount();
  const preview = notifications.slice(0, previewLimit);

  // Fermer au clic extérieur / Échap
  useEffect(() => {
    const onMouse = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", onMouse);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onMouse);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  const handleClick = (notif) => {
    markAsRead(notif.id);
    setOpen(false);
    if (notif.link) navigate(notif.link);
  };

  return (
    <div ref={ref} className="relative shrink-0">
      {/* Bell button */}
      <button
        onClick={() => setOpen((v) => !v)}
        aria-label={title}
        aria-haspopup="true"
        aria-expanded={open}
        className="relative p-2 text-stone-400 hover:text-stone-900 transition-colors rounded-lg hover:bg-stone-100"
      >
        <Bell size={20} strokeWidth={1.5} />
        {count > 0 && (
          <span
            className={cn(
              "absolute -top-1 -right-1 min-w-[18px] h-5",
              "bg-red-500 text-white text-[10px] font-bold",
              "flex items-center justify-center rounded-full px-1.5 leading-none",
              "animate-pulse"
            )}
            aria-label={`${count} notification${count > 1 ? "s" : ""} non lue${count > 1 ? "s" : ""}`}
          >
            {count > 9 ? "9+" : count}
          </span>
        )}
      </button>

      {/* Dropdown panel */}
      {open && (
        <div className="absolute right-0 top-full mt-2 w-96 bg-white border border-stone-200 shadow-xl z-50 rounded-xl overflow-hidden">
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-3 border-b border-stone-100 bg-stone-50/50">
            <span className="text-sm font-semibold text-stone-900">{title}</span>
            {count > 0 && (
              <button
                onClick={() => { markAllAsRead(); }}
                className="text-xs text-stone-500 hover:text-stone-900 transition-colors px-2 py-1 rounded hover:bg-stone-100"
                aria-label="Tout marquer comme lu"
              >
                Tout marquer comme lu
              </button>
            )}
          </div>

          {/* List */}
          <div className="max-h-[480px] overflow-y-auto">
            {preview.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 px-6 text-center">
                <Bell className="w-12 h-12 text-stone-300 mb-3" strokeWidth={1} />
                <p className="text-stone-500 text-sm">{emptyMessage}</p>
              </div>
            ) : (
              <ul className="divide-y divide-stone-100" aria-label={title}>
                {preview.map((n) => {
                  const config = NOTIFICATION_CONFIG[n.type] || {
                    label: "Notification",
                    bg: "bg-stone-50",
                    border: "border-stone-100",
                    text: "text-stone-700",
                  };

                  return (
                    <li key={n.id}>
                      <button
                        onClick={() => handleClick(n)}
                        className={cn(
                          "w-full flex items-start gap-3 px-4 py-3.5 text-left",
                          "hover:bg-stone-50 transition-colors",
                          "focus:outline-none focus:ring-2 focus:ring-accent-500 focus:ring-inset",
                          !n.read && "bg-blue-50/50"
                        )}
                        aria-label={`${n.title}${!n.read ? ", non lu" : ", lu"} - ${formatRelativeDate(n.date)}`}
                      >
                        <NotificationIcon type={n.type} unread={!n.read} />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2">
                                <span className={cn(
                                  "text-sm font-medium truncate",
                                  !n.read ? "text-stone-900" : "text-stone-600"
                                )}>
                                  {n.title}
                                </span>
                                {!n.read && (
                                  <span className="w-2 h-2 rounded-full bg-accent-500 flex-shrink-0" aria-hidden="true" />
                                )}
                              </div>
                              <p className={cn(
                                "text-xs mt-1 line-clamp-2 leading-relaxed",
                                !n.read ? "text-stone-700" : "text-stone-500"
                              )}>
                                {n.desc}
                              </p>
                            </div>
                            <time
                              className="text-[10px] text-stone-400 shrink-0 whitespace-nowrap mt-0.5"
                              dateTime={n.date}
                            >
                              {formatRelativeDate(n.date)}
                            </time>
                          </div>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Footer */}
          {preview.length > 0 && (
            <div className="border-t border-stone-100 px-4 py-3 bg-stone-50/50">
              <button
                onClick={() => { setOpen(false); navigate(allNotificationsRoute); }}
                className="w-full text-sm font-medium text-accent-600 hover:text-accent-700 transition-colors py-2 px-3 rounded-lg hover:bg-accent-50 flex items-center justify-center gap-1.5"
              >
                Voir toutes les notifications
                <ArrowRight size={14} strokeWidth={2} />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * Hook utilitaire pour créer le store de notification avec des données initiales
 */
export function createNotificationStore(initialNotifications = []) {
  return (set, get) => ({
    notifications: initialNotifications,
    unreadCount: () => get().notifications.filter((n) => !n.read).length,
    markAsRead: (id) =>
      set((s) => ({
        notifications: s.notifications.map((n) =>
          n.id === id ? { ...n, read: true } : n
        ),
      })),
    markAllAsRead: () =>
      set((s) => ({
        notifications: s.notifications.map((n) => ({ ...n, read: true })),
      })),
    addNotification: (notification) =>
      set((s) => ({
        notifications: [{ ...notification, id: `notif-${Date.now()}`, read: false }, ...s.notifications],
      })),
    removeNotification: (id) =>
      set((s) => ({
        notifications: s.notifications.filter((n) => n.id !== id),
      })),
  });
}