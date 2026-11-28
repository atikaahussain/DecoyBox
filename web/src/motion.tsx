// All motion helpers. Every one switches itself off when the system asks for reduced motion.
// useSlider slides one highlight between tabs or filters instead of jumping.
// CountUp counts a number up once; Decrypt settles scrambled glyphs into the real text.
// installSpotlight lets a faint light follow the pointer inside panels, using one page listener.
// None of these add libraries; they are plain React, timers and CSS variables.
import { useEffect, useLayoutEffect, useRef, useState } from "react";

const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export function useSlider<T extends HTMLElement>(active: unknown) {
  const ref = useRef<T>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const place = () => {
      const a = el.querySelector<HTMLElement>('[aria-current="page"], [aria-pressed="true"]');
      if (!a) return;
      el.style.setProperty("--x", `${a.offsetLeft}px`);
      el.style.setProperty("--y", `${a.offsetTop}px`);
      el.style.setProperty("--w", `${a.offsetWidth}px`);
      el.style.setProperty("--h", `${a.offsetHeight}px`);
      if (!el.dataset.ready) requestAnimationFrame(() => { el.dataset.ready = "1"; });
    };
    place();
    const ro = new ResizeObserver(place);
    ro.observe(el);
    return () => ro.disconnect();
  }, [active]);
  return ref;
}

export function CountUp({ value, animate }: { value: number; animate: boolean }) {
  const [n, setN] = useState(animate && !reduced() ? 0 : value);
  useEffect(() => {
    if (!animate || reduced()) { setN(value); return; }
    const t0 = performance.now();
    let frame = 0;
    const step = (t: number) => {
      const p = Math.min(1, (t - t0) / 650);
      setN(Math.round(value * (1 - (1 - p) ** 3)));
      if (p < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value, animate]);
  return <>{n}</>;
}

const GLYPHS = "ABCDEFGHJKLMNPQRSTUVWXYZ0123456789#$%&*<>/";

export function Decrypt({ text, animate }: { text: string; animate: boolean }) {
  const [shown, setShown] = useState(text);
  useEffect(() => {
    if (!animate || reduced()) { setShown(text); return; }
    const STEPS = 14;
    let i = 0;
    const tick = () => {
      const n = Math.floor((i / STEPS) * text.length);
      setShown([...text].map((c, k) => (k < n || c === " " ? c : GLYPHS[Math.floor(Math.random() * GLYPHS.length)])).join(""));
    };
    tick();
    const t = setInterval(() => {
      i += 1;
      if (i >= STEPS) { clearInterval(t); setShown(text); } else tick();
    }, 34);
    return () => clearInterval(t);
  }, [text, animate]);
  return <><span className="sr-only">{text}</span><span aria-hidden="true">{shown}</span></>;
}

export function installSpotlight() {
  if (reduced() || !matchMedia("(hover: hover)").matches) return;
  addEventListener("pointermove", (e) => {
    const panel = (e.target as Element).closest?.(".panel, .section, .verdict") as HTMLElement | null;
    if (!panel) return;
    const r = panel.getBoundingClientRect();
    panel.style.setProperty("--mx", `${e.clientX - r.left}px`);
    panel.style.setProperty("--my", `${e.clientY - r.top}px`);
  }, { passive: true });
}
