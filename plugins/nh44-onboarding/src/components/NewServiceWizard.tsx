import { useMemo, useState } from 'react';
import { discoveryApiRef, fetchApiRef, useApi } from '@backstage/core-plugin-api';
import { DOMAINS, TEMPLATES } from '../data/templates';
import { slugify } from '../lib/buildCatalogInfoYaml';
import {
  createOnboardingClient,
  GITHUB_ORG,
  type OnboardResult,
} from '../lib/onboardingClient';
import { useOnboardingStyles } from './styles';

type StyleClasses = ReturnType<typeof useOnboardingStyles>;

type Draft = {
  templateId: string;
  name: string;
  description: string;
  tags: string;
  repoName: string;
  domain: string;
  owner: string;
  jiraProjectKey: string;
  step: number;
};

/** New service: create the GitHub repository, add catalog-info.yaml, register. */
export const NewServiceWizard = ({
  onBack,
  classes,
}: {
  onBack: () => void;
  classes: StyleClasses;
}) => {
  const discoveryApi = useApi(discoveryApiRef);
  const fetchApi = useApi(fetchApiRef);
  const client = useMemo(
    () => createOnboardingClient(discoveryApi, fetchApi),
    [discoveryApi, fetchApi],
  );
  const [draft, setDraft] = useState<Draft>({
    templateId: TEMPLATES[0].id,
    name: '',
    description: '',
    tags: '',
    repoName: '',
    domain: DOMAINS[0],
    owner: '',
    jiraProjectKey: '',
    step: 0,
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<OnboardResult | null>(null);

  const template = useMemo(
    () => TEMPLATES.find(item => item.id === draft.templateId) || TEMPLATES[0],
    [draft.templateId],
  );

  const patch = (values: Partial<Draft>) =>
    setDraft(prev => ({ ...prev, ...values }));

  const goToReview = () => {
    if (!draft.name.trim() || !draft.repoName) {
      setError('Application name and repository name are required.');
      return;
    }
    if (!draft.owner.trim()) {
      setError('Owner is required (for example group:default/admins).');
      return;
    }
    setError(null);
    patch({ step: 2 });
  };

  const create = async () => {
    setBusy(true);
    setError(null);
    const tags = [template.id, draft.tags].filter(Boolean).join(';');
    const outcome = await client.createService(draft.repoName, {
      name: draft.name,
      description: draft.description,
      tags,
      repoUrl: `https://github.com/${GITHUB_ORG}/${draft.repoName}`,
      domain: draft.domain,
      owner: draft.owner.trim(),
      jiraProjectKey: draft.jiraProjectKey,
      componentType: 'service',
      lifecycle: 'production',
    });
    setBusy(false);
    if (outcome.status === 'failed') {
      setError(outcome.detail);
      return;
    }
    setResult(outcome);
  };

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
              onClick={() => patch({ templateId: item.id, step: 1 })}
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
            <label>Repository name (created in {GITHUB_ORG})</label>
            <input
              value={draft.repoName}
              onChange={e => patch({ repoName: slugify(e.target.value) })}
            />
          </div>
          <div className={classes.field}>
            <label>Description</label>
            <textarea
              value={draft.description}
              onChange={e => patch({ description: e.target.value })}
            />
          </div>
          <div className={classes.field}>
            <label>Owner</label>
            <input
              value={draft.owner}
              placeholder="group:default/admins"
              onChange={e => patch({ owner: e.target.value })}
            />
          </div>
          <div className={classes.field}>
            <label>Tags</label>
            <input
              value={draft.tags}
              placeholder="eks; api"
              onChange={e => patch({ tags: e.target.value })}
            />
          </div>
          <div className={classes.field}>
            <label>Jira project key (optional)</label>
            <input
              value={draft.jiraProjectKey}
              onChange={e => patch({ jiraProjectKey: e.target.value })}
            />
          </div>
          <div className={classes.field}>
            <label>Domain</label>
            <select
              value={draft.domain}
              onChange={e => patch({ domain: e.target.value })}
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
              onClick={() => patch({ step: 0 })}
            >
              Back
            </button>
            <button
              type="button"
              className={`${classes.btn} ${classes.btnPrimary}`}
              onClick={goToReview}
            >
              Continue
            </button>
          </div>
        </>
      )}

      {draft.step === 2 && !result && (
        <>
          <h3>{template.name}</h3>
          <p className={classes.hint}>This will:</p>
          <ul>
            <li>
              Create the private repository{' '}
              <span className={classes.mono}>
                {GITHUB_ORG}/{draft.repoName}
              </span>{' '}
              with a README
            </li>
            <li>Commit a catalog-info.yaml for “{draft.name}”</li>
            <li>Register it so it appears under Applications</li>
          </ul>
          <p className={classes.hint}>
            The portal does not generate the {template.name} starter files (CI,
            Terraform, Argo CD) yet; add them to the new repository.
          </p>
          <div className={classes.actions}>
            <button
              type="button"
              className={`${classes.btn} ${classes.btnGhost}`}
              disabled={busy}
              onClick={() => patch({ step: 1 })}
            >
              Back
            </button>
            <button
              type="button"
              className={`${classes.btn} ${classes.btnPrimary}`}
              disabled={busy}
              onClick={create}
            >
              {busy ? 'Creating…' : 'Create service'}
            </button>
          </div>
        </>
      )}

      {result && (
        <div className={`${classes.banner} ${classes.bannerOk}`}>
          {result.detail}{' '}
          {result.link ? (
            <a href={result.link} target="_blank" rel="noreferrer">
              Open repository
            </a>
          ) : null}
        </div>
      )}

      {error && (
        <div className={`${classes.banner} ${classes.bannerBad}`}>{error}</div>
      )}
    </div>
  );
};
