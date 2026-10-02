import React, { useEffect, useState } from 'react';
import { apiClient } from '../../api/client';
import { Allocation } from '../../types';
import { Badge } from '../../components/common/Badge';
import { Button } from '../../components/common/Button';
import { Modal } from '../../components/common/Modal';
import { CheckCircle2, Clock, BookOpen, Layers, Award, FileText, ArrowRight, AlertCircle, Check } from 'lucide-react';
import { Link } from 'react-router-dom';

export const MyAllocationPage: React.FC = () => {
  const [allocations, setAllocations] = useState<Allocation[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [unselectingAlloc, setUnselectingAlloc] = useState<Allocation | null>(null);
  const [isUnselectingLoading, setIsUnselectingLoading] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const fetchAllocations = async () => {
    try {
      const res = await apiClient.get('/allocations/my');
      if (res.data.success) {
        setAllocations(res.data.allocations);
      }
    } catch (err) {
      console.error('[Fetch My Allocations Error]:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchAllocations();
  }, []);

  const handleConfirmUnselect = async () => {
    if (!unselectingAlloc) return;

    setIsUnselectingLoading(true);
    setFeedback(null);

    try {
      const res = await apiClient.post('/allocations/unselect', {
        allocationId: unselectingAlloc._id,
        subjectId: unselectingAlloc.subjectId?._id,
      });

      if (res.data.success) {
        setFeedback({
          type: 'success',
          message: `Successfully released: ${unselectingAlloc.subjectId?.code || unselectingAlloc.subjectId?.name}`,
        });
        setUnselectingAlloc(null);
        await fetchAllocations();
      }
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: err.response?.data?.message || 'Failed to release subject allocation.',
      });
    } finally {
      setIsUnselectingLoading(false);
    }
  };

  const confirmedAllocations = allocations.filter((a) => a.status === 'CONFIRMED');
  const maxLimit = 4;
  const isLimitReached = confirmedAllocations.length >= maxLimit;

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-editorial font-bold text-[#1A1A1A]">My Subject Selections</h1>
          <p className="text-xs text-[#525252] mt-0.5">
            Your confirmed subject allocations recorded authoritatively in the university database.
          </p>
        </div>

        {!isLimitReached && (
          <Link to="/faculty/sheet">
            <Button variant="primary" size="sm" className="gap-1.5 text-xs">
              <span>Select Subject</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Button>
          </Link>
        )}
      </div>

      {/* Feedback Alert */}
      {feedback && (
        <div
          role="alert"
          className={`p-3 rounded-xs text-xs font-medium flex items-center justify-between shadow-xs transition-all ${
            feedback.type === 'success'
              ? 'bg-emerald-50 text-emerald-900 border border-emerald-300'
              : 'bg-rose-50 text-rose-900 border border-rose-300'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <Check className="w-4 h-4 text-emerald-700 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-700 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
          <button
            onClick={() => setFeedback(null)}
            className="text-xs underline hover:opacity-80 ml-4 font-semibold"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Prominent Selection Quota Card */}
      <div
        data-testid="my-allocations-quota"
        className={`p-5 rounded-xs border transition-all ${
          isLimitReached
            ? 'bg-amber-50/70 border-amber-300 text-amber-950'
            : 'bg-white border-[#E5E5E5] text-[#1A1A1A] shadow-xs'
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#737373] block">
              Selection Quota Status
            </span>
            <div className="flex items-center gap-2.5 mt-1">
              <span className="text-2xl font-bold font-editorial">
                {confirmedAllocations.length} / {maxLimit} Subjects Selected
              </span>
              {isLimitReached ? (
                <span className="inline-flex items-center px-2.5 py-0.5 rounded text-xs font-bold bg-amber-100 text-amber-900 border border-amber-300">
                  Selection Limit Reached
                </span>
              ) : (
                <span className="inline-flex items-center px-2.5 py-0.5 rounded text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-300">
                  {maxLimit - confirmedAllocations.length} Available
                </span>
              )}
            </div>
          </div>

          <div className="text-xs text-[#525252] sm:text-right">
            {isLimitReached ? (
              <p className="font-semibold text-amber-900">
                You have reached your maximum confirmed allocation limit of 4 subjects.
              </p>
            ) : (
              <p>
                Each faculty member may select a maximum of <strong>{maxLimit} subjects</strong> on FCFS basis.
              </p>
            )}
          </div>
        </div>

        {/* Progress Bar */}
        <div className="w-full bg-[#E5E5E5] h-2 rounded-full mt-4 overflow-hidden">
          <div
            className={`h-full transition-all duration-300 ${
              isLimitReached ? 'bg-amber-600' : 'bg-gbu-maroon'
            }`}
            style={{ width: `${Math.min(100, (confirmedAllocations.length / maxLimit) * 100)}%` }}
          />
        </div>
      </div>

      {isLoading ? (
        <div className="p-8 text-center bg-white border border-[#E5E5E5] rounded-xs text-xs text-[#737373]">
          Loading your allocation records...
        </div>
      ) : confirmedAllocations.length > 0 ? (
        <div className="space-y-4">
          <h2 className="text-sm font-bold uppercase tracking-wider text-[#737373]">
            Confirmed Subject Allocations ({confirmedAllocations.length})
          </h2>

          <div className="grid grid-cols-1 gap-4">
            {confirmedAllocations.map((alloc, idx) => (
              <div
                key={alloc._id}
                className="bg-white border border-emerald-200 rounded-xs p-5 shadow-xs space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#F0F0F0] pb-3">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-full bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700 shrink-0 font-bold text-xs">
                      #{idx + 1}
                    </div>
                    <div>
                      <span className="font-mono text-xs font-bold text-gbu-maroon uppercase block">
                        {alloc.subjectId?.code || 'Elective Course'}
                      </span>
                      <h3 className="text-base font-bold text-[#1A1A1A]">{alloc.subjectId?.name}</h3>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5">
                    <Badge variant="available">CONFIRMED ALLOCATION</Badge>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setUnselectingAlloc(alloc)}
                      className="text-xs text-rose-700 border-rose-300 hover:bg-rose-50 font-semibold"
                    >
                      Unselect
                    </Button>
                  </div>
                </div>

                {/* Details Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div className="p-2.5 bg-[#FAFAF9] border border-[#E5E5E5] rounded-xs">
                    <span className="text-[10px] font-semibold text-[#737373] uppercase block">Programme</span>
                    <span className="font-bold text-[#1A1A1A] mt-0.5 block truncate">
                      {alloc.programId?.name || alloc.subjectId?.sheetName}
                    </span>
                  </div>

                  <div className="p-2.5 bg-[#FAFAF9] border border-[#E5E5E5] rounded-xs">
                    <span className="text-[10px] font-semibold text-[#737373] uppercase block">Semester / Sec</span>
                    <span className="font-bold text-[#1A1A1A] mt-0.5 block">
                      Sem {alloc.semesterId?.semesterNumber} (Sec {alloc.semesterId?.section || 'A'})
                    </span>
                  </div>

                  <div className="p-2.5 bg-[#FAFAF9] border border-[#E5E5E5] rounded-xs">
                    <span className="text-[10px] font-semibold text-[#737373] uppercase block">Credits</span>
                    <span className="font-bold text-[#1A1A1A] mt-0.5 block">
                      {alloc.subjectId?.credits} Credits
                    </span>
                  </div>

                  <div className="p-2.5 bg-[#FAFAF9] border border-[#E5E5E5] rounded-xs">
                    <span className="text-[10px] font-semibold text-[#737373] uppercase block">Allocation Mode</span>
                    <span className="font-bold text-[#1A1A1A] mt-0.5 block">
                      {alloc.allocationType === 'FACULTY_FCFS' ? 'Faculty FCFS' : 'Admin Manual'}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 text-xs text-[#525252] bg-[#FAFAF9] px-3 py-2 border border-[#E5E5E5] rounded-xs">
                  <Clock className="w-3.5 h-3.5 text-gbu-maroon shrink-0" />
                  <span>
                    Authoritative Server Timestamp: <strong>{alloc.allocatedAtIST}</strong>
                  </span>
                </div>
              </div>
            ))}
          </div>

          <div className="text-xs text-[#737373] bg-[#FDF2F2] border border-[#F5C6C6] p-3.5 rounded-xs space-y-1">
            <strong className="text-gbu-maroon block font-semibold">Institutional Lock Policy:</strong>
            <p>
              Once confirmed, subject allocations can be voluntarily released during open allocation windows. Once finalized, modifications require formal administrative review and Super Admin authorization.
            </p>
          </div>
        </div>
      ) : (
        <div className="bg-white border border-[#E5E5E5] rounded-xs p-10 text-center space-y-4 shadow-xs">
          <BookOpen className="w-10 h-10 text-[#A8A29E] mx-auto" />
          <div>
            <h3 className="text-base font-bold text-[#1A1A1A]">No Confirmed Allocations</h3>
            <p className="text-xs text-[#737373] max-w-sm mx-auto mt-1">
              You have not yet selected any subjects for the current academic session. You can select up to 4 subjects.
            </p>
          </div>
          <Link to="/faculty/sheet">
            <Button variant="primary" size="md">
              Go to Live Subject Sheet
            </Button>
          </Link>
        </div>
      )}

      {/* Unselect Confirmation Modal */}
      <Modal
        isOpen={!!unselectingAlloc}
        onClose={() => !isUnselectingLoading && setUnselectingAlloc(null)}
        title="Unselect Subject?"
        maxWidth="md"
      >
        {unselectingAlloc && (
          <div className="space-y-4">
            <p className="text-xs text-[#525252] leading-relaxed">
              Are you sure you want to release this subject? It will become available for other faculty members to select.
            </p>

            <div className="p-3.5 bg-[#FAFAF9] border border-[#E5E5E5] rounded-xs space-y-2 text-xs">
              <div className="flex justify-between items-center border-b border-[#E5E5E5] pb-2">
                <span className="text-[#737373] font-semibold uppercase text-[10px]">Course Code</span>
                <span className="font-mono font-bold text-gbu-maroon">
                  {unselectingAlloc.subjectId?.code || 'Elective Course'}
                </span>
              </div>
              <div className="flex justify-between items-center border-b border-[#E5E5E5] pb-2">
                <span className="text-[#737373] font-semibold uppercase text-[10px]">Course Name</span>
                <span className="font-bold text-[#1A1A1A]">{unselectingAlloc.subjectId?.name}</span>
              </div>
              <div className="flex justify-between items-center border-b border-[#E5E5E5] pb-2">
                <span className="text-[#737373] font-semibold uppercase text-[10px]">Programme</span>
                <span className="text-[#1A1A1A] font-medium">
                  {unselectingAlloc.programId?.name || unselectingAlloc.subjectId?.sheetName}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-[#737373] font-semibold uppercase text-[10px]">Semester / Section</span>
                <span className="text-[#1A1A1A] font-medium">
                  Sem {unselectingAlloc.semesterId?.semesterNumber} (Sec {unselectingAlloc.semesterId?.section || 'A'})
                </span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[#E5E5E5]">
              <Button
                variant="secondary"
                size="sm"
                disabled={isUnselectingLoading}
                onClick={() => setUnselectingAlloc(null)}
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
