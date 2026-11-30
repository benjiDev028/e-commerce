import catalogClient from "./catalogClient";

export const reviewApi = {
  list: (productId, params) =>
    catalogClient.get(`/v1/products/${productId}/reviews`, { params }).then((r) => r.data),

  // { can_review, review } — avis possible seulement après une commande livrée
  mine: (productId) =>
    catalogClient.get(`/v1/products/${productId}/reviews/me`).then((r) => r.data),

  save: (productId, data) =>
    catalogClient.put(`/v1/products/${productId}/reviews/me`, data).then((r) => r.data),

  remove: (productId) =>
    catalogClient.delete(`/v1/products/${productId}/reviews/me`),

  // Admin : masquer un avis abusif
  setHidden: (reviewId, isHidden) =>
    catalogClient.patch(`/v1/admin/reviews/${reviewId}`, { is_hidden: isHidden }),
};
