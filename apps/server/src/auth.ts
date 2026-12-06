import type { FastifyReply, FastifyRequest } from 'fastify';
import { SignJWT, jwtVerify } from 'jose';

/**
 * No sign-up wall: the app gets an anonymous account on first use (POST /v1/auth/anonymous)
 * and keeps a long-lived token in secure storage. Phone / Google / Apple linking can be
 * added later on top of the same user id.
 */
export function makeAuth(secret: string) {
  const key = new TextEncoder().encode(secret);
  const ISS = 'diya';

  return {
    async sign(userId: string) {
      return new SignJWT({})
        .setProtectedHeader({ alg: 'HS256' })
        .setSubject(userId)
        .setIssuer(ISS)
        .setIssuedAt()
        .setExpirationTime('365d')
        .sign(key);
    },
    async verify(token: string): Promise<string | null> {
      try {
        const { payload } = await jwtVerify(token, key, { issuer: ISS, algorithms: ['HS256'] });
        return typeof payload.sub === 'string' ? payload.sub : null;
      } catch {
        return null;
      }
    },
  };
}

export type Auth = ReturnType<typeof makeAuth>;

declare module 'fastify' {
  interface FastifyRequest {
    userId: string;
  }
}

export function requireUser(auth: Auth) {
  return async (req: FastifyRequest, reply: FastifyReply) => {
    const h = req.headers.authorization;
    const token = h?.startsWith('Bearer ') ? h.slice(7) : null;
    const uid = token ? await auth.verify(token) : null;
    if (!uid) return reply.code(401).send({ error: 'unauthorized' });
    req.userId = uid;
  };
}
