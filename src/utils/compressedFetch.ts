/**
 * @file Automatic browser-native gzip compression wrapper for large JSON/text POST/PUT requests
 * paired with Axum `RequestDecompressionLayer` (`Content-Encoding: gzip`).
 */

const MIN_COMPRESS_BYTES = 4096;
const BINARY_MIME_RE =
  /^(image\/|video\/|audio\/|application\/(zip|gzip|x-gzip|x-tar|x-xz|pdf|octet-stream|wasm)|font\/)/i;

export function shouldCompressPayload(byteLength: number, contentType?: string): boolean {
  if (byteLength <= MIN_COMPRESS_BYTES) return false;
  if (contentType && BINARY_MIME_RE.test(contentType.trim())) {
    return false;
  }
  return typeof CompressionStream === 'function';
}

export async function gzipUtf8Text(text: string): Promise<Uint8Array | null> {
  if (typeof CompressionStream !== 'function') return null;
  try {
    const rawBytes = new TextEncoder().encode(text);
    const stream = new Blob([rawBytes]).stream().pipeThrough(new CompressionStream('gzip'));
    const buf = await new Response(stream).arrayBuffer();
    return new Uint8Array(buf);
  } catch {
    return null;
  }
}

/**
 * Transparently compresses string request bodies > 4 KiB using browser-native `CompressionStream('gzip')`.
 * Leaves small payloads and binary uploads untouched, and degrades gracefully if CompressionStream is unavailable.
 */
export async function compressedFetch(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<Response> {
  if (!init || typeof init.body !== 'string') {
    return fetch(input, init);
  }

  const headers = new Headers(init.headers);
  if (headers.has('Content-Encoding')) {
    return fetch(input, init);
  }

  const rawBytes = new TextEncoder().encode(init.body);
  const contentType = headers.get('Content-Type') || headers.get('content-type') || 'application/json';
  if (!shouldCompressPayload(rawBytes.byteLength, contentType)) {
    return fetch(input, init);
  }

  const gz = await gzipUtf8Text(init.body);
  if (!gz || gz.byteLength >= rawBytes.byteLength) {
    return fetch(input, init);
  }

  headers.set('Content-Encoding', 'gzip');
  if (!headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const gzBuffer = gz.buffer.slice(gz.byteOffset, gz.byteOffset + gz.byteLength) as ArrayBuffer;
  return fetch(input, {
    ...init,
    headers,
    body: gzBuffer,
  });
}
