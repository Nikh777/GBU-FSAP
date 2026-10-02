import React from 'react';
import { LiveSubjectSheet } from '../../components/liveSheet/LiveSubjectSheet';

export const LiveSubjectSheetPage: React.FC = () => {
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl sm:text-2xl font-editorial font-bold text-[#1A1A1A]">
          Live Subject Allocation Sheet
        </h1>
        <p className="text-xs text-[#525252] mt-0.5">
          Select your course on a First-Come-First-Serve (FCFS) basis. State changes reconcile in real time.
        </p>
      </div>

      <LiveSubjectSheet isAdminView={false} />
    </div>
  );
};
