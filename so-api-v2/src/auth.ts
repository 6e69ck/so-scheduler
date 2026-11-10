import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { jwtVerify, SignJWT } from 'jose';

let processLocalDevSecret: Uint8Array | undefined;

function jwtSecret(): Uint8Array {
  const configured = process.env.JWT_SECRET;
  if (configured) return new TextEncoder().encode(configured);
  if (process.env.NODE_ENV === 'production') {
    throw new Error('JWT_SECRET must be configured in production');
  }
  // Local development tokens expire across process restarts by design.
  processLocalDevSecret ??= randomBytes(32);
  return processLocalDevSecret;
}

export function assertAuthConfiguration(): void {
  jwtSecret();
}

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const hash = scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  try {
    const [salt, key] = storedHash.split(':');
    if (!salt || !key) return false;
    const keyBuffer = Buffer.from(key, 'hex');
    const derivedKey = scryptSync(password, salt, 64);
    return timingSafeEqual(keyBuffer, derivedKey);
  } catch {
    return false;
  }
}

export interface TokenPayload {
  sub: string;
  role: string;
  status: string;
}

export async function createAuthToken(user: { id: string; role: string; status: string }): Promise<string> {
  return new SignJWT({ role: user.role, status: user.status })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(user.id)
    .setIssuedAt()
    .setExpirationTime('30d')
    .sign(jwtSecret());
}

export async function verifyAuthToken(token: string): Promise<TokenPayload | null> {
  try {
    const { payload } = await jwtVerify(token, jwtSecret());
    if (!payload.sub) return null;
    return {
      sub: payload.sub,
      role: (payload.role as string) || 'member',
      status: (payload.status as string) || 'approved',
    };
  } catch {
    return null;
  }
}
