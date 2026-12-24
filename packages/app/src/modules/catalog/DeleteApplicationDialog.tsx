import { useState } from 'react';
import {
  ANNOTATION_LOCATION,
  type Entity,
} from '@backstage/catalog-model';
import {
  discoveryApiRef,
  fetchApiRef,
  useApi,
} from '@backstage/core-plugin-api';
import { catalogApiRef } from '@backstage/plugin-catalog-react';
import Button from '@material-ui/core/Button';
import Checkbox from '@material-ui/core/Checkbox';
import CircularProgress from '@material-ui/core/CircularProgress';
import Dialog from '@material-ui/core/Dialog';
import DialogActions from '@material-ui/core/DialogActions';
import DialogContent from '@material-ui/core/DialogContent';
import DialogTitle from '@material-ui/core/DialogTitle';
import FormControlLabel from '@material-ui/core/FormControlLabel';
import Typography from '@material-ui/core/Typography';

type Props = {
  entity: Entity | null;
  onClose: () => void;
  onDeleted: () => void;
};

/** https://github.com/o/r/(blob|tree)/main/catalog-info.yaml → { owner, repo, branch } */
function parseLocation(entity: Entity) {
  const ref = entity.metadata.annotations?.[ANNOTATION_LOCATION] ?? '';
  const match = ref.match(
    /github\.com\/(?<owner>[^/]+)\/(?<repo>[^/]+)\/(?:blob|tree)\/(?<branch>[^/]+)\/catalog-info\.yaml/i,
  );
  if (!match?.groups) {
    return undefined;
  }
  const { owner, repo, branch } = match.groups;
  return { owner, repo, branch };
}

function isNotFound(error: any) {
  return error?.name === 'NotFoundError' || error?.response?.status === 404;
}

/** Confirm and remove an application (and its location) from the catalog. */
export const DeleteApplicationDialog = ({
  entity,
  onClose,
  onDeleted,
}: Props) => {
  const catalogApi = useApi(catalogApiRef);
  const discoveryApi = useApi(discoveryApiRef);
  const fetchApi = useApi(fetchApiRef);
  const [removeFile, setRemoveFile] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!entity) {
    return null;
  }

  const github = parseLocation(entity);

  const close = () => {
    if (!busy) {
      setError(null);
      setRemoveFile(false);
      onClose();
    }
  };

  const remove = async () => {
    setBusy(true);
    setError(null);
    try {
      if (removeFile && github) {
        const base = await discoveryApi.getBaseUrl('nh44-scm');
        const res = await fetchApi.fetch(
          `${base}/repos/${encodeURIComponent(
            github.owner,
          )}/${encodeURIComponent(
            github.repo,
          )}/catalog-info?ref=${encodeURIComponent(github.branch)}`,
          { method: 'DELETE' },
        );
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          throw new Error(
            body?.detail || body?.error || `GitHub returned ${res.status}`,
          );
        }
      }

      // Only url locations registered through the UI are removed. File and
      // provider locations are shared by many entities, so just the entity goes.
      const locationRef = entity.metadata.annotations?.[ANNOTATION_LOCATION];
      if (locationRef?.startsWith('url:')) {
        try {
          const location = await catalogApi.getLocationByRef(locationRef);
          if (location?.id) {
            await catalogApi.removeLocationById(location.id);
          }
        } catch (err) {
          // Imported by the GitHub provider: there is no location to remove.
          if (!isNotFound(err)) {
            throw err;
          }
        }
      }
      if (entity.metadata.uid) {
        try {
          await catalogApi.removeEntityByUid(entity.metadata.uid);
        } catch (err) {
          // Removing the location already deleted the entity.
          if (!isNotFound(err)) {
            throw err;
          }
        }
      }
      setRemoveFile(false);
      onDeleted();
    } catch (err: any) {
      setError(err?.message || String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open onClose={close} maxWidth="sm" fullWidth>
      <DialogTitle>Delete {entity.metadata.name}?</DialogTitle>
      <DialogContent>
        <Typography gutterBottom>
          This removes the application and its registered location from the
          Backstage catalog. The GitHub repository itself is not deleted.
        </Typography>
        <Typography variant="body2" color="textSecondary" gutterBottom>
          If catalog-info.yaml stays in the repository, the GitHub catalog
          provider imports the application again shortly. Tick the option
          below to remove it permanently.        </Typography>
        {github ? (
          <FormControlLabel
            control={
              <Checkbox
                checked={removeFile}
                disabled={busy}
                onChange={event => setRemoveFile(event.target.checked)}
              />
            }
            label={`Also delete catalog-info.yaml from ${github.owner}/${github.repo} (${github.branch})`}
          />
        ) : null}
        {error ? (
          <Typography color="error" variant="body2">
            {error}
          </Typography>
        ) : null}
      </DialogContent>
      <DialogActions>
        <Button onClick={close} disabled={busy}>
          Cancel
        </Button>
        <Button
          onClick={remove}
          disabled={busy}
          color="secondary"
          variant="contained"
          startIcon={busy ? <CircularProgress size={16} /> : undefined}
        >
          Delete
        </Button>
      </DialogActions>
    </Dialog>
  );
};
