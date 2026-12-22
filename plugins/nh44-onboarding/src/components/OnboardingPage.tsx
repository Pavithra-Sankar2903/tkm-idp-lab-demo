import { useCallback, useEffect, useMemo, useState } from 'react';
import { Content, Header, Page, Progress } from '@backstage/core-components';
import {
  discoveryApiRef,
  fetchApiRef,
  identityApiRef,
  useApi,
} from '@backstage/core-plugin-api';
import {
  BULK_CSV_SAMPLE,
  DOMAINS,
  TEMPLATES,
} from '../data/templates';
import {
  buildCatalogInfoYaml,
  parseGithubRepoUrl,
} from '../lib/buildCatalogInfoYaml';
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

type NewDraft = {
  templateId: string;
  name: string;
  description: string;
  tags: string;
  repoName: string;
  domain: string;
  step: number;
};

type BulkRow = {
  name: string;
  description: string;
  repo: string;
  domain: string;
  owner: string;
  tags: string;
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

function slugify(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function parseCsv(text: string): BulkRow[] {
  const lines = text
    .split(/\r?\n/)
    .map(line => line.trim())
    .filter(Boolean);
  if (lines.length < 2) {
    return [];
  }
  const headers = lines[0].split(',').map(h => h.trim().toLowerCase());
  return lines.slice(1).map(line => {
    const cols = line.split(',').map(c => c.trim());
    const get = (key: string) => cols[headers.indexOf(key)] || '';
    return {
      name: get('name'),
      description: get('description'),
      repo: get('repo'),
      domain: get('domain') || 'AIDD',
      owner: get('owner') || 'guest',
      tags: get('tags'),
    };
  });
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
        Start from a golden-path template with CI, CodeQL, Terraform, and Argo
        CD.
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

const NewWizard = ({
  onBack,
  classes,
}: {
  onBack: () => void;
  classes: StyleClasses;
}) => {
  const [draft, setDraft] = useState<NewDraft>({
    templateId: TEMPLATES[0].id,
    name: '',
    description: '',
    tags: '',
    repoName: '',
    domain: DOMAINS[0],
    step: 0,
  });
  const [message, setMessage] = useState<string | null>(null);
  const template = useMemo(
    () => TEMPLATES.find(item => item.id === draft.templateId) || TEMPLATES[0],
    [draft.templateId],
  );

  return (
    <div className={classes.wizard}>
      <div className={classes.stepper}>
        {['Template', 'Service', 'Create'].map((label, index) => (
          <span
            key={label}
            className={`${classes.step} ${
              index === draft.step
                ? classes.stepOn
                : index < draft.step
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

      {draft.step === 0 && (
        <div className={classes.pathGrid}>
          {TEMPLATES.map(item => (
            <button
              key={item.id}
              type="button"
              className={`${classes.pathCard} ${
                draft.templateId === item.id ? classes.pathCardOn : ''
              }`}
              onClick={() =>
                setDraft(prev => ({
                  ...prev,
                  templateId: item.id,
                  step: 1,
                }))
              }
            >
              <strong>{item.name}</strong>
              <span className={classes.hint}>{item.summary}</span>
            </button>
          ))}
        </div>
      )}

      {draft.step === 1 && (
        <>
          <div className={classes.field}>
            <label>Application name</label>
            <input
              value={draft.name}
              onChange={e => {
                const name = e.target.value;
                setDraft(prev => ({
                  ...prev,
                  name,
                  repoName: prev.repoName || slugify(name),
                }));
              }}
            />
          </div>
          <div className={classes.field}>
            <label>Repository name</label>
            <input
              value={draft.repoName}
              onChange={e =>
                setDraft(prev => ({
                  ...prev,
                  repoName: slugify(e.target.value),
                }))
              }
            />
          </div>
          <div className={classes.field}>
            <label>Description</label>
            <textarea
              value={draft.description}
              onChange={e =>
                setDraft(prev => ({ ...prev, description: e.target.value }))
              }
            />
          </div>
          <div className={classes.field}>
            <label>Tags</label>
            <input
              value={draft.tags}
              placeholder="eks; api"
              onChange={e =>
                setDraft(prev => ({ ...prev, tags: e.target.value }))
              }
            />
          </div>
          <div className={classes.field}>
            <label>Domain</label>
            <select
              value={draft.domain}
              onChange={e =>
                setDraft(prev => ({ ...prev, domain: e.target.value }))
              }
            >
              {DOMAINS.map(domain => (
                <option key={domain} value={domain}>
                  {domain}
                </option>
              ))}
            </select>
          </div>
          <div className={classes.actions}>
            <button
              type="button"
              className={`${classes.btn} ${classes.btnGhost}`}
              onClick={() => setDraft(prev => ({ ...prev, step: 0 }))}
            >
              Back
            </button>
            <button
              type="button"
              className={`${classes.btn} ${classes.btnPrimary}`}
              onClick={() => {
                if (!draft.name.trim() || !draft.repoName) {
                  setMessage('Name and repository are required.');
                  return;
                }
                setMessage(null);
                setDraft(prev => ({ ...prev, step: 2 }));
              }}
            >
              Continue
            </button>
          </div>
        </>
      )}

      {draft.step === 2 && (
        <>
          <h3 style={{ margin: 0 }}>{template.name}</h3>
          <p className={classes.hint}>The catalog entry will include:</p>
          <ul>
            {template.includes.map(item => (
              <li key={item}>{item}</li>
            ))}
          </ul>
          <p className={classes.mono}>
            https://github.com/tkm-main-org/{draft.repoName}
          </p>
          <p className={classes.hint}>
            The portal records this service as a draft. It does not call GitHub
            in this lab build.
          </p>
          <div className={classes.actions}>
            <button
              type="button"
              className={`${classes.btn} ${classes.btnGhost}`}
              onClick={() => setDraft(prev => ({ ...prev, step: 1 }))}
            >
              Back
            </button>
            <button
              type="button"
              className={`${classes.btn} ${classes.btnPrimary}`}
              onClick={() =>
                setMessage(
                  `Draft created for “${draft.name}” using ${template.name}.`,
                )
              }
            >
              Create service draft
            </button>
          </div>
        </>
      )}

      {message && (
        <div
          className={`${classes.banner} ${
            message.includes('required') ? classes.bannerBad : classes.bannerOk
          }`}
        >
          {message}
        </div>
      )}
    </div>
  );
};

const BulkFileWizard = ({
  onBack,
  classes,
}: {
  onBack: () => void;
  classes: StyleClasses;
}) => {
  const [rows, setRows] = useState<BulkRow[]>([]);
  const [message, setMessage] = useState<string | null>(null);

  const onFile = async (file?: File | null) => {
    if (!file) {
      return;
    }
    const text = await file.text();
    const parsed = parseCsv(text);
    setRows(parsed);
    setMessage(
      parsed.length
        ? `Loaded ${parsed.length} row(s) from ${file.name}.`
        : 'No data rows found. Use the sample CSV headers.',
    );
  };

  const downloadSample = () => {
    const blob = new Blob([BULK_CSV_SAMPLE], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'nh44-onboarding-sample.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className={classes.wizard}>
      <button
        type="button"
        className={`${classes.btn} ${classes.btnGhost}`}
        onClick={onBack}
      >
        All onboarding paths
      </button>
      <p className={classes.hint}>
        Download the CSV template, fill one application per row, then upload.
        Excel (.xlsx) can be exported to CSV for this lab flow.
      </p>
      <div className={classes.actions}>
        <button type="button" className={classes.btn} onClick={downloadSample}>
          Download sample CSV
        </button>
        <label
          className={`${classes.btn} ${classes.btnPrimary} ${classes.uploadLabel}`}
        >
          Upload CSV
          <input
            type="file"
            accept=".csv,text/csv"
            hidden
            onChange={e => onFile(e.target.files?.[0])}
          />
        </label>
      </div>
      {rows.length > 0 && (
        <table className={classes.table}>
          <thead>
            <tr>
              <th>Name</th>
              <th>Repo</th>
              <th>Domain</th>
              <th>Owner</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(row => (
              <tr key={`${row.name}-${row.repo}`}>
                <td>{row.name}</td>
                <td className={classes.mono}>{row.repo}</td>
                <td>{row.domain}</td>
                <td>{row.owner}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <div className={classes.actions}>
        <button
          type="button"
          className={`${classes.btn} ${classes.btnPrimary}`}
          disabled={!rows.length}
          onClick={() =>
            setMessage(
              `Recorded ${rows.length} bulk draft(s). Catalog write can be wired next.`,
            )
          }
        >
          Record bulk drafts
        </button>
      </div>
      {message && (
        <div
          className={`${classes.banner} ${
            message.includes('No data') ? classes.bannerBad : classes.bannerOk
          }`}
        >
          {message}
        </div>
      )}
    </div>
  );
};

const SAMPLE_ORG_REPOS = [
  'nh44-idp',
  'qprms',
  'platform-api',
  'dealer-portal',
  'telemetry-collector',
];

const BulkOrgWizard = ({
  onBack,
  classes,
}: {
  onBack: () => void;
  classes: StyleClasses;
}) => {
  const [selected, setSelected] = useState<string[]>([]);
  const [message, setMessage] = useState<string | null>(null);

  const toggle = (repo: string) => {
    setSelected(prev =>
      prev.includes(repo) ? prev.filter(item => item !== repo) : [...prev, repo],
    );
  };

  return (
    <div className={classes.wizard}>
      <button
        type="button"
        className={`${classes.btn} ${classes.btnGhost}`}
        onClick={onBack}
      >
        All onboarding paths
      </button>
      <p className={classes.hint}>
        Lab list for <strong>tkm-main-org</strong>. Live org fetch can use the
        existing GitHub catalog provider next.
      </p>
      {SAMPLE_ORG_REPOS.map(repo => (
        <label
          key={repo}
          className={classes.check}
          style={{ cursor: 'pointer' }}
        >
          <input
            type="checkbox"
            checked={selected.includes(repo)}
            onChange={() => toggle(repo)}
          />
          <div>
            <strong>{repo}</strong>
            <div className={classes.mono}>
              https://github.com/tkm-main-org/{repo}
            </div>
          </div>
        </label>
      ))}
      <div className={classes.actions}>
        <button
          type="button"
          className={`${classes.btn} ${classes.btnPrimary}`}
          disabled={!selected.length}
          onClick={() =>
            setMessage(
              `Recorded ${selected.length} organization draft(s): ${selected.join(
                ', ',
              )}.`,
            )
          }
        >
          Record selected drafts
        </button>
      </div>
      {message && (
        <div className={`${classes.banner} ${classes.bannerOk}`}>{message}</div>
      )}
    </div>
  );
};

/** NH44 onboarding entry — path chooser + single/bulk wizards. */
export const OnboardingPage = () => {
  const classes = useOnboardingStyles();
  const identityApi = useApi(identityApiRef);
  const [path, setPath] = useState<PathId>('');
  const [accessLoading, setAccessLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    let cancelled = false;
    identityApi
      .getBackstageIdentity()
      .then(identity => {
        if (cancelled) {
          return;
        }
        const userName = identity.userEntityRef.split('/').pop()?.toLowerCase();
        const admin =
          userName === 'nd_pavithra' ||
          (identity.ownershipEntityRefs ?? []).some(ref => {
            const name = ref.split('/').pop()?.toLowerCase();
            return name === 'nd_pavithra' || name === 'admins';
          });
        setIsAdmin(admin);
      })
      .finally(() => {
        if (!cancelled) {
          setAccessLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [identityApi]);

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
                NH44 records new entries as drafts in this lab. It does not
                create repositories on GitHub yet.
              </p>
            </>
          )}
          {path === 'existing' && (
            <ExistingWizard onBack={() => setPath('')} classes={classes} />
          )}
          {path === 'new' && (
            <NewWizard onBack={() => setPath('')} classes={classes} />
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
