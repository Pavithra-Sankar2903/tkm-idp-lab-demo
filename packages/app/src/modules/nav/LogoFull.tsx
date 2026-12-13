import { makeStyles, Typography } from '@material-ui/core';

const useStyles = makeStyles({
  root: {
    display: 'flex',
    alignItems: 'center',
    gap: 12,
    minWidth: 0,
  },
  mark: {
    width: 40,
    height: 40,
    borderRadius: '50%',
    overflow: 'hidden',
    flexShrink: 0,
    display: 'block',
    background: '#000',
    border: '1px solid #E4E4E7',
    objectFit: 'cover',
  },
  text: {
    minWidth: 0,
    lineHeight: 1.2,
  },
  title: {
    display: 'block',
    fontSize: '1rem',
    fontWeight: 700,
    letterSpacing: '-0.02em',
    color: '#1A1A1A',
  },
  subtitle: {
    display: 'block',
    fontSize: '0.78rem',
    color: '#5B5B60',
    fontWeight: 400,
  },
});

/** Open-sidebar brand: circular NH44 logo + title (mockup shell). */
export const LogoFull = () => {
  const classes = useStyles();
  return (
    <div className={classes.root}>
      <img
        className={classes.mark}
        src="/NH44_logo.png"
        alt=""
        width={40}
        height={40}
        decoding="async"
      />
      <div className={classes.text}>
        <Typography component="strong" className={classes.title}>
          NH44 - IDP
        </Typography>
        <Typography component="span" className={classes.subtitle}>
          Internal Developer Portal
        </Typography>
      </div>
    </div>
  );
};
