import client from "../client";

export const userService = {
  getProfile: () =>
    client.get("/api/users/me").then((r) => r.data),

  updateProfile: (data) =>
    client.put("/api/users/me", data).then((r) => r.data),
};
