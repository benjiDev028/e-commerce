/** Pastille rouge du menu latéral (nombre de choses à traiter). */
export default function NavBadge({ count }) {
  if (!count) return null;
  return (
    <span className="ml-auto min-w-[18px] h-[18px] bg-red-500 text-white text-[9px] font-bold flex items-center justify-center rounded-full px-1">
      {count > 99 ? "99+" : count}
    </span>
  );
}
