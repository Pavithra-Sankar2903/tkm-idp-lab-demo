import { lazy, Suspense } from 'react';
import { Progress } from '@backstage/core-components';
import { AdminOnlyGate } from '../../components/AdminOnlyGate';

const ScaffolderPage = lazy(() =>
  import('@backstage/plugin-scaffolder').then(module => ({
    default: module.ScaffolderPage,
  })),
);

/** Create page is admin-only; owners can view the applications they own. */
export const CreatePage = () => (
  <AdminOnlyGate title="Create">
    <Suspense fallback={<Progress />}>
      <ScaffolderPage />
    </Suspense>
  </AdminOnlyGate>
);
