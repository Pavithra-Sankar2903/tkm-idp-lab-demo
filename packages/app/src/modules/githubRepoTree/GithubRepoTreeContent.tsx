import React, { useEffect, useMemo, useState } from 'react';
import {
  Box,
  Breadcrumbs,
  CircularProgress,
  IconButton,
  Link as MuiLink,
  List,
  ListItem,
  ListItemIcon,
  ListItemText,
  Typography,
} from '@material-ui/core';
import FolderIcon from '@material-ui/icons/Folder';
import InsertDriveFileIcon from '@material-ui/icons/InsertDriveFile';
import ArrowBackIcon from '@material-ui/icons/ArrowBack';
import OpenInNewIcon from '@material-ui/icons/OpenInNew';
import { Content, InfoCard, WarningPanel } from '@backstage/core-components';
import { useApi, discoveryApiRef, fetchApiRef } from '@backstage/core-plugin-api';
import { useEntity } from '@backstage/plugin-catalog-react';

type TreeEntry = {
  path: string;
  type: 'blob' | 'tree';
  sha: string;
};

type DirNode = {
  name: string;
  path: string;
  type: 'blob' | 'tree';
};

function parseSlug(entity: ReturnType<typeof useEntity>['entity']): {
  owner: string;
  repo: string;
} | null {
  const slug =
    entity.metadata.annotations?.['github.com/project-slug'] ??
    entity.metadata.annotations?.['github.com/project-slug-github'];
  if (!slug || !slug.includes('/')) {
    return null;
  }
  const [owner, repo] = slug.split('/');
  return owner && repo ? { owner, repo } : null;
}

function childrenAt(entries: TreeEntry[], prefix: string): DirNode[] {
  const seen = new Map<string, DirNode>();

  for (const entry of entries) {
    if (prefix) {
      if (entry.path === prefix || !entry.path.startsWith(`${prefix}/`)) {
        continue;
      }
    }

    const relative = prefix
      ? entry.path.slice(prefix.length + 1)
      : entry.path;
    const parts = relative.split('/').filter(Boolean);
    if (parts.length === 0) {
      continue;
    }

    const name = parts[0];
    const childPath = prefix ? `${prefix}/${name}` : name;
    const isDirectChild = parts.length === 1;

    if (!seen.has(childPath)) {
      seen.set(childPath, {
        name,
        path: childPath,
        type: isDirectChild ? entry.type : 'tree',
      });
    } else if (!isDirectChild) {
      seen.set(childPath, { ...seen.get(childPath)!, type: 'tree' });
    }
  }

  return Array.from(seen.values()).sort((a, b) => {
    if (a.type !== b.type) {
      return a.type === 'tree' ? -1 : 1;
    }
    return a.name.localeCompare(b.name);
  });
}

export const GithubRepoTreeContent = () => {
  const { entity } = useEntity();
  const discoveryApi = useApi(discoveryApiRef);
  const fetchApi = useApi(fetchApiRef);
  const slug = useMemo(() => parseSlug(entity), [entity]);

  const [entries, setEntries] = useState<TreeEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cwd, setCwd] = useState('');
  const [truncated, setTruncated] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      if (!slug) {
        return;
      }
      setLoading(true);
      setError(null);
      try {
        // Same backend PAT path as GitHub Actions (not the /github/api proxy)
        const base = await discoveryApi.getBaseUrl('nh44-scm');
        const url = `${base}/repos/${slug.owner}/${slug.repo}/tree?ref=HEAD`;
        const res = await fetchApi.fetch(url);
        if (!res.ok) {
          const body = await res.text();
          let detail = body.slice(0, 240);
          try {
            const parsed = JSON.parse(body);
            detail = parsed.detail || parsed.error || detail;
          } catch {
            /* keep raw slice */
          }
          throw new Error(`GitHub tree ${res.status}: ${detail}`);
        }
        const data = await res.json();
        if (cancelled) {
          return;
        }
        setTruncated(Boolean(data.truncated));
        setEntries(
          (data.tree || []).map((t: TreeEntry) => ({
            path: t.path,
            type: t.type,
            sha: t.sha,
          })),
        );
      } catch (e: any) {
        if (!cancelled) {
          setError(e?.message || String(e));
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [slug, discoveryApi, fetchApi]);

  if (!slug) {
    return (
      <Content>
        <WarningPanel
          title="No GitHub repository linked"
          severity="info"
        >
          Add annotation{' '}
          <code>github.com/project-slug: owner/repo</code> on this entity.
        </WarningPanel>
      </Content>
    );
  }

  const nodes = childrenAt(entries, cwd);
  const crumbs = cwd ? cwd.split('/') : [];
  const githubRoot = `https://github.com/${slug.owner}/${slug.repo}`;

  return (
    <Content>
      <InfoCard
        title={`Repository — ${slug.owner}/${slug.repo}`}
        action={
          <IconButton
            component="a"
            href={cwd ? `${githubRoot}/tree/HEAD/${cwd}` : githubRoot}
            target="_blank"
            rel="noopener noreferrer"
            title="Open on GitHub"
          >
            <OpenInNewIcon />
          </IconButton>
        }
      >
        {loading && (
          <Box display="flex" justifyContent="center" p={4}>
            <CircularProgress />
          </Box>
        )}
        {error && (
          <WarningPanel title="Failed to load GitHub tree" severity="error">
            {error}
            <Typography variant="body2" style={{ marginTop: 8 }}>
              Uses the same <code>GITHUB_TOKEN</code> as GitHub Actions via{' '}
              <code>/api/nh44-scm</code>. Restart yarn after{' '}
              <code>source ./scripts/load-env.sh</code>.
            </Typography>
          </WarningPanel>
        )}
        {!loading && !error && (
          <>
            {truncated && (
              <WarningPanel title="Tree truncated" severity="warning">
                This repository is large; GitHub returned a partial tree.
              </WarningPanel>
            )}
            <Box mb={1} display="flex" alignItems="center">
              {cwd !== '' && (
                <IconButton
                  size="small"
                  onClick={() => {
                    const parts = cwd.split('/');
                    parts.pop();
                    setCwd(parts.join('/'));
                  }}
                  title="Up one folder"
                >
                  <ArrowBackIcon fontSize="small" />
                </IconButton>
              )}
              <Breadcrumbs>
                <MuiLink
                  component="button"
                  variant="body2"
                  onClick={() => setCwd('')}
                  style={{ cursor: 'pointer' }}
                >
                  {slug.repo}
                </MuiLink>
                {crumbs.map((part, i) => {
                  const path = crumbs.slice(0, i + 1).join('/');
                  return (
                    <MuiLink
                      key={path}
                      component="button"
                      variant="body2"
                      onClick={() => setCwd(path)}
                      style={{ cursor: 'pointer' }}
                    >
                      {part}
                    </MuiLink>
                  );
                })}
              </Breadcrumbs>
            </Box>
            <List dense>
              {nodes.length === 0 && (
                <ListItem>
                  <ListItemText primary="(empty folder)" />
                </ListItem>
              )}
              {nodes.map(node => (
                <ListItem
                  key={node.path}
                  button
                  onClick={() => {
                    if (node.type === 'tree') {
                      setCwd(node.path);
                    } else {
                      window.open(
                        `${githubRoot}/blob/HEAD/${node.path}`,
                        '_blank',
                        'noopener,noreferrer',
                      );
                    }
                  }}
                >
                  <ListItemIcon>
                    {node.type === 'tree' ? (
                      <FolderIcon color="primary" />
                    ) : (
                      <InsertDriveFileIcon />
                    )}
                  </ListItemIcon>
                  <ListItemText
                    primary={node.name}
                    secondary={node.type === 'tree' ? 'Folder' : 'File'}
                  />
                </ListItem>
              ))}
            </List>
          </>
        )}
      </InfoCard>
    </Content>
  );
};
