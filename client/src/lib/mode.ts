/**
 * Séparation des applications (variable de compilation VITE_APP_MODE) :
 *  - 'gestion' : application interne de l'équipe, sans le site client ;
 *  - 'client'  : site public STYFER, sans accès à l'application de l'équipe ;
 *  - vide      : les deux ensemble (démonstration).
 */
export const MODE = (import.meta.env.VITE_APP_MODE as string | undefined) === 'gestion' ? 'gestion' : (import.meta.env.VITE_APP_MODE as string | undefined) === 'client' ? 'client' : 'complet';
/** Adresse du site client (pour « Voir la vitrine » depuis l'application de gestion). */
export const SITE_CLIENT = ((import.meta.env.VITE_SITE_CLIENT_URL as string | undefined) ?? '').replace(/\/$/, '');
export const lienVitrine = (chemin = '/client') => (MODE === 'gestion' && SITE_CLIENT ? `${SITE_CLIENT}${chemin}` : chemin);
