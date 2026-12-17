import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SITE_BRANDING,
  isBrandingBackendMismatch,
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

test('normalizeSiteBranding falls back to site_short_name when navbar_title is omitted', () => {
  const normalized = normalizeSiteBranding({
    site_name: 'Toi Yêu Yurriiiii',
    site_short_name: 'tyyoj',
  });
  assert.equal(normalized.navbar_title, 'tyyoj');
  assert.equal(normalized.navbar_subtitle, DEFAULT_SITE_BRANDING.navbar_subtitle);
});

test('isBrandingBackendMismatch detects older backend dropping navbar fields', () => {
  assert.equal(
    isBrandingBackendMismatch(
      { site_name: 'Toi Yêu Yurriiiii', site_short_name: 'tyyoj' },
      'Toi Yêu Yurriiiii',
      'Online Judge',
    ),
    true,
  );
  assert.equal(
    isBrandingBackendMismatch(
      { site_name: 'Toi Yêu Yurriiiii', site_short_name: 'tyyoj', navbar_title: 'Toi Yêu Yurriiiii' },
      'Toi Yêu Yurriiiii',
      'Online Judge',
    ),
    false,
  );
});

test('shouldApplySiteConfigFetch rejects stale in-flight fetches after local save', () => {
  assert.equal(shouldApplySiteConfigFetch(1, 1), true);
  assert.equal(shouldApplySiteConfigFetch(1, 2), false);
});
