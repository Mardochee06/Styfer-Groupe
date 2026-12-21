/**
 * Espace client (étape 2) : compte par téléphone +242 et code à 4 chiffres, demandes des clients, « Mon espace ».
 * Les jetons clients sont signés avec une clé distincte : ils n'ouvrent jamais l'API de l'équipe.
 * L'application facilite ; paiements (hors Online), signatures et remises de clés se font en agence.
 */
import bcrypt from 'bcryptjs';
import { Router, type NextFunction, type Request, type Response } from 'express';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { journal, one, q, today } from '../db.js';
import { frais, mensualite } from '../finance.js';
import { lire } from '../parametres.js';
import { calculerCommande } from './energie.js';

const r = Router();
type Client = { cid: number; nom: string; telephone: string };
const secret = () => (process.env.JWT_SECRET || 'dev-secret') + ':espace-client';
const signer = (c: Client) => jwt.sign(c, secret(), { expiresIn: '90d' });
const MAX_ESSAIS = 5;

/** Numéro congolais : 9 chiffres (06…, 05…, 04…), avec ou sans l'indicatif 242. */
export function normaliserTel(v: string) {
  let d = String(v ?? '').replace(/\D/g, '');
  if (d.startsWith('00242')) d = d.slice(5); else if (d.startsWith('242') && d.length === 12) d = d.slice(3);
  return /^0[4-6]\d{7}$/.test(d) ? `+242 ${d.slice(0, 2)} ${d.slice(2, 5)} ${d.slice(5, 7)} ${d.slice(7)}` : null;
}

function requireClient(req: Request, res: Response, next: NextFunction) {
  const t = req.headers.authorization?.replace('Bearer ', '');
  try { (req as Request & { client: Client }).client = jwt.verify(t ?? '', secret()) as Client; next(); }
  catch { res.status(401).json({ error: 'Connectez-vous à votre espace' }); }
}
const client = (req: Request) => (req as Request & { client: Client }).client;

/** Création du compte ou connexion : le même formulaire sert aux deux. */
r.post('/acces', async (req, res) => {
  const d = z.object({ nom: z.string().trim().max(120).optional(), telephone: z.string(), code: z.string().regex(/^\d{4}$/, 'Le code compte 4 chiffres') }).parse(req.body);
  const tel = normaliserTel(d.telephone);
  if (!tel) return res.status(400).json({ error: 'Numéro invalide : 9 chiffres, par exemple 06 123 45 67' });
  const c = await one('SELECT * FROM clients WHERE telephone = $1', [tel]);
  if (!c) {
    if (!d.nom || d.nom.length < 2) return res.status(400).json({ error: 'Indiquez votre nom pour créer votre espace', nouveau: true });
    if (['0000', '1234', '1111'].includes(d.code)) return res.status(400).json({ error: 'Choisissez un code moins évident' });
    const n = await one('INSERT INTO clients (nom, telephone, code_hash) VALUES ($1,$2,$3) RETURNING id', [d.nom, tel, await bcrypt.hash(d.code, 10)]);
    await journal('Clients', `Nouveau compte client : ${d.nom} (${tel})`, 'Espace client');
    return res.status(201).json({ token: signer({ cid: n.id, nom: d.nom, telephone: tel }), client: { nom: d.nom, telephone: tel }, nouveau: true });
  }
  if (c.essais_echoues >= MAX_ESSAIS) return res.status(423).json({ error: 'Compte bloqué après plusieurs codes erronés : appelez l’agence ou passez nous voir pour le débloquer' });
  if (!(await bcrypt.compare(d.code, c.code_hash))) {
    await q('UPDATE clients SET essais_echoues = essais_echoues + 1 WHERE id = $1', [c.id]);
    const reste = MAX_ESSAIS - c.essais_echoues - 1;
    return res.status(401).json({ error: reste > 0 ? `Code incorrect (${reste} essai${reste > 1 ? 's' : ''} restant${reste > 1 ? 's' : ''})` : 'Compte bloqué : appelez l’agence pour le débloquer' });
  }
  await q('UPDATE clients SET essais_echoues = 0 WHERE id = $1', [c.id]);
  res.json({ token: signer({ cid: c.id, nom: c.nom, telephone: c.telephone }), client: { nom: c.nom, telephone: c.telephone } });
});

r.use(requireClient);

const SELECT = `SELECT id, 'STYFER-CL-' || lpad(id::text, 5, '0') AS ref, date_demande::text date_demande, branche, type, objet, details, montant_estime,
  date_souhaitee::text date_souhaitee, statut, rdv_le::text rdv_le, rdv_heure, montant_confirme, message_staff, motif_annulation, annule_par,
  paye_le::text paye_le, paiement_operateur, paiement_ref FROM demandes_clients`;

r.get('/demandes', async (req, res) => {
  res.json({ today: today(), client: client(req), demandes: await q(`${SELECT} WHERE client_id = $1 ORDER BY id DESC`, [client(req).cid]) });
});

r.post('/demandes', async (req, res) => {
  const d = z.object({
    branche: z.enum(['IMMOBILIER', 'AUTO', 'ENERGIE', 'SERVICE', 'ONLINE', 'FINANCE']),
    type: z.enum(['VISITE', 'RESERVATION', 'LOCATION', 'ESSAI', 'DEVIS', 'COMMANDE', 'RENDEZ_VOUS']),
    objet: z.string().trim().min(3).max(200), details: z.string().trim().min(3).max(3000),
    montant_estime: z.number().int().min(0).max(1e10).nullable().optional(),
    date_souhaitee: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  }).parse(req.body);
  if (d.date_souhaitee && d.date_souhaitee < today()) return res.status(400).json({ error: 'La date souhaitée est déjà passée' });
  const ouvertes = await one(`SELECT count(*)::int n FROM demandes_clients WHERE client_id = $1 AND statut IN ('NOUVELLE','EN_COURS')`, [client(req).cid]);
  if (ouvertes.n >= 10) return res.status(429).json({ error: 'Vous avez déjà 10 demandes en attente : un conseiller vous répond très vite' });
  const row = await one(`INSERT INTO demandes_clients (client_id, date_demande, branche, type, objet, details, montant_estime, date_souhaitee, maj_le)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$2) RETURNING id, 'STYFER-CL-' || lpad(id::text, 5, '0') AS ref`,
    [client(req).cid, today(), d.branche, d.type, d.objet, d.details, d.montant_estime ?? null, d.date_souhaitee ?? null]);
  await journal('Clients', `Demande client ${row.ref} (${d.branche}) : ${d.objet} · ${client(req).nom}`, 'Espace client');
  res.status(201).json(row);
});

const mienne = (req: Request) => one(`${SELECT} WHERE id = $1 AND client_id = $2`, [req.params.id, client(req).cid]);

r.post('/demandes/:id/annuler', async (req, res) => {
  const d = await mienne(req);
  if (!d) return res.status(404).json({ error: 'Demande introuvable' });
  if (!['NOUVELLE', 'EN_COURS', 'CONFIRMEE'].includes(d.statut) || d.paye_le) return res.status(409).json({ error: 'Cette demande ne peut plus être annulée en ligne : contactez l’agence' });
  const motif = z.string().trim().max(300).optional().parse(req.body?.motif) || 'Annulée par le client';
  await q(`UPDATE demandes_clients SET statut = 'ANNULEE', annule_par = 'CLIENT', motif_annulation = $2, maj_le = $3 WHERE id = $1`, [d.id, motif, today()]);
  await journal('Clients', `${d.ref} annulée par le client`, client(req).nom);
  res.json({ ok: true });
});

/** Paiement Mobile Money SIMULÉ (démo), réservé aux commandes Online confirmées : rien à remettre en main propre. */
r.post('/demandes/:id/payer', async (req, res) => {
  const d = await mienne(req);
  if (!d) return res.status(404).json({ error: 'Demande introuvable' });
  if (d.branche !== 'ONLINE') return res.status(409).json({ error: 'Le règlement de cette demande se fait en agence' });
  if (d.statut !== 'CONFIRMEE' || !d.montant_confirme) return res.status(409).json({ error: 'Attendez la confirmation du montant par un conseiller' });
  if (d.paye_le) return res.status(409).json({ error: 'Déjà payée' });
  const op = z.enum(['MTN', 'AIRTEL']).parse(req.body?.operateur);
  const ref = `${op === 'MTN' ? 'MP' : 'AM'}${today().replace(/-/g, '').slice(2)}.${String(d.id).padStart(4, '0')}.SIM`;
  await q('UPDATE demandes_clients SET paye_le = $2, paiement_operateur = $3, paiement_ref = $4, maj_le = $2 WHERE id = $1', [d.id, today(), op, ref]);
  await journal('Clients', `${d.ref} payée par ${op === 'MTN' ? 'MTN MoMo' : 'Airtel Money'} (simulation) : ${d.montant_confirme} FCFA`, client(req).nom);
  res.json({ ok: true, ref });
});

// ---------- STYFER Finance : demande de prêt et suivi ----------
export const SELECT_PRET = `SELECT p.id, 'STYFER-FIN-' || lpad(p.id::text, 4, '0') AS ref, p.date_demande::text date_demande, p.montant, p.duree, p.taux_mensuel, p.frais_dossier,
  p.mensualite, p.projet, p.activite, p.employeur, p.revenus, p.charges, p.statut, p.suivi_par, p.rdv_le::text rdv_le, p.rdv_heure, p.pieces, p.avis_etude,
  p.decide_par, p.decide_le::text decide_le, p.motif, p.signe_le::text signe_le, p.decaisse_mode, p.annule_par, p.maj_le::text maj_le`;
export const echeancesDe = (ids: number[]) => ids.length ? q(`SELECT pret_id, numero, date_echeance::text date_echeance, montant, capital, interets, paye_le::text paye_le, mode
  FROM echeances_pret WHERE pret_id = ANY($1) ORDER BY pret_id, numero`, [ids]) : Promise.resolve([]);

r.get('/prets', async (req, res) => {
  const prets = await q(`${SELECT_PRET} FROM prets p WHERE p.client_id = $1 ORDER BY p.id DESC`, [client(req).cid]);
  const ech = await echeancesDe(prets.map((p) => p.id));
  res.json({ today: today(), prets: prets.map((p) => ({ ...p, echeances: ech.filter((e) => e.pret_id === p.id) })) });
});

r.post('/prets', async (req, res) => {
  const PRET = await lire('pret');
  const d = z.object({
    montant: z.number().int().min(PRET.min, `Montant minimum : ${PRET.min.toLocaleString('fr-FR')} FCFA`).max(PRET.max, `Montant maximum : ${PRET.max.toLocaleString('fr-FR')} FCFA`), duree: z.number().int().refine((x) => PRET.durees.includes(x), 'Durée non proposée'),
    projet: z.string().trim().min(10, 'Décrivez votre projet en quelques mots').max(1000), activite: z.string().trim().min(2).max(120),
    employeur: z.string().trim().max(120).nullable().optional(), revenus: z.number().int().min(1, 'Indiquez vos revenus mensuels').max(1e9), charges: z.number().int().min(0).max(1e9).default(0),
  }).parse(req.body);
  const ouvert = await one(`SELECT 1 FROM prets WHERE client_id = $1 AND statut IN ('DEMANDE','ETUDE','A_DECIDER','ACCORDE')`, [client(req).cid]);
  if (ouvert) return res.status(409).json({ error: 'Vous avez déjà une demande de prêt en cours : suivez-la dans Mon espace' });
  const m = mensualite(d.montant, d.duree, PRET.tauxMensuel);
  const row = await one(`INSERT INTO prets (client_id, date_demande, montant, duree, taux_mensuel, frais_dossier, mensualite, projet, activite, employeur, revenus, charges, maj_le)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$2) RETURNING id, 'STYFER-FIN-' || lpad(id::text, 4, '0') AS ref`,
    [client(req).cid, today(), d.montant, d.duree, PRET.tauxMensuel, frais(d.montant, PRET.fraisDossier), m, d.projet, d.activite, d.employeur || null, d.revenus, d.charges]);
  await journal('Finance', `Demande de prêt ${row.ref} : ${d.montant.toLocaleString('fr-FR')} FCFA sur ${d.duree} mois · ${client(req).nom}`, 'Espace client');
  res.status(201).json(row);
});

r.post('/prets/:id/annuler', async (req, res) => {
  const p = await one(`SELECT id, statut, 'STYFER-FIN-' || lpad(id::text, 4, '0') AS ref FROM prets WHERE id = $1 AND client_id = $2`, [req.params.id, client(req).cid]);
  if (!p) return res.status(404).json({ error: 'Dossier introuvable' });
  if (!['DEMANDE', 'ETUDE', 'A_DECIDER', 'ACCORDE'].includes(p.statut)) return res.status(409).json({ error: 'Ce dossier ne peut plus être annulé en ligne : contactez l’agence' });
  await q(`UPDATE prets SET statut = 'ANNULE', annule_par = 'CLIENT', motif = 'Annulé par le client', maj_le = $2 WHERE id = $1`, [p.id, today()]);
  await journal('Finance', `${p.ref} annulé par le client`, client(req).nom);
  res.json({ ok: true });
});

// ---------- STYFER Énergie : commandes de carburant au litre ----------
const SELECT_ENERGIE = `SELECT id, 'STYFER-EN-' || lpad(id::text, 4, '0') AS ref, date_commande::text date_commande, carburant_code, carburant_nom,
  litres::float litres, prix_litre, sous_total, mode, frais_livraison, total, adresse, creneau, notes, statut, livreur, mode_paiement,
  paye_le::text paye_le, message_staff, annule_par, motif_annulation FROM commandes_energie`;

r.get('/energie', async (req, res) => {
  res.json({ today: today(), commandes: await q(`${SELECT_ENERGIE} WHERE client_id = $1 ORDER BY id DESC`, [client(req).cid]) });
});

r.post('/energie', async (req, res) => {
  const p = await lire('energie');
  const d = z.object({
    carburant_code: z.string().trim().min(2),
    litres: z.number().min(p.litresMin, `Quantité minimum : ${p.litresMin} L`).max(p.litresMax, `Quantité maximum en ligne : ${p.litresMax} L (utilisez le devis pro au-delà)`),
    mode: z.enum(['LIVRAISON', 'RETRAIT']),
    adresse: z.string().trim().max(250).optional().default(''),
    creneau: z.string().trim().max(80).optional().default(''),
    notes: z.string().trim().max(500).optional().default(''),
  }).parse(req.body);
  if (d.mode === 'LIVRAISON' && d.adresse.length < 3) return res.status(400).json({ error: 'Indiquez votre quartier ou adresse de livraison' });
  const carb = await one('SELECT code, nom, prix_litre, actif FROM energie_carburants WHERE code = $1', [d.carburant_code]);
  if (!carb || !carb.actif) return res.status(400).json({ error: 'Ce carburant n’est pas disponible actuellement' });
  const ouvertes = await one(`SELECT count(*)::int n FROM commandes_energie WHERE client_id = $1 AND statut IN ('NOUVELLE','CONFIRMEE','EN_LIVRAISON','PRETE')`, [client(req).cid]);
  if (ouvertes.n >= 5) return res.status(429).json({ error: 'Vous avez déjà 5 commandes carburant en cours' });

  const { sous_total, frais_livraison, total } = calculerCommande(carb.prix_litre, d.litres, d.mode, p);
  const c = client(req);
  const t = today();
  const row = await one(`INSERT INTO commandes_energie
    (client_id, client_nom, client_tel, date_commande, carburant_code, carburant_nom, litres, prix_litre, sous_total, mode, frais_livraison, total, adresse, creneau, notes, maj_le)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$4)
    RETURNING id, 'STYFER-EN-' || lpad(id::text, 4, '0') AS ref, total`,
    [c.cid, c.nom, c.telephone, t, carb.code, carb.nom, d.litres, carb.prix_litre, sous_total, d.mode, frais_livraison, total, d.adresse || null, d.creneau || null, d.notes || null]);
  await journal('Énergie', `Commande client ${row.ref} : ${d.litres} L de ${carb.nom} (${d.mode === 'LIVRAISON' ? 'livraison' : 'retrait'}, ${total.toLocaleString('fr-FR')} FCFA) · ${c.nom}`, 'Espace client');
  res.status(201).json(row);
});

r.post('/energie/:id/annuler', async (req, res) => {
  const c = await one(`SELECT id, statut, 'STYFER-EN-' || lpad(id::text, 4, '0') AS ref FROM commandes_energie WHERE id = $1 AND client_id = $2`, [req.params.id, client(req).cid]);
  if (!c) return res.status(404).json({ error: 'Commande introuvable' });
  if (!['NOUVELLE', 'CONFIRMEE'].includes(c.statut)) return res.status(409).json({ error: 'Cette commande est déjà en livraison ou clôturée : contactez l’agence' });
  await q(`UPDATE commandes_energie SET statut = 'ANNULEE', annule_par = 'CLIENT', motif_annulation = 'Annulée par le client', maj_le = $2 WHERE id = $1`, [c.id, today()]);
  await journal('Énergie', `${c.ref} annulée par le client`, client(req).nom);
  res.json({ ok: true });
});

export default r;
