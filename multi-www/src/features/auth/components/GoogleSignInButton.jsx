import { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { useGoogleLogin } from "../hooks/useGoogleLogin";
import { loginErrorMessage } from "../../../utils/authErrors";

// hl=fr : textes du bouton Google en français, quelle que soit la langue du navigateur.
const GSI_SRC = "https://accounts.google.com/gsi/client?hl=fr";

let gsiPromise = null;

// Charge le script Google Identity Services une seule fois pour toute l'app.
function loadGsi() {
  if (window.google?.accounts?.id) return Promise.resolve();
  if (!gsiPromise) {
    gsiPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = GSI_SRC;
      script.async = true;
      script.defer = true;
      script.onload = resolve;
      script.onerror = () => {
        gsiPromise = null;
        reject(new Error("Google Identity Services indisponible"));
      };
      document.head.appendChild(script);
    });
  }
  return gsiPromise;
}

/**
 * Bouton « Se connecter avec Google ».
 * Google renvoie un ID token (credential) que le backend vérifie avant
 * d'émettre nos propres tokens. Rien n'est affiché si le Client ID manque.
 */
export default function GoogleSignInButton({ text = "signin_with" }) {
  const CLIENT_ID = process.env.REACT_APP_GOOGLE_CLIENT_ID;
  const containerRef = useRef(null);
  const { mutate: googleLogin, isPending, error } = useGoogleLogin();
  const [loadError, setLoadError] = useState(null);

  useEffect(() => {
    if (!CLIENT_ID) return;
    let cancelled = false;

    loadGsi()
      .then(() => {
        if (cancelled || !containerRef.current) return;
        window.google.accounts.id.initialize({
          client_id: CLIENT_ID,
          callback: ({ credential }) => credential && googleLogin(credential),
          ux_mode: "popup",
          context: text === "signup_with" ? "signup" : "signin",
        });
        window.google.accounts.id.renderButton(containerRef.current, {
          type: "standard",
          theme: "outline",
          size: "large",
          shape: "pill",
          text,
          locale: "fr",
          width: containerRef.current.offsetWidth || 320,
        });
      })
      .catch(() => !cancelled && setLoadError("La connexion Google est indisponible pour le moment. Utilisez votre e-mail et votre mot de passe."));

    return () => {
      cancelled = true;
    };
  }, [CLIENT_ID, googleLogin, text]);

  if (!CLIENT_ID) return null;

  const message =
    loadError ||
    (error &&
      (error.response?.status === 403
        ? "Ce compte est désactivé."
        : loginErrorMessage(error, "Connexion Google impossible, réessayez.")));

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-3 text-xs text-stone-400">
        <span className="h-px flex-1 bg-stone-200" />
        ou
        <span className="h-px flex-1 bg-stone-200" />
      </div>

      <div className="relative flex justify-center">
        <div ref={containerRef} translate="no" className={`w-full flex justify-center${isPending ? " opacity-40 pointer-events-none" : ""}`} />
        {isPending && (
          <Loader2 size={18} strokeWidth={2} className="absolute top-1/2 -translate-y-1/2 animate-spin text-stone-500" />
        )}
      </div>

      {message && <p className="auth-error">{message}</p>}
    </div>
  );
}
