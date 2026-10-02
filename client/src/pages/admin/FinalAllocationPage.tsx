import React, { useState, useEffect } from 'react';
import { apiClient } from '../../api/client';
import { Button } from '../../components/common/Button';
import { Badge } from '../../components/common/Badge';
import { Modal } from '../../components/common/Modal';
import { FileCheck, Download, Lock, Unlock, CheckCircle2, AlertTriangle, FileSpreadsheet, RotateCcw } from 'lucide-react';
import { Link } from 'react-router-dom';

export const FinalAllocationPage: React.FC = () => {
  const [data, setData] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [finalizing, setFinalizing] = useState(false);
  const [unfinalizing, setUnfinalizing] = useState(false);
  const [isUnfinalizeModalOpen, setIsUnfinalizeModalOpen] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const fetchOverview = async () => {
    try {
      const res = await apiClient.get('/admin/overview');
      if (res.data.success) {
        setData(res.data);
      }
    } catch (err) {
      console.error('[Fetch Overview Error]:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchOverview();
  }, []);

  const handleFinalize = async () => {
    if (
      !window.confirm(
        'Are you sure you want to finalize all subject allocations? This will freeze the portal and lock faculty selection.'
      )
    ) {
      return;
    }

    setFinalizing(true);
    setFeedback(null);

    try {
      const res = await apiClient.post('/allocations/finalize');
      if (res.data.success) {
        setFeedback('Subject allocations have been successfully finalized and frozen.');
        await fetchOverview();
      }
    } catch (err: any) {
      setFeedback(err.response?.data?.message || 'Failed to finalize allocations.');
    } finally {
      setFinalizing(false);
    }
  };

  const handleUnfinalize = async () => {
    setUnfinalizing(true);
    setFeedback(null);

    try {
      const res = await apiClient.post('/allocations/unfinalize');
      if (res.data.success) {
        setFeedback(
          res.data.message ||
            'Allocation window has been unfinalized and reopened successfully. Existing allocations are preserved.'
        );
        setIsUnfinalizeModalOpen(false);
        await fetchOverview();
      }
    } catch (err: any) {
      setFeedback(err.response?.data?.message || 'Failed to unfinalize and reopen window.');
    } finally {
      setUnfinalizing(false);
    }
  };

  const handleDownloadExcel = async () => {
    try {
      const res = await apiClient.get('/excel/export-final', {
        responseType: 'blob',
      });
      const blob = new Blob([res.data], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'GBU-FSAP-Final-Subject-Allocation.xlsx';
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } catch {
      const token = localStorage.getItem('gbu_auth_token');
      if (token) {
        window.open(`/api/excel/export-final?token=${token}`, '_blank');
      } else {
        window.open('/api/excel/export-final', '_blank');
      }
    }
  };

  if (isLoading || !data) {
    return (
      <div className="p-8 text-center bg-white border border-[#E5E5E5] rounded-xs text-xs text-[#737373]">
        Loading finalization metrics...
      </div>
    );
  }

  const { stats, activeWindow } = data;
  const isFinalized = activeWindow?.status === 'FINALIZED';

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-xl sm:text-2xl font-editorial font-bold text-[#1A1A1A]">
          Final Allocation & Freeze
        </h1>
        <p className="text-xs text-[#525252] mt-0.5">
          Review institutional summary totals, freeze all allocation selections, and generate the final Excel report.
        </p>
      </div>

      {feedback && (
        <div role="alert" className="p-3 bg-emerald-50 border border-emerald-300 text-emerald-900 text-xs rounded-xs font-medium">
          {feedback}
        </div>
      )}

      {/* Pre-Finalization Review Card */}
      <div className="bg-white border border-[#E5E5E5] p-6 rounded-xs shadow-xs space-y-6">
        <div className="flex items-center justify-between border-b border-[#F0F0F0] pb-4">
          <div>
            <h2 className="text-base font-bold text-[#1A1A1A]">Institutional Allocation Summary</h2>
            <p className="text-xs text-[#737373]">Comprehensive verification across all 8 programme matrices</p>
          </div>
          <Badge variant={isFinalized ? 'available' : 'pending'}>
            {isFinalized ? 'FROZEN & FINALIZED' : 'PRE-FINALIZATION DRAFT'}
          </Badge>
        </div>

        {/* 5 Required Pre-Finalization Summary Totals */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          <div className="p-3 bg-[#FAFAF9] border border-[#E5E5E5] rounded-xs text-center space-y-1">
            <span className="text-[10px] font-bold uppercase text-[#737373] block">Total Subjects</span>
            <span className="text-xl font-bold text-[#1A1A1A] block">{stats.totalSubjects}</span>
          </div>

          <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xs text-center space-y-1">
            <span className="text-[10px] font-bold uppercase text-emerald-800 block">Allocated</span>
            <span className="text-xl font-bold text-emerald-900 block">{stats.allocatedSubjects}</span>
          </div>

          <div className="p-3 bg-amber-50 border border-amber-200 rounded-xs text-center space-y-1">
            <span className="text-[10px] font-bold uppercase text-amber-800 block">Unallocated</span>
            <span className="text-xl font-bold text-amber-900 block">{stats.unallocatedSubjects}</span>
          </div>

          <div className="p-3 bg-[#FAFAF9] border border-[#E5E5E5] rounded-xs text-center space-y-1">
            <span className="text-[10px] font-bold uppercase text-[#737373] block">FCFS Allocations</span>
            <span className="text-xl font-bold text-gbu-maroon block">{stats.fcfsAllocations}</span>
          </div>

          <div className="p-3 bg-[#FAFAF9] border border-[#E5E5E5] rounded-xs text-center space-y-1">
            <span className="text-[10px] font-bold uppercase text-[#737373] block">Manual Allocations</span>
            <span className="text-xl font-bold text-[#1A1A1A] block">{stats.manualAllocations}</span>
          </div>
        </div>

        {/* Status explanation */}
        <div className="p-4 bg-[#FAFAF9] border border-[#E5E5E5] rounded-xs text-xs text-[#525252] space-y-1.5">
          <h4 className="font-bold text-[#1A1A1A]">Finalization Protocol:</h4>
          <ul className="list-disc pl-4 space-y-1 text-[#525252]">
            <li>Freezing locks all subjects and prevents any further faculty FCFS claims.</li>
            <li>Authoritative allocations are permanently tagged with timestamp and allocation mode.</li>
            <li>Populates the official institutional Excel workbook (<code className="font-mono text-gbu-maroon">subject_allocation.xlsx</code>) preserving all formatting, merged ranges, and instructions.</li>
          </ul>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[#E5E5E5]">
          <div className="flex flex-wrap items-center gap-2">
            {!isFinalized ? (
              <Button
                variant="primary"
                size="md"
                onClick={handleFinalize}
                isLoading={finalizing}
                className="gap-2"
              >
                <Lock className="w-4 h-4" />
                <span>Finalize & Freeze All Allocations</span>
              </Button>
            ) : (
              <>
                <div className="flex items-center gap-2 text-xs font-semibold text-emerald-800 bg-emerald-50 px-3 py-2 border border-emerald-300 rounded-xs">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Allocations Frozen on {activeWindow.finalizedAtIST || 'Recently'}</span>
                </div>
                <Button
                  variant="secondary"
                  size="md"
                  onClick={() => setIsUnfinalizeModalOpen(true)}
                  className="gap-2 border-amber-400 text-amber-900 bg-amber-50 hover:bg-amber-100"
                >
                  <Unlock className="w-4 h-4 text-amber-700" />
                  <span>Unfinalize & Reopen Window</span>
                </Button>
              </>
            )}
          </div>

          <Button
            variant="outline"
            size="md"
            onClick={handleDownloadExcel}
            className="gap-2"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
            <span>Download Final Institutional Excel</span>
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
              <li><strong>Preserved:</strong> All <strong>{stats.allocatedSubjects}</strong> currently confirmed subject allocations remain intact with their authoritative timestamps.</li>
              <li><strong>Reopened:</strong> <strong>{stats.unallocatedSubjects}</strong> unallocated subjects will become available for faculty FCFS selection.</li>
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
