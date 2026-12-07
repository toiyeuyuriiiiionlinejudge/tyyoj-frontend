import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatLocalDateTimeParts,
  localDateTimePartsToUtcIso,
  classifyProblemVisibility,
} from './publishDate.ts';

test('formatLocalDateTimeParts formats instants in local timezone rather than UTC slice', () => {
  const isoUtc = '2026-12-07T14:53:00Z';
  const expected = new Date(isoUtc);
  const expectedDate = `${expected.getFullYear()}-${String(expected.getMonth() + 1).padStart(2, '0')}-${String(expected.getDate()).padStart(2, '0')}`;
  const expectedTime = `${String(expected.getHours()).padStart(2, '0')}:${String(expected.getMinutes()).padStart(2, '0')}`;

  assert.deepEqual(formatLocalDateTimeParts(isoUtc), {
    date: expectedDate,
    time: expectedTime,
  });
});

test('localDateTimePartsToUtcIso round-trips local date and time without +TZ shift', () => {
  const originalIso = '2026-12-07T14:53:00.000Z';
  const parts = formatLocalDateTimeParts(originalIso);
  const roundTripped = localDateTimePartsToUtcIso(parts.date, parts.time);

  assert.equal(roundTripped, originalIso);
  assert.equal(localDateTimePartsToUtcIso('', parts.time), null);
  assert.equal(localDateTimePartsToUtcIso(parts.date, ''), null);
});

test('classifyProblemVisibility accurately distinguishes public, scheduled, org_private, and private', () => {
  const pastIso = new Date(Date.now() - 10 * 60_000).toISOString();
  const futureIso = new Date(Date.now() + 2 * 3600_000).toISOString();
  const pastParts = formatLocalDateTimeParts(pastIso);
  const futureParts = formatLocalDateTimeParts(futureIso);

  assert.equal(
    classifyProblemVisibility({
      is_public: false,
      is_organization_private: false,
      publish_date_part: pastParts.date,
      publish_time_part: pastParts.time,
    }),
    'private',
  );

  assert.equal(
    classifyProblemVisibility({
      is_public: true,
      is_organization_private: true,
      publish_date_part: pastParts.date,
      publish_time_part: pastParts.time,
    }),
    'org_private',
  );

  assert.equal(
    classifyProblemVisibility({
      is_public: true,
      is_organization_private: false,
      publish_date_part: futureParts.date,
      publish_time_part: futureParts.time,
    }),
    'scheduled',
  );

  assert.equal(
    classifyProblemVisibility({
      is_public: true,
      is_organization_private: false,
      publish_date_part: pastParts.date,
      publish_time_part: pastParts.time,
    }),
    'public',
  );

  // Cleared publish date means immediate publish when is_public is true.
  assert.equal(
    classifyProblemVisibility({
      is_public: true,
      is_organization_private: false,
      publish_date_part: '',
      publish_time_part: '',
    }),
    'public',
  );
});
