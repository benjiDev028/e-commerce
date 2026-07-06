import tenantClient from "./tenantClient";

export const tenantApi = {
  createTenant: (data) =>
    tenantClient.post("/v1/tenants/create", data).then((r) => r.data),

  getMyTenant: () =>
    tenantClient.get("/v1/tenants/me").then((r) => r.data),

  updateMyTenant: (data) =>
    tenantClient.patch("/v1/tenants/me", data).then((r) => r.data),

  uploadLogo: (file) => {
    const fd = new FormData();
    fd.append("file", file);
    return tenantClient.post("/v1/tenants/me/logo", fd, {
      headers: { "Content-Type": undefined },
    }).then((r) => r.data);
  },

  uploadBanner: (file) => {
    const fd = new FormData();
    fd.append("file", file);
    return tenantClient.post("/v1/tenants/me/banner", fd, {
      headers: { "Content-Type": undefined },
    }).then((r) => r.data);
  },
};
