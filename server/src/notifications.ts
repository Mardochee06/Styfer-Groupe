/**
 * Notifications WhatsApp aux clients (rendez-vous en agence, échéances de prêt).
 *
 * Deux modes :
 *  - API WhatsApp Business (Meta) si WHATSAPP_TOKEN, WHATSAPP_PHONE_ID et WHATSAPP_TEMPLATE sont définis :
 *    envoi automatique via un modèle validé par Meta, avec un seul paramètre {{1}} = le texte du message ;
 *  - sinon, mode manuel : le message est préparé et l'équipe l'envoie en un geste (lien wa.me pré-rempli).
 *
 * Chaque message a une clé unique : relancer la planification ne crée jamais de doublon.
 */
import { journal, one, q, today } from './db.js';

const URL_ESPACE = `${(process.env.CLIENT_URL || process.env.PUBLIC_URL || 'https://styfer-rh.onrender.com').replace(/\/$/, '')}/client/espace`;
export const apiConfiguree = () => !!(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_ID && process.env.WHATSAPP_TEMPLATE);
const fcfa = (n: number) => `${Math.round(n).toLocaleString('fr-FR').replace(/ | /g, ' ')} FCFA`;
const jj = (d: string) => d.split('-').reverse().join('/');
const h = (x: string) => String(x).replace(':', ' h ');
const prenom = (nom: string) => nom.split(' ')[0];

type Notif = { cle: string; client_id: number; type: string; ref?: string; lien?: string; message: string };

/** Enregistre un message (ignoré s'il existe déjà) puis l'envoie tout de suite si l'API est configurée. */
export async function notifier(n: Notif) {
  const row = await one(`INSERT INTO notifications (cle, client_id, type, ref, lien, message, cree_le) VALUES ($1,$2,$3,$4,$5,$6,$7)
    ON CONFLICT (cle) DO NOTHING RETURNING id`, [n.cle, n.client_id, n.type, n.ref ?? null, n.lien ?? null, n.message, today()]);
  if (row && apiConfiguree()) await envoyerApi(row.id).catch(() => {});
  return row?.id as number | undefined;
}

/** Envoi par l'API WhatsApp Cloud (modèle validé). */
export async function envoyerApi(id: number) {
  const n = await one('SELECT n.id, n.message, c.telephone FROM notifications n JOIN clients c ON c.id = n.client_id WHERE n.id = $1', [id]);
  if (!n) return;
  const to = n.telephone.replace(/\D/g, '');
  // Les paramètres de modèle n'acceptent ni retour à la ligne ni tabulation
  const texte = n.message.replace(/\s*\n+\s*/g, ' · ').slice(0, 1000);
  try {
    const r = await fetch(`https://graph.facebook.com/v21.0/${process.env.WHATSAPP_PHONE_ID}/messages`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messaging_product: 'whatsapp', to, type: 'template',
        template: { name: process.env.WHATSAPP_TEMPLATE, language: { code: process.env.WHATSAPP_LANG || 'fr' }, components: [{ type: 'body', parameters: [{ type: 'text', text: texte }] }] },
      }),
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d?.error?.message || `Erreur ${r.status}`);
    await q(`UPDATE notifications SET statut = 'ENVOYEE', canal = 'API', envoye_le = now(), envoye_par = 'Envoi automatique', erreur = NULL WHERE id = $1`, [id]);
  } catch (e) {
    await q(`UPDATE notifications SET statut = 'ECHEC', canal = 'API', erreur = $2 WHERE id = $1`, [id, String((e as Error).message).slice(0, 300)]);
    throw e;
  }
}

// ---------- Messages liés aux événements ----------
export const msg = {
  rdvDemande: (nom: string, ref: string, objet: string, d: string, heure: string, note?: string | null) =>
    `Bonjour ${prenom(nom)}, votre demande ${ref} (${objet}) est confirmée. Rendez-vous avec STYFER le ${jj(d)} à ${h(heure)}.${note ? `\n${note}` : ''}\nSuivi : ${URL_ESPACE}`,
  annulationDemande: (nom: string, ref: string, motif: string) =>
    `Bonjour ${prenom(nom)}, votre demande ${ref} n'a pas pu aboutir : ${motif}. Nos conseillers restent à votre disposition. STYFER GROUPE`,
  rdvEtude: (nom: string, ref: string, d: string, heure: string) =>
    `Bonjour ${prenom(nom)}, rendez-vous d'étude de votre demande de prêt ${ref} le ${jj(d)} à ${h(heure)} à l'agence STYFER Finance. Apportez les originaux : pièce d'identité, justificatifs de domicile et de revenus, description du projet.`,
  pretAccorde: (nom: string, ref: string, montant: number, duree: number, mens: number, d: string, heure: string) =>
    `Bonne nouvelle ${prenom(nom)} : votre prêt ${ref} est accordé (${fcfa(montant)} sur ${duree} mois, ${fcfa(mens)} par mois). Signature et remise des fonds à l'agence le ${jj(d)} à ${h(heure)}, munissez-vous de votre pièce d'identité.`,
  pretRefuse: (nom: string, ref: string, motif: string) =>
    `Bonjour ${prenom(nom)}, après étude, votre demande de prêt ${ref} n'a pas été retenue : ${motif}. Un conseiller STYFER Finance peut vous recevoir pour en parler.`,
  pretSigne: (nom: string, ref: string, montant: number, premiere: string, mens: number) =>
    `Merci ${prenom(nom)}. Votre prêt ${ref} de ${fcfa(montant)} est en place. Première échéance de ${fcfa(mens)} le ${jj(premiere)}. Échéancier : ${URL_ESPACE}`,
  energieConfirmee: (nom: string, ref: string, carburant: string, litres: number, total: number, mode: string, creneau?: string | null, note?: string | null) =>
    `Bonjour ${prenom(nom)}, votre commande STYFER Énergie ${ref} (${litres} L de ${carburant} · ${fcfa(total)}) est confirmée (${mode === 'LIVRAISON' ? 'livraison' : 'retrait en agence'}${creneau ? ` · ${creneau}` : ''}).${note ? `\n${note}` : ''}\nSuivi : ${URL_ESPACE}`,
  energieEnRoute: (nom: string, ref: string, carburant: string, litres: number, livreur: string) =>
    `Bonjour ${prenom(nom)}, votre commande ${ref} (${litres} L de ${carburant}) est en cours de livraison avec ${livreur}. Merci de préparer le règlement à la réception. STYFER Énergie`,
  energiePrete: (nom: string, ref: string, carburant: string, litres: number, total: number) =>
    `Bonjour ${prenom(nom)}, votre commande ${ref} (${litres} L de ${carburant} · ${fcfa(total)}) est prête à être retirée à l'agence STYFER Énergie.`,
  energieAnnulee: (nom: string, ref: string, motif: string) =>
    `Bonjour ${prenom(nom)}, votre commande STYFER Énergie ${ref} a été annulée : ${motif}. Nos conseillers restent à votre disposition.`,
};

/**
 * Planification quotidienne (au démarrage, toutes les heures, et à l'ouverture de la page « Messages clients ») :
 * rappels la veille des rendez-vous, échéances à J-3 et le jour même, retards à J+1 et J+7.
 */
export async function planifier() {
  const t = today();
  let n = 0;
  const ajout = async (x: Notif) => { if (await notifier(x)) n++; };

  // Rendez-vous des demandes clients confirmées : rappel la veille (ou le jour même si la confirmation est tardive)
  for (const d of await q(`SELECT d.id, 'STYFER-CL-' || lpad(d.id::text, 5, '0') ref, d.objet, d.rdv_le::text rdv_le, d.rdv_heure, c.id cid, c.nom FROM demandes_clients d
      JOIN clients c ON c.id = d.client_id WHERE d.statut = 'CONFIRMEE' AND d.rdv_le IN ($1::date, $1::date + 1)`, [t]))
    await ajout({ cle: `rappel-cl-${d.id}-${d.rdv_le}`, client_id: d.cid, type: 'RAPPEL_RDV', ref: d.ref, lien: '/clients',
      message: `Rappel : ${d.rdv_le === t ? "aujourd'hui" : 'demain'} à ${h(d.rdv_heure)}, rendez-vous avec STYFER pour votre demande ${d.ref} (${d.objet}). À bientôt, ${prenom(d.nom)} !` });

  // Rendez-vous des prêts (étude ou signature)
  for (const p of await q(`SELECT p.id, 'STYFER-FIN-' || lpad(p.id::text, 4, '0') ref, p.statut, p.rdv_le::text rdv_le, p.rdv_heure, c.id cid, c.nom FROM prets p
      JOIN clients c ON c.id = p.client_id WHERE p.statut IN ('ETUDE','ACCORDE') AND p.rdv_le IN ($1::date, $1::date + 1)`, [t]))
    await ajout({ cle: `rappel-fin-${p.id}-${p.statut}-${p.rdv_le}`, client_id: p.cid, type: 'RAPPEL_RDV', ref: p.ref, lien: '/prets',
      message: `Rappel : ${p.rdv_le === t ? "aujourd'hui" : 'demain'} à ${h(p.rdv_heure)}, rendez-vous à l'agence STYFER Finance pour ${p.statut === 'ETUDE' ? "l'étude de votre demande de prêt" : 'la signature de votre prêt'} ${p.ref}. Pensez à votre pièce d'identité${p.statut === 'ETUDE' ? ' et aux justificatifs' : ''}, ${prenom(p.nom)}.` });

  // Échéances de prêt : J-3, jour J, retard J+1 et J+7
  for (const e of await q(`SELECT e.numero, e.montant, e.date_echeance::text date_echeance, ($1::date - e.date_echeance) AS ecart, p.id pid, p.duree,
      'STYFER-FIN-' || lpad(p.id::text, 4, '0') ref, c.id cid, c.nom FROM echeances_pret e JOIN prets p ON p.id = e.pret_id JOIN clients c ON c.id = p.client_id
      WHERE p.statut = 'EN_COURS' AND e.paye_le IS NULL AND ($1::date - e.date_echeance) IN (-3, 0, 1, 7)`, [t])) {
    const base = { client_id: e.cid, ref: e.ref, lien: '/prets' };
    const quoi = `l'échéance ${e.numero}/${e.duree} de votre prêt ${e.ref} (${fcfa(e.montant)})`;
    if (e.ecart === -3) await ajout({ ...base, cle: `ech-${e.pid}-${e.numero}-j3`, type: 'ECHEANCE_PROCHE', message: `Bonjour ${prenom(e.nom)}, ${quoi} arrive le ${jj(e.date_echeance)}. Règlement à l'agence ou par Mobile Money sur le compte STYFER. Merci !` });
    if (e.ecart === 0) await ajout({ ...base, cle: `ech-${e.pid}-${e.numero}-j0`, type: 'ECHEANCE_JOUR', message: `Bonjour ${prenom(e.nom)}, c'est aujourd'hui : ${quoi}. Règlement à l'agence ou par Mobile Money sur le compte STYFER.` });
    if (e.ecart === 1 || e.ecart === 7) await ajout({ ...base, cle: `ech-${e.pid}-${e.numero}-r${e.ecart}`, type: 'ECHEANCE_RETARD', message: `Bonjour ${prenom(e.nom)}, sauf erreur de notre part, ${quoi} du ${jj(e.date_echeance)} n'est pas encore réglée. Merci de passer à l'agence ou de nous contacter pour trouver une solution.` });
  }
  if (n) await journal('Clients', `${n} message${n > 1 ? 's' : ''} WhatsApp préparé${n > 1 ? 's' : ''} (rappels et échéances)`, 'Planification');
  return n;
}
