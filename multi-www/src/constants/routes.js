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
};
