import { createBackend } from '@backstage/backend-defaults';
import { nh44ScmPlugin } from './plugins/nh44Scm';

/**
 * Jira Cloud Basic auth needs Base64("email:api_token"); anything else is treated
 * as anonymous and Jira answers 404 "No project could be found with key ...".
 * Runs before config is read, so JIRA_TOKEN may hold:
 *   - "email:api_token" (plain)          -> encoded
 *   - Base64("email:api_token")          -> kept
 *   - raw "ATATT..." with JIRA_EMAIL set -> encoded
 * A leading "Basic ", quotes and whitespace are stripped.
 */
function normalizeJiraToken(env: NodeJS.ProcessEnv = process.env) {
  const encode = (value: string) => Buffer.from(value, 'utf8').toString('base64');
  const raw = (env.JIRA_TOKEN ?? '')
    .trim()
    .replace(/^["']|["']$/g, '')
    .replace(/^Basic\s+/i, '')
    .trim();

  if (raw.includes('@') && raw.includes(':')) {
    env.JIRA_TOKEN = encode(raw);
    return;
  }

  const apiToken =
    env.JIRA_API_TOKEN?.trim() || (raw.startsWith('ATATT') ? raw : '');
  if ((!raw || raw.startsWith('ATATT')) && env.JIRA_EMAIL && apiToken) {
    env.JIRA_TOKEN = encode(`${env.JIRA_EMAIL.trim()}:${apiToken}`);
    return;
  }

  if (raw) {
    env.JIRA_TOKEN = raw;
  }
}

normalizeJiraToken();

const backend = createBackend();

backend.add(import('@backstage/plugin-app-backend'));
backend.add(import('@backstage/plugin-proxy-backend'));
// GitHub PAT credentials for Actions plugin
backend.add(nh44ScmPlugin);

// scaffolder plugin
backend.add(import('@backstage/plugin-scaffolder-backend'));
backend.add(import('@backstage/plugin-scaffolder-backend-module-github'));
backend.add(
  import('@backstage/plugin-scaffolder-backend-module-notifications'),
);

// techdocs plugin
backend.add(import('@backstage/plugin-techdocs-backend'));

// auth plugin — Microsoft Entra ID; Guest is only active when
// auth.providers.guest is set (app-config.local.yaml on localhost, never in EKS)
backend.add(import('@backstage/plugin-auth-backend'));
backend.add(import('@backstage/plugin-auth-backend-module-microsoft-provider'));
backend.add(import('@backstage/plugin-auth-backend-module-guest-provider'));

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
