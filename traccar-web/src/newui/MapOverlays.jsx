import { useEffect, useRef, useState } from 'react';
import { ButtonBase, Tooltip, Typography } from '@mui/material';
import { makeStyles } from 'tss-react/mui';
import NavigationIcon from '@mui/icons-material/Navigation';
import CenterFocusIcon from '@mui/icons-material/CenterFocusStrong';
import AddIcon from '@mui/icons-material/Add';
import RemoveIcon from '@mui/icons-material/Remove';
import LabelIcon from '@mui/icons-material/LabelOutlined';
import BubbleChartIcon from '@mui/icons-material/BubbleChartOutlined';
import MyLocationIcon from '@mui/icons-material/MyLocation';
import TvIcon from '@mui/icons-material/Tv';
import FullscreenIcon from '@mui/icons-material/Fullscreen';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import { STATUS_ROWS } from './liveState';

const useStyles = makeStyles()((theme) => ({
  box: {
    position: 'absolute',
    top: 12,
    left: 12,
    zIndex: 5,
    minWidth: 172,
    borderRadius: 12,
    backgroundColor: theme.palette.background.paper,
    boxShadow: '0 6px 20px rgba(15,23,42,0.14)',
    padding: theme.spacing(0.5),
  },
  row: {
    width: '100%',
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    padding: '4px 8px',
    borderRadius: 8,
    justifyContent: 'flex-start',
    '&:hover': { backgroundColor: theme.palette.action.hover },
  },
  rowActive: { backgroundColor: `${theme.palette.primary.main}17` },
  swatch: { width: 10, height: 10, borderRadius: 3, flexShrink: 0 },
  rowLabel: { flex: 1, textAlign: 'left', fontSize: '0.78rem', fontWeight: 600 },
  rowCount: { fontSize: '0.78rem', fontWeight: 800 },
  toggle: {
    width: '100%',
    display: 'flex',
    justifyContent: 'center',
    color: theme.palette.text.secondary,
  },
  toolbar: {
    position: 'absolute',
    bottom: 16,
    left: '50%',
    transform: 'translateX(-50%)',
    zIndex: 5,
    display: 'flex',
    alignItems: 'center',
    gap: 2,
    padding: 4,
    borderRadius: 12,
    backgroundColor: theme.palette.background.paper,
    boxShadow: '0 6px 20px rgba(15,23,42,0.16)',
    whiteSpace: 'nowrap',
    maxWidth: 'calc(100% - 24px)',
  },
  toolCompact: {
    padding: 6,
    '& svg': { fontSize: 19 },
  },
  tool: {
    display: 'flex',
    alignItems: 'center',
    gap: 4,
    padding: '6px 10px',
    borderRadius: 8,
    fontSize: '0.78rem',
    fontWeight: 600,
    color: theme.palette.text.primary,
    '& svg': { fontSize: 17 },
    '&:hover': { backgroundColor: theme.palette.action.hover },
  },
  toolOn: {
    color: theme.palette.primary.main,
    backgroundColor: `${theme.palette.primary.main}17`,
  },
}));

export const StatusBox = ({ counts, value, onChange }) => {
  const { classes, cx } = useStyles();
  const [open, setOpen] = useState(true);
  return (
    <div className={classes.box}>
      {(open ? STATUS_ROWS : STATUS_ROWS.filter((r) => r.key === value)).map((row) => (
        <ButtonBase
          key={row.key}
          className={cx(classes.row, value === row.key && classes.rowActive)}
          onClick={() => onChange(row.key)}
        >
          {row.key === 'all' ? (
            <NavigationIcon sx={{ fontSize: 13, color: row.color }} />
          ) : (
            <span className={classes.swatch} style={{ backgroundColor: row.color }} />
          )}
          <Typography
            className={classes.rowLabel}
            style={value === row.key ? { color: row.color } : undefined}
          >
            {row.label}
          </Typography>
          <Typography className={classes.rowCount} style={{ color: row.color }}>
            {counts[row.key] || 0}
          </Typography>
        </ButtonBase>
      ))}
      <ButtonBase className={classes.toggle} onClick={() => setOpen(!open)}>
        {open ? <ExpandLessIcon fontSize="small" /> : <ExpandMoreIcon fontSize="small" />}
      </ButtonBase>
    </div>
  );
};

const Tool = ({ icon, label, on, onClick, title, compact }) => {
  const { classes, cx } = useStyles();
  return (
    <Tooltip title={title || label}>
      <ButtonBase
        className={cx(classes.tool, compact && classes.toolCompact, on && classes.toolOn)}
        onClick={onClick}
        aria-label={label}
      >
        {icon}
        {!compact && label}
      </ButtonBase>
    </Tooltip>
  );
};

export const MapToolbar = ({
  onCenter,
  onZoomIn,
  onZoomOut,
  labels,
  setLabels,
  cluster,
  setCluster,
  follow,
  setFollow,
  onFullscreen,
  onTv,
}) => {
  const { classes } = useStyles();
  // when the map gets narrow (video player or details open beside it) the buttons show only their icons
  const ref = useRef(null);
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    const parent = ref.current?.parentElement;
    if (!parent || typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(() => setCompact(parent.clientWidth < (onTv ? 920 : 820)));
    observer.observe(parent);
    return () => observer.disconnect();
  }, [onTv]);
  return (
    <div className={classes.toolbar} ref={ref}>
      <Tool
        compact={compact}
        icon={<CenterFocusIcon />}
        label="Center"
        title="Show all vehicles"
        onClick={onCenter}
      />
      <Tool compact={compact} icon={<AddIcon />} label="Zoom In" onClick={onZoomIn} />
      <Tool compact={compact} icon={<RemoveIcon />} label="Zoom Out" onClick={onZoomOut} />
      <Tool
        compact={compact}
        icon={<LabelIcon />}
        label="Labels"
        on={labels}
        onClick={() => setLabels(!labels)}
      />
      <Tool
        compact={compact}
        icon={<BubbleChartIcon />}
        label="Cluster"
        title="Group nearby vehicles"
        on={cluster}
        onClick={() => setCluster(!cluster)}
      />
      <Tool
        compact={compact}
        icon={<MyLocationIcon />}
        label="Follow"
        title="Keep the selected vehicle in the middle"
        on={follow}
        onClick={() => setFollow(!follow)}
      />
      <Tool compact={compact} icon={<FullscreenIcon />} label="Fullscreen" onClick={onFullscreen} />
      {onTv && (
        <Tool
          compact={compact}
          icon={<TvIcon />}
          label="TV Mode"
          title="Full screen show of the moving vehicles, one after another"
          onClick={onTv}
        />
      )}
    </div>
  );
};
