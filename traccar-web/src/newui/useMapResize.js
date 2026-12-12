import { useEffect } from 'react';
import { map } from '../map/core/MapView';

// the shared map only measures itself when it is mounted; when a panel opens or closes beside or
// below it, it must be told, or its middle is no longer the middle of what is visible
const useMapResize = (elementId) => {
  useEffect(() => {
    const element = document.getElementById(elementId);
    if (!element || typeof ResizeObserver === 'undefined') return undefined;
    let frame = null;
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => map.resize());
    });
    observer.observe(element);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [elementId]);
};

export default useMapResize;
