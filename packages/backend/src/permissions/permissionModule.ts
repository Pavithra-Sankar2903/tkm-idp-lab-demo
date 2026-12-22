import { createBackendModule } from '@backstage/backend-plugin-api';
import { policyExtensionPoint } from '@backstage/plugin-permission-node/alpha';
import { Nh44PermissionPolicy } from './Nh44PermissionPolicy';

/**
 * Replaces the allow-all permission policy with NH44 admin/owner rules.
 */
const nh44PermissionPolicyModule = createBackendModule({
  pluginId: 'permission',
  moduleId: 'nh44-policy',
  register(reg) {
    reg.registerInit({
      deps: { policy: policyExtensionPoint },
      async init({ policy }) {
        policy.setPolicy(new Nh44PermissionPolicy());
      },
    });
  },
});

export default nh44PermissionPolicyModule;
