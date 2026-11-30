import { lazy, Suspense } from "react";
import { createBrowserRouter, Navigate, useLocation } from "react-router-dom";
import NotFoundPage from "../pages/NotFoundPage";
import ErrorPage from "../pages/ErrorPage";
import { useAuthStore } from "../store/authStore";

import AppLayout from "../layouts/AppLayout";
import AuthLayout from "../layouts/AuthLayout";
import LoginLayout from "../layouts/LoginLayout";

import HomePage from "../pages/HomePage";
import SearchPage from "../pages/SearchPage";
import NewArrivalsPage from "../pages/NewArrivalsPage";
import CategoryPage from "../pages/CategoryPage";
import AllCategoriesPage from "../pages/AllCategoriesPage";
import ShopsPage from "../features/shops/pages/ShopsPage";
import ShopPage from "../features/shops/pages/ShopPage";
import ProductPage from "../features/products/pages/ProductPage";
import CartPage from "../features/cart/pages/CartPage";


import ErrorBoundary from "../components/ErrorBoundary";
import { NoIndex } from "../components/common/Seo";
import CheckoutGate from "../features/checkout/components/CheckoutGate";

// Pages chargées à la demande (compte, paiement, dashboard, admin…)
const AccountLayout = lazy(() => import("../features/account/layouts/AccountLayout"));
const DashboardLayout = lazy(() => import("../features/dashboard/layouts/DashboardLayout"));
const LoginPage = lazy(() => import("../features/auth/pages/LoginPage"));
const RegisterPage = lazy(() => import("../features/auth/pages/RegisterPage"));
const ForgotPasswordPage = lazy(() => import("../features/auth/pages/ForgotPasswordPage"));
const ResetPasswordPage = lazy(() => import("../features/auth/pages/ResetPasswordPage"));
const VerifyEmailPage = lazy(() => import("../features/auth/pages/VerifyEmailPage"));
const WelcomePage = lazy(() => import("../pages/WelcomePage"));
const CheckoutPage = lazy(() => import("../features/checkout/pages/CheckoutPage"));
const PaymentLinkPage = lazy(() => import("../features/checkout/pages/PaymentLinkPage"));
const PaymentReturnPage = lazy(() => import("../features/checkout/pages/PaymentReturnPage"));
const OrdersPage = lazy(() => import("../features/orders/pages/OrdersPage"));
const OrderDetailPage = lazy(() => import("../features/orders/pages/OrderDetailPage"));
const GuestOrderTrackingPage = lazy(() => import("../features/orders/pages/GuestOrderTrackingPage"));
const UnsubscribePage = lazy(() => import("../pages/UnsubscribePage"));
const LegalPage = lazy(() => import("../pages/legal/LegalPage"));
const ProfilePage = lazy(() => import("../features/account/pages/ProfilePage"));
const AddressesPage = lazy(() => import("../features/account/pages/AddressesPage"));
const CustomerRegisterPage = lazy(() => import("../features/auth/pages/CustomerRegisterPage"));
const WishlistPage = lazy(() => import("../features/account/pages/WishlistPage"));
const OnboardingPage = lazy(() => import("../features/onboarding/pages/OnboardingPage"));
const DashboardHomePage = lazy(() => import("../features/dashboard/pages/DashboardHomePage"));
const DashboardSettingsPage = lazy(() => import("../features/dashboard/pages/DashboardSettingsPage"));
const DashboardProductsPage = lazy(() => import("../features/dashboard/pages/DashboardProductsPage"));
const DashboardProductFormPage = lazy(() => import("../features/dashboard/pages/DashboardProductFormPage"));
const DashboardOrdersPage = lazy(() => import("../features/dashboard/pages/DashboardOrdersPage"));
const DashboardOrderDetailPage = lazy(() => import("../features/dashboard/pages/DashboardOrderDetailPage"));
const DashboardFinancesPage = lazy(() => import("../features/dashboard/pages/DashboardFinancesPage"));
const DashboardStatsPage = lazy(() => import("../features/dashboard/pages/DashboardStatsPage"));
const DashboardRefundsPage = lazy(() => import("../features/dashboard/pages/DashboardRefundsPage"));
const DashboardNotificationsPage = lazy(() => import("../features/dashboard/pages/DashboardNotificationsPage"));
const DashboardProfilePage = lazy(() => import("../features/dashboard/pages/DashboardProfilePage"));
const DashboardHelpPage = lazy(() => import("../features/dashboard/pages/DashboardHelpPage"));
const AdminLayout = lazy(() => import("../features/admin/layouts/AdminLayout"));
const AdminOverviewPage = lazy(() => import("../features/admin/pages/AdminOverviewPage"));
const AdminUsersPage = lazy(() => import("../features/admin/pages/AdminUsersPage"));
const AdminUserDetailPage = lazy(() => import("../features/admin/pages/AdminUserDetailPage"));
const AdminUserNewPage = lazy(() => import("../features/admin/pages/AdminUserNewPage"));
const AdminTenantsPage = lazy(() => import("../features/admin/pages/AdminTenantsPage"));
const AdminTenantDetailPage = lazy(() => import("../features/admin/pages/AdminTenantDetailPage"));
const AdminCategoriesPage = lazy(() => import("../features/admin/pages/AdminCategoriesPage"));
const AdminProductsPage = lazy(() => import("../features/admin/pages/AdminProductsPage"));
const AdminProductEditPage = lazy(() => import("../features/admin/pages/AdminProductEditPage"));
const AdminOrdersPage = lazy(() => import("../features/admin/pages/AdminOrdersPage"));
const AdminOrderDetailPage = lazy(() => import("../features/admin/pages/AdminOrderDetailPage"));
const AdminFinancesPage = lazy(() => import("../features/admin/pages/AdminFinancesPage"));
const AdminRefundsPage = lazy(() => import("../features/admin/pages/AdminRefundsPage"));
const AdminRefundDetailPage = lazy(() => import("../features/admin/pages/AdminRefundDetailPage"));
const AdminNotificationsPage = lazy(() => import("../features/admin/pages/AdminNotificationsPage"));
const AdminProfilePage = lazy(() => import("../features/admin/pages/AdminProfilePage"));
const AdminShopApplicationsPage = lazy(() => import("../features/admin/pages/AdminShopApplicationsPage"));
const AdminShopApplicationDetailPage = lazy(() => import("../features/admin/pages/AdminShopApplicationDetailPage"));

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

// Pages chargées à la demande : leur code n'est téléchargé qu'à la première visite
function PageLoader() {
  return (
    <div className="min-h-[50vh] flex items-center justify-center" role="status" aria-label="Chargement">
      <span className="w-6 h-6 border-2 border-stone-200 border-t-stone-600 rounded-full animate-spin" />
    </div>
  );
}
const page = (element) => <Suspense fallback={<PageLoader />}>{element}</Suspense>;

export const router = createBrowserRouter([
  // Login — avec header
  {
    element: priv(<LoginLayout />),
    errorElement: priv(<ErrorPage />),
    children: [
      { path: "/login", element: page(<LoginPage />) },
    ],
  },

  // Register + Auth flows — sans header
  {
    element: priv(<AuthLayout />),
    errorElement: priv(<ErrorPage />),
    children: [
      { path: "/register", element: page(<RegisterPage />) },
      { path: "/register/customer", element: page(<CustomerRegisterPage />) },
      { path: "/auth/forgot-password", element: page(<ForgotPasswordPage />) },
      { path: "/auth/reset-password", element: page(<ResetPasswordPage />) },
      { path: "/auth/verify-email", element: page(<VerifyEmailPage />) },
    ],
  },

  // Lien de paiement public — standalone, sans auth, sans layout
  // /paiement/:token est le chemin envoyé par email ; /pay/:token reste un alias.
  {
    path: "/paiement/:token",
    errorElement: priv(<ErrorPage />),
    element: priv(page(<PaymentLinkPage />)),
  },
  {
    path: "/pay/:token",
    errorElement: priv(<ErrorPage />),
    element: priv(page(<PaymentLinkPage />)),
  },

  // Candidature vendeur — page full-screen hors AppLayout
  {
    path: "/onboarding",
    errorElement: priv(<ErrorPage />),
    element: priv(page(
      <SellerApplicantRoute>
        <OnboardingPage />
      </SellerApplicantRoute>
    )),
  },

  // Dashboard owner — hors AppLayout
  {
    path: "/dashboard",
    errorElement: priv(<ErrorPage />),
    element: priv(page(
      <OwnerOnlyRoute>
        <DashboardLayout />
      </OwnerOnlyRoute>
    )),
    children: [
      { index: true,                                element: page(<DashboardHomePage />) },
      { path: "settings",                           element: page(<DashboardSettingsPage />) },
      { path: "catalog/products",                   element: page(<DashboardProductsPage />) },
      { path: "catalog/products/new",               element: page(<DashboardProductFormPage />) },
      { path: "catalog/products/:id/edit",          element: page(<DashboardProductFormPage />) },
      { path: "orders",                             element: page(<DashboardOrdersPage />) },
      { path: "orders/:id",                         element: page(<DashboardOrderDetailPage />) },
      { path: "stats",                              element: page(<DashboardStatsPage />) },
      { path: "finances",                           element: page(<DashboardFinancesPage />) },
      { path: "finances/refunds",                   element: page(<DashboardRefundsPage />) },
      { path: "notifications",                      element: page(<DashboardNotificationsPage />) },
      { path: "profile",                            element: page(<DashboardProfilePage />) },
      { path: "help",                               element: page(<DashboardHelpPage />) },
      { path: "*",                                  element: priv(<NotFoundPage />) },
    ],
  },

  // Dashboard admin — hors AppLayout
  {
    path: "/admin",
    errorElement: priv(<ErrorPage />),
    element: priv(page(
      <AdminOnlyRoute>
        <AdminLayout />
      </AdminOnlyRoute>
    )),
    children: [
      { index: true,                                    element: page(<AdminOverviewPage />) },
      { path: "users",                                  element: page(<AdminUsersPage />) },
      { path: "users/new",                              element: page(<AdminUserNewPage />) },
      { path: "users/:id",                              element: page(<AdminUserDetailPage />) },
      { path: "tenants",                                element: page(<AdminTenantsPage />) },
      { path: "tenants/:id",                            element: page(<AdminTenantDetailPage />) },
      { path: "catalog/categories",                     element: page(<AdminCategoriesPage />) },
      { path: "catalog/products",                       element: page(<AdminProductsPage />) },
      { path: "catalog/products/:id",                   element: page(<AdminProductEditPage />) },
      { path: "orders",                                 element: page(<AdminOrdersPage />) },
      { path: "orders/:id",                             element: page(<AdminOrderDetailPage />) },
      { path: "finances",                               element: page(<AdminFinancesPage />) },
      { path: "finances/refunds",                       element: page(<AdminRefundsPage />) },
      { path: "finances/refunds/:id",                   element: page(<AdminRefundDetailPage />) },
      { path: "notifications",                          element: page(<AdminNotificationsPage />) },
      { path: "profile",                                element: page(<AdminProfilePage />) },
      { path: "demandes",                               element: page(<AdminShopApplicationsPage />) },
      { path: "demandes/:id",                           element: page(<AdminShopApplicationDetailPage />) },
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
        element: priv(page(
          <ProtectedRoute>
            <WelcomePage />
          </ProtectedRoute>
        )),
      },
      { path: "/search", element: <SearchPage /> },
      { path: "/nouveautes", element: <NewArrivalsPage /> },
      { path: "/shops", element: <ShopsPage /> },
      { path: "/categories", element: <AllCategoriesPage /> },
      { path: "/categories/:slug", element: <CategoryPage /> },
      { path: "/shops/:shopSlug", element: <ShopPage /> },
      { path: "/shops/:shopSlug/:productId", element: <ProductPage /> },
      { path: "/cart", element: priv(<CartPage />) },
      // Pages légales
      ...["/mentions-legales", "/conditions-utilisation", "/conditions-vendeur", "/politique-confidentialite"]
        .map((path) => ({ path, element: page(<LegalPage />) })),
      // Suivi de commande guest (F7) — accessible sans compte
      { path: "/orders/track", element: priv(page(<GuestOrderTrackingPage />)) },
      // Désinscription des relances (lien signé des emails) — sans compte
      { path: "/unsubscribe", element: priv(page(<UnsubscribePage />)) },
      // Retour de MaishaPay après paiement carte — client connecté ou invité
      { path: "/paiement/retour/:paymentId", element: priv(page(<PaymentReturnPage />)) },
      {
        path: "/checkout",
        element: priv(page(
          <CheckoutGate>
            <ErrorBoundary>
              <CheckoutPage />
            </ErrorBoundary>
          </CheckoutGate>
        )),
      },
      {
        path: "/account",
        element: priv(page(
          <ProtectedRoute>
            <AccountLayout />
          </ProtectedRoute>
        )),
        children: [
          { index: true, element: <Navigate to="/account/profile" replace /> },
          { path: "profile", element: page(<ProfilePage />) },
          { path: "addresses", element: page(<AddressesPage />) },
          { path: "orders", element: page(<OrdersPage />) },
          { path: "orders/:id", element: page(<OrderDetailPage />) },
          { path: "wishlist", element: page(<WishlistPage />) },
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
