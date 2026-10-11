import { Star } from "lucide-react";
import { cn } from "../../utils/cn";

export default function RatingStars({ rating = 0, count = 0, showCount = true, className }) {
  const filled = Math.round(rating);
  return (
    <div className={cn("flex items-center gap-1", className)}>
      {[1, 2, 3, 4, 5].map((star) => (
        <Star
          key={star}
          size={12}
          strokeWidth={1.5}
          className={
            star <= filled
              ? "fill-amber-400 text-amber-400"
              : "fill-stone-200 text-stone-200"
          }
        />
      ))}
      {showCount && (
        <span className="text-[11px] text-stone-400 ml-1">
          {count > 0 ? `${count} avis` : "Aucun avis"}
        </span>
      )}
    </div>
  );
}
