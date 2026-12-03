import React, { Suspense } from 'react';
import { Outlet } from 'react-router-dom';
import ErrorBoundary from '../../components/ErrorBoundary';
import { QueryErrorBanner } from '../../components/common/QueryErrorBanner';
import { PageLoading } from '../../design/sb';

export interface WorkspaceContainerProps {
  children?: React.ReactNode;
}

/** The scrolling content area, on the light grey page background. Pages appear without a transition. */
export const WorkspaceContainer: React.FC<WorkspaceContainerProps> = ({ children }) => (
  <main id="main-content" tabIndex={-1} role="main" className="aurora-scroll relative flex min-h-0 flex-1 flex-col overflow-y-auto overflow-x-hidden bg-sb-page">
    {/* Below 768px the bottom tab bar (4rem) covers the end of the page, so the content stops above it */}
    <div className="sb-aurora flex flex-1 flex-col pb-16 text-aurora-ink md:pb-0">
      <ErrorBoundary>
        <Suspense fallback={<PageLoading label="Loading the page" />}>
          <div className="px-4 pt-4 empty:hidden sm:px-6">
            <QueryErrorBanner />
          </div>
          <div className="workspace-content w-full flex-1">{children || <Outlet />}</div>
        </Suspense>
      </ErrorBoundary>
    </div>
  </main>
);

WorkspaceContainer.displayName = 'WorkspaceContainer';
