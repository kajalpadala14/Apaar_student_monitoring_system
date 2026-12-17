import { Student } from '../types/student';
import { formatDobToDDMMYYYY } from './dateFormat';
import type { OperatorCredential } from './auth';

export const DEFAULT_GOOGLE_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbyueMjUUaUDxlA4uvBdGoLU9kZZi8yy_4gxcYyaQzDoVtBFTPZoCEaj2v4BiwfHwXqK/exec';

export function getGoogleScriptUrl(): string {
  const envUrl = import.meta.env.VITE_GOOGLE_SCRIPT_URL as string;
  if (envUrl && envUrl.trim().length > 0) {
    return envUrl.trim();
  }
  return DEFAULT_GOOGLE_SCRIPT_URL;
}

/**
 * Fetch all students from Google Sheets via Code.gs Web App
 */
export async function fetchFromGoogleSheet(customUrl?: string): Promise<Student[]> {
  const url = customUrl || getGoogleScriptUrl();
  if (!url) return [];

  try {
    const res = await fetch(`${url}?action=getStudents`, { credentials: 'omit' });
    if (!res.ok) throw new Error(`HTTP error ${res.status}`);
    const data = await res.json();
    if (data.success && Array.isArray(data.students)) {
      return data.students.map((s: Student) => {
        const dobMarksheet = formatDobToDDMMYYYY(s.dob_marksheet);
        const dobAadhaar = formatDobToDDMMYYYY(s.dob_aadhaar);
        const hasPendingReason = Boolean(s.apaar_pending_reason?.trim());
        const isApaarYes = s.is_apaar_generated === 'YES';
        const isMissingMandatoryDetails =
          !String(s.student_name_aadhaar || '').trim() ||
          !dobMarksheet ||
          !dobAadhaar ||
          !String(s.father_name || '').trim() ||
          !String(s.documents_available || '').trim();

        const resolvedStatus =
          (s.survey_status === 'SURVEY COMPLETED' || s.survey_status === 'RESOLVED') &&
          !isApaarYes &&
          !hasPendingReason &&
          isMissingMandatoryDetails
            ? 'FOLLOW-UP REQUIRED'
            : s.survey_status;

        return {
          ...s,
          dob_marksheet: dobMarksheet,
          dob_aadhaar: dobAadhaar,
          survey_status: resolvedStatus,
        };
      });
    }
    return [];
  } catch (err) {
    console.error('Failed to fetch from Google Sheet:', err);
    throw err;
  }
}

/**
 * Save single student survey response to Google Sheet via Code.gs Web App
 */
export async function saveToGoogleSheet(
  studentPen: string,
  isAadhaarProvided: string,
  isAadhaarVerified: string,
  reason: string,
  rowIndex?: number,
  customUrl?: string,
  udiseCode?: string,
  extraSurveyData?: {
    studentNameMarksheet?: string;
    studentNameAadhaar?: string;
    nameMatchStatus?: string;
    dobMarksheet?: string;
    dobAadhaar?: string;
    dobMatchStatus?: string;
    fatherName?: string;
    districtName?: string;
    documentsAvailable?: string;
    remarks?: string;
    isApaarGenerated?: string;
    operatorRemark?: string;
    operatorName?: string;
    operatorId?: string;
    operatorRemarkDate?: string;
  }
): Promise<boolean> {
  const url = customUrl || getGoogleScriptUrl();
  if (!url) return false;

  try {
    const normalizedExtra = extraSurveyData
      ? {
          ...extraSurveyData,
          ...(extraSurveyData.dobMarksheet !== undefined
            ? { dobMarksheet: formatDobToDDMMYYYY(extraSurveyData.dobMarksheet) }
            : {}),
          ...(extraSurveyData.dobAadhaar !== undefined
            ? { dobAadhaar: formatDobToDDMMYYYY(extraSurveyData.dobAadhaar) }
            : {}),
        }
      : {};

    const payload = {
      action: 'updateSurvey',
      studentPen,
      isAadhaarProvided,
      isAadhaarVerified,
      reason,
      rowIndex,
      udiseCode,
      ...normalizedExtra
    };

    // Google Apps Script requires text/plain or no-cors / standard POST
    await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8'
      },
      body: JSON.stringify(payload),
      credentials: 'omit',
      mode: 'no-cors' // Google Apps Script redirects require mode: no-cors or redirect handling
    });

    return true;
  } catch (err) {
    console.warn('Failed to save to Google Sheet:', err);
    return false;
  }
}

/**
 * Fetch authorized Operators (S.No, Block, Cluster, Name, User ID) from the "Operators" tab in Google Sheet
 */
export async function fetchOperatorsFromGoogleSheet(customUrl?: string): Promise<OperatorCredential[]> {
  const url = customUrl || getGoogleScriptUrl();
  if (!url) return [];

  try {
    const res = await fetch(`${url}?action=getOperators`, { credentials: 'omit' });
    if (!res.ok) throw new Error(`HTTP error ${res.status}`);
    const data = await res.json();
    if (data.success && Array.isArray(data.operators)) {
      return data.operators
        .map((op: any) => {
          const sNo = String(op.sNo || op.sno || op['S.NO.'] || '').trim();
          const blockName = String(
            op.blockName || op.block_name || op['BLOCK NAME'] || op.block || ''
          ).trim();
          const clusterName = String(
            op.clusterName || op.cluster_name || op['CLUSTER NAME'] || op.cluster || ''
          ).trim();
          const name = String(
            op.name || op.Name || op.operatorName || op['OPERATOR NAME'] || ''
          ).trim();
          const id = String(
            op.id || op.ID || op.userId || op['User ID'] || op.operatorId || ''
          ).trim();

          return {
            ...(sNo ? { sNo } : {}),
            ...(blockName ? { blockName } : {}),
            ...(clusterName ? { clusterName } : {}),
            name,
            id,
          };
        })
        .filter((op: OperatorCredential) => op.name.length > 0 && op.id.length > 0);
    }
    return [];
  } catch (err) {
    console.warn('Failed to fetch operators from Google Sheet:', err);
    return [];
  }
}
