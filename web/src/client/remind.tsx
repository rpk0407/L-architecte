// The reminders switch of the client pages (/app, a booking's /r/ page, Mon espace). window.LXPush (public/push.js)
// does the work; nothing shows where the phone cannot take notifications.
import { useCallback, useEffect, useState } from 'react';
import { Icon } from '../ui/Icon';
import './remind.css';

const WORDS: Record<string, string> = {
  install: 'Sur iPhone, installe d’abord l’appli : les rappels s’activent depuis elle.',
  inapp: 'Ouvre barberlarchitecte.com dans Safari ou Chrome pour activer les rappels.',
  denied: 'Les notifications sont bloquées pour ce site : autorise-les dans les réglages du téléphone.',
  refused: 'Rien n’est activé. Touche à nouveau quand tu veux.'
};

/** tokens: the signed links this page holds (a /r/ booking), followed along with the phone's own.
 *  quiet: say nothing while there is no booking to remind and nothing to turn off. */
export default function Remind({ booked, tokens, quiet }: { booked: boolean; tokens?: string[]; quiet?: boolean }) {
  const [state, setState] = useState<{ support: string; on: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const look = useCallback(() => {
    const p = (window as any).LXPush;
    if (p) p.isOn().then((on: boolean) => setState({ support: p.support(), on }));
  }, []);
  useEffect(() => {
    look();
    if (tokens?.length) (window as any).LXPush?.sync({ tokens });
    window.addEventListener('load', look);
    window.addEventListener('lx-push', look);
    return () => { window.removeEventListener('load', look); window.removeEventListener('lx-push', look); };
  }, [look]);
  if (!state || state.support === 'no' || (quiet && !booked && !state.on)) return null;
  const p = () => (window as any).LXPush;
  const toggle = async () => {
    setBusy(true); setMsg('');
    try {
      if (state.on) await p().disable();
      else {
        const r = await p().enable({ tokens });
        setMsg(r === 'waiting' ? 'C’est activé : ton prochain rendez-vous sera rappelé.' : WORDS[r] || '');
      }
    } catch (e: any) { setMsg(e.message || 'Ça n’a pas marché. Réessaie.'); }
    finally { setBusy(false); look(); }
  };
  const test = () => p().test().then(() => setMsg('Essai envoyé : il arrive en haut de ton écran.'), (e: Error) => setMsg(e.message));
  return (
    <section className="rm" data-guide="rappels">
      <Icon name="bell" size={22} />
      <span className="rm-t"><b>Rappels sur ce téléphone</b><small>{!state.on ? 'La veille, deux heures avant, et si ça bouge.' : booked ? 'Activés : la veille et deux heures avant.' : 'Activés pour ta prochaine réservation.'}</small></span>
      <button type="button" role="switch" aria-checked={state.on} aria-label="Rappels sur ce téléphone" className="rm-switch" disabled={busy} onClick={toggle}><i /></button>
      {msg ? <p className="rm-m" role="status">{msg}{state.support === 'install' ? <> <a href="/?installer" data-install="">Voir comment</a></> : null}</p> : null}
      {state.on ? <button type="button" className="rm-try" onClick={test}>Envoyer un essai</button> : null}
    </section>
  );
}
