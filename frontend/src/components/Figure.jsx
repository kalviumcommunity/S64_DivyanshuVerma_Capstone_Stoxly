import { useLayoutEffect, useRef } from 'react';

const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** A number that runs to its new value instead of jumping there. */
export default function Figure({ value, format }) {
  const text = useRef(null);
  const shown = useRef(calm ? value : 0);
  useLayoutEffect(() => { // its cleanup runs before the text is gone, unlike useEffect's
    const from = shown.current, start = performance.now();
    let frame;
    const tick = (now) => {
      const k = calm ? 1 : Math.min(1, Math.max(0, now - start) / 1000);
      shown.current = k === 1 ? value : from + (value - from) * (1 - (1 - k) ** 4);
      text.current.firstChild.data = format(shown.current); // not textContent, which would replace the node on every frame
      if (k < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, format]);
  return <span ref={text}>{format(shown.current)}</span>;
}
