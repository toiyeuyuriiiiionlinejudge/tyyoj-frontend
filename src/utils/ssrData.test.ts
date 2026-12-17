import test from 'node:test';
import assert from 'node:assert/strict';
import { vi } from '../context/locales/vi.ts';
import { en } from '../context/locales/en.ts';
import { markSsrDataConsumed, peekSsrData } from './ssrData.ts';

test('vi and en locale dictionaries maintain 100% key parity', () => {
  const viKeys = Object.keys(vi).sort();
  const enKeys = Object.keys(en).sort();
  assert.deepEqual(viKeys, enKeys);
  assert.ok(viKeys.length > 500, 'Expected full bilingual dictionary');
});

test('peekSsrData safely returns null when no DOM document exists and respects consume marks', () => {
  assert.equal(peekSsrData('/blog', 'vi'), null);
  markSsrDataConsumed('/blog');
  assert.equal(peekSsrData('/blog', 'vi'), null);
});
