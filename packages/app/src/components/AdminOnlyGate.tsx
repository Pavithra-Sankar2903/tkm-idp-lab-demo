import type { ReactNode } from 'react';
import {
  Content,
  Header,
  Page,
  Progress,
} from '@backstage/core-components';
import { useNh44Access } from '../modules/access/useNh44Access';

type AdminOnlyGateProps = {
  title: string;
  children: ReactNode;
};

/**
 * Blocks admin-only portal pages for application owners and guest users.
 * Backend permission checks still apply if a request reaches the API.
 */
export const AdminOnlyGate = ({ title, children }: AdminOnlyGateProps) => {
  const access = useNh44Access();

  if (access.loading) {
    return <Progress />;
  }

  if (!access.isAdmin) {
    return (
      <Page themeId="tool">
        <Header title={title} />
        <Content>
          <p>
            Only NH44 admins can use {title}. Open Applications to view the
            services you own.
          </p>
        </Content>
      </Page>
    );
  }

  return <>{children}</>;
};
