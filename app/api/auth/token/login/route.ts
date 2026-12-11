import { NextRequest } from 'next/server'

import { TOKEN_TTL_SECONDS, isConfigured, signToken } from '@/app/lib/token-login'
import { USERS } from '@/app/lib/users'

// Login for the token case: checks username + password on the server and
// returns a signed token to send later as `Authorization: Bearer <token>` to
// /api/auth/token/me. It sets no cookies and keeps no session on the server.
export async function POST(req: NextRequest) {
  if (!isConfigured()) {
    return Response.json({ error: 'not_configured' }, { status: 500 })
  }

  const body = await req.json().catch(() => ({}))
  const username = typeof body?.username === 'string' ? body.username : ''
  const password = typeof body?.password === 'string' ? body.password : ''

  const user = Object.hasOwn(USERS, username) ? USERS[username] : undefined
  if (!user || user.password !== password) {
    return Response.json({ error: 'invalid_credentials' }, { status: 401 })
  }

  return Response.json({
    ok: true,
    token: signToken(username, user.role),
    token_type: 'Bearer',
    expires_in: TOKEN_TTL_SECONDS,
  })
}
