import tenantClient from "./tenantClient";

export const tenantApi = {
  createTenant: (data) =>
    tenantClient.post("/v1/tenants/create", data).then((r) => r.data),

  getMyTenant: () =>
    tenantClient.get("/v1/tenants/me").then((r) => r.data),

  updateMyTenant: (data) =>
    tenantClient.patch("/v1/tenants/me", data).then((r) => r.data),
};
