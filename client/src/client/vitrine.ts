/** Contenu publié de la vitrine (biens, véhicules, affiches), chargé une fois puis gardé en mémoire. */
import { useEffect, useState } from 'react';
import { ENERGIE_DEFAUT, PRET_DEFAUT, SITE_DEFAUT, definirWhatsapp, type Affiche, type Agent, type Bien, type ParamEnergie, type ParamPret, type Site, type Vehicule } from './data';

const BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
export type Vitrine = { biens: Bien[]; vehicules: Vehicule[]; affiches: Affiche[]; agents?: Agent[]; pret?: ParamPret; site?: Site; energie?: ParamEnergie };
let cache: Vitrine | null = null;
let enCours: Promise<Vitrine> | null = null;

/** Adresse d'un média : fichier du site (/client/…) ou média envoyé depuis l'application (/api/vitrine/media/…). */
export const media = (u?: string | null) => (u && u.startsWith('/api/') ? BASE + u : u ?? '');

export function chargerVitrine(): Promise<Vitrine> {
  if (cache) return Promise.resolve(cache);
  enCours ??= fetch(`${BASE}/api/vitrine`).then((r) => { if (!r.ok) throw new Error(); return r.json(); }).then((v: Vitrine) => { definirWhatsapp(v.site?.whatsapp); return (cache = v); }).finally(() => (enCours = null));
  return enCours;
}

export function useVitrine() {
  const [v, setV] = useState<Vitrine | null>(cache);
  const [erreur, setErreur] = useState(false);
  useEffect(() => { if (!cache) chargerVitrine().then(setV).catch(() => setErreur(true)); }, []);
  return { vitrine: v, erreur };
}

/** Tarifs, coordonnées et conditions des prêts en vigueur (valeurs de repli tant que la vitrine charge). */
export function useReglages() {
  const { vitrine } = useVitrine();
  return { site: vitrine?.site ?? SITE_DEFAUT, pret: vitrine?.pret ?? PRET_DEFAUT, pret_charge: !!vitrine?.pret, energie: vitrine?.energie ?? ENERGIE_DEFAUT };
}
