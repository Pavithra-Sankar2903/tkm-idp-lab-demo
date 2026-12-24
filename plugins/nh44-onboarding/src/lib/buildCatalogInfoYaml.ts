/** Values a developer enters to build catalog-info.yaml. */
export type CatalogInfoInput = {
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
};

export function slugify(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function yamlQuote(value: string) {
  const escaped = value.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  return `"${escaped}"`;
}

function parseTags(tags: string) {
  return tags
    .split(/[;,]/)
    .map(t => t.trim())
    .filter(Boolean);
}

/** Parse https://github.com/owner/repo[.git] → { owner, repo }. */
export function parseGithubRepoUrl(repoUrl: string): {
  owner: string;
  repo: string;
  projectSlug: string;
} | null {
  const trimmed = repoUrl.trim().replace(/\.git$/, '');
  const match = trimmed.match(
    /github\.com[/:](?<owner>[^/]+)\/(?<repo>[^/#?]+)/i,
  );
  if (!match?.groups?.owner || !match.groups.repo) {
    return null;
  }
  const owner = match.groups.owner;
  const repo = match.groups.repo;
  return { owner, repo, projectSlug: `${owner}/${repo}` };
}

/** Build catalog-info.yaml text from developer-entered fields. */
export function buildCatalogInfoYaml(input: CatalogInfoInput): string {
  const name = slugify(input.name) || 'unnamed-service';
  const parsed = parseGithubRepoUrl(input.repoUrl);
  const projectSlug = parsed?.projectSlug || '';
  const branch = input.branch.trim() || 'main';
  const tags = parseTags(input.tags);
  const owner = input.owner.trim() || 'guest';
  const ownerRef = owner.includes(':') ? owner : `user:${owner}`;
  const type = input.componentType.trim() || 'service';
  const lifecycle = input.lifecycle.trim() || 'production';
  const domain = input.domain.trim();
  const jiraKey = input.jiraProjectKey.trim().toUpperCase();

  const lines: string[] = [
    'apiVersion: backstage.io/v1alpha1',
    'kind: Component',
    'metadata:',
    `  name: ${name}`,
  ];

  if (input.description.trim()) {
    lines.push(`  description: ${yamlQuote(input.description.trim())}`);
  }

  if (tags.length) {
    lines.push('  tags:');
    for (const tag of tags) {
      lines.push(`    - ${tag}`);
    }
  }

  lines.push('  annotations:');
  if (projectSlug) {
    lines.push(`    github.com/project-slug: ${projectSlug}`);
    lines.push(
      `    backstage.io/source-location: url:https://github.com/${projectSlug}/tree/${branch}/`,
    );
  }
  lines.push('    backstage.io/techdocs-ref: dir:.');
  if (jiraKey) {
    lines.push(`    jira/project-key: ${jiraKey}`);
  }

  lines.push('spec:');
  lines.push(`  type: ${type}`);
  lines.push(`  lifecycle: ${lifecycle}`);
  lines.push(`  owner: ${ownerRef}`);
  if (domain) {
    lines.push(`  system: ${slugify(domain)}`);
  }
  lines.push('');

  return lines.join('\n');
}
