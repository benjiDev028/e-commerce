import client from "../client";

export const productService = {
  getById: (shopSlug, productId) =>
    client.get(`/api/shops/${shopSlug}/products/${productId}`).then((r) => r.data),

  search: (params) =>
    client.get("/api/products", { params }).then((r) => r.data),
};
