import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CHUNK_4MB,
  CHUNK_8MB,
  IncrementalSha256,
  SINGLE_REQUEST_THRESHOLD_BYTES,
  chooseAdaptiveChunkSize,
  nextAdaptiveConcurrency,
} from './parallelChunkUploader.ts';

test('computes identical SHA-256 across chunked updates matching WebCrypto', async () => {
  const data = new Uint8Array(130_000);
  for (let i = 0; i < data.length; i++) {
    data[i] = (i * 73 + 19) % 256;
  }

  const inc = new IncrementalSha256();
  inc.update(data.subarray(0, 12_345));
  inc.update(data.subarray(12_345, 70_000));
  inc.update(data.subarray(70_000));
  const incHex = inc.digestHex();

  const webDigest = await globalThis.crypto.subtle.digest('SHA-256', data.buffer);
  const webHex = Array.from(new Uint8Array(webDigest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');

  assert.equal(incHex, webHex);

  // Edge case: remainder >= 56 bytes in final block
  const tail60 = new Uint8Array(60).fill(0xab);
  const inc60 = new IncrementalSha256().update(tail60).digestHex();
  const web60 = Array.from(
    new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', tail60.buffer)),
  )
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  assert.equal(inc60, web60);
});

test('chooses adaptive chunk sizes cleanly and respects concurrency ramping/throttling', () => {
  assert.equal(
    chooseAdaptiveChunkSize(SINGLE_REQUEST_THRESHOLD_BYTES),
    SINGLE_REQUEST_THRESHOLD_BYTES,
  );
  assert.equal(chooseAdaptiveChunkSize(20 * 1024 * 1024), CHUNK_4MB);
  assert.equal(chooseAdaptiveChunkSize(120 * 1024 * 1024), CHUNK_8MB);

  assert.equal(nextAdaptiveConcurrency(3, 6, 'success'), 4);
  assert.equal(nextAdaptiveConcurrency(6, 6, 'success'), 6);
  assert.equal(nextAdaptiveConcurrency(6, 6, 'throttle'), 4);
  assert.equal(nextAdaptiveConcurrency(2, 6, 'throttle'), 1);
});
