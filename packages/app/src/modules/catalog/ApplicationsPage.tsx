import { lazy, Suspense } from 'react';
import { Progress } from '@backstage/core-components';
import { ErrorBoundary } from '../../components/ErrorBoundary';

const CatalogIndexPage = lazy(() =>
  import('@backstage/plugin-catalog/alpha').then(module => ({
    default: module.CatalogIndexPage,
  })),
);

/**
 * Applications index. Defaults to All so an admin can list every catalog
 * component. Owner-only users still see only the applications they own.
 */
const ApplicationsPageContent = () => (
  <Suspense fallback={<Progress />}>
    <CatalogIndexPage initiallySelectedFilter="all" />
  </Suspense>
);

export const ApplicationsPage = () => (
  <ErrorBoundary title="Applications page failed to load">
    <ApplicationsPageContent />
  </ErrorBoundary>
);
