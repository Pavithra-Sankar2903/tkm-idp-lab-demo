import { createApp } from '@backstage/frontend-defaults';
import catalogPlugin from '@backstage/plugin-catalog/alpha';
import jfrogArtifactoryPlugin from '@backstage-community/plugin-jfrog-artifactory';
import jiraPlugin from '@roadiehq/backstage-plugin-jira/alpha';
import githubActionsPlugin from '@backstage-community/plugin-github-actions/alpha';
import argoCdPlugin from '@roadiehq/backstage-plugin-argo-cd/alpha';
import confluencePlugin from '@backstage-community/plugin-confluence/alpha';
import grafanaPlugin from '@backstage-community/plugin-grafana/alpha';
import { navModule } from './modules/nav';
import { homeModule } from './modules/home';
import { scmAuthModule } from './modules/scmAuth';
import { argoCdFixModule } from './modules/argocd';
import { githubRepoTreeModule } from './modules/githubRepoTree';
import { securityInsightsModule } from './modules/securityInsights';
import { grafanaDashboardModule } from './modules/grafana';
import { signInModule } from './modules/signIn';
import { themeModule } from './modules/theme';
import { portalModule } from './modules/portal';
import { accessModule } from './modules/access';
import { catalogModule } from './modules/catalog';
import { catalogBackModule, techdocsBackModule } from './modules/backNav';
import { nh44OnboardingPlugin } from '@internal/plugin-nh44-onboarding';

export default createApp({
  features: [
    catalogPlugin,
    navModule,
    homeModule,
    // NH44 mockup primary menus (Coming soon pages)
    portalModule,
    // Admin-only Create page for scaffolder templates
    accessModule,
    // Applications index defaults to All so admins can list every app
    catalogModule,
    // Back buttons on entity and TechDocs pages
    catalogBackModule,
    techdocsBackModule,
    // Single + bulk application onboarding
    nh44OnboardingPlugin,
    // NH44 light theme (BackStage-Mockup tokens)
    themeModule,
    // NH44 sign-in (guest locally, Microsoft Entra ID in production)
    signInModule,
    // PAT-based ScmAuth for GitHub Actions (works after Entra or with backend token)
    scmAuthModule,
    jfrogArtifactoryPlugin,
    jiraPlugin,
    githubActionsPlugin,
    argoCdPlugin,
    // Override blank ArgoCdPage (null when API returns []) with warning + cards
    argoCdFixModule,
    // Confluence results in Search (indexed by backend collator)
    confluencePlugin,
    // Browse GitHub folder structure on the entity
    githubRepoTreeModule,
    // CodeQL / GitHub code scanning alerts
    securityInsightsModule,
    // Grafana alerts card on Overview; dashboards embed in Grafana tab
    grafanaPlugin,
    grafanaDashboardModule,
  ],
});

