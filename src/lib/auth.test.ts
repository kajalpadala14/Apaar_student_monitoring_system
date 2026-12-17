import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  getStoredUser,
  setStoredUser,
  clearStoredUser,
  validateAdminCredentials,
  findSchoolByUdise,
  extractClusterId,
  findClusterById,
  findOperatorByStationId,
  normalizeClusterName,
  validateOperatorCredentials,
} from './auth';
import { CurrentUser, Student } from '../types/student';

describe('auth utilities', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    vi.restoreAllMocks();
  });

  describe('Session Storage (getStoredUser, setStoredUser, clearStoredUser)', () => {
    const mockUser: CurrentUser = {
      name: 'Test School',
      role: 'SCHOOL_USER',
      udiseCode: '22160100101',
      schoolName: 'Govt Primary School',
      blockName: 'Dantewada',
      clusterName: 'Cluster A',
    };

    it('returns null when no session is saved', () => {
      expect(getStoredUser()).toBeNull();
    });

    it('stores user session in both sessionStorage and localStorage', () => {
      setStoredUser(mockUser);
      const retrieved = getStoredUser();
      expect(retrieved).toEqual(mockUser);
    });

    it('clears user session from both storages', () => {
      setStoredUser(mockUser);
      expect(getStoredUser()).toEqual(mockUser);

      clearStoredUser();
      expect(getStoredUser()).toBeNull();
    });

    it('handles JSON parsing errors gracefully', () => {
      sessionStorage.setItem('apaar_dantewada_auth_session', 'invalid json string');
      const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

      const result = getStoredUser();
      expect(result).toBeNull();
      expect(consoleSpy).toHaveBeenCalled();
    });
  });

  describe('validateAdminCredentials', () => {
    it('authenticates valid default admin credentials', () => {
      expect(validateAdminCredentials('admin', 'admin123')).toBe(true);
      expect(validateAdminCredentials('  admin  ', 'admin123')).toBe(true);
    });

    it('rejects invalid username or password', () => {
      expect(validateAdminCredentials('wrongUser', 'admin123')).toBe(false);
      expect(validateAdminCredentials('admin', 'wrongPass')).toBe(false);
      expect(validateAdminCredentials('', '')).toBe(false);
    });
  });

  describe('findSchoolByUdise', () => {
    const mockStudents: Student[] = [
      {
        id: 'STU-001',
        block_name: 'Dantewada',
        sankul_name: 'Sankul 1',
        category: 'Primary',
        school_name: 'PS Dantewada',
        udise_code: '22160100101',
        class_name: '5',
        section: 'A',
        student_pen_number: 'PEN12345',
        student_name_marksheet: 'Rahul Kumar',
        survey_status: 'PENDING',
      },
      {
        id: 'STU-002',
        block_name: 'Geedam',
        sankul_name: 'Sankul 2',
        category: 'Middle',
        school_name: 'MS Geedam',
        udise_code: '22160200202',
        class_name: '8',
        section: 'B',
        student_pen_number: 'PEN67890',
        student_name_marksheet: 'Pooja Sahu',
        survey_status: 'SURVEY COMPLETED',
      },
    ];

    it('returns school user when matching UDISE code is found', () => {
      const user = findSchoolByUdise('22160100101', mockStudents);
      expect(user).not.toBeNull();
      expect(user?.role).toBe('SCHOOL_USER');
      expect(user?.udiseCode).toBe('22160100101');
      expect(user?.schoolName).toBe('PS Dantewada');
      expect(user?.blockName).toBe('Dantewada');
      expect(user?.clusterName).toBe('Sankul 1');
    });

    it('matches UDISE code with whitespace trimming', () => {
      const user = findSchoolByUdise('  22160200202  ', mockStudents);
      expect(user).not.toBeNull();
      expect(user?.schoolName).toBe('MS Geedam');
    });

    it('returns null if UDISE code does not exist in dataset', () => {
      const user = findSchoolByUdise('99999999999', mockStudents);
      expect(user).toBeNull();
    });

    it('returns null when given empty string or empty student array', () => {
      expect(findSchoolByUdise('', mockStudents)).toBeNull();
      expect(findSchoolByUdise('   ', mockStudents)).toBeNull();
      expect(findSchoolByUdise('22160100101', [])).toBeNull();
    });
  });

  describe('extractClusterId & findClusterById', () => {
    const mockStudents: Student[] = [
      {
        id: 'STU-001',
        block_name: 'DANTEWADA',
        sankul_name: 'DHURLI(2216220010)',
        category: 'Primary',
        school_name: 'PS Dhurli',
        udise_code: '22162225901',
        class_name: '3',
        section: 'A',
        student_pen_number: 'PEN11111',
        student_name_marksheet: 'Arun Kadti',
        survey_status: 'PENDING',
      },
      {
        id: 'STU-002',
        block_name: 'GEEDAM',
        sankul_name: 'GODRE',
        category: 'Middle',
        school_name: 'MS Godre',
        udise_code: '22160200202',
        class_name: '7',
        section: 'A',
        student_pen_number: 'PEN22222',
        student_name_marksheet: 'Meena Patel',
        survey_status: 'SURVEY COMPLETED',
      },
    ];

    it('extracts numeric Cluster ID from sankul name with parentheses', () => {
      expect(extractClusterId('DHURLI(2216220010)')).toBe('2216220010');
      expect(extractClusterId('2216220010')).toBe('2216220010');
      expect(extractClusterId('GODRE')).toBe('');
      expect(extractClusterId('')).toBe('');
    });

    it('returns cluster user when matching 10-digit Cluster ID is provided', () => {
      const user = findClusterById('2216220010', mockStudents);
      expect(user).not.toBeNull();
      expect(user?.role).toBe('CLUSTER_USER');
      expect(user?.clusterId).toBe('2216220010');
      expect(user?.clusterName).toBe('DHURLI(2216220010)');
      expect(user?.blockName).toBe('DANTEWADA');
    });

    it('matches Cluster ID with whitespace trimming and supports cluster name fallback', () => {
      const byId = findClusterById('  2216220010  ', mockStudents);
      expect(byId?.clusterName).toBe('DHURLI(2216220010)');

      const byName = findClusterById('godre', mockStudents);
      expect(byName).not.toBeNull();
      expect(byName?.role).toBe('CLUSTER_USER');
      expect(byName?.clusterName).toBe('GODRE');
      expect(byName?.blockName).toBe('GEEDAM');
    });

    it('returns null for unknown or empty Cluster ID', () => {
      expect(findClusterById('9999999999', mockStudents)).toBeNull();
      expect(findClusterById('', mockStudents)).toBeNull();
      expect(findClusterById('   ', mockStudents)).toBeNull();
      expect(findClusterById('2216220010', [])).toBeNull();
    });
  });

  describe('validateOperatorCredentials', () => {
    it('authenticates a valid operator by name and ID (case-insensitive & trimmed)', () => {
      const user = validateOperatorCredentials('  operator 1  ', ' op001 ');
      expect(user).not.toBeNull();
      expect(user?.role).toBe('OPERATOR_USER');
      expect(user?.name).toBe('Operator 1');
      expect(user?.operatorId).toBe('OP001');
    });

    it('rejects invalid operator name, invalid ID, or empty fields', () => {
      expect(validateOperatorCredentials('Unknown', 'OP001')).toBeNull();
      expect(validateOperatorCredentials('Operator 1', 'WRONG')).toBeNull();
      expect(validateOperatorCredentials('', 'OP001')).toBeNull();
      expect(validateOperatorCredentials('Operator 1', '')).toBeNull();
    });

    it('validates against a dynamic operatorsList fetched from Google Sheet', () => {
      const sheetOperators = [
        { name: 'Ramesh Verma', id: 'OP-101' },
        { name: 'Sita Sharma', id: 'OP-102' },
      ];
      const user = validateOperatorCredentials('  ramesh verma ', 'op-101', sheetOperators);
      expect(user).not.toBeNull();
      expect(user?.role).toBe('OPERATOR_USER');
      expect(user?.name).toBe('Ramesh Verma');
      expect(user?.operatorId).toBe('OP-101');

      expect(validateOperatorCredentials('Operator 1', 'OP001', sheetOperators)).toBeNull();
    });

    it('aggregates blockName and clusterNames when operator appears in multiple clusters and supports optional block/cluster filtering', () => {
      const sheetOperators = [
        { sNo: '1', blockName: 'DANTEWADA', clusterName: 'AAWRABHATA', name: 'Sonu Yadav', id: '48001' },
        { sNo: '5', blockName: 'DANTEWADA', clusterName: 'BALOOD', name: 'Sonu Yadav', id: '48001' },
        { sNo: '2', blockName: 'DANTEWADA', clusterName: 'BACHELI', name: 'Kabita Karma', id: '48111' },
      ];

      const userAllClusters = validateOperatorCredentials('sonu yadav', '48001', sheetOperators);
      expect(userAllClusters).not.toBeNull();
      expect(userAllClusters?.blockName).toBe('DANTEWADA');
      expect(userAllClusters?.clusterName).toBe('AAWRABHATA, BALOOD');
      expect(userAllClusters?.clusterNames).toEqual(['AAWRABHATA', 'BALOOD']);

      const userFilteredCluster = validateOperatorCredentials(
        'Sonu Yadav',
        '48001',
        sheetOperators,
        'DANTEWADA',
        'BALOOD'
      );
      expect(userFilteredCluster?.clusterName).toBe('BALOOD');
      expect(userFilteredCluster?.clusterNames).toEqual(['BALOOD']);

      expect(
        validateOperatorCredentials('Sonu Yadav', '48001', sheetOperators, 'GEEDAM', 'BALOOD')
      ).toBeNull();
    });
  });

  describe('findOperatorByStationId & normalizeClusterName', () => {
    it('authenticates operator using Station ID alone and aggregates allotted clusters', () => {
      const sheetOperators = [
        { sNo: '1', blockName: 'DANTEWADA', clusterName: 'AAWRABHATA', name: 'Sonu Yadav', id: '48001' },
        { sNo: '5', blockName: 'DANTEWADA', clusterName: 'BALOOD', name: 'Sonu Yadav', id: '48001' },
        { sNo: '12', blockName: 'DANTEWADA', clusterName: 'DANTEWADA', name: 'Sonu Yadav', id: '48001' },
        { sNo: '2', blockName: 'DANTEWADA', clusterName: 'BACHELI', name: 'Kabita Karma', id: '48111' },
      ];

      const user = findOperatorByStationId('  48001  ', sheetOperators);
      expect(user).not.toBeNull();
      expect(user?.role).toBe('OPERATOR_USER');
      expect(user?.name).toBe('Sonu Yadav');
      expect(user?.operatorId).toBe('48001');
      expect(user?.blockName).toBe('DANTEWADA');
      expect(user?.clusterNames).toEqual(['AAWRABHATA', 'BALOOD', 'DANTEWADA']);

      expect(findOperatorByStationId('99999', sheetOperators)).toBeNull();
      expect(findOperatorByStationId('', sheetOperators)).toBeNull();
    });

    it('normalizes cluster names with trailing numeric IDs to match sheet cluster names', () => {
      expect(normalizeClusterName('AAWRABHATA(2216220026)')).toBe('AAWRABHATA');
      expect(normalizeClusterName('BADEGUDRA (2216150009)')).toBe('BADEGUDRA');
      expect(normalizeClusterName('BACHELI-02(2216220016)')).toBe('BACHELI-02');
      expect(normalizeClusterName('GODRE')).toBe('GODRE');
    });
  });
});
