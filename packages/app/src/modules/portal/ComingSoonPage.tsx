import React from 'react';
import { Content, Header, Page, WarningPanel } from '@backstage/core-components';
import { makeStyles, Typography } from '@material-ui/core';

const useStyles = makeStyles({
  wrap: {
    maxWidth: 560,
    marginTop: 8,
  },
  hint: {
    color: '#5B5B60',
    marginTop: 8,
  },
});

type ComingSoonPageProps = {
  title: string;
  summary: string;
};

/** Placeholder page for NH44 mockup routes not yet wired to plugins. */
export const ComingSoonPage = ({ title, summary }: ComingSoonPageProps) => {
  const classes = useStyles();
  return (
    <Page themeId="home">
      <Header title={title} subtitle="NH44 - IDP" />
      <Content>
        <div className={classes.wrap}>
          <WarningPanel title="Coming soon" severity="info">
            {summary}
          </WarningPanel>
          <Typography className={classes.hint} variant="body2">
            This menu matches the NH44 mockup. The live screen will land here in
            a later sprint.
          </Typography>
        </div>
      </Content>
    </Page>
  );
};
