import { parseGithubRepoUrl, slugify } from './buildCatalogInfoYaml';
import type { OnboardInput } from './onboardingClient';

/** One application row from the bulk CSV template. */
export type BulkRow = {
  name: string;
  description: string;
  repo: string;
  domain: string;
  owner: string;
  tags: string;
  branch: string;
  jira: string;
};

/** Split one CSV line, honouring double-quoted fields that contain commas. */
function splitLine(line: string): string[] {
  const cells: string[] = [];
  let current = '';
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    if (char === '"') {
      if (quoted && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        quoted = !quoted;
      }
    } else if (char === ',' && !quoted) {
      cells.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }
  cells.push(current.trim());
  return cells;
}

/** Parse the bulk template. Header names are case-insensitive. */
export function parseCsv(text: string): BulkRow[] {
  const lines = text
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map(line => line.trim())
    .filter(Boolean);
  if (lines.length < 2) {
    return [];
  }
  const headers = splitLine(lines[0]).map(h => h.toLowerCase());
  return lines.slice(1).map(line => {
    const cells = splitLine(line);
    const get = (key: string) => cells[headers.indexOf(key)] || '';
    return {
      name: get('name'),
      description: get('description'),
      repo: get('repo'),
      domain: get('domain') || 'NH44',
      owner: get('owner'),
      tags: get('tags'),
      branch: get('branch'),
      jira: get('jira'),
    };
  });
}

/** First problem that would stop this row from being onboarded. */
export function rowProblem(row: BulkRow): string | undefined {
  if (!row.name.trim()) {
    return 'Name is required.';
  }
  if (!parseGithubRepoUrl(row.repo)) {
    return 'Repo must be a GitHub URL.';
  }
  if (!row.owner.trim()) {
    return 'Owner is required.';
  }
  return undefined;
}

export function rowToInput(row: BulkRow): OnboardInput {
  return {
    name: slugify(row.name),
    description: row.description,
    tags: row.tags,
    repoUrl: row.repo,
    branch: row.branch,
    domain: row.domain,
    owner: row.owner,
    jiraProjectKey: row.jira,
    componentType: 'service',
    lifecycle: 'production',
  };
}
