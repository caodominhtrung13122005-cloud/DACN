/* oxlint-disable react/only-export-components */
import { lazy, Suspense } from 'react'
import { createBrowserRouter, Navigate } from 'react-router-dom'
import { PublicLayout } from '../layouts/PublicLayout'
import { ProtectedRoute } from '../components/auth/ProtectedRoute'
import { GuestRoute } from '../components/auth/GuestRoute'
import { LayoutLoadingFallback } from '../components/common/LoadingFallback'
import { PortalNotFoundView } from '../components/common/PortalNotFoundView'
import { LegacyMekaAiRedirect } from '../components/meka-ai/LegacyMekaAiRedirect'

// Lazy-loaded public routes (MEKAGREEN: 6 official Header routes + /guide + Auth)
const HomePage = lazy(() => import('../pages/public/HomePage'))
const AboutPage = lazy(() => import('../pages/public/AboutPage'))
const FarmingSolutionsPage = lazy(() => import('../pages/public/FarmingSolutionsPage'))
const FarmingToolsPage = lazy(() => import('../pages/public/FarmingToolsPage'))
const CropDetailPage = lazy(() => import('../pages/public/CropDetailPage'))
const MapPage = lazy(() => import('../pages/public/MapPage'))
const OutputSupportPage = lazy(() => import('../pages/public/OutputSupportPage'))
const GuidePage = lazy(() => import('../pages/public/GuidePage'))
const LoginPage = lazy(() => import('../pages/public/LoginPage'))
const RegisterPage = lazy(() => import('../pages/public/RegisterPage'))
const ForgotPasswordPage = lazy(() => import('../pages/public/ForgotPasswordPage'))
const NotFoundPage = lazy(() => import('../pages/NotFoundPage'))

// Lazy-loaded farmer routes & layout
const FarmerLayout = lazy(() => import('../layouts/FarmerLayout'))
const FarmerPlaceholderPage = lazy(() => import('../pages/farmer/FarmerPlaceholderPage'))
const FarmerReportsPage = lazy(() => import('../pages/farmer/FarmerReportsPage'))
const FarmerCalendarPage = lazy(() => import('../pages/farmer/FarmerCalendarPage'))
const FarmerProfilePage = lazy(() => import('../pages/farmer/FarmerProfilePage'))
const ProductionAreaListPage = lazy(() => import('../pages/farmer/ProductionAreaListPage'))
const ProductionAreaCreatePage = lazy(() => import('../pages/farmer/ProductionAreaCreatePage'))
const ProductionAreaDetailPage = lazy(() => import('../pages/farmer/ProductionAreaDetailPage'))
const FarmerSeasonsPage = lazy(() => import('../pages/farmer/FarmerSeasonsPage'))
const FarmerLogsPage = lazy(() => import('../pages/farmer/FarmerLogsPage'))
const FarmerOutputSupportPage = lazy(() => import('../pages/farmer/FarmerOutputSupportPage'))
const FarmerProposalsPage = lazy(() => import('../pages/farmer/FarmerProposalsPage'))

// Lazy-loaded buyer routes & layout
const BuyerLayout = lazy(() => import('../layouts/BuyerLayout'))
const BuyerPlaceholderPage = lazy(() => import('../pages/buyer/BuyerPlaceholderPage'))
const BuyerReportsPage = lazy(() => import('../pages/buyer/BuyerReportsPage'))
const BuyerSavedSuppliesPage = lazy(() => import('../pages/buyer/BuyerSavedSuppliesPage'))
const BuyerMatchesPage = lazy(() => import('../pages/buyer/BuyerMatchesPage'))
const BuyerCalendarPage = lazy(() => import('../pages/buyer/BuyerCalendarPage'))
const BuyerProfilePage = lazy(() => import('../pages/buyer/BuyerProfilePage'))
const BuyerDemandsPage = lazy(() => import('../pages/buyer/BuyerDemandsPage'))
const BuyerSupplyPage = lazy(() => import('../pages/buyer/BuyerSupplyPage'))
const BuyerProposalsPage = lazy(() => import('../pages/buyer/BuyerProposalsPage'))
const BuyerAgreementsPage = lazy(() => import('../pages/buyer/BuyerAgreementsPage'))

// Lazy-loaded admin & dev routes
const AdminLayout = lazy(() => import('../layouts/AdminLayout'))
const AdminDashboardPage = lazy(() => import('../pages/admin/AdminDashboardPage'))
const AdminReportsPage = lazy(() => import('../pages/admin/AdminReportsPage'))
const AdminUsersPage = lazy(() => import('../pages/admin/AdminUsersPage'))
const AdminModerationPage = lazy(() => import('../pages/admin/AdminModerationPage'))
const AdminCropsPage = lazy(() => import('../pages/admin/AdminCropsPage'))
const AdminAiKnowledgePage = lazy(() => import('../pages/admin/AdminAiKnowledgePage'))
const AdminConnectionsPage = lazy(() => import('../pages/admin/AdminConnectionsPage'))
const AdminModerationLogsPage = lazy(() => import('../pages/admin/AdminModerationLogsPage'))
const AdminContactsPage = lazy(() => import('../pages/admin/AdminContactsPage'))
const DevPrimitivesPreviewPage = import.meta.env.DEV
  ? lazy(() => import('../pages/dev/DevPrimitivesPreviewPage'))
  : null

export const router = createBrowserRouter([
  {
    path: '/',
    element: <PublicLayout />,
    children: [
      { index: true, element: <HomePage /> },
      { path: 'about', element: <AboutPage /> },
      { path: 'farming-solutions', element: <FarmingSolutionsPage /> },
      { path: 'farming-tools', element: <FarmingToolsPage /> },
      { path: 'farming-solutions/ai', element: <LegacyMekaAiRedirect /> },
      { path: 'farming-solutions/crops/:slug', element: <CropDetailPage /> },
      { path: 'smartfarm-3d', element: <LegacyMekaAiRedirect /> },
      { path: 'map', element: <MapPage /> },
      { path: 'output-support', element: <OutputSupportPage /> },
      { path: 'guide', element: <GuidePage /> },
      {
        path: 'login',
        element: (
          <GuestRoute>
            <LoginPage />
          </GuestRoute>
        ),
      },
      {
        path: 'register',
        element: (
          <GuestRoute>
            <RegisterPage />
          </GuestRoute>
        ),
      },
      {
        path: 'forgot-password',
        element: (
          <GuestRoute>
            <ForgotPasswordPage />
          </GuestRoute>
        ),
      },
      {
        path: '*',
        element: <NotFoundPage />,
      },
    ],
  },
  {
    path: '/farmer',
    element: (
      <ProtectedRoute allowedRoles={['FARMER']}>
        <Suspense fallback={<LayoutLoadingFallback />}>
          <FarmerLayout />
        </Suspense>
      </ProtectedRoute>
    ),
    children: [
      { index: true, element: <FarmerPlaceholderPage /> },
      { path: 'reports', element: <FarmerReportsPage /> },
      { path: 'calendar', element: <FarmerCalendarPage /> },
      { path: 'profile', element: <FarmerProfilePage /> },
      { path: 'production-areas', element: <ProductionAreaListPage /> },
      { path: 'production-areas/new', element: <ProductionAreaCreatePage /> },
      { path: 'production-areas/:id', element: <ProductionAreaDetailPage /> },
      { path: 'seasons', element: <FarmerSeasonsPage /> },
      { path: 'logs', element: <FarmerLogsPage /> },
      { path: 'output-support', element: <FarmerOutputSupportPage /> },
      { path: 'supply', element: <Navigate to="/farmer/output-support?tab=listings" replace /> },
      { path: 'demands', element: <Navigate to="/farmer/output-support?tab=matches" replace /> },
      { path: 'proposals', element: <FarmerProposalsPage /> },
      { path: 'agreements', element: <Navigate to="/farmer/proposals?tab=agreements" replace /> },
      {
        path: '*',
        element: (
          <PortalNotFoundView
            portalName="Cổng Nông dân"
            dashboardPath="/farmer"
            dashboardLabel="Quay lại Tổng quan Nông dân"
          />
        ),
      },
    ],
  },
  {
    path: '/buyer',
    element: (
      <ProtectedRoute allowedRoles={['BUYER']}>
        <Suspense fallback={<LayoutLoadingFallback />}>
          <BuyerLayout />
        </Suspense>
      </ProtectedRoute>
    ),
    children: [
      { index: true, element: <BuyerPlaceholderPage /> },
      { path: 'reports', element: <BuyerReportsPage /> },
      { path: 'saved', element: <BuyerSavedSuppliesPage /> },
      { path: 'matches', element: <BuyerMatchesPage /> },
      { path: 'map', element: <Navigate to="/map" replace /> },
      { path: 'calendar', element: <BuyerCalendarPage /> },
      { path: 'profile', element: <BuyerProfilePage /> },
      { path: 'demands', element: <BuyerDemandsPage /> },
      { path: 'supply', element: <BuyerSupplyPage /> },
      { path: 'supply/:id', element: <BuyerSupplyPage /> },
      { path: 'proposals', element: <BuyerProposalsPage /> },
      { path: 'agreements', element: <BuyerAgreementsPage /> },
      {
        path: '*',
        element: (
          <PortalNotFoundView
            portalName="Cổng Thương nhân"
            dashboardPath="/buyer"
            dashboardLabel="Quay lại Tổng quan Thương nhân"
          />
        ),
      },
    ],
  },
  {
    path: '/admin',
    element: (
      <ProtectedRoute allowedRoles={['ADMIN']}>
        <Suspense fallback={<LayoutLoadingFallback />}>
          <AdminLayout />
        </Suspense>
      </ProtectedRoute>
    ),
    children: [
      { index: true, element: <AdminDashboardPage /> },
      { path: 'reports', element: <AdminReportsPage /> },
      { path: 'users', element: <AdminUsersPage /> },
      { path: 'moderation', element: <AdminModerationPage /> },
      { path: 'crops', element: <AdminCropsPage /> },
      { path: 'ai-knowledge', element: <AdminAiKnowledgePage /> },
      { path: 'connections', element: <AdminConnectionsPage /> },
      { path: 'logs', element: <AdminModerationLogsPage /> },
      { path: 'contacts', element: <AdminContactsPage /> },
      {
        path: '*',
        element: (
          <PortalNotFoundView
            portalName="Cổng Quản trị viên"
            dashboardPath="/admin"
            dashboardLabel="Quay lại Tổng quan Quản trị"
          />
        ),
      },
    ],
  },
  ...(import.meta.env.DEV && DevPrimitivesPreviewPage
    ? [
        {
          path: '/dev/primitives',
          element: (
            <Suspense fallback={<LayoutLoadingFallback />}>
              <DevPrimitivesPreviewPage />
            </Suspense>
          ),
        },
      ]
    : []),
  {
    path: '*',
    element: <NotFoundPage />,
  },
])

export default router
