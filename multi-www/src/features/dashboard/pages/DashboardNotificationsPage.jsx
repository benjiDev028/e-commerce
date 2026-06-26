import { useNavigate } from "react-router-dom";
import {
  ShoppingBag, CreditCard, RefreshCw, Store, AlertOctagon, Bell,
} from "lucide-react";
import { toast } from "sonner";
import { useNotificationStore } from "../../../store/notificationStore";
import { cn } from "../../../utils/cn";

// ─── Config par type ──────────────────────────────────────────────────────────

const TYPE_CONFIG = {
  new_order: {
    icon: ShoppingBag,
    color: "text-blue-500",
    bg:    "bg-blue-50",
  },
  payment_confirmed: {
    icon: CreditCard,
    color: "text-green-500",
    bg:    "bg-green-50",
  },
  refund_requested: {
    icon: RefreshCw,
    color: "text-amber-500",
    bg:    "bg-amber-50",
  },
  tenant_activated: {
    icon: Store,
    color: "text-green-500",
    bg:    "bg-green-50",
  },
  tenant_suspended: {
    icon: AlertOctagon,
    color: "text-red-500",
    bg:    "bg-red-50",
  },
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

function formatFullDate(iso) {
  return new Date(iso).toLocaleString("fr-FR", {
    day: "numeric", month: "long", year: "numeric",
    hour: "2-digit", minute: "2-digit",
  });
}

function relativeDate(iso) {
  const diff = Date.now() - new Date(iso).getTime();
  const h = Math.floor(diff / 3_600_000);
  if (h < 1) return "À l'instant";
  if (h < 24) return `Il y a ${h}h`;
  const d = Math.floor(h / 24);
  return d === 1 ? "Hier" : `Il y a ${d} jours`;
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function DashboardNotificationsPage() {
  const navigate = useNavigate();
  const { notifications, unreadCount, markAsRead, markAllAsRead } = useNotificationStore();
  const count = unreadCount();

  const handleClick = (notif) => {
    if (!notif.read) {
      markAsRead(notif.id);
      toast.success("Notification marquée comme lue");
    }
    if (notif.link) navigate(notif.link);
  };

  return (
    <div className="flex flex-col gap-6 max-w-2xl">

      {/* Titre */}
      <div className="flex items-center justify-between">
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
            onClick={() => { markAllAsRead(); toast.success("Toutes les notifications ont été lues"); }}
            className="text-xs text-stone-500 border border-stone-200 px-4 py-2.5 hover:bg-stone-50 hover:text-stone-900 transition-colors"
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
          <p className="text-xs text-stone-400">Vous serez notifié des nouvelles commandes et événements.</p>
        </div>
      ) : (
        <div className="bg-white border border-stone-100 divide-y divide-stone-50">
          {notifications.slice(0, 30).map((n) => {
            const cfg = TYPE_CONFIG[n.type] ?? {
              icon: Bell, color: "text-stone-500", bg: "bg-stone-100",
            };
            const Icon = cfg.icon;

            return (
              <button
                key={n.id}
                onClick={() => handleClick(n)}
                className={cn(
                  "flex items-start gap-4 px-6 py-4 text-left w-full transition-colors group",
                  n.read
                    ? "hover:bg-stone-50/70"
                    : "bg-blue-50/20 hover:bg-blue-50/40"
                )}
              >
                {/* Icône type */}
                <div className={cn("w-9 h-9 flex items-center justify-center shrink-0 mt-0.5", cfg.bg)}>
                  <Icon size={15} strokeWidth={1.5} className={cfg.color} />
                </div>

                {/* Contenu */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-3">
                    <span className={cn(
                      "text-sm font-medium leading-snug",
                      n.read ? "text-stone-500" : "text-stone-900"
                    )}>
                      {n.title}
                    </span>
                    <span className="text-[11px] text-stone-400 shrink-0 mt-0.5">
                      {relativeDate(n.date)}
                    </span>
                  </div>
                  <p className={cn(
                    "text-xs mt-1 leading-relaxed",
                    n.read ? "text-stone-400" : "text-stone-600"
                  )}>
                    {n.desc}
                  </p>
                  <p className="text-[10px] text-stone-300 mt-1.5">
                    {formatFullDate(n.date)}
                  </p>
                </div>

                {/* Point non-lu */}
                <div className="shrink-0 mt-2">
                  {!n.read
                    ? <span className="w-2 h-2 rounded-full bg-blue-500 block" />
                    : <span className="w-2 h-2 rounded-full bg-stone-200 block" />
                  }
                </div>
              </button>
            );
          })}
        </div>
      )}

    </div>
  );
}
