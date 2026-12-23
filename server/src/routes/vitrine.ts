/**
 * Vitrine client : lecture publique des publications (biens, véhicules, affiches) et des médias,
 * puis gestion par l'équipe (« Publications ») : création, modification, mise en ligne, ordre, suppression.
 */
import express, { Router } from 'express';
import { z } from 'zod';
import { requireRole } from '../auth.js';
import { journal, one, q, today } from '../db.js';
import { ecrire as ecrireParam, lire, majInfo, siteSchema } from '../parametres.js';

export const publique = Router();
export const gestion = Router();

const forme = (r: any) => ({ ...r.contenu, id: String(r.id) });

/** Contenu publié : affiches dans leur période de diffusion uniquement. */
publique.get('/', async (_req, res) => {
  const t = today();
  const rows = await q(`SELECT id, genre, contenu FROM vitrine_elements WHERE publie
     AND (genre <> 'AFFICHE' OR ((debut IS NULL OR debut <= $1) AND (fin IS NULL OR fin >= $1))) ORDER BY ordre, id`, [t]);
  res.set('Cache-Control', 'no-cache');
  const [pret, site, energieParam, carburants] = await Promise.all([
    lire('pret'),
    lire('site'),
    lire('energie'),
    q(`SELECT code, nom, prix_litre, stock_litres::float stock_litres, actif FROM energie_carburants WHERE actif ORDER BY ordre, code`),
  ]);
  res.json({
    pret, site,
    energie: { ...energieParam, carburants },
    biens: rows.filter((r) => r.genre === 'BIEN').map(forme),
    vehicules: rows.filter((r) => r.genre === 'VEHICULE').map(forme),
    affiches: rows.filter((r) => r.genre === 'AFFICHE').map(forme),
    agents: rows.filter((r) => r.genre === 'AGENT').map(forme),
  });
});

publique.get('/media/:id', async (req, res) => {
  const m = await one('SELECT mime, data, taille FROM vitrine_medias WHERE id = $1', [Number(req.params.id) || 0]);
  if (!m) return res.status(404).end();
  const range = req.headers.range?.match(/bytes=(\d*)-(\d*)/);
  res.set({ 'Content-Type': m.mime, 'Cache-Control': 'public, max-age=604800, immutable', 'Accept-Ranges': 'bytes' });
  if (range) { // lecture vidéo sur iPhone : Safari exige les requêtes partielles
    const debut = Number(range[1] || 0); const finDemande = range[2] ? Number(range[2]) : m.taille - 1;
    const fin = Math.min(finDemande, m.taille - 1);
    if (debut >= m.taille) return res.status(416).set('Content-Range', `bytes */${m.taille}`).end();
    return res.status(206).set({ 'Content-Range': `bytes ${debut}-${fin}/${m.taille}`, 'Content-Length': String(fin - debut + 1) }).end(m.data.subarray(debut, fin + 1));
  }
  res.end(m.data);
});

// ---------- Gestion (équipe STYFER) ----------
const ecrire = requireRole('INFORMATIQUE'); // le contenu du site relève du Service informatique
const txt = (max: number) => z.string().trim().max(max);
const prix = z.number().int().min(0).max(1e11).nullable().optional();
const medias = z.array(z.string().trim().max(300)).max(12);
const SCHEMAS = {
  BIEN: z.object({
    type: z.enum(['Appartement', 'Studio', 'Villa', 'Maison', 'Terrain', 'Bureau']), offre: z.enum(['LOCATION', 'VENTE']),
    titre: txt(120).min(3), quartier: txt(80).min(2), prixNuit: prix, prixMois: prix, prixVente: prix, vipNuit: prix, vipMois: prix,
    chambres: z.number().int().min(0).max(30).nullable().optional(), surface: z.number().int().min(1).max(1e7),
    atouts: z.array(txt(60)).max(15), description: txt(2000), photos: medias.min(1, 'Ajoutez au moins une photo'), video: txt(300).nullable().optional(),
  }).refine((b) => b.offre === 'VENTE' ? !!b.prixVente : !!(b.prixNuit || b.prixMois), { message: 'Indiquez le prix (vente, nuit ou mois)' }),
  VEHICULE: z.object({
    offre: z.enum(['ACHAT', 'LOCATION']), titre: txt(120).min(3), categorie: txt(40).min(2), prix: prix, prixJour: prix, chauffeurJour: prix,
    annee: z.number().int().min(1980).max(2100), km: z.number().int().min(0).max(2e6).nullable().optional(), carburant: txt(30), boite: txt(30),
    places: z.number().int().min(1).max(60), atouts: z.array(txt(60)).max(15), photos: medias.min(1, 'Ajoutez au moins une photo'), video: txt(300).nullable().optional(),
  }).refine((v) => v.offre === 'ACHAT' ? !!v.prix : !!v.prixJour, { message: 'Indiquez le prix (achat ou par jour)' }),
  AFFICHE: z.object({
    type: txt(40).min(2), titre: txt(80).min(2), sousTitre: txt(140), quand: txt(80), lieu: txt(80), photo: txt(300).min(1, 'Ajoutez l’image de l’affiche'),
    lien: txt(200).nullable().optional(), cta: txt(40).min(2), annonceur: txt(120).nullable().optional(), montant: prix,
  }),
  AGENT: z.object({
    metier: z.enum(['SECURITE', 'MENAGE']),
    titre: txt(80).min(2, 'Indiquez le nom ou prénom affiché'),
    experience: txt(60).optional().default(''),
    presentation: txt(600).min(5, 'Rédigez une courte présentation'),
    atouts: z.array(txt(50)).max(10).optional().default([]),
    photo: txt(300).min(1, 'Ajoutez une photo du profil'),
  }),
};
const NOMS = { BIEN: 'Bien', VEHICULE: 'Véhicule', AFFICHE: 'Affiche', AGENT: 'Profil Service' } as const;
const SELECT = `SELECT id, genre, contenu, publie, ordre, debut::text debut, fin::text fin, maj_le::text maj_le, maj_par FROM vitrine_elements`;

gestion.get('/', async (_req, res) => {
  res.json({ today: today(), elements: await q(`${SELECT} ORDER BY genre, ordre, id`) });
});

const corps = z.object({
  genre: z.enum(['BIEN', 'VEHICULE', 'AFFICHE', 'AGENT']), contenu: z.unknown(), publie: z.boolean().default(true),
  debut: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(), fin: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
});
const CHAMPS: Record<string, string> = { titre: 'le nom / titre', quartier: 'le quartier', surface: 'la surface', annee: 'l’année', places: 'le nombre de places', categorie: 'la catégorie',
  type: 'la catégorie', cta: 'le texte du bouton', photo: 'la photo', photos: 'les photos', carburant: 'le carburant', boite: 'la boîte', presentation: 'la présentation' };
function valider(b: unknown) {
  const d = corps.parse(b);
  const r = SCHEMAS[d.genre].safeParse(d.contenu);
  if (!r.success) {
    const i = r.error.issues[0]; const champ = String(i.path[0] ?? '');
    throw Object.assign(new Error(i.code === 'custom' || champ === 'photos' && i.code === 'too_small' ? i.message : `Vérifiez ${CHAMPS[champ] ?? `le champ « ${champ} »`}`), { code409: true, status: 400 });
  }
  const contenu = r.data;
  if (d.genre === 'AFFICHE' && d.debut && d.fin && d.fin < d.debut) throw Object.assign(new Error('La fin de diffusion précède le début'), { code409: true });
  return { ...d, contenu };
}

gestion.post('/', ecrire, async (req, res) => {
  let d; try { d = valider(req.body); } catch (e: any) { if (e.code409) return res.status(e.status ?? 409).json({ error: e.message }); throw e; }
  const o = await one('SELECT COALESCE(max(ordre), 0) + 1 AS o FROM vitrine_elements WHERE genre = $1', [d.genre]);
  const row = await one(`INSERT INTO vitrine_elements (genre, contenu, publie, ordre, debut, fin, maj_le, maj_par) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
    [d.genre, d.contenu, d.publie, o.o, d.debut ?? null, d.fin ?? null, today(), req.user.nom]);
  await journal('Publications', `${NOMS[d.genre]} ajouté(e) à la vitrine : ${(d.contenu as any).titre}`, req.user.nom);
  res.status(201).json(await one(`${SELECT} WHERE id = $1`, [row.id]));
});

/** Envoi d'une photo (4 Mo) ou d'une vidéo (25 Mo) ; renvoie l'adresse publique à placer dans la publication. */
const TYPES: Record<string, number> = { 'image/jpeg': 4, 'image/png': 4, 'image/webp': 4, 'video/mp4': 25, 'video/webm': 25, 'video/quicktime': 25 };
gestion.put('/media', ecrire, express.raw({ type: Object.keys(TYPES), limit: '25mb' }), async (req, res) => {
  const mime = String(req.headers['content-type'] ?? '').split(';')[0];
  if (!TYPES[mime] || !Buffer.isBuffer(req.body)) return res.status(415).json({ error: 'Format accepté : photo JPEG, PNG, WebP ou vidéo MP4' });
  if (req.body.length > TYPES[mime] * 1024 * 1024) return res.status(413).json({ error: `Fichier trop lourd (${TYPES[mime]} Mo maximum)` });
  const nom = decodeURIComponent(String(req.headers['x-nom-fichier'] ?? 'media')).slice(0, 150);
  const m = await one('INSERT INTO vitrine_medias (mime, nom, taille, data) VALUES ($1,$2,$3,$4) RETURNING id', [mime, nom, req.body.length, req.body]);
  res.status(201).json({ url: `/api/vitrine/media/${m.id}` });
});

gestion.put('/:id', ecrire, async (req, res) => {
  const e = await one('SELECT genre FROM vitrine_elements WHERE id = $1', [req.params.id]);
  if (!e) return res.status(404).json({ error: 'Publication introuvable' });
  let d; try { d = valider({ ...req.body, genre: e.genre }); } catch (x: any) { if (x.code409) return res.status(x.status ?? 409).json({ error: x.message }); throw x; }
  await q(`UPDATE vitrine_elements SET contenu = $2, publie = $3, debut = $4, fin = $5, maj_le = $6, maj_par = $7 WHERE id = $1`,
    [req.params.id, d.contenu, d.publie, d.debut ?? null, d.fin ?? null, today(), req.user.nom]);
  await journal('Publications', `${NOMS[d.genre]} modifié(e) : ${(d.contenu as any).titre}${d.publie ? '' : ' (hors ligne)'}`, req.user.nom);
  res.json(await one(`${SELECT} WHERE id = $1`, [req.params.id]));
});

/** Mise en ligne / retrait rapide et déplacement dans la liste. */
gestion.post('/:id/:action', ecrire, async (req, res) => {
  const e = await one(`${SELECT} WHERE id = $1`, [req.params.id]);
  if (!e) return res.status(404).json({ error: 'Publication introuvable' });
  if (req.params.action === 'basculer') {
    await q('UPDATE vitrine_elements SET publie = NOT publie, maj_le = $2, maj_par = $3 WHERE id = $1', [e.id, today(), req.user.nom]);
    await journal('Publications', `${NOMS[e.genre as keyof typeof NOMS]} ${e.publie ? 'retiré(e) de' : 'mis(e) en ligne sur'} la vitrine : ${e.contenu.titre}`, req.user.nom);
  } else if (req.params.action === 'monter' || req.params.action === 'descendre') {
    const voisin = await one(`SELECT id, ordre FROM vitrine_elements WHERE genre = $1 AND ${req.params.action === 'monter' ? 'ordre < $2 ORDER BY ordre DESC' : 'ordre > $2 ORDER BY ordre'} LIMIT 1`, [e.genre, e.ordre]);
    if (voisin) {
      await q('UPDATE vitrine_elements SET ordre = $2 WHERE id = $1', [e.id, voisin.ordre]);
      await q('UPDATE vitrine_elements SET ordre = $2 WHERE id = $1', [voisin.id, e.ordre]);
    }
  } else return res.status(404).json({ error: 'Action inconnue' });
  res.json({ ok: true });
});

gestion.delete('/:id', ecrire, async (req, res) => {
  const e = await one('DELETE FROM vitrine_elements WHERE id = $1 RETURNING genre, contenu', [req.params.id]);
  if (!e) return res.status(404).json({ error: 'Publication introuvable' });
  await journal('Publications', `${NOMS[e.genre as keyof typeof NOMS]} supprimé(e) de la vitrine : ${e.contenu.titre}`, req.user.nom);
  res.json({ ok: true });
});


// ---------- Contenu du site (Service informatique) : coordonnées et tarifs affichés ----------
export const site = Router();
site.get('/', async (_req, res) => res.json({ site: await lire('site'), maj: await majInfo('site') }));
site.put('/', requireRole('INFORMATIQUE'), async (req, res) => {
  const s = siteSchema.parse(req.body);
  await ecrireParam('site', s, req.user.nom, 'Contenu du site mis à jour (coordonnées et tarifs)');
  res.json(s);
});
