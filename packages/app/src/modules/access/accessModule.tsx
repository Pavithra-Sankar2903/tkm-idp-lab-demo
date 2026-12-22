import {
  createFrontendModule,
  createRouteRef,
  PageBlueprint,
} from '@backstage/frontend-plugin-api';
import AddCircleOutlineIcon from '@material-ui/icons/AddCircleOutline';

const nh44CreateRouteRef = createRouteRef();

/** Replaces the default Create page so non-admin users cannot open templates. */
const createPage = PageBlueprint.make({
  name: 'create',
  params: {
    path: '/create',
    title: 'Create',
    icon: <AddCircleOutlineIcon />,
    routeRef: nh44CreateRouteRef,
    loader: async () => {
      const { CreatePage } = await import('./CreatePage');
      return <CreatePage />;
    },
  },
});

export const accessModule = createFrontendModule({
  pluginId: 'app',
  extensions: [createPage],
});
