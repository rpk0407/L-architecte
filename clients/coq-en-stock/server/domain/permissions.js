// @ts-check
// Who may do what. Checked on the server for every write, whatever the screen shows.

export const ROLES = { gerant: 'Gérant', responsable: 'Responsable', equipe: 'Équipe' };

const EQUIPE = ['board.read', 'orders.write', 'orders.cancel', 'orders.pause', 'broche.write', 'carte.write', 'clients.read', 'inquiries.read'];
const RESPONSABLE = [...EQUIPE, 'catalog.write', 'clients.write', 'inquiries.write', 'figures.read', 'hours.write', 'messages.read'];
/** What each cap opens, in the words of Réglages › Équipe. */
export const CAPS = {
  'board.read': 'Voir la journée', 'orders.write': 'Prendre et préparer les commandes', 'orders.cancel': 'Annuler, accepter ou refuser une commande',
  'orders.pause': 'Mettre les commandes en ligne en pause', 'broche.write': 'Tenir la broche', 'carte.write': 'Publier la carte du jour',
  'clients.read': 'Voir les fiches clients', 'inquiries.read': 'Voir les demandes de réception', 'catalog.write': 'Changer les articles et les prix',
  'clients.write': 'Annoter ou bloquer un client', 'inquiries.write': 'Répondre aux demandes de réception', 'figures.read': 'Voir les chiffres',
  'hours.write': 'Fermetures et horaires exceptionnels', 'messages.read': 'Voir les messages envoyés', 'settings.write': 'Changer les réglages',
  'team.write': 'Gérer l’équipe et les appareils', 'clients.erase': 'Effacer un client', 'data.read': 'Exporter et vérifier le journal'
};
/** @returns {Set<string>} */
export function capsOf(staff) {
  if (!staff || !staff.active) return new Set();
  if (staff.role === 'gerant') return new Set(['*']);
  return new Set(staff.role === 'responsable' ? RESPONSABLE : EQUIPE);
}
export const can = (caps, cap) => caps.has('*') || caps.has(cap);
