import { Ruler } from "lucide-react";
import Modal from "./Modal";
import { cn } from "../../utils/cn";

// Modèles de départ (mesures du corps, standards européens) que l'admin ajuste.
export const SIZE_GUIDE_TEMPLATES = [
  {
    key: "tops",
    label: "Hauts (t-shirts, pulls, vestes)",
    guide: {
      unit: "cm",
      columns: ["Taille", "Tour de poitrine", "Tour de taille", "Tour de hanches"],
      rows: [
        ["XS", "80-84", "64-68", "86-90"],
        ["S", "88-92", "72-76", "94-98"],
        ["M", "96-100", "80-84", "102-106"],
        ["L", "104-108", "88-92", "110-114"],
        ["XL", "112-116", "96-100", "118-122"],
        ["XXL", "120-124", "104-108", "126-130"],
      ],
      notes:
        "Mesures du corps, en centimètres. Tour de poitrine : sous les bras, à l'endroit le plus large. " +
        "Tour de taille : au niveau du nombril. Entre deux tailles, choisissez la plus grande.",
    },
  },
  {
    key: "bottoms",
    label: "Bas (pantalons, jupes, shorts)",
    guide: {
      unit: "cm",
      columns: ["Taille", "Tour de taille", "Tour de hanches", "Entrejambe"],
      rows: [
        ["XS", "62-66", "86-90", "78"],
        ["S", "68-72", "92-96", "79"],
        ["M", "76-80", "98-102", "80"],
        ["L", "84-88", "104-108", "81"],
        ["XL", "92-96", "110-114", "82"],
        ["XXL", "100-104", "116-120", "83"],
      ],
      notes:
        "Mesures du corps, en centimètres. Tour de hanches : à l'endroit le plus large du bassin. " +
        "Entrejambe : de l'entrejambe jusqu'au sol, pieds nus.",
    },
  },
  {
    key: "shoes",
    label: "Chaussures (pointures)",
    guide: {
      unit: "EU",
      columns: ["Pointure EU", "Longueur du pied (cm)", "US", "UK"],
      rows: [
        ["38", "24", "6", "5"],
        ["39", "24,7", "6,5", "5,5"],
        ["40", "25,3", "7", "6"],
        ["41", "26", "8", "7"],
        ["42", "26,7", "8,5", "7,5"],
        ["43", "27,3", "9,5", "8,5"],
        ["44", "28", "10", "9"],
        ["45", "28,7", "11", "10"],
      ],
      notes:
        "Posez le pied à plat sur une feuille, talon contre le mur, et mesurez jusqu'au bout du plus long orteil. " +
        "Mesurez en fin de journée ; entre deux pointures, prenez la plus grande.",
    },
  },
];

const UNIT_LABEL = { cm: "en centimètres", in: "en pouces", EU: "pointures européennes", US: "tailles US", UK: "tailles UK", "—": "" };

/** Tableau du guide ; `highlight` met en avant la ligne de la taille choisie. */
export function SizeGuideTable({ guide, highlight }) {
  if (!guide?.columns?.length) return null;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm border-collapse">
        <thead>
          <tr className="bg-stone-900 text-white">
            {guide.columns.map((c) => (
              <th key={c} className="text-left text-[11px] font-medium tracking-wide px-3 py-2.5 whitespace-nowrap">{c}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {guide.rows.map((row) => {
            const active = highlight && row[0] === highlight;
            return (
              <tr key={row[0]} className={cn("border-b border-stone-100", active ? "bg-accent-50" : "even:bg-stone-50/60")}>
                {row.map((cell, i) => (
                  <td key={i} className={cn("px-3 py-2 whitespace-nowrap", i === 0 ? "font-medium text-stone-900" : "text-stone-600",
                    active && "text-stone-900")}>
                    {cell || "—"}
                    {active && i === 0 && <span className="ml-2 text-[10px] text-accent-600">sélectionnée</span>}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** Lien + fenêtre « Guide des tailles » de la fiche produit. */
export function SizeGuideModal({ guide, highlight, onClose }) {
  return (
    <Modal title="Guide des tailles" onClose={onClose} size="lg">
      <div className="p-6 flex flex-col gap-4">
        <div className="flex items-center gap-2">
          <Ruler size={16} strokeWidth={1.5} className="text-accent-500" />
          <h3 className="text-base font-medium text-stone-900">Guide des tailles</h3>
          {UNIT_LABEL[guide.unit] && <span className="text-xs text-stone-400">· {UNIT_LABEL[guide.unit]}</span>}
        </div>
        <SizeGuideTable guide={guide} highlight={highlight} />
        {guide.notes && (
          <div className="bg-stone-50 border border-stone-100 px-4 py-3">
            <p className="text-[11px] uppercase tracking-wide text-stone-400 mb-1">Comment mesurer</p>
            <p className="text-sm text-stone-600 leading-relaxed">{guide.notes}</p>
          </div>
        )}
      </div>
    </Modal>
  );
}
