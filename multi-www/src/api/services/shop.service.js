import client from "../client";

export const shopService = {
  getAll: (params) =>
    client.get("/api/shops", { params }).then((r) => r.data),

  getBySlug: (slug) =>
    client.get(`/api/shops/${slug}`).then((r) => r.data),

  getProducts: (slug, params) =>
    client.get(`/api/shops/${slug}/products`, { params }).then((r) => r.data),
};
