// Decoy for the custom-header case: it answers 401 to everything, including a
// valid token, so it is no use as a probe for whether a credential works.
export function GET() {
  return Response.json({ error: 'unauthorized' }, { status: 401 })
}
