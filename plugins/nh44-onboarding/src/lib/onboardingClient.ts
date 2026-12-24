import type { DiscoveryApi, FetchApi } from '@backstage/core-plugin-api';
import {
  buildCatalogInfoYaml,
  parseGithubRepoUrl,
  type CatalogInfoInput,
} from './buildCatalogInfoYaml';

/** GitHub organization that onboarding is allowed to touch. */
export const GITHUB_ORG = 'tkm-main-org';

export type OrgRepo = {
  name: string;
  description: string;
  defaultBranch: string;
  archived: boolean;
  private: boolean;
  url: string;
};

export type OnboardStatus =
  | 'registered'
  | 'already-registered'
  | 'pr-opened'
  | 'created'
  | 'failed';

export type OnboardResult = {
  status: OnboardStatus;
  detail: string;
  /** Pull request or repository URL to open next. */
  link?: string;
};

/** Everything needed to describe one application in catalog-info.yaml. */
export type OnboardInput = Omit<CatalogInfoInput, 'branch'> & {
  branch?: string;
};

type Parsed = { text: string; data: any };

async function parseResponse(res: Response): Promise<Parsed> {
  const text = await res.text();
  try {
    return { text, data: JSON.parse(text) };
  } catch {
    return { text, data: null };
  }
}

function failureText(res: Response, { text, data }: Parsed): string {
  const message =
    data?.detail ||
    data?.error?.message ||
    (typeof data?.error === 'string' ? data.error : '') ||
    data?.message;
  return message || text.slice(0, 300) || res.statusText;
}

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

/** Typed wrapper around the nh44-scm and catalog backends used by onboarding. */
export function createOnboardingClient(
  discoveryApi: DiscoveryApi,
  fetchApi: FetchApi,
) {
  const scm = () => discoveryApi.getBaseUrl('nh44-scm');
  const catalog = () => discoveryApi.getBaseUrl('catalog');

  const repoPath = (owner: string, repo: string) =>
    `${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;

  const client = {
    /** True when the backend treats the signed-in user as an NH44 admin. */
    async isAdmin(): Promise<boolean> {
      const res = await fetchApi.fetch(`${await scm()}/access`);
      if (!res.ok) {
        return false;
      }
      const { data } = await parseResponse(res);
      return Boolean(data?.isAdmin);
    },

    async listOrgRepos(org: string = GITHUB_ORG): Promise<OrgRepo[]> {
      const res = await fetchApi.fetch(
        `${await scm()}/orgs/${encodeURIComponent(org)}/repos`,
      );
      const parsed = await parseResponse(res);
      if (!res.ok) {
        throw new Error(failureText(res, parsed));
      }
      return parsed.data?.repos ?? [];
    },

    async createRepo(
      name: string,
      description: string,
      org: string = GITHUB_ORG,
    ): Promise<{ name: string; url: string; defaultBranch: string }> {
      const res = await fetchApi.fetch(
        `${await scm()}/orgs/${encodeURIComponent(org)}/repos`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name, description }),
        },
      );
      const parsed = await parseResponse(res);
      if (!res.ok) {
        throw new Error(failureText(res, parsed));
      }
      return parsed.data;
    },

    async getDefaultBranch(owner: string, repo: string): Promise<string> {
      const res = await fetchApi.fetch(
        `${await scm()}/repos/${repoPath(owner, repo)}`,
      );
      const parsed = await parseResponse(res);
      if (!res.ok) {
        throw new Error(failureText(res, parsed));
      }
      return parsed.data?.default_branch || 'main';
    },

    /** True when catalog-info.yaml exists in the repository root. */
    async hasCatalogFile(
      owner: string,
      repo: string,
      branch: string,
    ): Promise<boolean> {
      const res = await fetchApi.fetch(
        `${await scm()}/repos/${repoPath(
          owner,
          repo,
        )}/contents?path=catalog-info.yaml&ref=${encodeURIComponent(branch)}`,
      );
      if (res.status === 404) {
        return false;
      }
      const parsed = await parseResponse(res);
      if (!res.ok) {
        throw new Error(failureText(res, parsed));
      }
      return true;
    },

    /** Register catalog-info.yaml as a catalog location. */
    async registerLocation(
      owner: string,
      repo: string,
      branch: string,
    ): Promise<'registered' | 'already-registered'> {
      const res = await fetchApi.fetch(`${await catalog()}/locations`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'url',
          target: `https://github.com/${owner}/${repo}/blob/${branch}/catalog-info.yaml`,
        }),
      });
      if (res.status === 409) {
        return 'already-registered';
      }
      const parsed = await parseResponse(res);
      if (!res.ok) {
        throw new Error(failureText(res, parsed));
      }
      return 'registered';
    },

    /** Open a pull request (or commit directly) with the generated YAML. */
    async commitCatalogInfo(
      owner: string,
      repo: string,
      input: OnboardInput,
      branch: string,
      directCommit = false,
    ): Promise<{ prUrl?: string }> {
      const title = `Add catalog-info.yaml for ${input.name}`;
      const res = await fetchApi.fetch(
        `${await scm()}/repos/${repoPath(owner, repo)}/catalog-info/pr`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            content: buildCatalogInfoYaml({ ...input, branch }),
            baseBranch: branch,
            directCommit,
            title,
            commitMessage: title,
            body: [
              'Developer-entered Backstage catalog metadata.',
              '',
              `- Component: \`${input.name}\``,
              `- Domain: ${input.domain}`,
              `- Owner: ${input.owner}`,
              '',
              'After merge, the GitHub catalog provider will import this into Applications.',
            ].join('\n'),
          }),
        },
      );
      const parsed = await parseResponse(res);
      if (!res.ok) {
        throw new Error(failureText(res, parsed));
      }
      return { prUrl: parsed.data?.prUrl };
    },

    /**
     * Onboard one existing repository: register its catalog-info.yaml when it
     * has one, otherwise open a pull request that adds it.
     */
    async onboardRepository(input: OnboardInput): Promise<OnboardResult> {
      try {
        const parsed = parseGithubRepoUrl(input.repoUrl);
        if (!parsed) {
          return { status: 'failed', detail: 'Not a GitHub repository URL.' };
        }
        const { owner, repo } = parsed;
        const branch =
          input.branch?.trim() || (await client.getDefaultBranch(owner, repo));

        if (await client.hasCatalogFile(owner, repo, branch)) {
          const status = await client.registerLocation(owner, repo, branch);
          return {
            status,
            detail:
              status === 'registered'
                ? 'catalog-info.yaml found and registered.'
                : 'Already registered in the catalog.',
          };
        }

        const { prUrl } = await client.commitCatalogInfo(
          owner,
          repo,
          input,
          branch,
        );
        return {
          status: 'pr-opened',
          detail: 'No catalog-info.yaml found. Pull request opened.',
          link: prUrl,
        };
      } catch (err: any) {
        return { status: 'failed', detail: err?.message || String(err) };
      }
    },

    /** Create a repository, commit catalog-info.yaml, and register it. */
    async createService(
      repoName: string,
      input: OnboardInput,
    ): Promise<OnboardResult> {
      try {
        const created = await client.createRepo(repoName, input.description);
        const branch = created.defaultBranch || 'main';
        const repoUrl = created.url;
        const service = { ...input, repoUrl };

        // The default branch can take a moment to become writable.
        let lastError: unknown;
        for (let attempt = 0; attempt < 5; attempt += 1) {
          try {
            await client.commitCatalogInfo(
              GITHUB_ORG,
              created.name,
              service,
              branch,
              true,
            );
            lastError = undefined;
            break;
          } catch (err) {
            lastError = err;
            await sleep(1500);
          }
        }
        if (lastError) {
          throw lastError;
        }

        const status = await client.registerLocation(
          GITHUB_ORG,
          created.name,
          branch,
        );
        return {
          status: status === 'registered' ? 'created' : status,
          detail: `Repository ${GITHUB_ORG}/${created.name} created and registered.`,
          link: repoUrl,
        };
      } catch (err: any) {
        return { status: 'failed', detail: err?.message || String(err) };
      }
    },
  };

  return client;
}

export type OnboardingClient = ReturnType<typeof createOnboardingClient>;
