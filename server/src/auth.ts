import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { one } from './db.js';

export type Role = 'DRH' | 'DAF' | 'SECRETARIAT' | 'INFORMATIQUE' | 'EMPLOYE';
export type User = { id: number; email: string; nom: string; role: Role; titre: string };

// En production (sans date de démonstration), une clé secrète propre est obligatoire
if (process.env.NODE_ENV === 'production' && !process.env.JWT_SECRET) throw new Error('JWT_SECRET doit être défini en production');
const secret = () => process.env.JWT_SECRET || 'dev-secret';
export const sign = (u: User) => jwt.sign(u, secret(), { expiresIn: '7d' });

declare global {
  namespace Express { interface Request { user: User } }
}

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const token = req.headers.authorization?.replace('Bearer ', '');
  if (!token) return res.status(401).json({ error: 'Non connecté' });
  try {
    req.user = jwt.verify(token, secret()) as User;
    next();
  } catch {
    res.status(401).json({ error: 'Session expirée' });
  }
}

/**
 * Le Service informatique ne voit que ce qui touche au site : publications et contenu (tarifs, coordonnées).
 * Il n'a aucun accès aux données du personnel ni aux finances.
 */
const INFORMATIQUE_AUTORISE = ['/publications', '/site', '/comptes', '/copilote', '/notifs-internes'];
/**
 * À chaque requête : compte toujours actif (un compte désactivé perd l'accès immédiatement),
 * mot de passe provisoire changé, puis cloisonnement du Service informatique.
 */
export async function cloisonner(req: Request, res: Response, next: NextFunction) {
  const u = await one('SELECT actif, doit_changer, role, nom FROM utilisateurs WHERE id = $1', [req.user.id]).catch(() => null);
  if (!u?.actif) return res.status(401).json({ error: 'Compte désactivé ou supprimé' });
  req.user.role = u.role; req.user.nom = u.nom; // un changement de rôle s'applique tout de suite
  if (u.doit_changer) return res.status(403).json({ error: 'Changez d’abord votre mot de passe provisoire', doitChanger: true });
  const permis = (l: string[]) => l.some((p) => req.path === p || req.path.startsWith(p + '/'));
  // Personnel STYFER : uniquement son propre espace
  if (req.user.role === 'EMPLOYE') return permis(['/moi', '/copilote', '/notifs-internes']) ? next() : res.status(403).json({ error: 'Accès réservé à votre espace personnel' });
  if (req.user.role !== 'INFORMATIQUE' || permis(INFORMATIQUE_AUTORISE)) return next();
  res.status(403).json({ error: 'Accès réservé aux directions et au secrétariat' });
}

export const requireRole = (...roles: Role[]) => (req: Request, res: Response, next: NextFunction) =>
  roles.includes(req.user.role) ? next() : res.status(403).json({ error: "Action réservée : " + roles.join(' / ') });

/**
 * Confidentialité, appliquée à toutes les réponses de l'API (un seul point de contrôle) :
 *  - salaires masqués pour le Secrétariat (champs de salaire, montants cités dans les mouvements de carrière) ;
 *  - lignes du journal « Discipline » visibles de la seule Direction RH.
 */
const CHAMPS_SALAIRE = new Set(['salaire', 'salaire_actuel', 'salaire_propose', 'masseSalariale']);
const TEXTES_CARRIERE = new Set(['ancienne', 'nouvelle', 'detail']);
const MONTANT = /\d[\d\s\u202f\u00a0.]*\s?FCFA/g;
function nettoyer(v: unknown, role: Role): unknown {
  if (Array.isArray(v)) return v.filter((x) => role === 'DRH' || !(x && typeof x === 'object' && (x as Record<string, unknown>).domaine === 'Discipline')).map((x) => nettoyer(x, role));
  if (!v || typeof v !== 'object' || v instanceof Date) return v;
  const o = v as Record<string, unknown>;
  const r: Record<string, unknown> = {};
  for (const [k, x] of Object.entries(o)) {
    if (role === 'SECRETARIAT') {
      if (CHAMPS_SALAIRE.has(k)) continue;
      if (typeof x === 'string' && (TEXTES_CARRIERE.has(k) || (k === 'message' && o.domaine === 'Carrières'))) { r[k] = x.replace(MONTANT, '[montant réservé]'); continue; }
    }
    r[k] = nettoyer(x, role);
  }
  return r;
}
export function confidentialite(req: Request, res: Response, next: NextFunction) {
  const role = req.user?.role;
  if (role === 'DRH' || role === 'DAF') {
    if (role === 'DAF') { const json = res.json.bind(res); res.json = (b: unknown) => json(nettoyer(b, role)); }
    return next();
  }
  const json = res.json.bind(res);
  res.json = (b: unknown) => json(nettoyer(b, role));
  next();
}
