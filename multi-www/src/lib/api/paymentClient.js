import axios from "axios";

const paymentClient = axios.create({
  baseURL: process.env.REACT_APP_PAYMENT_URL,
  timeout: 30_000, // v2/v3 asynchrones — plus d'attente synchronisée du PIN (120s)
  headers: { "Content-Type": "application/json" },
});

paymentClient.interceptors.request.use((config) => {
  const token = localStorage.getItem("access_token");
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export default paymentClient;

