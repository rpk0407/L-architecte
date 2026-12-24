// A ring that is touched: one arc per thing, from 0 to 1 along the sweep. A tap or a drag around it picks the nearest
// arc (a tick is felt on each change), the arrow keys too. The client app's formule uses it.
import { useRef, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import './dial.css';

export type Arc = { from: number; to: number; color: string; label: string };

const R = 84;

export function Dial({ arcs, value, onChange, name, size = 150, children }: {
  arcs: Arc[]; value: number; onChange: (i: number) => void; name: string; size?: number; children?: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const at = (t: number) => { const a = t * 2 * Math.PI; return [100 + R * Math.sin(a), 100 - R * Math.cos(a)].map((v) => v.toFixed(2)); };
  const path = (a: Arc) => {
    // the gap between two arcs; a very short one keeps a sliver
    const pad = Math.min(7.5 / 360, (a.to - a.from) * 0.4);
    const from = a.from + pad, to = a.to - pad;
    return 'M' + at(from).join(' ') + 'A' + R + ' ' + R + ' 0 ' + (to - from > 0.5 ? 1 : 0) + ' 1 ' + at(to).join(' ');
  };
  const choose = (i: number) => { if (i !== value && i >= 0 && i < arcs.length) { navigator.vibrate?.(4); onChange(i); } };
  const pick = (e: PointerEvent) => {
    const r = box.current!.getBoundingClientRect();
    const x = e.clientX - r.left - r.width / 2, y = e.clientY - r.top - r.height / 2;
    // the middle holds words, not arcs
    if (Math.hypot(x, y) < r.width * 0.22) return;
    const t = (Math.atan2(x, -y) / (2 * Math.PI) + 1) % 1;
    const off = (a: Arc) => (t < a.from ? a.from - t : t > a.to ? t - a.to : 0);
    choose(arcs.reduce((best, a, i) => (off(a) < off(arcs[best]) ? i : best), 0));
  };
  const keys = (e: KeyboardEvent) => {
    const to = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? value + 1 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? value - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? arcs.length - 1 : null;
    if (to == null) return;
    e.preventDefault();
    choose(to);
  };
  const dot = mark != null && mark >= 0 && mark <= 1 ? at(mark, R - 24) : null;
  return (
    <div ref={box} className="dial" style={{ width: size, height: size }} role="slider" tabIndex={0} aria-label={name}
      aria-valuemin={1} aria-valuemax={arcs.length} aria-valuenow={value + 1} aria-valuetext={arcs[value]?.label} onKeyDown={keys}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); pick(e); }} onPointerMove={(e) => { if (e.buttons) pick(e); }}>
      <svg viewBox="0 0 200 200" aria-hidden="true">
        {arcs.map((a, i) => <path key={i} className={i === value ? 'sel' : ''} d={path(a)} style={{ stroke: a.color, ['--i' as any]: i }} />)}
      </svg>
      <span className="dial-in">{children}</span>
    </div>
  );
}
