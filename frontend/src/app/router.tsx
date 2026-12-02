/* oxlint-disable react/only-export-components */
import { lazy, Suspense } from 'react'
import { createBrowserRouter, Navigate } from 'react-router-dom'
import { PublicLayout } from '../layouts/PublicLayout'
import { ProtectedRoute } from '../components/auth/ProtectedRoute'
import { GuestRoute } from '../components/auth/GuestRoute'
import { LayoutLoadingFallback } from '../components/common/LoadingFallback'

// Lazy-loaded public routes (MEKAGREEN: 6 official Header routes + /guide + Auth)
const HomePage = lazy(() => import('../pages/public/HomePage'))
const AboutPage = lazy(() => import('../pages/public/AboutPage'))
const FarmingSolutionsPage = lazy(() => import('../pages/public/FarmingSolutionsPage'))
const FarmingAiPage = lazy(() => import('../pages/public/FarmingAiPage'))
const CropDetailPage = lazy(() => import('../pages/public/CropDetailPage'))
const MapPage = lazy(() => import('../pages/public/MapPage'))
const OutputSupportPage = lazy(() => import('../pages/public/OutputSupportPage'))
const GuidePage = lazy(() => import('../pages/public/GuidePage'))
const LoginPage = lazy(() => import('../pages/public/LoginPage'))
const RegisterPage = lazy(() => import('../pages/public/RegisterPage'))
const NotFoundPage = lazy(() => import('../pages/NotFoundPage'))

// Lazy-loaded farmer routes & layout
const FarmerLayout = lazy(() => import('../layouts/FarmerLayout'))
const FarmerPlaceholderPage = lazy(() => import('../pages/farmer/FarmerPlaceholderPage'))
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
const BuyerProfilePage = lazy(() => import('../pages/buyer/BuyerProfilePage'))
const BuyerDemandsPage = lazy(() => import('../pages/buyer/BuyerDemandsPage'))
const BuyerSupplyPage = lazy(() => import('../pages/buyer/BuyerSupplyPage'))
const BuyerProposalsPage = lazy(() => import('../pages/buyer/BuyerProposalsPage'))
const BuyerAgreementsPage = lazy(() => import('../pages/buyer/BuyerAgreementsPage'))

// Lazy-loaded admin & dev routes
const AdminLayout = lazy(() => import('../layouts/AdminLayout'))
const AdminDashboardPage = lazy(() => import('../pages/admin/AdminDashboardPage'))
const AdminUsersPage = lazy(() => import('../pages/admin/AdminUsersPage'))
const AdminModerationPage = lazy(() => import('../pages/admin/AdminModerationPage'))
const AdminCropsPage = lazy(() => import('../pages/admin/AdminCropsPage'))
const AdminConnectionsPage = lazy(() => import('../pages/admin/AdminConnectionsPage'))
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
      { path: 'farming-solutions/ai', element: <FarmingAiPage /> },
      { path: 'farming-solutions/crops/:slug', element: <CropDetailPage /> },
      { path: 'smartfarm-3d', element: <Navigate to="/farming-solutions/ai" replace /> },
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
      { path: 'profile', element: <FarmerProfilePage /> },
      { path: 'production-areas', element: <ProductionAreaListPage /> },
      { path: 'production-areas/new', element: <ProductionAreaCreatePage /> },
      { path: 'production-areas/:id', element: <ProductionAreaDetailPage /> },
      { path: 'seasons', element: <FarmerSeasonsPage /> },
      { path: 'logs', element: <FarmerLogsPage /> },
      { path: 'output-support', element: <FarmerOutputSupportPage /> },
      { path: 'proposals', element: <FarmerProposalsPage /> },
      { path: '*', element: <FarmerPlaceholderPage /> },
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
      { path: 'profile', element: <BuyerProfilePage /> },
      { path: 'demands', element: <BuyerDemandsPage /> },
      { path: 'supply', element: <BuyerSupplyPage /> },
      { path: 'supply/:id', element: <BuyerSupplyPage /> },
      { path: 'proposals', element: <BuyerProposalsPage /> },
      { path: 'agreements', element: <BuyerAgreementsPage /> },
      { path: '*', element: <BuyerPlaceholderPage /> },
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
      { path: 'users', element: <AdminUsersPage /> },
      { path: 'moderation', element: <AdminModerationPage /> },
      { path: 'crops', element: <AdminCropsPage /> },
      { path: 'connections', element: <AdminConnectionsPage /> },
      { path: '*', element: <AdminDashboardPage /> },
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
