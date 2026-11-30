import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { cartApi } from "../lib/api/cart.api";
import { useCartStore } from "../store/cartStore";
import { getErrorMessage } from "../lib/api/client";

export function useCartQuery() {
  return useQuery({
    queryKey: ["cart"],
    queryFn: cartApi.getActiveCart,
    retry: false,
  });
}

export function useAddToCart() {
  const queryClient = useQueryClient();
  const { setCartToken } = useCartStore();

  return useMutation({
    mutationFn: async ({ product_id, qty, selected_attributes, variant_id }) => {
      const cart = await cartApi.createOrGetCart();
      if (cart.cart_token) {
        localStorage.setItem("cart_token", cart.cart_token);
        setCartToken(cart.cart_token);
      }
      return cartApi.addItem({ product_id, qty, selected_attributes, variant_id });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["cart"] });
    },
    onError: (err) => {
      toast.error(getErrorMessage(err));
    },
  });
}

export function useRemoveCartItem() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (itemId) => cartApi.removeItem(itemId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["cart"] });
    },
  });
}

export function useUpdateCartItemQty() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ itemId, qty }) => cartApi.updateItemQty(itemId, qty),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["cart"] });
    },
    onError: (err) => {
      // Invalider le panier pour que les stocks soient rafraîchis (état "Rupture")
      queryClient.invalidateQueries({ queryKey: ["cart"] });
      toast.error(getErrorMessage(err));
    },
  });
}

export function useCartCount() {
  const { data, isError } = useCartQuery();
  if (isError || !data?.tenants) return 0;
  return data.tenants.flatMap((t) => t.items).reduce((acc, i) => acc + i.qty, 0);
}
