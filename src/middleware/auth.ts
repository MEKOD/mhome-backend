import type { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

export type AuthedUser = { id: string; email?: string; role: string };
export interface AuthedRequest extends Request {
  user?: AuthedUser;
}

export function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const h = req.headers['authorization'];
  if (!h) return res.status(401).json({ message: 'Unauthorized' });

  const [type, token] = h.split(' ');
  if (type?.toLowerCase() !== 'bearer' || !token) {
    return res.status(401).json({ message: 'Unauthorized' });
  }

  try {
    const payload = jwt.verify(token, env.JWT_SECRET as string) as AuthedUser;
    // normalize role just in case
    req.user = { id: payload.id, email: payload.email, role: String(payload.role).toUpperCase() };
    return next();
  } catch {
    return res.status(401).json({ message: 'Unauthorized' });
  }
}

export function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  if (!req.user) return res.status(401).json({ message: 'Unauthorized' });
  if (String(req.user.role).toUpperCase() !== 'ADMIN') {
    return res.status(403).json({ message: 'Forbidden' });
  }
  return next();
}
