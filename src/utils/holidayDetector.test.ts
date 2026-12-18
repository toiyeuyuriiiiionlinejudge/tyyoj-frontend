import test from 'node:test';
import assert from 'node:assert/strict';
import { convertSolar2Lunar, detectActiveHoliday } from './holidayDetector.ts';

test('converts Solar dates 2025-2035 to accurate Vietnamese Lunar Tet (Mùng 1 Tết)', () => {
  const tetDates: Array<[number, number, number]> = [
    [29, 1, 2025],
    [17, 2, 2026],
    [6, 2, 2027],
    [26, 1, 2028],
    [13, 2, 2029],
    [2, 2, 2030], // Vietnam (GMT+7): New Moon occurs at ~23:07 GMT+7 on Feb 2 (vs Feb 3 in GMT+8)
    [23, 1, 2031],
    [11, 2, 2032],
    [31, 1, 2033],
    [19, 2, 2034],
    [8, 2, 2035],
  ];
  for (const [d, m, y] of tetDates) {
    const lunar = convertSolar2Lunar(d, m, y, 7);
    assert.equal(lunar.month, 1);
    assert.equal(lunar.day, 1);
    assert.equal(lunar.leap, false);
  }
});

test('detects lunar holidays accurately in GMT+7', () => {
  assert.equal(detectActiveHoliday(new Date('2026-02-17T06:00:00Z'))?.id, 'tet');
  assert.equal(detectActiveHoliday(new Date('2026-03-03T06:00:00Z'))?.id, 'lantern_festival');
  assert.equal(detectActiveHoliday(new Date('2026-09-25T06:00:00Z'))?.id, 'mid_autumn');
});

test('detects solar holidays and returns null on ordinary days', () => {
  assert.equal(detectActiveHoliday(new Date('2026-09-02T06:00:00Z'))?.id, 'vn_national_day');
  assert.equal(detectActiveHoliday(new Date('2026-04-30T06:00:00Z'))?.id, 'vn_reunification');
  assert.equal(detectActiveHoliday(new Date('2026-11-20T06:00:00Z'))?.id, 'vn_teachers_day');
  assert.equal(detectActiveHoliday(new Date('2026-02-14T06:00:00Z'))?.id, 'valentine');
  assert.equal(detectActiveHoliday(new Date('2026-10-31T06:00:00Z'))?.id, 'halloween');
  assert.equal(detectActiveHoliday(new Date('2026-12-25T06:00:00Z'))?.id, 'christmas');
  assert.equal(detectActiveHoliday(new Date('2026-01-01T06:00:00Z'))?.id, 'new_year');
  assert.equal(detectActiveHoliday(new Date('2026-07-15T06:00:00Z')), null);
});
