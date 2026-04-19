import catalogClient from "./catalogClient";

export const categoryApi = {
  getAll: () =>
    catalogClient.get("/v1/categories").then((r) => r.data),

  getTree: () =>
    catalogClient.get("/v1/categories", { params: { tree: true } }).then((r) => r.data),

  getAttributes: (categoryId) =>
    catalogClient.get(`/v1/categories/${categoryId}/attributes`).then((r) => r.data),
};
