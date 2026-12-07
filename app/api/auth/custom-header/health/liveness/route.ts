// Liveness probe for the custom-header case: 200 without any auth, so it says
// nothing about whether a credential works.
export const dynamic = 'force-dynamic'

export function GET() {
  return Response.json({ status: 'ok' })
}
