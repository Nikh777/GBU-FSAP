import React, { useState, useEffect } from 'react';
import { apiClient } from '../../api/client';
import { Subject, User } from '../../types';
import { Button } from '../../components/common/Button';
import { Modal } from '../../components/common/Modal';
import { UserPlus, CheckCircle2, AlertCircle } from 'lucide-react';

export const ManualAllocationPage: React.FC = () => {
  const [unallocated, setUnallocated] = useState<Subject[]>([]);
  const [facultyList, setFacultyList] = useState<User[]>([]);
  const [selectedSubjectId, setSelectedSubjectId] = useState('');
  const [selectedFacultyId, setSelectedFacultyId] = useState('');
  const [allowLimitOverride, setAllowLimitOverride] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const fetchData = async () => {
    try {
      const [subsRes, facsRes] = await Promise.all([
        apiClient.get('/allocations/unallocated'),
        apiClient.get('/admin/faculty'),
      ]);
      if (subsRes.data.success) setUnallocated(subsRes.data.subjects);
      if (facsRes.data.success) setFacultyList(facsRes.data.faculty);
    } catch (err) {
      console.error('[Fetch Manual Allocation Error]:', err);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSubjectId || !selectedFacultyId) return;

    setSubmitting(true);
    setFeedback(null);

    try {
      const res = await apiClient.post('/allocations/manual', {
        subjectId: selectedSubjectId,
        facultyId: selectedFacultyId,
        allowLimitOverride,
      });

      if (res.data.success) {
        setFeedback({
          type: 'success',
          message: `Subject successfully assigned to ${res.data.data.facultyName}.${
            allowLimitOverride ? ' (ADMIN OVERRIDE recorded)' : ''
          }`,
        });
        setSelectedSubjectId('');
        setSelectedFacultyId('');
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
            ? 'Faculty already has a theory subject in this class. Only one theory subject per class is allowed (labs are exempt).'
            : 'Failed to complete manual allocation.'),
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-xl sm:text-2xl font-editorial font-bold text-[#1A1A1A]">
          Administrative Manual Allocation
        </h1>
        <p className="text-xs text-[#525252] mt-0.5">
          Manually assign unallocated courses to eligible faculty members. Saved with tag <code className="bg-[#F5F5F4] px-1 py-0.5 rounded font-mono text-gbu-maroon">ADMIN_MANUAL</code>.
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
        <form onSubmit={handleAssign} className="space-y-5">
          {/* Step 1: Select Unallocated Course */}
          <div>
            <label className="block text-xs font-semibold text-[#1A1A1A] mb-1.5 uppercase">
              1. Select Unallocated Course ({unallocated.length} Available)
            </label>
            <select
              value={selectedSubjectId}
              onChange={(e) => setSelectedSubjectId(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-white border border-[#E5E5E5] rounded-xs focus-ring text-[#1A1A1A]"
              required
            >
              <option value="">-- Choose Course --</option>
              {unallocated.map((s) => (
                <option key={s._id} value={s._id}>
                  {s.code ? `${s.code} - ` : ''}{s.name} ({s.programId?.name} | Sem {s.semesterId?.semesterNumber})
                </option>
              ))}
            </select>
          </div>

          {/* Step 2: Select Faculty */}
          <div>
            <label className="block text-xs font-semibold text-[#1A1A1A] mb-1.5 uppercase">
              2. Select Faculty Member
            </label>
            <select
              value={selectedFacultyId}
              onChange={(e) => setSelectedFacultyId(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-white border border-[#E5E5E5] rounded-xs focus-ring text-[#1A1A1A]"
              required
            >
              <option value="">-- Choose Faculty --</option>
              {facultyList.map((f) => (
                <option key={f._id || f.id} value={f._id || f.id}>
                  {f.name} ({f.facultyId}) &bull; {f.designation} {f.activeAllocation ? '[Allocated]' : '[Unallocated]'}
                </option>
              ))}
            </select>
          </div>

          <div className="p-3 bg-[#FAFAF9] border border-[#E5E5E5] rounded-xs text-xs text-[#525252]">
            <strong className="text-[#1A1A1A] block mb-1">Authoritative Commitment:</strong>
            Manual allocations are recorded atomically in the database, broadcast immediately to all connected screens, and preserved in the final generated institutional Excel sheet.
          </div>

          {/* Admin Override Checkbox */}
          <div className="flex items-start gap-2.5 p-3 bg-amber-50/50 border border-amber-200 rounded-xs">
            <input
              type="checkbox"
              id="allowLimitOverride"
              checked={allowLimitOverride}
              onChange={(e) => setAllowLimitOverride(e.target.checked)}
              className="mt-0.5 rounded text-amber-700 focus:ring-amber-500"
            />
            <label htmlFor="allowLimitOverride" className="text-xs text-amber-950 font-medium">
              <span className="font-bold text-amber-900 block">ADMIN OVERRIDE: Bypass 4-Subject Limit</span>
              Authorize allocation even if this faculty member has already reached the maximum 4-subject limit. This override will be recorded as an ADMIN OVERRIDE in immutable Audit Logs.
            </label>
          </div>

          <div className="flex justify-end pt-3 border-t border-[#E5E5E5]">
            <Button
              type="submit"
              variant="primary"
              size="md"
              disabled={!selectedSubjectId || !selectedFacultyId || submitting}
              isLoading={submitting}
              className="gap-2"
            >
              <UserPlus className="w-4 h-4" />
              <span>Confirm & Commit Manual Allocation</span>
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};
