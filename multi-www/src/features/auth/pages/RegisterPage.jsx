import { Link } from "react-router-dom";
import RegisterForm from "../components/RegisterForm";
import { ROUTES } from "../../../constants/routes";

export default function RegisterPage() {
  return (
    <div className="min-h-screen bg-[#f5f5f7] flex flex-col font-[-apple-system,BlinkMacSystemFont,'Helvetica_Neue',sans-serif]">

      {/* ── Nav ────────────────────────────────────────────────────────────── */}
      <nav className="sticky top-0 z-50 flex items-center justify-between px-6 h-[52px] bg-[rgba(245,245,247,0.85)] backdrop-blur-[20px] backdrop-saturate-[180%] border-b border-[#d2d2d7]/60">
        <Link to={ROUTES.HOME} className="text-[22px] leading-none text-[#1d1d1f] select-none">
          
        </Link>
        <div className="flex items-center gap-5">
          <Link
            to={ROUTES.LOGIN}
            className="text-[14px] text-[#0071e3] hover:underline underline-offset-2"
          >
            Se connecter
          </Link>
          <span className="hidden sm:inline-block text-[13px] font-medium text-[#1d1d1f] bg-white border border-[#d2d2d7] rounded-full px-4 py-[5px] shadow-sm">
            Créer un compte
          </span>
        </div>
      </nav>

      {/* ── Body ───────────────────────────────────────────────────────────── */}
      <main className="flex flex-1 items-stretch">

        {/* LEFT — hero panel, hidden on small screens */}
        <aside className="hidden lg:flex flex-col justify-center px-16 xl:px-24 bg-white border-r border-[#e5e5ea] w-[45%] flex-shrink-0">
          <div className="max-w-[380px]">
            {/* Eyebrow */}
            <p className="text-[12px] font-semibold tracking-[1.2px] uppercase text-[#0071e3] mb-4">
              MultiShop
            </p>

            <h1 className="text-[44px] font-[300] leading-[1.08] tracking-[-1.5px] text-[#1d1d1f] mb-6">
              Votre boutique,{" "}
              <span className="font-[600]">en quelques clics.</span>
            </h1>

            <p className="text-[17px] text-[#6e6e73] leading-relaxed mb-10 font-[300]">
              Rejoignez des milliers de commerçants qui font confiance à
              MultiShop pour gérer et développer leur activité en ligne.
            </p>

            {/* Feature list */}
            <ul className="flex flex-col gap-4">
              {[
                { icon: "⚡️", text: "Mise en ligne en moins de 5 minutes" },
                { icon: "🔒", text: "Paiements sécurisés et conformes" },
                { icon: "📊", text: "Tableau de bord en temps réel" },
              ].map(({ icon, text }) => (
                <li key={text} className="flex items-center gap-3">
                  <span className="text-[20px] leading-none">{icon}</span>
                  <span className="text-[15px] text-[#3a3a3c]">{text}</span>
                </li>
              ))}
            </ul>
          </div>
        </aside>

        {/* RIGHT — form panel */}
        <section className="flex flex-1 flex-col items-center justify-center px-5 py-12 sm:px-8">

          {/* Mobile-only tagline */}
          <div className="lg:hidden text-center mb-8">
            <p className="text-[12px] font-semibold tracking-[1px] uppercase text-[#0071e3] mb-2">
              MultiShop
            </p>
            <h1 className="text-[28px] font-[300] tracking-[-0.8px] text-[#1d1d1f]">
              Votre boutique,{" "}
              <span className="font-[600]">en quelques clics.</span>
            </h1>
          </div>

          {/* Card */}
          <div className="w-full max-w-[420px] bg-white rounded-[18px] shadow-[0_2px_24px_rgba(0,0,0,0.08),0_1px_4px_rgba(0,0,0,0.04)] border border-black/[0.06] px-8 py-10 sm:px-10">

            {/* Form header */}
            <div className="mb-7">
              <h2 className="text-[22px] font-[600] tracking-[-0.4px] text-[#1d1d1f]">
                Créer un compte
              </h2>
              <p className="text-[14px] text-[#6e6e73] mt-[5px]">
                Rejoignez MultiShop et ouvrez votre boutique.
              </p>
            </div>

            <RegisterForm />
          </div>

          <p className="mt-6 text-[12px] text-[#aeaeb2] text-center max-w-[320px]">
            En créant un compte, vous acceptez nos{" "}
            <a href="#" className="underline underline-offset-2 hover:text-[#6e6e73]">
              Conditions d'utilisation
            </a>{" "}
            et notre{" "}
            <a href="#" className="underline underline-offset-2 hover:text-[#6e6e73]">
              Politique de confidentialité
            </a>
            .
          </p>
        </section>
      </main>
    </div>
  );
}