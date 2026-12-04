import type { FxGraph } from './types';

/**
 * Self-contained share links: the whole graph JSON is packed into the URL hash
 * (`#fx=<payload>`), so a link needs no backend and survives copy/paste.
 * Payload = tag + base64url data: 'z' = gzip (via CompressionStream), 'r' = raw UTF-8.
 */

export function base64urlEncode(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function base64urlDecode(s: string): Uint8Array {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/');
  const pad = b64.length % 4 ? '='.repeat(4 - (b64.length % 4)) : '';
  const bin = atob(b64 + pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export async function encodeFxShare(g: FxGraph): Promise<string> {
  const bytes = new TextEncoder().encode(JSON.stringify(g));
  if (typeof CompressionStream === 'function') {
    try {
      const cs = new CompressionStream('gzip');
      const buf = await new Response(new Blob([bytes as unknown as BlobPart]).stream().pipeThrough(cs)).arrayBuffer();
      return 'z' + base64urlEncode(new Uint8Array(buf));
    } catch {
      /* fall through to raw */
    }
  }
  return 'r' + base64urlEncode(bytes);
}

/** Decode a share payload; returns null instead of throwing on malformed input. */
export async function decodeFxShare(payload: string): Promise<any | null> {
  try {
    const tag = payload[0];
    const data = payload.slice(1);
    if (!data) return null;
    const bytes = base64urlDecode(data);
    if (tag === 'z') {
      if (typeof DecompressionStream !== 'function') return null;
      const ds = new DecompressionStream('gzip');
      const text = await new Response(new Blob([bytes as unknown as BlobPart]).stream().pipeThrough(ds)).text();
      return JSON.parse(text);
    }
    if (tag === 'r') return JSON.parse(new TextDecoder().decode(bytes));
    return null;
  } catch {
    return null;
  }
}
