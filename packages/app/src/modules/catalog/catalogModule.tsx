import {
  createFrontendModule,
  createRouteRef,
  PageBlueprint,
} from '@backstage/frontend-plugin-api';
import AppsIcon from '@material-ui/icons/Apps';

const applicationsRouteRef = createRouteRef();

/** Replaces the default catalog index so Applications opens on All. */
const applicationsPage = PageBlueprint.make({
  name: 'applications',
  params: {
    path: '/applications',
    title: 'Applications',
    icon: <AppsIcon />,
    routeRef: applicationsRouteRef,
    loader: async () => {
      const { ApplicationsPage } = await import('./ApplicationsPage');
      return <ApplicationsPage />;
    },
  },
});

export const catalogModule = createFrontendModule({
  pluginId: 'app',
  extensions: [applicationsPage],
});
