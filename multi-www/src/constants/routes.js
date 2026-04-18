export const ROUTES = {
  // Publiques
  HOME: "/",
  LOGIN: "/login",
  REGISTER: "/register",
  WELCOME: "/welcome",
  CUSTOMER_REGISTER: "/register/customer",

  // Catégories
  CATEGORY: (slug) => `/categories/${slug}`,

  // Boutiques & produits
  SHOPS: "/shops",
  SHOP: (slug) => `/shops/${slug}`,
  PRODUCT: (shopSlug, productId) => `/shops/${shopSlug}/${productId}`,

  // Achat
  CART: "/cart",
  CHECKOUT: "/checkout",

  // Espace personnel
  ACCOUNT: "/account",
  ACCOUNT_PROFILE: "/account/profile",
  ACCOUNT_ADDRESSES: "/account/addresses",
  ACCOUNT_ORDERS: "/account/orders",
  ACCOUNT_ORDER_DETAIL: (id) => `/account/orders/${id}`,
<<<<<<< HEAD
<<<<<<< Updated upstream
=======
=======
>>>>>>> 3c3546ec (fastest www)

  // Vendeur
  BECOME_SELLER: "/account/become-seller",
  ONBOARDING: "/onboarding",

<<<<<<< HEAD
  // Dashboard owner  →  /owner/dashboard/*
  DASHBOARD:              "/owner/dashboard",
  DASHBOARD_SETTINGS:     "/owner/dashboard/settings",
  DASHBOARD_PRODUCTS:     "/owner/dashboard/catalog/products",
  DASHBOARD_PRODUCTS_NEW: "/owner/dashboard/catalog/products/new",
  DASHBOARD_PRODUCT_EDIT: (id) => `/owner/dashboard/catalog/products/${id}/edit`,
  DASHBOARD_ORDERS:       "/owner/dashboard/orders",
  DASHBOARD_ORDER_DETAIL: (id) => `/owner/dashboard/orders/${id}`,
  DASHBOARD_FINANCES:     "/owner/dashboard/finances",
  DASHBOARD_REFUNDS:      "/owner/dashboard/finances/refunds",
  DASHBOARD_NOTIFICATIONS:"/owner/dashboard/notifications",
  DASHBOARD_PROFILE:      "/owner/dashboard/profile",

  // Dashboard admin  →  /admin/dashboard/*
  ADMIN:                  "/admin/dashboard",
  ADMIN_USERS:            "/admin/dashboard/users",
  ADMIN_USER_DETAIL:      (id) => `/admin/dashboard/users/${id}`,
  ADMIN_USER_NEW:         "/admin/dashboard/users/new",
  ADMIN_TENANTS:          "/admin/dashboard/tenants",
  ADMIN_TENANT_DETAIL:    (id) => `/admin/dashboard/tenants/${id}`,
  ADMIN_CATEGORIES:       "/admin/dashboard/catalog/categories",
  ADMIN_PRODUCTS:         "/admin/dashboard/catalog/products",
  ADMIN_ORDERS:           "/admin/dashboard/orders",
  ADMIN_ORDER_DETAIL:     (id) => `/admin/dashboard/orders/${id}`,
  ADMIN_FINANCES:         "/admin/dashboard/finances",
  ADMIN_REFUNDS:          "/admin/dashboard/finances/refunds",
  ADMIN_REFUND_DETAIL:    (id) => `/admin/dashboard/finances/refunds/${id}`,
  ADMIN_NOTIFICATIONS:    "/admin/dashboard/notifications",
  ADMIN_PROFILE:          "/admin/dashboard/profile",
>>>>>>> Stashed changes
=======
  // Dashboard owner
  DASHBOARD: "/dashboard",
  DASHBOARD_SETTINGS: "/dashboard/settings",
  DASHBOARD_PRODUCTS: "/dashboard/catalog/products",
  DASHBOARD_PRODUCTS_NEW: "/dashboard/catalog/products/new",
  DASHBOARD_PRODUCT_EDIT: (id) => `/dashboard/catalog/products/${id}/edit`,
  DASHBOARD_ORDERS: "/dashboard/orders",
  DASHBOARD_ORDER_DETAIL: (id) => `/dashboard/orders/${id}`,
  DASHBOARD_FINANCES: "/dashboard/finances",
  DASHBOARD_REFUNDS: "/dashboard/finances/refunds",
  DASHBOARD_NOTIFICATIONS: "/dashboard/notifications",
  DASHBOARD_PROFILE: "/dashboard/profile",
>>>>>>> 3c3546ec (fastest www)
};
