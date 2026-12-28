// Each person's own app. On what is his own, the home-screen icon takes his first name and colour, and a short card on
// his home page walks him to the two things that make it his (on the home screen, alerts on) until both are done.
import { useCallback, useEffect, useState } from 'react';
import { Icon } from '../ui/Icon';
import { Button, toast, toastError } from '../ui/kit';
import { COLORS } from './colors';
import type { Me } from './types';
import './myapp.css';

const ua = navigator.userAgent;
export const IOS = /iPhone|iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
export const installed = () => !!window.matchMedia?.('(display-mode: standalone)').matches || (navigator as any).standalone === true;
export const push = () => (window as any).LXPush;

/** His own phone or computer: never a shared salon post, never the provider's support access. */
export const isOwn = (me: Pick<Me, 'session' | 'device'>) => me.session !== 'support' && (me.device ? !!me.device.personal : me.session === 'pwd');

/** What « Ajouter à l’écran d’accueil » reads on this browser: his name, his colour (GET /api/public/team.webmanifest). */
export function useMyIdentity(me: Me) {
  const own = isOwn(me);
  useEffect(() => {
    if (!own) return;
    const hex = COLORS.find((c) => c.toLowerCase() === String(me.color).toLowerCase())?.slice(1).toLowerCase();
    const tags: [string, string, string][] = [
      ['link[rel="manifest"]', 'href', '/api/public/team.webmanifest?n=' + encodeURIComponent(me.name) + '&c=' + (hex || '')],
      ['meta[name="apple-mobile-web-app-title"]', 'content', me.name]
    ];
    if (hex) tags.push(['link[rel="apple-touch-icon"]', 'href', '/team/' + hex + '-180.png?v=2']);
    const was = tags.map(([q, a, v]) => { const el = document.querySelector(q); const old = el?.getAttribute(a) ?? null; el?.setAttribute(a, v); return [el, a, old] as const; });
    // signed out: the next person at this browser does not install his
    return () => { for (const [el, a, old] of was) if (el && old != null) el.setAttribute(a, old); };
  }, [own, me.name, me.color]);
}

/** The alerts of this phone, for whoever is signed in: where they stand, and the switch. */
export function useAlerts() {
  const [st, setSt] = useState<{ support: string; on: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const look = useCallback(async () => {
    const p = push();
    if (!p) return setSt({ support: 'no', on: false });
    const on = await p.team.isOn().then((v: boolean) => v && p.team.state(), () => false).catch(() => false);
    setSt({ support: p.support(), on: !!on });
  }, []);
  useEffect(() => {
    void look();
    const again = () => { void look(); };
    addEventListener('lx-push', again);
    return () => removeEventListener('lx-push', again);
  }, [look]);
  const set = async (v: boolean) => {
    setBusy(true);
    try {
      if (!v) await push().team.disable();
      else {
        const r = await push().team.enable();
        if (r === 'denied') toastError({ message: 'Les notifications sont bloquées : autorise-les dans les réglages du téléphone, puis réessaie.' });
        else if (r === 'on') toast({ title: 'Alertes activées', sub: 'Ce téléphone sonne même Comptoir fermé.', icon: 'bell' });
      }
    } catch (e) { toastError(e); } finally { setBusy(false); void look(); }
  };
  return { st, busy, set };
}

/** The two or three taps that put the Comptoir on this phone (iPhone and iPad give no button to do it). */
export function InstallSteps({ name }: { name: string }) {
  return (
    <ol className="ap-steps">
      {IOS ? (
        <><li>Dans Safari, touche <b>Partager</b> (ou <b>•••</b> puis Partager).</li><li>Touche <b>Sur l’écran d’accueil</b>, puis <b>Ajouter</b>.</li><li>Ouvre <b>{name}</b> depuis son icône.</li></>
      ) : (
        <><li>Dans Chrome, touche le menu <b>⋮</b>.</li><li>Touche <b>Installer l’application</b> (ou <b>Ajouter à l’écran d’accueil</b>).</li><li>Ouvre <b>{name}</b> depuis son icône.</li></>
      )}
    </ol>
  );
}

const LATER = 'lx-setup-later';
const snoozed = () => { try { return Number(localStorage.getItem(LATER)) > Date.now(); } catch { return true; } };

export function SetupCard({ me }: { me: Me }) {
  const { st, busy, set } = useAlerts();
  const [how, setHow] = useState(false);
  const [gone, setGone] = useState(snoozed);
  const [, redraw] = useState(0);
  // Android says when it can install (main.tsx keeps its offer)
  useEffect(() => { const f = () => redraw((n) => n + 1); addEventListener('lx-install', f); return () => removeEventListener('lx-install', f); }, []);
  const on = installed();
  if (gone || !isOwn(me) || !st || (on && st.on)) return null;
  const offer = (window as any).__lxPrompt;
  const install = async () => {
    (window as any).__lxPrompt = null;
    try { await offer.prompt(); if ((await offer.userChoice)?.outcome !== 'accepted') setHow(true); } catch { setHow(true); }
    redraw((n) => n + 1);
  };
  const later = () => { try { localStorage.setItem(LATER, String(Date.now() + 3 * 864e5)); } catch { /* private mode */ } setGone(true); };
  const alerts = st.on ? 'C’est fait.'
    : st.support === 'install' ? 'À activer depuis l’icône, après l’étape 1.'
    : st.support === 'denied' ? 'Bloquées : autorise-les dans les réglages du téléphone.'
    : st.support !== 'yes' ? 'Ce navigateur ne les propose pas.'
    : 'Un rendez-vous, un client qui arrive : tu le sais.';
  return (
    <section className="card myapp touch44" style={{ '--mine': me.color } as any} aria-label="Ton appli" data-guide="app.mise">
      <header className="myapp-h">
        <h2>Ton appli, {me.name}</h2>
        <button type="button" className="myapp-x" aria-label="Masquer pour quelques jours" onClick={later}><Icon name="x" size={16} /></button>
      </header>
      <ol className="myapp-steps">
        <li data-done={on || undefined}>
          <span className="myapp-n" aria-hidden>{on ? <Icon name="check" size={15} /> : 1}</span>
          <span className="myapp-t"><b>Sur ton écran d’accueil</b><small>{on ? 'C’est fait.' : 'Une icône à ton nom, à ta couleur.'}</small></span>
          {!on ? <Button variant="ghost" size="sm" onClick={offer ? install : () => setHow(!how)} aria-expanded={offer ? undefined : how}>{offer ? 'Installer' : 'Comment'}</Button> : null}
        </li>
        {how && !on ? <li className="myapp-how"><InstallSteps name={me.name} /></li> : null}
        <li data-done={st.on || undefined}>
          <span className="myapp-n" aria-hidden>{st.on ? <Icon name="check" size={15} /> : 2}</span>
          <span className="myapp-t"><b>Les alertes</b><small>{alerts}</small></span>
          {!st.on && st.support === 'yes' ? <Button variant="primary" size="sm" busy={busy} onClick={() => { void set(true); }}>Activer</Button> : null}
        </li>
      </ol>
    </section>
  );
}
