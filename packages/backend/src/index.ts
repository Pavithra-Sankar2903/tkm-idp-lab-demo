import { createBackend } from '@backstage/backend-defaults';
import { nh44ScmPlugin } from './plugins/nh44Scm';
import { normalizeJiraToken } from './jiraToken';

normalizeJiraToken();

const backend = createBackend();

backend.add(import('@backstage/plugin-app-backend'));
backend.add(import('@backstage/plugin-proxy-backend'));
// GitHub PAT credentials for Actions plugin (Guest login)
backend.add(nh44ScmPlugin);

// scaffolder plugin
backend.add(import('@backstage/plugin-scaffolder-backend'));
backend.add(import('@backstage/plugin-scaffolder-backend-module-github'));
backend.add(
  import('@backstage/plugin-scaffolder-backend-module-notifications'),
);

// techdocs plugin
backend.add(import('@backstage/plugin-techdocs-backend'));

// auth plugin
backend.add(import('@backstage/plugin-auth-backend'));
backend.add(import('@backstage/plugin-auth-backend-module-guest-provider'));
// Microsoft Entra ID (Azure AD)
backend.add(import('@backstage/plugin-auth-backend-module-microsoft-provider'));

// catalog plugin
backend.add(import('@backstage/plugin-catalog-backend'));
backend.add(
  import('@backstage/plugin-catalog-backend-module-scaffolder-entity-model'),
);
backend.add(import('@backstage/plugin-catalog-backend-module-logs'));
// GitHub org catalog provider (needs GITHUB_TOKEN + catalog.providers.github)
backend.add(import('@backstage/plugin-catalog-backend-module-github'));

// permission plugin
backend.add(import('@backstage/plugin-permission-backend'));
backend.add(
  import('@backstage/plugin-permission-backend-module-allow-all-policy'),
);

// search plugin
backend.add(import('@backstage/plugin-search-backend'));
backend.add(import('@backstage/plugin-search-backend-module-pg'));
backend.add(import('@backstage/plugin-search-backend-module-catalog'));
backend.add(import('@backstage/plugin-search-backend-module-techdocs'));
// Confluence Cloud → Backstage Search (needs JIRA_EMAIL + JIRA_API_TOKEN)
backend.add(
  import(
    '@backstage-community/plugin-search-backend-module-confluence-collator'
  ),
);

// kubernetes plugin
backend.add(import('@backstage/plugin-kubernetes-backend'));

// user settings plugin
backend.add(import('@backstage/plugin-user-settings-backend'));

// notifications and signals plugins
backend.add(import('@backstage/plugin-notifications-backend'));
backend.add(import('@backstage/plugin-signals-backend'));

// mcp actions plugin
backend.add(import('@backstage/plugin-mcp-actions-backend'));

// Argo CD (Roadie) — needs ARGOCD_URL + ARGOCD_TOKEN
backend.add(import('@roadiehq/backstage-plugin-argo-cd-backend'));

backend.start();
