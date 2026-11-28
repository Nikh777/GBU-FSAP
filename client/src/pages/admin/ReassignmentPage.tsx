import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { apiClient } from '../../api/client';
import { Subject, User, Allocation } from '../../types';
import { Button } from '../../components/common/Button';
import { RefreshCw, CheckCircle2, AlertCircle } from 'lucide-react';

export const ReassignmentPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const [allocatedSubjects, setAllocatedSubjects] = useState<Subject[]>([]);
  const [facultyList, setFacultyList] = useState<User[]>([]);
  const [selectedSubjectId, setSelectedSubjectId] = useState('');
  const [newFacultyId, setNewFacultyId] = useState('');
  const [reason, setReason] = useState('');
  const [allowLimitOverride, setAllowLimitOverride] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const fetchData = async () => {
    try {
      const [subsRes, facsRes] = await Promise.all([
        apiClient.get('/subjects/sheet'),
        apiClient.get('/admin/faculty'),
      ]);
      if (subsRes.data.success) {
        // Filter subjects that have at least one allocated faculty member
        const allocated = subsRes.data.subjects.filter(
          (s: Subject) => s.allocatedFaculty && s.allocatedFaculty.length > 0
        );
        setAllocatedSubjects(allocated);
      }
      if (facsRes.data.success) {
        setFacultyList(facsRes.data.faculty);
      }
    } catch (err) {
      console.error('[Fetch Reassignment Data Error]:', err);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  useEffect(() => {
    const subParam = searchParams.get('subjectId');
    if (subParam && allocatedSubjects.length > 0) {
      const exists = allocatedSubjects.some((s) => s._id === subParam);
      if (exists) {
        setSelectedSubjectId(subParam);
      }
    }
  }, [searchParams, allocatedSubjects]);

  const selectedSubject = allocatedSubjects.find((s) => s._id === selectedSubjectId);
  const currentFaculty = selectedSubject?.allocatedFaculty?.[0];

  const handleReassign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSubject || !currentFaculty || !newFacultyId) return;

    if (String(currentFaculty.facultyId) === String(newFacultyId)) {
      setFeedback({
        type: 'error',
        message: 'The new faculty member must be different from the currently assigned faculty member.',
      });
      return;
    }

    setSubmitting(true);
    setFeedback(null);

    try {
      const res = await apiClient.post('/allocations/reassign', {
        subjectId: selectedSubject._id,
        currentFacultyId: currentFaculty.facultyId,
        newFacultyId,
        reason: reason.trim(),
        allowLimitOverride,
      });

      if (res.data.success) {
        setFeedback({
          type: 'success',
          message: `Subject successfully reassigned to ${res.data.data.newFacultyName}.${
            allowLimitOverride ? ' (ADMIN OVERRIDE recorded in Audit Log)' : ' Audit log recorded.'
          }`,
        });
        setSelectedSubjectId('');
        setNewFacultyId('');
        setReason('');
        setAllowLimitOverride(false);
        await fetchData();
      }
    } catch (err: any) {
      const errorCode = err.response?.data?.error;
      const apiMessage = err.response?.data?.message;
      setFeedback({
        type: 'error',
        message:
          apiMessage ||
          (errorCode === 'FACULTY_CLASS_THEORY_LIMIT'
            ? 'Target faculty already has a theory subject in this class. Only one theory subject per class is allowed (labs are exempt).'
            : 'Failed to reassign subject.'),
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-xl sm:text-2xl font-editorial font-bold text-[#1A1A1A]">
          Faculty Subject Reassignment
        </h1>
        <p className="text-xs text-[#525252] mt-0.5">
          Super Admin administrative override. Reassign an allocated course to a different faculty member with audit logging.
        </p>
      </div>

      {feedback && (
        <div
          role="alert"
          className={`p-3 rounded-xs text-xs font-medium ${
            feedback.type === 'success'
              ? 'bg-emerald-50 text-emerald-900 border border-emerald-300'
              : 'bg-rose-50 text-rose-900 border border-rose-300'
          }`}
        >
          {feedback.message}
        </div>
      )}

      <div className="bg-white border border-[#E5E5E5] p-6 rounded-xs shadow-xs">
        <form onSubmit={handleReassign} className="space-y-5">
          {/* Step 1: Select Allocated Subject */}
          <div>
            <label className="block text-xs font-semibold text-[#1A1A1A] mb-1.5 uppercase">
              1. Select Allocated Course ({allocatedSubjects.length} Allocated)
            </label>
            <select
              value={selectedSubjectId}
              onChange={(e) => setSelectedSubjectId(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-white border border-[#E5E5E5] rounded-xs focus-ring text-[#1A1A1A]"
              required
            >
              <option value="">-- Choose Allocated Subject --</option>
              {allocatedSubjects.map((s) => (
                <option key={s._id} value={s._id}>
                  {s.code ? `${s.code}: ` : ''}{s.name} (Assigned to: {s.allocatedFaculty?.[0]?.facultyName})
                </option>
              ))}
            </select>
          </div>

          {/* Currently Assigned Faculty Notice */}
          {currentFaculty && (
            <div className="p-3 bg-[#FAFAF9] border border-[#E5E5E5] rounded-xs text-xs space-y-1">
              <span className="text-[#737373] block uppercase text-[10px] font-bold">Currently Assigned To:</span>
              <strong className="text-sm text-[#1A1A1A] block">{currentFaculty.facultyName}</strong>
              <span className="text-[#525252] block font-mono text-[11px]">
                Allocated At: {currentFaculty.allocatedAtIST} ({currentFaculty.allocationType})
              </span>
            </div>
          )}

          {/* Step 2: Select New Faculty Member */}
          <div>
            <label className="block text-xs font-semibold text-[#1A1A1A] mb-1.5 uppercase">
              2. Select New Faculty Member
            </label>
            <select
              value={newFacultyId}
              onChange={(e) => setNewFacultyId(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-white border border-[#E5E5E5] rounded-xs focus-ring text-[#1A1A1A]"
              required
            >
              <option value="">-- Choose New Faculty --</option>
              {facultyList
                .filter((f) => String(f._id || f.id) !== String(currentFaculty?.facultyId))
                .map((f) => (
                  <option key={f._id || f.id} value={f._id || f.id}>
                    {f.name} ({f.facultyId}) &bull; {f.designation} {f.activeAllocation ? '[Has Subject]' : '[Unallocated]'}
                  </option>
                ))}
            </select>
          </div>

          {/* Step 3: Administrative Reason */}
          <div>
            <label className="block text-xs font-semibold text-[#1A1A1A] mb-1.5 uppercase">
              3. Administrative Reason / Justification
            </label>
            <textarea
              rows={2}
              placeholder="e.g. Workload balancing approved by Dean, School of ICT"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-white border border-[#E5E5E5] rounded-xs focus-ring text-[#1A1A1A]"
              required
            />
          </div>

          {/* Admin Override Checkbox */}
          <div className="flex items-start gap-2.5 p-3 bg-amber-50/50 border border-amber-200 rounded-xs">
            <input
              type="checkbox"
              id="reassignAllowLimitOverride"
              checked={allowLimitOverride}
              onChange={(e) => setAllowLimitOverride(e.target.checked)}
              className="mt-0.5 rounded text-amber-700 focus:ring-amber-500"
            />
            <label htmlFor="reassignAllowLimitOverride" className="text-xs text-amber-950 font-medium">
              <span className="font-bold text-amber-900 block">ADMIN OVERRIDE: Bypass Target Faculty 4-Subject Limit</span>
              Authorize reassignment even if the target faculty member has already reached the maximum 4-subject limit. This override will be recorded as an ADMIN OVERRIDE in immutable Audit Logs.
            </label>
          </div>

          <div className="flex justify-end pt-3 border-t border-[#E5E5E5]">
            <Button
              type="submit"
              variant="primary"
              size="md"
              disabled={!selectedSubjectId || !newFacultyId || submitting}
              isLoading={submitting}
              className="gap-2"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Confirm & Execute Reassignment</span>
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};
