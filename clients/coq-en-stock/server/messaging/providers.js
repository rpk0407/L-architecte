// @ts-check
// How a message leaves. Without a provider's key every message is recorded in the Comptoir (Messages) and marked
// "simulé": nothing is sent, nothing is billed. With BREVO_API_KEY, texts and e-mails leave through Brevo.

/** @typedef {{ name: string, sim?: boolean, send: (to: string, text: string, subject?: string) => Promise<{ ref: string }> }} Provider */

/** @returns {Provider} */
export const simulated = () => ({ name: 'simulé', sim: true, async send() { return { ref: 'sim' }; } });

/** Texts through Brevo's transactional SMS API. `sender`: 11 letters or digits at most, shown as the sender's name. */
export function brevoSms({ apiKey, sender, fetchImpl = fetch }) {
  return {
    name: 'brevo',
    async send(to, text) {
      const res = await fetchImpl('https://api.brevo.com/v3/transactionalSMS/sms', {
        method: 'POST', headers: { 'api-key': apiKey, 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({ sender, recipient: to.replace(/^\+/, ''), content: text, type: 'transactional' })
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.message || 'Brevo ' + res.status);
      return { ref: String(j.reference || j.messageId || '') };
    }
  };
}
/** E-mails through Brevo's transactional API. `from`: { name, email }, an address verified in Brevo. */
export function brevoMail({ apiKey, from, fetchImpl = fetch }) {
  return {
    name: 'brevo',
    async send(to, text, subject) {
      const res = await fetchImpl('https://api.brevo.com/v3/smtp/email', {
        method: 'POST', headers: { 'api-key': apiKey, 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({ sender: from, to: [{ email: to }], subject: subject || from.name, textContent: text })
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.message || 'Brevo ' + res.status);
      return { ref: String(j.messageId || '') };
    }
  };
}
