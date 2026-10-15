import axios from "axios";
import { useAuthStore } from "../../store/authStore";
import { apiErrorMessage } from "../../utils/apiErrors";

// ─── Messages d'erreur lisibles (voir utils/apiErrors) ────────────────────────
export function getErrorMessage(error) {
  return apiErrorMessage(error, "Une erreur inattendue s'est produite. Réessayez.");
}



const API_BASE_URL = process.env.REACT_APP_API_URL;

const client = axios.create({
  baseURL: API_BASE_URL,
  headers: { "Content-Type": "application/json" },
});

// Injecte le token JWT sur chaque requête
client.interceptors.request.use((config) => {
  const token = localStorage.getItem("access_token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// ─── Gestion des 401 : renouvellement silencieux, puis déconnexion si échec ────
// Un seul renouvellement à la fois pour tous les clients API (user, panier,
// commandes, boutique) : le backend fait tourner le refresh token, un second
// appel avec l'ancien échouerait et déconnecterait l'utilisateur à tort.
let refreshPromise = null;

function refreshSession() {
  if (refreshPromise) return refreshPromise;

  const usedRefresh = localStorage.getItem("refresh_token");
  refreshPromise = (async () => {
    if (!usedRefresh) {
      triggerSessionExpired();
      throw new Error("Aucun refresh token");
    }
    try {
      const res = await client.post("/v1/auth/refresh", { refresh_token: usedRefresh });
      // Connexion faite entre-temps : la session la plus récente l'emporte
      if (localStorage.getItem("refresh_token") === usedRefresh) {
        const { access_token, refresh_token } = res.data;
        localStorage.setItem("access_token", access_token);
        localStorage.setItem("refresh_token", refresh_token);
      }
    } catch (err) {
      // On ne déconnecte que si la session qui a échoué est toujours la session courante
      if (localStorage.getItem("refresh_token") === usedRefresh) {
        triggerSessionExpired();
        throw err;
      }
    }
    return localStorage.getItem("access_token");
  })().finally(() => {
    refreshPromise = null;
  });
  return refreshPromise;
}

const isAuthEndpoint = (config) =>
  /\/auth\/(login|google|refresh)/.test(config?.url ?? "");

/** Intercepteur 401 → renouvellement → nouvel essai, pour n'importe quel client Axios. */
export function applyRefreshInterceptor(axiosInstance) {
  axiosInstance.interceptors.response.use(
    (response) => response,
    async (error) => {
      const original = error.config;
      if (error.response?.status !== 401 || !original || original._retry || isAuthEndpoint(original)) {
        return Promise.reject(error);
      }
      original._retry = true;

      // Requête partie avec un token déjà remplacé (connexion, renouvellement) :
      // on la rejoue avec le token courant, sans renouveler
      const sent = original.headers?.Authorization?.replace(/^Bearer /, "") ?? null;
      const current = localStorage.getItem("access_token");
      if (current && current !== sent) return axiosInstance(original);

      try {
        await refreshSession();
      } catch {
        return Promise.reject(error);
      }
      return axiosInstance(original);   // l'intercepteur de requête pose le nouveau token
    }
  );
}

applyRefreshInterceptor(client);

function triggerSessionExpired() {
  localStorage.removeItem("access_token");
  localStorage.removeItem("refresh_token");
  // Utilise getState() de Zustand (hors React) — aucun import circulaire
  const { logout, setSessionExpired } = useAuthStore.getState();
  logout();
  setSessionExpired(true);
}

export default client;
