import client from "./client";           // multi-user  port 9000
import tenantClient from "./tenantClient"; // multi-tenant port 9001
import catalogClient from "./catalogClient"; // multi-catalog port 9002
import orderClient from "./orderClient";  // multi-order  port 9004

// ─── Users ────────────────────────────────────────────────────────────────────
export const adminUserApi = {
  // ✅ Réel — GET /v1/admin/users?limit&offset
  getAll: (params) =>
    client.get("/v1/admin/users", { params }).then((r) => r.data),

  // ✅ Réel — POST /v1/users/signup (crée toujours un customer, role non supporté côté backend)
  create: (data) =>
    client.post("/v1/users/signup", {
      email:        data.email,
      password:     data.password,
      first_name:   data.first_name  ?? null,
      last_name:    data.last_name   ?? null,
      phone_number: data.phone_number ?? null,
      // Création par un admin, pas une inscription self-service : CGU réputées acceptées.
      terms_accepted: true,
    }).then((r) => r.data),

  // ✅ Réel — PATCH /v1/admin/users/{user_id} → promote to owner
  promoteToOwner: (userId) =>
    client.patch(`/v1/admin/users/${userId}`).then((r) => r.data),

  // ✅ Réel — GET /v1/admin/users/{user_id}
  getById: (userId) =>
    client.get(`/v1/admin/users/${userId}`).then((r) => r.data),

  // ✅ Réel — PATCH /v1/admin/users/{user_id}/update
  update: (userId, data) =>
    client.patch(`/v1/admin/users/${userId}/update`, data).then((r) => r.data),

  // status: "active" | "suspended" | "banned"
  updateStatus: (userId, status) =>
    client.patch(`/v1/admin/users/${userId}/update`, { is_active: status === "active" }).then((r) => r.data),

  promoteToAdmin: (userId) =>
    client.patch(`/v1/admin/users/${userId}/update`, { role: "admin" }).then((r) => r.data),

  delete: (userId) =>
    client.delete(`/v1/admin/users/${userId}`).then((r) => r.data),

  getStats: () =>
    client.get("/v1/admin/stats").then((r) => r.data),
};

// ─── Tenants ──────────────────────────────────────────────────────────────────
export const adminTenantApi = {
  getAll: (params) =>
    tenantClient.get("/v1/admin/tenants", { params }).then((r) => r.data),

  getStats: () =>
    tenantClient.get("/v1/admin/tenants/stats").then((r) => r.data),

  getById: (tenantId) =>
    tenantClient.get(`/v1/admin/tenants/${tenantId}`).then((r) => r.data),

  updateStatus: (userId, status) =>
    tenantClient
      .patch(`/v1/admin/tenants/${userId}/status`, { status })
      .then((r) => r.data),

  // Raisons qui empêchent de fermer la boutique ({ can_close, blockers })
  closureCheck: (userId) =>
    tenantClient.get(`/v1/admin/tenants/${userId}/closure-check`).then((r) => r.data),
};

// ─── Categories ───────────────────────────────────────────────────────────────
export const adminCategoryApi = {
  getAll: () =>
    catalogClient.get("/v1/categories").then((r) => r.data),

  create: (data) =>
    catalogClient.post("/v1/admin/categories/create", data).then((r) => r.data),

  update: (id, data) =>
    catalogClient.patch(`/v1/admin/categories/${id}`, data).then((r) => r.data),

  delete: (id) =>
    catalogClient.delete(`/v1/admin/categories/${id}`).then((r) => r.data),
};

// ─── Category attributes ──────────────────────────────────────────────────────
export const adminCategoryAttributeApi = {
  getAll: (categoryId) =>
    catalogClient.get(`/v1/admin/categories/${categoryId}/attributes`).then((r) => r.data),

  create: (categoryId, data) =>
    catalogClient.post(`/v1/admin/categories/${categoryId}/attributes`, data).then((r) => r.data),

  update: (attrId, data) =>
    catalogClient.patch(`/v1/admin/categories/attributes/${attrId}`, data).then((r) => r.data),

  delete: (attrId) =>
    catalogClient.delete(`/v1/admin/categories/attributes/${attrId}`).then((r) => r.data),
};

// ─── Products (modération + CRUD) ────────────────────────────────────────────
export const adminProductApi = {
  getAll: (params) =>
    catalogClient.get("/v1/admin/products", { params }).then((r) => r.data),

  getById: (id) =>
    catalogClient.get(`/v1/admin/products/${id}`).then((r) => r.data),

  update: (id, data) =>
    catalogClient.patch(`/v1/admin/products/${id}`, data).then((r) => r.data),

  updateStatus: (id, status, reason) =>
    catalogClient
      .patch(`/v1/admin/products/${id}/status`, { status, reason })
      .then((r) => r.data),

  uploadImages: (id, formData) =>
    catalogClient
      .post(`/v1/admin/products/${id}/images/upload`, formData, {
        headers: { "Content-Type": "multipart/form-data" },
      })
      .then((r) => r.data),

  deleteImage: (id, imageId) =>
    catalogClient
      .delete(`/v1/admin/products/${id}/images/${imageId}`)
      .then((r) => r.data),
};

// ─── Shop Applications ────────────────────────────────────────────────────────
export const adminApplicationApi = {
  getAll: (params) =>
    tenantClient.get("/v1/admin/shop-applications", { params }).then((r) => r.data),

  getStats: () =>
    tenantClient.get("/v1/admin/shop-applications/stats").then((r) => r.data),

  getById: (id) =>
    tenantClient.get(`/v1/admin/shop-applications/${id}`).then((r) => r.data),

  review: (id, data) =>
    tenantClient.patch(`/v1/admin/shop-applications/${id}/review`, data).then((r) => r.data),

  // Pièce d'identité (stockage privé) : lue avec le token admin, renvoyée en Blob.
  getDocument: (id, side) =>
    tenantClient
      .get(`/v1/admin/shop-applications/${id}/documents/${side}`, { responseType: "blob" })
      .then((r) => r.data),
};

// ─── Orders ───────────────────────────────────────────────────────────────────
export const adminOrderApi = {
  getAll: (params) =>
    orderClient.get("/admin/orders", { params }).then((r) => r.data),

  getStats: (params) =>
    orderClient.get("/admin/orders/stats", { params }).then((r) => r.data),

  // Compteurs « à traiter » (pastilles et cloche)
  getAttention: () =>
    orderClient.get("/admin/orders/attention").then((r) => r.data),

  getById: (id) =>
    orderClient.get(`/orders/${id}`).then((r) => r.data),

  updateStatus: (id, data) =>
    orderClient.patch(`/orders/${id}/status`, data).then((r) => r.data),

  cancel: (id, data) =>
    orderClient.patch(`/orders/${id}/cancel`, data).then((r) => r.data),
};
