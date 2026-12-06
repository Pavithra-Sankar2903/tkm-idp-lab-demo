import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Box,
  Breadcrumbs,
  Button,
  CircularProgress,
  FormControl,
  IconButton,
  Link as MuiLink,
  MenuItem,
  Select,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
  makeStyles,
} from '@material-ui/core';
import FolderIcon from '@material-ui/icons/Folder';
import InsertDriveFileOutlinedIcon from '@material-ui/icons/InsertDriveFileOutlined';
import ArrowBackIcon from '@material-ui/icons/ArrowBack';
import OpenInNewIcon from '@material-ui/icons/OpenInNew';
import CodeIcon from '@material-ui/icons/Code';
import { Content, WarningPanel } from '@backstage/core-components';
import { useApi, discoveryApiRef, fetchApiRef } from '@backstage/core-plugin-api';
import { useEntity } from '@backstage/plugin-catalog-react';

type ContentItem = {
  name: string;
  path: string;
  type: 'file' | 'dir' | 'symlink' | 'submodule';
  size?: number;
  sha: string;
  html_url?: string;
  download_url?: string | null;
};

const useStyles = makeStyles(theme => ({
  wrap: {
    border: `1px solid ${theme.palette.type === 'dark' ? '#30363d' : '#d0d7de'}`,
    borderRadius: 6,
    overflow: 'hidden',
    backgroundColor: theme.palette.type === 'dark' ? '#0d1117' : '#ffffff',
  },
  header: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: theme.spacing(1),
    flexWrap: 'wrap',
    padding: theme.spacing(1.5, 2),
    borderBottom: `1px solid ${
      theme.palette.type === 'dark' ? '#30363d' : '#d0d7de'
    }`,
    backgroundColor: theme.palette.type === 'dark' ? '#161b22' : '#f6f8fa',
  },
  repoTitle: {
    fontWeight: 600,
    fontSize: '1.05rem',
    fontFamily:
      'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
  },
  branchSelect: {
    minWidth: 140,
    backgroundColor: theme.palette.type === 'dark' ? '#21262d' : '#ffffff',
    borderRadius: 6,
    '& .MuiOutlinedInput-notchedOutline': {
      borderColor: theme.palette.type === 'dark' ? '#30363d' : '#d0d7de',
    },
    '& .MuiSelect-select': {
      paddingTop: 6,
      paddingBottom: 6,
      fontSize: '0.85rem',
      fontWeight: 600,
    },
  },
  breadcrumbBar: {
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing(1),
    padding: theme.spacing(1.25, 2),
    borderBottom: `1px solid ${
      theme.palette.type === 'dark' ? '#30363d' : '#d0d7de'
    }`,
    backgroundColor: theme.palette.type === 'dark' ? '#0d1117' : '#ffffff',
  },
  crumb: {
    cursor: 'pointer',
    fontWeight: 600,
    color: theme.palette.type === 'dark' ? '#2f81f7' : '#0969da',
    border: 'none',
    background: 'none',
    padding: 0,
    font: 'inherit',
  },
  tableHead: {
    backgroundColor: theme.palette.type === 'dark' ? '#161b22' : '#f6f8fa',
  },
  headCell: {
    fontWeight: 600,
    fontSize: '0.75rem',
    color: theme.palette.type === 'dark' ? '#8b949e' : '#656d76',
    borderBottom: `1px solid ${
      theme.palette.type === 'dark' ? '#30363d' : '#d0d7de'
    }`,
    paddingTop: 8,
    paddingBottom: 8,
  },
  row: {
    cursor: 'pointer',
    '&:hover': {
      backgroundColor: theme.palette.type === 'dark' ? '#161b22' : '#f6f8fa',
    },
  },
  cell: {
    borderBottom: `1px solid ${
      theme.palette.type === 'dark' ? '#21262d' : '#d8dee4'
    }`,
    paddingTop: 8,
    paddingBottom: 8,
  },
  nameCell: {
    display: 'flex',
    alignItems: 'center',
    gap: 10,
  },
  folderIcon: {
    color: theme.palette.type === 'dark' ? '#8b949e' : '#54aeff',
  },
  fileIcon: {
    color: theme.palette.type === 'dark' ? '#8b949e' : '#656d76',
  },
  nameLink: {
    color: theme.palette.type === 'dark' ? '#e6edf3' : '#1f2328',
    fontWeight: 500,
    '&:hover': {
      color: theme.palette.type === 'dark' ? '#2f81f7' : '#0969da',
      textDecoration: 'underline',
    },
  },
  muted: {
    color: theme.palette.type === 'dark' ? '#8b949e' : '#656d76',
    fontSize: '0.8rem',
  },
  preview: {
    marginTop: theme.spacing(2),
    border: `1px solid ${theme.palette.type === 'dark' ? '#30363d' : '#d0d7de'}`,
    borderRadius: 6,
    overflow: 'hidden',
  },
  previewHeader: {
    padding: theme.spacing(1, 2),
    backgroundColor: theme.palette.type === 'dark' ? '#161b22' : '#f6f8fa',
    borderBottom: `1px solid ${
      theme.palette.type === 'dark' ? '#30363d' : '#d0d7de'
    }`,
    fontWeight: 600,
    fontSize: '0.85rem',
  },
  previewCode: {
    margin: 0,
    padding: theme.spacing(2),
    overflow: 'auto',
    maxHeight: 420,
    fontSize: '0.8rem',
    fontFamily:
      'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
    backgroundColor: theme.palette.type === 'dark' ? '#0d1117' : '#ffffff',
    whiteSpace: 'pre-wrap',
    wordBreak: 'break-word',
  },
}));

function parseSlug(entity: ReturnType<typeof useEntity>['entity']): {
  owner: string;
  repo: string;
} | null {
  const slug = entity.metadata.annotations?.['github.com/project-slug'];
  if (!slug || !slug.includes('/')) {
    return null;
  }
  const [owner, repo] = slug.split('/');
  return owner && repo ? { owner, repo } : null;
}

function formatSize(bytes?: number) {
  if (bytes == null || Number.isNaN(bytes)) {
    return '—';
  }
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const GithubRepoTreeContent = () => {
  const classes = useStyles();
  const { entity } = useEntity();
  const discoveryApi = useApi(discoveryApiRef);
  const fetchApi = useApi(fetchApiRef);
  const slug = useMemo(() => parseSlug(entity), [entity]);

  const [branch, setBranch] = useState('main');
  const [branches, setBranches] = useState<string[]>([]);
  const [cwd, setCwd] = useState('');
  const [items, setItems] = useState<ContentItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<ContentItem | null>(null);
  const [previewText, setPreviewText] = useState<string | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  const githubRoot = slug
    ? `https://github.com/${slug.owner}/${slug.repo}`
    : '';

  const scmFetch = useCallback(
    async (path: string) => {
      const base = await discoveryApi.getBaseUrl('nh44-scm');
      const res = await fetchApi.fetch(`${base}${path}`);
      const body = await res.text();
      if (!res.ok) {
        let detail = body.slice(0, 240);
        try {
          const parsed = JSON.parse(body);
          detail = parsed.detail || parsed.error || detail;
        } catch {
          /* ignore */
        }
        throw new Error(`${res.status}: ${detail}`);
      }
      return JSON.parse(body);
    },
    [discoveryApi, fetchApi],
  );

  useEffect(() => {
    let cancelled = false;
    async function loadMeta() {
      if (!slug) {
        return;
      }
      try {
        const [repo, branchData] = await Promise.all([
          scmFetch(`/repos/${slug.owner}/${slug.repo}`),
          scmFetch(`/repos/${slug.owner}/${slug.repo}/branches`),
        ]);
        if (cancelled) {
          return;
        }
        const list: string[] = branchData.branches || [];
        setBranches(list);
        const defaultBranch = repo.default_branch || 'main';
        setBranch(list.includes(defaultBranch) ? defaultBranch : list[0] || defaultBranch);
      } catch {
        /* keep main */
      }
    }
    loadMeta();
    return () => {
      cancelled = true;
    };
  }, [slug, scmFetch]);

  useEffect(() => {
    let cancelled = false;
    async function loadContents() {
      if (!slug) {
        return;
      }
      setLoading(true);
      setError(null);
      setPreview(null);
      setPreviewText(null);
      try {
        const q = new URLSearchParams({
          ref: branch,
          path: cwd,
        });
        const data = await scmFetch(
          `/repos/${slug.owner}/${slug.repo}/contents?${q.toString()}`,
        );
        if (cancelled) {
          return;
        }
        // File object when path points to a single file
        if (!Array.isArray(data)) {
          if (data.type === 'file') {
            setItems([data]);
          } else {
            setItems([]);
          }
          return;
        }
        const sorted = [...data].sort((a: ContentItem, b: ContentItem) => {
          if (a.type !== b.type) {
            return a.type === 'dir' ? -1 : 1;
          }
          return a.name.localeCompare(b.name);
        });
        setItems(sorted);
      } catch (e: any) {
        if (!cancelled) {
          setError(e?.message || String(e));
          setItems([]);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }
    loadContents();
    return () => {
      cancelled = true;
    };
  }, [slug, branch, cwd, scmFetch]);

  const openPreview = async (item: ContentItem) => {
    if (item.type !== 'file') {
      return;
    }
    setPreview(item);
    setPreviewLoading(true);
    setPreviewText(null);
    try {
      if (item.download_url) {
        const res = await fetchApi.fetch(item.download_url);
        const text = await res.text();
        setPreviewText(
          text.length > 200_000
            ? `${text.slice(0, 200_000)}\n\n… truncated …`
            : text,
        );
      } else {
        setPreviewText('(binary or empty file — open on GitHub)');
      }
    } catch (e: any) {
      setPreviewText(`Failed to load preview: ${e?.message || e}`);
    } finally {
      setPreviewLoading(false);
    }
  };

  if (!slug) {
    return (
      <Content>
        <WarningPanel title="No GitHub repository linked" severity="info">
          Add annotation <code>github.com/project-slug: owner/repo</code>.
        </WarningPanel>
      </Content>
    );
  }

  const crumbs = cwd ? cwd.split('/') : [];

  return (
    <Content>
      <Box className={classes.wrap}>
        <Box className={classes.header}>
          <Box display="flex" alignItems="center" style={{ gap: 10 }}>
            <CodeIcon fontSize="small" />
            <Typography className={classes.repoTitle}>
              {slug.owner}/{slug.repo}
            </Typography>
            <FormControl variant="outlined" size="small">
              <Select
                className={classes.branchSelect}
                value={branch}
                onChange={e => {
                  setBranch(String(e.target.value));
                  setCwd('');
                }}
                displayEmpty
              >
                {(branches.length ? branches : [branch]).map(b => (
                  <MenuItem key={b} value={b}>
                    {b}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Box>
          <Button
            size="small"
            variant="outlined"
            startIcon={<OpenInNewIcon />}
            href={cwd ? `${githubRoot}/tree/${branch}/${cwd}` : githubRoot}
            target="_blank"
            rel="noopener noreferrer"
          >
            Open on GitHub
          </Button>
        </Box>

        <Box className={classes.breadcrumbBar}>
          {cwd !== '' && (
            <IconButton
              size="small"
              onClick={() => {
                const parts = cwd.split('/');
                parts.pop();
                setCwd(parts.join('/'));
              }}
              title="Parent directory"
            >
              <ArrowBackIcon fontSize="small" />
            </IconButton>
          )}
          <Breadcrumbs separator="/">
            <button
              type="button"
              className={classes.crumb}
              onClick={() => setCwd('')}
            >
              {slug.repo}
            </button>
            {crumbs.map((part, i) => {
              const path = crumbs.slice(0, i + 1).join('/');
              return (
                <button
                  type="button"
                  key={path}
                  className={classes.crumb}
                  onClick={() => setCwd(path)}
                >
                  {part}
                </button>
              );
            })}
          </Breadcrumbs>
        </Box>

        {loading && (
          <Box display="flex" justifyContent="center" p={4}>
            <CircularProgress size={28} />
          </Box>
        )}

        {error && (
          <Box p={2}>
            <WarningPanel title="Failed to load repository" severity="error">
              {error}
            </WarningPanel>
          </Box>
        )}

        {!loading && !error && (
          <TableContainer>
            <Table size="small">
              <TableHead className={classes.tableHead}>
                <TableRow>
                  <TableCell className={classes.headCell}>Name</TableCell>
                  <TableCell className={classes.headCell} align="right">
                    Size
                  </TableCell>
                  <TableCell className={classes.headCell} align="right">
                    Actions
                  </TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {items.length === 0 && (
                  <TableRow>
                    <TableCell className={classes.cell} colSpan={3}>
                      <Typography className={classes.muted}>
                        This directory is empty.
                      </Typography>
                    </TableCell>
                  </TableRow>
                )}
                {items.map(item => (
                  <TableRow
                    key={item.path}
                    className={classes.row}
                    hover
                    onClick={() => {
                      if (item.type === 'dir') {
                        setCwd(item.path);
                      } else {
                        openPreview(item);
                      }
                    }}
                  >
                    <TableCell className={classes.cell}>
                      <Box className={classes.nameCell}>
                        {item.type === 'dir' ? (
                          <FolderIcon
                            fontSize="small"
                            className={classes.folderIcon}
                          />
                        ) : (
                          <InsertDriveFileOutlinedIcon
                            fontSize="small"
                            className={classes.fileIcon}
                          />
                        )}
                        <MuiLink
                          component="button"
                          className={classes.nameLink}
                          underline="none"
                        >
                          {item.name}
                        </MuiLink>
                      </Box>
                    </TableCell>
                    <TableCell className={classes.cell} align="right">
                      <span className={classes.muted}>
                        {item.type === 'dir' ? '—' : formatSize(item.size)}
                      </span>
                    </TableCell>
                    <TableCell className={classes.cell} align="right">
                      <IconButton
                        size="small"
                        component="a"
                        href={
                          item.html_url ||
                          (item.type === 'dir'
                            ? `${githubRoot}/tree/${branch}/${item.path}`
                            : `${githubRoot}/blob/${branch}/${item.path}`)
                        }
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={e => e.stopPropagation()}
                        title="View on GitHub"
                      >
                        <OpenInNewIcon fontSize="small" />
                      </IconButton>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Box>

      {(previewLoading || preview) && (
        <Box className={classes.preview}>
          <Box
            className={classes.previewHeader}
            display="flex"
            alignItems="center"
            justifyContent="space-between"
          >
            <span>{preview?.path || 'Preview'}</span>
            {preview?.html_url && (
              <MuiLink
                href={preview.html_url}
                target="_blank"
                rel="noopener noreferrer"
              >
                View on GitHub
              </MuiLink>
            )}
          </Box>
          {previewLoading ? (
            <Box p={3} display="flex" justifyContent="center">
              <CircularProgress size={24} />
            </Box>
          ) : (
            <pre className={classes.previewCode}>{previewText}</pre>
          )}
        </Box>
      )}
    </Content>
  );
};
