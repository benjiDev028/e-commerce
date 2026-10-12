import { Shield } from "lucide-react";
import { cn } from "../../../utils/cn";
import logoMpesa  from "../../../assets/logo/m-pesa.png";
import logoAirtel from "../../../assets/logo/airtel-money.png";
import logoOrange from "../../../assets/logo/orange-money.png";

// Opérateurs Mobile Money et réseaux de carte — checkout et lien de paiement

export const OPERATORS_MAP = {
  mpesa:  { id: "mpesa",  name: "M-Pesa",      logo: logoMpesa  },
  airtel: { id: "airtel", name: "Airtel Money", logo: logoAirtel },
  orange: { id: "orange", name: "Orange Money", logo: logoOrange },
};

// ─── Logo helpers ─────────────────────────────────────────────────────────────

export function OperatorLogo({ op, size = "md" }) {
  const cls = size === "sm" ? "w-10 h-7" : "w-16 h-11";
  return (
    <div className={cn("rounded border border-stone-100 bg-white flex items-center justify-center shrink-0 overflow-hidden", cls)}>
      <img src={op.logo} alt={op.name} className="w-full h-full object-contain p-0.5" />
    </div>
  );
}

export function MaishaPayBadge() {
  return (
    <div className="flex items-center gap-1.5 text-[10px] text-stone-400">
      <Shield size={10} strokeWidth={1.5} />
      Propulsé par MaishaPay
    </div>
  );
}

export function VisaLogo({ size = "md" }) {
  const cls = size === "sm" ? "w-10 h-7" : "w-14 h-9";
  return (
    <div
      className={cn("rounded border border-stone-200 flex items-center justify-center font-bold italic tracking-widest text-white", cls)}
      style={{ background: "#1A1F71", fontSize: size === "sm" ? "9px" : "14px" }}
    >
      VISA
    </div>
  );
}

export function AmexLogo({ size = "md" }) {
  const cls = size === "sm" ? "w-10 h-7" : "w-14 h-9";
  return (
    <div
      className={cn("rounded border border-stone-200 flex items-center justify-center font-bold tracking-wider text-white", cls)}
      style={{ background: "#2E77BC", fontSize: size === "sm" ? "8px" : "11px" }}
    >
      AMEX
    </div>
  );
}

export function MastercardLogo({ size = "md" }) {
  const cls = size === "sm" ? "w-10 h-7" : "w-14 h-9";
  const svgW = size === "sm" ? 26 : 36;
  return (
    <div className={cn("rounded border border-stone-200 flex items-center justify-center bg-white", cls)}>
      <svg width={svgW} height={Math.round(svgW * 0.65)} viewBox="0 0 46 30">
        <circle cx="17" cy="15" r="11" fill="#EB001B" />
        <circle cx="29" cy="15" r="11" fill="#F79E1B" opacity="0.9" />
      </svg>
    </div>
  );
}
