import cartClient from "./cartClient";

export const cartApi = {
  createOrGetCart: () => cartClient.post("/cart").then((r) => r.data),
  getActiveCart: () => cartClient.get("/cart").then((r) => r.data),
  addItem: ({ product_id, qty, selected_attributes, variant_id }) =>
    cartClient.post("/cart/items", {
      product_id,
      qty,
      ...(selected_attributes ? { selected_attributes } : {}),
      ...(variant_id ? { variant_id } : {}),
    }).then((r) => r.data),
  removeItem: (itemId) =>
    cartClient.delete(`/cart/items/${itemId}`).then((r) => r.data),
  updateItemQty: (itemId, qty) =>
    cartClient.patch(`/cart/items/${itemId}`, { qty }).then((r) => r.data),
  mergeGuestCart: (cartToken) =>
    cartClient.post("/cart/merge", { cart_token: cartToken }).then((r) => r.data),

  // expectedTotal : total affiché au client (frais inclus). Si le serveur trouve
  // autre chose (taux ou prix changés), il refuse (409) au lieu de débiter autre chose.
  checkout: (addressId, addressSnapshot, customerSnapshot, paymentMethod, paymentTiming, tenantId, expectedTotal) =>
    cartClient.post("/cart/checkout", {
      delivery_method: "HOME",
      ...(expectedTotal != null ? { expected_total: Number(expectedTotal).toFixed(2) } : {}),
      ...(tenantId != null  ? { tenant_id:         tenantId         } : {}),
      ...(addressId         ? { address_id:         addressId        } : {}),
      ...(addressSnapshot   ? { address_snapshot:  addressSnapshot  } : {}),
      ...(customerSnapshot  ? { customer_snapshot: customerSnapshot } : {}),
      ...(paymentMethod     ? { payment_method:    paymentMethod    } : {}),
      payment_timing: paymentTiming ?? "PAY_ON_DELIVERY",
    }).then((r) => r.data),
};
