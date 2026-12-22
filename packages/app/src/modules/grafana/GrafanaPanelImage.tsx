import { useEffect, useState } from 'react';
import { CircularProgress, Typography } from '@material-ui/core';
import { useApi, fetchApiRef } from '@backstage/core-plugin-api';

type Props = {
  src: string;
  alt: string;
  className?: string;
};

// Read as a data: URL because the backend CSP allows data: but not blob: in img-src.
const toDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

export const GrafanaPanelImage = ({ src, alt, className }: Props) => {
  const fetchApi = useApi(fetchApiRef);
  const [dataUrl, setDataUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setDataUrl(null);
    setError(null);
    (async () => {
      try {
        const res = await fetchApi.fetch(src);
        const type = res.headers.get('content-type') || '';
        if (!res.ok || !type.startsWith('image/')) {
          const text = await res.text();
          throw new Error(`${res.status} ${type}: ${text.slice(0, 200)}`);
        }
        const url = await toDataUrl(await res.blob());
        if (!cancelled) {
          setDataUrl(url);
        }
      } catch (e: any) {
        if (!cancelled) {
          setError(e?.message || String(e));
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [src, fetchApi]);

  if (error) {
    return (
      <Typography color="error" variant="body2">
        Render failed — {error}
      </Typography>
    );
  }
  if (!dataUrl) {
    return <CircularProgress size={24} />;
  }
  return <img className={className} src={dataUrl} alt={alt} />;
};
