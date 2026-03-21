import client from "../client";

export const orderService = {
  create: (data) =>
    client.post("/api/orders", data).then((r) => r.data),

  getAll: () =>
    client.get("/api/orders").then((r) => r.data),

  getById: (id) =>
    client.get(`/api/orders/${id}`).then((r) => r.data),
};
