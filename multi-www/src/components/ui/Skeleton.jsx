import { cn } from "../../utils/cn";

/** Barre de squelette animée */
export function SkeletonBar({ className }) {
  return <div className={cn("bg-stone-100 animate-pulse", className)} />;
}

/** Ligne de tableau squelette — occupe toutes les colonnes */
export function TableRowSkeleton({ cols = 5 }) {
  return (
    <tr>
      {Array.from({ length: cols }).map((_, i) => (
        <td key={i} className="px-5 py-4">
          <SkeletonBar className={cn("h-3.5", i === 0 ? "w-3/4" : "w-full")} />
        </td>
      ))}
    </tr>
  );
}

/** N lignes de tableau squelette */
export function TableSkeleton({ rows = 5, cols = 5 }) {
  return (
    <>
      {Array.from({ length: rows }).map((_, i) => (
        <TableRowSkeleton key={i} cols={cols} />
      ))}
    </>
  );
}

/** Card KPI squelette */
export function KpiCardSkeleton() {
  return (
    <div className="bg-white border border-stone-100 p-5 flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <SkeletonBar className="h-2.5 w-28" />
        <SkeletonBar className="h-7 w-7" />
      </div>
      <SkeletonBar className="h-7 w-24" />
      <SkeletonBar className="h-2.5 w-20" />
    </div>
  );
}

/** Bloc de texte générique squelette */
export function TextSkeleton({ lines = 3, className }) {
  return (
    <div className={cn("space-y-2", className)}>
      {Array.from({ length: lines }).map((_, i) => (
        <SkeletonBar
          key={i}
          className={cn("h-3", i === lines - 1 ? "w-2/3" : "w-full")}
        />
      ))}
    </div>
  );
}
