import { useParams } from "react-router-dom";

export default function ShopPage() {
  const { shopSlug } = useParams();

  return (
    <div className="max-w-6xl mx-auto px-6 py-16">
      {/* En-tête boutique */}
      <div className="flex items-center gap-6 mb-12">
        <div className="w-20 h-20 rounded-2xl bg-gray-100" />
        <div>
          <h1 className="text-3xl font-semibold text-gray-900">{shopSlug}</h1>
          <p className="text-gray-500 mt-1">Description de la boutique — à venir.</p>
        </div>
      </div>

      {/* Produits */}
      <h2 className="text-xl font-medium text-gray-900 mb-6">Produits</h2>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-5">
        {Array.from({ length: 8 }).map((_, i) => (
          <div
            key={i}
            className="group rounded-2xl overflow-hidden cursor-pointer"
          >
            <div className="aspect-square bg-gray-50 rounded-2xl group-hover:bg-gray-100 transition-colors" />
            <div className="mt-3 px-1">
              <div className="h-4 w-3/4 bg-gray-100 rounded mb-1" />
              <div className="h-4 w-1/3 bg-gray-50 rounded" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
