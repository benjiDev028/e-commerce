import { Check } from "lucide-react";
import { cn } from "../../utils/cn";

/**
 * Stepper — indicateur de progression multi-étapes.
 *
 * Usage :
 *   const STEPS = ["Informations", "Paiement", "Confirmation"];
 *   <Stepper steps={STEPS} current={1} />
 *
 * Props :
 *   steps   — tableau de labels (strings)
 *   current — index de l'étape active (0-based)
 *   onStepClick — (index) => void : rend cliquables les étapes déjà faites (retour)
 */
export default function Stepper({ steps, current, onStepClick }) {
  return (
    <nav aria-label="Étapes" className="w-full">
      <ol className="flex items-center">
        {steps.map((label, i) => {
          const done   = i < current;
          const active = i === current;
          const last   = i === steps.length - 1;
          const clickable = done && !!onStepClick;
          const Circle = clickable ? "button" : "div";

          return (
            <li key={i} className={cn("flex items-center", !last && "flex-1")}>
              {/* Cercle */}
              <Circle
                {...(clickable ? { type: "button", onClick: () => onStepClick(i), "aria-label": `Revenir à l'étape ${label}` } : {})}
                className={cn("flex flex-col items-center gap-1.5 shrink-0", clickable && "group cursor-pointer")}
              >
                <div
                  className={cn(
                    "w-7 h-7 flex items-center justify-center text-xs font-medium border-2 transition-colors",
                    done   && "bg-accent-500 border-accent-500 text-white",
                    clickable && "group-hover:bg-accent-600",
                    active && "bg-white border-accent-500 text-accent-600",
                    !done && !active && "bg-white border-stone-200 text-stone-400"
                  )}
                  aria-current={active ? "step" : undefined}
                >
                  {done ? (
                    <Check size={13} strokeWidth={2.5} />
                  ) : (
                    <span>{i + 1}</span>
                  )}
                </div>
                <span
                  className={cn(
                    "text-[10px] font-medium whitespace-nowrap",
                    active ? "text-accent-600" : done ? "text-stone-600" : "text-stone-400",
                    clickable && "group-hover:underline underline-offset-2"
                  )}
                >
                  {label}
                </span>
              </Circle>

              {/* Connecteur */}
              {!last && (
                <div
                  className={cn(
                    "flex-1 h-[1px] mx-2 mb-4 transition-colors",
                    done ? "bg-accent-500" : "bg-stone-200"
                  )}
                />
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
