/**
 * Contenu initial de la vitrine client (exemples), ajouté seulement si la table est vide.
 * Ensuite, tout se gère depuis la page « Publications » de l'espace STYFER.
 * Les affiches de concerts sont des exemples de démonstration (artistes et lieux de Brazzaville).
 */
import type pg from 'pg';

const BIENS = [
  { type: 'Appartement', offre: 'LOCATION', titre: 'Appartement F3 meublé', quartier: 'Centre-ville', prixNuit: 45000, prixMois: 650000, vipNuit: 10000, vipMois: 120000, chambres: 2, surface: 95,
    atouts: ['Climatisation', 'Groupe électrogène', 'Eau chaude', 'Wi-Fi', 'Gardiennage 24 h/24', 'Parking'], description: 'Lumineux et entièrement meublé, à deux pas des commerces et des administrations. Idéal pour un séjour d’affaires ou en famille.',
    photos: ['/client/apt-salon.jpg', '/client/apt-chambre.jpg', '/client/apt-cuisine.jpg'], video: '/client/visite-appartement.mp4' },
  { type: 'Studio', offre: 'LOCATION', titre: 'Studio meublé', quartier: 'Moungali', prixNuit: 20000, prixMois: 300000, vipNuit: 7000, vipMois: 90000, chambres: 1, surface: 35,
    atouts: ['Climatisation', 'Wi-Fi', 'Cuisine équipée', 'Gardiennage'], description: 'Studio cosy et fonctionnel, parfait pour un court séjour ou un premier logement.',
    photos: ['/client/studio-1.jpg', '/client/studio-2.jpg', '/client/studio-3.jpg'] },
  { type: 'Villa', offre: 'LOCATION', titre: 'Villa 4 chambres avec jardin', quartier: 'Mpila', prixMois: 1800000, vipMois: 200000, chambres: 4, surface: 320,
    atouts: ['Grand jardin', 'Groupe électrogène', 'Forage', 'Gardiennage 24 h/24', '3 places de parking'], description: 'Grande villa familiale avec jardin, dans un quartier calme et sécurisé, proche de la Corniche.',
    photos: ['/client/villa-1.jpg', '/client/villa-2.jpg'], video: '/client/visite-villa.mp4' },
  { type: 'Villa', offre: 'VENTE', titre: 'Villa neuve 3 chambres', quartier: 'Kintélé', prixVente: 185000000, chambres: 3, surface: 260,
    atouts: ['Titre foncier', 'Toiture neuve', 'Finitions soignées', 'Terrain de 800 m²'], description: 'Villa neuve de standing, titre foncier disponible. Visite sur rendez-vous.',
    photos: ['/client/villa-3.jpg', '/client/villa-2.jpg'] },
  { type: 'Terrain', offre: 'VENTE', titre: 'Terrain titré de 500 m²', quartier: 'Kintélé', prixVente: 12000000, surface: 500,
    atouts: ['Titre foncier', 'Accès route bitumée', 'Zone résidentielle', 'Raccordement possible'], description: 'Parcelle plate et viabilisable, idéale pour une construction familiale.',
    photos: ['/client/terrain.jpg'] },
];

const VEHICULES = [
  { offre: 'LOCATION', titre: 'SUV de prestige', categorie: 'SUV', prixJour: 85000, chauffeurJour: 15000, annee: 2024, carburant: 'Essence', boite: 'Automatique', places: 5,
    atouts: ['Climatisation', 'Sièges cuir', 'Idéal mariages et délégations'], photos: ['/client/berline-2.jpg'], video: '/client/vehicule-suv.mp4' },
  { offre: 'LOCATION', titre: 'Berline compacte', categorie: 'Berline', prixJour: 35000, chauffeurJour: 12000, annee: 2021, carburant: 'Essence', boite: 'Manuelle', places: 5,
    atouts: ['Climatisation', 'Économique', 'Parfaite en ville'], photos: ['/client/berline.jpg'] },
  { offre: 'LOCATION', titre: 'Berline de luxe avec chauffeur', categorie: 'Berline', prixJour: 120000, annee: 2023, carburant: 'Essence', boite: 'Automatique', places: 4,
    atouts: ['Chauffeur inclus', 'Événements et cérémonies', 'Décoration sur demande'], photos: ['/client/berline-luxe.jpg'] },
  { offre: 'ACHAT', titre: '4x4 tout-terrain', categorie: '4x4', prix: 28500000, annee: 2019, km: 85000, carburant: 'Diesel', boite: 'Manuelle', places: 7,
    atouts: ['Prêt pour les pistes', 'Entretien suivi', 'Contrôle technique à jour'], photos: ['/client/4x4.jpg', '/client/suv-afrique.jpg'] },
  { offre: 'ACHAT', titre: 'Pick-up double cabine', categorie: 'Pick-up', prix: 19000000, annee: 2018, km: 120000, carburant: 'Diesel', boite: 'Manuelle', places: 5,
    atouts: ['4 roues motrices', 'Benne robuste', 'Idéal chantiers et brousse'], photos: ['/client/pickup.jpg'] },
];

/** [contenu, début, fin de diffusion] */
const AFFICHES: [Record<string, unknown>, string | null, string | null][] = [
  [{ type: 'Concert', titre: 'Roga-Roga & Extra Musica', sousTitre: 'La rumba de Brazza en live', quand: 'Samedi 16 octobre 2027 · 21 h', lieu: 'Palais des Congrès', photo: '/client/concert.jpg', cta: 'Réserver ma place', annonceur: 'Exemple de démonstration' }, '2027-09-01', '2027-10-16'],
  [{ type: 'STYFER Immobilier', titre: 'Formule VIP', sousTitre: 'Votre appartement meublé avec ménage inclus', quand: 'Dès 55 000 FCFA la nuit', lieu: 'Centre-ville', photo: '/client/apt-salon.jpg', lien: '/client/immobilier', cta: 'Voir les appartements' }, null, null],
  [{ type: 'Showcase', titre: 'Mariusca en showcase', sousTitre: 'Rumba, ndombolo et nouveaux titres', quand: 'Vendredi 29 octobre 2027 · 20 h', lieu: 'Institut français du Congo', photo: '/client/concert-2.jpg', cta: 'Je veux y aller', annonceur: 'Exemple de démonstration' }, '2027-09-10', '2027-10-29'],
  [{ type: 'Soirée rumba', titre: 'Les Bantous de la Capitale', sousTitre: 'Hommage à la rumba congolaise, patrimoine de l’humanité', quand: 'Samedi 6 novembre 2027 · 19 h', lieu: 'Corniche de Brazzaville', photo: '/client/concert-3.jpg', cta: 'Réserver ma table', annonceur: 'Exemple de démonstration' }, '2027-09-15', '2027-11-06'],
  [{ type: 'Annonceurs', titre: 'Votre affiche ici', sousTitre: 'Artistes, organisateurs, marques : touchez nos clients', quand: 'Diffusion à la semaine ou au mois', lieu: 'Application STYFER', photo: '/client/online-2.jpg', lien: '/client/annonceurs', cta: 'Diffuser ma pub' }, null, null],
];

export async function seedVitrine(pool: pg.Pool) {
  let n = 0;
  const ajouter = async (genre: string, contenu: unknown, ordre: number, debut: string | null = null, fin: string | null = null) => {
    await pool.query('INSERT INTO vitrine_elements (genre, contenu, ordre, debut, fin, maj_par) VALUES ($1,$2,$3,$4,$5,$6)', [genre, contenu, ordre, debut, fin, 'Mise en place']);
    n++;
  };
  for (const [i, b] of BIENS.entries()) await ajouter('BIEN', b, i + 1);
  for (const [i, v] of VEHICULES.entries()) await ajouter('VEHICULE', v, i + 1);
  for (const [i, [a, d, f]] of AFFICHES.entries()) await ajouter('AFFICHE', a, i + 1, d, f);
  return n;
}
