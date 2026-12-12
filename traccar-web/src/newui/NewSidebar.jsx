import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { Badge, ButtonBase, Collapse, Tooltip, Typography } from '@mui/material';
import { makeStyles } from 'tss-react/mui';
import SpaceDashboardIcon from '@mui/icons-material/SpaceDashboardOutlined';
import PlaceIcon from '@mui/icons-material/PlaceOutlined';
import NotificationsActiveIcon from '@mui/icons-material/NotificationsActiveOutlined';
import HistoryIcon from '@mui/icons-material/History';
import BarChartIcon from '@mui/icons-material/BarChart';
import HexagonOutlinedIcon from '@mui/icons-material/HexagonOutlined';
import NearMeIcon from '@mui/icons-material/NearMeOutlined';
import PeopleIcon from '@mui/icons-material/PeopleOutlined';
import NotificationsIcon from '@mui/icons-material/NotificationsNoneOutlined';
import BuildIcon from '@mui/icons-material/BuildOutlined';
import SettingsIcon from '@mui/icons-material/SettingsOutlined';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import { useAdministrator, useManager, useRestriction } from '../common/util/permissions';
import usePersistedState from '../common/util/usePersistedState';
import xmartIcon from '../resources/images/xmart-icon.png';

export const SIDEBAR_WIDTH = 228;
export const SIDEBAR_COLLAPSED = 68;

const useStyles = makeStyles()((theme) => ({
  root: {
    display: 'flex',
    flexDirection: 'column',
    backgroundColor: theme.palette.background.paper,
    borderRight: `1px solid ${theme.palette.divider}`,
    transition: 'width 160ms ease',
    overflow: 'hidden',
    zIndex: 9,
    '@media print': { display: 'none' },
  },
  brand: {
    height: 64,
    minHeight: 64,
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing(1.25),
    padding: theme.spacing(0, 2),
    cursor: 'pointer',
    userSelect: 'none',
  },
  brandText: {
    fontWeight: 800,
    fontSize: '1.15rem',
    letterSpacing: '-0.02em',
    whiteSpace: 'nowrap',
    lineHeight: 1.1,
    '& span': { color: theme.palette.primary.main },
  },
  brandSub: {
    fontSize: '0.62rem',
    letterSpacing: '0.08em',
    color: theme.palette.text.secondary,
    whiteSpace: 'nowrap',
  },
  scroll: {
    flex: 1,
    overflowY: 'auto',
    overflowX: 'hidden',
    padding: theme.spacing(0.5, 1.25),
  },
  item: {
    width: '100%',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'flex-start',
    gap: theme.spacing(1.5),
    padding: theme.spacing(1, 1.25),
    margin: theme.spacing(0.25, 0),
    borderRadius: 10,
    color: theme.palette.text.primary,
    transition: 'background-color 120ms',
    '&:hover': { backgroundColor: theme.palette.action.hover },
    '& svg': { fontSize: 20, color: theme.palette.text.secondary },
  },
  active: {
    backgroundColor: theme.palette.primary.main,
    color: theme.palette.primary.contrastText,
    boxShadow: `0 6px 14px ${theme.palette.primary.main}40`,
    '& svg': { color: theme.palette.primary.contrastText },
    '&:hover': { backgroundColor: theme.palette.primary.dark },
  },
  parentActive: {
    color: theme.palette.primary.main,
    '& svg': { color: theme.palette.primary.main },
  },
  label: {
    flex: 1,
    textAlign: 'left',
    fontSize: '0.86rem',
    fontWeight: 600,
    whiteSpace: 'nowrap',
  },
  child: {
    width: '100%',
    display: 'flex',
    alignItems: 'center',
    padding: theme.spacing(0.75, 1.25, 0.75, 5),
    borderRadius: 8,
    fontSize: '0.82rem',
    fontWeight: 500,
    color: theme.palette.text.secondary,
    justifyContent: 'flex-start',
    '&:hover': { backgroundColor: theme.palette.action.hover },
  },
  childActive: {
    color: theme.palette.primary.main,
    fontWeight: 700,
    backgroundColor: `${theme.palette.primary.main}14`,
  },
  collapse: {
    display: 'flex',
    justifyContent: 'center',
    padding: theme.spacing(1),
    borderTop: `1px solid ${theme.palette.divider}`,
    color: theme.palette.text.secondary,
  },
}));

const NewSidebar = () => {
  const { classes, cx } = useStyles();
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const admin = useAdministrator();
  const manager = useManager();
  const readonly = useRestriction('readonly');
  const disableReports = useRestriction('disableReports');
  const user = useSelector((state) => state.session.user);
  const title = useSelector((state) => state.session.server.attributes.title);
  const socket = useSelector((state) => state.session.socket);
  const eventCount = useSelector((state) => state.events.items.length);
  const [collapsed, setCollapsed] = usePersistedState('xmSidebarCollapsed', false);
  const [open, setOpen] = useState({});
  const hidden = String(user?.attributes?.['xm.rights.hide'] || '').split(',');

  const here = (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`);
  const full = pathname + search;

  const items = [
    { key: 'fleet', label: 'Dashboard', icon: <SpaceDashboardIcon />, path: '/fleet' },
    {
      key: 'live',
      label: 'Live Tracking',
      icon: (
        <Badge color="error" variant="dot" invisible={socket !== false}>
          <PlaceIcon />
        </Badge>
      ),
      path: '/',
      active: pathname === '/' || here('/position') || here('/tracking'),
    },
    !readonly && {
      key: 'alarms',
      label: 'Alarm Console',
      icon: (
        <Badge color="error" badgeContent={eventCount} max={99}>
          <NotificationsActiveIcon />
        </Badge>
      ),
      path: '/alarm-console',
    },
    { key: 'replay', label: 'Playback', icon: <HistoryIcon />, path: '/replay' },
    !disableReports && {
      key: 'reports',
      label: 'Reports',
      icon: <BarChartIcon />,
      active: here('/reports'),
      children: [
        { label: 'Statistics', path: '/reports/dashboard' },
        { label: 'Combined', path: '/reports/combined' },
        { label: 'Trips', path: '/reports/trips' },
        { label: 'Stops', path: '/reports/stops' },
        { label: 'Summary', path: '/reports/summary' },
        { label: 'Events', path: '/reports/events' },
        { label: 'Route', path: '/reports/route' },
        { label: 'Chart', path: '/reports/chart' },
      ],
    },
    !readonly &&
      !(!manager && hidden.includes('geofences')) && {
        key: 'geofences',
        label: 'Geofences',
        icon: <HexagonOutlinedIcon />,
        path: '/geofences',
        active: here('/geofences') || here('/settings/geofence'),
      },
    !readonly && {
      key: 'objects',
      label: 'Objects',
      icon: <NearMeIcon />,
      active: here('/objects') || here('/settings/device') || here('/settings/groups'),
      children: [
        { label: 'All Devices', path: '/objects' },
        { label: 'Add Device', path: '/objects?add=1' },
        { label: 'Groups', path: '/settings/groups' },
        { label: 'Drivers', path: '/settings/drivers' },
        { label: 'Commands', path: '/settings/commands' },
      ],
    },
    manager && {
      key: 'management',
      label: 'Management',
      icon: <PeopleIcon />,
      active:
        here('/settings/users') || here('/settings/user') || here('/dealer') || here('/dashboard'),
      children: [
        { label: 'Users / Customers', path: '/settings/users' },
        { label: admin ? 'Admin Portal' : 'Dealer Portal', path: '/dealer' },
        { label: 'Dealer Dashboard', path: '/dashboard' },
      ],
    },
    !readonly && {
      key: 'alerts',
      label: 'Alerts',
      icon: <NotificationsIcon />,
      active:
        here('/events') ||
        here('/event') ||
        here('/settings/notification') ||
        here('/settings/sms-alerts'),
      children: [
        { label: 'Alert History', path: '/events' },
        { label: 'Alert Settings', path: '/settings/notifications' },
        admin && { label: 'SMS / WhatsApp Alerts', path: '/settings/sms-alerts' },
      ].filter(Boolean),
    },
    !readonly && {
      key: 'maintenance',
      label: 'Maintenance',
      icon: <BuildIcon />,
      path: '/settings/maintenances',
      active: here('/settings/maintenance'),
    },
    {
      key: 'setup',
      label: 'Setup',
      icon: <SettingsIcon />,
      active:
        here('/settings/preferences') ||
        here('/settings/integrations') ||
        here('/settings/server') ||
        here('/reports/audit'),
      children: [
        { label: 'Preferences', path: '/settings/preferences' },
        !readonly && { label: 'My Account', path: `/settings/user/${user.id}` },
        admin && { label: 'API & Map Settings', path: '/settings/integrations' },
        admin && { label: 'Server', path: '/settings/server' },
        admin && { label: 'Activity Logs', path: '/reports/audit' },
      ].filter(Boolean),
    },
  ].filter(Boolean);

  const isActive = (item) => (item.active !== undefined ? item.active : here(item.path));

  return (
    <nav
      className={classes.root}
      style={{
        width: collapsed ? SIDEBAR_COLLAPSED : SIDEBAR_WIDTH,
        minWidth: collapsed ? SIDEBAR_COLLAPSED : SIDEBAR_WIDTH,
      }}
    >
      <div className={classes.brand} onClick={() => navigate('/')}>
        <img src={xmartIcon} alt="" width={34} height={34} />
        {!collapsed && (
          <div>
            {title ? (
              <Typography className={classes.brandText}>{title}</Typography>
            ) : (
              <Typography className={classes.brandText}>
                XMart <span>Track</span>
              </Typography>
            )}
            <Typography className={classes.brandSub}>GPS FLEET TRACKING</Typography>
          </div>
        )}
      </div>
      <div className={classes.scroll}>
        {items.map((item) => {
          const active = isActive(item);
          const expanded = !collapsed && (open[item.key] ?? active);
          const button = (
            <ButtonBase
              key={item.key}
              className={cx(
                classes.item,
                active && !item.children && classes.active,
                active && item.children && classes.parentActive,
              )}
              style={collapsed ? { justifyContent: 'center' } : undefined}
              onClick={() => {
                if (item.children) {
                  if (collapsed) {
                    navigate(item.children[0].path);
                  } else {
                    setOpen({ ...open, [item.key]: !expanded });
                  }
                } else {
                  navigate(item.path);
                }
              }}
            >
              {item.icon}
              {!collapsed && <span className={classes.label}>{item.label}</span>}
              {!collapsed && item.children && (
                <ExpandMoreIcon
                  style={{
                    transform: expanded ? 'rotate(180deg)' : 'none',
                    transition: 'transform 150ms',
                  }}
                />
              )}
            </ButtonBase>
          );
          return (
            <div key={item.key}>
              {collapsed ? (
                <Tooltip title={item.label} placement="right">
                  {button}
                </Tooltip>
              ) : (
                button
              )}
              {item.children && (
                <Collapse in={expanded} unmountOnExit>
                  {item.children.map((child) => (
                    <ButtonBase
                      key={child.path}
                      className={cx(
                        classes.child,
                        (full === child.path ||
                          (pathname === child.path && !child.path.includes('?'))) &&
                          classes.childActive,
                      )}
                      onClick={() => navigate(child.path)}
                    >
                      {child.label}
                    </ButtonBase>
                  ))}
                </Collapse>
              )}
            </div>
          );
        })}
      </div>
      <ButtonBase className={classes.collapse} onClick={() => setCollapsed(!collapsed)}>
        {collapsed ? <ChevronRightIcon /> : <ChevronLeftIcon />}
      </ButtonBase>
    </nav>
  );
};

export default NewSidebar;
