import { useParams } from "react-router-dom";
import { Button } from "../../../components/ui/Button";
import { useCartStore } from "../../../store/cartStore";

export default function ProductPage() {
  const { shopSlug, productId } = useParams();
  const addItem = useCartStore((s) => s.addItem);

  return (
    <div className="max-w-5xl mx-auto px-6 py-16">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-16">
        {/* Image */}
        <div className="aspect-square bg-gray-50 rounded-3xl" />

        {/* Infos */}
        <div className="flex flex-col justify-center">
          <p className="text-sm text-gray-400 uppercase tracking-widest mb-3">
            {shopSlug}
          </p>
          <h1 className="text-4xl font-semibold text-gray-900 leading-tight mb-4">
            Nom du produit
          </h1>
          <p className="text-3xl font-medium text-gray-900 mb-6">29,99 €</p>
          <p className="text-gray-500 leading-relaxed mb-8">
            Description détaillée du produit — à connecter à l'API.
          </p>

          <Button
            size="lg"
            className="w-full"
            onClick={() => addItem({ id: productId, price: 29.99 }, shopSlug)}
          >
            Ajouter au panier
          </Button>
        </div>
      </div>
    </div>
  );
}
