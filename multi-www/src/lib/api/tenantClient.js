import axios from "axios";
import { applyRefreshInterceptor } from "./client";

const TENANT_URL = process.env.REACT_APP_TENANT_URL;

const tenantClient = axios.create({
  baseURL: TENANT_URL,
  headers: { "Content-Type": "application/json" },
});

tenantClient.interceptors.request.use((config) => {
  const token = localStorage.getItem("access_token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

applyRefreshInterceptor(tenantClient);

export default tenantClient;
