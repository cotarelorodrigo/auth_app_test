// Server side of the token login case: signs and verifies HS256 JWTs with
// node:crypto, so the server keeps no state and every instance can check a
// token issued by another one (needed on Vercel).
//
// The signing key comes from TOKEN_LOGIN_SECRET and is read on every call.
// There is no fallback value on purpose: callers check isConfigured() first.

import { createHmac, timingSafeEqual } from 'node:crypto'

export const TOKEN_TTL_SECONDS = 3600

export type TokenClaims = { sub: string; role: string }

function secret(): string {
  return process.env.TOKEN_LOGIN_SECRET ?? ''
}

/**
 * Tells whether the signing key is set.
 *
 * @returns True when TOKEN_LOGIN_SECRET is a non-empty string.
 */
export function isConfigured(): boolean {
  return secret().length > 0
}

function encode(value: string | Buffer): string {
  return Buffer.from(value).toString('base64url')
}

function signature(signingInput: string): string {
  return encode(createHmac('sha256', secret()).update(signingInput).digest())
}

/**
 * Issues a token for an authenticated user. Assumes isConfigured() is true.
 *
 * @param username - Goes in the `sub` claim.
 * @param role - Goes in the `role` claim.
 * @returns A `header.payload.signature` JWT valid for TOKEN_TTL_SECONDS.
 */
export function signToken(username: string, role: string): string {
  const iat = Math.floor(Date.now() / 1000)
  const header = encode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))
  const payload = encode(JSON.stringify({ sub: username, role, iat, exp: iat + TOKEN_TTL_SECONDS }))
  return `${header}.${payload}.${signature(`${header}.${payload}`)}`
}

/**
 * Checks a token. Assumes isConfigured() is true.
 *
 * @param token - The raw JWT string.
 * @returns The claims, or null for anything that is not a valid, unexpired
 *   HS256 token signed with the current secret. Never throws.
 */
export function verifyToken(token: string): TokenClaims | null {
  try {
    const parts = token.split('.')
    if (parts.length !== 3) return null
    const [header, payload, given] = parts

    const decodedHeader = JSON.parse(Buffer.from(header, 'base64url').toString())
    if (decodedHeader?.alg !== 'HS256') return null

    // Compare the canonical encoding: Buffer.from(x, 'base64url') ignores junk
    // characters, so decoding the given signature would accept altered ones.
    const expected = Buffer.from(signature(`${header}.${payload}`))
    const actual = Buffer.from(given)
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null

    const claims = JSON.parse(Buffer.from(payload, 'base64url').toString())
    if (typeof claims?.sub !== 'string' || typeof claims?.role !== 'string') return null
    if (typeof claims.exp !== 'number' || claims.exp <= Math.floor(Date.now() / 1000)) return null
    return { sub: claims.sub, role: claims.role }
  } catch {
    return null
  }
}
