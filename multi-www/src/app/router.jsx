import { createBrowserRouter, Navigate } from "react-router-dom";
import { useAuthStore } from "../store/authStore";

import AppLayout from "../layouts/AppLayout";
import AuthLayout from "../layouts/AuthLayout";
import LoginLayout from "../layouts/LoginLayout";
import AccountLayout from "../features/account/layouts/AccountLayout";
import DashboardLayout from "../features/dashboard/layouts/DashboardLayout";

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
<<<<<<< HEAD
=======
=======
import BecomeSellerPage from "../features/account/pages/BecomeSellerPage";
import OnboardingPage from "../features/onboarding/pages/OnboardingPage";
>>>>>>> 3c3546ec (fastest www)

import DashboardHomePage from "../features/dashboard/pages/DashboardHomePage";
import DashboardSettingsPage from "../features/dashboard/pages/DashboardSettingsPage";
import DashboardProductsPage from "../features/dashboard/pages/DashboardProductsPage";
import DashboardProductFormPage from "../features/dashboard/pages/DashboardProductFormPage";
import DashboardOrdersPage from "../features/dashboard/pages/DashboardOrdersPage";
import DashboardOrderDetailPage from "../features/dashboard/pages/DashboardOrderDetailPage";
import DashboardFinancesPage from "../features/dashboard/pages/DashboardFinancesPage";
import DashboardRefundsPage from "../features/dashboard/pages/DashboardRefundsPage";
import DashboardNotificationsPage from "../features/dashboard/pages/DashboardNotificationsPage";
import DashboardProfilePage from "../features/dashboard/pages/DashboardProfilePage";

// ─── Guards ───────────────────────────────────────────────────────────────────

function ProtectedRoute({ children }) {
  const token = useAuthStore((s) => s.token);
  if (!token) return <Navigate to="/login" replace />;
  return children;
}

function CustomerOnlyRoute({ children }) {
  const { token, user } = useAuthStore();
  if (!token) return <Navigate to="/login" replace />;
  if (user && user.role !== "customer") return <Navigate to="/" replace />;
  return children;
}

function OwnerOnlyRoute({ children }) {
  const { token, user } = useAuthStore();
  if (!token) return <Navigate to="/login" replace />;
  if (user && user.role !== "owner") return <Navigate to="/" replace />;
  return children;
}

// ─── Router ───────────────────────────────────────────────────────────────────

export const router = createBrowserRouter([
  // Login — avec header
  {
    element: <LoginLayout />,
    children: [
      { path: "/login", element: <LoginPage /> },
    ],
  },

  // Register — sans header
  {
    element: <AuthLayout />,
    children: [
      { path: "/register", element: <RegisterPage /> },
      { path: "/register/customer", element: <CustomerRegisterPage /> },
    ],
  },

  // Onboarding owner — page full-screen hors AppLayout
  {
    path: "/onboarding",
    element: (
      <OwnerOnlyRoute>
        <OnboardingPage />
      </OwnerOnlyRoute>
    ),
  },

  // Dashboard owner — hors AppLayout
  {
    path: "/dashboard",
    element: (
      <OwnerOnlyRoute>
        <DashboardLayout />
      </OwnerOnlyRoute>
    ),
    children: [
      { index: true,                                element: <DashboardHomePage /> },
      { path: "settings",                           element: <DashboardSettingsPage /> },
      { path: "catalog/products",                   element: <DashboardProductsPage /> },
      { path: "catalog/products/new",               element: <DashboardProductFormPage /> },
      { path: "catalog/products/:id/edit",          element: <DashboardProductFormPage /> },
      { path: "orders",                             element: <DashboardOrdersPage /> },
      { path: "orders/:id",                         element: <DashboardOrderDetailPage /> },
      { path: "finances",                           element: <DashboardFinancesPage /> },
      { path: "finances/refunds",                   element: <DashboardRefundsPage /> },
      { path: "notifications",                      element: <DashboardNotificationsPage /> },
      { path: "profile",                            element: <DashboardProfilePage /> },
    ],
  },

  // Routes avec Header public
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
          {
            path: "become-seller",
            element: (
              <CustomerOnlyRoute>
                <BecomeSellerPage />
              </CustomerOnlyRoute>
            ),
          },
        ],
      },
    ],
  },
]);
