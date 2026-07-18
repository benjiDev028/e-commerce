import axios from "axios";
import { applyRefreshInterceptor } from "./client";

const cartClient = axios.create({
  baseURL: process.env.REACT_APP_CART_URL,
  headers: { "Content-Type": "application/json" },
});

cartClient.interceptors.request.use((config) => {
  const token = localStorage.getItem("access_token");
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  // Toujours envoyer le cart_token si présent — le backend l'utilise en fallback
  // quand l'utilisateur est authentifié mais que la fusion du panier guest a échoué.
  const cartToken = localStorage.getItem("cart_token");
  if (cartToken) config.headers["X-Cart-Token"] = cartToken;
  return config;
});

applyRefreshInterceptor(cartClient);

export default cartClient;
