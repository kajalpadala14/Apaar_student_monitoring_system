import { CurrentUser, Student } from '../types/student';

const AUTH_STORAGE_KEY = 'apaar_dantewada_auth_session';

/**
 * Get current authenticated user session
 */
export function getStoredUser(): CurrentUser | null {
  try {
    const data = sessionStorage.getItem(AUTH_STORAGE_KEY) || localStorage.getItem(AUTH_STORAGE_KEY);
    if (!data) return null;
    return JSON.parse(data) as CurrentUser;
  } catch (err) {
    console.error('Failed to parse auth session:', err);
    return null;
  }
}

/**
 * Save user session on successful login
 */
export function setStoredUser(user: CurrentUser): void {
  try {
    sessionStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(user));
    localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(user));
  } catch (err) {
    console.error('Failed to store auth session:', err);
  }
}

/**
 * Clear user session on logout
 */
export function clearStoredUser(): void {
  try {
    sessionStorage.removeItem(AUTH_STORAGE_KEY);
    localStorage.removeItem(AUTH_STORAGE_KEY);
  } catch (err) {
    console.error('Failed to clear auth session:', err);
  }
}

/**
 * Validate District Admin credentials against .env or secure defaults
 */
export function validateAdminCredentials(username: string, password: string): boolean {
  const adminUser = (import.meta.env.VITE_ADMIN_USERNAME as string) || 'admin';
  const adminPass = (import.meta.env.VITE_ADMIN_PASSWORD as string) || 'admin123';

  return username.trim() === adminUser.trim() && password === adminPass;
}

/**
 * Validate School User by UDISE Code in student dataset
 */
export function findSchoolByUdise(udiseCode: string, allStudents: Student[]): CurrentUser | null {
  const cleanCode = udiseCode.trim();
  if (!cleanCode || !allStudents || allStudents.length === 0) return null;

  const match = allStudents.find((s) => {
    const code = String(s.udise_code || (s as any).udiseCode || '').trim();
    return code === cleanCode;
  });

  if (!match) return null;

  return {
    role: 'SCHOOL_USER',
    name: match.school_name,
    udiseCode: String(match.udise_code || (match as any).udiseCode || cleanCode).trim(),
    schoolName: match.school_name,
    blockName: match.block_name,
    clusterName: match.sankul_name || (match as any).cluster_name || '',
  };
}

/**
 * Extract numeric Cluster ID from sankul/cluster string such as "DHURLI(2216220010)"
 */
export function extractClusterId(clusterValue: string): string {
  const clean = String(clusterValue || '').trim();
  if (!clean) return '';
  const parenMatch = clean.match(/\((\d+)\)\s*$/);
  if (parenMatch) return parenMatch[1];
  if (/^\d+$/.test(clean)) return clean;
  return '';
}

/**
 * Validate Cluster Coordinator by Cluster ID (or exact Cluster Name) in student dataset
 */
export function findClusterById(clusterInput: string, allStudents: Student[]): CurrentUser | null {
  const cleanInput = clusterInput.trim();
  if (!cleanInput || !allStudents || allStudents.length === 0) return null;

  const lowerInput = cleanInput.toLowerCase();

  const match = allStudents.find((s) => {
    const rawCluster = String(s.sankul_name || (s as any).cluster_name || '').trim();
    if (!rawCluster) return false;
    const extractedId = extractClusterId(rawCluster);
    return (extractedId && extractedId === cleanInput) || rawCluster.toLowerCase() === lowerInput;
  });

  if (!match) return null;

  const matchedClusterName = String(match.sankul_name || (match as any).cluster_name || '').trim();
  const matchedClusterId = extractClusterId(matchedClusterName) || cleanInput;

  return {
    role: 'CLUSTER_USER',
    name: matchedClusterName,
    clusterId: matchedClusterId,
    clusterName: matchedClusterName,
    blockName: match.block_name,
  };
}

export interface OperatorCredential {
  id: string;
  name: string;
}

/**
 * Authorized Operator credentials (Name + Operator ID).
 * Update this list with the official operator names and IDs.
 */
export const AUTHORIZED_OPERATORS: OperatorCredential[] = [
  { id: 'OP001', name: 'Operator 1' },
];

/**
 * Validate Operator credentials by Name and Operator ID against Google Sheet list (or fallback list)
 */
export function validateOperatorCredentials(
  name: string,
  operatorId: string,
  operatorsList?: OperatorCredential[]
): CurrentUser | null {
  const cleanName = name.trim();
  const cleanId = operatorId.trim();
  if (!cleanName || !cleanId) return null;

  const sourceList =
    operatorsList && operatorsList.length > 0 ? operatorsList : AUTHORIZED_OPERATORS;

  const match = sourceList.find(
    (op) =>
      op.id.trim().toLowerCase() === cleanId.toLowerCase() &&
      op.name.trim().toLowerCase() === cleanName.toLowerCase()
  );

  if (!match) return null;

  return {
    role: 'OPERATOR_USER',
    name: match.name.trim(),
    operatorId: match.id.trim(),
  };
}
