import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { motion } from "framer-motion";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, Loader2, Mail } from "lucide-react";
import { useForgotPassword } from "../hooks/useForgotPassword";
import { ROUTES } from "../../../constants/routes";
import { authErrorMessage } from "../../../utils/authErrors";

const schema = z.object({
  email: z.string().email("Adresse email invalide"),
});

const RESEND_DELAY = 60;

export default function ForgotPasswordForm() {
  const navigate = useNavigate();
  const { mutate, isPending, isSuccess, error, reset: resetMutation } = useForgotPassword();
  const [sentEmail, setSentEmail] = useState("");
  const [resendSeconds, setResendSeconds] = useState(0);
  const timerRef = useRef(null);

  const { register, handleSubmit, formState: { errors } } = useForm({
    resolver: zodResolver(schema),
  });

  // Démarre le timer quand le code est envoyé
  useEffect(() => {
    if (!isSuccess) return;
    setResendSeconds(RESEND_DELAY);
    timerRef.current = setInterval(() => {
      setResendSeconds((s) => {
        if (s <= 1) { clearInterval(timerRef.current); return 0; }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(timerRef.current);
  }, [isSuccess]);

  const onSubmit = (d) => {
    setSentEmail(d.email);
    mutate(d);
  };

  if (isSuccess) {
    return (
      <motion.div
        className="auth-form"
        initial={{ opacity: 0, scale: 0.97 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.4 }}
      >
        <div className="rounded-xl bg-green-50 border border-green-200 p-4 text-center">
          <p className="text-sm text-green-800 font-medium">Code envoyé !</p>
          <p className="text-sm text-green-700 mt-1">
            Si ce compte existe, vous recevrez un code par email (et SMS si un numéro est associé).
          </p>
        </div>

        <motion.button
          type="button"
          onClick={() => navigate(ROUTES.RESET_PASSWORD, { state: { email: sentEmail } })}
          className="auth-submit mt-2"
          whileTap={{ scale: 0.98 }}
          whileHover={{ y: -1 }}
        >
          Entrer mon code
          <ArrowRight size={16} strokeWidth={2} className="auth-submit__arrow" />
        </motion.button>

        <p className="auth-footer mt-3">
          {resendSeconds > 0 ? (
            <span className="text-stone-400">
              Renvoyer un code dans {resendSeconds}s
            </span>
          ) : (
            <button
              type="button"
              className="underline text-stone-500 hover:text-stone-900 transition-colors"
              onClick={() => {
                clearInterval(timerRef.current);
                setResendSeconds(0);
                setSentEmail("");
                resetMutation();
              }}
            >
              Renvoyer un code
            </button>
          )}
        </p>

        <p className="auth-footer">
          <Link to={ROUTES.LOGIN}>Retour à la connexion</Link>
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
      <div className="auth-field">
        <label htmlFor="email" className="auth-field__label">Adresse e-mail</label>
        <div className="auth-field__wrapper">
          <Mail size={16} strokeWidth={1.75} className="auth-field__icon" />
          <input
            id="email"
            type="email"
            placeholder="exemple@domaine.com"
            autoComplete="email"
            className={`auth-field__input auth-field__input--icon${errors.email ? " auth-field__input--error" : ""}`}
            {...register("email")}
          />
        </div>
        {errors.email && <p className="auth-field__error">{errors.email.message}</p>}
      </div>

      {error && (
        <p className="auth-error">
          {authErrorMessage(error)}
        </p>
      )}

      <motion.button
        type="submit"
        disabled={isPending}
        className="auth-submit"
        whileTap={{ scale: 0.98 }}
        whileHover={isPending ? undefined : { y: -1 }}
      >
        {isPending ? (
          <>
            Envoi en cours…
            <Loader2 size={16} strokeWidth={2} className="animate-spin" />
          </>
        ) : (
          <>
            Envoyer le code
            <ArrowRight size={16} strokeWidth={2} className="auth-submit__arrow" />
          </>
        )}
      </motion.button>

      <p className="auth-footer">
        <Link to={ROUTES.LOGIN}>Retour à la connexion</Link>
      </p>
    </motion.form>
  );
}