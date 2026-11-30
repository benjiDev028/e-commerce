import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { BadgeCheck, EyeOff, Loader2 } from "lucide-react";
import { toast } from "sonner";
import RatingStars from "../../components/ui/RatingStars";
import { reviewApi } from "../../lib/api/review.api";
import { useAuthStore } from "../../store/authStore";

const PAGE = 5;
const fmtDate = (d) => new Date(d).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });

// Avis clients d'un produit (acheteurs livrés uniquement) — rien tant qu'il n'y en a pas
export default function ProductReviews({ productId }) {
  const isAdmin = useAuthStore((s) => s.user?.role === "admin");
  const queryClient = useQueryClient();

  const query = useInfiniteQuery({
    queryKey: ["reviews", productId],
    queryFn: ({ pageParam }) => reviewApi.list(productId, { page: pageParam, limit: PAGE }),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.page * last.limit < last.total ? last.page + 1 : undefined),
    staleTime: 1000 * 60 * 2,
  });

  const hide = useMutation({
    mutationFn: (reviewId) => reviewApi.setHidden(reviewId, true),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["reviews", productId] });
      queryClient.invalidateQueries({ queryKey: ["product", productId] });
      toast.success("Avis masqué");
    },
  });

  const first = query.data?.pages?.[0];
  if (!first || first.review_count === 0) return null;

  const reviews = query.data.pages.flatMap((p) => p.data);
  const avg = Number(first.rating_avg);

  return (
    <section id="avis" className="scroll-mt-32">
      <p className="text-[11px] tracking-[0.3em] uppercase text-accent-500 mb-2">Avis clients</p>
      <h2 className="text-3xl sm:text-4xl font-serif font-light text-stone-900 mb-10">Ce qu'en pensent les acheteurs</h2>

      <div className="grid md:grid-cols-[260px_1fr] gap-10 md:gap-16">
        {/* Synthèse */}
        <div>
          <p className="text-5xl font-serif font-light text-stone-900">{avg.toLocaleString("fr-FR", { maximumFractionDigits: 1 })}<span className="text-xl text-stone-400">/5</span></p>
          <RatingStars rating={avg} count={first.review_count} className="mt-2" />
          <div className="mt-6 space-y-1.5">
            {["5", "4", "3", "2", "1"].map((n) => {
              const count = first.distribution[n] ?? 0;
              return (
                <div key={n} className="flex items-center gap-2 text-[11px] text-stone-500">
                  <span className="w-3">{n}</span>
                  <div className="flex-1 h-1.5 bg-stone-100 rounded-full overflow-hidden">
                    <div className="h-full bg-amber-400 rounded-full" style={{ width: `${(count / first.review_count) * 100}%` }} />
                  </div>
                  <span className="w-6 text-right">{count}</span>
                </div>
              );
            })}
          </div>
          <p className="mt-6 text-[11px] text-stone-400 flex items-center gap-1.5">
            <BadgeCheck size={13} className="text-green-600" /> Uniquement des clients ayant reçu ce produit
          </p>
        </div>

        {/* Liste */}
        <div className="divide-y divide-stone-100 border-t border-stone-100">
          {reviews.map((r) => (
            <article key={r.id} className="py-6">
              <div className="flex items-center justify-between gap-3">
                <RatingStars rating={r.rating} showCount={false} />
                {isAdmin && (
                  <button
                    onClick={() => hide.mutate(r.id)}
                    className="inline-flex items-center gap-1 text-[11px] text-stone-400 hover:text-red-600"
                  >
                    <EyeOff size={12} /> Masquer
                  </button>
                )}
              </div>
              {r.comment && <p className="text-sm text-stone-700 leading-relaxed mt-3 whitespace-pre-line">{r.comment}</p>}
              <p className="text-[11px] text-stone-400 mt-3">
                {r.author_name} · {fmtDate(r.created_at)}
                {r.updated_at !== r.created_at && " · modifié"}
              </p>
            </article>
          ))}
          {query.hasNextPage && (
            <div className="pt-6">
              <button
                onClick={() => query.fetchNextPage()}
                disabled={query.isFetchingNextPage}
                className="inline-flex items-center gap-2 border border-stone-900 text-stone-900 px-6 py-2.5 text-xs font-medium tracking-[0.18em] uppercase rounded-full hover:bg-stone-900 hover:text-white transition-colors disabled:opacity-60"
              >
                {query.isFetchingNextPage && <Loader2 size={13} className="animate-spin" />}
                Plus d'avis
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
