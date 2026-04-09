import { createBrowserRouter, Navigate } from "react-router-dom";
import { useAuthStore } from "../store/authStore";

import AppLayout from "../layouts/AppLayout";
import AuthLayout from "../layouts/AuthLayout";
import LoginLayout from "../layouts/LoginLayout";
import AccountLayout from "../features/account/layouts/AccountLayout";

import LoginPage from "../features/auth/pages/LoginPage";
import RegisterPage from "../features/auth/pages/RegisterPage";
import WelcomePage from "../pages/WelcomePage";
import HomePage from "../pages/HomePage";
import CategoryPage from "../pages/CategoryPage";
import ShopsPage from "../features/shops/pages/ShopsPage";
import ShopPage from "../features/shops/pages/ShopPage";
import ProductPage from "../features/products/pages/ProductPage";
import CartPage from "../features/cart/pages/CartPage";
import CheckoutPage from "../features/checkout/pages/CheckoutPage";
import OrdersPage from "../features/orders/pages/OrdersPage";
import OrderDetailPage from "../features/orders/pages/OrderDetailPage";
import ProfilePage from "../features/account/pages/ProfilePage";
import AddressesPage from "../features/account/pages/AddressesPage";
import CustomerRegisterPage from "../features/auth/pages/CustomerRegisterPage";

function ProtectedRoute({ children }) {
  const token = useAuthStore((s) => s.token);
  if (!token) return <Navigate to="/login" replace />;
  return children;
}

export const router = createBrowserRouter([
  // Login — avec header
  {
    element: <LoginLayout />,
    children: [
      { path: "/login", element: <LoginPage /> },
    ],
  },

  // Register — sans header (page gère son propre fond)
  {
    element: <AuthLayout />,
    children: [
      { path: "/register", element: <RegisterPage /> },
      { path: "/register/customer", element: <CustomerRegisterPage /> },
    ],
  },

  // Routes publiques (avec header)
  {
    element: <AppLayout />,
    children: [
      { path: "/", element: <HomePage /> },
      {
        path: "/welcome",
        element: (
          <ProtectedRoute>
            <WelcomePage />
          </ProtectedRoute>
        ),
      },
      { path: "/shops", element: <ShopsPage /> },
      { path: "/categories/:slug", element: <CategoryPage /> },
      { path: "/shops/:shopSlug", element: <ShopPage /> },
      { path: "/shops/:shopSlug/:productId", element: <ProductPage /> },
      { path: "/cart", element: <CartPage /> },

      // Routes protégées
      {
        path: "/checkout",
        element: (
          <ProtectedRoute>
            <CheckoutPage />
          </ProtectedRoute>
        ),
      },
      {
        path: "/account",
        element: (
          <ProtectedRoute>
            <AccountLayout />
          </ProtectedRoute>
        ),
        children: [
          { index: true, element: <Navigate to="/account/profile" replace /> },
          { path: "profile", element: <ProfilePage /> },
          { path: "addresses", element: <AddressesPage /> },
          { path: "orders", element: <OrdersPage /> },
          { path: "orders/:id", element: <OrderDetailPage /> },
        ],
      },
    ],
  },
]);
