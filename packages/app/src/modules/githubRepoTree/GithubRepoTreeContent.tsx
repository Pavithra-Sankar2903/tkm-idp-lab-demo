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
  TableRow,
  Typography,
  makeStyles,
} from '@material-ui/core';
import FolderIcon from '@material-ui/icons/Folder';
import FolderOpenIcon from '@material-ui/icons/FolderOpen';
import InsertDriveFileOutlinedIcon from '@material-ui/icons/InsertDriveFileOutlined';
import ExpandMoreIcon from '@material-ui/icons/ExpandMore';
import ChevronRightIcon from '@material-ui/icons/ChevronRight';
import OpenInNewIcon from '@material-ui/icons/OpenInNew';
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

type TreeEntry = {
  path: string;
  type: 'blob' | 'tree' | 'commit';
  sha: string;
  size?: number;
};

type TreeNode = {
  name: string;
  path: string;
  type: 'file' | 'dir';
  children: TreeNode[];
};

const useStyles = makeStyles(theme => {
  const border = theme.palette.type === 'dark' ? '#d0d7de' : '#d0d7de';
  const borderDark = theme.palette.type === 'dark' ? '#30363d' : '#d0d7de';
  const muted = theme.palette.type === 'dark' ? '#656d76' : '#656d76';
  const link = theme.palette.type === 'dark' ? '#0969da' : '#0969da';
  const hover = theme.palette.type === 'dark' ? '#f6f8fa' : '#f6f8fa';
  const selected = theme.palette.type === 'dark' ? '#ddf4ff' : '#ddf4ff';
  const bg = theme.palette.type === 'dark' ? '#ffffff' : '#ffffff';
  const sideBg = theme.palette.type === 'dark' ? '#f6f8fa' : '#f6f8fa';

  return {
    wrap: {
      display: 'flex',
      border: `1px solid ${borderDark}`,
      borderRadius: 6,
      overflow: 'hidden',
      backgroundColor: bg,
      minHeight: 520,
      // Force a light GitHub-like look in both themes for this panel
      color: '#1f2328',
    },
    sidebar: {
      width: 280,
      minWidth: 220,
      maxWidth: 320,
      borderRight: `1px solid ${border}`,
      backgroundColor: sideBg,
      display: 'flex',
      flexDirection: 'column',
      overflow: 'hidden',
    },
    sideHeader: {
      padding: theme.spacing(1.25, 1.5),
      borderBottom: `1px solid ${border}`,
      backgroundColor: '#ffffff',
    },
    branchSelect: {
      width: '100%',
      backgroundColor: '#ffffff',
      borderRadius: 6,
      '& .MuiOutlinedInput-notchedOutline': {
        borderColor: border,
      },
      '& .MuiSelect-select': {
        paddingTop: 6,
        paddingBottom: 6,
        fontSize: '0.85rem',
        fontWeight: 600,
      },
    },
    treeScroll: {
      flex: 1,
      overflow: 'auto',
      padding: theme.spacing(0.5, 0),
    },
    treeRow: {
      display: 'flex',
      alignItems: 'center',
      gap: 2,
      width: '100%',
      border: 'none',
      background: 'none',
      textAlign: 'left',
      cursor: 'pointer',
      padding: '3px 8px',
      fontSize: '0.8rem',
      color: '#1f2328',
      fontFamily: 'inherit',
      borderRadius: 0,
      '&:hover': {
        backgroundColor: hover,
      },
    },
    treeRowActive: {
      backgroundColor: `${selected} !important`,
      fontWeight: 600,
    },
    treeLabel: {
      overflow: 'hidden',
      textOverflow: 'ellipsis',
      whiteSpace: 'nowrap',
      flex: 1,
    },
    chevron: {
      width: 18,
      height: 18,
      color: muted,
      flexShrink: 0,
    },
    chevronSpacer: {
      width: 18,
      flexShrink: 0,
    },
    folderIcon: {
      color: '#54aeff',
      fontSize: '1rem !important',
      flexShrink: 0,
    },
    fileIcon: {
      color: muted,
      fontSize: '1rem !important',
      flexShrink: 0,
    },
    main: {
      flex: 1,
      minWidth: 0,
      display: 'flex',
      flexDirection: 'column',
      backgroundColor: '#ffffff',
    },
    mainHeader: {
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: theme.spacing(1),
      flexWrap: 'wrap',
      padding: theme.spacing(1.25, 2),
      borderBottom: `1px solid ${border}`,
    },
    crumb: {
      cursor: 'pointer',
      fontWeight: 600,
      color: link,
      border: 'none',
      background: 'none',
      padding: 0,
      font: 'inherit',
      fontSize: '0.9rem',
    },
    crumbCurrent: {
      color: '#1f2328',
      fontWeight: 600,
      fontSize: '0.9rem',
    },
    muted: {
      color: muted,
      fontSize: '0.8rem',
    },
    row: {
      cursor: 'pointer',
      '&:hover': {
        backgroundColor: hover,
      },
    },
    cell: {
      borderBottom: `1px solid #d8dee4`,
      paddingTop: 8,
      paddingBottom: 8,
      fontSize: '0.875rem',
    },
    nameCell: {
      display: 'flex',
      alignItems: 'center',
      gap: 10,
    },
    nameLink: {
      color: '#1f2328',
      fontWeight: 500,
      '&:hover': {
        color: link,
        textDecoration: 'underline',
      },
    },
    parentRow: {
      color: link,
      fontWeight: 600,
    },
    fileViewHeader: {
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: theme.spacing(1),
      flexWrap: 'wrap',
      padding: theme.spacing(1, 2),
      borderBottom: `1px solid ${border}`,
      backgroundColor: '#f6f8fa',
    },
    codeWrap: {
      display: 'flex',
      overflow: 'auto',
      flex: 1,
      maxHeight: '70vh',
      backgroundColor: '#ffffff',
    },
    lineNumbers: {
      flexShrink: 0,
      padding: theme.spacing(2, 1.5),
      textAlign: 'right',
      userSelect: 'none',
      color: '#8c959f',
      borderRight: `1px solid #d8dee4`,
      fontSize: '0.8rem',
      fontFamily:
        'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
      lineHeight: 1.5,
    },
    code: {
      margin: 0,
      padding: theme.spacing(2),
      flex: 1,
      fontSize: '0.8rem',
      fontFamily:
        'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
      whiteSpace: 'pre',
      lineHeight: 1.5,
      color: '#1f2328',
    },
    empty: {
      padding: theme.spacing(4),
      textAlign: 'center',
      color: muted,
    },
    placeholder: {
      flex: 1,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      flexDirection: 'column',
      gap: theme.spacing(1),
      color: muted,
      padding: theme.spacing(4),
      backgroundColor: '#ffffff',
    },
    placeholderTitle: {
      fontSize: '0.95rem',
      fontWeight: 600,
      color: '#656d76',
    },
  };
});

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

function buildTree(entries: TreeEntry[]): TreeNode[] {
  const root: TreeNode[] = [];
  const map = new Map<string, TreeNode>();

  const ensureDir = (path: string): TreeNode => {
    const existing = map.get(path);
    if (existing) {
      return existing;
    }
    const name = path.includes('/') ? path.slice(path.lastIndexOf('/') + 1) : path;
    const node: TreeNode = { name, path, type: 'dir', children: [] };
    map.set(path, node);
    const parentPath = path.includes('/')
      ? path.slice(0, path.lastIndexOf('/'))
      : '';
    if (!parentPath) {
      root.push(node);
    } else {
      ensureDir(parentPath).children.push(node);
    }
    return node;
  };

  // Sort so parents come before children
  const sorted = [...entries].sort((a, b) => a.path.localeCompare(b.path));
  for (const entry of sorted) {
    if (entry.type === 'tree') {
      ensureDir(entry.path);
      continue;
    }
    if (entry.type !== 'blob') {
      continue;
    }
    const name = entry.path.includes('/')
      ? entry.path.slice(entry.path.lastIndexOf('/') + 1)
      : entry.path;
    const node: TreeNode = {
      name,
      path: entry.path,
      type: 'file',
      children: [],
    };
    map.set(entry.path, node);
    const parentPath = entry.path.includes('/')
      ? entry.path.slice(0, entry.path.lastIndexOf('/'))
      : '';
    if (!parentPath) {
      root.push(node);
    } else {
      ensureDir(parentPath).children.push(node);
    }
  }

  const sortNodes = (nodes: TreeNode[]) => {
    nodes.sort((a, b) => {
      if (a.type !== b.type) {
        return a.type === 'dir' ? -1 : 1;
      }
      return a.name.localeCompare(b.name);
    });
    nodes.forEach(n => sortNodes(n.children));
  };
  sortNodes(root);
  return root;
}

function decodeFileContent(data: {
  content?: string;
  encoding?: string;
  size?: number;
}) {
  if (!data.content) {
    return data.size && data.size > 0
      ? '(binary or empty file — open on GitHub)'
      : '';
  }
  if (data.encoding === 'base64') {
    try {
      const binary = atob(data.content.replace(/\n/g, ''));
      const bytes = Uint8Array.from(binary, c => c.charCodeAt(0));
      const text = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
      const sample = text.slice(0, 2000);
      const nonPrintable = (sample.match(/[\x00-\x08\x0e-\x1f]/g) || []).length;
      if (nonPrintable > sample.length * 0.1) {
        return '(binary file — open on GitHub)';
      }
      return text.length > 400_000
        ? `${text.slice(0, 400_000)}\n\n… truncated …`
        : text;
    } catch {
      return '(unable to decode file content)';
    }
  }
  return String(data.content);
}

type SidebarTreeProps = {
  nodes: TreeNode[];
  depth: number;
  expanded: Set<string>;
  selectedPath: string;
  onToggle: (path: string) => void;
  onOpenDir: (path: string) => void;
  onOpenFile: (path: string, name: string) => void;
  classes: ReturnType<typeof useStyles>;
};

const SidebarTree = ({
  nodes,
  depth,
  expanded,
  selectedPath,
  onToggle,
  onOpenDir,
  onOpenFile,
  classes,
}: SidebarTreeProps) => (
  <>
    {nodes.map(node => {
      const isDir = node.type === 'dir';
      const isOpen = expanded.has(node.path);
      const isActive = selectedPath === node.path;
      return (
        <React.Fragment key={node.path}>
          <button
            type="button"
            className={`${classes.treeRow} ${
              isActive ? classes.treeRowActive : ''
            }`}
            style={{ paddingLeft: 8 + depth * 14 }}
            onClick={() => {
              if (isDir) {
                onToggle(node.path);
                onOpenDir(node.path);
              } else {
                onOpenFile(node.path, node.name);
              }
            }}
            title={node.path}
          >
            {isDir ? (
              isOpen ? (
                <ExpandMoreIcon className={classes.chevron} />
              ) : (
                <ChevronRightIcon className={classes.chevron} />
              )
            ) : (
              <span className={classes.chevronSpacer} />
            )}
            {isDir ? (
              isOpen ? (
                <FolderOpenIcon className={classes.folderIcon} />
              ) : (
                <FolderIcon className={classes.folderIcon} />
              )
            ) : (
              <InsertDriveFileOutlinedIcon className={classes.fileIcon} />
            )}
            <span className={classes.treeLabel}>{node.name}</span>
          </button>
          {isDir && isOpen && node.children.length > 0 && (
            <SidebarTree
              nodes={node.children}
              depth={depth + 1}
              expanded={expanded}
              selectedPath={selectedPath}
              onToggle={onToggle}
              onOpenDir={onOpenDir}
              onOpenFile={onOpenFile}
              classes={classes}
            />
          )}
        </React.Fragment>
      );
    })}
  </>
);

export const GithubRepoTreeContent = () => {
  const classes = useStyles();
  const { entity } = useEntity();
  const discoveryApi = useApi(discoveryApiRef);
  const fetchApi = useApi(fetchApiRef);
  const slug = useMemo(() => parseSlug(entity), [entity]);

  const [branch, setBranch] = useState('main');
  const [branches, setBranches] = useState<string[]>([]);
  const [treeRoots, setTreeRoots] = useState<TreeNode[]>([]);
  const [treeLoading, setTreeLoading] = useState(false);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [cwd, setCwd] = useState('');
  const [centerActive, setCenterActive] = useState(false);
  const [items, setItems] = useState<ContentItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fileView, setFileView] = useState<ContentItem | null>(null);
  const [fileText, setFileText] = useState<string | null>(null);
  const [fileLoading, setFileLoading] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);

  const githubRoot = slug
    ? `https://github.com/${slug.owner}/${slug.repo}`
    : '';

  const selectedPath = fileView?.path || cwd;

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

  // Load branches + default branch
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
        setBranch(
          list.includes(defaultBranch)
            ? defaultBranch
            : list[0] || defaultBranch,
        );
      } catch {
        /* keep main */
      }
    }
    loadMeta();
    return () => {
      cancelled = true;
    };
  }, [slug, scmFetch]);

  // Load full recursive tree for sidebar
  useEffect(() => {
    let cancelled = false;
    async function loadTree() {
      if (!slug) {
        return;
      }
      setTreeLoading(true);
      try {
        const data = await scmFetch(
          `/repos/${slug.owner}/${slug.repo}/tree?ref=${encodeURIComponent(
            branch,
          )}`,
        );
        if (cancelled) {
          return;
        }
        const entries: TreeEntry[] = data.tree || [];
        setTreeRoots(buildTree(entries));
        setExpanded(new Set());
        setCenterActive(false);
        setCwd('');
        setFileView(null);
        setFileText(null);
        setFileError(null);
        setItems([]);
      } catch {
        if (!cancelled) {
          setTreeRoots([]);
        }
      } finally {
        if (!cancelled) {
          setTreeLoading(false);
        }
      }
    }
    loadTree();
    return () => {
      cancelled = true;
    };
  }, [slug, branch, scmFetch]);

  // Load folder listing for main panel (only after user picks a folder)
  useEffect(() => {
    let cancelled = false;
    async function loadContents() {
      if (!slug || fileView || !centerActive) {
        return;
      }
      setLoading(true);
      setError(null);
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
        if (!Array.isArray(data)) {
          setItems(data.type === 'file' ? [data] : []);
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
  }, [slug, branch, cwd, fileView, centerActive, scmFetch]);

  const openDir = (path: string) => {
    setFileView(null);
    setFileText(null);
    setFileError(null);
    setCenterActive(true);
    setCwd(path);
    // Expand ancestors
    setExpanded(prev => {
      const next = new Set(prev);
      if (path) {
        next.add(path);
        const parts = path.split('/');
        for (let i = 1; i < parts.length; i += 1) {
          next.add(parts.slice(0, i).join('/'));
        }
      }
      return next;
    });
  };

  const openFile = async (path: string, name: string) => {
    if (!slug) {
      return;
    }
    const parent = path.includes('/')
      ? path.slice(0, path.lastIndexOf('/'))
      : '';
    setCenterActive(true);
    setCwd(parent);
    setExpanded(prev => {
      const next = new Set(prev);
      if (parent) {
        next.add(parent);
        const parts = parent.split('/');
        for (let i = 1; i < parts.length; i += 1) {
          next.add(parts.slice(0, i).join('/'));
        }
      }
      return next;
    });
    setFileView({
      name,
      path,
      type: 'file',
      sha: '',
    });
    setFileLoading(true);
    setFileText(null);
    setFileError(null);
    try {
      const q = new URLSearchParams({ ref: branch, path });
      const data = await scmFetch(
        `/repos/${slug.owner}/${slug.repo}/contents?${q.toString()}`,
      );
      setFileView({
        name: data.name || name,
        path: data.path || path,
        type: 'file',
        size: data.size,
        sha: data.sha || '',
        html_url: data.html_url,
        download_url: data.download_url,
      });
      setFileText(decodeFileContent(data));
    } catch (e: any) {
      setFileError(e?.message || String(e));
    } finally {
      setFileLoading(false);
    }
  };

  const toggleExpand = (path: string) => {
    setExpanded(prev => {
      const next = new Set(prev);
      if (next.has(path)) {
        next.delete(path);
      } else {
        next.add(path);
      }
      return next;
    });
  };

  const closeFile = () => {
    setFileView(null);
    setFileText(null);
    setFileError(null);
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

  const crumbs = fileView
    ? fileView.path.split('/')
    : cwd
    ? cwd.split('/')
    : [];

  return (
    <Content>
      <Box className={classes.wrap}>
        {/* Left: file tree */}
        <Box className={classes.sidebar}>
          <Box className={classes.sideHeader}>
            <FormControl variant="outlined" size="small" fullWidth>
              <Select
                className={classes.branchSelect}
                value={branch}
                onChange={e => {
                  setBranch(String(e.target.value));
                  setCwd('');
                  setCenterActive(false);
                  setItems([]);
                  closeFile();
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
          <Box className={classes.treeScroll}>
            {treeLoading ? (
              <Box display="flex" justifyContent="center" p={3}>
                <CircularProgress size={22} />
              </Box>
            ) : treeRoots.length === 0 ? (
              <Typography className={classes.empty}>No files</Typography>
            ) : (
              <SidebarTree
                nodes={treeRoots}
                depth={0}
                expanded={expanded}
                selectedPath={selectedPath}
                onToggle={toggleExpand}
                onOpenDir={openDir}
                onOpenFile={openFile}
                classes={classes}
              />
            )}
          </Box>
        </Box>

        {/* Right: folder listing or file content */}
        <Box className={classes.main}>
          <Box className={classes.mainHeader}>
            <Breadcrumbs separator="/">
              <button
                type="button"
                className={classes.crumb}
                onClick={() => {
                  closeFile();
                  setCenterActive(false);
                  setCwd('');
                  setItems([]);
                }}
              >
                {slug.repo}
              </button>
              {centerActive &&
                crumbs.map((part, i) => {
                  const path = crumbs.slice(0, i + 1).join('/');
                  const isLast = i === crumbs.length - 1;
                  if (isLast && fileView) {
                    return (
                      <span key={path} className={classes.crumbCurrent}>
                        {part}
                      </span>
                    );
                  }
                  return (
                    <button
                      type="button"
                      key={path}
                      className={classes.crumb}
                      onClick={() => {
                        closeFile();
                        openDir(path);
                      }}
                    >
                      {part}
                    </button>
                  );
                })}
            </Breadcrumbs>
            <Button
              size="small"
              variant="outlined"
              startIcon={<OpenInNewIcon />}
              href={
                fileView
                  ? fileView.html_url ||
                    `${githubRoot}/blob/${branch}/${fileView.path}`
                  : cwd
                  ? `${githubRoot}/tree/${branch}/${cwd}`
                  : githubRoot
              }
              target="_blank"
              rel="noopener noreferrer"
            >
              Open on GitHub
            </Button>
          </Box>

          {!centerActive && !fileView ? (
            <Box className={classes.placeholder}>
              <FolderOpenIcon style={{ fontSize: 40, color: '#d0d7de' }} />
              <Typography className={classes.placeholderTitle}>
                Select a folder or file
              </Typography>
              <Typography className={classes.muted}>
                Click an item in the tree to view it here
              </Typography>
            </Box>
          ) : fileView ? (
            <>
              <Box className={classes.fileViewHeader}>
                <Box>
                  <Typography variant="subtitle2">{fileView.name}</Typography>
                  <Typography className={classes.muted}>
                    {formatSize(fileView.size)} · {branch}
                  </Typography>
                </Box>
                <Button size="small" variant="outlined" onClick={closeFile}>
                  Back to folder
                </Button>
              </Box>
              {fileLoading && (
                <Box display="flex" justifyContent="center" p={4}>
                  <CircularProgress size={28} />
                </Box>
              )}
              {fileError && (
                <Box p={2}>
                  <WarningPanel title="Failed to load file" severity="error">
                    {fileError}
                  </WarningPanel>
                </Box>
              )}
              {!fileLoading && !fileError && fileText != null && (
                <Box className={classes.codeWrap}>
                  <pre className={classes.lineNumbers}>
                    {fileText
                      .split('\n')
                      .map((_, i) => i + 1)
                      .join('\n')}
                  </pre>
                  <pre className={classes.code}>{fileText}</pre>
                </Box>
              )}
            </>
          ) : (
            <>
              {loading && (
                <Box display="flex" justifyContent="center" p={4}>
                  <CircularProgress size={28} />
                </Box>
              )}
              {error && (
                <Box p={2}>
                  <WarningPanel
                    title="Failed to load repository"
                    severity="error"
                  >
                    {error}
                  </WarningPanel>
                </Box>
              )}
              {!loading && !error && (
                <TableContainer>
                  <Table size="small">
                    <TableBody>
                      {cwd !== '' && (
                        <TableRow
                          className={classes.row}
                          hover
                          onClick={() => {
                            const parts = cwd.split('/');
                            parts.pop();
                            openDir(parts.join('/'));
                          }}
                        >
                          <TableCell className={classes.cell}>
                            <Box className={classes.nameCell}>
                              <FolderIcon className={classes.folderIcon} />
                              <span className={classes.parentRow}>..</span>
                            </Box>
                          </TableCell>
                          <TableCell className={classes.cell} align="right">
                            <span className={classes.muted}> </span>
                          </TableCell>
                        </TableRow>
                      )}
                      {items.length === 0 && (
                        <TableRow>
                          <TableCell className={classes.cell} colSpan={2}>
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
                              openDir(item.path);
                            } else {
                              openFile(item.path, item.name);
                            }
                          }}
                        >
                          <TableCell className={classes.cell}>
                            <Box className={classes.nameCell}>
                              {item.type === 'dir' ? (
                                <FolderIcon className={classes.folderIcon} />
                              ) : (
                                <InsertDriveFileOutlinedIcon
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
                            <Box
                              display="flex"
                              alignItems="center"
                              justifyContent="flex-end"
                              style={{ gap: 8 }}
                            >
                              <span className={classes.muted}>
                                {item.type === 'dir'
                                  ? '—'
                                  : formatSize(item.size)}
                              </span>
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
                            </Box>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>
              )}
            </>
          )}
        </Box>
      </Box>
    </Content>
  );
};
