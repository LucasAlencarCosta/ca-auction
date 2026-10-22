/** Pure helpers for the Socket.IO handshake (no Nest/Prisma imports). */

/** Reads one cookie from a raw `Cookie` header. */
export function readCookie(header: string | undefined | null, name: string): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i < 0 || part.slice(0, i).trim() !== name) continue;
    const raw = part.slice(i + 1).trim().replace(/^"|"$/g, '');
    try { return decodeURIComponent(raw); } catch { return raw; }
  }
  return undefined;
}

/** Extracts a valid lot id from a `lot:join` / `lot:leave` payload; null when malformed. */
export function parseLotId(payload: unknown): string | null {
  if (!payload || typeof payload !== 'object') return null;
  const id = (payload as { lotId?: unknown }).lotId;
  return typeof id === 'string' && id.length > 0 && id.length <= 64 ? id : null;
}
