import axios from "axios";
import { useAuthStore } from "../../store/authStore";
import { applyRefreshInterceptor } from "./client";

const orderClient = axios.create({
  baseURL: process.env.REACT_APP_ORDER_URL,
  headers: { "Content-Type": "application/json" },
});

orderClient.interceptors.request.use((config) => {
  const token = localStorage.getItem("access_token");
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  const tenantId = useAuthStore.getState().tenantId;
  if (tenantId) {
    config.headers["X-Tenant-Id"] = String(tenantId);
  }
  return config;
});

applyRefreshInterceptor(orderClient);

export default orderClient;
