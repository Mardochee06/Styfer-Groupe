import express, { Router } from 'express';
import { z } from 'zod';
import { requireRole } from '../auth.js';
import { journal, one, pool, q, today } from '../db.js';
import { scorePondere } from '../scoring.js';

const r = Router();

export const PIECES_DEFAUT: [string, string][] = [
  ['FICHE', 'Fiche individuelle renseignée'], ['IDENTITE', "Pièce d'identité"], ['CV', 'CV / parcours'], ['DIPLOME', 'Diplôme(s) / attestation(s)'],
  ['CONTRAT', 'Contrat ou convention signé(e)'], ['FICHE_POSTE', 'Fiche de poste remise'], ['REGLES', 'Règles internes présentées'], ['SECURITE', 'Consignes de sécurité présentées'],
];

r.get('/', async (req, res) => {
  const { q: search, branche, statut } = req.query as Record<string, string | undefined>;
  const rows = await q(
    `SELECT p.*, e.nom AS encadreur_nom, e.prenom AS encadreur_prenom,
            (SELECT count(*) FILTER (WHERE recu)::int FROM pieces WHERE personne_id = p.id) AS pieces_ok,
            (SELECT count(*)::int FROM pieces WHERE personne_id = p.id) AS pieces_total,
            (SELECT min(date_prevue) FROM echeances WHERE personne_id = p.id AND NOT fait) AS prochaine_echeance,
            s.statut AS sortie_statut, s.date_sortie, $4::text AS today
     FROM personnes p LEFT JOIN personnes e ON e.id = p.encadreur_id LEFT JOIN sorties s ON s.personne_id = p.id
     WHERE ($1::text IS NULL OR (p.nom || ' ' || p.prenom || ' ' || p.ref || ' ' || p.fonction) ILIKE '%' || $1 || '%')
       AND ($2::text IS NULL OR p.branche = $2)
       AND ($3::text IS NULL OR p.statut = $3)
     ORDER BY p.id`,
    [search || null, branche || null, statut || null, today()]);
  res.json(rows.map(({ photo: _p, ...x }) => x)); // la liste n'envoie que la vignette (photo_mini)
});

r.get('/:id', async (req, res) => {
  const id = Number(req.params.id);
  const p = await one(`SELECT p.*, e.nom AS encadreur_nom, e.prenom AS encadreur_prenom FROM personnes p LEFT JOIN personnes e ON e.id = p.encadreur_id WHERE p.id = $1`, [id]);
  if (!p) return res.status(404).json({ error: 'Personne introuvable' });
  const [pieces, presences, absences, echeances, evaluations, decision, documents, mouvements, sortie] = await Promise.all([
    q(`SELECT pc.*, f.nom fichier_nom, f.type fichier_type, f.taille fichier_taille, f.depose_par fichier_par
       FROM pieces pc LEFT JOIN pieces_fichiers f ON f.piece_id = pc.id WHERE pc.personne_id = $1 ORDER BY pc.id`, [id]),
    q(`SELECT statut, count(*)::int n FROM presences WHERE personne_id = $1 AND jour > $2::date - 30 AND jour <= $2::date GROUP BY 1`, [id, today()]),
    q('SELECT * FROM absences WHERE personne_id = $1 ORDER BY date_debut DESC', [id]),
    q('SELECT * FROM echeances WHERE personne_id = $1 ORDER BY date_prevue', [id]),
    q('SELECT * FROM evaluations WHERE personne_id = $1 ORDER BY date_eval', [id]),
    one('SELECT * FROM decisions WHERE personne_id = $1', [id]),
    q('SELECT * FROM documents WHERE personne_id = $1 ORDER BY created_at DESC', [id]),
    q('SELECT * FROM mouvements WHERE personne_id = $1 ORDER BY date DESC, id DESC', [id]),
    one('SELECT * FROM sorties WHERE personne_id = $1', [id]),
  ]);
  res.json({
    ...p, pieces, presences: Object.fromEntries(presences.map((x) => [x.statut, x.n])), absences, echeances,
    evaluations: evaluations.map((e) => ({ ...e, score: scorePondere(e) })), decision, documents, mouvements, sortie, today: today(),
  });
});

const PersonneSchema = z.object({
  nom: z.string().min(1).transform((s) => s.toUpperCase().trim()),
  prenom: z.string().min(1).trim(),
  sexe: z.enum(['F', 'M']).optional(),
  date_naissance: z.string().optional().nullable(),
  telephone: z.string().optional().nullable(),
  email: z.string().optional().nullable(),
  adresse: z.string().optional().nullable(),
  branche: z.enum(['DIRECTION', 'IMMOBILIER', 'AUTO', 'ENERGIE', 'SERVICE']),
  fonction: z.string().min(1),
  statut: z.enum(['Salarié', 'Stagiaire', 'Prestataire']),
  type_contrat: z.enum(['CDI', 'CDD', 'Convention de stage', 'Prestation']),
  date_entree: z.string().min(10),
  date_fin: z.string().optional().nullable(),
  encadreur_id: z.coerce.number().optional().nullable(),
  salaire: z.coerce.number().optional().nullable(),
  etablissement: z.string().optional().nullable(),
  formation: z.string().optional().nullable(),
  situation: z.enum(['En activité', 'Suspendu / absent', 'Sorti']).optional(),
});

r.post('/', requireRole('DRH', 'SECRETARIAT'), async (req, res) => {
  const parsed = PersonneSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Champs invalides', details: parsed.error.issues });
  const d = parsed.data;
  if (req.user.role !== 'DRH') d.salaire = null; // le salaire est saisi par la Direction RH
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows: [{ n }] } = await client.query("SELECT coalesce(max(substring(ref from '\\d+$')::int), 0) + 1 AS n FROM personnes");
    const ref = `STYFER-RH-DIP-${String(n).padStart(4, '0')}`;
    const { rows: [p] } = await client.query(
      `INSERT INTO personnes (ref, nom, prenom, sexe, date_naissance, telephone, email, adresse, branche, fonction, statut, type_contrat, date_entree, date_fin, encadreur_id, salaire, etablissement, formation)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18) RETURNING *`,
      [ref, d.nom, d.prenom, d.sexe ?? null, d.date_naissance || null, d.telephone || null, d.email || null, d.adresse || null, d.branche, d.fonction, d.statut,
        d.type_contrat, d.date_entree, d.date_fin || null, d.encadreur_id || null, d.salaire || null, d.etablissement || null, d.formation || null]);
    for (const [code, lib] of PIECES_DEFAUT) {
      await client.query('INSERT INTO pieces (personne_id, code, libelle, recu) VALUES ($1,$2,$3,$4)', [p.id, code, lib, code === 'FICHE']);
    }
    // Échéances créées automatiquement dès l'ouverture du dossier (fiche 7)
    if (d.date_fin) {
      await client.query('INSERT INTO echeances (personne_id, nature, date_prevue, action, responsable) VALUES ($1,$2,$3,$4,$5)',
        [p.id, d.statut === 'Stagiaire' ? 'Fin de stage' : 'Fin de contrat', d.date_fin, d.statut === 'Stagiaire' ? "Remettre l'attestation de stage" : 'Décider du renouvellement', 'Direction RH']);
    }
    // Salarié recruté : parcours d'intégration ouvert d'office (contrôle avant arrivée + premier mois)
    if (d.statut === 'Salarié') {
      const resp = d.encadreur_id ? (await client.query("SELECT prenom || ' ' || nom AS n FROM personnes WHERE id = $1", [d.encadreur_id])).rows[0]?.n : null;
      await client.query('INSERT INTO integrations (personne_id, date_prise_fonction, responsable_accueil, controle) VALUES ($1,$2,$3,$4)',
        [p.id, d.date_entree, resp ?? null, JSON.stringify({ dossier: true })]);
    }
    await client.query('COMMIT');
    await journal('Dossiers', `Dossier ouvert : ${d.prenom} ${d.nom} (${ref})`, req.user.nom);
    res.status(201).json(p);
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
});

/** Photo de la personne : image JPEG/PNG/WebP réduite par le navigateur (data URL), ou null pour la retirer. */
export const photoSchema = z.string().max(200_000, 'Photo trop lourde').regex(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/, 'Image invalide').nullable();
export const miniSchema = z.string().max(20_000, 'Vignette trop lourde').regex(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/, 'Image invalide');
r.put('/:id/photo', requireRole('DRH', 'SECRETARIAT'), async (req, res) => {
  const photo = photoSchema.parse(req.body?.photo);
  const mini = photo ? miniSchema.parse(req.body?.mini) : null;
  const p = await one('UPDATE personnes SET photo = $2, photo_mini = $3 WHERE id = $1 RETURNING prenom, nom', [req.params.id, photo, mini]);
  if (!p) return res.status(404).json({ error: 'Personne introuvable' });
  await journal('Dossiers', `Photo ${photo ? 'ajoutée' : 'retirée'} : ${p.prenom} ${p.nom}`, req.user.nom);
  res.json({ photo });
});

r.patch('/:id', requireRole('DRH', 'SECRETARIAT'), async (req, res) => {
  const parsed = PersonneSchema.partial().safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Champs invalides', details: parsed.error.issues });
  // Le Secrétariat ne voit pas les salaires : il ne peut donc pas les modifier
  const entries = Object.entries(parsed.data).filter(([k, v]) => v !== undefined && !(k === 'salaire' && req.user.role !== 'DRH'));
  if (!entries.length) return res.json(await one('SELECT * FROM personnes WHERE id = $1', [req.params.id]));
  const sets = entries.map(([k], i) => `${k} = $${i + 2}`).join(', ');
  const p = await one(`UPDATE personnes SET ${sets} WHERE id = $1 RETURNING *`, [req.params.id, ...entries.map(([, v]) => (v === '' ? null : v))]);
  if (!p) return res.status(404).json({ error: 'Personne introuvable' });
  await journal('Dossiers', `Fiche modifiée : ${p.prenom} ${p.nom} (${p.ref})`, req.user.nom);
  res.json(p);
});

/** Suppression définitive d'un dossier créé par erreur (Direction RH uniquement). Pour un départ réel, utiliser la sortie du personnel. */
r.delete('/:id', requireRole('DRH'), async (req, res) => {
  const id = Number(req.params.id);
  const p = await one('SELECT id, ref, nom, prenom FROM personnes WHERE id = $1', [id]);
  if (!p) return res.status(404).json({ error: 'Personne introuvable' });
  const compte = await one(`SELECT email FROM utilisateurs WHERE personne_id = $1 AND actif`, [id]);
  if (compte) {
    return res.status(409).json({ error: `Un compte Personnel STYFER actif (${compte.email}) est rattaché à cette fiche : demandez d’abord au Service informatique de le désactiver ou le supprimer.` });
  }
  const cx = await pool.connect();
  try {
    await cx.query('BEGIN');
    await cx.query('UPDATE personnes SET encadreur_id = NULL WHERE encadreur_id = $1', [id]);
    await cx.query('DELETE FROM personnes WHERE id = $1', [id]);
    await cx.query('COMMIT');
  } catch (e) {
    await cx.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    cx.release();
  }
  await journal('Dossiers', `Dossier supprimé (erreur de saisie) : ${p.prenom} ${p.nom} (${p.ref})`, req.user.nom);
  res.json({ ok: true });
});

r.patch('/pieces/:pieceId', requireRole('DRH', 'SECRETARIAT'), async (req, res) => {
  const recu = Boolean(req.body?.recu);
  const piece = await one('UPDATE pieces SET recu = $2, date_verif = CASE WHEN $2 THEN $3::date ELSE NULL END WHERE id = $1 RETURNING *', [req.params.pieceId, recu, today()]);
  res.json(piece);
});

// ---------- Pièces justificatives numérisées ----------
const TYPES_PIECE = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
const MAX_PIECE = 4 * 1024 * 1024;

/** Dépôt (ou remplacement) du scan d'une pièce : corps binaire, nom du fichier dans l'en-tête X-Nom-Fichier. La pièce passe en « reçue ». */
r.put('/pieces/:pieceId/fichier', requireRole('DRH', 'SECRETARIAT'), express.raw({ type: () => true, limit: MAX_PIECE }), async (req, res) => {
  const type = String(req.headers['content-type'] || '').split(';')[0];
  if (!TYPES_PIECE.includes(type)) return res.status(400).json({ error: 'Format accepté : PDF, JPEG, PNG ou WebP' });
  const buf = req.body as Buffer;
  if (!Buffer.isBuffer(buf) || !buf.length) return res.status(400).json({ error: 'Fichier vide' });
  const nom = decodeURIComponent(String(req.headers['x-nom-fichier'] || 'piece')).slice(0, 150);
  const pc = await one('SELECT pc.*, p.nom, p.prenom, p.situation FROM pieces pc JOIN personnes p ON p.id = pc.personne_id WHERE pc.id = $1', [req.params.pieceId]);
  if (!pc) return res.status(404).json({ error: 'Pièce introuvable' });
  if (pc.situation === 'Sorti') return res.status(409).json({ error: 'Dossier clos : il ne peut plus être modifié' });
  await q(`INSERT INTO pieces_fichiers (piece_id, nom, type, taille, contenu, depose_par) VALUES ($1,$2,$3,$4,$5,$6)
           ON CONFLICT (piece_id) DO UPDATE SET nom = $2, type = $3, taille = $4, contenu = $5, depose_par = $6, created_at = now()`,
    [pc.id, nom, type, buf.length, buf, req.user.nom]);
  await q('UPDATE pieces SET recu = true, date_verif = $2 WHERE id = $1', [pc.id, today()]);
  await journal('Dossiers', `Pièce numérisée : ${pc.libelle} (${pc.prenom} ${pc.nom})`, req.user.nom);
  res.json({ ok: true });
});

/** Consultation du scan (tous les rôles). */
r.get('/pieces/:pieceId/fichier', async (req, res) => {
  const f = await one('SELECT nom, type, contenu FROM pieces_fichiers WHERE piece_id = $1', [req.params.pieceId]);
  if (!f) return res.status(404).json({ error: 'Aucun fichier pour cette pièce' });
  res.setHeader('Content-Type', f.type);
  res.setHeader('Content-Disposition', `inline; filename*=UTF-8''${encodeURIComponent(f.nom)}`);
  res.setHeader('Cache-Control', 'private, no-store');
  res.send(f.contenu);
});

/** Retrait du scan : la pièce redevient manquante. */
r.delete('/pieces/:pieceId/fichier', requireRole('DRH', 'SECRETARIAT'), async (req, res) => {
  const pc = await one('SELECT pc.libelle, p.nom, p.prenom, p.situation FROM pieces pc JOIN personnes p ON p.id = pc.personne_id WHERE pc.id = $1', [req.params.pieceId]);
  if (!pc) return res.status(404).json({ error: 'Pièce introuvable' });
  if (pc.situation === 'Sorti') return res.status(409).json({ error: 'Dossier clos : il ne peut plus être modifié' });
  await q('DELETE FROM pieces_fichiers WHERE piece_id = $1', [req.params.pieceId]);
  await q('UPDATE pieces SET recu = false, date_verif = NULL WHERE id = $1', [req.params.pieceId]);
  await journal('Dossiers', `Scan retiré : ${pc.libelle} (${pc.prenom} ${pc.nom})`, req.user.nom);
  res.json({ ok: true });
});

// ---------- Fiche 9 : mouvements et changements ----------
const BRANCHE_LABEL: Record<string, string> = { DIRECTION: 'Direction / Admin', IMMOBILIER: 'STYFER Immobilier', AUTO: 'STYFER Auto', ENERGIE: 'STYFER Énergie', SERVICE: 'STYFER Service' };
const Mouvement = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  type: z.enum(['CHANGEMENT_POSTE', 'AFFECTATION', 'AUTRE']),
  fonction: z.string().trim().optional(), branche: z.enum(['DIRECTION', 'IMMOBILIER', 'AUTO', 'ENERGIE', 'SERVICE']).optional(),
  nouvelle: z.string().trim().optional(), justificatif: z.string().trim().optional(),
});

/** Un changement de poste ou d'affectation met aussi à jour le dossier ; l'ancienne situation est conservée. */
r.post('/:id/mouvements', requireRole('DRH'), async (req, res) => {
  const d = Mouvement.parse(req.body);
  const p = await one('SELECT * FROM personnes WHERE id = $1', [req.params.id]);
  if (!p) return res.status(404).json({ error: 'Personne introuvable' });
  if (await one(`SELECT 1 FROM sorties WHERE personne_id = $1 AND statut = 'CLOTURE'`, [p.id])) return res.status(409).json({ error: 'Dossier clôturé' });
  let ancienne = d.type === 'AFFECTATION' ? BRANCHE_LABEL[p.branche] : p.fonction;
  let nouvelle = d.nouvelle || '';
  if (d.type === 'CHANGEMENT_POSTE') {
    if (!d.fonction) return res.status(400).json({ error: 'Indiquez le nouveau poste' });
    await q('UPDATE personnes SET fonction = $2 WHERE id = $1', [p.id, d.fonction]);
    nouvelle = d.fonction;
  } else if (d.type === 'AFFECTATION') {
    if (!d.branche) return res.status(400).json({ error: 'Indiquez la nouvelle branche' });
    await q('UPDATE personnes SET branche = $2 WHERE id = $1', [p.id, d.branche]);
    nouvelle = BRANCHE_LABEL[d.branche];
  } else {
    if (!nouvelle) return res.status(400).json({ error: 'Décrivez le changement' });
    ancienne = d.nouvelle ? ancienne : '';
  }
  const row = await one(`INSERT INTO mouvements (personne_id, date, type, ancienne, nouvelle, justificatif, auteur) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
    [p.id, d.date, d.type, ancienne || null, nouvelle, d.justificatif || null, req.user.nom]);
  await journal('Dossiers', `${d.type === 'CHANGEMENT_POSTE' ? 'Changement de poste' : d.type === 'AFFECTATION' ? 'Nouvelle affectation' : 'Mouvement'} : ${p.prenom} ${p.nom} (${nouvelle})`, req.user.nom);
  res.status(201).json(row);
});

// ---------- Fiches 9 et 10 : sortie et clôture du dossier ----------
export const CONTROLE_FINAL = [
  ['rubriques', 'Les rubriques utiles sont complétées'],
  ['pieces', 'Les pièces nécessaires sont présentes'],
  ['concordance', 'Les dates et documents concordent'],
  ['echeances', 'Les échéances sont inscrites au suivi RH'],
  ['registre', 'Le registre des effectifs est mis à jour'],
  ['classe', 'Le dossier est classé et sécurisé'],
] as const;
const Sortie = z.object({
  date_sortie: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), motif: z.string().trim().min(3),
  entretien_fin: z.boolean().optional(), documents_remis: z.string().trim().optional().nullable(),
  materiel_restitue: z.boolean().optional(), archive: z.string().trim().optional().nullable(),
  controle: z.record(z.string(), z.boolean()).optional(), observations: z.string().trim().optional().nullable(),
});

/** Prépare ou met à jour la sortie ; à la date effective, la personne passe « Sorti » au registre. */
r.put('/:id/sortie', requireRole('DRH', 'SECRETARIAT'), async (req, res) => {
  const d = Sortie.parse(req.body);
  const p = await one('SELECT * FROM personnes WHERE id = $1', [req.params.id]);
  if (!p) return res.status(404).json({ error: 'Personne introuvable' });
  const ex = await one('SELECT * FROM sorties WHERE personne_id = $1', [p.id]);
  if (ex?.statut === 'CLOTURE') return res.status(409).json({ error: 'Dossier clôturé : il ne peut plus être modifié' });
  if (!ex && req.user.role !== 'DRH') return res.status(403).json({ error: 'La sortie est préparée par la Direction RH' });
  const row = await one(
    `INSERT INTO sorties (personne_id, date_sortie, motif, entretien_fin, documents_remis, materiel_restitue, archive, controle, observations, prepare_par)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
     ON CONFLICT (personne_id) DO UPDATE SET date_sortie = $2, motif = $3, entretien_fin = $4, documents_remis = $5, materiel_restitue = $6, archive = $7, controle = $8, observations = $9
     RETURNING *`,
    [p.id, d.date_sortie, d.motif, d.entretien_fin ?? false, d.documents_remis || null, d.materiel_restitue ?? false, d.archive || null, JSON.stringify(d.controle ?? {}), d.observations || null, req.user.nom]);
  const date = d.date_sortie;
  if (date <= today()) await q(`UPDATE personnes SET situation = 'Sorti', date_fin = $2 WHERE id = $1`, [p.id, date]);
  else if (p.situation === 'Sorti') await q(`UPDATE personnes SET situation = 'En activité' WHERE id = $1`, [p.id]);
  const fonction = `${p.fonction} (${p.type_contrat})`;
  const mv = await one(`SELECT id FROM mouvements WHERE personne_id = $1 AND type = 'SORTIE'`, [p.id]);
  if (mv) await q('UPDATE mouvements SET date = $2, nouvelle = $3 WHERE id = $1', [mv.id, date, d.motif]);
  else await q(`INSERT INTO mouvements (personne_id, date, type, ancienne, nouvelle, auteur) VALUES ($1,$2,'SORTIE',$3,$4,$5)`, [p.id, date, fonction, d.motif, req.user.nom]);
  if (!ex) await journal('Dossiers', `Sortie préparée : ${p.prenom} ${p.nom}, le ${date.split('-').reverse().join('/')} (${d.motif})`, req.user.nom);
  res.json(row);
});

/** Clôture (vérification RH) : restitutions faites, documents remis, archivage et contrôle final complets. */
r.post('/:id/sortie/cloturer', requireRole('DRH'), async (req, res) => {
  const s = await one('SELECT s.*, p.nom, p.prenom FROM sorties s JOIN personnes p ON p.id = s.personne_id WHERE s.personne_id = $1', [req.params.id]);
  if (!s) return res.status(404).json({ error: 'Aucune sortie préparée' });
  if (s.statut === 'CLOTURE') return res.status(409).json({ error: 'Dossier déjà clôturé' });
  const manque: string[] = [];
  if (s.date_sortie > today()) manque.push('date de sortie non atteinte');
  if (!s.documents_remis?.trim()) manque.push('documents de fin remis');
  if (!s.materiel_restitue) manque.push('matériel et accès restitués');
  if (!s.archive?.trim()) manque.push("emplacement d'archivage");
  const ctl = CONTROLE_FINAL.filter(([k]) => !s.controle?.[k]).length;
  if (ctl) manque.push(`contrôle final (${ctl} point${ctl > 1 ? 's' : ''})`);
  if (manque.length) return res.status(409).json({ error: `Clôture impossible : ${manque.join(', ')}` });
  const row = await one(`UPDATE sorties SET statut = 'CLOTURE', cloture_par = $2, cloture_le = $3 WHERE personne_id = $1 RETURNING *`, [s.personne_id, req.user.nom, today()]);
  await q('UPDATE echeances SET fait = true WHERE personne_id = $1 AND NOT fait', [s.personne_id]);
  await journal('Dossiers', `Dossier clôturé et archivé : ${s.prenom} ${s.nom}`, req.user.nom);
  res.json(row);
});

export default r;
