import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Star } from "lucide-react";
import { toast } from "sonner";
import Modal from "../../components/ui/Modal";
import { reviewApi } from "../../lib/api/review.api";
import { useAuthStore } from "../../store/authStore";
import { cn } from "../../utils/cn";
import { apiErrorMessage } from "../../utils/apiErrors";

const LABELS = ["", "Décevant", "Moyen", "Correct", "Très bien", "Excellent"];

// « Amara Diallo » → « Amara D. »
export function displayName(user) {
  const first = user?.first_name?.trim();
  const lastInitial = user?.last_name?.trim()?.[0];
  if (!first) return "Client vérifié";
  return lastInitial ? `${first} ${lastInitial.toUpperCase()}.` : first;
}

export function StarInput({ value, onChange }) {
  const [hover, setHover] = useState(0);
  const shown = hover || value;
  return (
    <div className="flex items-center gap-3">
      <div className="flex gap-1" onMouseLeave={() => setHover(0)} role="radiogroup" aria-label="Note">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={value === n}
            aria-label={`${n} étoile${n > 1 ? "s" : ""}`}
            onMouseEnter={() => setHover(n)}
            onClick={() => onChange(n)}
            className="p-0.5"
          >
            <Star
              size={28}
              strokeWidth={1.5}
              className={cn("transition-colors", n <= shown ? "fill-amber-400 text-amber-400" : "fill-stone-100 text-stone-300")}
            />
          </button>
        ))}
      </div>
      <span className="text-xs text-stone-500 min-w-[70px]">{LABELS[shown]}</span>
    </div>
  );
}

export default function ReviewModal({ product, onClose }) {
  const user = useAuthStore((s) => s.user);
  const queryClient = useQueryClient();
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");

  const { data: mine, isLoading } = useQuery({
    queryKey: ["my-review", product.id],
    queryFn: () => reviewApi.mine(product.id),
  });

  useEffect(() => {
    if (mine?.review) {
      setRating(mine.review.rating);
      setComment(mine.review.comment ?? "");
    }
  }, [mine]);

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["my-review", product.id] });
    queryClient.invalidateQueries({ queryKey: ["reviews", product.id] });
    queryClient.invalidateQueries({ queryKey: ["product", product.id] });
  };

  const save = useMutation({
    mutationFn: () => reviewApi.save(product.id, { rating, comment, author_name: displayName(user) }),
    onSuccess: () => { refresh(); toast.success("Merci pour votre avis !"); onClose(); },
    onError: (e) => toast.error(apiErrorMessage(e, "Votre avis n'a pas pu être enregistré.")),
  });

  const remove = useMutation({
    mutationFn: () => reviewApi.remove(product.id),
    onSuccess: () => { refresh(); toast.success("Avis supprimé"); onClose(); },
  });

  return (
    <Modal title={mine?.review ? "Modifier mon avis" : "Donner mon avis"} onClose={onClose} size="md" showClose>
      <div className="p-6 sm:p-8">
      <p className="text-[11px] tracking-[0.3em] uppercase text-accent-500 mb-2">
        {mine?.review ? "Modifier mon avis" : "Donner mon avis"}
      </p>
      <h2 className="text-xl font-serif font-light text-stone-900 mb-6 pr-6">{product.title}</h2>

      {isLoading ? (
        <div className="py-10 flex justify-center"><Loader2 className="animate-spin text-stone-400" size={20} /></div>
      ) : !mine?.can_review ? (
        <p className="text-sm text-stone-500 py-4">
          Vous pourrez noter ce produit une fois votre commande livrée.
        </p>
      ) : (
        <form
          onSubmit={(e) => { e.preventDefault(); if (rating) save.mutate(); }}
          className="space-y-5"
        >
          <StarInput value={rating} onChange={setRating} />
          <div>
            <label htmlFor="review-comment" className="block text-xs text-stone-500 mb-1.5">
              Votre commentaire (facultatif)
            </label>
            <textarea
              id="review-comment"
              rows={4}
              maxLength={2000}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Qualité, taille, livraison… ce qui aidera les autres clients."
              className="w-full border border-stone-200 px-3 py-2.5 text-sm text-stone-900 focus:outline-none focus:border-stone-900 resize-none"
            />
          </div>
          <p className="text-[11px] text-stone-400">Publié sous le nom « {displayName(user)} ».</p>
          <div className="flex items-center justify-between gap-3">
            {mine?.review ? (
              <button
                type="button"
                onClick={() => remove.mutate()}
                disabled={remove.isPending}
                className="text-xs text-red-600 hover:underline disabled:opacity-50"
              >
                Supprimer mon avis
              </button>
            ) : <span />}
            <button
              type="submit"
              disabled={!rating || save.isPending}
              className="inline-flex items-center gap-2 bg-accent-500 text-white px-6 py-3 text-xs font-medium tracking-[0.18em] uppercase hover:bg-accent-600 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {save.isPending && <Loader2 size={13} className="animate-spin" />}
              Publier
            </button>
          </div>
        </form>
      )}
      </div>
    </Modal>
  );
}
