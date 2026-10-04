import { useState } from "react";
import { toast } from "sonner";
import { Download, FileSpreadsheet, FileText } from "lucide-react";
import { saveBlob } from "../../lib/api/export.api";
import { cn } from "../../utils/cn";

const PRESETS = [
  { key: "month", label: "Ce mois" },
  { key: "last_month", label: "Mois dernier" },
  { key: "year", label: "Cette année" },
  { key: "all", label: "Tout" },
];

const iso = (d) => d.toISOString().slice(0, 10);

function presetRange(key) {
  const now = new Date();
  if (key === "month") return { from: iso(new Date(now.getFullYear(), now.getMonth(), 1)), to: iso(now) };
  if (key === "last_month") {
    return {
      from: iso(new Date(now.getFullYear(), now.getMonth() - 1, 1)),
      to: iso(new Date(now.getFullYear(), now.getMonth(), 0)),
    };
  }
  if (key === "year") return { from: iso(new Date(now.getFullYear(), 0, 1)), to: iso(now) };
  return { from: "", to: "" };
}

/**
 * Panneau d'export : période + format, puis un bouton par jeu de données.
 * datasets : [{ key, label, description, periodic?: bool, download: ({format, from, to}) => Promise<Blob>, filename }]
 */
export default function ExportPanel({ title = "Exports", subtitle, datasets }) {
  const [preset, setPreset] = useState("month");
  const [range, setRange] = useState(() => presetRange("month"));
  const [format, setFormat] = useState("xlsx");
  const [busy, setBusy] = useState(null);

  const choosePreset = (key) => {
    setPreset(key);
    setRange(presetRange(key));
  };

  const download = async (ds) => {
    setBusy(ds.key);
    try {
      const params = { format, ...(ds.periodic === false ? { from: "", to: "" } : range) };
      const data = await ds.download(params);
      const span = ds.periodic === false ? iso(new Date()) : `${range.from || "debut"}_${range.to || iso(new Date())}`;
      saveBlob(data, `zariha-${ds.filename ?? ds.key}-${span}.${format}`);
    } catch {
      toast.error("Export impossible, réessayez.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="bg-white border border-stone-100">
      <div className="px-6 py-4 border-b border-stone-100">
        <h2 className="text-sm font-medium text-stone-900">{title}</h2>
        {subtitle && <p className="text-xs text-stone-400 mt-0.5">{subtitle}</p>}
      </div>

      <div className="px-6 py-4 flex flex-wrap items-end gap-4 border-b border-stone-50">
        <div className="flex flex-wrap gap-1.5">
          {PRESETS.map((p) => (
            <button
              key={p.key}
              onClick={() => choosePreset(p.key)}
              className={cn(
                "text-xs px-3 py-1.5 border transition-colors",
                preset === p.key ? "bg-stone-900 text-white border-stone-900" : "border-stone-200 text-stone-600 hover:border-stone-400"
              )}
            >
              {p.label}
            </button>
          ))}
        </div>
        <label className="flex flex-col gap-1 text-[10px] uppercase tracking-wide text-stone-400">
          Du
          <input type="date" value={range.from} max={range.to || undefined}
            onChange={(e) => { setPreset("custom"); setRange((r) => ({ ...r, from: e.target.value })); }}
            className="border border-stone-200 px-2 py-1.5 text-xs text-stone-900 normal-case tracking-normal" />
        </label>
        <label className="flex flex-col gap-1 text-[10px] uppercase tracking-wide text-stone-400">
          Au
          <input type="date" value={range.to} min={range.from || undefined}
            onChange={(e) => { setPreset("custom"); setRange((r) => ({ ...r, to: e.target.value })); }}
            className="border border-stone-200 px-2 py-1.5 text-xs text-stone-900 normal-case tracking-normal" />
        </label>
        <div className="flex border border-stone-200 ml-auto">
          {[
            { key: "xlsx", label: "Excel", Icon: FileSpreadsheet },
            { key: "csv", label: "CSV", Icon: FileText },
          ].map(({ key, label, Icon }) => (
            <button
              key={key}
              onClick={() => setFormat(key)}
              className={cn("flex items-center gap-1.5 text-xs px-3 py-1.5",
                format === key ? "bg-stone-900 text-white" : "text-stone-600 hover:bg-stone-50")}
            >
              <Icon size={12} strokeWidth={1.5} /> {label}
            </button>
          ))}
        </div>
      </div>

      <ul className="divide-y divide-stone-50">
        {datasets.map((ds) => (
          <li key={ds.key} className="px-6 py-3.5 flex items-center justify-between gap-4">
            <div>
              <p className="text-sm text-stone-900">{ds.label}</p>
              <p className="text-xs text-stone-400">
                {ds.description}{ds.periodic === false ? " · état actuel, sans période" : ""}
              </p>
            </div>
            <button
              onClick={() => download(ds)}
              disabled={busy !== null}
              className="flex items-center gap-1.5 text-xs border border-stone-200 px-3 py-1.5 text-stone-700 hover:bg-stone-50 disabled:opacity-40 shrink-0"
            >
              <Download size={12} strokeWidth={1.5} />
              {busy === ds.key ? "Préparation…" : "Télécharger"}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
