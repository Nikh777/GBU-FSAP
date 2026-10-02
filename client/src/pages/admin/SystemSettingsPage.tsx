import React, { useState } from 'react';
import { apiClient } from '../../api/client';
import { Button } from '../../components/common/Button';
import { Input } from '../../components/common/Input';
import { AlertTriangle, ShieldAlert, CheckCircle2 } from 'lucide-react';

export const SystemSettingsPage: React.FC = () => {
  const [confirmationText, setConfirmationText] = useState('');
  const [isResetting, setIsResetting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const handleResetAllocations = async (e: React.FormEvent) => {
    e.preventDefault();
    if (confirmationText !== 'RESET ALLOCATION') {
      setFeedback({
        type: 'error',
        message: 'Action rejected: You must enter the exact confirmation text: "RESET ALLOCATION".',
      });
      return;
    }

    if (!window.confirm('CRITICAL WARNING: This will permanently cancel all confirmed allocations and reset every subject to AVAILABLE. Are you completely sure?')) {
      return;
    }

    setIsResetting(true);
    setFeedback(null);

    try {
      const res = await apiClient.post('/admin/reset-allocations', {
        confirmationText,
      });

      if (res.data.success) {
        setFeedback({
          type: 'success',
          message: 'All allocations have been successfully reset to AVAILABLE.',
        });
        setConfirmationText('');
      }
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: err.response?.data?.message || 'Failed to reset allocations.',
      });
    } finally {
      setIsResetting(false);
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-xl sm:text-2xl font-editorial font-bold text-[#1A1A1A]">
          System Settings & Danger Zone
        </h1>
        <p className="text-xs text-[#525252] mt-0.5">
          Global institutional parameters, allocation policies, and destructive administrative actions.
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

      {/* Institutional Parameters */}
      <div className="bg-white border border-[#E5E5E5] p-5 rounded-xs shadow-xs space-y-4">
        <h3 className="text-sm font-bold text-[#1A1A1A] border-b border-[#F0F0F0] pb-2">
          Institutional Configuration
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div className="p-3 bg-[#FAFAF9] border border-[#E5E5E5] rounded-xs space-y-1">
            <span className="text-[#737373] uppercase text-[10px] font-bold block">Institution Name</span>
            <strong className="text-[#1A1A1A] text-sm block">Gautam Buddha University (GBU)</strong>
          </div>

          <div className="p-3 bg-[#FAFAF9] border border-[#E5E5E5] rounded-xs space-y-1">
            <span className="text-[#737373] uppercase text-[10px] font-bold block">Academic School</span>
            <strong className="text-[#1A1A1A] text-sm block">School of ICT</strong>
          </div>

          <div className="p-3 bg-[#FAFAF9] border border-[#E5E5E5] rounded-xs space-y-1">
            <span className="text-[#737373] uppercase text-[10px] font-bold block">Max Allocations / Faculty</span>
            <strong className="text-[#1A1A1A] text-sm block">1 Subject per Faculty Member</strong>
          </div>

          <div className="p-3 bg-[#FAFAF9] border border-[#E5E5E5] rounded-xs space-y-1">
            <span className="text-[#737373] uppercase text-[10px] font-bold block">Faculty Self-Release</span>
            <strong className="text-rose-800 text-sm block">Disabled (Admin Override Only)</strong>
          </div>
        </div>
      </div>

      {/* Danger Zone */}
      <div className="bg-white border border-rose-300 rounded-xs p-6 shadow-xs space-y-4">
        <div className="flex items-center gap-2.5 text-rose-800">
          <ShieldAlert className="w-5 h-5" />
          <h3 className="text-base font-bold">Administrative Danger Zone</h3>
        </div>

        <p className="text-xs text-[#525252] leading-relaxed">
          Resetting allocations clears all confirmed faculty selections, resets subjects back to <strong>AVAILABLE</strong>, and unfreezes the window. This action is irreversible and recorded in the audit log.
        </p>

        <form onSubmit={handleResetAllocations} className="space-y-4 pt-2">
          <div>
            <label className="block text-xs font-semibold text-[#1A1A1A] mb-1.5 uppercase">
              Type <span className="font-mono text-rose-700 font-bold">RESET ALLOCATION</span> to confirm:
            </label>
            <Input
              value={confirmationText}
              onChange={(e) => setConfirmationText(e.target.value)}
              placeholder="RESET ALLOCATION"
              className="font-mono"
              required
            />
          </div>

          <div className="flex justify-end">
            <Button
              type="submit"
              variant="danger"
              size="md"
              disabled={confirmationText !== 'RESET ALLOCATION' || isResetting}
              isLoading={isResetting}
              className="gap-2"
            >
              <AlertTriangle className="w-4 h-4" />
              <span>Execute Complete Allocation Reset</span>
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};
