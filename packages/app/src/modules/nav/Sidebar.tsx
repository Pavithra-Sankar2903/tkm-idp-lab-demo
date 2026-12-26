import {
  Sidebar,
  SidebarDivider,
  SidebarGroup,
  SidebarItem,
  SidebarScrollWrapper,
  SidebarSpace,
} from '@backstage/core-components';
import { NavContentBlueprint } from '@backstage/plugin-app-react';
import { SidebarLogo } from './SidebarLogo';
import MenuIcon from '@material-ui/icons/Menu';
import SearchIcon from '@material-ui/icons/Search';
import DashboardIcon from '@material-ui/icons/Dashboard';
import AppsIcon from '@material-ui/icons/Apps';
import AssessmentIcon from '@material-ui/icons/Assessment';
import LibraryAddIcon from '@material-ui/icons/LibraryAdd';
import SecurityIcon from '@material-ui/icons/Security';
import LockIcon from '@material-ui/icons/Lock';
import HistoryIcon from '@material-ui/icons/History';
import SettingsIcon from '@material-ui/icons/Settings';
import { SidebarSearchModal } from '@backstage/plugin-search';
import { UserSettingsSignInAvatar } from '@backstage/plugin-user-settings';
import { NotificationsSidebarItem } from '@backstage/plugin-notifications';
import { useNh44Access } from '../access/useNh44Access';

/**
 * NH44 primary nav is hardcoded so items always show.
 * PageBlueprint pages without a routeRef are skipped by the default nav collector.
 */
export const SidebarContent = NavContentBlueprint.make({
  params: {
    component: ({ navItems }) => {
      const { isAdmin } = useNh44Access();
      const nav = navItems.withComponent(item => (
        <SidebarItem icon={() => item.icon} to={item.href} text={item.title} />
      ));
      nav.take('page:scaffolder');
      nav.take('page:app/create');
      nav.take('page:catalog-import');

      // Consume defaults we replace or render elsewhere
      nav.take('page:search');
      nav.take('page:notifications');
      nav.take('page:catalog'); // default catalog index is replaced
      nav.take('page:app/dashboard');
      nav.take('page:app/applications'); // shown as Applications below
      nav.take('page:app/scorecard');
      nav.take('page:app/onboarding');
      nav.take('page:nh44-onboarding/onboarding');
      nav.take('page:app/security');
      nav.take('page:app/access');
      nav.take('page:app/audit');
      nav.take('page:app/portal-settings');

      return (
        <Sidebar>
          <SidebarLogo />
          <SidebarGroup label="Search" icon={<SearchIcon />} to="/search">
            <SidebarSearchModal />
          </SidebarGroup>
          <SidebarDivider />
          <SidebarGroup label="Menu" icon={<MenuIcon />}>
            <SidebarItem icon={DashboardIcon} to="/" text="Dashboard" />
            <SidebarItem
              icon={AppsIcon}
              to="/applications"
              text="Applications"
            />
            <SidebarItem
              icon={AssessmentIcon}
              to="/scorecard"
              text="Scorecard"
            />
            {isAdmin ? (
              <SidebarItem
                icon={LibraryAddIcon}
                to="/onboarding"
                text="Onboarding"
              />
            ) : null}
            <SidebarItem icon={SecurityIcon} to="/security" text="Security" />
            <SidebarItem icon={LockIcon} to="/access" text="Access" />
            <SidebarItem icon={HistoryIcon} to="/audit" text="Audit trail" />
            <SidebarItem
              icon={SettingsIcon}
              to="/portal-settings"
              text="Settings"
            />
            <SidebarDivider />
            {isAdmin ? (
              <SidebarItem
                icon={LibraryAddIcon}
                to="/create"
                text="Create"
              />
            ) : null}
            <SidebarScrollWrapper>
              {nav.rest({ sortBy: 'title' })}
            </SidebarScrollWrapper>
            {isAdmin ? (
              <SidebarItem
                icon={LibraryAddIcon}
                to="/catalog-import"
                text="Register Existing Component"
              />
            ) : null}
          </SidebarGroup>
          <SidebarSpace />
          <SidebarDivider />
          <NotificationsSidebarItem />
          <SidebarDivider />
          <SidebarGroup
            label="Account"
            icon={<UserSettingsSignInAvatar />}
            to="/settings"
          >
            {nav.take('page:app-visualizer')}
            {nav.take('page:user-settings')}
          </SidebarGroup>
        </Sidebar>
      );
    },
  },
});
