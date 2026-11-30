import { productSegment, shopSegment } from "../utils/toSlug";

export const ROUTES = {
  // Publiques
  HOME: "/",
  LOGIN: "/login",
  REGISTER: "/register",
  WELCOME: "/welcome",
  CUSTOMER_REGISTER: "/register/customer",
  FORGOT_PASSWORD: "/auth/forgot-password",
  RESET_PASSWORD: "/auth/reset-password",
  VERIFY_EMAIL: "/auth/verify-email",

  // Catégories
  CATEGORIES: "/categories",
  CATEGORY:   (slug) => `/categories/${slug}`,

  // Recherche
  SEARCH: "/search",

  // Boutiques & produits
  NEW_ARRIVALS: "/nouveautes",
  SHOPS: "/shops",
  // shop : { id, name } ; product : { id, title, tenant_id, tenant_name }
  SHOP: (shop) => `/shops/${shopSegment(shop?.id, shop?.name)}`,
  PRODUCT: (product) =>
    `/shops/${shopSegment(product?.tenant_id, product?.tenant_name)}/${productSegment(product?.id, product?.title)}`,

  // Achat
  CART: "/cart",
  CHECKOUT: "/checkout",
  PAYMENT: (token) => `/paiement/${token}`,
  PAYMENT_RETURN: (paymentId) => `/paiement/retour/${paymentId}`,
  GUEST_ORDER_TRACKING: "/orders/track",

  // Espace personnel
  ACCOUNT: "/account",
  ACCOUNT_PROFILE: "/account/profile",
  ACCOUNT_ADDRESSES: "/account/addresses",
  ACCOUNT_ORDERS: "/account/orders",
  ACCOUNT_ORDER_DETAIL: (id) => `/account/orders/${id}`,
  ACCOUNT_WISHLIST: "/account/wishlist",

  // Vendeur
  BECOME_SELLER: "/onboarding", // ancienne URL /account/become-seller redirigée
  ONBOARDING: "/onboarding",

  // Dashboard owner
  DASHBOARD:              "/dashboard",
  DASHBOARD_SETTINGS:     "/dashboard/settings",
  DASHBOARD_PRODUCTS:     "/dashboard/catalog/products",
  DASHBOARD_PRODUCTS_NEW: "/dashboard/catalog/products/new",
  DASHBOARD_PRODUCT_EDIT: (id) => `/dashboard/catalog/products/${id}/edit`,
  DASHBOARD_ORDERS:       "/dashboard/orders",
  DASHBOARD_ORDER_DETAIL: (id) => `/dashboard/orders/${id}`,
  DASHBOARD_FINANCES:     "/dashboard/finances",
  DASHBOARD_STATS:        "/dashboard/stats",
  DASHBOARD_REFUNDS:      "/dashboard/finances/refunds",
  DASHBOARD_NOTIFICATIONS:"/dashboard/notifications",
  DASHBOARD_PROFILE:      "/dashboard/profile",
  DASHBOARD_HELP:         "/dashboard/help",

  // Dashboard admin
  ADMIN:                  "/admin",
  ADMIN_USERS:            "/admin/users",
  ADMIN_USER_DETAIL:      (id) => `/admin/users/${id}`,
  ADMIN_USER_NEW:         "/admin/users/new",
  ADMIN_TENANTS:          "/admin/tenants",
  ADMIN_TENANT_DETAIL:    (id) => `/admin/tenants/${id}`,
  ADMIN_CATEGORIES:       "/admin/catalog/categories",
  ADMIN_PRODUCTS:         "/admin/catalog/products",
  ADMIN_ORDERS:           "/admin/orders",
  ADMIN_ORDER_DETAIL:     (id) => `/admin/orders/${id}`,
  ADMIN_FINANCES:         "/admin/finances",
  ADMIN_REFUNDS:          "/admin/finances/refunds",
  ADMIN_REFUND_DETAIL:    (id) => `/admin/finances/refunds/${id}`,
  ADMIN_NOTIFICATIONS:    "/admin/notifications",
  ADMIN_PROFILE:          "/admin/profile",
  ADMIN_APPLICATIONS:     "/admin/demandes",
  ADMIN_APPLICATION_DETAIL: (id) => `/admin/demandes/${id}`,
};
