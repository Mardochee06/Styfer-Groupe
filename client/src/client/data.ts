/**
 * Contenu de la vitrine client (étape 1) : catalogue d'exemple, tarifs et paramètres des prêts.
 * Biens, véhicules et affiches sont en base et gérés dans « Publications » (voir vitrine.ts) ;
 * tarifs Service, Online et Finance : exemples à confirmer par la direction.
 */

/** Numéro WhatsApp de l'agence (format international sans « + »). Vide : WhatsApp laisse choisir le contact. */
export const WHATSAPP = (import.meta.env.VITE_STYFER_WHATSAPP as string | undefined)?.replace(/\D/g, '') ?? '';
export const AGENCE = { ville: 'Brazzaville, République du Congo', horaires: 'Lundi – samedi · 8 h – 18 h' };
export const wa = (message: string) => `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(message)}`;
export const fcfa = (n: number) => `${Math.round(n).toLocaleString('fr-FR')} FCFA`;

export type BrancheClient = 'IMMOBILIER' | 'AUTO' | 'SERVICE' | 'ONLINE' | 'FINANCE';
export const BRANCHES_CLIENT: { key: BrancheClient; nom: string; accroche: string; photo: string; lien: string }[] = [
  { key: 'IMMOBILIER', nom: 'Immobilier', accroche: 'Appartements, villas et terrains · visite vidéo', photo: '/client/apt-salon.jpg', lien: '/client/immobilier' },
  { key: 'AUTO', nom: 'Auto', accroche: 'Achat et location de véhicules', photo: '/client/4x4.jpg', lien: '/client/auto' },
  { key: 'SERVICE', nom: 'Service', accroche: 'Agents de sécurité et dames de ménage', photo: '/client/securite.jpg', lien: '/client/service' },
  { key: 'ONLINE', nom: 'Online', accroche: 'Réseaux sociaux, sites et applications', photo: '/client/online.jpg', lien: '/client/online' },
  { key: 'FINANCE', nom: 'Finance', accroche: 'Prêts de 500 000 à 10 000 000 FCFA', photo: '/client/finance.jpg', lien: '/client/finance' },
];

/** Affiche publicitaire du carrousel d'accueil (gérée dans « Publications »). */
export type Affiche = { id: string; type: string; titre: string; sousTitre: string; quand: string; lieu: string; photo: string; lien?: string | null; cta: string; annonceur?: string | null };

export type Bien = {
  id: string; type: 'Appartement' | 'Studio' | 'Villa' | 'Maison' | 'Terrain' | 'Bureau'; offre: 'LOCATION' | 'VENTE'; titre: string; quartier: string;
  prixNuit?: number; prixMois?: number; prixVente?: number; vipNuit?: number; vipMois?: number;
  chambres?: number; surface: number; atouts: string[]; description: string; photos: string[]; video?: string | null;
};
export type Vehicule = {
  id: string; offre: 'ACHAT' | 'LOCATION'; titre: string; categorie: string; prix?: number; prixJour?: number; chauffeurJour?: number;
  annee: number; km?: number; carburant: string; boite: string; places: number; atouts: string[]; photos: string[]; video?: string | null;
};
/** Tarifs des prestations STYFER Service (par personne). */
export const PRESTATIONS = {
  SECURITE: { nom: 'Agent de sécurité', detail: 'Gardiennage de domicile, commerce ou chantier · en uniforme', tarifs: { JOUR: { jour: 10000, semaine: 55000, mois: 220000 }, NUIT: { jour: 12000, semaine: 65000, mois: 260000 } } },
  MENAGE: { nom: 'Dame de ménage', detail: 'Ménage, repassage, entretien courant du logement', tarifs: { JOUR: { jour: 8000, semaine: 40000, mois: 120000 } } },
} as const;

export const RESEAUX = [
  { reseau: 'Instagram', offres: [['1 000 abonnés', 10000], ['5 000 abonnés', 40000], ['1 000 likes', 5000]] },
  { reseau: 'TikTok', offres: [['1 000 abonnés', 8000], ['10 000 abonnés', 60000], ['10 000 vues', 5000]] },
  { reseau: 'Snapchat', offres: [['1 000 abonnés', 12000], ['5 000 abonnés', 50000]] },
  { reseau: 'Facebook', offres: [['1 000 mentions J’aime (page)', 10000], ['5 000 mentions J’aime (page)', 45000]] },
] as const;
export const WEB = [
  { titre: 'Site vitrine', prix: 350000, detail: 'Jusqu’à 5 pages, adapté au téléphone, formulaire de contact, mise en ligne', delai: '2 semaines' },
  { titre: 'Site e-commerce', prix: 900000, detail: 'Catalogue, panier, paiement Mobile Money, gestion des commandes', delai: '5 semaines' },
  { titre: 'Application mobile', prix: 2500000, detail: 'Android et iPhone, sur mesure : réservation, commande, fidélité', delai: '8 à 12 semaines' },
  { titre: 'Gestion des réseaux sociaux', prix: 150000, detail: 'Publications, visuels et statistiques mensuelles', delai: 'par mois' },
];

/** Prêts STYFER Finance (paramètres indicatifs, à confirmer par la direction). */
export const PRET = { min: 500000, max: 10000000, pas: 100000, durees: [3, 6, 9, 12, 18, 24], tauxMensuel: 0.02, fraisDossier: 0.02, tauxEndettement: 1 / 3 };
/** Mensualité constante (amortissement classique). */
export function simulerPret(montant: number, mois: number) {
  const r = PRET.tauxMensuel;
  const mensualite = (montant * r) / (1 - (1 + r) ** -mois);
  const total = mensualite * mois;
  return { mensualite, total, interets: total - montant, frais: montant * PRET.fraisDossier };
}
