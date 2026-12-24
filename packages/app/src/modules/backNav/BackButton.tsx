import {
  coreApis,
  useApi,
  useAppNavigate,
} from '@backstage/frontend-plugin-api';
import Button from '@material-ui/core/Button';
import ArrowBack from '@material-ui/icons/ArrowBack';

type Props = {
  /** Where to go when the page was opened directly (no in-app history). */
  fallbackPath: string;
  label?: string;
};

/** Returns to the previous in-app page, keeping its filters and paging. */
export const BackButton = ({ fallbackPath, label = 'Back' }: Props) => {
  const appHistory = useApi(coreApis.appHistory);
  const navigate = useAppNavigate();

  const goBack = () => {
    const index = appHistory.getSnapshot().entry?.index ?? 0;
    if (index > 0) {
      navigate(-1);
    } else {
      navigate(fallbackPath);
    }
  };

  return (
    <Button
      size="small"
      variant="outlined"
      startIcon={<ArrowBack fontSize="small" />}
      onClick={goBack}
    >
      {label}
    </Button>
  );
};
