import { createBrowserRouter, Navigate, useLocation } from "react-router-dom";
import NotFoundPage from "../pages/NotFoundPage";
import ErrorPage from "../pages/ErrorPage";
import { useAuthStore } from "../store/authStore";

import AppLayout from "../layouts/AppLayout";
import AuthLayout from "../layouts/AuthLayout";
import LoginLayout from "../layouts/LoginLayout";
import AccountLayout from "../features/account/layouts/AccountLayout";
import DashboardLayout from "../features/dashboard/layouts/DashboardLayout";

import LoginPage from "../features/auth/pages/LoginPage";
import RegisterPage from "../features/auth/pages/RegisterPage";
import ForgotPasswordPage from "../features/auth/pages/ForgotPasswordPage";
import ResetPasswordPage from "../features/auth/pages/ResetPasswordPage";
import VerifyEmailPage from "../features/auth/pages/VerifyEmailPage";
import WelcomePage from "../pages/WelcomePage";
import HomePage from "../pages/HomePage";
import SearchPage from "../pages/SearchPage";
import CategoryPage from "../pages/CategoryPage";
import AllCategoriesPage from "../pages/AllCategoriesPage";
import ShopsPage from "../features/shops/pages/ShopsPage";
import ShopPage from "../features/shops/pages/ShopPage";
import ProductPage from "../features/products/pages/ProductPage";
import CartPage from "../features/cart/pages/CartPage";
import CheckoutPage from "../features/checkout/pages/CheckoutPage";
import PaymentLinkPage from "../features/checkout/pages/PaymentLinkPage";
import PaymentReturnPage from "../features/checkout/pages/PaymentReturnPage";
import OrdersPage from "../features/orders/pages/OrdersPage";
import OrderDetailPage from "../features/orders/pages/OrderDetailPage";
import GuestOrderTrackingPage from "../features/orders/pages/GuestOrderTrackingPage";
import ProfilePage from "../features/account/pages/ProfilePage";
import AddressesPage from "../features/account/pages/AddressesPage";
import CustomerRegisterPage from "../features/auth/pages/CustomerRegisterPage";
import WishlistPage from "../features/account/pages/WishlistPage";
import OnboardingPage from "../features/onboarding/pages/OnboardingPage";

import DashboardHomePage from "../features/dashboard/pages/DashboardHomePage";
import DashboardSettingsPage from "../features/dashboard/pages/DashboardSettingsPage";
import DashboardProductsPage from "../features/dashboard/pages/DashboardProductsPage";
import DashboardProductFormPage from "../features/dashboard/pages/DashboardProductFormPage";
import DashboardOrdersPage from "../features/dashboard/pages/DashboardOrdersPage";
import DashboardOrderDetailPage from "../features/dashboard/pages/DashboardOrderDetailPage";
import DashboardFinancesPage from "../features/dashboard/pages/DashboardFinancesPage";
import DashboardStatsPage from "../features/dashboard/pages/DashboardStatsPage";
import DashboardRefundsPage from "../features/dashboard/pages/DashboardRefundsPage";
import DashboardNotificationsPage from "../features/dashboard/pages/DashboardNotificationsPage";
import DashboardProfilePage from "../features/dashboard/pages/DashboardProfilePage";

import ErrorBoundary from "../components/ErrorBoundary";
import { NoIndex } from "../components/common/Seo";
import CheckoutGate from "../features/checkout/components/CheckoutGate";
import AdminLayout from "../features/admin/layouts/AdminLayout";
import AdminOverviewPage from "../features/admin/pages/AdminOverviewPage";
import AdminUsersPage from "../features/admin/pages/AdminUsersPage";
import AdminUserDetailPage from "../features/admin/pages/AdminUserDetailPage";
import AdminUserNewPage from "../features/admin/pages/AdminUserNewPage";
import AdminTenantsPage from "../features/admin/pages/AdminTenantsPage";
import AdminTenantDetailPage from "../features/admin/pages/AdminTenantDetailPage";
import AdminCategoriesPage from "../features/admin/pages/AdminCategoriesPage";
import AdminProductsPage from "../features/admin/pages/AdminProductsPage";
import AdminProductEditPage from "../features/admin/pages/AdminProductEditPage";
import AdminOrdersPage from "../features/admin/pages/AdminOrdersPage";
import AdminOrderDetailPage from "../features/admin/pages/AdminOrderDetailPage";
import AdminFinancesPage from "../features/admin/pages/AdminFinancesPage";
import AdminRefundsPage from "../features/admin/pages/AdminRefundsPage";
import AdminRefundDetailPage from "../features/admin/pages/AdminRefundDetailPage";
import AdminNotificationsPage from "../features/admin/pages/AdminNotificationsPage";
import AdminProfilePage from "../features/admin/pages/AdminProfilePage";
import AdminShopApplicationsPage from "../features/admin/pages/AdminShopApplicationsPage";
import AdminShopApplicationDetailPage from "../features/admin/pages/AdminShopApplicationDetailPage";

// ─── Guards ───────────────────────────────────────────────────────────────────

function ProtectedRoute({ children }) {
  const token = useAuthStore((s) => s.token);
  const location = useLocation();
  if (!token) return <Navigate to="/login" state={{ from: location }} replace />;
  return children;
}

// Candidature vendeur : un client candidate ; un owner sans boutique (ancien
// parcours) y voit l'état de sa demande. L'admin n'a rien à y faire.
function SellerApplicantRoute({ children }) {
  const { token, user } = useAuthStore();
  const location = useLocation();
  if (!token) return <Navigate to="/login" state={{ from: location }} replace />;
  if (user && !["customer", "owner"].includes(user.role)) return <Navigate to="/" replace />;
  return children;
}

function OwnerOnlyRoute({ children }) {
  const { token, user } = useAuthStore();
  if (!token) return <Navigate to="/login" replace />;
  if (user && user.role !== "owner") return <Navigate to="/" replace />;
  return children;
}

function AdminOnlyRoute({ children }) {
  const { token, user } = useAuthStore();
  if (!token) return <Navigate to="/login" replace />;
  if (user && user.role !== "admin") return <Navigate to="/" replace />;
  return children;
}

// ─── Router ───────────────────────────────────────────────────────────────────

// Pages privées ou sans intérêt pour Google : jamais indexées
const priv = (element) => <><NoIndex />{element}</>;

export const router = createBrowserRouter([
  // Login — avec header
  {
    element: priv(<LoginLayout />),
    errorElement: priv(<ErrorPage />),
    children: [
      { path: "/login", element: <LoginPage /> },
    ],
  },

  // Register + Auth flows — sans header
  {
    element: priv(<AuthLayout />),
    errorElement: priv(<ErrorPage />),
    children: [
      { path: "/register", element: <RegisterPage /> },
      { path: "/register/customer", element: <CustomerRegisterPage /> },
      { path: "/auth/forgot-password", element: <ForgotPasswordPage /> },
      { path: "/auth/reset-password", element: <ResetPasswordPage /> },
      { path: "/auth/verify-email", element: <VerifyEmailPage /> },
    ],
  },

  // Lien de paiement public — standalone, sans auth, sans layout
  // /paiement/:token est le chemin envoyé par email ; /pay/:token reste un alias.
  {
    path: "/paiement/:token",
    errorElement: priv(<ErrorPage />),
    element: priv(<PaymentLinkPage />),
  },
  {
    path: "/pay/:token",
    errorElement: priv(<ErrorPage />),
    element: priv(<PaymentLinkPage />),
  },

  // Candidature vendeur — page full-screen hors AppLayout
  {
    path: "/onboarding",
    errorElement: priv(<ErrorPage />),
    element: priv(
      <SellerApplicantRoute>
        <OnboardingPage />
      </SellerApplicantRoute>
    ),
  },

  // Dashboard owner — hors AppLayout
  {
    path: "/dashboard",
    errorElement: priv(<ErrorPage />),
    element: priv(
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
      { path: "stats",                              element: <DashboardStatsPage /> },
      { path: "finances",                           element: <DashboardFinancesPage /> },
      { path: "finances/refunds",                   element: <DashboardRefundsPage /> },
      { path: "notifications",                      element: <DashboardNotificationsPage /> },
      { path: "profile",                            element: <DashboardProfilePage /> },
      { path: "*",                                  element: priv(<NotFoundPage />) },
    ],
  },

  // Dashboard admin — hors AppLayout
  {
    path: "/admin",
    errorElement: priv(<ErrorPage />),
    element: priv(
      <AdminOnlyRoute>
        <AdminLayout />
      </AdminOnlyRoute>
    ),
    children: [
      { index: true,                                    element: <AdminOverviewPage /> },
      { path: "users",                                  element: <AdminUsersPage /> },
      { path: "users/new",                              element: <AdminUserNewPage /> },
      { path: "users/:id",                              element: <AdminUserDetailPage /> },
      { path: "tenants",                                element: <AdminTenantsPage /> },
      { path: "tenants/:id",                            element: <AdminTenantDetailPage /> },
      { path: "catalog/categories",                     element: <AdminCategoriesPage /> },
      { path: "catalog/products",                       element: <AdminProductsPage /> },
      { path: "catalog/products/:id",                   element: <AdminProductEditPage /> },
      { path: "orders",                                 element: <AdminOrdersPage /> },
      { path: "orders/:id",                             element: <AdminOrderDetailPage /> },
      { path: "finances",                               element: <AdminFinancesPage /> },
      { path: "finances/refunds",                       element: <AdminRefundsPage /> },
      { path: "finances/refunds/:id",                   element: <AdminRefundDetailPage /> },
      { path: "notifications",                          element: <AdminNotificationsPage /> },
      { path: "profile",                                element: <AdminProfilePage /> },
      { path: "demandes",                               element: <AdminShopApplicationsPage /> },
      { path: "demandes/:id",                           element: <AdminShopApplicationDetailPage /> },
      { path: "*",                                      element: priv(<NotFoundPage />) },
    ],
  },

  // Routes avec Header public
  {
    element: <AppLayout />,
    errorElement: priv(<ErrorPage />),
    children: [
      { path: "/", element: <HomePage /> },
      {
        path: "/welcome",
        element: priv(
          <ProtectedRoute>
            <WelcomePage />
          </ProtectedRoute>
        ),
      },
      { path: "/search", element: <SearchPage /> },
      { path: "/shops", element: <ShopsPage /> },
      { path: "/categories", element: <AllCategoriesPage /> },
      { path: "/categories/:slug", element: <CategoryPage /> },
      { path: "/shops/:shopSlug", element: <ShopPage /> },
      { path: "/shops/:shopSlug/:productId", element: <ProductPage /> },
      { path: "/cart", element: priv(<CartPage />) },
      // Suivi de commande guest (F7) — accessible sans compte
      { path: "/orders/track", element: priv(<GuestOrderTrackingPage />) },
      // Retour de MaishaPay après paiement carte — client connecté ou invité
      { path: "/paiement/retour/:paymentId", element: priv(<PaymentReturnPage />) },
      {
        path: "/checkout",
        element: priv(
          <CheckoutGate>
            <ErrorBoundary>
              <CheckoutPage />
            </ErrorBoundary>
          </CheckoutGate>
        ),
      },
      {
        path: "/account",
        element: priv(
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
          { path: "wishlist", element: <WishlistPage /> },
          {
            path: "become-seller",
            // Ancienne URL (liens footer, accueil) → candidature unique.
            element: <Navigate to="/onboarding" replace />,
          },
        ],
      },
      { path: "*", element: priv(<NotFoundPage />) },
    ],
  },

  // Catch-all global
  { path: "*", element: priv(<NotFoundPage />) },
]);
