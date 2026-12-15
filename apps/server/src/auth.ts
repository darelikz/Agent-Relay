import { createHash, randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import type { SessionRecord, User } from '@agent-relay/core';
import type { AgentRelayState } from '@agent-relay/core';

const scrypt = promisify(scryptCallback);
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export interface PublicUser {
  id: string;
  name: string;
  email: string;
}


export const hashPassword = async (password: string): Promise<string> => {
  const salt = randomBytes(16).toString('hex');
  const derived = (await scrypt(password, salt, 64)) as Buffer;
  return `${salt}:${derived.toString('hex')}`;
};

export const verifyPassword = async (password: string, stored: string): Promise<boolean> => {
  const [salt, hash] = stored.split(':');
  if (!salt || !hash) return false;
  const derived = (await scrypt(password, salt, 64)) as Buffer;
  const expected = Buffer.from(hash, 'hex');
  if (expected.length !== derived.length) return false;
  return timingSafeEqual(derived, expected);
};

export const createSessionToken = () => randomBytes(32).toString('base64url');

export const hashSessionToken = (token: string) =>
  createHash('sha256').update(token).digest('hex');

export const createSessionRecord = (userId: string, token: string): SessionRecord => {
  const now = Date.now();
  return {
    id: `session_${randomBytes(8).toString('hex')}`,
    userId,
    tokenHash: hashSessionToken(token),
    createdAt: new Date(now).toISOString(),
    expiresAt: new Date(now + SESSION_TTL_MS).toISOString(),
  };
};

export const getSessionUser = (state: AgentRelayState, token: string | undefined): User | null => {
  if (!token) return null;
  const tokenHash = hashSessionToken(token);
  const now = Date.now();
  const session = state.sessions.find((item) => {
    if (item.tokenHash !== tokenHash) return false;
    return new Date(item.expiresAt).getTime() > now;
  });
  if (!session) return null;
  return state.users.find((user) => user.id === session.userId) ?? null;
};

export const sanitizeUser = (user: User): PublicUser => ({
  id: user.id,
  name: user.name,
  email: user.email,
});

export const parseCookies = (header: string | undefined): Record<string, string> => {
  if (!header) return {};
  return header.split(';').reduce<Record<string, string>>((cookies, part) => {
    const [name, ...rest] = part.trim().split('=');
    if (!name) return cookies;
    try {
      cookies[name] = decodeURIComponent(rest.join('='));
    } catch {
      cookies[name] = rest.join('=');
    }
    return cookies;
  }, {});
};

export const serializeSessionCookie = (token: string, secure = false): string => {
  const attributes = [
    `agent_relay_session=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`,
  ];
  if (secure) attributes.push('Secure');
  return attributes.join('; ');
};

export const clearSessionCookie = (): string =>
  'agent_relay_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0';
