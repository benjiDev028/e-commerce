import { useEffect, useState } from "react";
import { refundApi } from "../../../lib/api/refund.api";

/** Photos d'une réclamation (stockage privé : chargées avec le jeton de connexion). */
export default function RefundPhotos({ refundId, count }) {
  const [urls, setUrls] = useState([]);

  useEffect(() => {
    if (!count) return undefined;
    let alive = true;
    const created = [];
    Promise.all(
      Array.from({ length: count }, (_, i) => refundApi.photoUrl(refundId, i).catch(() => null))
    ).then((list) => {
      list.forEach((u) => u && created.push(u));
      if (alive) setUrls(list.filter(Boolean));
    });
    return () => {
      alive = false;
      created.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [refundId, count]);

  if (!count) return <p className="text-xs text-stone-400">Aucune photo.</p>;
  if (urls.length === 0) return <p className="text-xs text-stone-400">Chargement des photos…</p>;

  return (
    <div className="flex flex-wrap gap-2">
      {urls.map((u, i) => (
        <a key={u} href={u} target="_blank" rel="noreferrer" className="block w-24 h-24 bg-stone-100 overflow-hidden">
          <img src={u} alt={`Pièce jointe ${i + 1} de la réclamation`} className="w-full h-full object-cover" />
        </a>
      ))}
    </div>
  );
}
