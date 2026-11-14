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

  checkout: (addressId, addressSnapshot, customerSnapshot, paymentMethod, paymentTiming, tenantId) =>
    cartClient.post("/cart/checkout", {
      delivery_method: "HOME",
      ...(tenantId != null  ? { tenant_id:         tenantId         } : {}),
      ...(addressId         ? { address_id:         addressId        } : {}),
      ...(addressSnapshot   ? { address_snapshot:  addressSnapshot  } : {}),
      ...(customerSnapshot  ? { customer_snapshot: customerSnapshot } : {}),
      ...(paymentMethod     ? { payment_method:    paymentMethod    } : {}),
      payment_timing: paymentTiming ?? "PAY_ON_DELIVERY",
    }).then((r) => r.data),
};
