const MONTH_MAP: Record<string, string> = {
  jan: '01',
  feb: '02',
  mar: '03',
  apr: '04',
  may: '05',
  jun: '06',
  jul: '07',
  aug: '08',
  sep: '09',
  oct: '10',
  nov: '11',
  dec: '12',
};

/**
 * Normalize DOB values (including JS Date strings like
 * "Sat May 10 2014 05:30:00 GMT+0530 (India Standard Time)" or "2014-05-10")
 * into "DD/MM/YYYY" format.
 */
export function formatDobToDDMMYYYY(value: unknown): string {
  if (value === null || value === undefined) return '';
  const raw = String(value).trim();
  if (!raw) return '';

  // Already D/M/YYYY or DD/MM/YYYY
  const slashMatch = raw.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (slashMatch) {
    const day = slashMatch[1].padStart(2, '0');
    const month = slashMatch[2].padStart(2, '0');
    const year = slashMatch[3];
    return `${day}/${month}/${year}`;
  }

  // ISO YYYY-MM-DD (optionally with time)
  const isoMatch = raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:T.*)?$/);
  if (isoMatch) {
    const year = isoMatch[1];
    const month = isoMatch[2].padStart(2, '0');
    const day = isoMatch[3].padStart(2, '0');
    return `${day}/${month}/${year}`;
  }

  // JS Date.toString() e.g. "Sat May 10 2014 05:30:00 GMT+0530 (India Standard Time)"
  const jsDateMatch = raw.match(/^[A-Za-z]{3}\s+([A-Za-z]{3})\s+(\d{1,2})\s+(\d{4})\b/);
  if (jsDateMatch) {
    const month = MONTH_MAP[jsDateMatch[1].toLowerCase()];
    const day = jsDateMatch[2].padStart(2, '0');
    const year = jsDateMatch[3];
    if (month) {
      return `${day}/${month}/${year}`;
    }
  }

  return raw;
}
