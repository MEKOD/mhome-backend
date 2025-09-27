import jwt, { SignOptions } from 'jsonwebtoken';
import { env } from '../config/env.js';

export function signJwt<T extends object>(payload: T, expiresIn: string = '7d') {
  const options: SignOptions = { expiresIn: expiresIn as any }; // cast ile hata çözüldü
  return jwt.sign(payload, env.JWT_SECRET as string, options);
}

export function verifyJwt<T = any>(token: string): T {
  return jwt.verify(token, env.JWT_SECRET as string) as T;
}
