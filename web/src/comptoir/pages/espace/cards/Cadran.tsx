// « Mon cadran »: the day as a dial. One arc per appointment and per gap, as long as it lasts, and a dot where the clock
// is. A finger around the ring reads the day; the gestures stay on « Prochain client » and in the agenda.
import { useState } from 'react';
import { Link } from '../../../../lib/router';
import { dur, time } from '../../../../lib/format';
import { Dial } from '../../../../ui/Dial';
import { useApp } from '../../../state';
import type { EspaceCardMeta, EspaceCardProps, EspaceRow } from '../../../types';
import { EsCard } from '../shared';
import './cadran.css';

export const meta: EspaceCardMeta = { id: 'cadran', title: 'Mon cadran', chairOnly: true };

type Part = { key: string; start: number; end: number; row: EspaceRow | null };
const WORD: Record<string, string> = { pending: 'Acompte attendu', booked: 'Attendu', arrived: 'Arrivé', in_chair: 'Au fauteuil', done: 'Terminé', no_show: 'Absent' };

export default function Cadran({ data }: EspaceCardProps) {
  const { boot } = useApp();
  const [picked, setPicked] = useState<string | null>(null);
  const parts: Part[] = [
    ...data.list.map((r) => ({ key: r.id, start: r.start, end: r.start + r.dur, row: r })),
    ...data.gaps.map((g) => ({ key: 'gap' + g.start, start: g.start, end: g.end, row: null }))
  ].sort((a, b) => a.start - b.start);
  const cuts = data.list.filter((r) => r.status !== 'no_show');
  if (!data.list.length) {
    return (
      <EsCard guide="espace.cadran" title="Mon cadran" icon="clock">
        <p className="es-empty"><b>Rien de prévu</b><span>Ton cadran se remplit avec tes rendez-vous.</span></p>
      </EsCard>
    );
  }
  const lo = Math.min(...parts.map((p) => p.start)), hi = Math.max(...parts.map((p) => p.end));
  const t = (min: number) => (min - lo) / (hi - lo);
  const color = (r: EspaceRow | null) => !r ? 'var(--line)' : r.status === 'done' ? 'var(--ok)' : r.status === 'in_chair' ? 'var(--accent)' : r.status === 'no_show' ? 'var(--tx3)' : boot.me.color;
  const say = (p: Part) => time(p.start) + ', ' + (p.row ? p.row.name : 'libre ' + dur(p.end - p.start));
  // the one touched; else the next client, else what is still open, else the last of the day
  const wanted = picked || data.next?.id;
  let at = parts.findIndex((p) => p.key === wanted);
  if (at < 0) at = parts.findIndex((p) => p.row && p.row.status !== 'done' && p.row.status !== 'no_show');
  if (at < 0) at = parts.length - 1;
  const p = parts[at], r = p.row;
  const now = data.now ? data.now.min : null;
  const soon = now != null && p.start > now ? 'dans ' + dur(p.start - now) : null;
  return (
    <EsCard guide="espace.cadran" title="Mon cadran" icon="clock" end={time(lo) + ' – ' + time(hi)}>
      <div className="cd">
        <Dial name="Ma journée au cadran" sweep={270} size={148} arcs={parts.map((x) => ({ from: t(x.start), to: t(x.end), color: color(x.row), label: say(x) }))} value={at} onChange={(i) => setPicked(parts[i].key)} mark={now != null ? t(now) : null}>
          <b className="cd-n tnum">{cuts.filter((x) => x.status === 'done').length}<i>/{cuts.length}</i></b>
          <small>coupes</small>
        </Dial>
        <div className="cd-x" aria-live="polite">
          <p className="cd-t tnum">{time(p.start)}{soon ? <span>{soon}</span> : null}</p>
          <p className="cd-w">{r ? r.name : 'Libre'}</p>
          <p className="cd-s">{r ? r.services.join(' + ') + ' · ' + (WORD[r.status] || '') : dur(p.end - p.start) + ', jusqu’à ' + time(p.end)}</p>
          {r ? <Link to={'/agenda?rdv=' + r.id} className="btn btn-subtle cd-go">Voir</Link> : null}
        </div>
      </div>
    </EsCard>
  );
}
