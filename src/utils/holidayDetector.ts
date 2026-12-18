/**
 * @file Zero-dependency Solar & Vietnamese Astronomical Lunar Calendar holiday detector
 * (based on Ho Ngoc Duc / Meeus astronomical lunar formulas for GMT+7).
 */

export type HolidayId =
  | 'tet'
  | 'lantern_festival'
  | 'hung_kings'
  | 'mid_autumn'
  | 'vn_reunification'
  | 'vn_national_day'
  | 'vn_teachers_day'
  | 'new_year'
  | 'valentine'
  | 'halloween'
  | 'christmas';

export interface HolidayMotionConfig {
  mode: 'preview' | 'full' | 'gentle';
  speedScale: number;
  densityScale: number;
}

/**
 * Resolves particle speed and density scaling:
 * explicit live previews always animate at full speed, while regular holiday visits
 * soften to gentle slow-motion when `prefers-reduced-motion: reduce` is enabled.
 */
export function resolveHolidayMotionConfig(
  isPreview: boolean,
  prefersReducedMotion: boolean,
): HolidayMotionConfig {
  if (isPreview) {
    return { mode: 'preview', speedScale: 1, densityScale: 1 };
  }
  if (prefersReducedMotion) {
    return { mode: 'gentle', speedScale: 0.45, densityScale: 0.55 };
  }
  return { mode: 'full', speedScale: 1, densityScale: 1 };
}

export interface HolidayPreset {
  id: HolidayId;
  name_vi: string;
  name_en: string;
  calendar: 'lunar' | 'solar';
}

export const ALL_HOLIDAY_PRESETS: HolidayPreset[] = [
  { id: 'tet', name_vi: 'Tết Nguyên Đán', name_en: 'Lunar New Year (Tết)', calendar: 'lunar' },
  { id: 'lantern_festival', name_vi: 'Tết Nguyên Tiêu (Rằm tháng Giêng)', name_en: 'Lantern Festival', calendar: 'lunar' },
  { id: 'hung_kings', name_vi: 'Giỗ Tổ Hùng Vương (10/03 Âm lịch)', name_en: "Hung Kings' Commemoration Day", calendar: 'lunar' },
  { id: 'mid_autumn', name_vi: 'Tết Trung Thu', name_en: 'Mid-Autumn Festival', calendar: 'lunar' },
  { id: 'new_year', name_vi: 'Tết Dương Lịch', name_en: 'New Year', calendar: 'solar' },
  { id: 'valentine', name_vi: 'Lễ Tình Nhân (14/02)', name_en: "Valentine's Day", calendar: 'solar' },
  { id: 'vn_reunification', name_vi: '30/04 - 01/05', name_en: 'Reunification & Labor Day', calendar: 'solar' },
  { id: 'vn_national_day', name_vi: 'Quốc khánh 02/09', name_en: 'Vietnam National Day', calendar: 'solar' },
  { id: 'halloween', name_vi: 'Halloween (31/10)', name_en: 'Halloween', calendar: 'solar' },
  { id: 'vn_teachers_day', name_vi: 'Ngày Nhà giáo Việt Nam (20/11)', name_en: "Vietnam Teachers' Day", calendar: 'solar' },
  { id: 'christmas', name_vi: 'Giáng Sinh (Noel)', name_en: 'Christmas', calendar: 'solar' },
];

const PI = Math.PI;

function INT(d: number): number {
  return Math.floor(d);
}

/** Converts Gregorian calendar date `(dd, mm, yy)` to Julian Day Number. */
export function jdFromDate(dd: number, mm: number, yy: number): number {
  const a = INT((14 - mm) / 12);
  const y = yy + 4800 - a;
  const m = mm + 12 * a - 3;
  let jd = dd + INT((153 * m + 2) / 5) + 365 * y + INT(y / 4) - INT(y / 100) + INT(y / 400) - 32045;
  if (jd < 2299161) {
    jd = dd + INT((153 * m + 2) / 5) + 365 * y + INT(y / 4) - 32083;
  }
  return jd;
}

function newMoon(k: number): number {
  const T = k / 1236.85;
  const T2 = T * T;
  const T3 = T2 * T;
  const dr = PI / 180;
  let Jd1 = 2415020.75933 + 29.53058868 * k + 0.0001178 * T2 - 0.000000155 * T3;
  Jd1 += 0.00033 * Math.sin((166.56 + 132.87 * T - 0.009173 * T2) * dr);
  const M = 359.2242 + 29.10535608 * k - 0.0000333 * T2 - 0.00000347 * T3;
  const Mpr = 306.0253 + 385.81691806 * k + 0.0107306 * T2 + 0.00001236 * T3;
  const F = 21.2964 + 390.67050646 * k - 0.0016528 * T2 - 0.00000239 * T3;
  let C1 = (0.1734 - 0.000393 * T) * Math.sin(M * dr) + 0.0021 * Math.sin(2 * dr * M);
  C1 = C1 - 0.4068 * Math.sin(Mpr * dr) + 0.0161 * Math.sin(dr * 2 * Mpr);
  C1 -= 0.0004 * Math.sin(dr * 3 * Mpr);
  C1 = C1 + 0.0104 * Math.sin(dr * 2 * F) - 0.0051 * Math.sin(dr * (M + Mpr));
  C1 = C1 - 0.0074 * Math.sin(dr * (M - Mpr)) + 0.0004 * Math.sin(dr * (2 * F + M));
  C1 = C1 - 0.0004 * Math.sin(dr * (2 * F - M)) - 0.0006 * Math.sin(dr * (2 * F + Mpr));
  C1 = C1 + 0.0010 * Math.sin(dr * (2 * F - Mpr)) + 0.0005 * Math.sin(dr * (2 * Mpr + M));
  const deltat =
    T < -11
      ? 0.001 + 0.000839 * T + 0.0002261 * T2 - 0.00000845 * T3 - 0.000000081 * T * T3
      : -0.000278 + 0.000265 * T + 0.000262 * T2;
  return Jd1 + C1 - deltat;
}

function getNewMoonDay(k: number, timeZone: number): number {
  return INT(newMoon(k) + 0.5 + timeZone / 24);
}

function sunLongitude(jdn: number): number {
  const T = (jdn - 2451545.0) / 36525;
  const T2 = T * T;
  const dr = PI / 180;
  const M = 357.52910 + 35999.05030 * T - 0.0001559 * T2 - 0.00000048 * T * T2;
  const L0 = 280.46645 + 36000.76983 * T + 0.0003032 * T2;
  let DL = (1.914600 - 0.004817 * T - 0.000014 * T2) * Math.sin(dr * M);
  DL += (0.019993 - 0.000101 * T) * Math.sin(dr * 2 * M) + 0.000290 * Math.sin(dr * 3 * M);
  let L = (L0 + DL) * dr;
  L -= PI * 2 * INT(L / (PI * 2));
  return L;
}

function getSunLongitude(dayNumber: number, timeZone: number): number {
  return INT((sunLongitude(dayNumber - 0.5 - timeZone / 24) / PI) * 6);
}

function getLunarMonth11(yy: number, timeZone: number): number {
  const off = jdFromDate(31, 12, yy) - 2415021;
  const k = INT(off / 29.530588853);
  let nm = getNewMoonDay(k, timeZone);
  const sunLong = getSunLongitude(nm, timeZone);
  if (sunLong >= 9) {
    nm = getNewMoonDay(k - 1, timeZone);
  }
  return nm;
}

function getLeapMonthOffset(a11: number, timeZone: number): number {
  const k = INT((a11 - 2415021.076998695) / 29.530588853 + 0.5);
  let last: number;
  let i = 1;
  let arc = getSunLongitude(getNewMoonDay(k + i, timeZone), timeZone);
  do {
    last = arc;
    i += 1;
    arc = getSunLongitude(getNewMoonDay(k + i, timeZone), timeZone);
  } while (arc !== last && i < 14);
  return i - 1;
}

export interface LunarDate {
  day: number;
  month: number;
  year: number;
  leap: boolean;
}

/** Converts a Solar date `(dd, mm, yy)` into the Vietnamese Lunar calendar `(GMT+7)`. */
export function convertSolar2Lunar(dd: number, mm: number, yy: number, timeZone = 7): LunarDate {
  const dayNumber = jdFromDate(dd, mm, yy);
  const k = INT((dayNumber - 2415021.076998695) / 29.530588853);
  let monthStart = getNewMoonDay(k + 1, timeZone);
  if (monthStart > dayNumber) {
    monthStart = getNewMoonDay(k, timeZone);
  }
  let a11 = getLunarMonth11(yy, timeZone);
  let b11 = a11;
  let lunarYear: number;
  if (a11 >= monthStart) {
    lunarYear = yy;
    a11 = getLunarMonth11(yy - 1, timeZone);
  } else {
    lunarYear = yy + 1;
    b11 = getLunarMonth11(yy + 1, timeZone);
  }
  const lunarDay = dayNumber - monthStart + 1;
  const diff = INT((monthStart - a11) / 29);
  let lunarLeap = false;
  let lunarMonth = diff + 11;
  if (b11 - a11 > 365) {
    const leapMonthDiff = getLeapMonthOffset(a11, timeZone);
    if (diff >= leapMonthDiff) {
      lunarMonth = diff + 10;
      if (diff === leapMonthDiff) {
        lunarLeap = true;
      }
    }
  }
  if (lunarMonth > 12) {
    lunarMonth -= 12;
  }
  if (lunarMonth >= 11 && diff < 4) {
    lunarYear -= 1;
  }
  return { day: lunarDay, month: lunarMonth, year: lunarYear, leap: lunarLeap };
}

/** Extracts local calendar `(day, month, year)` inside the user's IANA timezone (default GMT+7). */
export function extractZonedSolarDate(date: Date, timeZone = 'Asia/Ho_Chi_Minh'): {
  day: number;
  month: number;
  year: number;
} {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date);
    const year = Number(parts.find((p) => p.type === 'year')?.value);
    const month = Number(parts.find((p) => p.type === 'month')?.value);
    const day = Number(parts.find((p) => p.type === 'day')?.value);
    if (year > 0 && month > 0 && day > 0) {
      return { year, month, day };
    }
  } catch {
    // Fallback to local clock if Intl timezone fails
  }
  return {
    day: date.getDate(),
    month: date.getMonth() + 1,
    year: date.getFullYear(),
  };
}

/** Detects which holiday (if any) falls on `date` in `timeZone`. */
export function detectActiveHoliday(
  date: Date = new Date(),
  timeZone = 'Asia/Ho_Chi_Minh',
): HolidayPreset | null {
  const { day, month, year } = extractZonedSolarDate(date, timeZone);
  const lunar = convertSolar2Lunar(day, month, year, 7);

  let detected: HolidayId | null = null;

  // Lunar holidays take priority when overlapping around Jan/Feb
  if (!lunar.leap) {
    if ((lunar.month === 12 && lunar.day >= 29) || (lunar.month === 1 && lunar.day <= 5)) {
      detected = 'tet';
    } else if (lunar.month === 1 && lunar.day === 15) {
      detected = 'lantern_festival';
    } else if (lunar.month === 3 && lunar.day === 10) {
      detected = 'hung_kings';
    } else if (lunar.month === 8 && (lunar.day === 14 || lunar.day === 15)) {
      detected = 'mid_autumn';
    }
  }

  if (!detected) {
    if ((month === 12 && day === 31) || (month === 1 && day === 1)) {
      detected = 'new_year';
    } else if (month === 2 && day === 14) {
      detected = 'valentine';
    } else if ((month === 4 && day === 30) || (month === 5 && day === 1)) {
      detected = 'vn_reunification';
    } else if (month === 9 && day === 2) {
      detected = 'vn_national_day';
    } else if (month === 10 && day === 31) {
      detected = 'halloween';
    } else if (month === 11 && day === 20) {
      detected = 'vn_teachers_day';
    } else if (month === 12 && (day === 24 || day === 25)) {
      detected = 'christmas';
    }
  }

  return detected ? ALL_HOLIDAY_PRESETS.find((p) => p.id === detected) ?? null : null;
}
