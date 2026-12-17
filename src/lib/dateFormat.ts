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

const IST_FORMATTER = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Kolkata',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});

function formatDateInIST(date: Date): string {
  const parts = IST_FORMATTER.formatToParts(date);
  const day = parts.find((p) => p.type === 'day')?.value;
  const month = parts.find((p) => p.type === 'month')?.value;
  const year = parts.find((p) => p.type === 'year')?.value;
  if (day && month && year) {
    return `${day}/${month}/${year}`;
  }
  return '';
}

function formatExcelSerialToDDMMYYYY(serial: number): string {
  // Excel 1900 date system (with 1900 leap-year offset: epoch 1899-12-30)
  const utcMs = Date.UTC(1899, 11, 30) + Math.floor(serial) * 86400000;
  const date = new Date(utcMs);
  if (Number.isNaN(date.getTime())) return '';
  const day = String(date.getUTCDate()).padStart(2, '0');
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const year = String(date.getUTCFullYear());
  return `${day}/${month}/${year}`;
}

/**
 * Normalize DOB values (including JS Date strings, ISO UTC timestamps from
 * Google Sheets, Excel serial numbers, and YYYY-MM-DD / D-M-YYYY strings)
 * into "DD/MM/YYYY" format.
 */
export function formatDobToDDMMYYYY(value: unknown): string {
  if (value === null || value === undefined) return '';

  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? '' : formatDateInIST(value);
  }

  if (typeof value === 'number') {
    if (Number.isFinite(value) && value >= 10000 && value <= 80000) {
      return formatExcelSerialToDDMMYYYY(value);
    }
    return String(value);
  }

  const raw = String(value).trim();
  if (!raw) return '';

  // Excel serial number passed as string (e.g. "41769" or "41769.229166")
  if (/^\d{5}(?:\.\d+)?$/.test(raw)) {
    const serial = Number(raw);
    if (serial >= 10000 && serial <= 80000) {
      return formatExcelSerialToDDMMYYYY(serial);
    }
  }

  // Already D/M/YYYY or DD/MM/YYYY (optionally with trailing time)
  const slashMatch = raw.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})(?:\s.*)?$/);
  if (slashMatch) {
    const first = Number(slashMatch[1]);
    const second = Number(slashMatch[2]);
    // If second part > 12 and first <= 12, input is unambiguously MM/DD/YYYY
    const isMonthFirst = second > 12 && first <= 12;
    const day = String(isMonthFirst ? second : first).padStart(2, '0');
    const month = String(isMonthFirst ? first : second).padStart(2, '0');
    const year = slashMatch[3];
    return `${day}/${month}/${year}`;
  }

  // ISO timestamp with explicit timezone (e.g. "2014-05-09T18:30:00.000Z" from Google Sheets)
  if (/^\d{4}-\d{1,2}-\d{1,2}T.+(?:Z|[+-]\d{2}:?\d{2})$/i.test(raw)) {
    const parsed = new Date(raw);
    if (!Number.isNaN(parsed.getTime())) {
      return formatDateInIST(parsed);
    }
  }

  // ISO YYYY-MM-DD or YYYY/MM/DD (optionally with local time)
  const isoMatch = raw.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})(?:[T\s].*)?$/);
  if (isoMatch) {
    const year = isoMatch[1];
    const month = isoMatch[2].padStart(2, '0');
    const day = isoMatch[3].padStart(2, '0');
    return `${day}/${month}/${year}`;
  }

  // JS Date.toString() e.g. "Sat May 10 2014 05:30:00 GMT+0530 (India Standard Time)"
  const jsDateMatch = raw.match(/^[A-Za-z]{3}\s+([A-Za-z]{3})\s+(\d{1,2})\s+(\d{4})\b/);
  if (jsDateMatch) {
    if (/\b(?:GMT|UTC)[+-]\d{4}\b/i.test(raw)) {
      const parsed = new Date(raw);
      if (!Number.isNaN(parsed.getTime())) {
        return formatDateInIST(parsed);
      }
    }
    const month = MONTH_MAP[jsDateMatch[1].toLowerCase()];
    const day = jsDateMatch[2].padStart(2, '0');
    const year = jsDateMatch[3];
    if (month) {
      return `${day}/${month}/${year}`;
    }
  }

  // DD MMM YYYY / DD-MMM-YYYY (e.g. "10 May 2014", "10-May-2014")
  const dmyTextMatch = raw.match(/^(\d{1,2})[\s\/\-]+([A-Za-z]{3,})[\s\/\-]+(\d{4})$/);
  if (dmyTextMatch) {
    const month = MONTH_MAP[dmyTextMatch[2].slice(0, 3).toLowerCase()];
    const day = dmyTextMatch[1].padStart(2, '0');
    const year = dmyTextMatch[3];
    if (month) {
      return `${day}/${month}/${year}`;
    }
  }

  // MMM DD, YYYY (e.g. "May 10, 2014")
  const mdyTextMatch = raw.match(/^([A-Za-z]{3,})\s+(\d{1,2}),?\s+(\d{4})$/);
  if (mdyTextMatch) {
    const month = MONTH_MAP[mdyTextMatch[1].slice(0, 3).toLowerCase()];
    const day = mdyTextMatch[2].padStart(2, '0');
    const year = mdyTextMatch[3];
    if (month) {
      return `${day}/${month}/${year}`;
    }
  }

  return raw;
}
