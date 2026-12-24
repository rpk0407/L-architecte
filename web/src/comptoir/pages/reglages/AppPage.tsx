// Réglages › L'appli, for everyone in the team: this phone's alerts and what rings it, the Comptoir on the home screen,
// who in the team is ready (for who runs it), and the poster clients scan at the salon.
import { useEffect, useState } from 'react';
import { api } from '../../../lib/api';
import { useQuery } from '../../../lib/query';
import { QR } from '../../../lib/qr';
import { Icon } from '../../../ui/Icon';
import { Avatar, Button, Field, Note, Seg, Switch, toast, toastError } from '../../../ui/kit';
import { useApp } from '../../state';
import { InstallSteps, installed, push, useAlerts } from '../../myapp';
import type { Prefs } from '../../types';
import './app-page.css';

/** The address clients scan: the salon's own domain, also when the team works from another address. */
const SITE = /(^|\.)barberlarchitecte\.com$/.test(location.hostname) ? location.origin : 'https://www.barberlarchitecte.com';

function Alerts() {
  const { boot } = useApp();
  const { st, busy, set } = useAlerts();
  const test = async () => {
    try { await push().team.test(); toast({ title: 'Essai envoyé', sub: 'Il arrive en haut de ton écran.', icon: 'bell' }); }
    catch (e) { toastError(e); }
  };
  const s = st?.support;
  return (
    <section className="card col touch44" style={{ gap: 12 }} aria-labelledby="ap-al" data-guide="appli-alertes">
      <div className="card-h"><h2 id="ap-al"><Icon name="bell" size={16} />Alertes sur ce téléphone</h2>{st?.on ? <span className="badge badge-ok">actives</span> : null}</div>
      {boot.me.session === 'support' ? <Note icon="info">Un accès prestataire ne reçoit pas les alertes du salon.</Note>
        : s === 'install' ? <Note icon="info">Sur iPhone, ajoute d’abord le Comptoir à l’écran d’accueil (ci-dessous), ouvre-le depuis son icône, puis reviens ici.</Note>
        : s === 'inapp' || s === 'no' ? <Note icon="info">Ce navigateur ne propose pas les notifications. Ouvre le Comptoir dans Safari (iPhone) ou Chrome (Android).</Note>
        : <Switch on={!!st?.on} disabled={busy || !st} onChange={set} title="Sonner quand ça bouge" hint="Même Comptoir fermé, téléphone en poche." />}
      {boot.me.device && !boot.me.device.personal ? <Note icon="info">Ce poste est partagé : ses alertes suivent la dernière personne connectée dessus.</Note> : null}
      {s === 'denied' ? <Note icon="alert">Les notifications sont bloquées pour ce site : autorise-les dans les réglages du téléphone.</Note> : null}
      {st?.on ? <div className="row" style={{ justifyContent: 'flex-start' }}><Button variant="ghost" icon="bell" onClick={test}>Envoyer un essai</Button></div> : null}
    </section>
  );
}

/** What rings his phones: his own choices, on whichever phone he turns the alerts on. */
function Rings() {
  const { boot, reloadBoot, can } = useApp();
  const p = boot.me.prefs, chair = !!boot.me.chair;
  const pings = { arrival: true, planning: true, brief: true, ...p.pings };
  const [busy, setBusy] = useState(false);
  const save = async (patch: Partial<Prefs>) => {
    setBusy(true);
    try { await api.patch('/api/v1/prefs', patch); await reloadBoot(); toast({ title: 'Enregistré', icon: 'check' }); }
    catch (e) { toastError(e); } finally { setBusy(false); }
  };
  const ping = (k: keyof typeof pings) => (v: boolean) => { void save({ pings: { ...pings, [k]: v } }); };
  if (boot.me.session === 'support') return null;
  return (
    <section className="card col touch44" style={{ gap: 14 }} aria-labelledby="ap-ri" aria-busy={busy || undefined} data-guide="appli-sonne">
      <div className="card-h"><h2 id="ap-ri"><Icon name="sparkle" size={16} />Ce qui te prévient</h2></div>
      <Field label="Réservations, annulations, déplacements" hint="Aussi pour les alertes à l’écran.">
        <Seg label="Réservations, annulations, déplacements" value={p.notify} options={[{ v: 'mine', t: 'Mes clients' }, { v: 'all', t: 'Tout le salon' }, { v: 'none', t: 'Rien' }]} onChange={(v) => save({ notify: v })} />
      </Field>
      {chair ? <Switch on={pings.arrival} onChange={ping('arrival')} title="Mon client est là" hint="Ou quelqu’un m’attend sans rendez-vous." /> : null}
      <Switch on={pings.planning} onChange={ping('planning')} title="Absences et horaires" hint={can('team') ? 'Les demandes de l’équipe, les réponses aux miennes, mes horaires changés.' : 'La réponse à mes demandes, mes horaires changés.'} />
      <Switch on={pings.brief} onChange={ping('brief')} title={chair ? 'Ma journée, le matin' : 'La journée du salon, le matin'} hint="Une heure avant le premier client : combien, et à quelle heure." />
    </section>
  );
}

function Install() {
  const { boot } = useApp();
  const [, redraw] = useState(0);
  // Android offers its own install window once (main.tsx keeps it)
  useEffect(() => { const f = () => redraw((n) => n + 1); addEventListener('lx-install', f); return () => removeEventListener('lx-install', f); }, []);
  if (installed()) return null;
  const offer = (window as any).__lxPrompt;
  const install = async () => { (window as any).__lxPrompt = null; try { await offer.prompt(); } catch { /* the steps below stay */ } redraw((n) => n + 1); };
  return (
    <section className="card col" style={{ gap: 10 }} data-guide="appli-installer">
      <div className="card-h"><h2><Icon name="device" size={16} />Ton appli sur ton écran d’accueil</h2></div>
      {offer ? <div className="row" style={{ justifyContent: 'flex-start' }}><Button variant="primary" icon="device" onClick={install}>Installer l’appli</Button></div> : null}
      <InstallSteps name={boot.me.name} />
    </section>
  );
}

type Ready = { id: string; name: string; initials: string; color: string; phones: number; alerts: number };
function Team() {
  const { can } = useApp();
  const q = useQuery<{ items: Ready[] }>(can('team') ? '/api/v1/push/team' : null);
  const [link, setLink] = useState<{ id: string; text: string } | null>(null);
  const [busy, setBusy] = useState('');
  const send = async (m: Ready) => {
    setBusy(m.id); setLink(null);
    try {
      const r = await api.post<{ url: string }>('/api/v1/staff/' + encodeURIComponent(m.id) + '/phone-link', { send: true });
      setLink({ id: m.id, text: m.name + ', voici ton appli du Comptoir (L’Architecte). Ouvre ce lien sur TON téléphone (Safari sur iPhone, Chrome sur Android), touche « Lier mon téléphone », tape ton code, puis ajoute-la à ton écran d’accueil. Valable 24 h, une seule fois : ' + r.url });
    } catch (e) { toastError(e); } finally { setBusy(''); }
  };
  const copy = async (t: string) => {
    try { await navigator.clipboard.writeText(t); toast({ title: 'Message copié', icon: 'check' }); }
    catch { toastError({ message: 'Copie impossible ici : utilise WhatsApp ou SMS.' }); }
  };
  if (!q.data) return null;
  return (
    <section className="card col" style={{ gap: 4 }} aria-labelledby="ap-te" data-guide="appli-equipe">
      <div className="card-h"><h2 id="ap-te"><Icon name="equipe" size={16} />L’équipe est prête ?</h2></div>
      <div>
        {q.data.items.map((m) => (
          <div key={m.id}>
          <div className="ap-team">
            <Avatar name={m.name} initials={m.initials} color={m.color} size="sm" />
            <b className="ellipsis">{m.name}</b>
            {m.alerts ? <span className="badge badge-ok">alertes actives</span> : <span className="badge">{m.phones ? 'téléphone lié' : 'pas encore'}</span>}
            <Button size="sm" variant="ghost" icon="sms" busy={busy === m.id} onClick={() => send(m)} aria-label={'Envoyer le lien à ' + m.name}>Envoyer le lien</Button>
          </div>
          {link?.id === m.id ? (
            <div className="col ap-send">
              <p>Lien de {m.name} : valable 24 heures, une seule fois, puis son code.</p>
              <div className="row wrap" style={{ gap: 8, justifyContent: 'flex-start' }}>
                {navigator.share ? <Button size="sm" variant="primary" onClick={() => { void navigator.share({ text: link.text }).catch(() => {}); }}>Partager</Button> : null}
                <a className="btn btn-sm btn-ghost" href={'https://wa.me/?text=' + encodeURIComponent(link.text)} target="_blank" rel="noopener">WhatsApp</a>
                <a className="btn btn-sm btn-ghost" href={'sms:?&body=' + encodeURIComponent(link.text)}>SMS</a>
                <Button size="sm" variant="ghost" onClick={() => copy(link.text)}>Copier</Button>
              </div>
            </div>
          ) : null}
          </div>
        ))}
      </div>
      <p className="muted" style={{ fontSize: 13.5 }}>Envoie à chacun son lien (le tien aussi, pour ton téléphone) : il lie son téléphone, ajoute l’appli et active ses alertes. Au salon, le QR reste dans <b>Équipe</b>, sa fiche.</p>
    </section>
  );
}

function Poster() {
  const link = SITE + '/app?installer';
  return (
    <section className="card col" style={{ gap: 14 }} aria-labelledby="ap-po" data-guide="appli-affiche">
      <div className="card-h"><h2 id="ap-po"><Icon name="qr" size={16} />L’affiche à scanner</h2></div>
      <style>{'@media print { @page { size: A4 portrait; margin: 0; } }'}</style>
      <p className="muted" style={{ fontSize: 13.5 }}>Pose-la près de la caisse ou sur un miroir : le client scanne, garde l’appli sur son téléphone et reçoit ses rappels.</p>
      <div className="poster" aria-label="Aperçu de l’affiche">
        <p className="po-k">Salon L’Architecte · Marseille</p>
        <p className="po-h">Ta coupe,<br />dans ta poche.</p>
        <div className="po-qr"><QR text={link} size={220} label={'QR code vers ' + link} /></div>
        <ol>
          <li><b>Scanne</b> avec l’appareil photo</li>
          <li><b>Ajoute</b> à ton écran d’accueil</li>
          <li><b>Réserve</b> et reçois ton rappel</li>
        </ol>
        <p className="po-f">barberlarchitecte.com/app · 16, place Pélabon</p>
      </div>
      <div className="row wrap" style={{ gap: 8 }}>
        <Button variant="primary" icon="print" onClick={() => setTimeout(() => window.print(), 50)}>Imprimer l’affiche</Button>
        <Button variant="ghost" icon="copy" onClick={() => navigator.clipboard.writeText(link).then(() => toast({ title: 'Lien copié', icon: 'copy' }), () => toastError({ message: 'Copie impossible.' }))}>Copier le lien</Button>
      </div>
    </section>
  );
}

export default function AppPage() {
  return (
    <div className="col ap-page" style={{ gap: 16 }}>
      <Alerts />
      <Rings />
      <Install />
      <Team />
      <Poster />
    </div>
  );
}
