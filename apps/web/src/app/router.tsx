import { lazy, Suspense, type ComponentType, type ReactElement } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import { PERMISSIONS } from '@leiloes/shared';
import { RequirePermission } from '@/domains/auth';
import { ErrorBoundary, ForbiddenPage, PageShell } from '@/shared/layout';
import { Skeleton, Spinner } from '@/shared/ui';

// Pages are lazy. To add a page: create it in domains/<domain>/pages, add one lazy() line and one <Route> below.
const HomePage = lazy(() => import('@/domains/auctions/pages/HomePage'));
const ShowcasePage = lazy(() => import('@/domains/auctions/pages/ShowcasePage'));
const RoomPage = lazy(() => import('@/domains/auctions/pages/RoomPage'));
const MyBidsPage = lazy(() => import('@/domains/auctions/pages/MyBidsPage'));
const ReceiptPage = lazy(() => import('@/domains/auctions/pages/ReceiptPage'));
const SellerPanelPage = lazy(() => import('@/domains/auctions/pages/SellerPanelPage'));
const NewLotPage = lazy(() => import('@/domains/auctions/pages/NewLotPage'));
const ReviewLotPage = lazy(() => import('@/domains/auctions/pages/ReviewLotPage'));
const AuditPage = lazy(() => import('@/domains/audit/pages/AuditPage'));
const SignInPage = lazy(() => import('@/domains/auth/pages/SignInPage'));
const SignUpPage = lazy(() => import('@/domains/auth/pages/SignUpPage'));
const WalletPage = lazy(() => import('@/domains/payments/pages/WalletPage'));
const ItemSearchPage = lazy(() => import('@/domains/catalog/pages/ItemSearchPage'));
const VerificationFailedPage = lazy(() => import('@/domains/security/pages/VerificationFailedPage'));
const NotFoundPage = lazy(() => import('@/shared/layout/NotFoundPage'));

/** Shown while a lazy page chunk loads. It reuses the real chrome (header/footer) so the page does not jump when it arrives. */
function PageFallback() {
  return (
    <PageShell>
      <div className="wrap page-fallback mt48" aria-busy="true" data-testid="page-loading">
        <div style={{ textAlign: 'center' }}>
          <Spinner size="lg" />
        </div>
        <div className="mt32" aria-hidden="true">
          <Skeleton height={36} width="40%" />
          <Skeleton className="mt16" height={160} />
        </div>
      </div>
    </PageShell>
  );
}

/** Wraps a page in the permission guard (BR-RBAC-06) and a per-route error boundary. */
function guarded(permission: string, Page: ComponentType): ReactElement {
  return (
    <RequirePermission permission={permission} forbidden={<ForbiddenPage />}>
      <Page />
    </RequirePermission>
  );
}

export function AppRoutes() {
  // a render error must not survive navigation: remount the boundary per path
  const { pathname } = useLocation();
  return (
    <ErrorBoundary key={pathname}>
      <Suspense fallback={<PageFallback />}>
        <Routes>
          {/* public */}
          <Route path="/" element={<HomePage />} />
          <Route path="/auctions" element={<ShowcasePage />} />
          <Route path="/lots/:id" element={<RoomPage />} />
          <Route path="/lots/:id/audit" element={<AuditPage />} />
          <Route path="/receipts/:code" element={<ReceiptPage />} />
          <Route path="/sign-up" element={<SignUpPage />} />
          <Route path="/sign-in" element={<SignInPage />} />
          <Route path="/verification-failed" element={<VerificationFailedPage />} />
          {/* bidder */}
          <Route path="/wallet" element={guarded(PERMISSIONS.WALLET_VIEW, WalletPage)} />
          <Route path="/my-bids" element={guarded(PERMISSIONS.BIDS_VIEW_OWN, MyBidsPage)} />
          {/* auctioneer */}
          <Route path="/seller" element={guarded(PERMISSIONS.LOT_VIEW_OWN, SellerPanelPage)} />
          <Route path="/seller/items" element={guarded(PERMISSIONS.CATALOG_SEARCH, ItemSearchPage)} />
          <Route path="/seller/lots/new" element={guarded(PERMISSIONS.LOT_CREATE, NewLotPage)} />
          <Route path="/seller/lots/new/review" element={guarded(PERMISSIONS.LOT_CREATE, ReviewLotPage)} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </Suspense>
    </ErrorBoundary>
  );
}
