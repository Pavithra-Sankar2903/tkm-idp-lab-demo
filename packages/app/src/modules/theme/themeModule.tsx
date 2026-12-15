import { createFrontendModule } from '@backstage/frontend-plugin-api';
import { ThemeBlueprint } from '@backstage/plugin-app-react';
import { nh44AppTheme } from './nh44Theme';

/**
 * Registers the NH44 light theme from the BackStage-Mockup design tokens.
 */
export const themeModule = createFrontendModule({
  pluginId: 'app',
  extensions: [
    ThemeBlueprint.make({
      name: 'nh44',
      params: {
        theme: nh44AppTheme,
      },
    }),
  ],
});
