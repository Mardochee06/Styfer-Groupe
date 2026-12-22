/**
 * Espace du personnel (rôle EMPLOYE) : chaque collaborateur ne voit que sa propre fiche et ses propres démarches.
 *  - consultation : dossier, pièces, présences du mois, congés et absences, formations, entretiens, parcours, documents, échéances ;
 *  - démarches : demande de congé ou d'absence (circuit habituel des absences), demande interne (circuit 3.7),
 *    prise de connaissance d'un compte rendu d'entretien, signalement d'une erreur sur sa fiche.
 * Les décisions restent celles de la Direction RH et des directions : rien n'est validé automatiquement.
 */
import express, { Router, type Request } from 'express';
import { z } from 'zod';
import { requireRole } from '../auth.js';
import { journal, one, q, today } from '../db.js';
import { miniSchema, photoSchema } from './personnes.js';

const r = Router();
r.use(requireRole('EMPLOYE'));
const jour = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date invalide');

/** Fiche rattachée au compte connecté. */
async function maFiche(req: Request) {
  const u = await one('SELECT personne_id FROM utilisateurs WHERE id = $1', [req.user.id]);
  if (!u?.personne_id) return null;
  return one(`SELECT p.id, p.ref, p.nom, p.prenom, p.sexe, p.date_naissance::text date_naissance, p.telephone, p.email, p.adresse, p.branche, p.fonction, p.statut,
      p.type_contrat, p.date_entree::text date_entree, p.date_fin::text date_fin, p.salaire, p.situation, p.photo, e.prenom || ' ' || e.nom AS responsable
    FROM personnes p LEFT JOIN personnes e ON e.id = p.encadreur_id WHERE p.id = $1`, [u.personne_id]);
}

r.get('/', async (req, res) => {
  const p = await maFiche(req);
  if (!p) return res.status(409).json({ error: 'Votre compte n’est pas encore rattaché à votre fiche : contactez le service informatique' });
  const t = today();
  const [pieces, presences, absences, demandes, formations, entretiens, mouvements, documents, echeances] = await Promise.all([
    q('SELECT libelle, recu FROM pieces WHERE personne_id = $1 ORDER BY id', [p.id]),
    q(`SELECT jour::text jour, statut, heure_arrivee::text heure_arrivee, heure_depart::text heure_depart FROM presences
       WHERE personne_id = $1 AND jour > $2::date - 62 AND jour <= $2 ORDER BY jour DESC`, [p.id, t]),
    q(`SELECT id, type, date_debut::text date_debut, date_fin::text date_fin, motif, statut, (date_fin - date_debut + 1) jours FROM absences WHERE personne_id = $1 ORDER BY date_debut DESC`, [p.id]),
    q(`SELECT id, 'STYFER-RH-DI-' || lpad(id::text, 4, '0') ref, date_demande::text date_demande, categorie, objet, statut, decision, decision_motif FROM demandes_internes
       WHERE personne_id = $1 ORDER BY id DESC`, [p.id]),
    q(`SELECT f.intitule, f.date_debut::text date_debut, f.duree, f.statut, fp.present, fp.objectifs FROM formation_participants fp JOIN formations f ON f.id = fp.formation_id
       WHERE fp.personne_id = $1 ORDER BY f.date_debut DESC`, [p.id]),
    q(`SELECT id, type, periode, date_entretien::text date_entretien, evaluateur, statut, reussites, difficultes, besoins_formation, objectifs, prochain_point::text prochain_point,
       connaissance_le::text connaissance_le, commentaire_collab FROM entretiens WHERE personne_id = $1 ORDER BY date_entretien DESC`, [p.id]),
    q(`SELECT date::text date, type, ancienne, nouvelle FROM mouvements WHERE personne_id = $1 ORDER BY date DESC`, [p.id]),
    q(`SELECT ref, modele, created_at FROM documents WHERE personne_id = $1 ORDER BY created_at DESC`, [p.id]),
    q(`SELECT nature, date_prevue::text date_prevue FROM echeances WHERE personne_id = $1 AND NOT fait AND date_prevue >= $2 ORDER BY date_prevue LIMIT 5`, [p.id, t]),
  ]);
  // Comptes rendus encore en préparation : seuls la date et l'évaluateur sont visibles
  const ent = entretiens.map((e) => (e.statut === 'PLANIFIE' ? { id: e.id, type: e.type, periode: e.periode, date_entretien: e.date_entretien, evaluateur: e.evaluateur, statut: e.statut } : e));
  const conges = absences.filter((a) => a.type === 'Congé' && a.statut === 'VALIDEE' && a.date_debut.slice(0, 4) === t.slice(0, 4)).reduce((s, a) => s + a.jours, 0);
  res.json({ today: t, personne: p, pieces, presences, absences, demandes, formations, entretiens: ent, mouvements, documents, echeances, congesPris: conges });
});

r.post('/absences', async (req, res) => {
  const p = await maFiche(req);
  if (!p) return res.status(409).json({ error: 'Compte non rattaché à une fiche' });
  const d = z.object({ type: z.enum(['Congé', 'Absence justifiée', 'Maladie', 'Autorisation']), date_debut: jour, date_fin: jour, motif: z.string().trim().min(3, 'Précisez le motif').max(500) }).parse(req.body);
  if (d.date_fin < d.date_debut) return res.status(400).json({ error: 'La date de fin précède la date de début' });
  if (await one(`SELECT 1 FROM absences WHERE personne_id = $1 AND statut NOT IN ('REFUSEE') AND date_debut <= $3 AND date_fin >= $2`, [p.id, d.date_debut, d.date_fin]))
    return res.status(409).json({ error: 'Une demande couvre déjà tout ou partie de ces dates' });
  const hist = [{ etape: 'SOUMISE', par: `${p.prenom} ${p.nom}`, date: today(), note: 'Demandée par le collaborateur depuis son espace' }];
  await q(`INSERT INTO absences (personne_id, type, date_debut, date_fin, motif, justificatif, impact_finances, historique, created_at) VALUES ($1,$2,$3,$4,$5,false,false,$6,$7::date + now()::time)`,
    [p.id, d.type, d.date_debut, d.date_fin, d.motif, JSON.stringify(hist), today()]);
  await journal('Absences', `${d.type} demandé(e) par ${p.prenom} ${p.nom} depuis son espace`, `${p.prenom} ${p.nom}`);
  res.status(201).json({ ok: true });
});

r.post('/demandes', async (req, res) => {
  const p = await maFiche(req);
  if (!p) return res.status(409).json({ error: 'Compte non rattaché à une fiche' });
  const d = z.object({
    categorie: z.enum(['ATTESTATION', 'MATERIEL', 'AVANCE', 'HORAIRES', 'MUTATION', 'FORMATION', 'AUTRE']),
    objet: z.string().trim().min(5, 'Précisez l’objet de la demande').max(200), motif: z.string().trim().min(10, 'Expliquez votre demande en quelques mots').max(4000),
  }).parse(req.body);
  const row = await one(`INSERT INTO demandes_internes (date_demande, service, demandeur, personne_id, categorie, objet, motif, saisi_par) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
    RETURNING 'STYFER-RH-DI-' || lpad(id::text, 4, '0') ref`, [today(), p.branche, `${p.prenom} ${p.nom}, ${p.fonction}`, p.id, d.categorie, d.objet, d.motif, `${p.prenom} ${p.nom} (espace personnel)`]);
  await journal('Demandes', `Demande interne déposée par ${p.prenom} ${p.nom} : ${d.objet}`, `${p.prenom} ${p.nom}`);
  res.status(201).json(row);
});

/** Prise de connaissance du compte rendu d'entretien (ne vaut pas accord), avec commentaire éventuel. */
r.post('/entretiens/:id/connaissance', async (req, res) => {
  const p = await maFiche(req);
  const e = p && await one('SELECT id, statut FROM entretiens WHERE id = $1 AND personne_id = $2', [req.params.id, p.id]);
  if (!e) return res.status(404).json({ error: 'Entretien introuvable' });
  if (e.statut !== 'REALISE') return res.status(409).json({ error: 'Ce compte rendu n’attend pas votre prise de connaissance' });
  const commentaire = z.string().trim().max(2000).optional().parse(req.body?.commentaire);
  await q(`UPDATE entretiens SET statut = 'SIGNE', connaissance_le = $2, commentaire_collab = $3 WHERE id = $1`, [e.id, today(), commentaire || null]);
  await journal('Entretiens', `Compte rendu lu et signé par ${p.prenom} ${p.nom}`, `${p.prenom} ${p.nom}`);
  res.json({ ok: true });
});

/** Signaler une erreur sur sa fiche : transmis à la RH sous forme de demande interne, rien n'est modifié directement. */
r.post('/correction', async (req, res) => {
  const p = await maFiche(req);
  if (!p) return res.status(409).json({ error: 'Compte non rattaché à une fiche' });
  const texte = z.string().trim().min(5, 'Décrivez la correction à apporter').max(1000).parse(req.body?.texte);
  await q(`INSERT INTO demandes_internes (date_demande, service, demandeur, personne_id, categorie, objet, motif, saisi_par) VALUES ($1,$2,$3,$4,'AUTRE','Correction de ma fiche du personnel',$5,$6)`,
    [today(), p.branche, `${p.prenom} ${p.nom}, ${p.fonction}`, p.id, texte, `${p.prenom} ${p.nom} (espace personnel)`]);
  await journal('Demandes', `Correction de fiche signalée par ${p.prenom} ${p.nom}`, `${p.prenom} ${p.nom}`);
  res.status(201).json({ ok: true });
});

/** Sa propre photo (visible sur sa fiche du personnel). */
r.put('/photo', async (req, res) => {
  const p = await maFiche(req);
  if (!p) return res.status(409).json({ error: 'Compte non rattaché à une fiche' });
  const photo = photoSchema.parse(req.body?.photo);
  const mini = photo ? miniSchema.parse(req.body?.mini) : null;
  await q('UPDATE personnes SET photo = $2, photo_mini = $3 WHERE id = $1', [p.id, photo, mini]);
  await journal('Dossiers', `Photo mise à jour par ${p.prenom} ${p.nom}`, `${p.prenom} ${p.nom}`);
  res.json({ photo });
});

// ---------- Rapports journaliers de fin de journée (EMPLOYE) ----------
const TYPES_PIECE = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
const MAX_PIECE = 4 * 1024 * 1024;

r.get('/rapports', async (req, res) => {
  const p = await maFiche(req);
  if (!p) return res.status(409).json({ error: 'Compte non rattaché à une fiche' });
  const rapports = await q(`SELECT id, jour::text jour, activites, difficultes, priorites_demain, piece_nom, piece_type,
      (piece_contenu IS NOT NULL) AS has_piece, statut, commentaire_direction, vise_par, vise_le::text vise_le, soumis_le, maj_le
    FROM rapports_journaliers WHERE personne_id = $1 ORDER BY jour DESC LIMIT 60`, [p.id]);
  res.json({ today: today(), rapports });
});

r.post('/rapports', async (req, res) => {
  const p = await maFiche(req);
  if (!p) return res.status(409).json({ error: 'Compte non rattaché à une fiche' });
  const d = z.object({
    jour: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date invalide').default(today()),
    activites: z.string().trim().min(5, 'Décrivez les activités réalisées').max(4000),
    difficultes: z.string().trim().max(2000).optional().default(''),
    priorites_demain: z.string().trim().max(2000).optional().default(''),
  }).parse(req.body);
  const exist = await one('SELECT id, statut FROM rapports_journaliers WHERE personne_id = $1 AND jour = $2', [p.id, d.jour]);
  if (exist?.statut === 'VISE') return res.status(409).json({ error: 'Ce rapport est déjà visé par la direction et ne peut plus être modifié' });

  const row = await one(`INSERT INTO rapports_journaliers (personne_id, jour, activites, difficultes, priorites_demain, statut, soumis_le, maj_le)
    VALUES ($1,$2,$3,$4,$5,'SOUMIS',now(),now())
    ON CONFLICT (personne_id, jour) DO UPDATE SET activites = EXCLUDED.activites, difficultes = EXCLUDED.difficultes,
      priorites_demain = EXCLUDED.priorites_demain, statut = 'SOUMIS', maj_le = now()
    RETURNING id, jour::text jour`, [p.id, d.jour, d.activites, d.difficultes || null, d.priorites_demain || null]);

  const jj = d.jour.split('-').reverse().join('/');
  await journal('Rapports', `Rapport du ${jj} soumis par ${p.prenom} ${p.nom}`, `${p.prenom} ${p.nom}`);

  // Notifie automatiquement la DRH et le Secrétariat (assistant)
  const dests = await q(`SELECT id FROM utilisateurs WHERE actif AND role IN ('DRH','SECRETARIAT') AND id <> $1`, [req.user.id]);
  const extrait = d.activites.length > 160 ? d.activites.slice(0, 160) + '…' : d.activites;
  for (const u of dests) {
    await q(`INSERT INTO notifications_internes (expediteur_id, destinataire_id, objet, message, priorite) VALUES ($1,$2,$3,$4,'NORMALE')`,
      [req.user.id, u.id, `Rapport du ${jj} · ${p.prenom} ${p.nom}`, `${extrait}\n(Consultable dans « Rapports journaliers »)`]);
  }
  res.status(201).json(row);
});

r.put('/rapports/:id/piece', express.raw({ type: () => true, limit: MAX_PIECE }), async (req, res) => {
  const p = await maFiche(req);
  if (!p) return res.status(409).json({ error: 'Compte non rattaché à une fiche' });
  const cur = await one('SELECT id, statut FROM rapports_journaliers WHERE id = $1 AND personne_id = $2', [req.params.id, p.id]);
  if (!cur) return res.status(404).json({ error: 'Rapport introuvable' });
  if (cur.statut === 'VISE') return res.status(409).json({ error: 'Rapport déjà visé : modification impossible' });
  const type = String(req.headers['content-type'] || '').split(';')[0];
  if (!TYPES_PIECE.includes(type)) return res.status(400).json({ error: 'Format accepté : PDF, JPEG, PNG ou WebP' });
  const buf = req.body as Buffer;
  if (!Buffer.isBuffer(buf) || !buf.length) return res.status(400).json({ error: 'Fichier vide' });
  const nom = decodeURIComponent(String(req.headers['x-nom-fichier'] || 'piece')).slice(0, 150);
  await q('UPDATE rapports_journaliers SET piece_nom = $2, piece_type = $3, piece_contenu = $4, maj_le = now() WHERE id = $1', [cur.id, nom, type, buf]);
  res.json({ ok: true });
});

r.get('/rapports/:id/piece', async (req, res) => {
  const p = await maFiche(req);
  if (!p) return res.status(409).json({ error: 'Compte non rattaché à une fiche' });
  const f = await one('SELECT piece_nom, piece_type, piece_contenu FROM rapports_journaliers WHERE id = $1 AND personne_id = $2', [req.params.id, p.id]);
  if (!f?.piece_contenu) return res.status(404).json({ error: 'Aucune pièce jointe' });
  res.setHeader('Content-Type', f.piece_type || 'application/octet-stream');
  res.setHeader('Content-Disposition', `inline; filename*=UTF-8''${encodeURIComponent(f.piece_nom || 'piece')}`);
  res.setHeader('Cache-Control', 'private, no-store');
  res.send(f.piece_contenu);
});

r.delete('/rapports/:id/piece', async (req, res) => {
  const p = await maFiche(req);
  if (!p) return res.status(409).json({ error: 'Compte non rattaché à une fiche' });
  const cur = await one('SELECT id, statut FROM rapports_journaliers WHERE id = $1 AND personne_id = $2', [req.params.id, p.id]);
  if (!cur) return res.status(404).json({ error: 'Rapport introuvable' });
  if (cur.statut === 'VISE') return res.status(409).json({ error: 'Rapport déjà visé' });
  await q('UPDATE rapports_journaliers SET piece_nom = NULL, piece_type = NULL, piece_contenu = NULL, maj_le = now() WHERE id = $1', [cur.id]);
  res.json({ ok: true });
});

export default r;
