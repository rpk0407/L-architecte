// /app, the home of the installed app: the next appointment (or the next free chair), « comme la dernière fois », who is
// free when, and the salon. It reads the public answers the site reads, keeps the last ones for a phone without network,
// and books through the site's own sheet (?reserver), so a price or a rule is never written twice.
import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { api } from '../lib/api';
import { cap, dates, dayWord, time } from '../lib/format';
import { Icon } from '../ui/Icon';
import type { AccountState, Me } from '../moi/types';
import { icsUrl, type Booking } from '../client/booking';
import Remind from '../client/remind';
import { barberSlug, board, bookHref, countdown, status, type Availability, type Barber, type Salon, type Service } from './board';
import '../client/client.css';
import './app.css';
import { opening } from './opening';

type Local = { token: string; code?: string; day: string; time: number; dur?: number; f?: string; n?: string; barber?: string; cancelled?: boolean };
type Saved = { first?: string; bookings?: Local[]; lastF?: string; lastBarber?: string };
/** A formule or a carnet still running: what is left of it, and the next date already booked. */
type Card = { id: string; name: string; left: number; total: number; forFirst: string; next: { day: string; start: number } | null; until: string };
type FormuleAnswer = { items: { id: string; name: string; credits: number; left: number; forFirst: string; status: string; end: string; weeks: { state: string; appt: { day: string; start: number } | null }[] }[] };
type Next = { token: string; code: string; day: string; start: number; dur: number; what: string; staff: Barber | null; canChange: boolean };

const read = <T,>(k: string): T | null => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };
const keep = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private window */ } };

/** The last answer at once, then the fresh one; offline: the last one stays. */
function useCached<T>(key: string, url: string, tick: number): [T | null, boolean] {
  const [v, setV] = useState<T | null>(() => read<T>(key));
  const [off, setOff] = useState(false);
  useEffect(() => { api.get<T>(url).then((x) => { setV(x); setOff(false); keep(key, x); }).catch(() => setOff(true)); }, [url, tick]);
  return [v, off];
}

/** An appointment kept on the phone that is not over yet, else nothing. */
const toCome = (f: Next | null) => (f && dates.instantOf(f.day, f.start) + f.dur * 60000 > Date.now() ? f : null);

/** The soonest appointment this phone or this account holds. */
function useNext(tick: number): { next: Next | null; usual: { serviceId: string; staffId: string | null } | null; first: string; cards: Card[]; ready: boolean } {
  const [st, set] = useState<{ next: Next | null; usual: { serviceId: string; staffId: string | null } | null; first: string; cards: Card[]; ready: boolean }>(() => ({ next: toCome(read<Next>('lx-app-next')), usual: null, cards: [], first: read<Saved>('lx-me')?.first || '', ready: false }));
  useEffect(() => {
    let live = true;
    (async () => {
      const saved = read<Saved>('lx-me') || {};
      const today = dates.localParts(Date.now()).day;
      const found: Next[] = [];
      let usual: { serviceId: string; staffId: string | null } | null = null, first = saved.first || '', offline = false;
      let cards: Card[] = [];
      try {
        const acc = await api.get<AccountState>('/api/public/account');
        if (acc.signedIn) {
          const me = await api.get<Me>('/api/me/home');
          first = me.first || first;
          if (me.usual?.serviceIds[0]) usual = { serviceId: me.usual.serviceIds[0], staffId: me.usual.staffId };
          for (const a of me.upcoming) found.push({ token: a.token, code: a.code, day: a.day, start: a.start, dur: a.dur, what: a.services.map((x) => x.name).join(' + '), staff: a.staff, canChange: a.canChange });
          cards = me.wallet.carnets.map((k) => ({ id: k.id, name: k.name, left: k.left, total: k.total, forFirst: '', next: null, until: k.expires }));
          try {
            const fo = await api.get<FormuleAnswer>('/api/me/formule');
            cards = [...fo.items.filter((f) => f.status === 'open').map((f) => ({ id: f.id, name: f.name, left: f.left, total: f.credits, forFirst: f.forFirst, next: f.weeks.find((w) => w.state === 'booked')?.appt || null, until: f.end })), ...cards];
          } catch { /* no formule at this salon, or the network went: the rest of the home stands */ }
        }
      } catch { offline = true; }
      const mine = (saved.bookings || []).filter((b) => !b.cancelled && b.day >= today).sort((a, b) => (a.day === b.day ? a.time - b.time : a.day < b.day ? -1 : 1));
      // the salon is asked about each: moved or cancelled from elsewhere shows as it now is
      for (const b of mine.slice(0, 4)) {
        try {
          const x = await api.get<Booking>('/api/public/bookings/' + encodeURIComponent(b.token));
          if (['booked', 'pending', 'arrived', 'in_chair'].includes(x.status) && !found.some((f) => f.code === x.code)) found.push({ token: b.token, code: x.code, day: x.day, start: x.start, dur: x.dur, what: x.services.map((s) => s.name).join(' + '), staff: x.staff, canChange: x.canChange });
        } catch (e: any) {
          if (e.status !== 404) { offline = true; found.push({ token: b.token, code: b.code || '', day: b.day, start: b.time, dur: b.dur || 30, what: b.n || '', staff: null, canChange: false }); }
        }
      }
      const next = found.filter(toCome).sort((a, b) => (a.day === b.day ? a.start - b.start : a.day < b.day ? -1 : 1))[0] || null;
      if (!live) return;
      if (!offline) keep('lx-app-next', next);
      set({ next: next || (offline ? toCome(read<Next>('lx-app-next')) : null), usual, first, cards, ready: true });
    })();
    return () => { live = false; };
  }, [tick]);
  return st;
}

/** Re-read when the phone comes back to the app, and every minute while it is looked at. */
function useTick() {
  const [t, setT] = useState(0);
  useEffect(() => {
    let last = Date.now();
    const again = () => { if (document.visibilityState === 'visible' && Date.now() - last > 3000) { last = Date.now(); setT((x) => x + 1); } };
    document.addEventListener('visibilitychange', again);
    window.addEventListener('pageshow', again);
    const every = setInterval(again, 60000);
    return () => { document.removeEventListener('visibilitychange', again); window.removeEventListener('pageshow', again); clearInterval(every); };
  }, []);
  return t;
}

const installed = () => !!window.matchMedia?.('(display-mode: standalone)').matches || (navigator as any).standalone === true;

function Face({ b, size = 44 }: { b: Barber; size?: number }) {
  const [broken, setBroken] = useState(false);
  return (
    <span className="ap-face" style={{ width: size, height: size, ['--c' as any]: b.color }} aria-hidden="true">
      {b.photo && !broken ? <img src={b.photo} alt="" onError={() => setBroken(true)} /> : b.initials}
    </span>
  );
}

function Hero({ next, salon, today, min }: { next: Next; salon: Salon | null; today: string; min: number }) {
  const shop = salon?.shop;
  const calendar = () => {
    const a = document.createElement('a');
    a.href = icsUrl({ code: next.code, day: next.day, start: next.start, dur: next.dur, services: [{ name: next.what }], staff: next.staff, shop: { name: shop?.name || 'L’Architecte', address: shop ? shop.address + ', ' + shop.zip + ' ' + shop.city : '' } }, location.origin + '/r/' + next.token);
    a.download = 'rdv-larchitecte.ics';
    a.click();
  };
  return (
    <section className="ap-ticket" aria-label="Ton prochain rendez-vous" data-guide="app.rdv">
      <p className="ap-k"><span>Prochain rendez-vous</span><span className="ap-in">{countdown(next.day, next.start, today, min)}</span></p>
      <h1><span className="ap-day">{dayWord(next.day, today)}</span><span className="ap-time">{time(next.start)}</span></h1>
      <p className="ap-what">{next.staff ? <Face b={next.staff as Barber} size={36} /> : null}<span>{next.what}{next.staff ? <small>avec {next.staff.name}</small> : null}</span></p>
      <div className="ap-acts">
        <a href={'/r/' + next.token}>{next.canChange ? 'Modifier' : 'Voir'}</a>
        {shop ? <a href={shop.mapsUrl} target="_blank" rel="noopener">Itinéraire</a> : null}
        <button type="button" onClick={calendar}>Agenda</button>
      </div>
    </section>
  );
}

/** The formule as a widget: one arc per cut, the ones left lit. */
function Pass({ c, today }: { c: Card; today: string }) {
  const R = 34, C = 2 * Math.PI * R, gap = c.total > 1 ? 8 : 0, seg = C / c.total - gap;
  return (
    <a className="ap-pass" href="/moi">
      <svg viewBox="0 0 84 84" width="84" height="84" aria-hidden="true">
        {Array.from({ length: c.total }, (_, i) => <circle key={i} className={i < c.left ? 'on' : ''} style={{ ['--i' as any]: i }} cx="42" cy="42" r={R} strokeDasharray={seg + ' ' + (C - seg)} strokeDashoffset={-i * (seg + gap)} transform="rotate(-90 42 42)" />)}
        <text x="42" y="43">{c.left}</text>
      </svg>
      <span>
        <small>{c.forFirst ? 'Formule de ' + c.forFirst : 'Ta formule'}</small>
        <b>{c.left} coupe{c.left > 1 ? 's' : ''} restante{c.left > 1 ? 's' : ''} sur {c.total}</b>
        <em>{c.next ? 'Prochaine : ' + dayWord(c.next.day, today) + ', ' + time(c.next.start) : 'Jusqu’au ' + dates.dayShort(c.until)}</em>
      </span>
    </a>
  );
}

/** An iPhone's installed app has the site's cookies and nothing else: the bookings kept in lx-keep (push.js) come back. */
function restoreBookings() {
  try {
    const me = JSON.parse(localStorage.getItem('lx-me') || '{}');
    const m = /(?:^|; )lx-keep=([^;]*)/.exec(document.cookie);
    if (me.bookings?.length || !m || !m[1]) return;
    const k = JSON.parse(decodeURIComponent(m[1]));
    localStorage.setItem('lx-me', JSON.stringify({ ...me, first: me.first || k.f, bookings: k.b.map(([token, day, time, dur]: [string, string, number, number]) => ({ token, day, time, dur })) }));
  } catch { /* storage off, or a cookie cut short: the app starts empty */ }
}
restoreBookings();
opening();

function App() {
  const tick = useTick();
  // opened: the dot a notification left on the icon has done its job
  useEffect(() => { (navigator as any).clearAppBadge?.()?.catch(() => {}); }, [tick]);
  const [salon, offSalon] = useCached<Salon>('lx-app-salon', '/api/public/salon', tick);
  const [av, offAv] = useCached<Availability>('lx-app-av', '/api/public/availability?all=1&days=10', tick);
  const { next, usual, first, cards, ready } = useNext(tick);
  const L = dates.localParts(Date.now());
  const saved = read<Saved>('lx-me') || {};

  // « comme la dernière fois »: the account's usual, else what this phone booked last
  const services = salon?.services || [];
  const svc: Service | undefined = services.find((x) => (usual ? x.id === usual.serviceId : (x.slug || x.id) === saved.lastF));
  const barber = salon?.barbers.find((b) => (usual?.staffId ? b.id === usual.staffId : !!saved.lastBarber && b.name && saved.lastBarber === barberSlug(b.name)));
  const cut = svc || services.find((x) => x.slug === 'cl') || services[0];
  const rows = salon && av && cut ? board(salon.barbers, av, cut.id, L) : [];
  const soonest = rows.find((r) => r.next) || null;
  const open = salon ? status(salon, L.day, L.min) : null;

  return (
    <div className="c-page ap">
      {/* the site's first screen, on a phone's scale: the sign, the measure, the cut */}
      <header className="ap-top">
        <img className="ap-shot" src="/img/fade.jpg" width="1220" height="1194" alt="Client de profil : cheveux décolorés, dégradé à blanc net sur les côtés" />
        <p className="ap-brand">L’Architecte</p>
        <p className="ap-dim" aria-hidden="true"><span>Barbier · Marseille</span></p>
        <p className="ap-sub">Coiffeur et barbier,<br />place Pélabon.</p>
        {open ? <p className={'ap-open' + (open.open ? ' on' : '')}><i />{open.text}</p> : null}
      </header>

      <main className="c-main" id="main">
        {offSalon || offAv ? <p className="c-note warn" role="status">Pas de réseau : voici les dernières informations connues.</p> : null}
        <h2 className="ap-hello">{first ? 'Salut ' + cap(first) + '.' : 'Bienvenue.'}</h2>

        {next ? <Hero next={next} salon={salon} today={L.day} min={L.min} /> : soonest && soonest.next && ready ? (
          <section className="ap-ticket" aria-label="Prochaine place libre" data-guide="app.libre">
            <p className="ap-k"><span>Prochaine place libre</span></p>
            <h1><span className="ap-day">{dayWord(soonest.next.day, L.day)}</span><span className="ap-time">{time(soonest.next.m)}</span></h1>
            <p className="ap-what"><Face b={soonest.barber} size={36} /><span>avec {soonest.barber.name}<small>{cut?.name}</small></span></p>
            <a className="ap-go" href={bookHref({ barber: soonest.barber, service: cut })}>Réserver</a>
          </section>
        ) : <section className="ap-ticket ap-wait" aria-busy={!salon}><span className="c-spin" /></section>}

        {cards.map((c) => <Pass key={c.id} c={c} today={L.day} />)}

        {svc ? (
          <a className="ap-again" href={bookHref({ barber, service: svc })} data-guide="app.encore">
            <span><small>Comme la dernière fois</small><b>{svc.name}{barber ? ' · ' + barber.name : ''}</b></span><i aria-hidden="true">→</i>
          </a>
        ) : null}

        <Remind booked={!!next} quiet />

        {rows.length ? (
          <section className="ap-board" aria-labelledby="ap-b" data-guide="app.tableau">
            <h2 id="ap-b">Qui est libre ?<small>{cut?.name}</small></h2>
            <ul>
              {rows.map(({ barber: b, next: n }, i) => {
                const row = (
                  <>
                    <Face b={b} />
                    <span className="ap-name"><b>{b.name}</b><small>{b.away ? b.away.note || 'Absent' : n ? cap(dates.diffDays(L.day, n.day) < 2 ? dayWord(n.day, L.day) : dates.dayShort(n.day)) : 'Pas de créneau en ligne sous 10 jours'}</small></span>
                    {n ? <span className="ap-slot">{time(n.m)}</span> : <span className="ap-slot none">—</span>}
                  </>
                );
                return <li key={b.id} style={{ ['--i' as any]: i }}>{n ? <a href={bookHref({ barber: b, service: cut })}>{row}</a> : <div>{row}</div>}</li>;
              })}
            </ul>
          </section>
        ) : null}

        {salon ? (
          <section className="ap-salon" aria-labelledby="ap-s">
            <h2 id="ap-s">Le salon</h2>
            <figure className="ap-ph"><img src="/img/salon.jpg" width="1220" height="901" alt="Le salon : long miroir bordé de LED rouge, canapés et fauteuils" loading="lazy" /></figure>
            <p>{salon.shop.address}<br />{salon.shop.zip} {salon.shop.city}<br /><span>{salon.hoursText}</span></p>
            <div className="ap-acts">
              {salon.shop.phone ? <a href={'tel:' + salon.shop.phone.replace(/\s/g, '')}>Appeler</a> : null}
              <a href={salon.shop.mapsUrl} target="_blank" rel="noopener">Itinéraire</a>
              {salon.shop.instagram ? <a href={salon.shop.instagram} target="_blank" rel="noopener">Instagram</a> : null}
            </div>
            <p className="ap-small"><a href="/?visite">Voir le site</a> · <a href="/confidentialite">Confidentialité</a>{installed() ? null : <> · <a href="/?installer" data-install>Installer l’appli</a></>}</p>
          </section>
        ) : null}
      </main>

      <nav className="ap-tabs" aria-label="L’appli">
        <a href="/app" aria-current="page"><Icon name="house" size={22} /><span>Accueil</span></a>
        <a href={bookHref()} className="ap-book"><Icon name="scissors" size={22} /><span>Réserver</span></a>
        <a href="/moi"><Icon name="user" size={22} /><span>Mon espace</span></a>
      </nav>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
