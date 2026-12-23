/**
 * Paramètres réglables depuis l'application (table `parametres`), avec des valeurs par défaut :
 *  - 'pret' : conditions des prêts STYFER Finance, réglées par le DG Finances & Logistique ;
 *  - 'site' : coordonnées de l'agence et tarifs affichés sur la vitrine, réglés par le Service informatique.
 * Un dossier de prêt garde le taux et les frais en vigueur le jour de sa demande.
 */
import { z } from 'zod';
import { journal, one, q, today } from './db.js';

export const pretSchema = z.object({
  min: z.number().int().min(10000, 'Montant minimum trop faible').max(1e9),
  max: z.number().int().min(10000).max(1e10),
  pas: z.number().int().min(1000).max(1e8),
  durees: z.array(z.number().int().min(1).max(120)).min(1, 'Proposez au moins une durée').max(12),
  tauxMensuel: z.number().min(0).max(0.2, 'Taux mensuel trop élevé (20 % maximum)'),
  fraisDossier: z.number().min(0).max(0.2, 'Frais de dossier trop élevés (20 % maximum)'),
  tauxEndettement: z.number().min(0.05).max(1),
}).refine((p) => p.max > p.min, { message: 'Le montant maximum doit dépasser le minimum' });
export type ParamPret = z.infer<typeof pretSchema>;
export const PRET_DEFAUT: ParamPret = { min: 500000, max: 10000000, pas: 100000, durees: [3, 6, 9, 12, 18, 24], tauxMensuel: 0.02, fraisDossier: 0.02, tauxEndettement: 1 / 3 };

const offre = z.tuple([z.string().trim().min(1).max(60), z.number().int().min(0).max(1e10)]);
export const siteSchema = z.object({
  whatsapp: z.string().trim().max(20).regex(/^\d*$/, 'Numéro WhatsApp : chiffres seulement, avec l’indicatif (ex. 242061234567)'),
  ville: z.string().trim().min(2).max(120),
  adresse: z.string().trim().max(200),
  horaires: z.string().trim().min(2).max(120),
  prestations: z.object({
    SECURITE: z.object({ JOUR: z.object({ jour: z.number().int().min(0), semaine: z.number().int().min(0), mois: z.number().int().min(0) }), NUIT: z.object({ jour: z.number().int().min(0), semaine: z.number().int().min(0), mois: z.number().int().min(0) }) }),
    MENAGE: z.object({ JOUR: z.object({ jour: z.number().int().min(0), semaine: z.number().int().min(0), mois: z.number().int().min(0) }) }),
  }),
  reseaux: z.array(z.object({ reseau: z.string().trim().min(2).max(30), offres: z.array(offre).max(8) })).max(8),
  web: z.array(z.object({ titre: z.string().trim().min(2).max(60), prix: z.number().int().min(0), detail: z.string().trim().max(200), delai: z.string().trim().max(40) })).max(8),
  annonces: z.array(z.object({ duree: z.string().trim().min(2).max(30), prix: z.number().int().min(0), detail: z.string().trim().max(120) })).max(6),
  photos: z.object({
    IMMOBILIER: z.string().trim().max(300).optional(),
    AUTO: z.string().trim().max(300).optional(),
    ENERGIE: z.string().trim().max(300).optional(),
    SERVICE: z.string().trim().max(300).optional(),
    ONLINE: z.string().trim().max(300).optional(),
    FINANCE: z.string().trim().max(300).optional(),
    SECURITE: z.string().trim().max(300).optional(),
    MENAGE: z.string().trim().max(300).optional(),
  }).optional().default({}),
});
export type ParamSite = z.infer<typeof siteSchema>;
export const SITE_DEFAUT: ParamSite = {
  whatsapp: (process.env.STYFER_WHATSAPP || '').replace(/\D/g, ''),
  ville: 'Brazzaville, République du Congo', adresse: '', horaires: 'Lundi – samedi · 8 h – 18 h',
  prestations: { SECURITE: { JOUR: { jour: 10000, semaine: 55000, mois: 220000 }, NUIT: { jour: 12000, semaine: 65000, mois: 260000 } }, MENAGE: { JOUR: { jour: 8000, semaine: 40000, mois: 120000 } } },
  reseaux: [
    { reseau: 'Instagram', offres: [['1 000 abonnés', 10000], ['5 000 abonnés', 40000], ['1 000 likes', 5000]] },
    { reseau: 'TikTok', offres: [['1 000 abonnés', 8000], ['10 000 abonnés', 60000], ['10 000 vues', 5000]] },
    { reseau: 'Snapchat', offres: [['1 000 abonnés', 12000], ['5 000 abonnés', 50000]] },
    { reseau: 'Facebook', offres: [['1 000 mentions J’aime (page)', 10000], ['5 000 mentions J’aime (page)', 45000]] },
  ],
  web: [
    { titre: 'Site vitrine', prix: 350000, detail: 'Jusqu’à 5 pages, adapté au téléphone, formulaire de contact, mise en ligne', delai: '2 semaines' },
    { titre: 'Site e-commerce', prix: 900000, detail: 'Catalogue, panier, paiement Mobile Money, gestion des commandes', delai: '5 semaines' },
    { titre: 'Application mobile', prix: 2500000, detail: 'Android et iPhone, sur mesure : réservation, commande, fidélité', delai: '8 à 12 semaines' },
    { titre: 'Gestion des réseaux sociaux', prix: 150000, detail: 'Publications, visuels et statistiques mensuelles', delai: 'par mois' },
  ],
  annonces: [{ duree: '1 semaine', prix: 25000, detail: 'Idéal pour un concert ou un showcase' }, { duree: '2 semaines', prix: 45000, detail: 'Pour installer un événement' }, { duree: '1 mois', prix: 80000, detail: 'Pour une marque ou une promotion' }],
  photos: {},
};

export const energieSchema = z.object({
  fraisLivraison: z.number().int().min(0, 'Frais de livraison invalides').max(500000),
  seuilLivraisonGratuite: z.number().int().min(0).max(100000),
  litresMin: z.number().int().min(1, 'Minimum 1 litre').max(1000),
  litresMax: z.number().int().min(1).max(50000),
  zonesLivraison: z.string().trim().min(2, 'Indiquez la zone de livraison').max(200),
  delaiMoyen: z.string().trim().min(2, 'Indiquez le délai moyen').max(120),
}).refine((e) => e.litresMax >= e.litresMin, { message: 'Le maximum de litres doit dépasser le minimum' });
export type ParamEnergie = z.infer<typeof energieSchema>;
export const ENERGIE_DEFAUT: ParamEnergie = {
  fraisLivraison: 2000,
  seuilLivraisonGratuite: 50,
  litresMin: 1,
  litresMax: 1000,
  zonesLivraison: 'Brazzaville (tous quartiers)',
  delaiMoyen: 'Sous 1 à 2 heures',
};

const DEFAUTS = { pret: PRET_DEFAUT, site: SITE_DEFAUT, energie: ENERGIE_DEFAUT };
type Cle = keyof typeof DEFAUTS;

export async function lire<K extends Cle>(cle: K): Promise<(typeof DEFAUTS)[K]> {
  const r = await one('SELECT valeur FROM parametres WHERE cle = $1', [cle]);
  return { ...DEFAUTS[cle], ...(r?.valeur ?? {}) };
}

export async function ecrire<K extends Cle>(cle: K, valeur: (typeof DEFAUTS)[K], qui: string, libelle: string) {
  await q(`INSERT INTO parametres (cle, valeur, maj_le, maj_par) VALUES ($1,$2,$3,$4)
    ON CONFLICT (cle) DO UPDATE SET valeur = EXCLUDED.valeur, maj_le = EXCLUDED.maj_le, maj_par = EXCLUDED.maj_par`, [cle, valeur, today(), qui]);
  await journal(cle === 'pret' ? 'Finance' : cle === 'energie' ? 'Énergie' : 'Publications', libelle, qui);
}

export const majInfo = (cle: Cle) => one('SELECT maj_le::text maj_le, maj_par FROM parametres WHERE cle = $1', [cle]);
