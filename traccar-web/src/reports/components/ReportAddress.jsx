import { useLayoutEffect, useRef, useState } from 'react';
import { IconButton, Link, Tooltip } from '@mui/material';
import MapIcon from '@mui/icons-material/Map';
import AddressValue from '../../common/components/AddressValue';

export const googleMapsLink = (latitude, longitude) =>
  `https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`;

// XMart: address in a report table. The address is looked up by itself (no "Show address" link);
// a long address shows three lines and "more" opens the rest; the map button opens the place in
// Google Maps.
const ReportAddress = ({ latitude, longitude, address }) => {
  const [open, setOpen] = useState(false);
  const [long, setLong] = useState(false);
  const textRef = useRef(null);

  useLayoutEffect(() => {
    const el = textRef.current;
    if (!el || open) return undefined;
    const check = () => setLong(el.scrollHeight > el.clientHeight + 2);
    check();
    const observer = new MutationObserver(check);
    observer.observe(el, { childList: true, subtree: true, characterData: true });
    return () => observer.disconnect();
  }, [open]);

  if (latitude == null || longitude == null) {
    return address || null;
  }

  return (
    <span
      style={{ display: 'flex', alignItems: 'flex-start', gap: 4, minWidth: 180, maxWidth: 320 }}
    >
      <Tooltip title="Open this place in Google Maps">
        <IconButton
          size="small"
          component="a"
          href={googleMapsLink(latitude, longitude)}
          target="_blank"
          rel="noreferrer"
          sx={{ p: 0.25, mt: '-2px', color: '#DC2626' }}
        >
          <MapIcon sx={{ fontSize: 18 }} />
        </IconButton>
      </Tooltip>
      <span style={{ minWidth: 0 }}>
        <span
          ref={textRef}
          style={
            open
              ? { display: 'block' }
              : {
                  display: '-webkit-box',
                  WebkitLineClamp: 3,
                  WebkitBoxOrient: 'vertical',
                  overflow: 'hidden',
                }
          }
        >
          <span>
            <AddressValue
              latitude={latitude}
              longitude={longitude}
              originalAddress={address}
              auto
            />
          </span>
        </span>
        {(long || open) && (
          <Link
            component="button"
            variant="caption"
            underline="hover"
            onClick={() => setOpen(!open)}
            sx={{ fontWeight: 600 }}
          >
            {open ? 'less' : 'more'}
          </Link>
        )}
      </span>
    </span>
  );
};

export default ReportAddress;
