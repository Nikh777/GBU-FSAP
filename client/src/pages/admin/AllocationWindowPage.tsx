import React, { useState, useEffect } from 'react';
import { apiClient } from '../../api/client';
import { AllocationWindow } from '../../types';
import { Button } from '../../components/common/Button';
import { Badge } from '../../components/common/Badge';
import { Modal } from '../../components/common/Modal';
import { Calendar, Clock, AlertTriangle, CheckCircle2, Unlock, RotateCcw } from 'lucide-react';

export const AllocationWindowPage: React.FC = () => {
  const [windowData, setWindowData] = useState<AllocationWindow | null>(null);
  const [serverTimeIST, setServerTimeIST] = useState('');
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [isLoading, setIsLoading] = useState(true);

  // Edit form state
  const [title, setTitle] = useState('');
  const [academicSession, setAcademicSession] = useState('2025-26');
  const [status, setStatus] = useState<any>('UPCOMING');
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [saving, setSaving] = useState(false);
  const [unfinalizing, setUnfinalizing] = useState(false);
  const [isUnfinalizeModalOpen, setIsUnfinalizeModalOpen] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const fetchWindow = async () => {
    try {
      const res = await apiClient.get('/window/active');
      if (res.data.success) {
        const win = res.data.window;
        setWindowData(win);
        setServerTimeIST(res.data.serverTimeIST);
        setRemainingSeconds(res.data.remainingSeconds || 0);

        setTitle(win.title);
        setAcademicSession(win.academicSession);
        setStatus(win.status);
        // Format ISO for datetime-local
        if (win.startTime) {
          const d = new Date(win.startTime);
          d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
          setStartTime(d.toISOString().slice(0, 16));
        }
        if (win.endTime) {
          const d = new Date(win.endTime);
          d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
          setEndTime(d.toISOString().slice(0, 16));
        }
      }
    } catch (err) {
      console.error('[Fetch Window Error]:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchWindow();
  }, []);

  const handleUpdate = async (newStatus?: string) => {
    // If window is finalized and admin wants to change to OPEN, require unfinalize flow
    if (windowData?.status === 'FINALIZED' && (newStatus === 'OPEN' || (!newStatus && status === 'OPEN'))) {
      setIsUnfinalizeModalOpen(true);
      return;
    }

    setSaving(true);
    setFeedback(null);

    try {
      const payload: any = {
        title,
        academicSession,
        status: newStatus || status,
      };
      if (startTime) payload.startTime = new Date(startTime).toISOString();
      if (endTime) payload.endTime = new Date(endTime).toISOString();

      const res = await apiClient.put('/window', payload);
      if (res.data.success) {
        setFeedback(`Allocation window updated successfully to ${res.data.window.status}.`);
        await fetchWindow();
      }
    } catch (err: any) {
      setFeedback(err.response?.data?.message || 'Failed to update allocation window.');
    } finally {
      setSaving(false);
    }
  };

  const handleUnfinalize = async () => {
    setUnfinalizing(true);
    setFeedback(null);

    try {
      const res = await apiClient.post('/allocations/unfinalize');
      if (res.data.success) {
        setFeedback(res.data.message || 'Allocation window has been unfinalized and reopened successfully.');
        setIsUnfinalizeModalOpen(false);
        await fetchWindow();
      }
    } catch (err: any) {
      setFeedback(err.response?.data?.message || 'Failed to unfinalize and reopen allocation window.');
    } finally {
      setUnfinalizing(false);
    }
  };

  const formatTimer = (totalSeconds: number) => {
    if (totalSeconds <= 0) return '00:00:00';
    const hrs = Math.floor(totalSeconds / 3600);
    const mins = Math.floor((totalSeconds % 3600) / 60);
    const secs = totalSeconds % 60;
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  if (isLoading || !windowData) {
    return (
      <div className="p-8 text-center bg-white border border-[#E5E5E5] rounded-xs text-xs text-[#737373]">
        Loading allocation window configurations...
      </div>
    );
  }

  const states = ['UPCOMING', 'OPEN', 'CLOSING_SOON', 'CLOSED', 'FINALIZED'];

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-xl sm:text-2xl font-editorial font-bold text-[#1A1A1A]">
          Allocation Window Management
        </h1>
        <p className="text-xs text-[#525252] mt-0.5">
          Control the authoritative state machine for First-Come-First-Serve faculty subject selection.
        </p>
      </div>

      {feedback && (
        <div role="alert" className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-xs font-medium">
          {feedback}
        </div>
      )}

      {/* State Machine Visualizer */}
      <div className="bg-white border border-[#E5E5E5] p-5 rounded-xs shadow-xs space-y-4">
        <h3 className="text-xs font-bold uppercase tracking-wider text-[#737373]">State Machine Progression</h3>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          {states.map((s, idx) => {
            const isCurrent = windowData.status === s;
            return (
              <button
                key={s}
                type="button"
                onClick={() => handleUpdate(s)}
                className={`p-3 text-center rounded-xs border transition-all ${
                  isCurrent
                    ? 'bg-gbu-maroon text-white border-gbu-maroon font-bold shadow-xs'
                    : 'bg-[#FAFAF9] text-[#525252] border-[#E5E5E5] hover:bg-[#E7E5E4]'
                }`}
              >
                <span className="text-[10px] block opacity-80 mb-0.5">Stage {idx + 1}</span>
                <span className="text-xs">{s}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Window Controls Form */}
      <div className="bg-white border border-[#E5E5E5] p-6 rounded-xs shadow-xs space-y-5">
        <div className="flex items-center justify-between border-b border-[#F0F0F0] pb-4">
          <div>
            <h3 className="text-base font-bold text-[#1A1A1A]">Schedule Parameters</h3>
            <p className="text-xs text-[#737373]">Server time in IST controls FCFS authorization strictly.</p>
          </div>
          <div className="text-right">
            <span className="text-[11px] text-[#737373] block">Authoritative Server Time</span>
            <span className="text-xs font-mono font-bold text-gbu-maroon">{serverTimeIST}</span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[#1A1A1A] mb-1.5 uppercase">Window Title</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-white border border-[#E5E5E5] rounded-xs focus-ring"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#1A1A1A] mb-1.5 uppercase">Academic Session</label>
            <input
              type="text"
              value={academicSession}
              onChange={(e) => setAcademicSession(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-white border border-[#E5E5E5] rounded-xs focus-ring"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[#1A1A1A] mb-1.5 uppercase">Start Date & Time</label>
            <input
              type="datetime-local"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-white border border-[#E5E5E5] rounded-xs focus-ring"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#1A1A1A] mb-1.5 uppercase">End Date & Time</label>
            <input
              type="datetime-local"
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-white border border-[#E5E5E5] rounded-xs focus-ring"
            />
          </div>
        </div>

        {windowData.status === 'OPEN' && (
          <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xs flex items-center justify-between text-xs text-emerald-900">
            <span>Window is actively OPEN. Faculty can select subjects.</span>
            <span className="font-mono font-bold text-sm">Remaining: {formatTimer(remainingSeconds)}</span>
          </div>
        )}

        {windowData.status === 'FINALIZED' && (
          <div className="p-4 bg-amber-50 border border-amber-300 rounded-xs flex flex-wrap items-center justify-between gap-3 text-xs text-amber-950">
            <div className="flex items-center gap-2.5">
              <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0" />
              <div>
                <span className="font-bold block text-amber-900">Allocation Window is currently FINALIZED and frozen.</span>
                <span className="text-[11px] text-amber-800">Faculty subject selection is locked. Super Admin can unfinalize to reopen the window.</span>
              </div>
            </div>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setIsUnfinalizeModalOpen(true)}
              className="bg-amber-600 hover:bg-amber-700 text-white border-amber-700 gap-2 shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Unfinalize & Reopen Window</span>
            </Button>
          </div>
        )}

        <div className="flex justify-end pt-4 border-t border-[#E5E5E5]">
          <Button variant="primary" size="md" onClick={() => handleUpdate()} isLoading={saving}>
            Save Window Parameters
          </Button>
        </div>
      </div>

      {/* Unfinalize Confirmation Modal */}
      <Modal
        isOpen={isUnfinalizeModalOpen}
        onClose={() => !unfinalizing && setIsUnfinalizeModalOpen(false)}
        title="Unfinalize Allocation Window?"
        subtitle="Super Admin Authorization Required"
        maxWidth="md"
      >
        <div className="space-y-4">
          <div className="p-3.5 bg-amber-50 border border-amber-300 rounded-xs flex items-start gap-3 text-xs text-amber-950">
            <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-semibold text-amber-900">
                This will reopen the faculty subject allocation window. Existing allocations will be preserved, but faculty will be allowed to select currently unallocated subjects again.
              </p>
              <p className="text-[11px] text-amber-800">
                This action changes the allocation workflow state and will be recorded in the audit log.
              </p>
            </div>
          </div>

          <div className="p-3.5 bg-[#FAFAF9] border border-[#E5E5E5] rounded-xs space-y-2 text-xs text-[#525252]">
            <h4 className="font-bold text-[#1A1A1A] uppercase tracking-wider text-[11px]">Unfinalize Safety Protocol:</h4>
            <ul className="list-disc pl-4 space-y-1">
              <li><strong>Preserved:</strong> All currently confirmed subject allocations remain intact with their authoritative timestamps.</li>
              <li><strong>Reopened:</strong> Currently unallocated subjects will become available for faculty FCFS selection.</li>
              <li><strong>Audited:</strong> Super Admin ID, IST timestamp, and status metrics are logged permanently.</li>
            </ul>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[#E5E5E5]">
            <Button
              type="button"
              variant="outline"
              size="md"
              disabled={unfinalizing}
              onClick={() => setIsUnfinalizeModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              size="md"
              isLoading={unfinalizing}
              onClick={handleUnfinalize}
              className="bg-amber-600 hover:bg-amber-700 text-white border-amber-700 gap-2"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Unfinalize & Reopen</span>
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
