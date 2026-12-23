/**
 * Contenu de la vitrine client (étape 1) : catalogue d'exemple, tarifs et paramètres des prêts.
 * Biens, véhicules et affiches sont en base et gérés dans « Publications » (voir vitrine.ts) ;
 * tarifs Service, Online et Finance : exemples à confirmer par la direction.
 */

/** Numéro WhatsApp de l'agence (format international sans « + ») : réglé dans « Contenu du site », sinon VITE_STYFER_WHATSAPP. */
let numeroWhatsapp = (import.meta.env.VITE_STYFER_WHATSAPP as string | undefined)?.replace(/\D/g, '') ?? '';
export const definirWhatsapp = (n?: string | null) => { if (n) numeroWhatsapp = n; };
export const wa = (message: string) => `https://wa.me/${numeroWhatsapp}?text=${encodeURIComponent(message)}`;
export const fcfa = (n: number) => `${Math.round(n).toLocaleString('fr-FR')} FCFA`;

export type BrancheClient = 'IMMOBILIER' | 'AUTO' | 'ENERGIE' | 'SERVICE' | 'ONLINE' | 'FINANCE';
export const BRANCHES_CLIENT: { key: BrancheClient; nom: string; accroche: string; photo: string; lien: string }[] = [
  { key: 'IMMOBILIER', nom: 'Immobilier', accroche: 'Appartements, villas et terrains · visite vidéo', photo: '/client/apt-salon.jpg', lien: '/client/immobilier' },
  { key: 'AUTO', nom: 'Auto', accroche: 'Achat et location de véhicules', photo: '/client/4x4.jpg', lien: '/client/auto' },
  { key: 'ENERGIE', nom: 'Énergie', accroche: 'Vente et livraison de carburant au litre', photo: '/branches/energie.jpg', lien: '/client/energie' },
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
export type Agent = { id: string; metier: 'SECURITE' | 'MENAGE'; titre: string; experience?: string; presentation: string; atouts?: string[]; photo: string };
/** Prestations STYFER Service : libellés fixes ; les tarifs viennent du « Contenu du site ». */
export const NOMS_PRESTATIONS = {
  SECURITE: { nom: 'Agent de sécurité', detail: 'Gardiennage de domicile, commerce ou chantier · en uniforme' },
  MENAGE: { nom: 'Dame de ménage', detail: 'Ménage, repassage, entretien courant du logement' },
} as const;

type Tarifs = { jour: number; semaine: number; mois: number };
/** Coordonnées et tarifs affichés (réglés par le Service informatique) ; valeurs de repli si l'API ne répond pas. */
export type Site = {
  whatsapp: string; ville: string; adresse: string; horaires: string;
  prestations: { SECURITE: { JOUR: Tarifs; NUIT: Tarifs }; MENAGE: { JOUR: Tarifs } };
  reseaux: { reseau: string; offres: [string, number][] }[];
  web: { titre: string; prix: number; detail: string; delai: string }[];
  annonces: { duree: string; prix: number; detail: string }[];
  photos?: Record<string, string>;
};
export const SITE_DEFAUT: Site = {
  whatsapp: '', ville: 'Brazzaville, République du Congo', adresse: '', horaires: 'Lundi – samedi · 8 h – 18 h',
  prestations: { SECURITE: { JOUR: { jour: 10000, semaine: 55000, mois: 220000 }, NUIT: { jour: 12000, semaine: 65000, mois: 260000 } }, MENAGE: { JOUR: { jour: 8000, semaine: 40000, mois: 120000 } } },
  reseaux: [
    { reseau: 'Instagram', offres: [['1 000 abonnés', 10000], ['5 000 abonnés', 40000], ['1 000 likes', 5000]] },
    { reseau: 'TikTok', offres: [['1 000 abonnés', 8000], ['10 000 abonnés', 60000], ['10 000 vues', 5000]] },
  ],
  web: [{ titre: 'Site vitrine', prix: 350000, detail: 'Jusqu’à 5 pages, adapté au téléphone, formulaire de contact, mise en ligne', delai: '2 semaines' }],
  annonces: [{ duree: '1 semaine', prix: 25000, detail: 'Idéal pour un concert ou un showcase' }, { duree: '1 mois', prix: 80000, detail: 'Pour une marque ou une promotion' }],
};

/** Conditions des prêts STYFER Finance (réglées par le DG Finances) ; valeurs de repli. */
export type ParamPret = { min: number; max: number; pas: number; durees: number[]; tauxMensuel: number; fraisDossier: number; tauxEndettement: number };
export const PRET_DEFAUT: ParamPret = { min: 500000, max: 10000000, pas: 100000, durees: [3, 6, 9, 12, 18, 24], tauxMensuel: 0.02, fraisDossier: 0.02, tauxEndettement: 1 / 3 };

/** Carburants et conditions de livraison STYFER Énergie (valeurs de repli). */
export type CarburantVitrine = { code: string; nom: string; prix_litre: number; stock_litres: number; actif: boolean };
export type ParamEnergie = {
  fraisLivraison: number; seuilLivraisonGratuite: number; litresMin: number; litresMax: number;
  zonesLivraison: string; delaiMoyen: string; carburants: CarburantVitrine[];
};
export const ENERGIE_DEFAUT: ParamEnergie = {
  fraisLivraison: 2000, seuilLivraisonGratuite: 50, litresMin: 1, litresMax: 1000,
  zonesLivraison: 'Brazzaville (tous quartiers)', delaiMoyen: 'Sous 1 à 2 heures',
  carburants: [
    { code: 'ESSENCE', nom: 'Super (Essence)', prix_litre: 775, stock_litres: 0, actif: true },
    { code: 'GASOIL', nom: 'Gasoil (Diesel)', prix_litre: 625, stock_litres: 0, actif: true },
    { code: 'PETROLE', nom: 'Pétrole lampant', prix_litre: 550, stock_litres: 0, actif: true },
  ],
};
/** Mensualité constante (amortissement classique). */
export function simulerPret(montant: number, mois: number, p: ParamPret) {
  const r = p.tauxMensuel;
  const mensualite = r === 0 ? montant / mois : (montant * r) / (1 - (1 + r) ** -mois);
  const total = mensualite * mois;
  return { mensualite, total, interets: total - montant, frais: montant * p.fraisDossier };
}
