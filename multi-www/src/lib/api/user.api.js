import client from "./client";

export const userApi = {
  getProfile: () =>
    client.get("/v1/users/me").then((r) => r.data),

  updateProfile: (data) =>
    client.put("/v1/users/me", data).then((r) => r.data),

  requestEmailChange: ({ new_email, current_password }) =>
    client.post("/v1/users/me/email/request", { new_email, current_password }).then((r) => r.data),

  confirmEmailChange: (code) =>
    client.post("/v1/users/me/email/confirm", { code }).then((r) => r.data),

  // Adresses
  getAddresses: (userId) =>
    client.get(`/v1/addresses/${userId}`).then((r) => r.data.data ?? r.data),

  createAddress: ({ userId, data }) =>
    client.post(`/v1/addresses/${userId}`, data).then((r) => r.data),

  updateAddress: ({ userId, addressId, data }) =>
    client.put(`/v1/addresses/${userId}/${addressId}`, data).then((r) => r.data),

  deleteAddress: ({ userId, addressId }) =>
    client.delete(`/v1/addresses/${userId}/${addressId}`).then((r) => r.data),

  setDefaultAddress: ({ userId, addressId }) =>
    client.patch(`/v1/addresses/${userId}/${addressId}/default`).then((r) => r.data),

  // Désinscription des relances email (lien signé, sans connexion)
  unsubscribe: ({ uid, token }) =>
    client.post("/v1/users/unsubscribe", { uid, token }),

  // Favoris liés au compte
  addToWishlist: (snapshot) =>
    client.put(`/v1/users/me/wishlist/${snapshot.id}`, snapshot),

  removeFromWishlist: (productId) =>
    client.delete(`/v1/users/me/wishlist/${productId}`),

  mergeWishlist: (items) =>
    client.post("/v1/users/me/wishlist/merge", { items }).then((r) => r.data),
};
