import { useNavigate } from "react-router-dom";
import { LogIn, Clock } from "lucide-react";
import { useAuthStore } from "../../store/authStore";
import { ROUTES } from "../../constants/routes";

export default function SessionExpiredModal() {
  const navigate = useNavigate();
  const { sessionExpired, setSessionExpired } = useAuthStore();

  if (!sessionExpired) return null;

  const handleReconnect = () => {
    setSessionExpired(false);
    navigate(ROUTES.LOGIN);
  };

  return (
    <>
      {/* Overlay */}
      <div className="fixed inset-0 z-session-modal bg-black/50 backdrop-blur-sm" />

      {/* Modal */}
      <div className="fixed inset-0 z-session-modal flex items-center justify-center p-4">
        <div className="bg-white w-full max-w-sm shadow-xl">
          {/* Header */}
          <div className="px-6 pt-8 pb-6 text-center">
            <div className="mx-auto mb-5 w-12 h-12 bg-amber-50 flex items-center justify-center">
              <Clock size={22} strokeWidth={1.5} className="text-amber-500" />
            </div>
            <h2 className="text-base font-semibold text-stone-900 mb-2">
              Session expirée
            </h2>
            <p className="text-sm text-stone-500 leading-relaxed">
              Votre session a expiré. Veuillez vous reconnecter pour continuer.
            </p>
          </div>

          {/* Action */}
          <div className="px-6 pb-6">
            <button
              onClick={handleReconnect}
              className="w-full flex items-center justify-center gap-2 bg-stone-900 text-white text-sm py-3 hover:bg-stone-700 transition-colors"
            >
              <LogIn size={15} strokeWidth={1.5} />
              Se reconnecter
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
