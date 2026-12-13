import React, { useMemo, useState } from 'react';
import { Content, Header, Page } from '@backstage/core-components';
import {
  BULK_CSV_SAMPLE,
  DOMAINS,
  TEMPLATES,
} from '../data/templates';
import { useOnboardingStyles } from './styles';

type PathId = 'existing' | 'new' | 'bulk-file' | 'bulk-org' | '';

type ExistingDraft = {
  name: string;
  description: string;
  tags: string;
  repoUrl: string;
  branch: string;
  domain: string;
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
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<ExistingDraft>({
    name: '',
    description: '',
    tags: '',
    repoUrl: '',
    branch: 'main',
    domain: DOMAINS[0],
    assessed: false,
  });
  const [message, setMessage] = useState<string | null>(null);

  const analyse = () => {
    if (!draft.repoUrl.trim()) {
      setMessage('Repository URL is required.');
      return;
    }
    const slug =
      draft.repoUrl.split('/').filter(Boolean).pop()?.replace(/\.git$/, '') ||
      'service';
    setDraft(prev => ({
      ...prev,
      name: prev.name || slug,
      description: prev.description || `${slug} onboarded from GitHub.`,
      assessed: true,
    }));
    setMessage(null);
    setStep(1);
  };

  const finish = () => {
    setMessage(
      `Recorded draft for “${draft.name}”. This lab does not create a GitHub remote.`,
    );
    setStep(3);
  };

  return (
    <div className={classes.wizard}>
      <div className={classes.stepper}>
        {['Repository', 'Assessment', 'Review'].map((label, index) => (
          <span
            key={label}
            className={`${classes.step} ${
              index === step
                ? classes.stepOn
                : index < step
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

      {step === 0 && (
        <>
          <div className={classes.field}>
            <label>Application name</label>
            <input
              value={draft.name}
              placeholder="Filled from the repository name after analysis"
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
            <label>Branch</label>
            <input
              value={draft.branch}
              onChange={e => setDraft({ ...draft, branch: e.target.value })}
            />
          </div>
          <div className={classes.field}>
            <label>Domain</label>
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
          <div className={classes.actions}>
            <button
              type="button"
              className={`${classes.btn} ${classes.btnPrimary}`}
              onClick={analyse}
            >
              Analyse
            </button>
          </div>
          <p className={classes.hint}>
            Analyse runs a rule-based assessment against the repository metadata
            you provide. Live GitHub probing can be wired later.
          </p>
        </>
      )}

      {step === 1 && (
        <>
          <div className={classes.actions}>
            <span className={classes.pill}>{draft.branch}</span>
            <span className={classes.pill}>{draft.domain}</span>
          </div>
          <div className={classes.check}>
            <i className={`${classes.dot} ${classes.dotOk}`} />
            <div>
              <strong>Repository URL</strong>
              <div className={classes.hint}>{draft.repoUrl}</div>
            </div>
          </div>
          <div className={classes.check}>
            <i className={`${classes.dot} ${classes.dotOk}`} />
            <div>
              <strong>CI workflow</strong>
              <div className={classes.hint}>
                Assumed present for lab draft — confirm in Repository tab after
                onboarding.
              </div>
            </div>
          </div>
          <div className={classes.check}>
            <i className={`${classes.dot} ${classes.dotBad}`} />
            <div>
              <strong>catalog-info.yaml</strong>
              <div className={classes.hint}>
                Not detected in this draft. Onboarding will propose one.
              </div>
            </div>
          </div>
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
          <h3 style={{ margin: 0 }}>Review</h3>
          <p className={classes.hint}>
            <strong>{draft.name}</strong> · {draft.domain}
          </p>
          <p className={classes.mono}>{draft.repoUrl}</p>
          <p className={classes.hint}>{draft.description}</p>
          <div className={classes.actions}>
            <button
              type="button"
              className={`${classes.btn} ${classes.btnGhost}`}
              onClick={() => setStep(1)}
            >
              Back
            </button>
            <button
              type="button"
              className={`${classes.btn} ${classes.btnPrimary}`}
              onClick={finish}
            >
              Record draft
            </button>
          </div>
        </>
      )}

      {step === 3 && message && (
        <div className={`${classes.banner} ${classes.bannerOk}`}>{message}</div>
      )}
      {message && step < 3 && (
        <div className={`${classes.banner} ${classes.bannerBad}`}>{message}</div>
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
  const [path, setPath] = useState<PathId>('');

  return (
    <Page themeId="tool">
      <Header
        title="Onboard an application"
        subtitle="Provide the application details. GitHub, Actions, Argo CD, Grafana, Jira, Confluence, CodeQL, and AWS are already connected."
      />
      <Content>
        <div className={classes.root}>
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
        </div>
      </Content>
    </Page>
  );
};
