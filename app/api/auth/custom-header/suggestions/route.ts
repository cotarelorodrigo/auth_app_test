import { NextRequest } from 'next/server'
import { timingSafeEqual } from 'node:crypto'

// Custom-header case with a soft denial. There is no login flow: the caller
// already holds a session token and sends it as `Authorization: Bearer <token>`.
// Like the real target this mimics:
//   - no Authorization header at all  -> 401
//   - any Authorization header        -> 200, and the body says who you are:
//       the right token gets a real cohort, anything else gets "UNAUTHED".
// So the status code never tells a good token from garbage: only `cohort` does.
//
// The token is compared as an opaque string. Its `exp` plays no role, the way
// the real server ignores a JWT's 5-minute `exp` while the session lives.

function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a)
  const bb = Buffer.from(b)
  return ba.length === bb.length && timingSafeEqual(ba, bb)
}

export function GET(req: NextRequest) {
  const expected = process.env.CUSTOM_HEADER_TOKEN
  if (!expected) {
    return Response.json({ error: 'not_configured' }, { status: 500 })
  }

  const header = req.headers.get('authorization')
  if (header === null || header.trim() === '') {
    return Response.json({ error: 'unauthorized' }, { status: 401 })
  }

  const match = /^Bearer\s+(\S+)$/i.exec(header.trim())
  if (match && safeEqual(match[1], expected)) {
    return Response.json({ cohort: 'KYC' })
  }

  return Response.json({ cohort: 'UNAUTHED' })
}
