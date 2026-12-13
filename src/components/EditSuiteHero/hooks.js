import { useEffect, useLayoutEffect, useRef, useState } from 'react';

// How far the monitor must travel and grow to fill the viewport. Measured on
// the untransformed slot so the monitor's own transform never feeds back in.
export function useMonitorFit(slotRef) {
  const [fit, setFit] = useState({ dx: 0, dy: 0, s: 1 });
  useLayoutEffect(() => {
    const measure = () => {
      const el = slotRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      setFit({ dx: vw / 2 - (r.left + r.width / 2), dy: vh / 2 - (r.top + r.height / 2), s: Math.max(vw / r.width, vh / r.height) });
    };
    measure();
    const observer = new ResizeObserver(measure);
    if (slotRef.current) observer.observe(slotRef.current);
    window.addEventListener('resize', measure);
    return () => { observer.disconnect(); window.removeEventListener('resize', measure); };
  }, [slotRef]);
  return fit;
}

// Scrub blur: fast scrolling smears the frame sideways like a jog wheel, and
// settles on its own once the scroll stops. Writes straight to the SVG filter
// node so a moving playhead never costs a React render.
export function useScrubBlur(progress, filterRef, hostRef, enabled) {
  const state = useRef({ last: progress, value: 0, raf: 0 });

  useEffect(() => {
    const s = state.current;
    const delta = Math.abs(progress - s.last);
    s.last = progress;
    if (!enabled) return;
    s.value = Math.min(16, s.value * 0.6 + delta * 2000);
    if (s.raf) return;
    const tick = () => {
      s.value *= 0.82;
      if (s.value < 0.15) s.value = 0;
      filterRef.current?.setAttribute('stdDeviation', `${s.value.toFixed(2)} 0`);
      // The filter is only attached while it does something.
      hostRef.current?.toggleAttribute('data-scrub', s.value > 0);
      s.raf = s.value ? requestAnimationFrame(tick) : 0;
    };
    s.raf = requestAnimationFrame(tick);
  }, [progress, enabled, filterRef, hostRef]);

  useEffect(() => () => cancelAnimationFrame(state.current.raf), []);
}

// Per-image load state, so a missing poster shows a slate instead of a hole.
export function useMediaStatus() {
  const [status, setStatus] = useState({});
  const mark = (id, value) => setStatus((prev) => (prev[id] === value ? prev : { ...prev, [id]: value }));
  return [status, mark];
}
