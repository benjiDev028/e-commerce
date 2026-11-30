import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { CheckCircle, Loader2, XCircle } from "lucide-react";
import { userApi } from "../lib/api/user.api";
import { ROUTES } from "../constants/routes";

// Lien « Se désinscrire » des emails de relance : signé, aucune connexion requise
export default function UnsubscribePage() {
  const [params] = useSearchParams();
  const [state, setState] = useState("loading");
  const sent = useRef(false);

  useEffect(() => {
    if (sent.current) return;
    sent.current = true;
    userApi
      .unsubscribe({ uid: params.get("uid"), token: params.get("token") })
      .then(() => setState("done"))
      .catch(() => setState("error"));
  }, [params]);

  return (
    <div className="min-h-[60vh] flex flex-col items-center justify-center text-center px-6 py-16">
      {state === "loading" && <Loader2 className="animate-spin text-stone-400" size={28} />}
      {state === "done" && (
        <>
          <CheckCircle size={40} strokeWidth={1.2} className="text-green-600 mb-5" />
          <h1 className="text-2xl font-serif font-light text-stone-900 mb-2">Vous êtes désinscrit(e)</h1>
          <p className="text-sm text-stone-500 max-w-sm leading-relaxed">
            Vous ne recevrez plus de rappels de panier ni d'alertes sur vos favoris.
            Les emails liés à vos commandes continuent d'arriver normalement.
          </p>
          <p className="text-xs text-stone-400 mt-4">Vous pouvez les réactiver à tout moment depuis votre profil.</p>
        </>
      )}
      {state === "error" && (
        <>
          <XCircle size={40} strokeWidth={1.2} className="text-red-500 mb-5" />
          <h1 className="text-2xl font-serif font-light text-stone-900 mb-2">Lien invalide</h1>
          <p className="text-sm text-stone-500 max-w-sm">
            Ce lien de désinscription n'est pas valide. Vous pouvez désactiver les rappels depuis votre profil.
          </p>
        </>
      )}
      {state !== "loading" && (
        <Link to={ROUTES.HOME} className="mt-8 text-xs text-stone-900 border border-stone-900 px-5 py-2.5 hover:bg-stone-900 hover:text-white transition-colors">
          Retour à l'accueil
        </Link>
      )}
    </div>
  );
}
