import { createFrontendModule } from '@backstage/frontend-plugin-api';
import { SignInPageBlueprint } from '@backstage/plugin-app-react';

/**
 * NH44 mockup-styled sign-in page — guest (local) and Microsoft Entra ID.
 */
const signInPage = SignInPageBlueprint.make({
  params: {
    loader: async () => {
      const { Nh44GuestSignInPage } = await import('./Nh44GuestSignInPage');
      return props => <Nh44GuestSignInPage {...props} />;
    },
  },
});

export const signInModule = createFrontendModule({
  pluginId: 'app',
  extensions: [signInPage],
});
