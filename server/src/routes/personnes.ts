import { Router } from 'express';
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
            (SELECT min(date_prevue) FROM echeances WHERE personne_id = p.id AND NOT fait) AS prochaine_echeance
     FROM personnes p LEFT JOIN personnes e ON e.id = p.encadreur_id
     WHERE ($1::text IS NULL OR (p.nom || ' ' || p.prenom || ' ' || p.ref || ' ' || p.fonction) ILIKE '%' || $1 || '%')
       AND ($2::text IS NULL OR p.branche = $2)
       AND ($3::text IS NULL OR p.statut = $3)
     ORDER BY p.id`,
    [search || null, branche || null, statut || null]);
  res.json(rows);
});

r.get('/:id', async (req, res) => {
  const id = Number(req.params.id);
  const p = await one(`SELECT p.*, e.nom AS encadreur_nom, e.prenom AS encadreur_prenom FROM personnes p LEFT JOIN personnes e ON e.id = p.encadreur_id WHERE p.id = $1`, [id]);
  if (!p) return res.status(404).json({ error: 'Personne introuvable' });
  const [pieces, presences, absences, echeances, evaluations, decision, documents] = await Promise.all([
    q('SELECT * FROM pieces WHERE personne_id = $1 ORDER BY id', [id]),
    q(`SELECT statut, count(*)::int n FROM presences WHERE personne_id = $1 AND jour > $2::date - 30 AND jour <= $2::date GROUP BY 1`, [id, today()]),
    q('SELECT * FROM absences WHERE personne_id = $1 ORDER BY date_debut DESC', [id]),
    q('SELECT * FROM echeances WHERE personne_id = $1 ORDER BY date_prevue', [id]),
    q('SELECT * FROM evaluations WHERE personne_id = $1 ORDER BY date_eval', [id]),
    one('SELECT * FROM decisions WHERE personne_id = $1', [id]),
    q('SELECT * FROM documents WHERE personne_id = $1 ORDER BY created_at DESC', [id]),
  ]);
  res.json({
    ...p, pieces, presences: Object.fromEntries(presences.map((x) => [x.statut, x.n])), absences, echeances,
    evaluations: evaluations.map((e) => ({ ...e, score: scorePondere(e) })), decision, documents,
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

r.patch('/:id', requireRole('DRH', 'SECRETARIAT'), async (req, res) => {
  const parsed = PersonneSchema.partial().safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Champs invalides', details: parsed.error.issues });
  const entries = Object.entries(parsed.data).filter(([, v]) => v !== undefined);
  if (!entries.length) return res.json(await one('SELECT * FROM personnes WHERE id = $1', [req.params.id]));
  const sets = entries.map(([k], i) => `${k} = $${i + 2}`).join(', ');
  const p = await one(`UPDATE personnes SET ${sets} WHERE id = $1 RETURNING *`, [req.params.id, ...entries.map(([, v]) => (v === '' ? null : v))]);
  res.json(p);
});

r.patch('/pieces/:pieceId', requireRole('DRH', 'SECRETARIAT'), async (req, res) => {
  const recu = Boolean(req.body?.recu);
  const piece = await one('UPDATE pieces SET recu = $2, date_verif = CASE WHEN $2 THEN $3::date ELSE NULL END WHERE id = $1 RETURNING *', [req.params.pieceId, recu, today()]);
  res.json(piece);
});

export default r;
