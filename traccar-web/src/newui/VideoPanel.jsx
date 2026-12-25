import { useCallback, useEffect, useRef, useState } from 'react';
import { useSelector } from 'react-redux';
import Hls from 'hls.js';
import {
  Button,
  CircularProgress,
  Dialog,
  IconButton,
  MenuItem,
  Select,
  Tab,
  Tabs,
  Tooltip,
  Typography,
} from '@mui/material';
import { makeStyles } from 'tss-react/mui';
import CloseIcon from '@mui/icons-material/Close';
import PauseIcon from '@mui/icons-material/Pause';
import PlayIcon from '@mui/icons-material/PlayArrow';
import CameraIcon from '@mui/icons-material/PhotoCameraOutlined';
import RecordIcon from '@mui/icons-material/FiberManualRecord';
import StopIcon from '@mui/icons-material/StopCircle';
import MuteIcon from '@mui/icons-material/VolumeOff';
import SoundIcon from '@mui/icons-material/VolumeUp';
import FullscreenIcon from '@mui/icons-material/Fullscreen';
import GridIcon from '@mui/icons-material/GridView';
import SingleIcon from '@mui/icons-material/CropSquare';
import VideoOffIcon from '@mui/icons-material/VideocamOff';
import MovieIcon from '@mui/icons-material/Movie';
import WarningIcon from '@mui/icons-material/WarningAmber';
import PlayCircleIcon from '@mui/icons-material/PlayCircleOutlined';
import fetchOrThrow from '../common/util/fetchOrThrow';
import { cameraList, videoChannels } from '../common/components/xmart/trackerSetup';
import { pktDateTime } from './format';

const PANEL_WIDTH = 600;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const pad = (n) => String(n).padStart(2, '0');
const clock = (time) =>
  new Date(time).toLocaleTimeString('en-GB', {
    timeZone: 'Asia/Karachi',
    hour: '2-digit',
    minute: '2-digit',
  });

const useStyles = makeStyles()((theme) => ({
  root: {
    width: PANEL_WIDTH,
    minWidth: 420,
    maxWidth: '50vw',
    height: '100%',
    display: 'flex',
    flexDirection: 'column',
    backgroundColor: '#0b1220',
    color: '#e2e8f0',
    borderLeft: `1px solid ${theme.palette.divider}`,
  },
  head: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    padding: theme.spacing(1, 1.5),
    backgroundColor: '#111a2e',
  },
  title: {
    fontWeight: 700,
    flex: 1,
    minWidth: 0,
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  },
  select: {
    color: '#e2e8f0',
    backgroundColor: '#1e293b !important',
    '& .MuiSelect-select': {
      color: '#e2e8f0',
      WebkitTextFillColor: '#e2e8f0',
      paddingTop: 5,
      paddingBottom: 5,
    },
    fontSize: '0.8rem',
    '& .MuiOutlinedInput-notchedOutline': { borderColor: '#334155' },
    '& svg': { color: '#94a3b8' },
  },
  tabs: {
    minHeight: 38,
    backgroundColor: '#111a2e',
    '& .MuiTab-root': { minHeight: 38, color: '#94a3b8', textTransform: 'none', fontWeight: 600 },
    '& .Mui-selected': { color: '#5eead4 !important' },
    '& .MuiTabs-indicator': { backgroundColor: '#5eead4' },
  },
  body: { flex: 1, minHeight: 0, overflowY: 'auto', padding: 4 },
  grid: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 4 },
  tile: {
    position: 'relative',
    aspectRatio: '16 / 10',
    backgroundColor: '#000',
    overflow: 'hidden',
    '& video': { width: '100%', height: '100%', objectFit: 'contain', display: 'block' },
  },
  top: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    padding: '4px 8px',
    fontSize: '0.78rem',
    fontWeight: 700,
    background: 'linear-gradient(rgba(0,0,0,0.6), transparent)',
  },
  live: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#22c55e' },
  rec: { color: '#f87171' },
  bar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    display: 'flex',
    justifyContent: 'space-between',
    padding: '2px 6px',
    background: 'linear-gradient(transparent, rgba(0,0,0,0.65))',
    '& button': { color: '#fff', padding: 4 },
    '& button.Mui-disabled': { color: 'rgba(255,255,255,0.35)' },
    '& svg': { fontSize: 20 },
  },
  center: {
    position: 'absolute',
    inset: 0,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    color: '#94a3b8',
    fontSize: '0.8rem',
    cursor: 'pointer',
  },
  filters: { display: 'flex', gap: 8, padding: theme.spacing(1), flexWrap: 'wrap' },
  file: {
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    padding: theme.spacing(1),
    margin: theme.spacing(0.5, 1),
    borderRadius: 8,
    backgroundColor: '#111a2e',
    cursor: 'pointer',
    '&:hover': { backgroundColor: '#1e293b' },
  },
  empty: { color: '#94a3b8', textAlign: 'center', padding: theme.spacing(3) },
  gallery: { display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6, padding: 6 },
  thumb: {
    position: 'relative',
    aspectRatio: '4 / 3',
    backgroundColor: '#111a2e',
    borderRadius: 6,
    overflow: 'hidden',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    '& img': { width: '100%', height: '100%', objectFit: 'cover' },
    '& span': {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
      fontSize: '0.68rem',
      padding: '2px 4px',
      backgroundColor: 'rgba(0,0,0,0.55)',
    },
  },
}));

// The camera sends video only after a request; wait until the server has the first pieces.
const openStream = async (deviceId, channel, quality, range) => {
  const query = range ? `&from=${range.from}&to=${range.to}` : '';
  await fetchOrThrow(`/api/stream/${deviceId}/${channel}/start?stream=${quality}${query}`, {
    method: 'POST',
  });
  for (let i = 0; i < 30; i += 1) {
    await sleep(1000);
    const response = await fetch(`/api/stream/${deviceId}/${channel}/live.m3u8`);
    if (response.ok && (await response.text()).includes('.ts')) return true;
  }
  return false;
};

// One camera tile: CH, speed (KB/s), pause, photo, record, sound, full screen.
const Channel = ({ deviceId, channel, quality, from, to, onClose }) => {
  const { classes } = useStyles();
  const tileRef = useRef(null);
  const videoRef = useRef(null);
  const [state, setState] = useState('connecting');
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(true);
  const [rate, setRate] = useState(0);
  const [recording, setRecording] = useState(null);
  const [note, setNote] = useState('');
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let active = true;
    const range = from
      ? { from: new Date(from).toISOString(), to: new Date(to).toISOString() }
      : null;
    setState('connecting');
    openStream(deviceId, channel, quality, range)
      .then((ok) => active && setState(ok ? 'live' : 'nosignal'))
      .catch(() => active && setState('offline'));
    return () => {
      active = false;
      fetch(`/api/stream/${deviceId}/${channel}/stop${range ? '?playback=true' : ''}`, {
        method: 'POST',
      });
    };
  }, [deviceId, channel, quality, from, to, tick]);

  useEffect(() => {
    if (state !== 'live' || !videoRef.current) return undefined;
    const video = videoRef.current;
    const url = `/api/stream/${deviceId}/${channel}/live.m3u8`;
    if (!Hls.isSupported()) {
      video.src = url;
      video.play().catch(() => {});
      return () => video.removeAttribute('src');
    }
    const hls = new Hls({
      liveSyncDurationCount: 2,
      liveMaxLatencyDurationCount: 5,
      lowLatencyMode: false,
    });
    let bytes = 0;
    let since = Date.now();
    hls.on(Hls.Events.FRAG_LOADED, (event, data) => {
      bytes += data.payload?.byteLength || 0;
      const seconds = (Date.now() - since) / 1000;
      if (seconds >= 2) {
        setRate(Math.round(bytes / 1024 / seconds));
        bytes = 0;
        since = Date.now();
      }
    });
    hls.on(Hls.Events.ERROR, (event, data) => {
      if (data.fatal) hls.recoverMediaError();
    });
    hls.loadSource(url);
    hls.attachMedia(video);
    video.play().catch(() => {});
    return () => hls.destroy();
  }, [state, deviceId, channel]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = muted;
    if (paused) video.pause();
    else video.play().catch(() => {});
  }, [muted, paused, state]);

  useEffect(() => {
    if (!recording) return undefined;
    const timer = setInterval(
      () => setRecording((r) => r && { ...r, seconds: r.seconds + 1 }),
      1000,
    );
    return () => clearInterval(timer);
  }, [recording?.file]);

  const flash = (text) => {
    setNote(text);
    setTimeout(() => setNote(''), 4000);
  };

  const photo = async () => {
    try {
      await fetchOrThrow(`/api/stream/${deviceId}/${channel}/photo`, { method: 'POST' });
      flash('Photo requested - see Photos & clips');
    } catch {
      flash('Camera not connected');
    }
  };

  const record = async () => {
    if (recording) {
      await fetch(`/api/stream/${deviceId}/${channel}/record?stop=true`, { method: 'POST' });
      setRecording(null);
      flash('Clip saved - see Photos & clips');
      return;
    }
    try {
      const response = await fetchOrThrow(`/api/stream/${deviceId}/${channel}/record`, {
        method: 'POST',
      });
      setRecording({ file: (await response.json()).file, seconds: 0 });
    } catch {
      flash('Wait until the video shows');
    }
  };

  const live = state === 'live';
  const message = {
    connecting: 'Connecting to camera…',
    offline: 'Camera offline',
    nosignal: 'No video from this camera',
  }[state];

  return (
    <div className={classes.tile} ref={tileRef}>
      {live && <video ref={videoRef} muted playsInline />}
      {!live && (
        <div
          className={classes.center}
          onClick={() => state !== 'connecting' && setTick((t) => t + 1)}
        >
          {state === 'connecting' ? (
            <CircularProgress size={26} sx={{ color: '#5eead4' }} />
          ) : (
            <VideoOffIcon />
          )}
          {message}
          {state !== 'connecting' && <span style={{ color: '#5eead4' }}>Click to try again</span>}
        </div>
      )}
      <div className={classes.top}>
        <span>{`CH${channel}`}</span>
        {live && <span className={classes.live} />}
        {live && <span>{`${rate} KB/s`}</span>}
        {recording && (
          <span
            className={classes.rec}
          >{`● REC ${pad(Math.floor(recording.seconds / 60))}:${pad(recording.seconds % 60)}`}</span>
        )}
        <span style={{ flex: 1, color: '#fde68a', fontWeight: 600 }}>{note}</span>
        {onClose && (
          <IconButton size="small" onClick={onClose} sx={{ color: '#fff', p: 0.25 }}>
            <CloseIcon fontSize="small" />
          </IconButton>
        )}
      </div>
      <div className={classes.bar}>
        <Tooltip title={paused ? 'Play' : 'Pause'}>
          <span>
            <IconButton disabled={!live} onClick={() => setPaused(!paused)}>
              {paused ? <PlayIcon /> : <PauseIcon />}
            </IconButton>
          </span>
        </Tooltip>
        <Tooltip title="Take a photo with the camera">
          <span>
            <IconButton disabled={!live} onClick={photo}>
              <CameraIcon />
            </IconButton>
          </span>
        </Tooltip>
        <Tooltip title={recording ? 'Stop recording' : 'Record this camera'}>
          <span>
            <IconButton disabled={!live} onClick={record}>
              {recording ? <StopIcon sx={{ color: '#ef4444' }} /> : <RecordIcon />}
            </IconButton>
          </span>
        </Tooltip>
        <Tooltip title={muted ? 'Sound on' : 'Mute'}>
          <span>
            <IconButton disabled={!live} onClick={() => setMuted(!muted)}>
              {muted ? <MuteIcon /> : <SoundIcon />}
            </IconButton>
          </span>
        </Tooltip>
        <Tooltip title="Full screen">
          <span>
            <IconButton disabled={!live} onClick={() => tileRef.current?.requestFullscreen?.()}>
              <FullscreenIcon />
            </IconButton>
          </span>
        </Tooltip>
      </div>
    </div>
  );
};

const Recordings = ({ deviceId, channels, onPlay }) => {
  const { classes } = useStyles();
  const [day, setDay] = useState(0);
  const [channel, setChannel] = useState(0);
  const [files, setFiles] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const search = useCallback(async () => {
    setLoading(true);
    setFiles(null);
    setError('');
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    start.setDate(start.getDate() - day);
    const end = new Date(start.getTime() + 864e5 - 1000);
    try {
      await fetchOrThrow(
        `/api/stream/${deviceId}/recordings?channel=${channel}&from=${start.toISOString()}&to=${end.toISOString()}`,
        { method: 'POST' },
      );
      for (let i = 0; i < 20; i += 1) {
        await sleep(1000);
        const response = await fetch(`/api/stream/${deviceId}/recordings`);
        if (response.status === 200) {
          const list = await response.json();
          setFiles(list.sort((a, b) => new Date(b.start) - new Date(a.start)));
          return;
        }
      }
      setFiles([]);
    } catch {
      setError('The camera is not connected.');
    } finally {
      setLoading(false);
    }
  }, [deviceId, day, channel]);

  useEffect(() => {
    search();
  }, [search]);

  const selectSx = {
    color: '#e2e8f0',
    backgroundColor: '#1e293b !important',
    '& .MuiSelect-select': { color: '#e2e8f0', WebkitTextFillColor: '#e2e8f0' },
    '& .MuiOutlinedInput-notchedOutline': { borderColor: '#334155' },
    '& svg': { color: '#94a3b8' },
  };
  return (
    <div>
      <div className={classes.filters}>
        <Select size="small" value={day} onChange={(e) => setDay(e.target.value)} sx={selectSx}>
          <MenuItem value={0}>Today</MenuItem>
          <MenuItem value={1}>Yesterday</MenuItem>
          <MenuItem value={2}>2 days ago</MenuItem>
          <MenuItem value={3}>3 days ago</MenuItem>
        </Select>
        <Select
          size="small"
          value={channel}
          onChange={(e) => setChannel(e.target.value)}
          sx={selectSx}
        >
          <MenuItem value={0}>All cameras</MenuItem>
          {channels.map((ch) => (
            <MenuItem key={ch} value={ch}>{`CH${ch}`}</MenuItem>
          ))}
        </Select>
        <Button
          variant="outlined"
          size="small"
          onClick={search}
          sx={{ color: '#5eead4', borderColor: '#5eead4' }}
        >
          Search
        </Button>
      </div>
      {loading && (
        <div className={classes.empty}>
          <CircularProgress size={24} sx={{ color: '#5eead4' }} />
        </div>
      )}
      {error && <div className={classes.empty}>{error}</div>}
      {files && !files.length && (
        <div className={classes.empty}>No recordings on the memory card for this day.</div>
      )}
      {files?.map((file) => (
        <div
          key={`${file.channel}-${file.start}`}
          className={classes.file}
          onClick={() => onPlay(file)}
        >
          {file.alarm ? (
            <WarningIcon sx={{ color: '#f87171' }} />
          ) : (
            <PlayCircleIcon sx={{ color: '#5eead4' }} />
          )}
          <div style={{ flex: 1 }}>
            <Typography fontWeight={700} fontSize="0.9rem">
              {`CH${file.channel}   ${clock(file.start)} – ${clock(file.end)}`}
            </Typography>
            <Typography fontSize="0.75rem" color="#94a3b8">
              {`${file.stream === 2 ? 'Sub stream' : 'Main stream'} • ${Math.round(file.size / 1048576)} MB${file.alarm ? ' • Alarm' : ''}`}
            </Typography>
          </div>
        </div>
      ))}
    </div>
  );
};

const Gallery = ({ deviceId }) => {
  const { classes } = useStyles();
  const [files, setFiles] = useState(null);
  const [open, setOpen] = useState(null);

  useEffect(() => {
    let active = true;
    const load = () =>
      fetch(`/api/stream/${deviceId}/files`)
        .then((r) => (r.ok ? r.json() : []))
        .then((list) => active && setFiles(list));
    load();
    const timer = setInterval(load, 8000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [deviceId]);

  if (!files)
    return (
      <div className={classes.empty}>
        <CircularProgress size={24} sx={{ color: '#5eead4' }} />
      </div>
    );
  if (!files.length)
    return (
      <div className={classes.empty}>
        No photos or clips yet. Use the camera and record buttons on the video.
      </div>
    );
  return (
    <>
      <div className={classes.gallery}>
        {files.map((file) => (
          <div key={file.name} className={classes.thumb} onClick={() => setOpen(file)}>
            {file.type === 'photo' ? (
              <img src={`/${file.url}`} alt="" />
            ) : (
              <MovieIcon sx={{ fontSize: 34 }} />
            )}
            <span>
              {file.storage === 'cloud' ? '☁ ' : ''}
              {file.name.replace(/\.(jpg|ts|mp4)$/, '')}
            </span>
          </div>
        ))}
      </div>
      <Dialog open={Boolean(open)} onClose={() => setOpen(null)} maxWidth="lg">
        {open?.type === 'photo' && (
          <img src={`/${open.url}`} alt="" style={{ maxWidth: '90vw', maxHeight: '85vh' }} />
        )}
        {open?.type === 'video' && <ClipPlayer url={`/${open.url}`} />}
        <Button href={open ? `/${open.url}` : undefined} download={open?.name}>
          Download
        </Button>
      </Dialog>
    </>
  );
};

// a saved clip is MPEG-TS: hls.js plays it through a one-piece playlist
const ClipPlayer = ({ url }) => {
  const videoRef = useRef(null);
  useEffect(() => {
    const video = videoRef.current;
    // MP4 (saved on the recording storage) plays directly and starts at once
    if (!Hls.isSupported() || url.endsWith('.mp4')) {
      video.src = url;
      return undefined;
    }
    const playlist = `#EXTM3U\n#EXT-X-VERSION:3\n#EXT-X-TARGETDURATION:3600\n#EXTINF:3600,\n${window.location.origin}${url}\n#EXT-X-ENDLIST\n`;
    const blob = URL.createObjectURL(
      new Blob([playlist], { type: 'application/vnd.apple.mpegurl' }),
    );
    const hls = new Hls();
    hls.loadSource(blob);
    hls.attachMedia(video);
    return () => {
      hls.destroy();
      URL.revokeObjectURL(blob);
    };
  }, [url]);
  return (
    <video
      ref={videoRef}
      controls
      autoPlay
      style={{ maxWidth: '90vw', maxHeight: '80vh', background: '#000' }}
    />
  );
};

// Video panel next to the map (like WanWay): all cameras 2 x 2, recordings on the memory card,
// photos and recorded clips.
const VideoPanel = ({ deviceId, onClose }) => {
  const { classes } = useStyles();
  const device = useSelector((state) => state.devices.items[deviceId]);
  const position = useSelector((state) => state.session.positions[deviceId]);
  const [missing, setMissing] = useState([]);
  const channels = cameraList(device, position, missing);
  const hidden = Array.from(
    { length: Math.max(videoChannels(device, position), 1) },
    (_, i) => i + 1,
  ).filter((ch) => !channels.includes(ch));
  const [tab, setTab] = useState('live');
  const [quality, setQuality] = useState(1);
  const [single, setSingle] = useState(null);
  const [playback, setPlayback] = useState(null);

  // cameras without a picture (not plugged in) are found by the server about 30 s after the video was opened
  useEffect(() => {
    const load = () =>
      fetchOrThrow(`/api/stream/${deviceId}/channels`)
        .then((response) => response.json())
        .then((result) => setMissing(result?.missing || []))
        .catch(() => {});
    load();
    const timer = setInterval(load, 20000);
    return () => clearInterval(timer);
  }, [deviceId]);

  const showAllCameras = () => {
    setMissing([]);
    fetchOrThrow(`/api/stream/${deviceId}/channels/reset`, { method: 'POST' }).catch(() => {});
  };

  if (!device) return null;
  const list = single ? [single] : channels;

  return (
    <div className={classes.root}>
      <div className={classes.head}>
        <Typography className={classes.title}>{device.name}</Typography>
        {tab === 'live' && (
          <>
            <Select
              size="small"
              value={quality}
              onChange={(e) => setQuality(e.target.value)}
              className={classes.select}
            >
              <MenuItem value={1}>Smooth 360p</MenuItem>
              <MenuItem value={0}>HD 720p</MenuItem>
            </Select>
            {single && (
              <Select
                size="small"
                value={single}
                onChange={(e) => setSingle(e.target.value)}
                className={classes.select}
              >
                {channels.map((ch) => (
                  <MenuItem key={ch} value={ch}>{`CH${ch}`}</MenuItem>
                ))}
              </Select>
            )}
            <Tooltip title={single ? 'All cameras' : 'One camera'}>
              <IconButton
                size="small"
                onClick={() => setSingle(single ? null : channels[0])}
                sx={{ color: '#e2e8f0' }}
              >
                {single ? <GridIcon /> : <SingleIcon />}
              </IconButton>
            </Tooltip>
          </>
        )}
        <Tooltip title="Close video">
          <IconButton size="small" onClick={onClose} sx={{ color: '#e2e8f0' }}>
            <CloseIcon />
          </IconButton>
        </Tooltip>
      </div>
      <Tabs
        value={tab}
        onChange={(e, value) => setTab(value)}
        variant="fullWidth"
        className={classes.tabs}
      >
        <Tab value="live" label="Live video" />
        <Tab value="recordings" label="Playback" />
        <Tab value="gallery" label="Photos & clips" />
      </Tabs>
      <div className={classes.body}>
        {tab === 'live' && (
          <div className={classes.grid} style={single ? { gridTemplateColumns: '1fr' } : undefined}>
            {list.map((ch) => (
              <Channel
                key={`${ch}-${quality}`}
                deviceId={deviceId}
                channel={ch}
                quality={quality}
              />
            ))}
          </div>
        )}
        {tab === 'live' && hidden.length > 0 && !single && (
          <Typography fontSize="0.75rem" color="#94a3b8" sx={{ p: 1, textAlign: 'center' }}>
            {`${hidden.map((ch) => `CH${ch}`).join(', ')} hidden: no camera connected. `}
            <Button
              size="small"
              onClick={showAllCameras}
              sx={{ color: '#5eead4', textTransform: 'none', p: 0, minWidth: 0 }}
            >
              Show all cameras
            </Button>
          </Typography>
        )}
        {tab === 'recordings' && (
          <>
            {playback && (
              <Channel
                key={`${playback.channel}-${playback.start}`}
                deviceId={deviceId}
                channel={playback.channel}
                quality={playback.stream === 2 ? 1 : 0}
                from={playback.start}
                to={playback.end}
                onClose={() => setPlayback(null)}
              />
            )}
            <Recordings deviceId={deviceId} channels={channels} onPlay={setPlayback} />
          </>
        )}
        {tab === 'gallery' && <Gallery deviceId={deviceId} />}
        {position && (
          <Typography fontSize="0.75rem" color="#94a3b8" sx={{ p: 1 }}>
            {`Location time ${pktDateTime(position.fixTime)}  •  ${position.latitude.toFixed(6)}, ${position.longitude.toFixed(6)}`}
          </Typography>
        )}
      </div>
    </div>
  );
};

export default VideoPanel;
