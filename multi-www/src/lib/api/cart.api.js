import cartClient from "./cartClient";

export const cartApi = {
  createOrGetCart: () => cartClient.post("/cart").then((r) => r.data),
  getActiveCart: () => cartClient.get("/cart").then((r) => r.data),
  addItem: ({ product_id, qty }) =>
    cartClient.post("/cart/items", { product_id, qty }).then((r) => r.data),
  removeItem: (itemId) =>
    cartClient.delete(`/cart/items/${itemId}`).then((r) => r.data),
  updateItemQty: (itemId, qty) =>
    cartClient.patch(`/cart/items/${itemId}`, { qty }).then((r) => r.data),
  mergeGuestCart: (cartToken) =>
    cartClient.post("/cart/merge", { cart_token: cartToken }).then((r) => r.data),

<<<<<<< HEAD
  checkout: (data) =>
    cartClient.post("/cart/checkout", data).then((r) => r.data),
=======
  checkout: (addressId, addressSnapshot, customerSnapshot, paymentMethod) =>
    cartClient.post("/cart/checkout", {
      delivery_method: "HOME",
      address_id: addressId,
      ...(addressSnapshot   ? { address_snapshot:  addressSnapshot  } : {}),
      ...(customerSnapshot  ? { customer_snapshot: customerSnapshot } : {}),
      ...(paymentMethod     ? { payment_method:    paymentMethod    } : {}),
    }).then((r) => r.data),
>>>>>>> 2724f4ec (order cart)
};
