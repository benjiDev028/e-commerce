import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuthStore } from "../../../store/authStore";
import { userApi } from "../../../lib/api/user.api";
import { MapPin, Plus, Pencil, Trash2, Star } from "lucide-react";
import Modal from "../../../components/ui/Modal";
import AddressAutocompleteInput from "../../../components/ui/AddressAutocompleteInput";
import CommuneInput from "../../../components/ui/CommuneInput";
import { apiErrorMessage } from "../../../utils/apiErrors";

// ─── Modal ajout / modification ───────────────────────────────────────────────

const EMPTY_FORM = {
  label: "",
  number: "",
  street: "",
  city: "",
  commune: "",
  province: "",
  postal_code: "",
  country_code: "",
  delivery_instructions: "",
};

function AddressModal({ initial, onClose, onSubmit, isPending }) {
  const [form, setForm] = useState(initial ?? EMPTY_FORM);

  const set = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }));

  // Quand l'utilisateur sélectionne une suggestion Google Places
  const handlePlaceSelect = (parsed) => {
    setForm((f) => ({
      ...f,
      number:       parsed.number       || f.number,
      street:       parsed.street       || f.street,
      city:         parsed.city         || f.city,
      commune:      parsed.commune      || (parsed.city && parsed.city !== f.city ? "" : f.commune),
      province:     parsed.province     || f.province,
      postal_code:  parsed.postal_code  || f.postal_code,
      country_code: parsed.country_code || "CD",
    }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    onSubmit(form);
  };

  const title = initial ? "Modifier l'adresse" : "Nouvelle adresse";

  const inputCls = "w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-gray-900";

  return (
    <Modal title={title} onClose={onClose} size="lg">
      <div className="p-6">
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Étiquette */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Étiquette <span className="text-gray-400 font-normal">(ex: Maison, Bureau)</span>
            </label>
            <input
              className={inputCls}
              placeholder="Maison"
              value={form.label}
              onChange={set("label")}
            />
          </div>

          {/* Numéro + Rue — la rue a l'autocomplétion Google Places */}
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Numéro</label>
              <input
                className={inputCls}
                placeholder="123"
                value={form.number}
                onChange={set("number")}
              />
            </div>
            <div className="col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-1">Rue</label>
              <AddressAutocompleteInput
                value={form.street}
                onChange={(val) => setForm((f) => ({ ...f, street: val }))}
                onPlaceSelect={handlePlaceSelect}
                placeholder="Rue de la Paix"
                inputClassName={inputCls}
              />
            </div>
          </div>

          {/* Ville + Province */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Ville <span className="text-red-400">*</span></label>
              <input
                required
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-gray-900"
                placeholder="Kinshasa"
                value={form.city}
                onChange={set("city")}
              />
            </div>
            <CommuneInput
              city={form.city}
              value={form.commune}
              onChange={(v) => setForm((f) => ({ ...f, commune: v }))}
              labelClassName="block text-sm font-medium text-gray-700 mb-1"
              className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-gray-900"
            />
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Province</label>
              <input
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-gray-900"
                placeholder="Kinshasa"
                value={form.province}
                onChange={set("province")}
              />
            </div>
          </div>

          {/* Code postal + Pays */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Code postal <span className="text-red-400">*</span></label>
              <input
                required
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-gray-900"
                placeholder="H1A 1A1"
                value={form.postal_code}
                onChange={set("postal_code")}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Pays (code) <span className="text-red-400">*</span></label>
              <input
                required
                maxLength={3}
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-gray-900 uppercase"
                placeholder="CA"
                value={form.country_code}
                onChange={set("country_code")}
              />
            </div>
          </div>

          {/* Instructions livraison */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Instructions de livraison</label>
            <textarea
              rows={2}
              className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-gray-900 resize-none"
              placeholder="Sonner à l'interphone..."
              value={form.delivery_instructions}
              onChange={set("delivery_instructions")}
            />
          </div>

          {/* Actions */}
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm text-gray-600 hover:text-gray-900 rounded-lg hover:bg-gray-100 transition-colors"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={isPending}
              className="px-5 py-2 text-sm font-medium bg-gray-900 text-white rounded-lg hover:bg-gray-700 transition-colors disabled:opacity-50"
            >
              {isPending ? "Enregistrement…" : "Enregistrer"}
            </button>
          </div>
        </form>
      </div>
    </Modal>
  );
}

// ─── Page principale ───────────────────────────────────────────────────────────

export default function AddressesPage() {
  const user = useAuthStore((s) => s.user);
  const qc = useQueryClient();
  const userId = user?.id;

  const [modal, setModal] = useState(null); // null | { mode: "create" | "edit", address?: {} }
  const [deleteId, setDeleteId] = useState(null);
  const [error, setError] = useState(null);

  const { data: addresses = [], isLoading } = useQuery({
    queryKey: ["addresses", userId],
    queryFn: () => userApi.getAddresses(userId),
    enabled: !!userId,
  });

  const invalidate = () => qc.invalidateQueries({ queryKey: ["addresses", userId] });
  const onError = (e) => setError(apiErrorMessage(e, "Une erreur est survenue."));

  const createMut = useMutation({
    mutationFn: (data) => userApi.createAddress({ userId, data }),
    onSuccess: () => { invalidate(); setModal(null); setError(null); },
    onError,
  });

  const updateMut = useMutation({
    mutationFn: ({ addressId, data }) => userApi.updateAddress({ userId, addressId, data }),
    onSuccess: () => { invalidate(); setModal(null); setError(null); },
    onError,
  });

  const deleteMut = useMutation({
    mutationFn: (addressId) => userApi.deleteAddress({ userId, addressId }),
    onSuccess: () => { invalidate(); setDeleteId(null); },
    onError,
  });

  const defaultMut = useMutation({
    mutationFn: (addressId) => userApi.setDefaultAddress({ userId, addressId }),
    onSuccess: invalidate,
    onError,
  });

  const handleSubmit = (form) => {
    if (modal.mode === "create") {
      createMut.mutate(form);
    } else {
      updateMut.mutate({ addressId: modal.address.id, data: form });
    }
  };

  const formatAddress = (a) =>
    [a.number, a.street].filter(Boolean).join(" ") || "—";

  return (
    <div>
      {/* En-tête */}
      <div className="flex items-center justify-between mb-6 gap-3">
        <h2 className="text-lg font-light text-stone-900 tracking-wide">Mes adresses</h2>
        <button
          onClick={() => setModal({ mode: "create" })}
          className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-gray-900 text-white hover:bg-gray-700 transition-colors shrink-0"
        >
          <Plus size={13} />
          <span className="hidden sm:inline">Ajouter une adresse</span>
          <span className="sm:hidden">Ajouter</span>
        </button>
      </div>

      {/* Erreur globale */}
      {error && (
        <p className="mb-4 text-sm text-red-500 bg-red-50 border border-red-100 rounded-lg px-4 py-2">
          {error}
        </p>
      )}

      {/* Chargement */}
      {(!userId || isLoading) && (
        <p className="text-sm text-gray-400">Chargement…</p>
      )}

      {/* État vide */}
      {userId && !isLoading && addresses.length === 0 && (
        <div className="flex flex-col items-center justify-center py-20 text-center border-2 border-dashed border-gray-200 rounded-2xl">
          <MapPin size={36} className="text-gray-300 mb-4" />
          <p className="text-gray-500 font-medium mb-1">Aucune adresse enregistrée</p>
          <p className="text-sm text-gray-400 mb-6">Ajoutez une adresse pour faciliter vos commandes.</p>
          <button
            onClick={() => setModal({ mode: "create" })}
            className="flex items-center gap-2 px-5 py-2.5 text-sm font-medium bg-gray-900 text-white rounded-lg hover:bg-gray-700 transition-colors"
          >
            <Plus size={15} />
            Ajouter une adresse
          </button>
        </div>
      )}

      {/* Cards responsive */}
      {userId && !isLoading && addresses.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {addresses.map((a) => (
            <div
              key={a.id}
              className="border border-gray-100 rounded-xl p-4 bg-white hover:border-gray-300 transition-colors"
            >
              <div className="flex items-start justify-between gap-2 mb-2">
                <div className="flex items-center gap-2 min-w-0">
                  <MapPin size={14} className="text-gray-400 shrink-0 mt-0.5" />
                  <span className="text-sm font-semibold text-gray-900 truncate">
                    {a.label || "Adresse"}
                  </span>
                </div>
                {a.is_default && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-gray-900 text-white shrink-0">
                    <Star size={9} fill="currentColor" /> Défaut
                  </span>
                )}
              </div>

              <p className="text-sm text-gray-600 leading-snug mb-0.5">
                {formatAddress(a)}
              </p>
              <p className="text-sm text-gray-500">
                {a.commune ? `${a.commune}, ` : ""}{[a.postal_code, a.city].filter(Boolean).join(" ")}
                {a.province ? `, ${a.province}` : ""}
              </p>
              {a.country_code && (
                <p className="text-xs text-gray-400 uppercase mt-0.5">{a.country_code}</p>
              )}

              <div className="flex items-center gap-1 mt-3 pt-3 border-t border-gray-50">
                {!a.is_default && (
                  <button
                    onClick={() => defaultMut.mutate(a.id)}
                    disabled={defaultMut.isPending}
                    title="Définir par défaut"
                    className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs text-gray-500 hover:text-gray-900 hover:bg-gray-100 transition-colors"
                  >
                    <Star size={13} /> Définir par défaut
                  </button>
                )}
                <div className="ml-auto flex items-center gap-1">
                  <button
                    onClick={() => setModal({ mode: "edit", address: a })}
                    title="Modifier"
                    className="p-1.5 rounded-lg text-gray-400 hover:text-gray-900 hover:bg-gray-100 transition-colors"
                  >
                    <Pencil size={14} />
                  </button>
                  <button
                    onClick={() => setDeleteId(a.id)}
                    title="Supprimer"
                    className="p-1.5 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal ajout / modification */}
      {modal && (
        <AddressModal
          initial={
            modal.mode === "edit"
              ? {
                  label: modal.address.label ?? "",
                  number: modal.address.number ?? "",
                  street: modal.address.street ?? "",
                  city: modal.address.city ?? "",
                  commune: modal.address.commune ?? "",
                  province: modal.address.province ?? "",
                  postal_code: modal.address.postal_code ?? "",
                  country_code: modal.address.country_code ?? "",
                  delivery_instructions: modal.address.delivery_instructions ?? "",
                }
              : null
          }
          onClose={() => setModal(null)}
          onSubmit={handleSubmit}
          isPending={createMut.isPending || updateMut.isPending}
        />
      )}

      {/* Confirmation suppression */}
      {deleteId && (
        <Modal title="Supprimer l'adresse" onClose={() => setDeleteId(null)} size="sm">
          <div className="p-6 text-center">
            <p className="font-semibold text-gray-900 mb-2">Supprimer cette adresse ?</p>
            <p className="text-sm text-gray-500 mb-6">Cette action est irréversible.</p>
            <div className="flex justify-center gap-3">
              <button
                onClick={() => setDeleteId(null)}
                className="px-4 py-2 text-sm text-gray-600 rounded-lg hover:bg-gray-100 transition-colors"
              >
                Annuler
              </button>
              <button
                onClick={() => deleteMut.mutate(deleteId)}
                disabled={deleteMut.isPending}
                className="px-4 py-2 text-sm font-medium bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors disabled:opacity-50"
              >
                {deleteMut.isPending ? "Suppression…" : "Supprimer"}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
