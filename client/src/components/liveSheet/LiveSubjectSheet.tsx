import React, { useState, useEffect, useMemo } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useSocketContext } from '../../context/SocketContext';
import { apiClient } from '../../api/client';
import { Subject, Program, AllocationWindow } from '../../types';
import { Badge } from '../common/Badge';
import { Button } from '../common/Button';
import { Modal } from '../common/Modal';
import { LiveDot } from '../common/LiveDot';
import { Search, Filter, Check, AlertCircle, Clock, BookOpen } from 'lucide-react';

interface LiveSubjectSheetProps {
  isAdminView?: boolean;
}

export const LiveSubjectSheet: React.FC<LiveSubjectSheetProps> = ({ isAdminView = false }) => {
  const { user, refreshProfile } = useAuth();
  const { socket, isConnected } = useSocketContext();

  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [programs, setPrograms] = useState<Program[]>([]);
  const [activeWindow, setActiveWindow] = useState<AllocationWindow | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [selectingSubjectId, setSelectingSubjectId] = useState<string | null>(null);
  const [unselectingSubject, setUnselectingSubject] = useState<Subject | null>(null);
  const [isUnselectingLoading, setIsUnselectingLoading] = useState(false);

  // Search & Filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedProgramId, setSelectedProgramId] = useState('');
  const [selectedSemester, setSelectedSemester] = useState('');
  const [selectedStatus, setSelectedStatus] = useState<'ALL' | 'AVAILABLE' | 'ALLOCATED'>('ALL');

  // Feedback notifications
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  // Track recently updated subject IDs for color-wash flash animation
  const [flashingSubjectIds, setFlashingSubjectIds] = useState<Set<string>>(new Set());

  // Recent Live Activity items
  const [liveActivities, setLiveActivities] = useState<{ text: string; timeIST: string }[]>([]);

  // Fetch initial subjects and academic metadata
  const fetchSheetData = async () => {
    try {
      const [subjectsRes, programsRes, windowRes] = await Promise.all([
        apiClient.get('/subjects/sheet'),
        apiClient.get('/subjects/programs'),
        apiClient.get('/window/active'),
      ]);

      if (subjectsRes.data.success) {
        setSubjects(subjectsRes.data.subjects);
      }
      if (programsRes.data.success) {
        setPrograms(programsRes.data.programs);
      }
      if (windowRes.data.success) {
        setActiveWindow(windowRes.data.window);
      }
    } catch (err) {
      console.error('[Fetch Sheet Error]:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchSheetData();
  }, []);

  // Listen to authoritative real-time socket events
  useEffect(() => {
    const handleStatusUpdate = (payload: any) => {
      setSubjects((prev) =>
        prev.map((sub) => {
          if (sub._id === payload.subjectId) {
            return {
              ...sub,
              status: payload.status,
              capacity: payload.capacity,
              allocatedFaculty: payload.allocatedFaculty,
            };
          }
          return sub;
        })
      );

      // Trigger flash animation
      setFlashingSubjectIds((prev) => new Set(prev).add(payload.subjectId));
      setTimeout(() => {
        setFlashingSubjectIds((prev) => {
          const next = new Set(prev);
          next.delete(payload.subjectId);
          return next;
        });
      }, 1000);

      // Add to live activity
      if (payload.lastAllocation) {
        setLiveActivities((prev) => [
          {
            text: `${payload.code || payload.name} selected by ${payload.lastAllocation.facultyName}`,
            timeIST: payload.lastAllocation.timeIST,
          },
          ...prev.slice(0, 4),
        ]);
      }
    };

    const handleWindowUpdate = (payload: any) => {
      setActiveWindow((prev) => (prev ? { ...prev, status: payload.status } : null));
      fetchSheetData();
    };

    const handleLiveActivity = (payload: any) => {
      setLiveActivities((prev) => [
        { text: payload.message, timeIST: payload.timestampIST },
        ...prev.slice(0, 4),
      ]);
    };

    socket.on('subject:status-updated', handleStatusUpdate);
    socket.on('allocation:window-updated', handleWindowUpdate);
    socket.on('live-activity:event', handleLiveActivity);

    return () => {
      socket.off('subject:status-updated', handleStatusUpdate);
      socket.off('allocation:window-updated', handleWindowUpdate);
      socket.off('live-activity:event', handleLiveActivity);
    };
  }, [socket]);

  // Handle Faculty FCFS Subject Selection
  const handleSelectSubject = async (subject: Subject) => {
    if (user?.role !== 'FACULTY') return;

    setSelectingSubjectId(subject._id);
    setToast(null);

    try {
      const res = await apiClient.post('/allocations/select', {
        subjectId: subject._id,
      });

      if (res.data.success) {
        setToast({
          type: 'success',
          message: `Successfully allocated: ${subject.code || subject.name}`,
        });
        await refreshProfile();
      }
    } catch (err: any) {
      const errorCode = err.response?.data?.error;
      const apiMessage = err.response?.data?.message;
      let displayMessage = apiMessage || 'This subject has just been allocated to another faculty member.';

      if (errorCode === 'FACULTY_SUBJECT_LIMIT_REACHED') {
        displayMessage = 'Subject selection limit reached. You can select a maximum of 4 subjects.';
      } else if (errorCode === 'FACULTY_CLASS_THEORY_LIMIT') {
        displayMessage = 'Only one theory subject per class is allowed. Labs can be added.';
      }

      setToast({
        type: 'error',
        message: displayMessage,
      });
    } finally {
      setSelectingSubjectId(null);
    }
  };

  // Handle Faculty Unselect / Voluntary Release
  const handleConfirmUnselect = async () => {
    if (!unselectingSubject || user?.role !== 'FACULTY') return;

    setIsUnselectingLoading(true);
    setToast(null);

    try {
      const res = await apiClient.post('/allocations/unselect', {
        subjectId: unselectingSubject._id,
      });

      if (res.data.success) {
        setToast({
          type: 'success',
          message: `Successfully released: ${unselectingSubject.code || unselectingSubject.name}`,
        });
        setUnselectingSubject(null);
        await refreshProfile();
        await fetchSheetData();
      }
    } catch (err: any) {
      const message =
        err.response?.data?.message || 'Failed to release subject.';
      setToast({
        type: 'error',
        message,
      });
    } finally {
      setIsUnselectingLoading(false);
    }
  };

  // Count how many subjects current faculty has confirmed allocations for
  const facultyAllocatedCount = useMemo(() => {
    if (!user || user.role !== 'FACULTY') return 0;
    return subjects.filter((sub) =>
      sub.allocatedFaculty?.some((af) => String(af.facultyId) === String(user.id || user._id))
    ).length;
  }, [subjects, user]);

  const maxSubjectLimit = 4;
  const isLimitReached = facultyAllocatedCount >= maxSubjectLimit;

  // Classes (semesterId._id) where the logged-in faculty already holds a theory subject (type !== 'LAB')
  const facultyTheoryClassIds = useMemo(() => {
    const classIds = new Set<string>();
    if (!user || user.role !== 'FACULTY') return classIds;
    const myId = String(user.id || user._id);

    for (const sub of subjects) {
      if (sub.type === 'LAB') continue;
      const heldByMe = sub.allocatedFaculty?.some((af) => String(af.facultyId) === myId);
      const semId = sub.semesterId?._id ?? (typeof sub.semesterId === 'string' ? sub.semesterId : undefined);
      if (heldByMe && semId) {
        classIds.add(String(semId));
      }
    }
    return classIds;
  }, [subjects, user]);

  const isClassTheoryBlocked = (sub: Subject, isAllocatedToMe: boolean) => {
    if (sub.type === 'LAB' || isAllocatedToMe) return false;
    const semId = sub.semesterId?._id ?? (typeof sub.semesterId === 'string' ? sub.semesterId : undefined);
    return Boolean(semId && facultyTheoryClassIds.has(String(semId)));
  };

  // Filtered subjects
  const filteredSubjects = useMemo(() => {
    return subjects.filter((sub) => {
      // Program filter
      if (selectedProgramId && sub.programId?._id !== selectedProgramId) {
        return false;
      }

      // Semester filter
      if (selectedSemester && String(sub.semesterId?.semesterNumber) !== selectedSemester) {
        return false;
      }

      // Status filter
      if (selectedStatus === 'AVAILABLE' && sub.status !== 'AVAILABLE') {
        return false;
      }
      if (selectedStatus === 'ALLOCATED' && sub.status !== 'ALLOCATED') {
        return false;
      }

      // Search filter
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const codeMatch = sub.code?.toLowerCase().includes(query);
        const nameMatch = sub.name?.toLowerCase().includes(query);
        const progMatch = sub.programId?.name?.toLowerCase().includes(query);
        return codeMatch || nameMatch || progMatch;
      }

      return true;
    });
  }, [subjects, selectedProgramId, selectedSemester, selectedStatus, searchQuery]);

  const isWindowOpen = activeWindow?.status === 'OPEN' || activeWindow?.status === 'CLOSING_SOON';

  return (
    <div className="space-y-4">
      {/* Faculty Quota & Status Banner */}
      {!isAdminView && user?.role === 'FACULTY' && (
        <div
          data-testid="faculty-quota-card"
          className={`p-4 rounded-xs border transition-all ${
            isLimitReached
              ? 'bg-amber-50/70 border-amber-300 text-amber-950'
              : 'bg-white border-[#E5E5E5] text-[#1A1A1A] shadow-xs'
          }`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#737373] block">
                My Subject Selections
              </span>
              <div className="flex items-center gap-2.5 mt-1">
                <span className="text-xl sm:text-2xl font-bold font-editorial">
                  {facultyAllocatedCount} / {maxSubjectLimit} Subjects Selected
                </span>
                {isLimitReached ? (
                  <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
                    Selection Limit Reached
                  </span>
                ) : (
                  <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-300">
                    {maxSubjectLimit - facultyAllocatedCount} Available
                  </span>
                )}
              </div>
            </div>

            <div className="text-xs text-[#525252] sm:text-right">
              {isLimitReached ? (
                <p className="font-semibold text-amber-900">
                  Maximum allocation limit reached ({maxSubjectLimit}/{maxSubjectLimit}). Selection is disabled.
                </p>
              ) : (
                <p>
                  You can select up to <strong>{maxSubjectLimit} subjects</strong> during the active allocation window.
                </p>
              )}
            </div>
          </div>

          <div className="w-full bg-[#E5E5E5] h-1.5 rounded-full mt-3 overflow-hidden">
            <div
              className={`h-full transition-all duration-300 ${
                isLimitReached ? 'bg-amber-600' : 'bg-gbu-maroon'
              }`}
              style={{ width: `${Math.min(100, (facultyAllocatedCount / maxSubjectLimit) * 100)}%` }}
            />
          </div>
        </div>
      )}

      {/* Toast Alert */}
      {toast && (
        <div
          role="alert"
          className={`p-3 rounded-xs text-sm font-medium flex items-center justify-between shadow-sm transition-all ${
            toast.type === 'success'
              ? 'bg-emerald-50 text-emerald-900 border border-emerald-300'
              : 'bg-rose-50 text-rose-900 border border-rose-300'
          }`}
        >
          <div className="flex items-center gap-2">
            {toast.type === 'success' ? (
              <Check className="w-4 h-4 text-emerald-700 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-700 shrink-0" />
            )}
            <span>{toast.message}</span>
          </div>
          <button
            onClick={() => setToast(null)}
            className="text-xs underline hover:opacity-80 ml-4 font-semibold"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Quiet Live Activity Stream */}
      {liveActivities.length > 0 && (
        <div className="bg-[#FAFAF9] border border-[#E5E5E5] rounded-xs px-3.5 py-2 flex items-center gap-3 text-xs text-[#525252] overflow-x-auto">
          <span className="font-semibold text-[#1A1A1A] shrink-0 flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-gbu-maroon" /> Live Activity:
          </span>
          <div className="flex items-center gap-4 divide-x divide-[#E5E5E5]">
            {liveActivities.map((act, idx) => (
              <span key={idx} className={idx > 0 ? 'pl-4 shrink-0' : 'shrink-0'}>
                <span className="font-mono text-[11px] text-[#737373] mr-1.5">{act.timeIST.split(',')[1] || act.timeIST}</span>
                <span className="text-[#1A1A1A] font-medium">{act.text}</span>
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Sheet Control Bar: Search & Filters */}
      <div className="bg-white border border-[#E5E5E5] p-3.5 rounded-xs space-y-3 shadow-xs">
        <div className="flex flex-col md:flex-row gap-3 items-center justify-between">
          {/* Search Input */}
          <div className="relative w-full md:w-80">
            <Search className="w-4 h-4 text-[#A8A29E] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search by Course Code or Name..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 text-xs bg-[#FAFAF9] border border-[#E5E5E5] rounded-xs focus-ring placeholder-[#A8A29E] text-[#1A1A1A]"
            />
          </div>

          {/* Filter Dropdowns */}
          <div className="flex flex-wrap items-center gap-2.5 w-full md:w-auto">
            {/* Program Filter */}
            <select
              value={selectedProgramId}
              onChange={(e) => setSelectedProgramId(e.target.value)}
              aria-label="Filter by Programme"
              className="px-2.5 py-1.5 text-xs bg-[#FAFAF9] border border-[#E5E5E5] rounded-xs text-[#1A1A1A] focus-ring"
            >
              <option value="">All Programmes ({programs.length})</option>
              {programs.map((p) => (
                <option key={p._id} value={p._id}>
                  {p.name}
                </option>
              ))}
            </select>

            {/* Semester Filter */}
            <select
              value={selectedSemester}
              onChange={(e) => setSelectedSemester(e.target.value)}
              aria-label="Filter by Semester"
              className="px-2.5 py-1.5 text-xs bg-[#FAFAF9] border border-[#E5E5E5] rounded-xs text-[#1A1A1A] focus-ring"
            >
              <option value="">All Semesters</option>
              <option value="1">Semester 1</option>
              <option value="3">Semester 3</option>
              <option value="5">Semester 5</option>
              <option value="7">Semester 7</option>
            </select>

            {/* Availability Filter */}
            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value as any)}
              aria-label="Filter by Status"
              className="px-2.5 py-1.5 text-xs bg-[#FAFAF9] border border-[#E5E5E5] rounded-xs text-[#1A1A1A] focus-ring"
            >
              <option value="ALL">All Statuses</option>
              <option value="AVAILABLE">Available Only</option>
              <option value="ALLOCATED">Taken / Allocated</option>
            </select>

            {/* Result count */}
            <span className="text-xs text-[#737373] ml-auto md:ml-2">
              Showing <strong>{filteredSubjects.length}</strong> subjects
            </span>
          </div>
        </div>
      </div>

      {/* Main Table / Mobile Card Layout */}
      {isLoading ? (
        <div className="p-8 text-center bg-white border border-[#E5E5E5] rounded-xs text-sm text-[#737373]">
          Loading authoritative live subject allocation sheet...
        </div>
      ) : filteredSubjects.length === 0 ? (
        <div className="p-12 text-center bg-white border border-[#E5E5E5] rounded-xs">
          <BookOpen className="w-8 h-8 text-[#A8A29E] mx-auto mb-2" />
          <h3 className="text-sm font-semibold text-[#1A1A1A]">No Subjects Found</h3>
          <p className="text-xs text-[#737373] mt-1">Try adjusting your program, semester, or search query.</p>
        </div>
      ) : (
        <>
          {/* DESKTOP VIEW: Clean institutional data sheet */}
          <div className="hidden lg:block overflow-x-auto bg-white border border-[#E5E5E5] rounded-xs shadow-xs">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#FAFAF9] border-b border-[#E5E5E5] text-[#525252] font-semibold">
                  <th className="py-2.5 px-3 w-12 text-center">S.No.</th>
                  <th className="py-2.5 px-3 w-28">Course Code</th>
                  <th className="py-2.5 px-3">Course Name</th>
                  <th className="py-2.5 px-3 w-36">Programme</th>
                  <th className="py-2.5 px-3 w-24 text-center">Sem / Sec</th>
                  <th className="py-2.5 px-3 w-16 text-center">Credits</th>
                  <th className="py-2.5 px-3 w-28 text-center">Status</th>
                  <th className="py-2.5 px-3 w-48">Allocated Faculty</th>
                  {!isAdminView && <th className="py-2.5 px-3 w-28 text-center">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E5E5]">
                {filteredSubjects.map((sub, index) => {
                  const isFlashing = flashingSubjectIds.has(sub._id);
                  const isAvailable = sub.status === 'AVAILABLE';
                  const allocatedInfo = sub.allocatedFaculty?.[0];
                  const isAllocatedToMe = Boolean(
                    user && sub.allocatedFaculty?.some((af) => String(af.facultyId) === String(user.id || user._id))
                  );
                  const isSelecting = selectingSubjectId === sub._id;

                  return (
                    <tr
                      key={sub._id}
                      className={`hover:bg-[#FAFAF9] transition-colors ${
                        isFlashing ? 'animate-row-flash' : ''
                      } ${isAllocatedToMe ? 'bg-emerald-50/40' : ''}`}
                    >
                      <td className="py-2.5 px-3 text-center text-[#737373] font-mono">{index + 1}</td>
                      <td className="py-2.5 px-3 font-mono font-semibold text-gbu-maroon">
                        {sub.code || <span className="text-[#A8A29E] font-normal">Elective</span>}
                      </td>
                      <td className="py-2.5 px-3 font-medium text-[#1A1A1A]">
                        {sub.name}
                        {sub.type === 'LAB' && (
                          <span className="ml-1.5 text-[10px] bg-sky-50 text-sky-800 border border-sky-200 px-1 py-0.5 rounded-xs">
                            LAB
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-[#525252]">{sub.programId?.name || sub.sheetName}</td>
                      <td className="py-2.5 px-3 text-center text-[#525252]">
                        Sem {sub.semesterId?.semesterNumber} ({sub.semesterId?.section || 'A'})
                      </td>
                      <td className="py-2.5 px-3 text-center font-medium text-[#1A1A1A]">{sub.credits}</td>
                      <td className="py-2.5 px-3 text-center">
                        <Badge
                          variant={
                            sub.status === 'AVAILABLE'
                              ? 'available'
                              : sub.status === 'ALLOCATED'
                              ? 'allocated'
                              : 'locked'
                          }
                        >
                          {sub.status === 'AVAILABLE' ? 'Available' : sub.status === 'ALLOCATED' ? 'Taken' : 'Locked'}
                        </Badge>
                      </td>
                      <td className="py-2.5 px-3">
                        {allocatedInfo ? (
                          <div>
                            <span className="font-semibold text-[#1A1A1A] block">
                              {allocatedInfo.facultyName}
                              {isAllocatedToMe && (
                                <span className="ml-1 text-[10px] text-emerald-700 font-bold">(You)</span>
                              )}
                            </span>
                            <span className="text-[11px] text-[#737373] block">
                              {allocatedInfo.allocatedAtIST ? allocatedInfo.allocatedAtIST.split(',')[1] : ''}
                            </span>
                          </div>
                        ) : (
                          <span className="text-[#A8A29E] italic">—</span>
                        )}
                      </td>
                      {!isAdminView && (
                        <td className="py-2.5 px-3 text-center">
                          {isAllocatedToMe ? (
                            <Button
                              size="sm"
                              variant="danger"
                              disabled={!isWindowOpen || isSelecting || isUnselectingLoading}
                              onClick={() => setUnselectingSubject(sub)}
                              title={
                                !isWindowOpen
                                  ? 'Allocation Window is closed'
                                  : 'Release your allocation for this subject'
                              }
                              className="w-full text-xs font-semibold py-1 min-h-[30px]"
                            >
                              Unselect
                            </Button>
                          ) : isLimitReached ? (
                            <Button
                              size="sm"
                              variant="secondary"
                              disabled={true}
                              title="Subject selection limit reached. You can select a maximum of 4 subjects."
                              className="w-full text-xs font-semibold py-1 min-h-[30px] opacity-60 cursor-not-allowed"
                            >
                              Limit Reached
                            </Button>
                          ) : isAvailable && isClassTheoryBlocked(sub, isAllocatedToMe) ? (
                            <Button
                              size="sm"
                              variant="secondary"
                              disabled={true}
                              title="You have already selected a theory subject in this class. Only one theory subject per class is allowed (labs are exempt)."
                              className="w-full text-xs font-semibold py-1 min-h-[30px] opacity-60 cursor-not-allowed"
                            >
                              Theory already selected in this class
                            </Button>
                          ) : (
                            <Button
                              size="sm"
                              variant={isAvailable ? 'primary' : 'secondary'}
                              disabled={!isAvailable || !isWindowOpen || isSelecting}
                              isLoading={isSelecting}
                              onClick={() => handleSelectSubject(sub)}
                              title={
                                !isWindowOpen
                                  ? 'Allocation Window is closed'
                                  : !isAvailable
                                  ? 'Subject is already taken'
                                  : 'Claim this subject on FCFS basis'
                              }
                              className="w-full text-xs font-semibold py-1 min-h-[30px]"
                            >
                              {isAvailable ? 'Select' : 'Taken'}
                            </Button>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* MOBILE & TABLET VIEW: Responsive Stacked Cards */}
          <div className="lg:hidden grid grid-cols-1 md:grid-cols-2 gap-3">
            {filteredSubjects.map((sub, index) => {
              const isFlashing = flashingSubjectIds.has(sub._id);
              const isAvailable = sub.status === 'AVAILABLE';
              const allocatedInfo = sub.allocatedFaculty?.[0];
              const isAllocatedToMe = Boolean(
                user && sub.allocatedFaculty?.some((af) => String(af.facultyId) === String(user.id || user._id))
              );
              const isSelecting = selectingSubjectId === sub._id;

              return (
                <div
                  key={sub._id}
                  className={`bg-white border p-4 rounded-xs shadow-xs space-y-3 transition-colors ${
                    isFlashing ? 'animate-row-flash' : ''
                  } ${isAllocatedToMe ? 'border-emerald-300 bg-emerald-50/20' : 'border-[#E5E5E5]'}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="font-mono text-xs font-bold text-gbu-maroon block">
                        {sub.code || 'Elective Course'}
                      </span>
                      <h4 className="text-sm font-bold text-[#1A1A1A] mt-0.5">{sub.name}</h4>
                      <p className="text-xs text-[#525252] mt-0.5">
                        {sub.programId?.name} &bull; Sem {sub.semesterId?.semesterNumber} (Sec {sub.semesterId?.section})
                      </p>
                    </div>
                    <Badge
                      variant={
                        sub.status === 'AVAILABLE'
                          ? 'available'
                          : sub.status === 'ALLOCATED'
                          ? 'allocated'
                          : 'locked'
                      }
                    >
                      {sub.status === 'AVAILABLE' ? 'Available' : 'Taken'}
                    </Badge>
                  </div>

                  <div className="flex items-center justify-between text-xs text-[#737373] border-t border-[#F0F0F0] pt-2">
                    <span>Credits: <strong className="text-[#1A1A1A]">{sub.credits}</strong></span>
                    {allocatedInfo ? (
                      <span className="text-[#1A1A1A]">
                        Taken by: <strong>{allocatedInfo.facultyName}</strong>
                      </span>
                    ) : (
                      <span className="text-emerald-700 font-semibold">Available for Selection</span>
                    )}
                  </div>

                  {!isAdminView && (
                    <div className="pt-1">
                      {isAllocatedToMe ? (
                        <Button
                          variant="danger"
                          disabled={!isWindowOpen || isSelecting || isUnselectingLoading}
                          onClick={() => setUnselectingSubject(sub)}
                          title={
                            !isWindowOpen
                              ? 'Allocation Window is closed'
                              : 'Release your allocation for this subject'
                          }
                          className="w-full min-h-[44px] text-xs font-semibold"
                        >
                          Unselect Subject
                        </Button>
                      ) : isLimitReached ? (
                        <Button
                          variant="secondary"
                          disabled={true}
                          title="Subject selection limit reached. You can select a maximum of 4 subjects."
                          className="w-full min-h-[44px] text-xs font-semibold opacity-60 cursor-not-allowed"
                        >
                          Limit Reached
                        </Button>
                      ) : isAvailable && isClassTheoryBlocked(sub, isAllocatedToMe) ? (
                        <Button
                          variant="secondary"
                          disabled={true}
                          title="You have already selected a theory subject in this class. Only one theory subject per class is allowed (labs are exempt)."
                          className="w-full min-h-[44px] text-xs font-semibold opacity-60 cursor-not-allowed"
                        >
                          Theory already selected in this class
                        </Button>
                      ) : (
                        <Button
                          variant={isAvailable ? 'primary' : 'secondary'}
                          disabled={!isAvailable || !isWindowOpen || isSelecting}
                          isLoading={isSelecting}
                          onClick={() => handleSelectSubject(sub)}
                          className="w-full min-h-[44px] text-xs font-semibold"
                        >
                          {isAvailable ? 'Select' : 'Subject Already Taken'}
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Unselect Confirmation Modal */}
      <Modal
        isOpen={!!unselectingSubject}
        onClose={() => !isUnselectingLoading && setUnselectingSubject(null)}
        title="Unselect Subject?"
        maxWidth="md"
      >
        {unselectingSubject && (
          <div className="space-y-4">
            <p className="text-xs text-[#525252] leading-relaxed">
              Are you sure you want to release this subject? It will become available for other faculty members to select.
            </p>

            <div className="p-3.5 bg-[#FAFAF9] border border-[#E5E5E5] rounded-xs space-y-2 text-xs">
              <div className="flex justify-between items-center border-b border-[#E5E5E5] pb-2">
                <span className="text-[#737373] font-semibold uppercase text-[10px]">Course Code</span>
                <span className="font-mono font-bold text-gbu-maroon">{unselectingSubject.code || 'Elective Course'}</span>
              </div>
              <div className="flex justify-between items-center border-b border-[#E5E5E5] pb-2">
                <span className="text-[#737373] font-semibold uppercase text-[10px]">Course Name</span>
                <span className="font-bold text-[#1A1A1A]">{unselectingSubject.name}</span>
              </div>
              <div className="flex justify-between items-center border-b border-[#E5E5E5] pb-2">
                <span className="text-[#737373] font-semibold uppercase text-[10px]">Programme</span>
                <span className="text-[#1A1A1A] font-medium">{unselectingSubject.programId?.name || unselectingSubject.sheetName}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-[#737373] font-semibold uppercase text-[10px]">Semester / Section</span>
                <span className="text-[#1A1A1A] font-medium">Sem {unselectingSubject.semesterId?.semesterNumber} (Sec {unselectingSubject.semesterId?.section || 'A'})</span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[#E5E5E5]">
              <Button
                variant="secondary"
                size="sm"
                disabled={isUnselectingLoading}
                onClick={() => setUnselectingSubject(null)}
              >
                Cancel
              </Button>
              <Button
                variant="danger"
                size="sm"
                isLoading={isUnselectingLoading}
                onClick={handleConfirmUnselect}
              >
                Unselect Subject
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
