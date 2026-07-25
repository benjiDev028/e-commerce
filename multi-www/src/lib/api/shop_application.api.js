import tenantClient from "./tenantClient";

export const shopApplicationApi = {
  submitApplication: (data) =>
    tenantClient.post("/v1/tenants/apply", data).then((r) => r.data),

  getMyApplications: () =>
    tenantClient.get("/v1/tenants/my-applications").then((r) => r.data),
};
