import axios from "axios";

const paymentClient = axios.create({
  baseURL: process.env.REACT_APP_PAYMENT_URL,
  timeout: 150_000, // MaishaPay synchrone — attente PIN jusqu'à 120s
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

