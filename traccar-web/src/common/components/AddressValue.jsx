import { useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import { Link } from '@mui/material';
import { useTranslation } from './LocalizationProvider';
import { formatAddress } from '../util/formatter';
import { usePreference } from '../util/preferences';

// XMart: addresses are looked up automatically (no "Show address" link).
// Results are cached per ~10 m grid cell so moving through the list or map
// does not repeat requests to the geocoding service.
const cache = new Map();
const pending = new Map();
let queue = Promise.resolve();

const cacheKey = (latitude, longitude) => `${latitude.toFixed(4)},${longitude.toFixed(4)}`;

// when the server has no address (address service busy or blocked) the Google key of the map is
// used, like the mobile app does
let googleKey = null;
const fromGoogle = async (latitude, longitude) => {
  if (!googleKey) return null;
  try {
    const response = await fetch(
      `https://maps.googleapis.com/maps/api/geocode/json?latlng=${latitude},${longitude}&language=en&key=${googleKey}`,
    );
    const json = await response.json();
    return json.status === 'OK' ? json.results?.[0]?.formatted_address || null : null;
  } catch {
    return null;
  }
};

const lookup = (latitude, longitude) => {
  const key = cacheKey(latitude, longitude);
  if (cache.has(key)) {
    return Promise.resolve(cache.get(key));
  }
  if (!pending.has(key)) {
    const query = new URLSearchParams({ latitude, longitude });
    // one request at a time, ~1 per second (OpenStreetMap Nominatim usage policy)
    const slot = queue;
    queue = queue.then(() => new Promise((resolve) => setTimeout(resolve, 1100)));
    pending.set(
      key,
      slot
        .then(() => fetch(`api/server/geocode?${query.toString()}`))
        .then((response) => (response.ok ? response.text() : null))
        .catch(() => null)
        .then((text) => (text && text.trim() ? text : fromGoogle(latitude, longitude)))
        .then((text) => {
          if (text) {
            cache.set(key, text);
          }
          return text;
        })
        .catch(() => null)
        .finally(() => pending.delete(key)),
    );
  }
  return pending.get(key);
};

// address for a report export: the one already looked up, or a new lookup (null when none)
export const resolveAddress = (latitude, longitude) =>
  latitude == null || longitude == null ? Promise.resolve(null) : lookup(latitude, longitude);

export const cachedAddress = (latitude, longitude) =>
  latitude == null || longitude == null ? null : cache.get(cacheKey(latitude, longitude)) || null;

const AddressValue = ({ latitude, longitude, originalAddress, auto = false }) => {
  const t = useTranslation();
  const addressEnabled = useSelector((state) => state.session.server.geocoderEnabled);
  googleKey =
    useSelector(
      (state) =>
        state.session.user?.attributes?.googleKey || state.session.server?.attributes?.googleKey,
    ) || null;
  const coordinateFormat = usePreference('coordinateFormat');

  const [address, setAddress] = useState(originalAddress);

  useEffect(() => {
    let active = true;
    if (originalAddress) {
      setAddress(originalAddress);
    } else if (addressEnabled && latitude != null && longitude != null) {
      const cached = cache.get(cacheKey(latitude, longitude));
      setAddress(cached);
      if (!cached && auto) {
        lookup(latitude, longitude).then((text) => {
          if (active && text) {
            setAddress(text);
          }
        });
      }
    } else {
      setAddress(null);
    }
    return () => {
      active = false;
    };
  }, [latitude, longitude, originalAddress, addressEnabled, auto]);

  if (address) {
    return address;
  }
  if (addressEnabled && !auto) {
    return (
      <Link
        href="#"
        onClick={(event) => {
          event.preventDefault();
          lookup(latitude, longitude).then((text) => text && setAddress(text));
        }}
      >
        {t('sharedShowAddress')}
      </Link>
    );
  }
  return formatAddress({ latitude, longitude }, coordinateFormat);
};

export default AddressValue;
