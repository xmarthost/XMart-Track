import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AppState as RNAppState } from 'react-native';
import { api, socketUrl, switchTo } from '../api/server';
import { logInfo, logWarn } from './log';
import { handleNotificationTaps, promptSetupOnce, registerPush } from './push';
import { loadAccountsCache, saveAccountsCache, saveSnapshot } from './snapshot';
import { isAdmin, isManager } from './role';
import { loadTodayKm, refresh as refreshPreload, restorePreload, warmUp } from './preload';

// the settings screens' answers saved last time: in memory before the first screen opens
restorePreload();

const AppContext = createContext(null);
const TRAIL_LENGTH = 3000;
// course and speed help road matching pick the right road (e.g. under a flyover, not on it)
const toPoint = (p) => ({ latitude: p.latitude, longitude: p.longitude, time: p.fixTime, course: p.course, speed: p.speed });

// speed is in knots; 2 knots = 3.7 km/h
const isTrailPoint = (p) =>
  p.valid !== false &&
  p.attributes?.ignition !== false &&
  (p.attributes?.sat ?? 1) > 0 &&
  (p.speed > 2 || p.attributes?.motion === true);

// the green line is removed this long after ACC OFF; a new ACC ON always starts a new line
const TRAIL_CLEAR_AFTER_OFF_MS = 30000;

export function AppProvider({ children }) {
  const [user, setUserState] = useState(null);
  // account switching (like WanWay): the dealer / admin who signed in on this phone while they are
  // inside a customer's account, else null; their customer list is kept for the switch list
  const [homeUser, setHomeUser] = useState(null);
  const [accounts, setAccounts] = useState(null);
  // signing in or out on this phone ends any switched account (saving the same account's settings does not)
  const userRef = useRef(null);
  userRef.current = user;
  const setUser = useCallback((next) => {
    if (!next || next.id !== userRef.current?.id) setHomeUser(null);
    setUserState(next);
  }, []);
  const [devices, setDevices] = useState({});
  const [loaded, setLoaded] = useState(false); // the vehicle list has been fetched once
  // vehicles opened from the dealer / admin portal that are not on this account: kept apart, so they
  // never show in Monitor; the portal vehicle screen keeps their position fresh
  const [extraDevices, setExtraDevices] = useState({});
  const [extraPositions, setExtraPositions] = useState({});
  const [positions, setPositions] = useState({});
  // dealer / admin Monitor: null = own vehicles, 'all' = with every customer's, or one customer's id
  const [fleetMode, setFleetMode] = useState(null);
  const [fleet, setFleet] = useState({ devices: {}, positions: {}, owners: {}, names: {} });
  const [events, setEvents] = useState([]);
  const [trails, setTrails] = useState({});
  const [selectedId, setSelectedId] = useState(null);
  const [connected, setConnected] = useState(false);
  const socketRef = useRef(null);
  const ignitionRef = useRef({});
  const clearTimersRef = useRef({});

  // newest fix time per vehicle: a position older than the one shown is never applied. The 10 s
  // refresh can answer after a newer live update, and trackers send stored points late; applying
  // those made the car run back and then race forward again.
  const latestRef = useRef({});
  // vehicles of a dealer's customers: not in the dealer's own list
  const customerDevicesRef = useRef(new Set());
  const applyPositions = useCallback((all) => {
    const items = (all || []).filter((p) => {
      if (customerDevicesRef.current.has(p.deviceId)) return false;
      const t = new Date(p.fixTime).getTime();
      const known = latestRef.current[p.deviceId];
      if (known && t < known) return false;
      latestRef.current[p.deviceId] = t;
      return true;
    });
    if (!items.length) return;
    // ACC changes: OFF -> clear the line after a few seconds, ON -> start a new line (new journey)
    const newJourney = new Set();
    items.forEach((p) => {
      const ignition = p.attributes?.ignition;
      if (typeof ignition !== 'boolean') return;
      const id = p.deviceId;
      const before = ignitionRef.current[id];
      ignitionRef.current[id] = ignition;
      if (ignition && before === false) {
        clearTimeout(clearTimersRef.current[id]);
        newJourney.add(id);
      } else if (!ignition && before !== false) {
        clearTimeout(clearTimersRef.current[id]);
        clearTimersRef.current[id] = setTimeout(() => {
          setTrails((previous) => {
            if (!previous[id]) return previous;
            const next = { ...previous };
            delete next[id];
            return next;
          });
        }, TRAIL_CLEAR_AFTER_OFF_MS);
      }
    });
    setPositions((previous) => {
      const next = { ...previous };
      items.forEach((p) => {
        next[p.deviceId] = p;
      });
      return next;
    });
    setTrails((previous) => {
      const next = { ...previous };
      newJourney.forEach((id) => delete next[id]);
      items.forEach((p) => {
        // Only real GPS fixes while driving extend the line: a fix without satellites (valid false)
        // or a jump while parked would draw a stray line on the map.
        if (!isTrailPoint(p)) return;
        const trail = next[p.deviceId] || [];
        const last = trail[trail.length - 1];
        if (!last || last.latitude !== p.latitude || last.longitude !== p.longitude) {
          next[p.deviceId] = [...trail, toPoint(p)].slice(-TRAIL_LENGTH);
        }
      });
      return next;
    });
  }, []);

  // stale(): true when the account changed meanwhile, so the answer belongs to the previous account
  const refresh = useCallback(async (stale) => {
    // a dealer's own list holds only the vehicles of the dealer's own account; customers' vehicles are in
    // the "customers' vehicles" view (switch next to the search) and in each customer's account
    const [deviceList, positionList, customerIds] = await Promise.all([
      api('api/devices'),
      api('api/positions'),
      isManager(userRef.current) ? api('api/xmart/dealer/customer-devices').catch(() => []) : Promise.resolve([]),
    ]);
    if (typeof stale === 'function' && stale()) return;
    customerDevicesRef.current = new Set(customerIds || []);
    setDevices(Object.fromEntries(deviceList.filter((d) => !customerDevicesRef.current.has(d.id)).map((d) => [d.id, d])));
    setPositions((previous) => {
      const next = { ...previous };
      customerDevicesRef.current.forEach((id) => delete next[id]);
      return next;
    });
    applyPositions(positionList);
    setLoaded(true);
  }, [applyPositions]);

  // another login: start empty (no vehicles of the previous account) until its list is loaded. Not on
  // the first sign-in of this app start: the saved list (snapshot) may already be on the screen.
  const lastUserIdRef = useRef(null);
  useEffect(() => {
    const previous = lastUserIdRef.current;
    lastUserIdRef.current = user?.id ?? null;
    if (previous == null && user) return;
    setLoaded(false);
    setDevices({});
    setPositions({});
    setTrails({});
    setFleet({ devices: {}, positions: {}, owners: {}, names: {} });
    latestRef.current = {};
    customerDevicesRef.current = new Set();
  }, [user?.id]);

  // after sign-in (and for each account switched into): load in the background what the settings screens
  // show first (server settings, AI voice and road switches), so they open ready
  useEffect(() => {
    if (!user) return;
    const admin = isAdmin(user);
    restorePreload().then(() => warmUp(admin, user.id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  // once the vehicle list is there: today's km of every vehicle (one request), for the vehicle card
  useEffect(() => {
    if (!loaded || !user) return;
    const ids = Object.keys(devices).map(Number);
    if (ids.length) refreshPreload('todayKm', () => loadTodayKm(ids)).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, user?.id]);

  // the saved list from the last time the app was open: shown at once while the server answers
  const hydrate = useCallback((snapshot) => {
    if (!snapshot) return;
    setDevices(snapshot.devices || {});
    applyPositions(Object.values(snapshot.positions || {}));
    if (Object.keys(snapshot.devices || {}).length) setLoaded(true);
  }, [applyPositions]);

  // keep the list for the next start: when the app goes to the background and once a minute (own
  // account only, not while inside a customer's account)
  const snapshotRef = useRef({});
  snapshotRef.current = { user, devices, positions, loaded, homeUser };
  useEffect(() => {
    if (!user) return undefined;
    const save = () => {
      const now = snapshotRef.current;
      if (now.loaded && !now.homeUser && now.user) saveSnapshot(now.user, now.devices, now.positions);
    };
    const subscription = RNAppState.addEventListener('change', (state) => state !== 'active' && save());
    const timer = setInterval(save, 60000);
    return () => {
      subscription.remove();
      clearInterval(timer);
    };
  }, [user?.id]);

  // live updates over the websocket, plus a 10 second refresh as a safety net
  useEffect(() => {
    if (!user) return undefined;
    let closed = false;
    let retry;
    let attempts = 0;
    const connect = () => {
      const socket = new WebSocket(socketUrl());
      socketRef.current = socket;
      let keepAlive;
      socket.onopen = () => {
        logInfo('socket', 'connected');
        setConnected(true);
        attempts = 0;
        // mobile networks drop idle connections; the server ignores this small message
        keepAlive = setInterval(() => {
          if (socket.readyState === 1) socket.send('{}');
        }, 20000);
      };
      socket.onmessage = (message) => {
        if (closed) return;
        const data = JSON.parse(message.data);
        if (data.devices) {
          // the server sends an administrator every vehicle on the server live: only those in their own
          // list are updated here (customers' vehicles show in the "All vehicles" view, loaded separately)
          const onlyKnown = isAdmin(userRef.current);
          setDevices((previous) => {
            const next = { ...previous };
            data.devices.forEach((d) => {
              if (onlyKnown && !previous[d.id]) return;
              if (customerDevicesRef.current.has(d.id)) return;
              next[d.id] = d;
            });
            return next;
          });
        }
        if (data.positions) applyPositions(data.positions);
        if (data.events) setEvents((previous) => [...data.events, ...previous].slice(0, 100));
      };
      socket.onclose = (event) => {
        logWarn('socket', `closed code ${event?.code ?? '?'} ${event?.reason || ''}`);
        clearInterval(keepAlive);
        setConnected(false);
        attempts += 1;
        if (!closed) retry = setTimeout(connect, Math.min(1000 * attempts, 10000));
      };
      socket.onerror = (event) => {
        logWarn('socket', 'error', event?.message || '');
        socket.close();
      };
    };
    refresh(() => closed).catch(() => {});
    connect();
    // back from the background: latest positions at once (the socket may still be reconnecting)
    const resume = RNAppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      api('api/positions').then((list) => !closed && applyPositions(list)).catch(() => {});
      if (socketRef.current?.readyState !== 1) socketRef.current?.close();
    });
    const timer = setInterval(() => {
      api('api/positions').then((list) => !closed && applyPositions(list)).catch(() => {});
    }, 10000);
    return () => {
      closed = true;
      clearTimeout(retry);
      clearInterval(timer);
      resume.remove();
      socketRef.current?.close();
    };
    // reconnect only when a different user signs in, not when the user's attributes change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, refresh, applyPositions]);

  // push notifications: register this phone once per sign-in, open the vehicle on tap. Not while inside a
  // customer's account: this phone must keep the alerts of the person who signed in, not the customer's.
  useEffect(() => {
    if (!user || homeUser) return undefined;
    let cancelled = false;
    // push only when the server has Firebase switched on, and never for a customer's account this phone
    // only entered (the app may have been reopened inside it: the server says who signed in)
    Promise.all([api('api/notifications/notificators'), api('api/xmart/account').catch(() => null)])
      .then(([list, account]) => {
        if (cancelled || !list.some((n) => n.type === 'firebase')) return;
        if (account?.home && account.home.id !== user.id) return;
        registerPush(user).then((updated) => {
          if (updated && !cancelled && userRef.current?.id === updated.id) setUserState(updated);
          promptSetupOnce();
        });
      })
      .catch(() => {});
    const stopTaps = handleNotificationTaps(setSelectedId);
    return () => {
      cancelled = true;
      stopTaps();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, homeUser?.id]);

  // The green line shows the whole current journey: the route since the last ACC ON is loaded from
  // the server when a vehicle is opened and when the app comes back to the screen, so it starts where
  // the trip started even if the app was closed then.
  const loadTrail = useCallback(async (deviceId) => {
    try {
      const now = new Date();
      const from = new Date(now.getTime() - 24 * 3600 * 1000).toISOString();
      const acc = await api(
        `api/reports/events?deviceId=${deviceId}&type=ignitionOn&type=ignitionOff&from=${from}&to=${now.toISOString()}`,
      );
      const last = acc.sort((a, b) => new Date(b.eventTime) - new Date(a.eventTime))[0];
      if (!last || last.type !== 'ignitionOn') return;
      const route = await api(
        `api/reports/route?deviceId=${deviceId}&from=${new Date(last.eventTime).toISOString()}&to=${now.toISOString()}`,
        { timeout: 25000 },
      );
      const usable = route.filter((p) => p.valid !== false && (p.attributes?.sat ?? 1) > 0);
      if (!usable.length) return;
      const step = Math.ceil(usable.length / TRAIL_LENGTH);
      const points = usable.filter((_, i) => i % step === 0 || i === usable.length - 1).map(toPoint);
      const end = new Date(usable[usable.length - 1].fixTime).getTime();
      setTrails((previous) => {
        // keep live points that arrived after the loaded route
        const live = (previous[deviceId] || []).filter((p) => p.time && new Date(p.time).getTime() > end);
        return { ...previous, [deviceId]: [...points, ...live].slice(-TRAIL_LENGTH) };
      });
      logInfo('trail', `journey line: ${points.length} points since ACC ON`);
    } catch (error) {
      logWarn('trail', 'could not load the journey route', error);
    }
  }, []);

  useEffect(() => {
    if (!user || !selectedId) return undefined;
    loadTrail(selectedId);
    const subscription = RNAppState.addEventListener('change', (state) => state === 'active' && loadTrail(selectedId));
    return () => subscription.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, selectedId, loadTrail]);

  // customers' vehicles: loaded from the dealer portal and refreshed every 15 seconds while shown
  const loadFleet = useCallback(async () => {
    const result = await api('api/xmart/dealer/fleet', { timeout: 30000 });
    const next = {
      devices: Object.fromEntries(result.devices.map((d) => [d.id, d])),
      positions: Object.fromEntries(result.positions.map((p) => [p.deviceId, p])),
      owners: result.owners || {},
      names: result.names || {},
    };
    setFleet(next);
    return next;
  }, []);
  useEffect(() => {
    if (!user || fleetMode == null) return undefined;
    loadFleet().catch((error) => logWarn('fleet', 'customers\' vehicles could not be loaded', error));
    const timer = setInterval(() => loadFleet().catch(() => {}), 15000);
    return () => clearInterval(timer);
  }, [user?.id, fleetMode, loadFleet]);
  useEffect(() => {
    setFleetMode(null);
  }, [user?.id]);

  // enter a customer's account, or go back (the home account's own id)
  const switchAccount = useCallback(
    async (account) => {
      const home = homeUser || user;
      const entered = await switchTo(account.id);
      logInfo('account', `switched to account ${account.id}`);
      setHomeUser(entered.id === home.id ? null : home);
      setUserState(entered);
      return entered;
    },
    [homeUser, user],
  );

  // the switch list ("Search My Customers") is ready before it is opened: the copy saved on the phone
  // shows at once after a start, and it is loaded again in the background (and each time it is opened)
  const homeId = (homeUser || user)?.id;
  const homeRef = useRef(null);
  homeRef.current = homeUser || user;
  const homeUserRef = useRef(null);
  homeUserRef.current = homeUser;
  const loadAccounts = useCallback(async () => {
    const home = homeRef.current;
    // the dealer route answers for the account in use: only from the account that signed in
    if (!home || homeUserRef.current) return null;
    const [data, fleetNow] = await Promise.all([
      api('api/xmart/dealer', { timeout: 30000 }),
      loadFleet().catch(() => null),
    ]);
    if (homeRef.current?.id !== home.id || homeUserRef.current) return null;
    const next = { customers: data.customers || [] };
    setAccounts(next);
    saveAccountsCache(home.id, next, fleetNow);
    return next;
  }, [loadFleet]);
  useEffect(() => {
    setAccounts(null);
    const home = homeRef.current;
    if (!home || !isManager(home)) return undefined;
    let cancelled = false;
    loadAccountsCache(home.id).then((cached) => {
      if (cancelled || !cached?.accounts) return;
      setAccounts((previous) => previous || cached.accounts);
      if (cached.fleet && !homeUserRef.current) {
        setFleet((previous) => (Object.keys(previous.devices).length ? previous : cached.fleet));
      }
    });
    const timer = setTimeout(() => {
      if (!cancelled) loadAccounts().catch((error) => logWarn('accounts', 'customer list could not be loaded', error));
    }, 2500);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [homeId]);

  // the app reopened inside a customer's account: the server says who signed in
  useEffect(() => {
    if (!user || homeUser) return;
    api('api/xmart/account')
      .then((result) => {
        if (result?.home && result.home.id !== user.id) setHomeUser(result.home);
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const viewDevice = useCallback((device, position) => {
    setExtraDevices((previous) => ({ ...previous, [device.id]: device }));
    if (position) setExtraPositions((previous) => ({ ...previous, [device.id]: position }));
  }, []);
  const deviceById = (id) => devices[id] || fleet.devices[id] || extraDevices[id];
  const positionOf = (id) => positions[id] || fleet.positions[id] || extraPositions[id];

  const value = {
    loaded,
    viewDevice,
    fleetMode,
    setFleetMode,
    fleet,
    loadFleet,
    deviceById,
    positionOf,
    user,
    setUser,
    homeUser,
    switchAccount,
    accounts,
    setAccounts,
    loadAccounts,
    devices,
    positions,
    events,
    trails,
    selectedId,
    setSelectedId,
    connected,
    refresh,
    hydrate,
  };
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export const useApp = () => useContext(AppContext);
