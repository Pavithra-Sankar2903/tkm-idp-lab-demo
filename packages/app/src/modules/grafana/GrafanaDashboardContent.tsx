import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Box,
  CircularProgress,
  Grid,
  Typography,
  makeStyles,
} from '@material-ui/core';
import { Content, WarningPanel } from '@backstage/core-components';
import {
  useApi,
  configApiRef,
  discoveryApiRef,
  fetchApiRef,
} from '@backstage/core-plugin-api';
import { useEntity } from '@backstage/plugin-catalog-react';
import { GrafanaPanelImage } from './GrafanaPanelImage';

type GrafanaPanel = {
  id: number;
  title?: string;
  type?: string;
  panels?: GrafanaPanel[];
};

type DashboardPayload = {
  dashboard: {
    title: string;
    uid: string;
    panels?: GrafanaPanel[];
  };
  meta?: { slug?: string; url?: string };
};

const useStyles = makeStyles(theme => ({
  wrap: {
    display: 'flex',
    flexDirection: 'column',
    gap: theme.spacing(2),
  },
  header: {
    display: 'flex',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: theme.spacing(2),
    flexWrap: 'wrap',
  },
  title: {
    fontWeight: 600,
  },
  muted: {
    color: theme.palette.text.secondary,
    fontSize: '0.85rem',
  },
  panelCard: {
    border: `1px solid ${theme.palette.divider}`,
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: theme.palette.background.paper,
    height: '100%',
    display: 'flex',
    flexDirection: 'column',
  },
  panelTitle: {
    padding: theme.spacing(1, 1.5),
    borderBottom: `1px solid ${theme.palette.divider}`,
    fontWeight: 600,
    fontSize: '0.85rem',
    backgroundColor:
      theme.palette.type === 'dark'
        ? theme.palette.background.default
        : '#f6f8fa',
  },
  panelBody: {
    padding: theme.spacing(1),
    minHeight: 180,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#fff',
  },
  panelImg: {
    width: '100%',
    height: 'auto',
    display: 'block',
  },
}));

function flattenPanels(panels: GrafanaPanel[] = []): GrafanaPanel[] {
  const out: GrafanaPanel[] = [];
  for (const p of panels) {
    if (p.type === 'row') {
      if (p.panels?.length) {
        out.push(...flattenPanels(p.panels));
      }
      continue;
    }
    out.push(p);
  }
  return out;
}

function parseOverviewAnnotation(raw?: string): {
  uid: string;
  slug: string;
  orgId: string;
  /** Dashboard variables from the link, e.g. `&var-namespace=app-stg`. */
  vars: string;
} | null {
  if (!raw) {
    return null;
  }
  try {
    const url = new URL(raw);
    const parts = url.pathname.split('/').filter(Boolean);
    // /d/<uid>/<slug>
    const dIdx = parts.indexOf('d');
    if (dIdx < 0 || !parts[dIdx + 1]) {
      return null;
    }
    const vars = [...url.searchParams.entries()]
      .filter(([key]) => key.startsWith('var-'))
      .map(([key, value]) => `&${key}=${encodeURIComponent(value)}`)
      .join('');
    return {
      uid: parts[dIdx + 1],
      slug: parts[dIdx + 2] || parts[dIdx + 1],
      orgId: url.searchParams.get('orgId') || '1',
      vars,
    };
  } catch {
    return null;
  }
}

export const GrafanaDashboardContent = () => {
  const classes = useStyles();
  const { entity } = useEntity();
  const configApi = useApi(configApiRef);
  const discoveryApi = useApi(discoveryApiRef);
  const fetchApi = useApi(fetchApiRef);

  const overview = entity.metadata.annotations?.['grafana/overview-dashboard'];
  const parsed = useMemo(() => parseOverviewAnnotation(overview), [overview]);

  const [dashboard, setDashboard] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [proxyBase, setProxyBase] = useState('');

  const getProxyRoot = useCallback(async () => {
    const proxyPath =
      configApi.getOptionalString('grafana.proxyPath') || '/grafana/api';
    const base = await discoveryApi.getBaseUrl('proxy');
    return `${base}${proxyPath}`;
  }, [configApi, discoveryApi]);

  const grafanaFetch = useCallback(
    async (path: string) => {
      const root = await getProxyRoot();
      const res = await fetchApi.fetch(`${root}${path}`);
      const text = await res.text();
      if (!res.ok) {
        throw new Error(`${res.status}: ${text.slice(0, 200)}`);
      }
      return JSON.parse(text);
    },
    [getProxyRoot, fetchApi],
  );

  useEffect(() => {
    let cancelled = false;
    getProxyRoot().then(root => {
      if (!cancelled) {
        setProxyBase(root);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [getProxyRoot]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      if (!parsed) {
        return;
      }
      setLoading(true);
      setError(null);
      try {
        const data = (await grafanaFetch(
          `/api/dashboards/uid/${encodeURIComponent(parsed.uid)}`,
        )) as DashboardPayload;
        if (!cancelled) {
          setDashboard(data);
        }
      } catch (e: any) {
        if (!cancelled) {
          setError(e?.message || String(e));
          setDashboard(null);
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
  }, [parsed, grafanaFetch]);

  if (!parsed) {
    return (
      <Content>
        <WarningPanel title="No Grafana dashboard linked" severity="info">
          Add annotation{' '}
          <code>grafana/overview-dashboard: https://…/d/uid/slug</code>.
        </WarningPanel>
      </Content>
    );
  }

  const panels = flattenPanels(dashboard?.dashboard.panels || []);
  const slug = dashboard?.meta?.slug || parsed.slug;

  return (
    <Content>
      <Box className={classes.wrap}>
        <Box className={classes.header}>
          <Box>
            <Typography className={classes.title} variant="h6">
              {dashboard?.dashboard.title || 'Grafana dashboard'}
            </Typography>
            <Typography className={classes.muted}>
              Embedded in Backstage (last 24h) — no redirect to Grafana
            </Typography>
          </Box>
        </Box>

        {loading && (
          <Box display="flex" justifyContent="center" p={4}>
            <CircularProgress size={28} />
          </Box>
        )}

        {error && (
          <WarningPanel title="Failed to load Grafana dashboard" severity="error">
            {error}
          </WarningPanel>
        )}

        {!loading && !error && (
          <Grid container spacing={2}>
            {panels.map(panel => {
              const renderSrc =
                `${proxyBase}/render/d-solo/${encodeURIComponent(parsed.uid)}/` +
                `${encodeURIComponent(slug)}` +
                `?orgId=${encodeURIComponent(parsed.orgId)}` +
                `&panelId=${panel.id}` +
                `&from=now-24h&to=now&theme=light&width=1000&height=360` +
                parsed.vars;
              return (
                <Grid item xs={12} md={6} key={panel.id}>
                  <Box className={classes.panelCard}>
                    <Box className={classes.panelTitle}>
                      {panel.title || `Panel ${panel.id}`}
                    </Box>
                    <Box className={classes.panelBody}>
                      <GrafanaPanelImage
                        className={classes.panelImg}
                        src={renderSrc}
                        alt={panel.title || `Panel ${panel.id}`}
                      />
                    </Box>
                  </Box>
                </Grid>
              );
            })}
            {panels.length === 0 && (
              <Grid item xs={12}>
                <Typography className={classes.muted}>
                  This dashboard has no panels to display.
                </Typography>
              </Grid>
            )}
          </Grid>
        )}
      </Box>
    </Content>
  );
};
