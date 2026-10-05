import client from "./client";
import catalogClient from "./catalogClient";

export const productApi = {
  // Vitrine publique — catalog service (port 9002)
  getAll: (params) =>
    catalogClient.get("/v1/products", { params }).then((r) => r.data),

  getById: (productId) =>
    catalogClient.get(`/v1/products/${productId}`).then((r) => r.data),

  search: (params) =>
    catalogClient.get("/v1/products", { params }).then((r) => r.data),

  // Owner — produits de sa boutique
  getMyProducts: (params) =>
    catalogClient.get("/v1/products/me", { params }).then((r) => r.data),

  createProduct: (data) =>
    catalogClient.post("/v1/products", data).then((r) => r.data),

  updateProduct: (id, data) =>
    catalogClient.patch(`/v1/products/${id}`, data).then((r) => r.data),

  deleteProduct: (id) =>
    catalogClient.delete(`/v1/products/${id}`).then((r) => r.data),

  // optionValue : valeur illustrée par ces photos (ex. "Rose") ; vide = photos communes
  uploadImages: (productId, files, optionValue) => {
    const form = new FormData();
    files.forEach((f) => form.append("files", f));
    if (optionValue) form.append("option_value", optionValue);
    return catalogClient.post(`/v1/products/${productId}/images/upload`, form).then((r) => r.data);
  },

  // Rattache une photo existante à une valeur d'option (null = photo commune)
  setImageOption: (productId, imageId, optionValue) =>
    catalogClient
      .patch(`/v1/products/${productId}/images/${imageId}`, { option_value: optionValue || null })
      .then((r) => r.data),

  deleteImage: (productId, imageId) =>
    catalogClient.delete(`/v1/products/${productId}/images/${imageId}`).then((r) => r.data),

  // Ancienne route via gateway (non utilisée)
  getByShop: (shopSlug, params) =>
    client.get(`/api/shops/${shopSlug}/products`, { params }).then((r) => r.data),
};
