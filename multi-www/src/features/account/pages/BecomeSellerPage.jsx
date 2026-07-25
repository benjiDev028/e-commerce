import { useNavigate } from "react-router-dom";
import { Store, ArrowRight } from "lucide-react";
import { ROUTES } from "../../../constants/routes";

export default function BecomeSellerPage() {
  const navigate = useNavigate();

  return (
    <div className="max-w-lg">
      <div className="flex items-center gap-3 mb-8">
        <div className="flex items-center justify-center w-10 h-10 bg-stone-900 shrink-0">
          <Store size={18} strokeWidth={1.5} className="text-white" />
        </div>
        <div>
          <h2 className="text-xl font-light text-stone-900">Ouvrir ma boutique</h2>
          <p className="text-xs text-stone-400 mt-0.5">
            Soumettez votre candidature en quelques minutes.
          </p>
        </div>
      </div>

      <div className="bg-stone-50 border border-stone-100 p-6 space-y-3 mb-8">
        {[
          "Renseignez le nom et la description de votre boutique",
          "Choisissez vos catégories de produits",
          "Décrivez votre activité et votre motivation",
          "L'équipe examine votre dossier sous 48h",
        ].map((step, i) => (
          <div key={i} className="flex items-start gap-3">
            <span className="flex items-center justify-center w-5 h-5 bg-stone-900 text-white text-[10px] font-medium shrink-0 mt-0.5">
              {i + 1}
            </span>
            <p className="text-sm text-stone-600">{step}</p>
          </div>
        ))}
      </div>

      <button
        onClick={() => navigate(ROUTES.ONBOARDING)}
        className="w-full bg-stone-900 text-white py-3.5 text-xs font-medium tracking-[0.2em] uppercase hover:bg-stone-800 transition-colors flex items-center justify-center gap-3"
      >
        Commencer ma candidature <ArrowRight size={14} strokeWidth={1.5} />
      </button>
    </div>
  );
}
