import { useQuery } from "@tanstack/react-query";
import { orderApi } from "../lib/api/order.api";
import { adminApplicationApi, adminOrderApi } from "../lib/api/admin.api";
import { adminFinanceApi, financeApi } from "../lib/api/finance.api";
import { ROUTES } from "../constants/routes";
import { formatPrice } from "../utils/formatPrice";

// Compteurs « à traiter » : rafraîchis chaque minute et au retour sur l'onglet.
const LIVE = { refetchInterval: 60_000, refetchOnWindowFocus: true, staleTime: 30_000, retry: false };

const plural = (n, one, many) => `${n} ${n > 1 ? many : one}`;

function summarize(items) {
  const visible = items.filter((i) => i.count > 0);
  const badges = {};
  for (const i of visible) badges[i.nav] = (badges[i.nav] ?? 0) + i.count;
  return { items: visible, badges, total: visible.reduce((s, i) => s + i.count, 0) };
}

/** Tableau de bord vendeur : commandes à confirmer, réclamations, solde à retirer. */
export function useOwnerAttention(tenantId) {
  const enabled = Boolean(tenantId);
  const { data: orders } = useQuery({
    queryKey: ["attention", "tenant-orders"], queryFn: orderApi.getTenantAttention, enabled, ...LIVE,
  });
  const { data: balance } = useQuery({
    queryKey: ["attention", "balance", tenantId], queryFn: () => financeApi.getBalance(tenantId), enabled, ...LIVE,
  });
  const { data: payouts } = useQuery({
    queryKey: ["attention", "payouts", tenantId],
    queryFn: () => financeApi.getPayouts(tenantId, { page: 1, limit: 20 }), enabled, ...LIVE,
  });
  const { data: commission } = useQuery({
    queryKey: ["finance-commission"], queryFn: financeApi.getCommission, enabled, staleTime: 10 * 60_000,
  });

  const available = Number(balance?.available_amount ?? 0);
  const minimum = Number(commission?.min_payout_amount ?? Infinity);
  const payoutOpen = (payouts?.data ?? []).some((p) => ["pending", "approved"].includes(p.status));
  const toConfirm = orders?.orders_to_confirm ?? 0;
  const refunds = orders?.refunds_awaiting_reply ?? 0;

  return summarize([
    { key: "orders", nav: ROUTES.DASHBOARD_ORDERS, to: ROUTES.DASHBOARD_ORDERS, tone: "indigo",
      count: toConfirm, label: plural(toConfirm, "commande à confirmer", "commandes à confirmer") },
    { key: "refunds", nav: ROUTES.DASHBOARD_FINANCES, to: ROUTES.DASHBOARD_REFUNDS, tone: "amber",
      count: refunds, label: plural(refunds, "réclamation client en attente", "réclamations clients en attente") },
    { key: "payout", nav: ROUTES.DASHBOARD_FINANCES, to: ROUTES.DASHBOARD_FINANCES, tone: "green",
      count: !payoutOpen && available >= minimum && available > 0 ? 1 : 0,
      label: `${formatPrice(available, balance?.currency ?? "USD")} prêts à retirer` },
  ]);
}

/** Admin : demandes de boutique, commandes bloquées, remboursements, versements. */
export function useAdminAttention() {
  const { data: apps } = useQuery({
    queryKey: ["admin-application-stats"], queryFn: adminApplicationApi.getStats, ...LIVE,
  });
  const { data: orders } = useQuery({
    queryKey: ["attention", "admin-orders"], queryFn: adminOrderApi.getAttention, ...LIVE,
  });
  const { data: payouts } = useQuery({
    queryKey: ["attention", "admin-payouts"],
    queryFn: () => adminFinanceApi.getPayouts({ status: "pending", page: 1, limit: 1 }), ...LIVE,
  });
  const { data: duplicates } = useQuery({
    queryKey: ["attention", "duplicates"], queryFn: adminFinanceApi.getDuplicateCharges, ...LIVE,
  });

  const n = (v) => Number(v ?? 0);
  const late = n(orders?.orders_unconfirmed_late);
  const refundOrders = n(orders?.orders_refund_required);
  const toDecide = n(orders?.refunds_to_decide);
  const toPay = n(orders?.refunds_to_pay);
  const pendingPayouts = n(payouts?.total);
  const dup = duplicates?.length ?? 0;
  const pendingApps = n(apps?.pending);

  return summarize([
    { key: "apps", nav: ROUTES.ADMIN_APPLICATIONS, to: ROUTES.ADMIN_APPLICATIONS, tone: "amber",
      count: pendingApps, label: plural(pendingApps, "demande de boutique à examiner", "demandes de boutique à examiner") },
    { key: "late", nav: ROUTES.ADMIN_ORDERS, to: ROUTES.ADMIN_ORDERS, tone: "red",
      count: late, label: plural(late, "commande payée non confirmée (+48 h)", "commandes payées non confirmées (+48 h)") },
    { key: "refund-orders", nav: ROUTES.ADMIN_ORDERS, to: `${ROUTES.ADMIN_ORDERS}?status=REFUND`, tone: "red",
      count: refundOrders, label: plural(refundOrders, "commande annulée à rembourser", "commandes annulées à rembourser") },
    { key: "decide", nav: ROUTES.ADMIN_REFUNDS, to: ROUTES.ADMIN_REFUNDS, tone: "amber",
      count: toDecide, label: plural(toDecide, "réclamation à décider", "réclamations à décider") },
    { key: "pay-refund", nav: ROUTES.ADMIN_REFUNDS, to: ROUTES.ADMIN_REFUNDS, tone: "blue",
      count: toPay, label: plural(toPay, "remboursement accordé à effectuer", "remboursements accordés à effectuer") },
    { key: "payouts", nav: ROUTES.ADMIN_FINANCES, to: ROUTES.ADMIN_FINANCES, tone: "green",
      count: pendingPayouts, label: plural(pendingPayouts, "versement vendeur à effectuer", "versements vendeurs à effectuer") },
    { key: "dup", nav: ROUTES.ADMIN_FINANCES, to: ROUTES.ADMIN_FINANCES, tone: "red",
      count: dup, label: plural(dup, "client payé deux fois à rembourser", "clients payés deux fois à rembourser") },
  ]);
}
