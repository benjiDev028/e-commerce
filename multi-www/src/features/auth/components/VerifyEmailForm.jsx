import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { motion } from "framer-motion";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ArrowRight, Loader2 } from "lucide-react";
import { useSendVerification } from "../hooks/useSendVerification";
import { useVerifyEmail } from "../hooks/useVerifyEmail";
import { ROUTES } from "../../../constants/routes";
import { authErrorMessage } from "../../../utils/authErrors";
import { authApi } from "../../../lib/api/auth.api";
import { useAuthStore } from "../../../store/authStore";

const codeSchema = z.object({
  code: z
    .string()
    .length(8, "Le code doit contenir 8 caractères")
    .regex(/^[A-Z0-9]+$/i, "Code invalide"),
});

const RESEND_DELAY = 60;

export default function VerifyEmailForm() {
  const location = useLocation();
  const navigate = useNavigate();
  const email = location.state?.email ?? "";
  const { token, setUser } = useAuthStore();

  const sendMutation = useSendVerification();
  const verifyMutation = useVerifyEmail();

  const [resendSeconds, setResendSeconds] = useState(0);
  const timerRef = useRef(null);

  const { register, handleSubmit, formState: { errors } } = useForm({
    resolver: zodResolver(codeSchema),
  });

  // Envoi automatique du code à l'arrivée sur la page (si email présent)
  useEffect(() => {
    if (email) sendMutation.mutate({ email });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Timer resend
  useEffect(() => {
    if (!sendMutation.isSuccess) return;
    setResendSeconds(RESEND_DELAY);
    timerRef.current = setInterval(() => {
      setResendSeconds((s) => {
        if (s <= 1) { clearInterval(timerRef.current); return 0; }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(timerRef.current);
  }, [sendMutation.isSuccess, sendMutation.submittedAt]);

  const onSubmit = ({ code }) => {
    verifyMutation.mutate(
      { email, code: code.trim().toUpperCase() },
      {
        onSuccess: async () => {
          // Déjà connecté (ex. candidature vendeur) : on reste connecté et on
          // revient là où on était, sans retaper le mot de passe.
          if (token) {
            try {
              setUser(await authApi.me());
              navigate(location.state?.from?.pathname ?? ROUTES.HOME, { replace: true });
              return;
            } catch { /* session expirée : connexion classique */ }
          }
          navigate(ROUTES.LOGIN, { state: { verified: true }, replace: true });
        },
      }
    );
  };

  if (!email) {
    return (
      <motion.div
        className="auth-form"
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.18, duration: 0.45 }}
      >
        <p className="text-sm text-stone-500 text-center">
          Accès invalide.{" "}
          <Link to={ROUTES.LOGIN} className="underline hover:text-stone-900">
            Retour à la connexion
          </Link>
        </p>
      </motion.div>
    );
  }

  return (
    <motion.form
      onSubmit={handleSubmit(onSubmit)}
      className="auth-form"
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.18, duration: 0.45 }}
    >
      {/* Email en lecture seule */}
      <div className="auth-field">
        <p className="auth-field__label">Code envoyé à</p>
        <p className="text-sm text-stone-500 bg-stone-100 border border-stone-200 rounded-xl px-3.5 py-2.5 truncate">
          {email}
        </p>
      </div>

      {/* Code */}
      <div className="auth-field">
        <label htmlFor="code" className="auth-field__label">
          Code de vérification (8 caractères)
        </label>
        <input
          id="code"
          type="text"
          maxLength={8}
          placeholder="AB12CD34"
          autoComplete="one-time-code"
          className={`auth-field__input tracking-widest text-center uppercase${errors.code ? " auth-field__input--error" : ""}`}
          {...register("code")}
        />
        {errors.code && <p className="auth-field__error">{errors.code.message}</p>}
      </div>

      {verifyMutation.error && (
        <p className="auth-error">
          {authErrorMessage(verifyMutation.error, "Code invalide ou expiré.")}
        </p>
      )}
      {sendMutation.error && !verifyMutation.error && (
        <p className="auth-error">{authErrorMessage(sendMutation.error, "L'envoi du code a échoué. Réessayez.")}</p>
      )}

      <motion.button
        type="submit"
        disabled={verifyMutation.isPending}
        className="auth-submit"
        whileTap={{ scale: 0.98 }}
        whileHover={verifyMutation.isPending ? undefined : { y: -1 }}
      >
        {verifyMutation.isPending ? (
          <>
            Vérification…
            <Loader2 size={16} strokeWidth={2} className="animate-spin" />
          </>
        ) : (
          <>
            Vérifier mon adresse e-mail
            <ArrowRight size={16} strokeWidth={2} className="auth-submit__arrow" />
          </>
        )}
      </motion.button>

      <p className="auth-footer text-center">
        {resendSeconds > 0 ? (
          <span className="text-stone-400">Renvoyer dans {resendSeconds}s</span>
        ) : (
          <button
            type="button"
            className="underline text-stone-500 hover:text-stone-900 transition-colors"
            onClick={() => sendMutation.mutate({ email })}
            disabled={sendMutation.isPending}
          >
            Renvoyer le code
          </button>
        )}
      </p>

      <p className="auth-footer">
        <Link to={ROUTES.LOGIN}>Retour à la connexion</Link>
      </p>
    </motion.form>
  );
}