import { useMemo, useState } from 'react';
import { discoveryApiRef, fetchApiRef, useApi } from '@backstage/core-plugin-api';
import { BULK_CSV_SAMPLE } from '../data/templates';
import { parseCsv, rowProblem, rowToInput, type BulkRow } from '../lib/csv';
import { createOnboardingClient } from '../lib/onboardingClient';
import { useBulkRun } from '../lib/useBulkRun';
import { RunResults } from './RunResults';
import { useOnboardingStyles } from './styles';

type StyleClasses = ReturnType<typeof useOnboardingStyles>;

/** Bulk onboarding from a filled CSV: one repository per row. */
export const BulkFileWizard = ({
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
  const { rows: results, running, run, reset } = useBulkRun(client);
  const [rows, setRows] = useState<BulkRow[]>([]);
  const [message, setMessage] = useState<string | null>(null);

  const problems = useMemo(() => rows.map(rowProblem), [rows]);
  const validCount = problems.filter(problem => !problem).length;

  const onFile = async (file?: File | null) => {
    if (!file) {
      return;
    }
    const parsed = parseCsv(await file.text());
    reset();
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

  const onboardAll = () =>
    run(
      rows
        .map((row, index) => ({ row, index }))
        .filter(({ index }) => !problems[index])
        .map(({ row, index }) => ({
          key: `${index}-${row.name}`,
          label: row.name,
          input: rowToInput(row),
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
        Download the CSV template, fill one application per row, then upload.
        Each repository that already has a catalog-info.yaml is registered; the
        others get a pull request that adds it. Owner uses the form
        group:default/name or user:default/name. Branch and jira are optional.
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
            onChange={e => {
              onFile(e.target.files?.[0]);
              e.target.value = '';
            }}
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
              <th>Check</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <tr key={`${index}-${row.name}`}>
                <td>{row.name}</td>
                <td className={classes.mono}>{row.repo}</td>
                <td>{row.domain}</td>
                <td>{row.owner}</td>
                <td>
                  {problems[index] ? (
                    <span className={`${classes.pill} ${classes.statusBad}`}>
                      {problems[index]}
                    </span>
                  ) : (
                    <span className={`${classes.pill} ${classes.statusOk}`}>
                      Ready
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <div className={classes.actions}>
        <button
          type="button"
          className={`${classes.btn} ${classes.btnPrimary}`}
          disabled={!validCount || running}
          onClick={onboardAll}
        >
          {running ? 'Onboarding…' : `Onboard ${validCount} application(s)`}
        </button>
      </div>

      <RunResults rows={results} classes={classes} />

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
