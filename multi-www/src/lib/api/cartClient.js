import axios from "axios";

const cartClient = axios.create({
  baseURL: process.env.REACT_APP_CART_URL,
  headers: { "Content-Type": "application/json" },
});

cartClient.interceptors.request.use((config) => {
  const token = localStorage.getItem("access_token");
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  } else {
    const cartToken = localStorage.getItem("cart_token");
    if (cartToken) config.headers["X-Cart-Token"] = cartToken;
  }
  return config;
});

export default cartClient;
