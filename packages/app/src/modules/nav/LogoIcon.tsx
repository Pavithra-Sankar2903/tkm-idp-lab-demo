import { makeStyles } from '@material-ui/core';

const useStyles = makeStyles({
  mark: {
    width: 40,
    height: 40,
    borderRadius: '50%',
    overflow: 'hidden',
    display: 'block',
    background: '#000',
    border: '1px solid #E4E4E7',
    objectFit: 'cover',
  },
});

/** Circular NH44 mark used when the sidebar is collapsed. */
export const LogoIcon = () => {
  const classes = useStyles();
  return (
    <img
      className={classes.mark}
      src="/NH44_logo.png"
      alt="NH44 IDP"
      width={40}
      height={40}
      decoding="async"
    />
  );
};
