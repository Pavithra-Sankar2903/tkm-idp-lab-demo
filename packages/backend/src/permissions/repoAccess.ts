import type {
  BackstageCredentials,
  BackstageUserInfo,
  UserInfoService,
} from '@backstage/backend-plugin-api';
import type { CatalogService } from '@backstage/plugin-catalog-node';
import { isNh44Admin, toRepoSlug } from './roles';

export class RepoAccessError extends Error {
  status: number;

  constructor(message: string, status = 403) {
    super(message);
    this.status = status;
  }
}

/**
 * Admins may open every GitHub repo. Other users may open a repo only when
 * they can read a catalog Component whose github.com/project-slug matches.
 */
export async function assertCanAccessRepo(options: {
  owner: string;
  repo: string;
  credentials: BackstageCredentials;
  userInfo: UserInfoService;
  catalog: CatalogService;
}): Promise<BackstageUserInfo> {
  const { owner, repo, credentials, userInfo, catalog } = options;
  const info = await userInfo.getUserInfo(credentials);

  if (isNh44Admin(info)) {
    return info;
  }

  const slug = toRepoSlug(owner, repo);
  // Catalog permission filtering already limits this list to owned components.
  const { items } = await catalog.getEntities(
    {
      filter: { kind: 'Component' },
      fields: ['metadata.name', 'metadata.annotations'],
    },
    { credentials },
  );

  const allowed = items.some(entity => {
    const projectSlug =
      entity.metadata.annotations?.['github.com/project-slug']?.toLowerCase();
    return projectSlug === slug;
  });

  if (!allowed) {
    throw new RepoAccessError(
      `You do not have access to application repository ${owner}/${repo}.`,
    );
  }

  return info;
}

/** Catalog registration and GitHub catalog-info PRs are admin-only. */
export async function assertIsNh44Admin(options: {
  credentials: BackstageCredentials;
  userInfo: UserInfoService;
}): Promise<void> {
  const info = await options.userInfo.getUserInfo(options.credentials);
  if (!isNh44Admin(info)) {
    throw new RepoAccessError(
      'Only NH44 admins can onboard or register applications.',
    );
  }
}
