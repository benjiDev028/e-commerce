import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { User, Mail, Phone, Shield, KeyRound } from "lucide-react";
import { Link } from "react-router-dom";
import { userApi } from "../../../lib/api/user.api";
import { useAuthStore } from "../../../store/authStore";
import { ROUTES } from "../../../constants/routes";
import PhoneInput from "../../../components/ui/PhoneInput";
import { authErrorMessage } from "../../../utils/authErrors";
import { PHONE_ERROR, formatInPlace, isValidPhone, normalizePhone, titleName, titleNameLive } from "../../../utils/identity";

const ROLE_LABEL = {
  customer: "Client",
  owner:    "Vendeur",
  admin:    "Administrateur",
};

function Field({ label, value, children }) {
  return (
    <div>
      <label className="block text-xs font-medium text-gray-500 mb-1.5 uppercase tracking-wide">
        {label}
      </label>
      {children ?? (
        <p className="text-sm text-gray-900 py-2">{value || "—"}</p>
      )}
    </div>
  );
}

export default function ProfilePage() {
  const qc = useQueryClient();
  const setUser = useAuthStore((s) => s.setUser);

  const { data: profile, isLoading } = useQuery({
    queryKey: ["profile"],
    queryFn: () => userApi.getProfile(),
  });

  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ first_name: "", last_name: "", phone_number: "" });

  // Changement d'email : form (saisie) -> code (confirmation) -> null (terminé/annulé)
  const [emailStep, setEmailStep] = useState(null);
  const [emailForm, setEmailForm] = useState({ new_email: "", current_password: "" });
  const [emailCode, setEmailCode] = useState("");

  useEffect(() => {
    if (profile) {
      setForm({
        first_name:   profile.first_name ?? "",
        last_name:    profile.last_name  ?? "",
        phone_number: profile.phone_number ?? "",
      });
    }
  }, [profile]);

  const updateMut = useMutation({
    mutationFn: (data) => userApi.updateProfile(data),
    onSuccess: (updated) => {
      qc.setQueryData(["profile"], updated);
      setUser(updated);
      setEditing(false);
      toast.success("Profil mis à jour");
    },
    onError: (err) => {
      toast.error(authErrorMessage(err, "Impossible de mettre à jour le profil"));
    },
  });

  const requestEmailChangeMut = useMutation({
    mutationFn: (data) => userApi.requestEmailChange(data),
    onSuccess: () => {
      setEmailStep("code");
      toast.success(`Code envoyé à ${emailForm.new_email}`);
    },
    onError: (err) => toast.error(authErrorMessage(err, "Impossible d'envoyer le code")),
  });

  const confirmEmailChangeMut = useMutation({
    mutationFn: (code) => userApi.confirmEmailChange(code),
    onSuccess: (updated) => {
      qc.setQueryData(["profile"], updated);
      setUser(updated);
      setEmailStep(null);
      setEmailForm({ new_email: "", current_password: "" });
      setEmailCode("");
      toast.success("Adresse email mise à jour");
    },
    onError: (err) => toast.error(authErrorMessage(err, "Code incorrect")),
  });

  const handleRequestEmailChange = (e) => {
    e.preventDefault();
    requestEmailChangeMut.mutate(emailForm);
  };

  const handleConfirmEmailChange = (e) => {
    e.preventDefault();
    confirmEmailChangeMut.mutate(emailCode);
  };

  const cancelEmailChange = () => {
    setEmailStep(null);
    setEmailForm({ new_email: "", current_password: "" });
    setEmailCode("");
  };

  // Relances (panier abandonné, alertes favoris) : enregistré dès le clic
  const marketingMut = useMutation({
    mutationFn: (enabled) => userApi.updateProfile({ marketing_emails: enabled }),
    onSuccess: (updated) => {
      qc.setQueryData(["profile"], updated);
      setUser(updated);
      toast.success(updated.marketing_emails ? "Rappels activés" : "Rappels désactivés");
    },
    onError: () => toast.error("Impossible d'enregistrer votre choix"),
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    if (form.phone_number && !isValidPhone(form.phone_number)) {
      toast.error(PHONE_ERROR);
      return;
    }
    const payload = {
      first_name:   titleName(form.first_name),
      last_name:    titleName(form.last_name),
      phone_number: normalizePhone(form.phone_number),
    };
    updateMut.mutate(payload);
  };

  const handleCancel = () => {
    if (profile) {
      setForm({
        first_name:   profile.first_name ?? "",
        last_name:    profile.last_name  ?? "",
        phone_number: profile.phone_number ?? "",
      });
    }
    setEditing(false);
  };

  useEffect(() => {
    document.title = "Mon profil — Zariha";
    return () => { document.title = "Zariha"; };
  }, []);

  if (isLoading) {
    return (
      <div className="space-y-4 animate-pulse">
        <div className="h-4 bg-gray-100 rounded w-32" />
        <div className="h-24 bg-gray-100 rounded" />
        <div className="h-24 bg-gray-100 rounded" />
      </div>
    );
  }

  const inputCls =
    "w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-gray-900 disabled:bg-gray-50 disabled:text-gray-400";

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-xl font-semibold text-gray-900">Mon profil</h2>
        {!editing && (
          <button
            onClick={() => setEditing(true)}
            className="text-sm font-medium text-gray-900 border border-gray-200 px-4 py-2 rounded-lg hover:bg-gray-50 transition-colors"
          >
            Modifier
          </button>
        )}
      </div>

      {/* Informations non modifiables */}
      <div className="bg-white border border-gray-100 rounded-xl p-6 mb-4 space-y-4">
        <div className="flex items-center gap-2 mb-4 pb-4 border-b border-gray-100">
          <div className="w-9 h-9 bg-gray-900 rounded-full flex items-center justify-center shrink-0">
            <User size={16} strokeWidth={1.5} className="text-white" />
          </div>
          <div>
            <p className="text-sm font-semibold text-gray-900">
              {profile?.first_name} {profile?.last_name}
            </p>
            <p className="text-xs text-gray-400">{profile?.email}</p>
          </div>
          <span className="ml-auto inline-flex items-center gap-1 text-xs text-gray-500 bg-gray-100 px-2.5 py-1 rounded-full">
            <Shield size={11} strokeWidth={1.5} />
            {ROLE_LABEL[profile?.role] ?? profile?.role ?? "—"}
          </span>
        </div>

        <Field label="Email">
          {emailStep === null && (
            <div className="flex items-center gap-2">
              <Mail size={13} strokeWidth={1.5} className="text-gray-400 shrink-0" />
              <span className="text-sm text-gray-500">{profile?.email}</span>
              <button
                type="button"
                onClick={() => setEmailStep("form")}
                className="text-xs font-medium text-gray-900 underline underline-offset-2 ml-1"
              >
                Modifier
              </button>
            </div>
          )}

          {emailStep === "form" && (
            <form onSubmit={handleRequestEmailChange} className="space-y-2">
              <input
                type="email"
                required
                placeholder="Nouvelle adresse email"
                className={inputCls}
                value={emailForm.new_email}
                onChange={(e) => setEmailForm((f) => ({ ...f, new_email: e.target.value }))}
              />
              <input
                type="password"
                required
                placeholder="Mot de passe actuel"
                className={inputCls}
                value={emailForm.current_password}
                onChange={(e) => setEmailForm((f) => ({ ...f, current_password: e.target.value }))}
              />
              <div className="flex items-center gap-3">
                <button
                  type="submit"
                  disabled={requestEmailChangeMut.isPending}
                  className="px-4 py-1.5 text-xs font-medium bg-gray-900 text-white rounded-lg hover:bg-gray-700 transition-colors disabled:opacity-50"
                >
                  {requestEmailChangeMut.isPending ? "Envoi…" : "Envoyer le code"}
                </button>
                <button type="button" onClick={cancelEmailChange} className="text-xs text-gray-500 hover:text-gray-900">
                  Annuler
                </button>
              </div>
            </form>
          )}

          {emailStep === "code" && (
            <form onSubmit={handleConfirmEmailChange} className="space-y-2">
              <p className="text-xs text-gray-500">
                Code envoyé à <span className="font-medium text-gray-700">{emailForm.new_email}</span>, valable 10 minutes.
              </p>
              <input
                type="text"
                required
                placeholder="Code reçu par email"
                className={inputCls}
                value={emailCode}
                onChange={(e) => setEmailCode(e.target.value)}
              />
              <div className="flex items-center gap-3">
                <button
                  type="submit"
                  disabled={confirmEmailChangeMut.isPending}
                  className="px-4 py-1.5 text-xs font-medium bg-gray-900 text-white rounded-lg hover:bg-gray-700 transition-colors disabled:opacity-50"
                >
                  {confirmEmailChangeMut.isPending ? "Vérification…" : "Confirmer"}
                </button>
                <button type="button" onClick={cancelEmailChange} className="text-xs text-gray-500 hover:text-gray-900">
                  Annuler
                </button>
              </div>
            </form>
          )}
        </Field>

        <Field label="Connexion">
          <div className="flex flex-wrap items-center gap-2">
            {profile?.has_password === false ? (
              <span className="text-xs text-gray-500">
                Aucun mot de passe —{" "}
                <Link to={ROUTES.FORGOT_PASSWORD} className="font-medium text-gray-900 underline underline-offset-2">
                  définir un mot de passe
                </Link>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-xs text-gray-500">
                <KeyRound size={12} strokeWidth={1.5} />
                Email et mot de passe
              </span>
            )}
          </div>
        </Field>
      </div>

      {/* Formulaire modifiable */}
      <form onSubmit={handleSubmit}>
        <div className="bg-white border border-gray-100 rounded-xl p-6 space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <Field label="Prénom">
              <input
                className={inputCls}
                value={form.first_name}
                onChange={(e) => { const v = formatInPlace(e, titleNameLive); setForm((f) => ({ ...f, first_name: v })); }}
                disabled={!editing}
                placeholder="Jean"
                required
              />
            </Field>
            <Field label="Nom">
              <input
                className={inputCls}
                value={form.last_name}
                onChange={(e) => { const v = formatInPlace(e, titleNameLive); setForm((f) => ({ ...f, last_name: v })); }}
                disabled={!editing}
                placeholder="Dupont"
                required
              />
            </Field>
          </div>

          <Field label="Téléphone">
            <div className="flex items-center gap-2">
              <Phone size={13} strokeWidth={1.5} className="text-gray-400 shrink-0" />
              <PhoneInput
                className="flex-1 min-w-0"
                value={form.phone_number}
                onChange={(v) => setForm((f) => ({ ...f, phone_number: v }))}
                invalid={!!form.phone_number && !isValidPhone(form.phone_number)}
                disabled={!editing}
              />
            </div>
          </Field>
        </div>

        {editing && (
          <div className="flex items-center gap-3 mt-4">
            <button
              type="submit"
              disabled={updateMut.isPending}
              className="px-5 py-2 text-sm font-medium bg-gray-900 text-white rounded-lg hover:bg-gray-700 transition-colors disabled:opacity-50"
            >
              {updateMut.isPending ? "Enregistrement…" : "Enregistrer"}
            </button>
            <button
              type="button"
              onClick={handleCancel}
              disabled={updateMut.isPending}
              className="px-4 py-2 text-sm text-gray-600 hover:text-gray-900 rounded-lg hover:bg-gray-100 transition-colors"
            >
              Annuler
            </button>
          </div>
        )}
      </form>

      <div className="mt-6 border border-gray-100 rounded-xl p-5">
        <label className="flex items-start gap-3 cursor-pointer">
          <input
            type="checkbox"
            className="mt-0.5 h-4 w-4 accent-stone-900"
            checked={profile?.marketing_emails ?? true}
            disabled={marketingMut.isPending || !profile}
            onChange={(e) => marketingMut.mutate(e.target.checked)}
          />
          <span>
            <span className="block text-sm font-medium text-gray-900">Rappels et alertes par email</span>
            <span className="block text-xs text-gray-500 mt-0.5">
              Panier oublié, baisse de prix ou retour en stock d'un favori. Au plus un email d'alerte par jour.
            </span>
          </span>
        </label>
      </div>
    </div>
  );
}
