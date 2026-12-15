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
import InsightsIcon from '@mui/icons-material/InsightsOutlined';
import LayersIcon from '@mui/icons-material/LayersOutlined';
import RouteIcon from '@mui/icons-material/RouteOutlined';
import LocalParkingIcon from '@mui/icons-material/LocalParkingOutlined';
import SummarizeIcon from '@mui/icons-material/SummarizeOutlined';
import EventNoteIcon from '@mui/icons-material/EventNoteOutlined';
import TimelineIcon from '@mui/icons-material/TimelineOutlined';
import ShowChartIcon from '@mui/icons-material/ShowChartOutlined';
import DirectionsCarIcon from '@mui/icons-material/DirectionsCarOutlined';
import AddCircleIcon from '@mui/icons-material/AddCircleOutlineOutlined';
import FolderIcon from '@mui/icons-material/FolderOutlined';
import BadgeIcon from '@mui/icons-material/BadgeOutlined';
import TerminalIcon from '@mui/icons-material/TerminalOutlined';
import GroupIcon from '@mui/icons-material/GroupOutlined';
import StorefrontIcon from '@mui/icons-material/StorefrontOutlined';
import DashboardIcon from '@mui/icons-material/DashboardOutlined';
import HistoryToggleOffIcon from '@mui/icons-material/HistoryToggleOffOutlined';
import TuneIcon from '@mui/icons-material/TuneOutlined';
import SmsIcon from '@mui/icons-material/SmsOutlined';
import DisplaySettingsIcon from '@mui/icons-material/DisplaySettingsOutlined';
import AccountCircleIcon from '@mui/icons-material/AccountCircleOutlined';
import ApiIcon from '@mui/icons-material/ApiOutlined';
import DnsIcon from '@mui/icons-material/DnsOutlined';
import ManageSearchIcon from '@mui/icons-material/ManageSearchOutlined';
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
    gap: theme.spacing(1.25),
    padding: theme.spacing(0.8, 1.25, 0.8, 3.5),
    borderRadius: 8,
    fontFamily: '"Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
    fontSize: '0.84rem',
    fontWeight: 500,
    letterSpacing: '0.01em',
    color: theme.palette.text.secondary,
    '& svg': { fontSize: 17, color: theme.palette.text.disabled },
    justifyContent: 'flex-start',
    '&:hover': { backgroundColor: theme.palette.action.hover },
  },
  childIcon: { display: 'flex', alignItems: 'center' },
  childLabel: { whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' },
  childActive: {
    color: theme.palette.primary.main,
    fontWeight: 650,
    '& svg': { color: theme.palette.primary.main },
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
        { icon: <InsightsIcon />, label: 'Statistics', path: '/reports/dashboard' },
        { icon: <LayersIcon />, label: 'Combined', path: '/reports/combined' },
        { icon: <RouteIcon />, label: 'Trips', path: '/reports/trips' },
        { icon: <LocalParkingIcon />, label: 'Stops', path: '/reports/stops' },
        { icon: <SummarizeIcon />, label: 'Summary', path: '/reports/summary' },
        { icon: <EventNoteIcon />, label: 'Events', path: '/reports/events' },
        { icon: <TimelineIcon />, label: 'Route', path: '/reports/route' },
        { icon: <ShowChartIcon />, label: 'Chart', path: '/reports/chart' },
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
        { icon: <DirectionsCarIcon />, label: 'All Devices', path: '/objects' },
        { icon: <AddCircleIcon />, label: 'Add Device', path: '/objects?add=1' },
        { icon: <FolderIcon />, label: 'Groups', path: '/settings/groups' },
        { icon: <BadgeIcon />, label: 'Drivers', path: '/settings/drivers' },
        { icon: <TerminalIcon />, label: 'Commands', path: '/settings/commands' },
      ],
    },
    manager && {
      key: 'management',
      label: 'Management',
      icon: <PeopleIcon />,
      active:
        here('/settings/users') || here('/settings/user') || here('/dealer') || here('/dashboard'),
      children: [
        { icon: <GroupIcon />, label: 'Users / Customers', path: '/settings/users' },
        {
          icon: <StorefrontIcon />,
          label: admin ? 'Admin Portal' : 'Dealer Portal',
          path: '/dealer',
        },
        { icon: <DashboardIcon />, label: 'Dealer Dashboard', path: '/dashboard' },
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
        { icon: <HistoryToggleOffIcon />, label: 'Alert History', path: '/events' },
        { icon: <TuneIcon />, label: 'Alert Settings', path: '/settings/notifications' },
        admin && {
          icon: <SmsIcon />,
          label: 'SMS / WhatsApp Alerts',
          path: '/settings/sms-alerts',
        },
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
        { icon: <DisplaySettingsIcon />, label: 'Preferences', path: '/settings/preferences' },
        !readonly && {
          icon: <AccountCircleIcon />,
          label: 'My Account',
          path: `/settings/user/${user.id}`,
        },
        admin && { icon: <ApiIcon />, label: 'API & Map Settings', path: '/settings/integrations' },
        admin && { icon: <DnsIcon />, label: 'Server', path: '/settings/server' },
        admin && { icon: <ManageSearchIcon />, label: 'Activity Logs', path: '/reports/audit' },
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
                      {child.icon && <span className={classes.childIcon}>{child.icon}</span>}
                      <span className={classes.childLabel}>{child.label}</span>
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
