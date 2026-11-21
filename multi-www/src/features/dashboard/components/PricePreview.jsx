import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { feeApi } from "../../../lib/api/fee.api";
import { formatPrice } from "../../../utils/formatPrice";

const pct = (v) => `${Number(v).toLocaleString("fr-FR", { maximumFractionDigits: 2 })} %`;

/** « Votre prix → prix affiché au client → vous recevez » (calcul fait par le serveur). */
export default function PricePreview({ price }) {
  const [debounced, setDebounced] = useState(price);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(price), 400);
    return () => clearTimeout(t);
  }, [price]);

  const value = Number(debounced);
  const valid = Number.isFinite(value) && value > 0 && value <= 1_000_000;
  const { data, isError } = useQuery({
    queryKey: ["fee-preview", valid ? value.toFixed(2) : null],
    queryFn: () => feeApi.preview(value.toFixed(2)),
    enabled: valid,
    staleTime: 30_000,
  });

  if (!valid || isError || !data) return null;
  const n = (v) => formatPrice(Number(v), "USD");
  return (
    <div className="col-span-2 border border-stone-100 bg-stone-50 px-4 py-3 text-xs text-stone-600 flex flex-col gap-1.5">
      <div className="flex justify-between">
        <span>Prix affiché au client</span>
        <strong className="text-stone-900">{n(data.client_price)}</strong>
      </div>
      <div className="flex justify-between text-stone-400">
        <span>
          dont frais de service payés par le client (paiement {pct(data.maishapay_pct)}
          {Number(data.zariha_pct) > 0 ? ` + Zariha ${pct(data.zariha_pct)}` : ""})
        </span>
        <span>{n(data.service_fee)}</span>
      </div>
      {Number(data.commission_pct) > 0 && (
        <div className="flex justify-between text-stone-400">
          <span>Commission Zariha ({pct(data.commission_pct)} de votre prix)</span>
          <span>− {n(data.commission_amount)}</span>
        </div>
      )}
      <div className="flex justify-between border-t border-stone-200 pt-1.5">
        <span>Vous recevez</span>
        <strong className="text-stone-900">{n(data.seller_receives)}</strong>
      </div>
    </div>
  );
}
