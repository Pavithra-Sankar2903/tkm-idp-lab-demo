import {
  Link,
  sidebarConfig,
  useSidebarOpenState,
} from '@backstage/core-components';
import { makeStyles } from '@material-ui/core';
import { LogoFull } from './LogoFull';
import { LogoIcon } from './LogoIcon';

const useSidebarLogoStyles = makeStyles({
  root: {
    width: '100%',
    height: 3 * sidebarConfig.logoHeight,
    display: 'flex',
    flexFlow: 'row nowrap',
    alignItems: 'center',
    padding: '18px 16px',
    borderBottom: '1px solid #E4E4E7',
    boxSizing: 'border-box',
    marginBottom: 4,
  },
  rootClosed: {
    width: sidebarConfig.drawerWidthClosed,
    justifyContent: 'center',
    padding: '18px 0',
    borderBottom: '1px solid #E4E4E7',
  },
  link: {
    display: 'flex',
    alignItems: 'center',
    minWidth: 0,
    color: 'inherit',
  },
});

export const SidebarLogo = () => {
  const classes = useSidebarLogoStyles();
  const { isOpen } = useSidebarOpenState();

  return (
    <div className={`${classes.root} ${isOpen ? '' : classes.rootClosed}`}>
      <Link to="/" underline="none" className={classes.link} aria-label="Home">
        {isOpen ? <LogoFull /> : <LogoIcon />}
      </Link>
    </div>
  );
};
