import { lazy, Suspense, useMemo, useState } from 'react';
import {
  ANNOTATION_LOCATION,
  ANNOTATION_VIEW_URL,
  type Entity,
} from '@backstage/catalog-model';
import { Progress, FavoriteToggleIcon } from '@backstage/core-components';
import {
  useStarredEntities,
} from '@backstage/plugin-catalog-react';
import type { CatalogTableRow } from '@backstage/plugin-catalog';
import DeleteOutline from '@material-ui/icons/DeleteOutline';
import OpenInNew from '@material-ui/icons/OpenInNew';
import { ErrorBoundary } from '../../components/ErrorBoundary';
import { useNh44Access } from '../access';
import { DeleteApplicationDialog } from './DeleteApplicationDialog';

const CatalogIndexPage = lazy(() =>
  import('@backstage/plugin-catalog/alpha').then(module => ({
    default: module.CatalogIndexPage,
  })),
);

/**
 * Applications index. Defaults to All so an admin can list every catalog
 * component. Owner-only users still see only the applications they own.
 * Admins also get a Delete action for removing test applications.
 */
const ApplicationsPageContent = () => {
  const { isAdmin } = useNh44Access();
  const { isStarredEntity, toggleStarredEntity } = useStarredEntities();
  const [target, setTarget] = useState<Entity | null>(null);
  // Remounting the catalog page is the supported way to refresh its table.
  const [refreshKey, setRefreshKey] = useState(0);

  const actions = useMemo(
    () => [
      ({ entity }: CatalogTableRow) => {
        const url = entity.metadata.annotations?.[ANNOTATION_VIEW_URL];
        return {
          icon: () => <OpenInNew fontSize="small" />,
          tooltip: 'View',
          disabled: !url,
          onClick: () => {
            if (url) {
              window.open(url, '_blank');
            }
          },
        };
      },
      ({ entity }: CatalogTableRow) => {
        const starred = isStarredEntity(entity);
        return {
          cellStyle: { paddingLeft: '1em' },
          icon: () => <FavoriteToggleIcon isFavorite={starred} />,
          tooltip: starred ? 'Remove from favorites' : 'Add to favorites',
          onClick: () => toggleStarredEntity(entity),
        };
      },
      ({ entity }: CatalogTableRow) => {
        // Entities from static YAML files are re-created at once; edit the file.
        const fromFile = entity.metadata.annotations?.[
          ANNOTATION_LOCATION
        ]?.startsWith('file:');
        return {
          icon: () => <DeleteOutline fontSize="small" />,
          tooltip: fromFile
            ? 'Defined in a built-in YAML file; remove it there'
            : 'Delete application',
          disabled: fromFile,
          hidden: !isAdmin || entity.kind !== 'Component',
          onClick: () => setTarget(entity),
        };
      },
    ],
    [isAdmin, isStarredEntity, toggleStarredEntity],
  );

  return (
    <>
      <Suspense fallback={<Progress />}>
        <CatalogIndexPage
          key={refreshKey}
          initiallySelectedFilter="all"
          actions={actions}
        />
      </Suspense>
      <DeleteApplicationDialog
        entity={target}
        onClose={() => setTarget(null)}
        onDeleted={() => {
          setTarget(null);
          setRefreshKey(key => key + 1);
        }}
      />
    </>
  );
};

export const ApplicationsPage = () => (
  <ErrorBoundary title="Applications page failed to load">
    <ApplicationsPageContent />
  </ErrorBoundary>
);
