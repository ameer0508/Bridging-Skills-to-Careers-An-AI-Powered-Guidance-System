import React, { Suspense, useEffect, useRef } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import ErrorBoundary from '../../components/ErrorBoundary';
import { QueryErrorBanner } from '../../components/common/QueryErrorBanner';
import { PageSkeleton } from '../../design/aurora/kit';

export interface WorkspaceContainerProps {
  children?: React.ReactNode;
}

/** The scrolling content area: every route renders on the light Aurora Elite canvas. */
export const WorkspaceContainer: React.FC<WorkspaceContainerProps> = ({ children }) => {
  const location = useLocation();
  const mainRef = useRef<HTMLElement>(null);

  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0, behavior: 'auto' });
  }, [location.pathname]);

  return (
    <main ref={mainRef} id="main-content" tabIndex={-1} role="main" className="aurora-scroll relative flex min-h-0 flex-1 flex-col overflow-y-auto overflow-x-hidden bg-aurora-canvas">
      <div key={location.pathname} className="sb-aurora flex min-h-0 flex-1 flex-col text-aurora-ink">
        <ErrorBoundary>
          <Suspense fallback={<PageSkeleton label="Loading workspace" />}>
            <div className="px-4 pt-4 empty:hidden sm:px-6">
              <QueryErrorBanner />
            </div>
            <div className="workspace-content w-full flex-1">{children || <Outlet />}</div>
          </Suspense>
        </ErrorBoundary>
      </div>
    </main>
  );
};

WorkspaceContainer.displayName = 'WorkspaceContainer';
