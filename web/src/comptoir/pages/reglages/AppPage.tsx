// Réglages › L'appli, for everyone in the team: this phone's alerts, the Comptoir on the home screen, and the poster
// clients scan at the salon to put L'Architecte on theirs.
import { useCallback, useEffect, useState } from 'react';
import { Link } from '../../../lib/router';
import { QR } from '../../../lib/qr';
import { Icon } from '../../../ui/Icon';
import { Button, Note, Switch, toast, toastError } from '../../../ui/kit';
import { useApp } from '../../state';
import './app-page.css';

const push = () => (window as any).LXPush;
const ua = navigator.userAgent;
const IOS = /iPhone|iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
const installed = () => !!window.matchMedia?.('(display-mode: standalone)').matches || (navigator as any).standalone === true;
/** The address clients scan: the salon's own domain, also when the team works from another address. */
const SITE = /(^|\.)barberlarchitecte\.com$/.test(location.hostname) ? location.origin : 'https://www.barberlarchitecte.com';

const RINGS = { mine: 'Sonnent les réservations, annulations et déplacements de tes clients.', all: 'Sonnent les réservations, annulations et déplacements de tout le salon.', none: 'Rien ne sonne pour le moment : « Me prévenir » est sur Rien.' };

function Alerts() {
  const { boot } = useApp();
  const [st, setSt] = useState<{ support: string; on: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const look = useCallback(async () => {
    const p = push();
    if (!p) return setSt({ support: 'no', on: false });
    const on = await p.team.isOn().then((v: boolean) => v && p.team.state(), () => false).catch(() => false);
    setSt({ support: p.support(), on: !!on });
  }, []);
  useEffect(() => { void look(); }, []);
  const toggle = async (v: boolean) => {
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
        : <Switch on={!!st?.on} disabled={busy || !st} onChange={toggle} title="Sonner quand ça bouge" hint="Même Comptoir fermé, téléphone en poche." />}
      {s === 'denied' ? <Note icon="alert">Les notifications sont bloquées pour ce site : autorise-les dans les réglages du téléphone.</Note> : null}
      <p className="muted" style={{ fontSize: 13.5 }}>{RINGS[boot.me.prefs.notify]} <Link to="/reglages/compte" className="link">Changer</Link></p>
      {st?.on ? <div className="row" style={{ justifyContent: 'flex-start' }}><Button variant="ghost" icon="bell" onClick={test}>Envoyer un essai</Button></div> : null}
    </section>
  );
}

function Install() {
  if (installed()) return null;
  return (
    <section className="card col" style={{ gap: 10 }} data-guide="appli-installer">
      <div className="card-h"><h2><Icon name="device" size={16} />Le Comptoir comme une appli</h2></div>
      <ol className="ap-steps">
        {IOS ? (
          <><li>Dans Safari, touche <b>Partager</b> (ou <b>•••</b> puis Partager).</li><li>Touche <b>Sur l’écran d’accueil</b>, puis <b>Ajouter</b>.</li><li>Ouvre <b>Comptoir</b> depuis son icône.</li></>
        ) : (
          <><li>Dans Chrome, touche le menu <b>⋮</b>.</li><li>Touche <b>Installer l’application</b> (ou <b>Ajouter à l’écran d’accueil</b>).</li><li>Ouvre <b>Comptoir</b> depuis son icône.</li></>
        )}
      </ol>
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
      <Install />
      <Poster />
    </div>
  );
}
