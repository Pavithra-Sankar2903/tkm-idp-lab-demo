import { useEffect, useState } from 'react';
import { identityApiRef, useApi } from '@backstage/core-plugin-api';
import { isNh44Admin } from './roles';

export type Nh44AccessState = {
  loading: boolean;
  isAdmin: boolean;
  userEntityRef?: string;
  ownershipEntityRefs: string[];
};

/** Loads the signed-in identity and whether that user is an NH44 admin. */
export function useNh44Access(): Nh44AccessState {
  const identityApi = useApi(identityApiRef);
  const [state, setState] = useState<Nh44AccessState>({
    loading: true,
    isAdmin: false,
    ownershipEntityRefs: [],
  });

  useEffect(() => {
    let cancelled = false;

    identityApi
      .getBackstageIdentity()
      .then(identity => {
        if (cancelled) {
          return;
        }
        setState({
          loading: false,
          isAdmin: isNh44Admin(identity),
          userEntityRef: identity.userEntityRef,
          ownershipEntityRefs: identity.ownershipEntityRefs ?? [],
        });
      })
      .catch(() => {
        if (!cancelled) {
          setState({
            loading: false,
            isAdmin: false,
            ownershipEntityRefs: [],
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [identityApi]);

  return state;
}
