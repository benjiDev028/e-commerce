import tenantClient from "./tenantClient";

export const shopApplicationApi = {
  // Multipart : champs en JSON dans "data" + id_front / id_back (pièce d'identité).
  submitApplication: (formData) =>
    tenantClient
      .post("/v1/tenants/apply", formData, { headers: { "Content-Type": undefined } })
      .then((r) => r.data),

  getMyApplications: () =>
    tenantClient.get("/v1/tenants/my-applications").then((r) => r.data),
};
