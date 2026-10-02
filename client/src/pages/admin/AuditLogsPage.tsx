import React, { useState, useEffect } from 'react';
import { apiClient } from '../../api/client';
import { AuditLog } from '../../types';
import { Button } from '../../components/common/Button';
import { ShieldCheck, Search, Filter } from 'lucide-react';

export const AuditLogsPage: React.FC = () => {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [actionFilter, setActionFilter] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [isLoading, setIsLoading] = useState(true);

  const fetchLogs = async () => {
    setIsLoading(true);
    try {
      const params: any = { page, limit: 50 };
      if (actionFilter) params.action = actionFilter;
      if (roleFilter) params.actorRole = roleFilter;

      const res = await apiClient.get('/admin/audit-logs', { params });
      if (res.data.success) {
        setLogs(res.data.logs);
        setTotal(res.data.total);
      }
    } catch (err) {
      console.error('[Fetch Audit Logs Error]:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs();
  }, [page, actionFilter, roleFilter]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-editorial font-bold text-[#1A1A1A]">
          Institutional Audit Trail
        </h1>
        <p className="text-xs text-[#525252] mt-0.5">
          Immutable event log tracking all authentication, FCFS subject selections, manual allocations, reassignments, and window transitions.
        </p>
      </div>

      {/* Filters */}
      <div className="bg-white border border-[#E5E5E5] p-3 rounded-xs flex flex-wrap items-center gap-3 shadow-xs text-xs">
        <select
          value={actionFilter}
          onChange={(e) => {
            setActionFilter(e.target.value);
            setPage(1);
          }}
          aria-label="Filter Action"
          className="px-2.5 py-1.5 bg-[#FAFAF9] border border-[#E5E5E5] rounded-xs text-[#1A1A1A] focus-ring"
        >
          <option value="">All Actions</option>
          <option value="SELECTED_SUBJECT">SELECTED_SUBJECT (FCFS)</option>
          <option value="MANUAL_ALLOCATION">MANUAL_ALLOCATION</option>
          <option value="REASSIGNED_SUBJECT">REASSIGNED_SUBJECT</option>
          <option value="WINDOW_STATUS_CHANGE">WINDOW_STATUS_CHANGE</option>
          <option value="FINALIZE_ALLOCATION">FINALIZE_ALLOCATION</option>
          <option value="IMPORT_EXCEL">IMPORT_EXCEL</option>
          <option value="EXPORT_EXCEL">EXPORT_EXCEL</option>
          <option value="RESET_ALLOCATION">RESET_ALLOCATION</option>
          <option value="VERIFY_CODE">VERIFY_CODE</option>
        </select>

        <select
          value={roleFilter}
          onChange={(e) => {
            setRoleFilter(e.target.value);
            setPage(1);
          }}
          aria-label="Filter Role"
          className="px-2.5 py-1.5 bg-[#FAFAF9] border border-[#E5E5E5] rounded-xs text-[#1A1A1A] focus-ring"
        >
          <option value="">All Roles</option>
          <option value="FACULTY">Faculty</option>
          <option value="SUPER ADMIN">Super Admin</option>
          <option value="SYSTEM">System</option>
        </select>

        <span className="text-[#737373] ml-auto">
          Total Recorded Events: <strong>{total}</strong>
        </span>
      </div>

      {/* Table */}
      {isLoading ? (
        <div className="p-8 text-center bg-white border border-[#E5E5E5] rounded-xs text-xs text-[#737373]">
          Loading audit events...
        </div>
      ) : logs.length === 0 ? (
        <div className="p-12 text-center bg-white border border-[#E5E5E5] rounded-xs shadow-xs">
          <ShieldCheck className="w-10 h-10 text-[#A8A29E] mx-auto mb-2" />
          <h3 className="text-sm font-semibold text-[#1A1A1A]">No Audit Logs Found</h3>
          <p className="text-xs text-[#737373] mt-1">Try clearing filters to inspect all recorded system events.</p>
        </div>
      ) : (
        <div className="bg-white border border-[#E5E5E5] rounded-xs overflow-x-auto shadow-xs">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-[#FAFAF9] border-b border-[#E5E5E5] text-[#525252] font-semibold">
                <th className="py-2.5 px-3 w-44">Server Timestamp (IST)</th>
                <th className="py-2.5 px-3 w-40">Actor</th>
                <th className="py-2.5 px-3 w-44">Action</th>
                <th className="py-2.5 px-3 w-28">Entity</th>
                <th className="py-2.5 px-3">Details / Metadata</th>
                <th className="py-2.5 px-3 w-28">IP Address</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E5E5]">
              {logs.map((log) => (
                <tr key={log._id} className="hover:bg-[#FAFAF9] transition-colors">
                  <td className="py-2.5 px-3 font-mono text-[#737373]">{log.timestampIST}</td>
                  <td className="py-2.5 px-3">
                    <span className="font-semibold text-[#1A1A1A] block">{log.actorName}</span>
                    <span className="text-[11px] text-[#737373] block">{log.actorRole}</span>
                  </td>
                  <td className="py-2.5 px-3">
                    <span
                      className={`font-mono text-[11px] font-bold px-1.5 py-0.5 rounded-xs border ${
                        log.action.includes('ALLOCATION') || log.action.includes('SELECTED')
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          : log.action.includes('REASSIGN') || log.action.includes('RESET')
                          ? 'bg-rose-50 text-rose-800 border-rose-200'
                          : 'bg-[#FAFAF9] text-[#525252] border-[#E5E5E5]'
                      }`}
                    >
                      {log.action}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-[#525252]">{log.entity}</td>
                  <td className="py-2.5 px-3 text-[#1A1A1A]">
                    {log.metadata && Object.keys(log.metadata).length > 0 ? (
                      <span className="font-mono text-[11px] text-[#525252]">
                        {JSON.stringify(log.metadata).slice(0, 80)}
                        {JSON.stringify(log.metadata).length > 80 ? '...' : ''}
                      </span>
                    ) : (
                      <span className="text-[#A8A29E]">—</span>
                    )}
                  </td>
                  <td className="py-2.5 px-3 font-mono text-[11px] text-[#737373]">{log.ipAddress || '127.0.0.1'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
