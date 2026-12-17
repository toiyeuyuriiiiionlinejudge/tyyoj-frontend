import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SITE_BRANDING,
  normalizeSiteBranding,
  shouldApplySiteConfigFetch,
} from '../context/useSiteConfig.ts';

test('normalizeSiteBranding preserves custom navbar_title and empty navbar_subtitle', () => {
  const normalized = normalizeSiteBranding({
    navbar_title: 'Toi Yêu Yuriiiii',
    navbar_subtitle: '',
    site_short_name: 'TYYOJ',
  });
  assert.equal(normalized.navbar_title, 'Toi Yêu Yuriiiii');
  assert.equal(normalized.navbar_subtitle, '');
  assert.equal(normalized.site_name, DEFAULT_SITE_BRANDING.site_name);
});

test('shouldApplySiteConfigFetch rejects stale in-flight fetches after local save', () => {
  assert.equal(shouldApplySiteConfigFetch(1, 1), true);
  assert.equal(shouldApplySiteConfigFetch(1, 2), false);
});
