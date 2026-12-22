// The client's pages, reached from an SMS or the site: my appointment, paying a deposit, my receipt, a gift card.
// No account, no password: each link carries a signature the server checks.
import { PayCut } from './pay';
import { StrictMode, useEffect, useMemo, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { api } from '../lib/api';
import { cap, dates, eur, time } from '../lib/format';
import { Move, STATUS_WORDS, icsUrl, serieWords, type Booking } from './booking';
import { GroupCard } from './group';
import { PhotoFrame } from './photo';
import type { AccountState, Me } from '../moi/types';
import './client.css';
import './cadeau.css';
import Member from './abonnement/Member';
import { Contact, EarlierOffer, readEarlier } from './contact';
import Remind from './remind';

function App() {
  const parts = location.pathname.split('/').filter(Boolean);
  const q = new URLSearchParams(location.search);
  if (parts[0] === 'r' && parts[1]) return <Manage token={parts[1]} back={q.get('paiement')} offer={readEarlier(q.get('plus-tot'))} moveNow={q.has('deplacer')} payNow={q.has('payer')} />;
  if (parts[0] === 'paiement' && parts[1] === 'merci') return <Thanks ok={q.get('paiement') !== 'annule'} member={q.get('abonnement')} />;
  if (parts[0] === 'paiement' && parts[1]) return <Checkout id={parts[1]} />;
  if (parts[0] === 'recu' && parts[1]) return <Receipt token={parts[1]} />;
  if (parts[0] === 'cadeau' && parts[1]) return <Gift token={parts[1]} back={q.get('paiement')} />;
  if (parts[0] === 'abo' && parts[1]) return <Shell><Member token={parts[1]} /></Shell>;
  return <Shell><Lost /></Shell>;
}

/** Opened from the home screen: the pages lead back to the app's home. */
const installed = !!window.matchMedia?.('(display-mode: standalone)').matches || (navigator as any).standalone === true;

function Shell({ children, shop }: { children: ReactNode; shop?: string }) {
  return (
    <div className="c-page">
      <header className="c-top"><a href="/" className="c-brand"><b>L’Architecte</b><small>{shop && shop !== 'Salon L’Architecte' ? shop : 'Coiffeur et barbier · Marseille'}</small></a></header>
      <main className="c-main">{children}</main>
      <footer className="c-foot">{installed ? <a href="/app">← Accueil de l’appli</a> : <a href="/">barberlarchitecte.com</a>}</footer>
    </div>
  );
}
function Lost({ msg }: { msg?: string }) {
  return (
    <section className="c-card c-center">
      <p className="c-k">Lien introuvable</p>
      <h1 className="c-h">{msg || 'Ce lien n’est pas (ou plus) valable.'}</h1>
      <p className="c-muted">Vérifie le lien reçu par SMS, ou réserve directement sur le site.</p>
      <a className="c-btn" href="/?reserver">Réserver un créneau</a>
    </section>
  );
}
function Spinner() { return <div className="c-card c-center" aria-busy="true"><span className="c-spin" /><p className="c-muted">Un instant…</p></div>; }

/* ---------------- my appointment ---------------- */

function Manage({ token, back, offer, moveNow, payNow }: { token: string; back: string | null; offer: { day: string; start: number } | null; moveNow: boolean; payNow: boolean }) {
  const [b, setB] = useState<Booking | null>(null);
  const [slot, setSlot] = useState(offer);
  const [err, setErr] = useState('');
  const [mode, setMode] = useState<'' | 'move' | 'cancel'>('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ tone: string; text: string } | null>(back === 'ok' ? { tone: 'ok', text: 'Paiement reçu. On confirme ton rendez-vous…' } : back === 'annule' ? { tone: 'warn', text: 'Paiement annulé. Ton créneau reste gardé quelques minutes : tu peux réessayer.' } : null);
  const load = () => api.get<Booking>('/api/public/bookings/' + encodeURIComponent(token)).then(setB).catch((e) => setErr(e.message));
  useEffect(() => { load(); if (back || offer || moveNow || payNow) history.replaceState(null, '', location.pathname); }, []);
  // « Déplacer » from the list of /mon-rendez-vous (?deplacer): the move opens at once when it is still allowed
  useEffect(() => { if (moveNow && b && b.canChange && mode === '') setMode('move'); }, [b && b.code]);
  // after paying, the bank's confirmation can take a few seconds to reach the salon
  useEffect(() => {
    // « payer maintenant » (the salon asks no deposit): the booking was confirmed before the payment, and stays so
    // without it. Left unpaid, the words say so plainly; paid, the page waits for the bank's word like a deposit's
    if (back === 'annule' && b && b.status === 'booked') { setNote({ tone: 'warn', text: 'Paiement non abouti : ton rendez-vous est gardé, tu régleras au salon.' }); return; }
    const ahead = back === 'ok' && !!b && b.status === 'booked' && !!b.prepay;
    if (back === 'ok' && b && b.status === 'booked' && b.deposit?.full) { setNote({ tone: 'ok', text: 'Paiement reçu, merci. Ton rendez-vous est réglé.' }); return; }
    if (!ahead && (back !== 'ok' || !b || b.status !== 'pending')) { if (back === 'ok' && b && b.status === 'booked') setNote({ tone: 'ok', text: b.formule ? 'Paiement reçu, tes rendez-vous sont confirmés.' : 'Acompte reçu, ton rendez-vous est confirmé.' }); return; }
    const t = setTimeout(load, 2000);
    return () => clearTimeout(t);
  }, [b]);
  // « Payer ma coupe »: back from the payment page, the salon's confirmation can take a few seconds; and while he is
  // at the salon the page follows the till (the barber seats him, adds a product, rings him up) without a reload
  const settled = b?.pay?.state === 'paid';
  useEffect(() => {
    if (!b || !b.pay) return;
    if (back === 'annule') { setNote({ tone: 'warn', text: 'Paiement annulé : rien n’est débité. Tu peux réessayer, ou régler au salon.' }); return; }
    if (back !== 'ok') return;
    if (settled || b.pay.refunded) { setNote(null); return; }
    setNote({ tone: 'ok', text: 'Paiement reçu. Un instant, le salon l’enregistre…' });
    const t = setTimeout(load, 2000);
    return () => clearTimeout(t);
  }, [b]);
  const here = !!b && !!b.today && ['booked', 'arrived', 'in_chair'].includes(b.status) && !settled;
  useEffect(() => {
    if (!here) return;
    const t = setInterval(() => { if (document.visibilityState === 'visible') load(); }, 8000);
    return () => clearInterval(t);
  }, [here]);
  // the payment link (?payer) opens on the amount
  const due = b?.pay?.state === 'due';
  useEffect(() => { if (payNow && due) document.getElementById('payer')?.scrollIntoView({ block: 'start' }); }, [due]);
  if (err) return <Shell><Lost msg={err} /></Shell>;
  if (!b) return <Shell><Spinner /></Shell>;

  const start = dates.instantOf(b.day, b.start);
  const upcoming = ['pending', 'booked', 'arrived'].includes(b.status) && start + b.dur * 60000 > Date.now();
  const what = b.services.map((s) => s.name).join(' + ');
  const price = b.services.some((s) => s.from) ? 'dès ' + eur(b.price) : eur(b.price);
  const ics = () => icsUrl(b);
  const pay = async () => {
    setBusy(true);
    try { const r = await api.post<{ url: string }>('/api/public/bookings/' + encodeURIComponent(token) + '/pay', {}); location.href = r.url; }
    catch (e: any) { setNote({ tone: 'warn', text: e.message }); setBusy(false); }
  };
  const cancel = async () => {
    setBusy(true);
    try {
      const paid = b.formule ? 0 : b.deposit?.paid || 0;
      const r = await api.post<Booking>('/api/public/bookings/' + encodeURIComponent(token) + '/cancel', {});
      setB(r); setMode('');
      setNote({ tone: 'ok', text: 'C’est annulé. Le créneau est libéré tout de suite' + (paid ? ' et ' + (b.deposit?.full ? 'ton paiement' : 'ton acompte') + ' de ' + eur(paid) + ' est remboursé sur ta carte (quelques jours selon ta banque).' : '.') });
    } catch (e: any) { setNote({ tone: 'warn', text: e.message }); } finally { setBusy(false); }
  };
  const fo = b.formule || null;
  const status: [string, string] = fo && b.status === 'pending' ? ['Formule à régler', 'warn'] : STATUS_WORDS[b.status];

  return (
    <Shell shop={b.shop.name}>
      {note ? <p className={'c-note ' + note.tone} role="status">{note.text}</p> : null}
      <section className="c-card c-ticket">
        <div className="c-row"><span className={'c-pill ' + status[1]}>{status[0]}</span><span className="c-code">Code <b>{b.code}</b></span></div>
        <p className="c-k">{b.first ? 'Ton rendez-vous, ' + b.first : 'Ton rendez-vous'}</p>
        <h1 className={'c-when' + (b.status === 'cancelled' ? ' gone' : '')}>{cap(dates.dayLong(b.day))}<br />à {time(b.start)}</h1>
        <div className="c-what">
          <span>{what}<small>{dates.fmtDur(b.dur)} · {fo ? serieWords(fo) + ' de la formule' : price}</small></span>
          {b.staff ? <span className="c-staff"><i style={{ background: b.staff.color }}>{b.staff.initials}</i>avec {b.staff.name}</span> : null}
        </div>
        {fo ? <p className="c-dep" data-guide="r.carnet">{fo.pay === 'paid' ? 'Comprise dans ta formule : rien à payer pour la visite.' : fo.pay === 'online' ? 'Formule payée en ligne (' + eur(b.deposit?.paid || 0) + ') : rien à payer pour la visite.' : fo.pay === 'pending' ? 'Formule de ' + eur(fo.due) + ' à régler pour confirmer tes rendez-vous.' : 'Formule de ' + eur(fo.due) + ' à régler au salon, à ta première visite.'}{fo.end ? ' Tes visites se prennent jusqu’au ' + dates.dayLong(fo.end) + '.' : ''}</p> : b.deposit?.full ? <p className="c-dep" data-guide="r.prepaid">{b.deposit.paid ? 'Payé en ligne : ' + eur(b.deposit.paid, { decimals: b.deposit.paid % 100 !== 0 }) + (b.price > b.deposit.paid ? '. Le reste se règle au salon.' : '. Rien à régler au salon.') : 'Paiement en ligne remboursé.'}</p> : b.deposit ? <p className="c-dep">{b.deposit.paid ? 'Acompte de ' + eur(b.deposit.paid, { decimals: b.deposit.paid % 100 !== 0 }) + ' payé, déduit au salon.' : 'Acompte de ' + eur(b.deposit.amount, { decimals: b.deposit.amount % 100 !== 0 }) + ' à régler pour confirmer.'}</p> : null}
        <p className="c-addr">{b.shop.address}</p>
      </section>

      {b.pay && mode === '' ? <PayCut p={b.pay} token={token} staff={b.staff?.name || ''} onReload={load} onNote={setNote} /> : null}

      {b.group && mode === '' ? <GroupCard g={b.group} /> : null}

      {slot && upcoming && mode === '' ? <EarlierOffer b={b} token={token} slot={slot} onDone={(nb) => { setB(nb); setSlot(null); setNote({ tone: 'ok', text: 'C’est avancé. Le message de confirmation part tout de suite.' }); }} onClose={() => setSlot(null)} /> : null}

      {b.prepay && upcoming && mode === '' ? (
        <section className="c-card" data-guide="r.prepay">
          <p className="c-muted">Ton rendez-vous est confirmé. Le paiement en ligne n’est pas terminé : tu peux le reprendre, ou régler au salon après ta coupe.</p>
          <a className="c-btn" href={b.prepay.url}>Payer maintenant · {eur(b.prepay.amount, { decimals: b.prepay.amount % 100 !== 0 })}</a>
          <p className="c-muted c-small">Carte (crédit ou débit), Apple Pay ou Google Pay, sur la page sécurisée de Stripe.</p>
        </section>
      ) : null}

      {b.status === 'pending' && upcoming ? (
        <section className="c-card">
          <p className="c-muted">{fo ? 'Tes créneaux sont gardés quelques minutes. Ils seront confirmés dès le paiement de la formule.' : 'Ton créneau est gardé quelques minutes. Il sera confirmé dès le paiement de l’acompte, déduit du prix au salon.'}</p>
          {fo && !b.deposit ? <p className="c-muted">Le paiement se fait depuis ton premier rendez-vous (dans « Tes autres rendez-vous »).</p> : <button type="button" className="c-btn" disabled={busy} onClick={pay}>{fo ? 'Régler la formule' : 'Régler l’acompte'} · {eur(b.deposit?.amount || 0)}</button>}
        </section>
      ) : null}

      {upcoming && mode === '' ? (
        <section className="c-actions">
          <a className="c-btn ghost" href={ics()} download={'rdv-' + b.code + '.ics'}>Ajouter à mon agenda</a>
          <a className="c-btn ghost" href={b.shop.mapsUrl} target="_blank" rel="noopener">Itinéraire</a>
          {b.canChange ? (
            <div className="c-row c-change">
              <button type="button" className="c-link" onClick={() => setMode('move')}>Déplacer</button>
              <button type="button" className="c-link" onClick={() => setMode('cancel')}>Annuler</button>
            </div>
          ) : ['pending', 'booked'].includes(b.status) ? (
            <p className="c-note warn c-small">Il est trop tard pour annuler ou déplacer en ligne : c’est possible jusqu’à {b.cancelUntilHours} h avant le rendez-vous. Pour un empêchement, appelle le salon{b.shop.phone ? ' au ' : '.'}{b.shop.phone ? <a href={'tel:' + b.shop.phone.replace(/\s/g, '')}>{b.shop.phone}</a> : null}</p>
          ) : null}
        </section>
      ) : null}

      {mode === 'cancel' ? (
        <section className="c-card">
          <h2 className="c-h2">Annuler ce rendez-vous ?</h2>
          <p className="c-muted">{fo ? 'Seul ce rendez-vous est annulé : tes autres visites restent réservées, et la semaine sautée est ' + (fo.pay === 'paid' || fo.pay === 'online' ? 'à reprendre depuis ton espace si elle n’est pas passée.' : 'libérée.') : b.deposit?.paid ? (b.deposit.full ? 'Ton paiement de ' : 'Ton acompte de ') + eur(b.deposit.paid) + ' te sera remboursé sur ta carte.' : 'Le créneau sera proposé à quelqu’un d’autre.'}</p>
          <div className="c-row"><button type="button" className="c-btn" disabled={busy} onClick={cancel}>Oui, annuler</button><button type="button" className="c-link" onClick={() => setMode('')}>Non, je garde</button></div>
        </section>
      ) : null}

      {mode === 'move' ? <Move b={b} token={token} onDone={(nb) => { setB(nb); setMode(''); setNote({ tone: 'ok', text: nb.contact === 'email' ? 'C’est déplacé. Ta confirmation part par e-mail tout de suite.' : 'C’est déplacé. Un SMS de confirmation part tout de suite.' }); }} onCancel={() => setMode('')} /> : null}

      {upcoming && mode === '' && !b.guestLink && b.status === 'booked' ? <Remind booked tokens={[token]} /> : null}

      {upcoming && mode === '' && !b.guestLink && (b.status === 'booked' || b.status === 'pending') ? <Contact token={token} b={b} /> : null}

      {upcoming && mode === '' && !b.guestLink && (b.status === 'booked' || b.status === 'pending') ? <Espace token={token} /> : null}

      {b.status === 'done' ? <PhotoFrame shop={b.shop.name} /> : null}

      {!upcoming && b.status !== 'pending' ? (
        <section className="c-card c-center">
          <p className="c-muted">{b.status === 'done' ? 'Ça t’a plu ? Le prochain se réserve en 30 secondes.' : 'Envie d’un autre créneau ?'}</p>
          <a className="c-btn" href="/?reserver">Reprendre rendez-vous</a>
          {b.status === 'done' && b.reviewUrl ? <a className="c-link c-avis" data-guide="r.avis" href={b.reviewUrl} target="_blank" rel="noopener">Laisser un avis</a> : null}
        </section>
      ) : null}
    </Shell>
  );
}

/**
 * « Ouvre ton espace » under a booking to come (AC-03a): hidden while the salon keeps the space closed. Signed in, « C’est
 * dans ton espace » only when this booking is among his (booked with another number, it is that number's, not his).
 */
function Espace({ token }: { token: string }) {
  const [acc, setAcc] = useState<AccountState | null>(null);
  const [mine, setMine] = useState(false);
  useEffect(() => {
    api.get<AccountState>('/api/public/account').then((a) => {
      setAcc(a);
      if (a.enabled && a.signedIn) api.get<Me>('/api/me/home').then((m) => setMine((m.upcoming || []).some((u) => u.token === token))).catch(() => {});
    }).catch(() => {});
  }, []);
  if (!acc || !acc.enabled) return null;
  if (acc.signedIn) return !mine ? null : <p className="c-muted c-small c-espace-in" data-guide="r.espace">C’est dans ton espace. <a href="/moi">Ouvrir mon espace</a></p>;
  return (
    <section className="c-card c-espace" aria-labelledby="c-espace-t" data-guide="r.espace">
      <h2 className="c-h2" id="c-espace-t">Ouvre ton espace</h2>
      <p className="c-muted">{acc.contact === 'email' ? 'Retrouve ce rendez-vous, tes reçus et tes avantages. Un code par e-mail, pas de mot de passe.' : 'Retrouve ce rendez-vous, tes reçus et tes avantages. Un code par SMS, pas de mot de passe.'}</p>
      <a className="c-btn" href={'/moi?garder=' + encodeURIComponent(token)}>Ouvrir mon espace</a>
    </section>
  );
}

/* ---------------- paying (test page, while no real provider is connected) ---------------- */

// start: a membership not started now (PAY-03), the day its first month is charged
type Pay = { id: string; status: string; amount: number; label: string; kind: string; provider: string; exp: number; shop: string; back: string | null; start?: string | null };
/** « Ton abonnement commence le lundi 17 novembre », for a start not asked for now */
const startWords = (day: string) => 'Ton abonnement commence le ' + dates.dayLong(day) + ' : rien n’est prélevé avant.';
function Checkout({ id }: { id: string }) {
  const [p, setP] = useState<Pay | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState<'' | 'ok' | 'cancel'>('');
  useEffect(() => { api.get<Pay>('/api/public/payments/' + encodeURIComponent(id)).then(setP).catch((e) => setErr(e.message)); }, []);
  // a gift card bought on /carte-cadeau comes back to its own page (only that kind of address: never an open redirect)
  const retour = new URLSearchParams(location.search).get('retour') || '';
  const gift = /^\/cadeau\/[A-Za-z0-9_.-]{8,120}$/.test(retour) ? retour : null;
  // a membership subscribed on the site comes back to its member page (PAY-04), as from Stripe's page
  const abo = /^\/abo\/[A-Za-z0-9_.~-]{8,160}$/.test(retour) ? retour : null;
  const after = (ok: boolean, res?: { status?: string; start?: string }) => {
    if (gift) { location.href = ok ? gift + '?paiement=ok' : '/carte-cadeau?paiement=annule'; return; }
    // a membership says what happened: paid now, or recorded for its start day (nothing charged)
    if (ok && p!.kind === 'membership' && abo) { location.href = abo + '?paiement=ok'; return; }
    if (ok && p!.kind === 'membership') { location.href = '/paiement/merci?abonnement=' + encodeURIComponent(res && res.status === 'scheduled' && res.start ? res.start : 'ok'); return; }
    // a subscription left at the checkout: back to the site's sheet, as Stripe's cancelUrl does (PAY-04)
    if (p!.kind === 'membership') { location.href = '/?abonnement=annule'; return; }
    location.href = p!.back ? p!.back + '?paiement=' + (ok ? 'ok' : 'annule') : '/paiement/merci' + (ok ? '' : '?paiement=annule');
  };
  const run = async (outcome: 'ok' | 'cancel') => {
    setBusy(outcome);
    try { const res = await api.post<{ status?: string; start?: string }>('/api/public/payments/' + encodeURIComponent(id) + '/simulate', { outcome }); await new Promise((r) => setTimeout(r, 700)); after(outcome === 'ok', res); }
    catch (e: any) { setErr(e.message); setBusy(''); }
  };
  if (err) return <Shell><Lost msg={err} /></Shell>;
  if (!p) return <Shell><Spinner /></Shell>;
  // a member's « Changer de carte » in the demo (PAY-03, simulated portalUrl): nothing to change
  if (p.kind === 'membership' && new URLSearchParams(location.search).has('carte')) return <Shell shop={p.shop}><section className="c-card c-center"><p className="c-k">Carte de paiement</p><h1 className="c-h">Démo : la carte est à jour.</h1><p className="c-muted">Avec Stripe, cette page est celle de Stripe : la nouvelle carte sert dès le prochain prélèvement.</p><button type="button" className="c-btn" onClick={() => { if (history.length > 1) history.back(); else location.href = '/'; }}>Revenir à mon abonnement</button></section></Shell>;
  if (p.kind === 'membership' && p.status === 'scheduled' && p.start) return <Shell shop={p.shop}><section className="c-card c-center"><p className="c-k">Abonnement enregistré</p><h1 className="c-h">{startWords(p.start)}</h1><p className="c-muted">La confirmation est partie par e-mail.</p></section></Shell>;
  if (p.status !== 'pending') return <Shell shop={p.shop}><section className="c-card c-center"><p className="c-k">Paiement</p><h1 className="c-h">{p.status === 'paid' ? 'Déjà payé. Merci !' : 'Ce paiement n’est plus en attente.'}</h1>{gift ? <a className="c-btn" href={gift}>Voir ma carte cadeau</a> : p.back ? <a className="c-btn" href={p.back}>Voir mon rendez-vous</a> : null}</section></Shell>;
  const later = p.kind === 'membership' && p.start ? p.start : null;
  return (
    <Shell shop={p.shop}>
      <section className="c-card c-pay">
        <p className="c-test">Page de paiement de test · aucune carte n’est débitée</p>
        <p className="c-k">{p.shop}</p>
        <h1 className="c-amount">{eur(p.amount, { decimals: p.amount % 100 !== 0 })}</h1>
        <p className="c-muted">{p.label}</p>
        <div className="c-cardfield" aria-hidden><span>Carte</span><b>4242 4242 4242 4242</b><small>12 / 34 · 123</small></div>
        {later ? <p className="c-muted">{startWords(later)}</p> : null}
        <button type="button" className="c-btn" disabled={!!busy} onClick={() => run('ok')}>{busy === 'ok' ? (later ? 'Enregistrement…' : 'Paiement…') : later ? 'Confirmer mon abonnement' : 'Payer ' + eur(p.amount, { decimals: p.amount % 100 !== 0 })}</button>
        <button type="button" className="c-link" disabled={!!busy} onClick={() => run('cancel')}>Annuler</button>
        <p className="c-muted c-small">Une fois Stripe branché, cette étape se fait sur la page sécurisée de Stripe (carte, Apple Pay, Google Pay).</p>
      </section>
    </Shell>
  );
}

/** member: a membership's checkout (PAY-03), 'ok' paid now, else the day it starts (nothing charged before) */
function Thanks({ ok, member }: { ok: boolean; member?: string | null }) {
  const later = ok && member && /^\d{4}-\d{2}-\d{2}$/.test(member) ? member : null;
  const title = !ok ? 'Paiement annulé.' : later ? 'Abonnement enregistré.' : member ? 'Merci, ton abonnement est actif.' : 'Merci, c’est payé.';
  const sub = !ok ? 'Rien n’a été débité. Montre l’écran au barbier pour payer autrement.' : later ? startWords(later) + ' La confirmation est partie par e-mail.' : member ? 'La confirmation part par SMS et par e-mail. Tes coupes sont incluses dès aujourd’hui.' : 'Le salon l’a reçu, tu peux ranger ton téléphone.';
  return (
    <Shell>
      <section className="c-card c-center">
        <span className={'c-check' + (ok ? '' : ' no')} aria-hidden>{ok ? '✓' : '×'}</span>
        <h1 className="c-h">{title}</h1>
        <p className="c-muted">{sub}</p>
      </section>
    </Shell>
  );
}

/* ---------------- the receipt ---------------- */

type Rec = { ref: string; day: string; at: number; first: string; shop: { name: string; legalName: string; address: string; siret: string; vatNumber: string }; lines: { name: string; qty: number; net: number }[]; totals: { total: number; tip: number; due: number; discount: number; vat: { rate: number; base: number; tax: number }[] }; discount: { amount: number; reason: string } | null; tip: { amount: number } | null; payments: { method: string; amount: number }[]; refunded: number; footer: string };
const METHOD: Record<string, string> = { card: 'Carte', cash: 'Espèces', online: 'En ligne', giftcard: 'Carte cadeau', deposit: 'Acompte' };
function Receipt({ token }: { token: string }) {
  const [r, setR] = useState<Rec | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => { api.get<Rec>('/api/public/receipts/' + encodeURIComponent(token)).then(setR).catch((e) => setErr(e.message)); }, []);
  const at = useMemo(() => (r ? dates.localParts(r.at) : null), [r]);
  if (err) return <Shell><Lost msg={err} /></Shell>;
  if (!r || !at) return <Shell><Spinner /></Shell>;
  const d = (c: number) => eur(c, { decimals: true });
  return (
    <Shell shop={r.shop.name}>
      <section className="c-card c-rec">
        <p className="c-k">{r.first ? 'Merci ' + r.first + ' !' : 'Merci !'}</p>
        <h1 className="c-h">Ticket {r.ref}</h1>
        <p className="c-muted">{cap(dates.dayLong(r.day))} à {time(at.min)}</p>
        <div className="c-lines">
          {r.lines.map((l, i) => <p key={i}><span>{l.qty > 1 ? l.qty + ' × ' : ''}{l.name}</span><b>{d(l.net)}</b></p>)}
          {r.totals.discount ? <p className="sub"><span>dont remise{r.discount?.reason ? ' · ' + r.discount.reason : ''}</span><span>−{d(r.totals.discount)}</span></p> : null}
          <p className="tot"><span>Total TTC</span><b>{d(r.totals.total)}</b></p>
          {r.totals.vat.map((v) => <p key={v.rate} className="sub"><span>TVA {v.rate / 100} % sur {d(v.base)}</span><span>{d(v.tax)}</span></p>)}
          {r.tip ? <p className="sub"><span>Pourboire</span><span>{d(r.tip.amount)}</span></p> : null}
          {r.payments.map((p, i) => <p key={'p' + i} className="sub"><span>{METHOD[p.method] || p.method}</span><span>{d(p.amount)}</span></p>)}
          {r.refunded ? <p className="sub"><span>Remboursé</span><span>−{d(r.refunded)}</span></p> : null}
        </div>
        <p className="c-legal">{r.shop.legalName || r.shop.name} · {r.shop.address}{r.shop.siret ? ' · SIRET ' + r.shop.siret : ''}{r.shop.vatNumber ? ' · TVA ' + r.shop.vatNumber : ''}</p>
        {r.footer ? <p className="c-muted">{r.footer}</p> : null}
        <div className="c-row c-noprint"><button type="button" className="c-btn ghost" onClick={() => window.print()}>Imprimer ou enregistrer en PDF</button><a className="c-link" href="/?reserver">Reprendre rendez-vous</a></div>
      </section>
    </Shell>
  );
}

/* ---------------- a gift card bought online ---------------- */

type GiftCard = {
  status: 'pending' | 'paid' | 'failed' | 'ready' | 'spent' | 'expired' | 'void' | 'replaced'; amount: number; balance?: number; code?: string | null; last4?: string; expires?: string;
  first: string; from: string; message: string; delivery: 'buyer' | 'recipient'; sendAt: number; hidden?: 'reissued' | 'secret';
  // state: as the server reads the text's status (only a text that left reads 'sent')
  sms?: { status: string; state?: 'planned' | 'leaving' | 'sent' | 'failed'; dueAt: number; to: string } | null;
  shop: { name: string; address: string; phone: string };
};
const dmy = (day: string) => day.split('-').reverse().join('/');
/** "jeudi 24 décembre à 19 h", from an instant (Paris time). */
function whenWords(ms: number) { const p = dates.localParts(ms); return dates.dayLong(p.day) + ' à ' + time(p.min); }

function Gift({ token, back }: { token: string; back: string | null }) {
  const [g, setG] = useState<GiftCard | null>(null);
  const [err, setErr] = useState('');
  const [tries, setTries] = useState(0);
  const load = () => api.get<GiftCard>('/api/public/giftcards/' + encodeURIComponent(token)).then(setG).catch((e) => setErr(e.message));
  useEffect(() => { document.title = 'Carte cadeau · Salon L’Architecte'; load(); if (back) history.replaceState(null, '', location.pathname); }, []);
  // the bank's confirmation can take a few seconds to reach the salon
  const waiting = !!g && (g.status === 'pending' || g.status === 'paid');
  useEffect(() => {
    if (!waiting || tries >= 45) return;
    const t = setTimeout(() => { setTries((n) => n + 1); load(); }, 2000);
    return () => clearTimeout(t);
  }, [g]);
  if (err) return <Shell><Lost msg={err} /></Shell>;
  if (!g) return <Shell><Spinner /></Shell>;
  const amount = (c: number) => eur(c, { decimals: c % 100 !== 0 });

  if (waiting) {
    return (
      <Shell shop={g.shop.name}>
        <section className="c-card c-center" aria-busy={tries < 45}>
          {tries < 45 ? <span className="c-spin" /> : null}
          <p className="c-k">Carte cadeau · {amount(g.amount)}</p>
          <h1 className="c-h">{tries < 45 ? (back === 'ok' || g.status === 'paid' ? 'Paiement reçu, on prépare ta carte…' : 'On attend la confirmation du paiement…') : 'La confirmation tarde.'}</h1>
          <p className="c-muted">{tries < 45 ? 'Quelques secondes, ne ferme pas cette page.' : 'Garde ce lien et reviens dans quelques minutes, ou appelle le salon' + (g.shop.phone ? ' au ' + g.shop.phone : '') + '.'}</p>
        </section>
      </Shell>
    );
  }
  if (g.status === 'failed') {
    return (
      <Shell shop={g.shop.name}>
        <section className="c-card c-center">
          <span className="c-check no" aria-hidden>×</span>
          <h1 className="c-h">Le paiement n’est pas passé.</h1>
          <p className="c-muted">Rien n’a été débité. Tu peux recommencer, ou l’acheter directement au salon.</p>
          <a className="c-btn" href="/carte-cadeau">Offrir une carte cadeau</a>
        </section>
      </Shell>
    );
  }
  const ready = g.status === 'ready' && !!g.code;
  // still valid, but its code is not one this page can show
  const valid = g.status === 'ready' && !g.code;
  const why = valid ? (g.hidden === 'reissued' ? 'Ta carte a reçu un nouveau code : il t’a été donné par le salon' + (g.sms && g.sms.state === 'planned' ? ' et part par SMS le ' + whenWords(g.sms.dueAt) : '') + '. Sinon, demande-le au salon.' : 'Carte valable : demande ton code au salon.') : ({ spent: 'Carte utilisée en entier. Merci !', expired: 'Cette carte a expiré le ' + dmy(g.expires || '') + '.', void: 'Cette carte a été annulée.', replaced: 'Cette carte a été remplacée par une nouvelle : son code ne marche plus. Le salon t’a donné le nouveau.' } as Record<string, string>)[g.status] || '';
  const left = g.balance != null && g.balance < g.amount ? g.balance : null;
  const sms = g.sms && g.delivery === 'recipient' ? g.sms : null;
  const st = sms ? sms.state || (sms.status === 'sent' || sms.status === 'simulated' ? 'sent' : sms.status === 'queued' ? 'leaving' : 'failed') : '';
  const later = st === 'planned' && !!sms && sms.dueAt > Date.now() + 60000;
  return (
    <Shell shop={g.shop.name}>
      {back === 'ok' ? <p className="c-note ok" role="status">Paiement reçu, ta carte est prête.</p> : null}
      {why ? <p className={'c-note' + (valid ? '' : ' warn')} role="status">{why}</p> : null}
      <section className={'c-card g-card' + (ready || valid ? '' : ' g-off')} aria-label="Carte cadeau">
        <div className="g-top"><span className="g-brand">L’Architecte</span><span className="g-kind">Carte cadeau</span></div>
        <p className="g-for">{g.first ? 'Pour ' + g.first : 'Offerte avec plaisir'}</p>
        <p className="g-amount">{amount(g.amount)}{left != null && ready ? <small>reste {amount(left)}</small> : null}</p>
        {g.message ? <p className="g-msg">« {g.message} »</p> : null}
        {g.from ? <p className="g-from">De la part de {g.from}</p> : null}
        {ready ? <div className="g-code"><small>Code à donner au salon</small><b>{g.code}</b></div> : g.last4 ? <div className="g-code"><small>Carte</small><b>•••• {g.last4}</b></div> : null}
        {g.expires ? <p className="g-exp">Valable jusqu’au {dmy(g.expires)}, en une ou plusieurs fois.</p> : null}
        <p className="g-shop">{g.shop.name} · {g.shop.address}{g.shop.phone ? ' · ' + g.shop.phone : ''}</p>
      </section>
      {ready && sms ? <p className={'c-muted g-sms' + (st === 'sent' ? '' : st === 'failed' ? ' no' : ' wait')}>{later ? 'Le code part par SMS au ' + sms.to + ' le ' + whenWords(sms.dueAt) + '.' : st === 'failed' ? 'Le SMS au ' + sms.to + ' n’a pas pu partir : transmets-lui ce lien ou imprime la carte.' : st === 'sent' ? 'Envoyée par SMS au ' + sms.to + '.' : 'Le SMS au ' + sms.to + ' part dans quelques minutes.'}</p> : null}
      {ready ? (
        <section className="c-actions c-noprint">
          <button type="button" className="c-btn ghost" onClick={() => window.print()}>Imprimer la carte</button>
          <a className="c-btn" href="/?reserver">Réserver</a>
          <p className="c-muted c-small">À présenter au salon au moment de payer{g.delivery === 'buyer' ? ' : imprime-la, ou envoie ce lien à qui tu l’offres' : ''}.</p>
        </section>
      ) : (
        <section className="c-card c-center c-noprint"><a className="c-btn" href="/?reserver">Réserver un créneau</a></section>
      )}
    </Shell>
  );
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
