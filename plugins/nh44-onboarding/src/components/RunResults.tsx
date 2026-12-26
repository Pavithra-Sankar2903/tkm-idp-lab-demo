import type { RunRow } from '../lib/useBulkRun';
import { useOnboardingStyles } from './styles';

type StyleClasses = ReturnType<typeof useOnboardingStyles>;

const STATUS_LABEL: Record<RunRow['status'], string> = {
  pending: 'Waiting',
  running: 'Working',
  registered: 'Registered',
  'already-registered': 'Already registered',
  'pr-opened': 'PR opened',
  created: 'Created',
  failed: 'Failed',
};

function statusClass(status: RunRow['status'], classes: StyleClasses) {
  if (status === 'registered' || status === 'created') {
    return classes.statusOk;
  }
  if (status === 'failed') {
    return classes.statusBad;
  }
  if (status === 'pr-opened' || status === 'already-registered') {
    return classes.statusWarn;
  }
  return '';
}

/** Per-application outcome table shown after a bulk run. */
export const RunResults = ({
  rows,
  classes,
}: {
  rows: RunRow[];
  classes: StyleClasses;
}) => {
  if (!rows.length) {
    return null;
  }
  return (
    <table className={classes.table}>
      <thead>
        <tr>
          <th>Application</th>
          <th>Result</th>
          <th>Details</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(row => (
          <tr key={row.key}>
            <td>{row.label}</td>
            <td>
              <span className={`${classes.pill} ${statusClass(row.status, classes)}`}>
                {STATUS_LABEL[row.status]}
              </span>
            </td>
            <td>
              {row.detail}
              {row.link ? (
                <>
                  {' '}
                  <a href={row.link} target="_blank" rel="noreferrer">
                    Open
                  </a>
                </>
              ) : null}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
};
