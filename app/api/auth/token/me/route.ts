import { NextRequest } from 'next/server'

import { isConfigured, verifyToken } from '@/app/lib/token-login'

// Protected endpoint of the token case: needs the token that
// /api/auth/token/login returns, sent as `Authorization: Bearer <token>`.
// Every way of failing (no header, other scheme, bad signature, malformed,
// expired) gives the same 401, so the response never says why.
export function GET(req: NextRequest) {
  if (!isConfigured()) {
    return Response.json({ error: 'not_configured' }, { status: 500 })
  }

  const match = /^Bearer\s+(\S+)$/i.exec((req.headers.get('authorization') ?? '').trim())
  const claims = match ? verifyToken(match[1]) : null
  if (!claims) {
    return Response.json({ error: 'unauthorized' }, { status: 401, headers: { 'WWW-Authenticate': 'Bearer' } })
  }

  return Response.json({ user: claims.sub, role: claims.role })
}
