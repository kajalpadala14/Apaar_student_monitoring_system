import { describe, it, expect } from 'vitest';
import { formatDobToDDMMYYYY } from './dateFormat';

describe('formatDobToDDMMYYYY', () => {
  it('converts JS Date.toString() format from Google Sheets to DD/MM/YYYY', () => {
    expect(formatDobToDDMMYYYY('Sat May 10 2014 05:30:00 GMT+0530 (India Standard Time)')).toBe('10/05/2014');
    expect(formatDobToDDMMYYYY('Sun Aug 18 2013 05:30:00 GMT+0530 (India Standard Time)')).toBe('18/08/2013');
    expect(formatDobToDDMMYYYY('Sat Jan 01 2011 05:30:00 GMT+0530 (India Standard Time)')).toBe('01/01/2011');
    expect(formatDobToDDMMYYYY('Wed Feb 05 2014 05:30:00 GMT+0530 (India Standard Time)')).toBe('05/02/2014');
  });

  it('normalizes DD/MM/YYYY, D/M/YYYY, DD-MM-YYYY, and YYYY-MM-DD', () => {
    expect(formatDobToDDMMYYYY('19/09/2015')).toBe('19/09/2015');
    expect(formatDobToDDMMYYYY('6/1/2013')).toBe('06/01/2013');
    expect(formatDobToDDMMYYYY('16-10-2014')).toBe('16/10/2014');
    expect(formatDobToDDMMYYYY('2014-05-10')).toBe('10/05/2014');
  });

  it('converts ISO UTC timestamps from Google Sheets in IST without off-by-one day', () => {
    expect(formatDobToDDMMYYYY('2014-05-09T18:30:00.000Z')).toBe('10/05/2014');
    expect(formatDobToDDMMYYYY('2013-08-17T18:30:00.000Z')).toBe('18/08/2013');
    expect(formatDobToDDMMYYYY('2014-05-10T00:00:00+05:30')).toBe('10/05/2014');
    expect(formatDobToDDMMYYYY(new Date('2014-05-09T18:30:00.000Z'))).toBe('10/05/2014');
  });

  it('converts Excel serial numbers and additional date formats to DD/MM/YYYY', () => {
    expect(formatDobToDDMMYYYY(41769)).toBe('10/05/2014');
    expect(formatDobToDDMMYYYY('41769')).toBe('10/05/2014');
    expect(formatDobToDDMMYYYY('2014/05/10')).toBe('10/05/2014');
    expect(formatDobToDDMMYYYY('10/05/2014 00:00:00')).toBe('10/05/2014');
    expect(formatDobToDDMMYYYY('05/19/2014')).toBe('19/05/2014');
    expect(formatDobToDDMMYYYY('10-May-2014')).toBe('10/05/2014');
    expect(formatDobToDDMMYYYY('May 10, 2014')).toBe('10/05/2014');
  });

  it('handles empty or nullish values safely', () => {
    expect(formatDobToDDMMYYYY('')).toBe('');
    expect(formatDobToDDMMYYYY('   ')).toBe('');
    expect(formatDobToDDMMYYYY(null)).toBe('');
    expect(formatDobToDDMMYYYY(undefined)).toBe('');
  });
});
