import React, { useState, useEffect } from 'react';
import { apiClient } from '../../api/client';
import { Button } from '../../components/common/Button';
import { Badge } from '../../components/common/Badge';
import { LiveDot } from '../../components/common/LiveDot';
import { Link } from 'react-router-dom';
import { FacultyLookupSection } from '../../components/admin/FacultyLookupSection';
import {
  Users,
  BookOpen,
  CheckCircle2,
  AlertTriangle,
  FileSpreadsheet,
  Activity,
  HelpCircle,
  Clock,
  ArrowUpRight,
  Calendar,
  RotateCcw,
} from 'lucide-react';

export const AdminOverviewPage: React.FC = () => {
  const [data, setData] = useState<{
    stats: {
      totalFaculty: number;
      totalSubjects: number;
      allocatedSubjects: number;
      unallocatedSubjects: number;
      facultyParticipated: number;
      pendingFaculty: number;
      fcfsAllocations: number;
      manualAllocations: number;
      openSupportTickets: number;
    };
    recentActivity: any[];
    activeWindow: any;
  } | null>(null);

  const [isLoading, setIsLoading] = useState(true);

  const fetchOverview = async () => {
    try {
      const res = await apiClient.get('/admin/overview');
      if (res.data.success) {
        setData(res.data);
      }
    } catch (err) {
      console.error('[Fetch Admin Overview Error]:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchOverview();
    const interval = setInterval(fetchOverview, 15000);
    return () => clearInterval(interval);
  }, []);

  const handleQuickWindowStatus = async (newStatus: string) => {
    try {
      await apiClient.put('/window', { status: newStatus });
      await fetchOverview();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to update window status.');
    }
  };

  if (isLoading || !data) {
    return (
      <div className="p-8 text-center bg-white border border-[#E5E5E5] rounded-xs text-xs text-[#737373]">
        Loading administrative metrics...
      </div>
    );
  }

  const { stats, recentActivity, activeWindow } = data;

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-editorial font-bold text-[#1A1A1A]">
            Super Admin Control Center
          </h1>
          <p className="text-xs text-[#525252] mt-0.5">
            System overview, live concurrency monitor, and authoritative academic allocation metrics.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link to="/admin/sheet">
            <Button variant="outline" size="sm">
              Live Sheet View
            </Button>
          </Link>
          <Link to="/admin/excel">
            <Button variant="primary" size="sm" className="gap-1.5">
              <FileSpreadsheet className="w-4 h-4" />
              <span>Excel Centre</span>
            </Button>
          </Link>
        </div>
      </div>

      {/* Allocation Window State Action Bar */}
      <div className="p-4 bg-white border border-[#E5E5E5] rounded-xs shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-gbu-maroon-50 border border-gbu-maroon-200 flex items-center justify-center text-gbu-maroon shrink-0">
            <Calendar className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-[#1A1A1A]">Window Status:</span>
              <Badge
                variant={
                  activeWindow?.status === 'OPEN'
                    ? 'available'
                    : activeWindow?.status === 'CLOSING_SOON'
                    ? 'pending'
                    : activeWindow?.status === 'FINALIZED'
                    ? 'info'
                    : 'locked'
                }
              >
                {activeWindow?.status || 'UPCOMING'}
              </Badge>
            </div>
            <p className="text-xs text-[#737373] mt-0.5">{activeWindow?.title || 'Academic Session 2025-26'}</p>
          </div>
        </div>

        <div className="flex items-center gap-2 w-full md:w-auto">
          <span className="text-xs text-[#525252] hidden lg:inline">Quick Action:</span>
          {activeWindow?.status === 'FINALIZED' ? (
            <Link to="/admin/final">
              <Button size="sm" variant="secondary" className="border-amber-400 text-amber-900 bg-amber-50 hover:bg-amber-100 gap-1.5 font-medium">
                <RotateCcw className="w-3.5 h-3.5 text-amber-700" />
                Unfinalize & Reopen
              </Button>
            </Link>
          ) : (
            <>
              {activeWindow?.status !== 'OPEN' && (
                <Button size="sm" variant="primary" onClick={() => handleQuickWindowStatus('OPEN')}>
                  Open Window
                </Button>
              )}
              {activeWindow?.status === 'OPEN' && (
                <Button size="sm" variant="secondary" onClick={() => handleQuickWindowStatus('CLOSED')}>
                  Close Window
                </Button>
              )}
              <Link to="/admin/final">
                <Button size="sm" variant="outline">
                  Finalize & Freeze
                </Button>
              </Link>
            </>
          )}
        </div>
      </div>

      {/* 9 Required Decision-Useful Metrics Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-3 gap-3.5">
        <div className="p-4 bg-white border border-[#E5E5E5] rounded-xs shadow-xs space-y-1">
          <span className="text-[11px] font-bold text-[#737373] uppercase tracking-wider block">Total Faculty</span>
          <span className="text-2xl font-bold text-[#1A1A1A] block">{stats.totalFaculty}</span>
          <span className="text-[11px] text-[#737373]">Registered academic staff</span>
        </div>

        <div className="p-4 bg-white border border-[#E5E5E5] rounded-xs shadow-xs space-y-1">
          <span className="text-[11px] font-bold text-[#737373] uppercase tracking-wider block">Total Subjects</span>
          <span className="text-2xl font-bold text-[#1A1A1A] block">{stats.totalSubjects}</span>
          <span className="text-[11px] text-[#737373]">Across 8 programme sheets</span>
        </div>

        <div className="p-4 bg-white border border-[#E5E5E5] rounded-xs shadow-xs space-y-1">
          <span className="text-[11px] font-bold text-emerald-700 uppercase tracking-wider block">Allocated Subjects</span>
          <span className="text-2xl font-bold text-emerald-800 block">{stats.allocatedSubjects}</span>
          <span className="text-[11px] text-[#737373]">Claimed or assigned</span>
        </div>

        <div className="p-4 bg-white border border-[#E5E5E5] rounded-xs shadow-xs space-y-1">
          <span className="text-[11px] font-bold text-amber-700 uppercase tracking-wider block">Unallocated Subjects</span>
          <span className="text-2xl font-bold text-amber-800 block">{stats.unallocatedSubjects}</span>
          <span className="text-[11px] text-[#737373]">Available for manual assignment</span>
        </div>

        <div className="p-4 bg-white border border-[#E5E5E5] rounded-xs shadow-xs space-y-1">
          <span className="text-[11px] font-bold text-[#737373] uppercase tracking-wider block">Faculty Participated</span>
          <span className="text-2xl font-bold text-gbu-maroon block">{stats.facultyParticipated}</span>
          <span className="text-[11px] text-[#737373]">Completed subject selection</span>
        </div>

        <div className="p-4 bg-white border border-[#E5E5E5] rounded-xs shadow-xs space-y-1">
          <span className="text-[11px] font-bold text-[#737373] uppercase tracking-wider block">Pending Faculty</span>
          <span className="text-2xl font-bold text-[#1A1A1A] block">{stats.pendingFaculty}</span>
          <span className="text-[11px] text-[#737373]">Yet to allocate</span>
        </div>

        <div className="p-4 bg-white border border-[#E5E5E5] rounded-xs shadow-xs space-y-1">
          <span className="text-[11px] font-bold text-[#737373] uppercase tracking-wider block">FCFS Allocations</span>
          <span className="text-2xl font-bold text-[#1A1A1A] block">{stats.fcfsAllocations}</span>
          <span className="text-[11px] text-[#737373]">Direct faculty selections</span>
        </div>

        <div className="p-4 bg-white border border-[#E5E5E5] rounded-xs shadow-xs space-y-1">
          <span className="text-[11px] font-bold text-[#737373] uppercase tracking-wider block">Manual Allocations</span>
          <span className="text-2xl font-bold text-[#1A1A1A] block">{stats.manualAllocations}</span>
          <span className="text-[11px] text-[#737373]">Admin overrides/assignments</span>
        </div>

        <div className="p-4 bg-white border border-[#E5E5E5] rounded-xs shadow-xs space-y-1">
          <span className="text-[11px] font-bold text-[#737373] uppercase tracking-wider block">Open Support Tickets</span>
          <span className="text-2xl font-bold text-rose-800 block">{stats.openSupportTickets}</span>
          <span className="text-[11px] text-[#737373]">Awaiting administrative response</span>
        </div>
      </div>

      {/* Dedicated Faculty Lookup & Profile Section */}
      <FacultyLookupSection onRefreshDashboard={fetchOverview} />

      {/* Live Recent Activity Feed */}
      <div className="bg-white border border-[#E5E5E5] rounded-xs p-5 shadow-xs space-y-3">
        <div className="flex items-center justify-between border-b border-[#F0F0F0] pb-3">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-gbu-maroon" />
            <h3 className="text-sm font-bold text-[#1A1A1A]">Authoritative Server Activity Trail</h3>
          </div>
          <Link to="/admin/audit" className="text-xs font-semibold text-gbu-maroon hover:underline flex items-center gap-1">
            <span>Full Audit Logs</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {recentActivity.length === 0 ? (
          <p className="text-xs text-[#737373] py-4 text-center">No recent allocation activity recorded.</p>
        ) : (
          <div className="divide-y divide-[#F0F0F0] max-h-72 overflow-y-auto text-xs">
            {recentActivity.map((act) => (
              <div key={act._id} className="py-2.5 flex items-start justify-between gap-4">
                <div>
                  <span className="font-semibold text-[#1A1A1A]">
                    {act.actorName} ({act.actorRole})
                  </span>
                  <span className="text-[#525252] ml-2">
                    {act.action === 'SELECTED_SUBJECT'
                      ? `selected course ${act.metadata?.subjectCode || act.metadata?.subjectName || ''}`
                      : act.action === 'MANUAL_ALLOCATION'
                      ? `manually assigned subject to ${act.newValue?.facultyName || ''}`
                      : act.action === 'REASSIGNED_SUBJECT'
                      ? `reassigned subject to ${act.newValue?.facultyName || ''}`
                      : act.action === 'FACULTY_SUBJECT_REMOVED'
                      ? `removed subject ${act.metadata?.subjectCode || ''} from ${act.metadata?.facultyName || ''}`
                      : act.action === 'ADMIN_RELEASED_SUBJECT'
                      ? `unassigned subject ${act.metadata?.subjectCode || ''}`
                      : act.action === 'FACULTY_UNSELECTED_SUBJECT'
                      ? `unselected subject ${act.metadata?.subjectCode || ''}`
                      : act.action === 'FACULTY_DEACTIVATED'
                      ? `deactivated faculty ${act.metadata?.facultyName || ''}`
                      : act.action === 'FACULTY_REACTIVATED'
                      ? `reactivated faculty ${act.metadata?.facultyName || ''}`
                      : act.action.replace(/_/g, ' ')}
                  </span>
                </div>
                <span className="font-mono text-[11px] text-[#737373] shrink-0">{act.timestampIST}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
