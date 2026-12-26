import {
  createFrontendModule,
  PluginHeaderActionBlueprint,
} from '@backstage/frontend-plugin-api';
import { BackButton } from './BackButton';

/**
 * Back buttons in plugin headers. The default catalog index is disabled, so
 * the header's "Catalog" link would otherwise point at the entity page itself.
 */
export const catalogBackModule = createFrontendModule({
  pluginId: 'catalog',
  extensions: [
    PluginHeaderActionBlueprint.make({
      name: 'back',
      params: {
        loader: async () => <BackButton fallbackPath="/applications" />,
      },
    }),
  ],
});

export const techdocsBackModule = createFrontendModule({
  pluginId: 'techdocs',
  extensions: [
    PluginHeaderActionBlueprint.make({
      name: 'back',
      params: {
        loader: async () => <BackButton fallbackPath="/docs" />,
      },
    }),
  ],
});
