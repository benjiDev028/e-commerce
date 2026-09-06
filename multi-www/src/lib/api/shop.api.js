import tenantClient from "./tenantClient";
import catalogClient from "./catalogClient";

export const shopApi = {
  getAll: () =>
    tenantClient.get("/v1/tenants/public").then((r) => r.data),

  getById: (id) =>
    tenantClient.get(`/v1/tenants/${id}/public`).then((r) => r.data),

  getProducts: (tenantId, params) =>
    catalogClient.get("/v1/products", { params: { ...params, tenant_id: tenantId } }).then((r) => r.data),

  getTenantIdsByCategory: (categoryName) =>
    catalogClient.get("/v1/products/tenant-ids", { params: { category_name: categoryName } }).then((r) => r.data),

  // Compte des produits actifs par boutique — ids en CSV (endpoint dédié)
  getProductCounts: (tenantIds) =>
    catalogClient
      .get("/v1/products/stats/tenant-ids", {
        params: { tenant_ids: tenantIds.join(",") },
      })
      .then((r) => r.data)
      .then((rows) =>
        Object.fromEntries(rows.map((r) => [r.tenant_id, r.product_count]))
      ),
};
