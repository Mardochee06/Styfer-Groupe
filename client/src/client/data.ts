/**
 * Contenu de la vitrine client (étape 1) : catalogue d'exemple, tarifs et paramètres des prêts.
 * Données fictives en attendant les vraies photos, vidéos et prix de STYFER GROUPE ; à l'étape 2,
 * ce contenu passera en base de données et sera géré depuis l'espace STYFER.
 */

/** Numéro WhatsApp de l'agence (format international sans « + »). Vide : WhatsApp laisse choisir le contact. */
export const WHATSAPP = (import.meta.env.VITE_STYFER_WHATSAPP as string | undefined)?.replace(/\D/g, '') ?? '';
export const AGENCE = { ville: 'Brazzaville, République du Congo', horaires: 'Lundi – samedi · 8 h – 18 h' };
export const wa = (message: string) => `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(message)}`;
export const fcfa = (n: number) => `${Math.round(n).toLocaleString('fr-FR')} FCFA`;

export type BrancheClient = 'IMMOBILIER' | 'AUTO' | 'SERVICE' | 'ONLINE' | 'FINANCE';
export const BRANCHES_CLIENT: { key: BrancheClient; nom: string; accroche: string; photo: string; lien: string }[] = [
  { key: 'IMMOBILIER', nom: 'Immobilier', accroche: 'Appartements, villas et terrains · visite vidéo', photo: '/client/apt-salon.jpg', lien: '/client/immobilier' },
  { key: 'AUTO', nom: 'Auto', accroche: 'Achat et location de véhicules', photo: '/client/suv.jpg', lien: '/client/auto' },
  { key: 'SERVICE', nom: 'Service', accroche: 'Agents de sécurité et dames de ménage', photo: '/client/securite.jpg', lien: '/client/service' },
  { key: 'ONLINE', nom: 'Online', accroche: 'Réseaux sociaux, sites et applications', photo: '/client/online.jpg', lien: '/client/online' },
  { key: 'FINANCE', nom: 'Finance', accroche: 'Prêts de 500 000 à 10 000 000 FCFA', photo: '/client/finance.jpg', lien: '/client/finance' },
];

/** Affiches publicitaires du carrousel d'accueil (événements fictifs). */
export const AFFICHES = [
  { id: 'rumba', type: 'Concert', titre: 'Nuit de la Rumba', sousTitre: 'Showcase live · Ndoki Sound & invités', quand: 'Samedi 16 octobre 2027 · 20 h', lieu: 'Brazzaville', photo: '/client/concert.jpg', cta: 'Réserver ma place' },
  { id: 'vip', type: 'STYFER Immobilier', titre: 'Formule VIP', sousTitre: 'Votre appartement meublé avec ménage inclus', quand: 'Dès 55 000 FCFA la nuit', lieu: 'Centre-ville', photo: '/client/apt-salon.jpg', lien: '/client/immobilier', cta: 'Voir les appartements' },
  { id: 'live', type: 'Festival', titre: 'Brazza Live Festival', sousTitre: 'Trois soirées, douze artistes', quand: '5 – 7 novembre 2027', lieu: 'Brazzaville', photo: '/client/concert-2.jpg', cta: 'Je suis intéressé(e)' },
  { id: 'pub', type: 'Annonceurs', titre: 'Votre affiche ici', sousTitre: 'Artistes, organisateurs, marques : touchez nos clients', quand: 'Diffusion à la semaine ou au mois', lieu: 'Application STYFER', photo: '/client/online-2.jpg', lien: '/client/annonceurs', cta: 'Diffuser ma pub' },
];

export type Bien = {
  id: string; type: 'Appartement' | 'Studio' | 'Villa' | 'Terrain'; offre: 'LOCATION' | 'VENTE'; titre: string; quartier: string;
  prixNuit?: number; prixMois?: number; prixVente?: number; vipNuit?: number; vipMois?: number;
  chambres?: number; surface: number; atouts: string[]; description: string; photos: string[]; video?: string;
};
export const BIENS: Bien[] = [
  { id: 'f3-centre', type: 'Appartement', offre: 'LOCATION', titre: 'Appartement F3 meublé', quartier: 'Centre-ville', prixNuit: 45000, prixMois: 650000, vipNuit: 10000, vipMois: 120000, chambres: 2, surface: 95,
    atouts: ['Climatisation', 'Groupe électrogène', 'Eau chaude', 'Wi-Fi', 'Gardiennage 24 h/24', 'Parking'], description: 'Lumineux et entièrement meublé, à deux pas des commerces et des administrations. Idéal pour un séjour d’affaires ou en famille.',
    photos: ['/client/apt-salon.jpg', '/client/apt-chambre.jpg', '/client/apt-cuisine.jpg'], video: '/client/visite-appartement.mp4' },
  { id: 'studio-moungali', type: 'Studio', offre: 'LOCATION', titre: 'Studio meublé', quartier: 'Moungali', prixNuit: 20000, prixMois: 300000, vipNuit: 7000, vipMois: 90000, chambres: 1, surface: 35,
    atouts: ['Climatisation', 'Wi-Fi', 'Cuisine équipée', 'Gardiennage'], description: 'Studio cosy et fonctionnel, parfait pour un court séjour ou un premier logement.',
    photos: ['/client/studio-1.jpg', '/client/studio-2.jpg', '/client/studio-3.jpg'] },
  { id: 'villa-mpila', type: 'Villa', offre: 'LOCATION', titre: 'Villa 4 chambres avec piscine', quartier: 'Mpila', prixMois: 1800000, vipMois: 200000, chambres: 4, surface: 320,
    atouts: ['Piscine', 'Jardin', 'Groupe électrogène', 'Forage', 'Gardiennage 24 h/24', '3 places de parking'], description: 'Grande villa familiale avec piscine et jardin, dans un quartier calme et sécurisé.',
    photos: ['/client/villa-1.jpg', '/client/villa-2.jpg'], video: '/client/visite-villa.mp4' },
  { id: 'villa-kintele', type: 'Villa', offre: 'VENTE', titre: 'Villa contemporaine', quartier: 'Kintélé', prixVente: 185000000, chambres: 3, surface: 260,
    atouts: ['Titre foncier', 'Piscine', 'Finitions haut de gamme', 'Terrain de 800 m²'], description: 'Villa neuve de standing, titre foncier disponible. Visite sur rendez-vous.',
    photos: ['/client/villa-3.jpg', '/client/villa-2.jpg'] },
  { id: 'terrain-kintele', type: 'Terrain', offre: 'VENTE', titre: 'Terrain titré de 500 m²', quartier: 'Kintélé', prixVente: 12000000, surface: 500,
    atouts: ['Titre foncier', 'Accès route bitumée', 'Zone résidentielle', 'Raccordement possible'], description: 'Parcelle plate et viabilisable, idéale pour une construction familiale.',
    photos: ['/client/terrain.jpg'] },
];

export type Vehicule = {
  id: string; offre: 'ACHAT' | 'LOCATION'; titre: string; categorie: string; prix?: number; prixJour?: number; chauffeurJour?: number;
  annee: number; km?: number; carburant: string; boite: string; places: number; atouts: string[]; photos: string[]; video?: string;
};
export const VEHICULES: Vehicule[] = [
  { id: 'suv-prestige', offre: 'LOCATION', titre: 'SUV de prestige', categorie: 'SUV', prixJour: 85000, chauffeurJour: 15000, annee: 2024, carburant: 'Essence', boite: 'Automatique', places: 5,
    atouts: ['Climatisation', 'Sièges cuir', 'Idéal mariages et délégations'], photos: ['/client/berline-2.jpg'], video: '/client/vehicule-suv.mp4' },
  { id: 'berline-compacte', offre: 'LOCATION', titre: 'Berline compacte', categorie: 'Berline', prixJour: 35000, chauffeurJour: 12000, annee: 2021, carburant: 'Essence', boite: 'Manuelle', places: 5,
    atouts: ['Climatisation', 'Économique', 'Parfaite en ville'], photos: ['/client/berline.jpg'] },
  { id: 'berline-luxe', offre: 'LOCATION', titre: 'Berline de luxe avec chauffeur', categorie: 'Berline', prixJour: 120000, annee: 2023, carburant: 'Essence', boite: 'Automatique', places: 4,
    atouts: ['Chauffeur inclus', 'Événements et cérémonies', 'Décoration sur demande'], photos: ['/client/berline-luxe.jpg'] },
  { id: '4x4-tout-terrain', offre: 'ACHAT', titre: '4x4 tout-terrain', categorie: '4x4', prix: 28500000, annee: 2019, km: 85000, carburant: 'Diesel', boite: 'Manuelle', places: 7,
    atouts: ['Treuil et pare-buffle', 'Entretien suivi', 'Contrôle technique à jour'], photos: ['/client/suv.jpg'] },
  { id: 'pickup', offre: 'ACHAT', titre: 'Pick-up double cabine', categorie: 'Pick-up', prix: 19000000, annee: 2018, km: 120000, carburant: 'Diesel', boite: 'Manuelle', places: 5,
    atouts: ['4 roues motrices', 'Benne robuste', 'Idéal chantiers et brousse'], photos: ['/client/pickup.jpg'] },
];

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
export const PRET = { min: 500000, max: 10000000, pas: 100000, durees: [3, 6, 9, 12, 18, 24], tauxMensuel: 0.02, fraisDossier: 0.02 };
/** Mensualité constante (amortissement classique). */
export function simulerPret(montant: number, mois: number) {
  const r = PRET.tauxMensuel;
  const mensualite = (montant * r) / (1 - (1 + r) ** -mois);
  const total = mensualite * mois;
  return { mensualite, total, interets: total - montant, frais: montant * PRET.fraisDossier };
}
