import { useParams } from "react-router-dom";

export default function OrderDetailPage() {
  const { id } = useParams();
  return (
    <div className="max-w-3xl mx-auto px-6 py-16">
      <h1 className="text-3xl font-semibold text-gray-900 mb-2">Commande #{id}</h1>
      <p className="text-gray-500">Détail et suivi de commande — à implémenter.</p>
    </div>
  );
}
