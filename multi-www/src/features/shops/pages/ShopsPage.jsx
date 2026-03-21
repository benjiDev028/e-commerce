export default function ShopsPage() {
  return (
    <div className="max-w-6xl mx-auto px-6 py-16">
      <h1 className="text-4xl font-semibold text-gray-900 mb-2">Toutes les boutiques</h1>
      <p className="text-gray-500 mb-12">Explorez notre sélection de vendeurs</p>

      {/* Filtres */}
      <div className="flex gap-3 mb-10 overflow-x-auto pb-2">
        {["Tous", "Mode", "Maison", "Électronique", "Beauté", "Sport"].map((f) => (
          <button
            key={f}
            className="shrink-0 px-5 py-2 rounded-full text-sm font-medium bg-gray-100 text-gray-600 hover:bg-gray-900 hover:text-white transition-colors"
          >
            {f}
          </button>
        ))}
      </div>

      {/* Grille placeholder */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-6">
        {Array.from({ length: 6 }).map((_, i) => (
          <div
            key={i}
            className="rounded-2xl border border-gray-100 bg-white overflow-hidden hover:shadow-md transition-shadow cursor-pointer"
          >
            <div className="h-44 bg-gray-50" />
            <div className="p-5 flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-gray-100 shrink-0" />
              <div>
                <div className="h-4 w-28 bg-gray-100 rounded mb-1" />
                <div className="h-3 w-20 bg-gray-50 rounded" />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
