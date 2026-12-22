import { useEffect, useMemo, useState } from 'react';
import {
  Content,
  Header,
  Page,
  Progress,
  ResponseErrorPanel,
  Table,
  type TableColumn,
} from '@backstage/core-components';
import { catalogApiRef } from '@backstage/plugin-catalog-react';
import { useApi } from '@backstage/core-plugin-api';
import type { Entity } from '@backstage/catalog-model';
import { ErrorBoundary } from '../../components/ErrorBoundary';
import { ADMIN_GROUP_REF, ADMIN_USER_REF } from './roles';
import { useNh44Access } from './useNh44Access';

type AccessRow = {
  name: string;
  kind: string;
  role: string;
  detail: string;
};

const columns: TableColumn<AccessRow>[] = [
  { title: 'Name', field: 'name' },
  { title: 'Kind', field: 'kind' },
  { title: 'Role', field: 'role' },
  { title: 'Access', field: 'detail' },
];

function roleForUser(entity: Entity): string {
  const name = entity.metadata.name;
  const memberOf = (entity.spec as { memberOf?: string[] } | undefined)
    ?.memberOf;
  if (
    `user:default/${name}` === ADMIN_USER_REF ||
    memberOf?.includes('admins')
  ) {
    return 'Admin';
  }
  if (name === 'guest') {
    return 'Guest';
  }
  return 'Application owner';
}

function accessForUser(entity: Entity): string {
  return roleForUser(entity) === 'Admin'
    ? 'All applications'
    : 'Owned applications only';
}

/** Access page: shows NH44 users, roles, and the applications this session can see. */
const AccessPageContent = () => {
  const catalogApi = useApi(catalogApiRef);
  const access = useNh44Access();
  const [users, setUsers] = useState<Entity[]>([]);
  const [components, setComponents] = useState<Entity[]>([]);
  const [error, setError] = useState<Error>();
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);

    Promise.all([
      catalogApi.getEntities({ filter: { kind: 'User' } }),
      catalogApi.getEntities({ filter: { kind: 'Component' } }),
    ])
      .then(([userResponse, componentResponse]) => {
        if (cancelled) {
          return;
        }
        setUsers(userResponse.items);
        setComponents(componentResponse.items);
        setError(undefined);
      })
      .catch(err => {
        if (!cancelled) {
          setError(err);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [catalogApi]);

  const rows = useMemo<AccessRow[]>(
    () =>
      users.map(user => ({
        name:
          (user.spec as { profile?: { displayName?: string } } | undefined)
            ?.profile?.displayName || user.metadata.name,
        kind: 'User',
        role: roleForUser(user),
        detail: accessForUser(user),
      })),
    [users],
  );

  const visibleApps = components.map(component => component.metadata.name);

  return (
    <Page themeId="home">
      <Header
        title="Access"
        subtitle="NH44 users and the applications each role can open"
      />
      <Content>
        {access.loading || loading ? <Progress /> : null}
        {error ? <ResponseErrorPanel error={error} /> : null}
        {!access.loading && !loading && !error ? (
          <>
            <p>
              Signed in as <strong>{access.userEntityRef}</strong>.{' '}
              {access.isAdmin
                ? 'Admin access: every application is visible.'
                : 'Owner access: only applications you own are visible.'}
            </p>
            <p>
              Applications visible in this session:{' '}
              {visibleApps.length ? visibleApps.join(', ') : 'none'}
            </p>
            <Table
              title="Portal users"
              options={{ paging: false, search: false }}
              columns={columns}
              data={rows}
            />
            <p>
              Admin group: <code>{ADMIN_GROUP_REF}</code>
            </p>
          </>
        ) : null}
      </Content>
    </Page>
  );
};

export const AccessPage = () => (
  <ErrorBoundary title="Access page failed to load">
    <AccessPageContent />
  </ErrorBoundary>
);
