import { useCallback, useState } from 'react';
import type {
  OnboardingClient,
  OnboardInput,
  OnboardStatus,
} from './onboardingClient';

export type RunItem = { key: string; label: string; input: OnboardInput };

export type RunRow = {
  key: string;
  label: string;
  status: 'pending' | 'running' | OnboardStatus;
  detail: string;
  link?: string;
};

/** Onboards repositories one at a time and reports progress per row. */
export function useBulkRun(client: OnboardingClient) {
  const [rows, setRows] = useState<RunRow[]>([]);
  const [running, setRunning] = useState(false);

  const run = useCallback(
    async (items: RunItem[]) => {
      setRunning(true);
      setRows(
        items.map(item => ({
          key: item.key,
          label: item.label,
          status: 'pending',
          detail: 'Waiting',
        })),
      );
      const update = (key: string, patch: Partial<RunRow>) =>
        setRows(prev =>
          prev.map(row => (row.key === key ? { ...row, ...patch } : row)),
        );

      for (const item of items) {
        update(item.key, { status: 'running', detail: 'Working…' });
        const result = await client.onboardRepository(item.input);
        update(item.key, {
          status: result.status,
          detail: result.detail,
          link: result.link,
        });
      }
      setRunning(false);
    },
    [client],
  );

  const reset = useCallback(() => setRows([]), []);

  return { rows, running, run, reset };
}
