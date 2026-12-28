// @ts-check
// Each person's own app on his home screen: the same Comptoir (same id), named after him, with the icon of his colour
// (public/team/<colour>-*.png). The answer says nothing the address did not.
import { COLORS } from '../commands/common.js';

/** A first name as written under an icon: letters, digits, spaces and the usual marks, 24 at most. */
const clean = (n) => String(n).replace(/[^\p{L}\p{N} .'’-]/gu, '').trim().slice(0, 24);

/** @param {string} name @param {string} color « EB4639 » or « #EB4639 » */
export function appManifest(name, color) {
  const n = clean(name);
  const c = COLORS.find((x) => x.slice(1).toLowerCase() === String(color).replace('#', '').toLowerCase());
  const icon = (size, file, purpose) => ({ src: file, sizes: size + 'x' + size, type: 'image/png', ...(purpose ? { purpose } : {}) });
  const own = c ? '/team/' + c.slice(1).toLowerCase() : null;
  return {
    id: '/comptoir', name: n ? n + ' · L’Architecte' : 'Le Comptoir · L’Architecte', short_name: n || 'Comptoir',
    description: 'Ta journée, ton agenda et tes alertes au salon.', start_url: '/comptoir', scope: '/comptoir', display: 'standalone',
    background_color: '#0E0D0C', theme_color: '#0E0D0C', lang: 'fr',
    icons: own
      ? [icon(192, own + '-192.png?v=2', 'any'), icon(512, own + '-512.png?v=2', 'any'), icon(512, own + '-512.png?v=2', 'maskable')]
      : [icon(192, '/team-icon-192.png?v=2', 'any'), icon(512, '/team-icon-512.png?v=2', 'any'), icon(512, '/team-icon-mask-512.png?v=2', 'maskable')],
    shortcuts: [['Ma journée', '/comptoir/espace'], ['Agenda', '/comptoir/agenda'], ['Caisse', '/comptoir/caisse']].map(([t, url]) => ({ name: t, url, icons: [icon(192, own ? own + '-192.png?v=2' : '/team-icon-192.png?v=2')] }))
  };
}
