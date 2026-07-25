import tenantClient from "./tenantClient";
import catalogClient from "./catalogClient";

export const shopApi = {
  getAll: (params = {}) =>
    tenantClient.get("/v1/tenants/public", { params }).then((r) => r.data),

  getById: (id) =>
    tenantClient.get(`/v1/tenants/${id}/public`).then((r) => r.data),

  getProducts: (tenantId, params) =>
    catalogClient.get("/v1/products", { params: { ...params, tenant_id: tenantId } }).then((r) => r.data),
};
