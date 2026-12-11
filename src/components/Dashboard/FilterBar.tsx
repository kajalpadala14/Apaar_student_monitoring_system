import React, { useMemo, useState } from 'react';
import { useStudents } from '../../context/StudentContext';
import { Filter, RotateCcw, ChevronDown, ChevronUp } from 'lucide-react';
import { SURVEY_REASONS, SURVEY_STATUS_OPTIONS } from '../../types/student';

export const FilterBar: React.FC = () => {
  const { students, activeFilters, setActiveFilters, resetFilters, currentUser } = useStudents();
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const isSchoolUser = currentUser?.role === 'SCHOOL_USER';
  const isClusterUser = currentUser?.role === 'CLUSTER_USER';
  const isBlockLocked = isSchoolUser || isClusterUser;
  const isClusterLocked = isSchoolUser || isClusterUser;

  // Extract distinct lists dynamically
  const blocks = useMemo(() => {
    if (isBlockLocked && currentUser?.blockName) {
      return [currentUser.blockName.toUpperCase()];
    }
    const set = new Set<string>();
    students.forEach((s) => {
      if (s.block_name) set.add(s.block_name.toUpperCase());
    });
    return Array.from(set).sort();
  }, [students, isBlockLocked, currentUser]);

  const sankuls = useMemo(() => {
    if (isClusterLocked && currentUser?.clusterName) {
      return [currentUser.clusterName];
    }
    const set = new Set<string>();
    students.forEach((s) => {
      if (activeFilters.block && s.block_name.toUpperCase() !== activeFilters.block.toUpperCase()) return;
      if (s.sankul_name) set.add(s.sankul_name);
    });
    return Array.from(set).sort();
  }, [students, activeFilters.block, isClusterLocked, currentUser]);

  const schools = useMemo(() => {
    if (isSchoolUser && currentUser?.schoolName) {
      return [currentUser.schoolName];
    }
    const set = new Set<string>();
    students.forEach((s) => {
      if (activeFilters.block && s.block_name.toUpperCase() !== activeFilters.block.toUpperCase()) return;
      if (activeFilters.sankul && s.sankul_name !== activeFilters.sankul) return;
      if (s.school_name) set.add(s.school_name);
    });
    return Array.from(set).sort();
  }, [students, activeFilters.block, activeFilters.sankul, isSchoolUser, currentUser]);

  const classes = useMemo(() => {
    const set = new Set<string>();
    students.forEach((s) => {
      if (s.class_name) set.add(s.class_name);
    });
    return Array.from(set).sort();
  }, [students]);

  const reasons = useMemo(() => {
    const set = new Set<string>();
    SURVEY_REASONS.forEach((r) => set.add(r));
    students.forEach((s) => {
      if (s.apaar_pending_reason?.trim()) set.add(s.apaar_pending_reason.trim());
    });
    return Array.from(set);
  }, [students]);

  const activeFilterCount = [
    !isBlockLocked && activeFilters.block,
    !isClusterLocked && activeFilters.sankul,
    !isSchoolUser && activeFilters.school,
    activeFilters.className,
    activeFilters.surveyStatus,
    activeFilters.reason,
    activeFilters.apaarStatus,
  ].filter(Boolean).length;

  const isFiltered = activeFilterCount > 0;

  return (
    <div className="bg-white border border-slate-200/90 rounded-xl p-3 sm:p-4 shadow-2xs">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center space-x-2 text-xs font-semibold text-slate-800 tracking-wide">
          <Filter className="w-3.5 h-3.5 text-blue-700 shrink-0" />
          <span>{isSchoolUser ? 'School Filters' : isClusterUser ? 'Cluster Filters' : 'Dashboard Filters'}</span>
          <span className="text-[11px] text-slate-400 font-normal hidden xs:inline">
            ({isSchoolUser ? 'कक्षा, स्थिति व कारण फ़िल्टर' : isClusterUser ? 'स्कूल, कक्षा, स्थिति व कारण फ़िल्टर' : 'ब्लॉक, संकुल, स्कूल, कक्षा, स्थिति व कारण'})
          </span>
          {isFiltered && (
            <span className="bg-blue-50 text-blue-700 border border-blue-200 text-[10px] px-2 py-0.2 rounded-full font-semibold">
              {activeFilterCount} Active
            </span>
          )}
        </div>

        <div className="flex items-center space-x-2">
          {isFiltered && (
            <button
              onClick={resetFilters}
              className="inline-flex items-center space-x-1 text-xs text-rose-600 hover:text-rose-700 font-medium px-2 py-1 rounded-md hover:bg-rose-50/70 transition-colors cursor-pointer"
              title="फ़िल्टर रीसेट करें"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset</span>
            </button>
          )}

          {/* Mobile Accordion Toggle Button */}
          <button
            onClick={() => setIsMobileOpen(!isMobileOpen)}
            className="sm:hidden inline-flex items-center space-x-1 text-xs text-blue-700 bg-blue-50 hover:bg-blue-100 font-semibold px-2 py-1 rounded-lg border border-blue-200 transition-colors cursor-pointer"
            aria-expanded={isMobileOpen}
          >
            <span>{isMobileOpen ? 'छिपाएँ' : 'फ़िल्टर'}</span>
            {isMobileOpen ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          </button>
        </div>
      </div>

      <div className={`${isMobileOpen ? 'grid' : 'hidden sm:grid'} grid-cols-1 xs:grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7 gap-2.5 sm:gap-3 pt-3`}>
        {/* Block Filter */}
        <div>
          <label className="block text-[11px] font-medium text-slate-600 mb-1">
            Block (ब्लॉक)
          </label>
          <select
            value={isBlockLocked ? currentUser?.blockName || '' : activeFilters.block}
            disabled={isBlockLocked}
            onChange={(e) => setActiveFilters((prev) => ({ ...prev, block: e.target.value, sankul: '', school: '' }))}
            className={`w-full h-9 text-xs border rounded-lg px-2.5 transition-colors truncate ${
              isBlockLocked
                ? 'bg-slate-100 border-slate-200 text-slate-500 cursor-not-allowed'
                : 'bg-slate-50 border-slate-200 text-slate-800 hover:border-slate-300 focus:bg-white focus:border-blue-600 focus:ring-1 focus:ring-blue-600 focus:outline-hidden'
            }`}
          >
            {isBlockLocked ? (
              <option value={currentUser?.blockName || ''}>{currentUser?.blockName || 'Assigned Block'}</option>
            ) : (
              <>
                <option value="">All Blocks (सभी ब्लॉक)</option>
                {blocks.map((b) => (
                  <option key={b} value={b}>{b}</option>
                ))}
              </>
            )}
          </select>
        </div>

        {/* Cluster Filter */}
        <div>
          <label className="block text-[11px] font-medium text-slate-600 mb-1">
            Cluster (संकुल)
          </label>
          <select
            value={isClusterLocked ? currentUser?.clusterName || '' : activeFilters.sankul}
            disabled={isClusterLocked}
            onChange={(e) => setActiveFilters((prev) => ({ ...prev, sankul: e.target.value, school: '' }))}
            className={`w-full h-9 text-xs border rounded-lg px-2.5 transition-colors truncate ${
              isClusterLocked
                ? 'bg-slate-100 border-slate-200 text-slate-500 cursor-not-allowed'
                : 'bg-slate-50 border-slate-200 text-slate-800 hover:border-slate-300 focus:bg-white focus:border-blue-600 focus:ring-1 focus:ring-blue-600 focus:outline-hidden'
            }`}
          >
            {isClusterLocked ? (
              <option value={currentUser?.clusterName || ''}>{currentUser?.clusterName || 'Assigned Cluster'}</option>
            ) : (
              <>
                <option value="">All Clusters ({sankuls.length})</option>
                {sankuls.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </>
            )}
          </select>
        </div>

        {/* School Filter */}
        <div>
          <label className="block text-[11px] font-medium text-slate-600 mb-1">
            School (स्कूल)
          </label>
          <select
            value={isSchoolUser ? currentUser?.schoolName || '' : activeFilters.school}
            disabled={isSchoolUser}
            onChange={(e) => setActiveFilters((prev) => ({ ...prev, school: e.target.value }))}
            className={`w-full h-9 text-xs border rounded-lg px-2.5 transition-colors truncate ${
              isSchoolUser
                ? 'bg-slate-100 border-slate-200 text-slate-500 cursor-not-allowed'
                : 'bg-slate-50 border-slate-200 text-slate-800 hover:border-slate-300 focus:bg-white focus:border-blue-600 focus:ring-1 focus:ring-blue-600 focus:outline-hidden'
            }`}
          >
            {isSchoolUser ? (
              <option value={currentUser?.schoolName || ''}>{currentUser?.schoolName || 'Assigned School'}</option>
            ) : (
              <>
                <option value="">All Schools ({schools.length})</option>
                {schools.map((sc) => (
                  <option key={sc} value={sc}>{sc}</option>
                ))}
              </>
            )}
          </select>
        </div>

        {/* Class Filter */}
        <div>
          <label className="block text-[11px] font-medium text-slate-600 mb-1">
            Class (कक्षा)
          </label>
          <select
            value={activeFilters.className}
            onChange={(e) => setActiveFilters((prev) => ({ ...prev, className: e.target.value }))}
            className="w-full h-9 text-xs bg-slate-50 border border-slate-200 text-slate-800 hover:border-slate-300 focus:bg-white focus:border-blue-600 focus:ring-1 focus:ring-blue-600 focus:outline-hidden rounded-lg px-2.5 transition-colors"
          >
            <option value="">All Classes ({classes.length})</option>
            {classes.map((c) => (
              <option key={c} value={c}>Class {c}</option>
            ))}
          </select>
        </div>

        {/* Survey Status Filter */}
        <div>
          <label className="block text-[11px] font-medium text-slate-600 mb-1">
            Survey Status (स्थिति)
          </label>
          <select
            value={activeFilters.surveyStatus}
            onChange={(e) => setActiveFilters((prev) => ({ ...prev, surveyStatus: e.target.value }))}
            className="w-full h-9 text-xs bg-slate-50 border border-slate-200 text-slate-800 hover:border-slate-300 focus:bg-white focus:border-blue-600 focus:ring-1 focus:ring-blue-600 focus:outline-hidden rounded-lg px-2.5 transition-colors"
          >
            <option value="">All Statuses</option>
            {SURVEY_STATUS_OPTIONS.map((st) => (
              <option key={st} value={st}>{st}</option>
            ))}
          </select>
        </div>

        {/* Reason Filter */}
        <div>
          <label className="block text-[11px] font-medium text-slate-600 mb-1">
            Reason (कारण)
          </label>
          <select
            value={activeFilters.reason}
            onChange={(e) => setActiveFilters((prev) => ({ ...prev, reason: e.target.value }))}
            className="w-full h-9 text-xs bg-slate-50 border border-slate-200 text-slate-800 hover:border-slate-300 focus:bg-white focus:border-blue-600 focus:ring-1 focus:ring-blue-600 focus:outline-hidden rounded-lg px-2.5 transition-colors truncate"
          >
            <option value="">All Reasons ({reasons.length})</option>
            {reasons.map((r) => (
              <option key={r} value={r}>{r}</option>
            ))}
          </select>
        </div>

        {/* APAAR ID Status Filter */}
        <div>
          <label className="block text-[11px] font-medium text-slate-600 mb-1">
            APAAR स्थिति (ID Generated)
          </label>
          <select
            value={activeFilters.apaarStatus || ''}
            onChange={(e) => setActiveFilters((prev) => ({ ...prev, apaarStatus: e.target.value }))}
            className="w-full h-9 text-xs bg-slate-50 border border-slate-200 text-slate-800 hover:border-slate-300 focus:bg-white focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600 focus:outline-hidden rounded-lg px-2.5 transition-colors font-medium"
          >
            <option value="">सभी (All APAAR Status)</option>
            <option value="YES">✓ APAAR बन गई (YES)</option>
            <option value="NO">⏳ APAAR लंबित (NO)</option>
          </select>
        </div>
      </div>
    </div>
  );
};
