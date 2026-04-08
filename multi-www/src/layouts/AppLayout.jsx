import { useEffect } from "react";
import { Outlet } from "react-router-dom";
import Header from "./Header";
import { authApi } from "../lib/api/auth.api";
import { useAuthStore } from "../store/authStore";

export default function AppLayout() {
  const { token, setUser } = useAuthStore();

  useEffect(() => {
    if (token) {
      authApi.me().then(setUser).catch(() => {});
    }
  }, []);

  return (
    <div className="min-h-screen flex flex-col">
      <Header />
      <main className="flex-1">
        <Outlet />
      </main>
    </div>
  );
}
