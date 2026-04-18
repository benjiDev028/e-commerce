import axios from "axios";

const CATALOG_URL = process.env.REACT_APP_CATALOG_URL || "http://localhost:9002";

const catalogClient = axios.create({
  baseURL: CATALOG_URL,
  headers: { "Content-Type": "application/json" },
});

// Attach JWT when available (needed for owner endpoints)
catalogClient.interceptors.request.use((config) => {
  const token = localStorage.getItem("access_token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

export default catalogClient;
