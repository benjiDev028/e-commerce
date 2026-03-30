import { Outlet } from "react-router-dom";
import { Navbar } from "../components/common/Navbar";

export default function LoginLayout() {
  return (
    <div className="min-h-screen flex flex-col" style={{ background: "#f5f5f7" }}>
      <Navbar />
      <main className="flex-1 flex items-center justify-center px-4 py-12">
        <Outlet />
      </main>
    </div>
  );
}
