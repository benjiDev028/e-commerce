import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Link } from "react-router-dom";
import { Input } from "../../../components/ui/Input";
import { Button } from "../../../components/ui/Button";
import { useRegister } from "../hooks/useRegister";
import { ROUTES } from "../../../constants/routes";

// ─── Schema ────────────────────────────────────────────────────────────────────
const registerSchema = z
  .object({
    first_name: z.string().min(2, "Au moins 2 caractères"),
    last_name: z.string().min(2, "Au moins 2 caractères"),
    email: z.string().email("Adresse e-mail invalide"),
    phone: z
      .string()
      .regex(
        /^\+?[\d\s\-().]{7,20}$/,
        "Format invalide (ex. +1 514 000-0000)"
      ),
    password: z.string().min(8, "Minimum 8 caractères"),
    confirm_password: z.string(),
  })
  .refine((d) => d.password === d.confirm_password, {
    message: "Les mots de passe ne correspondent pas",
    path: ["confirm_password"],
  });

// ─── Password strength indicator ───────────────────────────────────────────────
function PasswordStrength({ password }) {
  if (!password) return null;

  const score =
    password.length < 8
      ? 0
      : password.length >= 12 &&
        /[A-Z]/.test(password) &&
        /\d/.test(password) &&
        /[^A-Za-z0-9]/.test(password)
      ? 3
      : /[A-Z]/.test(password) && /\d/.test(password)
      ? 2
      : 1;

  const meta = [
    { label: "Trop court", color: "#ff3b30" },
    { label: "Faible",     color: "#ff9500" },
    { label: "Moyen",      color: "#ffcc00" },
    { label: "Fort",       color: "#34c759" },
  ];

  return (
    <div className="flex items-center gap-2 px-[2px] -mt-1">
      <div className="flex gap-[5px] flex-1">
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="h-[3px] flex-1 rounded-full transition-all duration-300"
            style={{
              background: i < score ? meta[score].color : "#d2d2d7",
            }}
          />
        ))}
      </div>
      <span
        className="text-[11px] font-medium min-w-[44px] text-right transition-colors duration-300"
        style={{ color: meta[score].color }}
      >
        {meta[score].label}
      </span>
    </div>
  );
}

// ─── RegisterForm ──────────────────────────────────────────────────────────────
export default function RegisterForm() {
  const { mutate: registerUser, isPending, error } = useRegister();

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm({ resolver: zodResolver(registerSchema) });

  const password = watch("password", "");

  const onSubmit = (data) => {
    const { confirm_password, ...payload } = data;
    registerUser(payload);
  };

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      className="flex flex-col gap-3"
      noValidate
    >
      {/* Row: prénom + nom */}
      <div className="grid grid-cols-2 gap-3">
        <Input
          id="first_name"
          label="Prénom"
          placeholder="Jean"
          autoComplete="given-name"
          error={errors.first_name?.message}
          {...register("first_name")}
        />
        <Input
          id="last_name"
          label="Nom"
          placeholder="Dupont"
          autoComplete="family-name"
          error={errors.last_name?.message}
          {...register("last_name")}
        />
      </div>

      <Input
        id="email"
        label="Adresse e-mail"
        type="email"
        placeholder="vous@exemple.com"
        autoComplete="email"
        error={errors.email?.message}
        {...register("email")}
      />

      <Input
        id="phone"
        label="Téléphone"
        type="tel"
        placeholder="+1 (514) 000-0000"
        autoComplete="tel"
        error={errors.phone?.message}
        {...register("phone")}
      />

      <Input
        id="password"
        label="Mot de passe"
        type="password"
        placeholder="••••••••"
        autoComplete="new-password"
        error={errors.password?.message}
        {...register("password")}
      />

      {/* Strength bar — shown only when user starts typing */}
      <PasswordStrength password={password} />

      <Input
        id="confirm_password"
        label="Confirmer le mot de passe"
        type="password"
        placeholder="••••••••"
        autoComplete="new-password"
        error={errors.confirm_password?.message}
        {...register("confirm_password")}
      />

      {/* API error */}
      {error && (
        <p className="text-[13px] text-[#ff3b30] bg-[#ff3b30]/8 border border-[#ff3b30]/20 rounded-[8px] px-3 py-[10px]">
          {error.message || "Une erreur est survenue."}
        </p>
      )}

      <Button
        type="submit"
        size="lg"
        disabled={isPending}
        className="mt-1 relative"
      >
        {isPending ? (
          <span className="inline-block w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
        ) : (
          "Créer mon compte"
        )}
      </Button>

      <p className="text-[14px] text-center text-[#6e6e73] pt-1">
        Déjà un compte ?{" "}
        <Link
          to={ROUTES.LOGIN}
          className="text-[#0071e3] hover:underline font-normal"
        >
          Se connecter
        </Link>
      </p>
    </form>
  );
}