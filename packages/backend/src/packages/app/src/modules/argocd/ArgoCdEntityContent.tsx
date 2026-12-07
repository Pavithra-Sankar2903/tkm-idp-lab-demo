import { Grid } from '@material-ui/core';
import { Content, WarningPanel } from '@backstage/core-components';
import { configApiRef, useApi } from '@backstage/core-plugin-api';
import {
  EntityArgoCDHistoryCard,
  EntityArgoCDOverviewCard,
} from '@roadiehq/backstage-plugin-argo-cd';

export const ArgoCdEntityContent = () => {
  const configApi = useApi(configApiRef);
  const baseUrl = configApi.getOptionalString('argocd.baseUrl') ?? '';
  const urlMissing =
    !baseUrl ||
    baseUrl.includes('argocd.invalid') ||
    baseUrl.includes('REPLACE');

  return (
    <Content>
      {urlMissing && (
        <WarningPanel
          title="Argo CD server URL is not configured"
          severity="warning"
        >
          Set <code>ARGOCD_URL</code> in{' '}
          <code>scripts/secrets.local.json</code> to your Argo CD base URL (no
          trailing slash), then restart with{' '}
          <code>. .\scripts\load-env.ps1; yarn start</code>. The 304 responses
          are normal browser cache; the empty panel was because the API returned
          no apps.
        </WarningPanel>
      )}
      <Grid container spacing={3}>
        <Grid item xs={12}>
          <EntityArgoCDOverviewCard />
        </Grid>
        <Grid item xs={12}>
          <EntityArgoCDHistoryCard />
        </Grid>
      </Grid>
    </Content>
  );
};
