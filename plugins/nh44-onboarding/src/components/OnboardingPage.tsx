import { useCallback, useEffect, useMemo, useState } from 'react';
import { Content, Header, Page, Progress } from '@backstage/core-components';
import {
  discoveryApiRef,
  fetchApiRef,
  useApi,
} from '@backstage/core-plugin-api';
import { DOMAINS } from '../data/templates';
import {
  buildCatalogInfoYaml,
  parseGithubRepoUrl,
} from '../lib/buildCatalogInfoYaml';
import { createOnboardingClient } from '../lib/onboardingClient';
import { BulkFileWizard } from './BulkFileWizard';
import { BulkOrgWizard } from './BulkOrgWizard';
import { NewServiceWizard } from './NewServiceWizard';
import { useOnboardingStyles } from './styles';

type PathId = 'existing' | 'new' | 'bulk-file' | 'bulk-org' | '';

type ExistingDraft = {
  name: string;
  description: string;
  tags: string;
  repoUrl: string;
  branch: string;
  domain: string;
  owner: string;
  jiraProjectKey: string;
  componentType: string;
  lifecycle: string;
  assessed: boolean;
};

type StyleClasses = ReturnType<typeof useOnboardingStyles>;

type RepoCheck = {
  label: string;
  status: 'ok' | 'warn' | 'bad';
  detail: string;
};

/** spec.owner without a kind defaults to Group in Backstage. */
function parseOwnerRef(ref: string) {
  const match = ref.match(/^(?:([\w-]+):)?(?:([\w-]+)\/)?(.+)$/);
  return {
    kind: (match?.[1] || 'group').toLowerCase(),
    namespace: match?.[2] || 'default',
    name: match?.[3] || ref,
  };
}

function catalogErrorText(text: string, fallback: string) {
  try {
    const data = JSON.parse(text);
    return data?.error?.message || data?.detail || data?.message || fallback;
  } catch {
    return text.slice(0, 300) || fallback;
  }
}

const PathChooser = ({
  onPick,
  classes,
}: {
  onPick: (path: PathId) => void;
  classes: StyleClasses;
}) => (
  <div className={classes.pathGrid}>
    <button
      type="button"
      className={classes.pathCard}
      onClick={() => onPick('existing')}
    >
      <span className={classes.kicker}>Single</span>
      <strong>Existing repository</strong>
      <span className={classes.hint}>
        Assess a GitHub repository already in the configured organization.
      </span>
    </button>
    <button
      type="button"
      className={classes.pathCard}
      onClick={() => onPick('new')}
    >
      <span className={classes.kicker}>Single</span>
      <strong>New service</strong>
      <span className={classes.hint}>
        Create a new private repository in the organization and register it.
      </span>
    </button>
    <button
      type="button"
      className={classes.pathCard}
      onClick={() => onPick('bulk-file')}
    >
      <span className={classes.kicker}>Bulk</span>
      <strong>Template file</strong>
      <span className={classes.hint}>Download CSV, fill it, and upload.</span>
    </button>
    <button
      type="button"
      className={classes.pathCard}
      onClick={() => onPick('bulk-org')}
    >
      <span className={classes.kicker}>Bulk</span>
      <strong>GitHub organization</strong>
      <span className={classes.hint}>
        Choose repositories from the configured GitHub organization.
      </span>
    </button>
  </div>
);

const ExistingWizard = ({
  onBack,
  classes,
}: {
  onBack: () => void;
  classes: StyleClasses;
}) => {
  const discoveryApi = useApi(discoveryApiRef);
  const fetchApi = useApi(fetchApiRef);
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [prUrl, setPrUrl] = useState<string | null>(null);
  // check = ask for repo, found = catalog-info.yaml exists, missing = build + PR
  const [mode, setMode] = useState<'check' | 'found' | 'missing'>('check');
  const [foundYaml, setFoundYaml] = useState('');
  const [registered, setRegistered] = useState(false);
  const [checks, setChecks] = useState<RepoCheck[]>([]);
  const [draft, setDraft] = useState<ExistingDraft>({
    name: '',
    description: '',
    tags: '',
    repoUrl: '',
    branch: 'main',
    domain: DOMAINS[0],
    owner: '',
    jiraProjectKey: '',
    componentType: 'service',
    lifecycle: 'production',
    assessed: false,
  });
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const yamlPreview = useMemo(() => buildCatalogInfoYaml(draft), [draft]);

  const analyse = () => {
    if (!draft.repoUrl.trim()) {
      setError('Repository URL is required.');
      return;
    }
    if (!parseGithubRepoUrl(draft.repoUrl)) {
      setError('Repository URL must be a GitHub URL (github.com/owner/repo).');
      return;
    }
    if (!draft.name.trim()) {
      setError('Application name is required for catalog-info.yaml.');
      return;
    }
    if (!draft.owner.trim()) {
      setError('Owner is required (Backstage user or group).');
      return;
    }
    setDraft(prev => ({ ...prev, assessed: true }));
    setError(null);
    setMessage(null);
    setStep(1);
  };

  const createCatalogPr = useCallback(async () => {
    const parsed = parseGithubRepoUrl(draft.repoUrl);
    if (!parsed) {
      setError('Invalid GitHub repository URL.');
      return;
    }
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const base = await discoveryApi.getBaseUrl('nh44-scm');
      const res = await fetchApi.fetch(
        `${base}/repos/${encodeURIComponent(parsed.owner)}/${encodeURIComponent(
          parsed.repo,
        )}/catalog-info/pr`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            content: buildCatalogInfoYaml(draft),
            baseBranch: draft.branch || 'main',
            title: `Add catalog-info.yaml for ${draft.name}`,
            commitMessage: `Add catalog-info.yaml for ${draft.name}`,
            body: [
              'Developer-entered Backstage catalog metadata.',
              '',
              `- Component: \`${draft.name}\``,
              `- Domain: ${draft.domain}`,
              `- Owner: ${draft.owner}`,
              '',
              'After merge, the GitHub catalog provider will import this into Applications.',
            ].join('\n'),
          }),
        },
      );
      const text = await res.text();
      let data: any = null;
      try {
        data = JSON.parse(text);
      } catch {
        data = null;
      }
      if (!res.ok) {
        throw new Error(
          data?.detail || data?.error || text.slice(0, 300) || res.statusText,
        );
      }
      setPrUrl(data?.prUrl || null);
      setMessage(
        data?.updatedExisting
          ? 'Pull request opened to update catalog-info.yaml.'
          : 'Pull request opened to add catalog-info.yaml.',
      );
      setStep(3);
    } catch (err: any) {
      setError(err?.message || String(err));
    } finally {
      setBusy(false);
    }
  }, [discoveryApi, draft, fetchApi]);

  /** Dry-run the file through the real catalog, then check key annotations. */
  const validateCatalogFile = useCallback(
    async (
      repo: { owner: string; repo: string },
      branch: string,
    ): Promise<RepoCheck[]> => {
      const results: RepoCheck[] = [];
      const catalogBase = await discoveryApi.getBaseUrl('catalog');
      const target = `https://github.com/${repo.owner}/${repo.repo}/blob/${branch}/catalog-info.yaml`;
      const dryRes = await fetchApi.fetch(
        `${catalogBase}/locations?dryRun=true`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ type: 'url', target }),
        },
      );
      const dryText = await dryRes.text();
      if (!dryRes.ok) {
        results.push({
          label: 'catalog-info.yaml',
          status: 'bad',
          detail: catalogErrorText(
            dryText,
            `Catalog validation failed (${dryRes.status}).`,
          ),
        });
        return results;
      }

      const dry = JSON.parse(dryText);
      const entities: any[] = (dry.entities || []).filter(
        (e: any) => e.kind !== 'Location',
      );
      const entity =
        entities.find(e => e.kind === 'Component') || entities[0] || null;
      if (!entity) {
        results.push({
          label: 'catalog-info.yaml',
          status: 'bad',
          detail: 'File parsed but contains no catalog entities.',
        });
        return results;
      }
      results.push({
        label: 'catalog-info.yaml',
        status: 'ok',
        detail: `Valid · ${entities
          .map(e => `${e.kind}:${e.metadata.name}`)
          .join(', ')}${dry.exists ? ' · already registered' : ''}`,
      });

      const expected = `${repo.owner}/${repo.repo}`.toLowerCase();
      const annotations = entity.metadata?.annotations || {};
      const slug = annotations['github.com/project-slug'];
      results.push(
        !slug
          ? {
              label: 'github.com/project-slug',
              status: 'warn',
              detail: `Missing. Add "github.com/project-slug: ${repo.owner}/${repo.repo}".`,
            }
          : slug.toLowerCase() === expected
          ? { label: 'github.com/project-slug', status: 'ok', detail: slug }
          : {
              label: 'github.com/project-slug',
              status: 'warn',
              detail: `"${slug}" does not match ${repo.owner}/${repo.repo}.`,
            },
      );

      const source = annotations['backstage.io/source-location'];
      if (source && !String(source).toLowerCase().includes(`github.com/${expected}`)) {
        results.push({
          label: 'backstage.io/source-location',
          status: 'warn',
          detail: `Points to another repository: ${source}`,
        });
      }

      const owner = entity.spec?.owner ? String(entity.spec.owner) : '';
      if (!owner) {
        results.push({
          label: 'spec.owner',
          status: 'bad',
          detail: 'Missing spec.owner.',
        });
      } else {
        const ref = parseOwnerRef(owner);
        const ownerRes = await fetchApi.fetch(
          `${catalogBase}/entities/by-name/${encodeURIComponent(
            ref.kind,
          )}/${encodeURIComponent(ref.namespace)}/${encodeURIComponent(
            ref.name,
          )}`,
        );
        results.push(
          ownerRes.ok
            ? { label: 'spec.owner', status: 'ok', detail: owner }
            : {
                label: 'spec.owner',
                status: 'warn',
                detail: `"${owner}" is not in the catalog. Add the user on the Access page or use an existing group.`,
              },
        );
      }
      return results;
    },
    [discoveryApi, fetchApi],
  );

  /** Look for catalog-info.yaml in the repo root on the chosen branch. */
  const checkRepo = useCallback(async () => {
    const parsed = parseGithubRepoUrl(draft.repoUrl);
    if (!parsed) {
      setError('Repository URL must be a GitHub URL (github.com/owner/repo).');
      return;
    }
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const base = await discoveryApi.getBaseUrl('nh44-scm');
      const ref = encodeURIComponent(draft.branch.trim() || 'main');
      const res = await fetchApi.fetch(
        `${base}/repos/${encodeURIComponent(parsed.owner)}/${encodeURIComponent(
          parsed.repo,
        )}/contents?path=catalog-info.yaml&ref=${ref}`,
      );
      if (res.status === 404) {
        setMode('missing');
        return;
      }
      const text = await res.text();
      let data: any = null;
      try {
        data = JSON.parse(text);
      } catch {
        data = null;
      }
      if (!res.ok) {
        throw new Error(
          data?.detail || data?.error || text.slice(0, 300) || res.statusText,
        );
      }
      const b64 = String(data?.content || '').replace(/\s/g, '');
      const yaml = b64
        ? new TextDecoder().decode(
            Uint8Array.from(atob(b64), c => c.charCodeAt(0)),
          )
        : '';
      setFoundYaml(yaml);
      setRegistered(false);
      setChecks(await validateCatalogFile(parsed, draft.branch.trim() || 'main'));
      setMode('found');
    } catch (err: any) {
      setError(err?.message || String(err));
    } finally {
      setBusy(false);
    }
  }, [discoveryApi, draft.branch, draft.repoUrl, fetchApi, validateCatalogFile]);

  /** Register the existing catalog-info.yaml as a catalog location. */
  const registerLocation = useCallback(async () => {
    const parsed = parseGithubRepoUrl(draft.repoUrl);
    if (!parsed) {
      setError('Invalid GitHub repository URL.');
      return;
    }
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const base = await discoveryApi.getBaseUrl('catalog');
      const branch = draft.branch.trim() || 'main';
      const target = `https://github.com/${parsed.owner}/${parsed.repo}/blob/${branch}/catalog-info.yaml`;
      const res = await fetchApi.fetch(`${base}/locations`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'url', target }),
      });
      const text = await res.text();
      if (res.status === 409) {
        setMessage('This application is already registered in the catalog.');
        setRegistered(true);
        return;
      }
      if (!res.ok) {
        let detail = text.slice(0, 300);
        try {
          const parsedErr = JSON.parse(text);
          detail = parsedErr?.error?.message || parsedErr?.message || detail;
        } catch {
          // keep raw text
        }
        throw new Error(detail || res.statusText);
      }
      setMessage('Registered. The application will appear under Applications.');
      setRegistered(true);
    } catch (err: any) {
      setError(err?.message || String(err));
    } finally {
      setBusy(false);
    }
  }, [discoveryApi, draft.branch, draft.repoUrl, fetchApi]);

  const hasBlockingCheck = checks.some(c => c.status === 'bad');

  const stepLabels =
    mode === 'missing'
      ? ['Catalog details', 'Preview', 'GitHub PR']
      : ['Repository', 'Register'];
  const activeStep = mode === 'missing' ? step : registered ? 1 : 0;

  return (
    <div className={classes.wizard}>
      <div className={classes.stepper}>
        {stepLabels.map((label, index) => (
          <span
            key={label}
            className={`${classes.step} ${
              index === activeStep
                ? classes.stepOn
                : index < activeStep
                ? classes.stepDone
                : ''
            }`}
          >
            {label}
          </span>
        ))}
      </div>
      <button
        type="button"
        className={`${classes.btn} ${classes.btnGhost}`}
        onClick={onBack}
      >
        All onboarding paths
      </button>

      {mode === 'check' && (
        <>
          <p className={classes.hint}>
            Enter the GitHub repository. If it already has a{' '}
            <strong>catalog-info.yaml</strong> in the root, we register it
            directly. If not, you can enter the details and we open a PR.
          </p>
          <div className={classes.field}>
            <label>Repository URL</label>
            <input
              value={draft.repoUrl}
              placeholder="https://github.com/tkm-main-org/your-service"
              onChange={e => setDraft({ ...draft, repoUrl: e.target.value })}
            />
          </div>
          <div className={classes.field}>
            <label>Branch</label>
            <input
              value={draft.branch}
              onChange={e => setDraft({ ...draft, branch: e.target.value })}
            />
          </div>
          <div className={classes.actions}>
            <button
              type="button"
              className={`${classes.btn} ${classes.btnPrimary}`}
              onClick={checkRepo}
              disabled={busy || !draft.repoUrl.trim()}
            >
              {busy ? 'Checking…' : 'Check repository'}
            </button>
          </div>
        </>
      )}

      {mode === 'found' && (
        <>
          <div className={classes.hint}>
            {draft.repoUrl} · {draft.branch || 'main'}
          </div>
          {checks.map(check => (
            <div key={check.label} className={classes.check}>
              <i
                className={`${classes.dot} ${
                  check.status === 'ok'
                    ? classes.dotOk
                    : check.status === 'bad'
                    ? classes.dotBad
                    : ''
                }`}
              />
              <div>
                <strong>{check.label}</strong>
                <div className={classes.hint}>{check.detail}</div>
              </div>
            </div>
          ))}
          {hasBlockingCheck && (
            <p className={classes.hint}>
              Fix the items marked red in GitHub, then click Re-check.
            </p>
          )}
          {foundYaml && (
            <pre className={classes.mono} style={{ whiteSpace: 'pre-wrap' }}>
              {foundYaml}
            </pre>
          )}
          {!registered && (
            <div className={classes.actions}>
              <button
                type="button"
                className={`${classes.btn} ${classes.btnGhost}`}
                onClick={() => setMode('check')}
                disabled={busy}
              >
                Back
              </button>
              <button
                type="button"
                className={`${classes.btn} ${classes.btnGhost}`}
                onClick={checkRepo}
                disabled={busy}
              >
                Re-check
              </button>
              <button
                type="button"
                className={`${classes.btn} ${classes.btnPrimary}`}
                onClick={registerLocation}
                disabled={busy || hasBlockingCheck}
              >
                {busy ? 'Registering…' : 'Register in catalog'}
              </button>
            </div>
          )}
          {registered && message && (
            <div className={`${classes.banner} ${classes.bannerOk}`}>
              {message} <a href="/applications">Open Applications</a>
            </div>
          )}
        </>
      )}

      {mode === 'missing' && step === 0 && (
        <>
          <p className={classes.hint}>
            No catalog-info.yaml found in the repository root. Enter the fields
            below and we create a GitHub pull request with that file.
          </p>
          <div className={classes.field}>
            <label>Application name (metadata.name)</label>
            <input
              value={draft.name}
              placeholder="my-service"
              onChange={e => setDraft({ ...draft, name: e.target.value })}
            />
          </div>
          <div className={classes.field}>
            <label>Description</label>
            <textarea
              value={draft.description}
              onChange={e =>
                setDraft({ ...draft, description: e.target.value })
              }
            />
          </div>
          <div className={classes.field}>
            <label>Owner (spec.owner)</label>
            <input
              value={draft.owner}
              placeholder="nd_pavithra or group:platform"
              onChange={e => setDraft({ ...draft, owner: e.target.value })}
            />
          </div>
          <div className={classes.field}>
            <label>Tags</label>
            <input
              value={draft.tags}
              placeholder="eks; aidd"
              onChange={e => setDraft({ ...draft, tags: e.target.value })}
            />
          </div>
          <div className={classes.field}>
            <label>Repository URL</label>
            <input
              value={draft.repoUrl}
              placeholder="https://github.com/tkm-main-org/your-service"
              onChange={e => setDraft({ ...draft, repoUrl: e.target.value })}
            />
          </div>
          <div className={classes.field}>
            <label>Base branch for PR</label>
            <input
              value={draft.branch}
              onChange={e => setDraft({ ...draft, branch: e.target.value })}
            />
          </div>
          <div className={classes.field}>
            <label>Domain (spec.system)</label>
            <select
              value={draft.domain}
              onChange={e => setDraft({ ...draft, domain: e.target.value })}
            >
              {DOMAINS.map(domain => (
                <option key={domain} value={domain}>
                  {domain}
                </option>
              ))}
            </select>
          </div>
          <div className={classes.field}>
            <label>Component type (spec.type)</label>
            <input
              value={draft.componentType}
              placeholder="service"
              onChange={e =>
                setDraft({ ...draft, componentType: e.target.value })
              }
            />
          </div>
          <div className={classes.field}>
            <label>Lifecycle (spec.lifecycle)</label>
            <input
              value={draft.lifecycle}
              placeholder="production"
              onChange={e => setDraft({ ...draft, lifecycle: e.target.value })}
            />
          </div>
          <div className={classes.field}>
            <label>Jira project key (optional)</label>
            <input
              value={draft.jiraProjectKey}
              placeholder="NH44IDP"
              onChange={e =>
                setDraft({ ...draft, jiraProjectKey: e.target.value })
              }
            />
          </div>
          <div className={classes.actions}>
            <button
              type="button"
              className={`${classes.btn} ${classes.btnGhost}`}
              onClick={() => setMode('check')}
            >
              Back
            </button>
            <button
              type="button"
              className={`${classes.btn} ${classes.btnPrimary}`}
              onClick={analyse}
            >
              Continue to preview
            </button>
          </div>
        </>
      )}

      {step === 1 && (
        <>
          <h3 style={{ margin: 0 }}>catalog-info.yaml preview</h3>
          <p className={classes.hint}>
            Confirm the values you entered. Next step opens a GitHub PR.
          </p>
          <pre className={classes.mono} style={{ whiteSpace: 'pre-wrap' }}>
            {yamlPreview}
          </pre>
          <div className={classes.actions}>
            <button
              type="button"
              className={`${classes.btn} ${classes.btnGhost}`}
              onClick={() => setStep(0)}
            >
              Back
            </button>
            <button
              type="button"
              className={`${classes.btn} ${classes.btnPrimary}`}
              onClick={() => setStep(2)}
            >
              Continue
            </button>
          </div>
        </>
      )}

      {step === 2 && (
        <>
          <h3 style={{ margin: 0 }}>Create GitHub pull request</h3>
          <p className={classes.hint}>
            This writes <strong>catalog-info.yaml</strong> on a new branch in{' '}
            <span className={classes.mono}>{draft.repoUrl}</span> and opens a
            PR against <strong>{draft.branch || 'main'}</strong>.
          </p>
          <div className={classes.actions}>
            <button
              type="button"
              className={`${classes.btn} ${classes.btnGhost}`}
              onClick={() => setStep(1)}
              disabled={busy}
            >
              Back
            </button>
            <button
              type="button"
              className={`${classes.btn} ${classes.btnPrimary}`}
              onClick={createCatalogPr}
              disabled={busy}
            >
              {busy ? 'Creating PR…' : 'Create catalog-info PR'}
            </button>
          </div>
        </>
      )}

      {step === 3 && (
        <div className={`${classes.banner} ${classes.bannerOk}`}>
          {message}
          {prUrl && (
            <>
              {' '}
              <a href={prUrl} target="_blank" rel="noreferrer">
                Open pull request
              </a>
            </>
          )}
        </div>
      )}
      {error && (
        <div className={`${classes.banner} ${classes.bannerBad}`}>{error}</div>
      )}
    </div>
  );
};

/** NH44 onboarding entry — path chooser + single/bulk wizards. */
export const OnboardingPage = () => {
  const classes = useOnboardingStyles();
  const discoveryApi = useApi(discoveryApiRef);
  const fetchApi = useApi(fetchApiRef);
  const [path, setPath] = useState<PathId>('');
  const [accessLoading, setAccessLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);

  // The backend decides who is an admin, so guest and Entra users stay consistent.
  useEffect(() => {
    let cancelled = false;
    createOnboardingClient(discoveryApi, fetchApi)
      .isAdmin()
      .then(admin => {
        if (!cancelled) {
          setIsAdmin(admin);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setIsAdmin(false);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setAccessLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [discoveryApi, fetchApi]);

  return (
    <Page themeId="tool">
      <Header
        title="Onboard an application"
        subtitle="Provide the application details. GitHub, Actions, Argo CD, Grafana, Jira, Confluence, CodeQL, and AWS are already connected."
      />
      <Content>
        <div className={classes.root}>
          {accessLoading ? <Progress /> : null}
          {!accessLoading && !isAdmin ? (
            <p className={classes.hint}>
              Only NH44 admins can onboard applications. Open Applications to
              view the services you own.
            </p>
          ) : null}
          {!accessLoading && isAdmin ? (
            <>
          {!path && (
            <>
              <div className={classes.head}>
                <h1>Choose an onboarding path</h1>
                <p>
                  Single existing repository, a new golden-path service, a filled
                  spreadsheet, or a multi-select from the GitHub organization.
                </p>
              </div>
              <PathChooser onPick={setPath} classes={classes} />
              <p className={classes.hint}>
                Existing repositories are registered when they already have a
                catalog-info.yaml; otherwise a pull request adds it. A new
                service creates the repository in tkm-main-org first.
              </p>
            </>
          )}
          {path === 'existing' && (
            <ExistingWizard onBack={() => setPath('')} classes={classes} />
          )}
          {path === 'new' && (
            <NewServiceWizard onBack={() => setPath('')} classes={classes} />
          )}
          {path === 'bulk-file' && (
            <BulkFileWizard onBack={() => setPath('')} classes={classes} />
          )}
          {path === 'bulk-org' && (
            <BulkOrgWizard onBack={() => setPath('')} classes={classes} />
          )}
            </>
          ) : null}
        </div>
      </Content>
    </Page>
  );
};
