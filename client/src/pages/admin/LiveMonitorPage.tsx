import React, { useState, useEffect } from 'react';
import { useSocketContext } from '../../context/SocketContext';
import { apiClient } from '../../api/client';
import { LiveDot } from '../../components/common/LiveDot';
import { Badge } from '../../components/common/Badge';
import { Activity, Clock, CheckCircle2, AlertCircle } from 'lucide-react';

export const LiveMonitorPage: React.FC = () => {
  const { socket, isConnected } = useSocketContext();
  const [events, setEvents] = useState<{ id: string; message: string; timeIST: string; type: string }[]>([]);
  const [stats, setStats] = useState({ total: 0, allocated: 0, unallocated: 0 });

  const fetchStats = async () => {
    try {
      const res = await apiClient.get('/admin/overview');
      if (res.data.success) {
        setStats({
          total: res.data.stats.totalSubjects,
          allocated: res.data.stats.allocatedSubjects,
          unallocated: res.data.stats.unallocatedSubjects,
        });
      }
    } catch (err) {
      console.error('[Live Monitor Fetch Error]:', err);
    }
  };

  useEffect(() => {
    fetchStats();
  }, []);

  useEffect(() => {
    const handleStatusUpdate = (payload: any) => {
      setStats((prev) => ({
        ...prev,
        allocated: Math.min(prev.total, prev.allocated + 1),
        unallocated: Math.max(0, prev.unallocated - 1),
      }));

      if (payload.lastAllocation) {
        const newEvent = {
          id: `${Date.now()}_${Math.random()}`,
          message: `${payload.code || payload.name} selected by ${payload.lastAllocation.facultyName}`,
          timeIST: payload.lastAllocation.timeIST,
          type: 'SELECTION',
        };
        setEvents((prev) => [newEvent, ...prev.slice(0, 49)]);
      }
    };

    const handleLiveActivity = (payload: any) => {
      const newEvent = {
        id: `${Date.now()}_${Math.random()}`,
        message: payload.message,
        timeIST: payload.timestampIST,
        type: payload.type || 'ACTIVITY',
      };
      setEvents((prev) => [newEvent, ...prev.slice(0, 49)]);
    };

    socket.on('subject:status-updated', handleStatusUpdate);
    socket.on('live-activity:event', handleLiveActivity);

    return () => {
      socket.off('subject:status-updated', handleStatusUpdate);
      socket.off('live-activity:event', handleLiveActivity);
    };
  }, [socket]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-editorial font-bold text-[#1A1A1A]">
            Live Allocation Monitor
          </h1>
          <p className="text-xs text-[#525252] mt-0.5">
            Real-time event stream capturing FCFS subject claims across Gautam Buddha University.
          </p>
        </div>

        <LiveDot isLive={isConnected} label={isConnected ? 'Live WebSocket Connected' : 'Reconnecting...'} />
      </div>

      {/* Real-time counters */}
      <div className="grid grid-cols-3 gap-4">
        <div className="p-4 bg-white border border-[#E5E5E5] rounded-xs shadow-xs text-center space-y-1">
          <span className="text-[10px] font-bold uppercase text-[#737373] block">Total Subjects</span>
          <span className="text-2xl font-bold text-[#1A1A1A] block">{stats.total}</span>
        </div>
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xs shadow-xs text-center space-y-1">
          <span className="text-[10px] font-bold uppercase text-emerald-800 block">Allocated</span>
          <span className="text-2xl font-bold text-emerald-900 block">{stats.allocated}</span>
        </div>
        <div className="p-4 bg-amber-50 border border-amber-200 rounded-xs shadow-xs text-center space-y-1">
          <span className="text-[10px] font-bold uppercase text-amber-800 block">Unallocated Remaining</span>
          <span className="text-2xl font-bold text-amber-900 block">{stats.unallocated}</span>
        </div>
      </div>

      {/* Event Stream */}
      <div className="bg-white border border-[#E5E5E5] p-5 rounded-xs shadow-xs space-y-4">
        <div className="flex items-center justify-between border-b border-[#F0F0F0] pb-3">
          <h3 className="text-sm font-bold text-[#1A1A1A]">Real-Time Event Stream</h3>
          <span className="text-[11px] text-[#737373] font-mono">Reconciled with server time</span>
        </div>

        {events.length === 0 ? (
          <div className="py-12 text-center text-xs text-[#737373] space-y-2">
            <Activity className="w-8 h-8 text-[#A8A29E] mx-auto animate-pulse" />
            <p className="font-medium text-[#1A1A1A]">Listening for live subject selection events...</p>
            <p className="text-[11px]">When faculty members claim subjects, real-time events will stream here instantly.</p>
          </div>
        ) : (
          <div className="space-y-2 max-h-[500px] overflow-y-auto">
            {events.map((ev) => (
              <div
                key={ev.id}
                className="p-3 bg-[#FAFAF9] border border-[#E5E5E5] rounded-xs flex items-center justify-between text-xs transition-colors hover:bg-white"
              >
                <div className="flex items-center gap-2.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                  <span className="font-semibold text-[#1A1A1A]">{ev.message}</span>
                </div>
                <span className="font-mono text-[11px] text-[#737373] shrink-0">{ev.timeIST}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
