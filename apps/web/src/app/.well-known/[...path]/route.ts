/*
 * Any other `/.well-known/...` address: a real 404.
 *
 * Answered as JSON, never as an HTML page. MCP clients look for the OAuth server's metadata at several standard
 * addresses in turn (`/.well-known/oauth-authorization-server/...`, `/.well-known/openid-configuration/...`, then
 * `/api/mcp/oauth/.well-known/openid-configuration`, the one the MCP plugin serves). They only try the next address
 * after a 4xx; an HTML page would stop the sign-in with a JSON parse error.
 */
const notFound = () =>
  Response.json({ error: 'not_found' }, { headers: { 'Cache-Control': 'no-store' }, status: 404 })

export const GET = notFound
