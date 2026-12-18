// @ts-check
// The team: who works here, how each signs in, which devices belong to the shop.
// Passwords and PINs reach these commands already hashed (auth/password.js): the journal never holds a secret in clear.
import { fail } from '../core/engine.js';
import { capFirst, normPhone, isEmail, sha256 } from '../lib/util.js';
import { ROLES } from '../domain/permissions.js';

const managers = (s, but = '') => [...s.staff.values()].filter((p) => p.active && p.role === 'gerant' && p.id !== but).length;

/** The very first account, with the installation key (http/routes): the shop opens with its settings and its carte. */
export const setup = {
  name: 'shop.setup',
  run(s, i, ctx) {
    if (s.settings) fail(409, 'done', 'La boutique est déjà ouverte.');
    ctx.emit('shop.opened', { settings: i.settings, catalog: i.catalog });
    const id = ctx.id('s');
    ctx.emit('staff.added', { id, role: 'gerant' }, { name: capFirst(i.name), email: i.email, phone: normPhone(i.phone) });
    ctx.emit('staff.secret', { id, kind: 'pwd', hash: i.pwd });
    return { id };
  }
};
export const addStaff = {
  name: 'staff.add',
  run(s, i, ctx) {
    ctx.need('team.write');
    if (!ROLES[i.role]) fail(400, 'role', 'Rôle inconnu.');
    const email = i.email ? i.email.toLowerCase() : '';
    if (email && !isEmail(email)) fail(400, 'email', 'Cette adresse e-mail ne semble pas complète.');
    if (email && s.byEmail.has(email)) fail(409, 'email', 'Cette adresse a déjà un compte.');
    if (i.role !== 'equipe' && !email) fail(400, 'email', 'Un gérant ou un responsable se connecte avec son e-mail.');
    const id = ctx.id('s');
    ctx.emit('staff.added', { id, role: i.role }, { name: capFirst(i.name), email, phone: normPhone(i.phone) });
    if (i.pin) ctx.emit('staff.secret', { id, kind: 'pin', hash: i.pin });
    if (i.pwd) ctx.emit('staff.secret', { id, kind: 'pwd', hash: i.pwd });
    return { id };
  }
};
export const changeStaff = {
  name: 'staff.change',
  run(s, i, ctx) {
    const p = s.staff.get(i.id);
    if (!p) fail(404, 'not_found', 'Personne introuvable.');
    const self = ctx.staff && ctx.staff.id === p.id;
    if (!self || i.role || i.active != null) ctx.need('team.write');
    if ((i.active === false || (i.role && i.role !== 'gerant')) && p.role === 'gerant' && !managers(s, p.id)) fail(409, 'last', 'Il faut garder au moins un gérant.');
    if (i.role && !ROLES[i.role]) fail(400, 'role', 'Rôle inconnu.');
    const pii = {};
    if (i.name != null) pii.name = capFirst(i.name);
    if (i.phone != null) pii.phone = normPhone(i.phone);
    if (i.email != null) {
      const email = i.email.toLowerCase();
      if (email && !isEmail(email)) fail(400, 'email', 'Cette adresse e-mail ne semble pas complète.');
      if (email && s.byEmail.has(email) && s.byEmail.get(email) !== p.id) fail(409, 'email', 'Cette adresse a déjà un compte.');
      pii.email = email;
    }
    ctx.emit('staff.changed', { id: p.id, role: i.role, active: i.active }, Object.keys(pii).length ? pii : undefined);
    return { ok: true };
  }
};
/** A new PIN or password (hashed by the route). Changing a password signs that person out everywhere else. */
export const setSecret = {
  name: 'staff.secret',
  run(s, i, ctx) {
    const p = s.staff.get(i.id);
    if (!p || !p.active) fail(404, 'not_found', 'Personne introuvable.');
    if (!(ctx.staff && ctx.staff.id === p.id)) ctx.need('team.write');
    ctx.emit('staff.secret', { id: p.id, kind: i.kind, hash: i.hash, signOut: i.kind === 'pwd' });
    return { ok: true };
  }
};
export const signOutEverywhere = {
  name: 'staff.revoke',
  run(s, i, ctx) {
    if (!(ctx.staff && ctx.staff.id === i.id)) ctx.need('team.write');
    ctx.emit('staff.revoked', { id: i.id });
    return { ok: true };
  }
};
/** "Faire de cet appareil un poste de la boutique": the team then signs in on it with a PIN. */
export const addDevice = {
  name: 'device.add',
  run(s, i, ctx) {
    ctx.need('team.write');
    const id = ctx.id('d'), token = ctx.token();
    ctx.emit('device.added', { id, label: i.label || 'Poste de la boutique', hash: sha256(token) });
    return { id, token };
  }
};
export const revokeDevice = {
  name: 'device.revoke',
  run(s, i, ctx) {
    ctx.need('team.write');
    if (!s.devices.has(i.id)) fail(404, 'not_found', 'Appareil introuvable.');
    ctx.emit('device.revoked', { id: i.id });
    return { ok: true };
  }
};
