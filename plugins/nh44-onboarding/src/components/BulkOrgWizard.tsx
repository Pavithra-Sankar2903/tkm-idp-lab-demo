import { useEffect, useMemo, useState } from 'react';
import { Progress } from '@backstage/core-components';
import { discoveryApiRef, fetchApiRef, useApi } from '@backstage/core-plugin-api';
import { DOMAINS } from '../data/templates';
import { slugify } from '../lib/buildCatalogInfoYaml';
import {
  createOnboardingClient,
  GITHUB_ORG,
  type OrgRepo,
} from '../lib/onboardingClient';
import { useBulkRun } from '../lib/useBulkRun';
import { RunResults } from './RunResults';
import { useOnboardingStyles } from './styles';

type StyleClasses = ReturnType<typeof useOnboardingStyles>;

/** Bulk onboarding: pick repositories straight from the GitHub organization. */
export const BulkOrgWizard = ({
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
  const { rows: results, running, run } = useBulkRun(client);

  const [repos, setRepos] = useState<OrgRepo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [domain, setDomain] = useState(DOMAINS[0]);
  const [owner, setOwner] = useState('');
  const [tags, setTags] = useState('');

  useEffect(() => {
    let cancelled = false;
    client
      .listOrgRepos()
      .then(list => {
        if (!cancelled) {
          setRepos(list);
        }
      })
      .catch(err => {
        if (!cancelled) {
          setError(err?.message || String(err));
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [client]);

  const visible = useMemo(() => {
    const needle = filter.trim().toLowerCase();
    return repos.filter(
      repo =>
        !needle ||
        repo.name.toLowerCase().includes(needle) ||
        repo.description.toLowerCase().includes(needle),
    );
  }, [filter, repos]);

  const selectable = visible.filter(repo => !repo.archived);
  const allSelected =
    selectable.length > 0 &&
    selectable.every(repo => selected.includes(repo.name));

  const toggle = (name: string) =>
    setSelected(prev =>
      prev.includes(name) ? prev.filter(item => item !== name) : [...prev, name],
    );

  const toggleAll = () =>
    setSelected(prev =>
      allSelected
        ? prev.filter(name => !selectable.some(repo => repo.name === name))
        : Array.from(new Set([...prev, ...selectable.map(repo => repo.name)])),
    );

  const onboardSelected = () =>
    run(
      repos
        .filter(repo => selected.includes(repo.name))
        .map(repo => ({
          key: repo.name,
          label: repo.name,
          input: {
            name: slugify(repo.name),
            description: repo.description,
            tags,
            repoUrl: repo.url,
            branch: repo.defaultBranch,
            domain,
            owner: owner.trim(),
            jiraProjectKey: '',
            componentType: 'service',
            lifecycle: 'production',
          },
        })),
    );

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
        Repositories in <strong>{GITHUB_ORG}</strong>. Repositories that already
        have a catalog-info.yaml are registered; the others get a pull request
        that adds one.
      </p>

      {loading && <Progress />}
      {error && (
        <div className={`${classes.banner} ${classes.bannerBad}`}>{error}</div>
      )}

      {!loading && !error && (
        <>
          <div className={classes.field}>
            <label>Filter repositories</label>
            <input
              value={filter}
              placeholder="Type to filter"
              onChange={e => setFilter(e.target.value)}
            />
          </div>

          <div className={classes.actions}>
            <button type="button" className={classes.btn} onClick={toggleAll}>
              {allSelected ? 'Clear visible' : 'Select visible'}
            </button>
            <span className={classes.hint}>
              {selected.length} selected · {repos.length} repositories
            </span>
          </div>

          <div className={classes.scrollList}>
            {visible.map(repo => (
              <label
                key={repo.name}
                className={`${classes.check} ${classes.checkRow} ${
                  repo.archived ? classes.checkRowDisabled : ''
                }`}
              >
                <input
                  type="checkbox"
                  disabled={repo.archived}
                  checked={selected.includes(repo.name)}
                  onChange={() => toggle(repo.name)}
                />
                <div>
                  <strong>{repo.name}</strong>
                  {repo.archived ? (
                    <span className={classes.pill}>archived</span>
                  ) : null}
                  {repo.private ? (
                    <span className={classes.pill}>private</span>
                  ) : null}
                  <div className={classes.hint}>
                    {repo.description || 'No description'}
                  </div>
                </div>
              </label>
            ))}
            {!visible.length && (
              <p className={classes.hint}>No repositories match.</p>
            )}
          </div>

          <div className={classes.field}>
            <label>Owner (applies to every selected repository)</label>
            <input
              value={owner}
              placeholder="group:default/admins"
              onChange={e => setOwner(e.target.value)}
            />
          </div>
          <div className={classes.field}>
            <label>Domain</label>
            <select value={domain} onChange={e => setDomain(e.target.value)}>
              {DOMAINS.map(item => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </div>
          <div className={classes.field}>
            <label>Tags</label>
            <input
              value={tags}
              placeholder="eks; api"
              onChange={e => setTags(e.target.value)}
            />
          </div>

          <div className={classes.actions}>
            <button
              type="button"
              className={`${classes.btn} ${classes.btnPrimary}`}
              disabled={!selected.length || !owner.trim() || running}
              onClick={onboardSelected}
            >
              {running
                ? 'Onboarding…'
                : `Onboard ${selected.length} application(s)`}
            </button>
          </div>
        </>
      )}

      <RunResults rows={results} classes={classes} />
    </div>
  );
};
