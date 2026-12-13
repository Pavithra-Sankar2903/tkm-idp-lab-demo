import React from 'react';
import {
  createUnifiedTheme,
  palettes,
  UnifiedThemeProvider,
  type PageTheme,
} from '@backstage/theme';
import LightIcon from '@material-ui/icons/WbSunny';

/**
 * Page header matches mockup sidebar / chrome:
 * white elevated surface, dark ink — no red ribbon or wave.
 */
const solidHeader: PageTheme = {
  colors: ['#FFFFFF'],
  shape: 'none',
  backgroundImage: 'linear-gradient(#FFFFFF, #FFFFFF)',
  fontColor: '#1A1A1A',
};

/**
 * NH44 IDP palette from BackStage-Mockup/css/tokens.css.
 * Single light theme — white sidebar, charcoal ink, Toyota red signal.
 */
export const nh44UnifiedTheme = createUnifiedTheme({
  fontFamily: '"Noto Sans", "Segoe UI", Arial, sans-serif',
  palette: {
    ...palettes.light,
    background: {
      default: '#F7F7F8',
      paper: '#FFFFFF',
    },
    primary: {
      main: '#1A1A1A',
      dark: '#000000',
      light: '#333333',
      contrastText: '#FFFFFF',
    },
    secondary: {
      main: '#EB0A1E',
      dark: '#B00020',
      light: '#FF4D5A',
      contrastText: '#FFFFFF',
    },
    error: {
      main: '#B00020',
    },
    warning: {
      main: '#9A6700',
    },
    info: {
      main: '#005EA8',
    },
    success: {
      main: '#127A3F',
    },
    text: {
      primary: '#1A1A1A',
      secondary: '#5B5B60',
    },
    divider: '#D5D5D9',
    border: '#D5D5D9',
    link: '#005EA8',
    linkHover: '#004A85',
    navigation: {
      background: '#FFFFFF',
      indicator: '#EB0A1E',
      color: '#5B5B60',
      selectedColor: '#1A1A1A',
      navItem: {
        hoverBackground: 'rgba(26, 26, 26, 0.06)',
      },
      submenu: {
        background: '#F0F1F2',
      },
    },
    banner: {
      info: '#005EA8',
      error: '#B00020',
      text: '#FFFFFF',
      link: '#FFFFFF',
      closeButtonColor: '#FFFFFF',
      warning: '#9A6700',
    },
    status: {
      ...palettes.light.status,
      ok: '#127A3F',
      warning: '#9A6700',
      error: '#B00020',
    },
  },
  defaultPageTheme: 'home',
  pageTheme: {
    home: solidHeader,
    documentation: solidHeader,
    tool: solidHeader,
    service: solidHeader,
    website: solidHeader,
    library: solidHeader,
    other: solidHeader,
    app: solidHeader,
    apis: solidHeader,
  },
  components: {
    MuiCssBaseline: {
      styleOverrides: {
        body: {
          backgroundColor: '#F7F7F8',
        },
      },
    },
    // Match mockup header chrome (white bar + hairline, like sidebar)
    BackstageHeader: {
      styleOverrides: {
        header: {
          backgroundColor: '#FFFFFF',
          backgroundImage: 'none',
          boxShadow: 'none',
          borderBottom: '1px solid #E4E4E7',
          color: '#1A1A1A',
        },
        title: {
          color: '#1A1A1A',
        },
        subtitle: {
          color: '#5B5B60',
          opacity: 1,
        },
        type: {
          color: '#5B5B60',
        },
        breadcrumb: {
          color: '#5B5B60',
        },
      },
    },
    MuiButton: {
      styleOverrides: {
        root: {
          borderRadius: 8,
          textTransform: 'none' as const,
          fontWeight: 600,
        },
        containedPrimary: {
          backgroundColor: '#1A1A1A',
          '&:hover': {
            backgroundColor: '#333333',
          },
        },
      },
    },
    MuiPaper: {
      styleOverrides: {
        rounded: {
          borderRadius: 8,
        },
      },
    },
  },
});

/** AppTheme descriptor registered via ThemeBlueprint. */
export const nh44AppTheme = {
  id: 'nh44',
  title: 'NH44',
  variant: 'light' as const,
  icon: <LightIcon />,
  Provider: ({ children }: { children: React.ReactNode }) => (
    <UnifiedThemeProvider theme={nh44UnifiedTheme} themeName="nh44">
      {children}
    </UnifiedThemeProvider>
  ),
};
