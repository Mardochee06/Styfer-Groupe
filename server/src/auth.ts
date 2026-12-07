import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';

export type Role = 'DRH' | 'DAF' | 'SECRETARIAT';
export type User = { id: number; email: string; nom: string; role: Role; titre: string };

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

export const requireRole = (...roles: Role[]) => (req: Request, res: Response, next: NextFunction) =>
  roles.includes(req.user.role) ? next() : res.status(403).json({ error: "Action réservée : " + roles.join(' / ') });
