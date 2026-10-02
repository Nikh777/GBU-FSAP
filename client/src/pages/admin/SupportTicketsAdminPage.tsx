import React, { useState, useEffect } from 'react';
import { apiClient } from '../../api/client';
import { SupportTicket } from '../../types';
import { Button } from '../../components/common/Button';
import { Badge } from '../../components/common/Badge';
import { Modal } from '../../components/common/Modal';
import { HelpCircle, MessageSquare, Check, X, Clock } from 'lucide-react';

export const SupportTicketsAdminPage: React.FC = () => {
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [activeTicket, setActiveTicket] = useState<SupportTicket | null>(null);

  // Reply form state
  const [replyText, setReplyText] = useState('');
  const [newStatus, setNewStatus] = useState('');
  const [sendingReply, setSendingReply] = useState(false);

  const fetchTickets = async () => {
    try {
      const params: any = {};
      if (statusFilter) params.status = statusFilter;
      if (priorityFilter) params.priority = priorityFilter;

      const res = await apiClient.get('/support', { params });
      if (res.data.success) {
        setTickets(res.data.tickets);
      }
    } catch (err) {
      console.error('[Fetch Admin Tickets Error]:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchTickets();
  }, [statusFilter, priorityFilter]);

  const handleOpenTicket = (t: SupportTicket) => {
    setActiveTicket(t);
    setNewStatus(t.status);
    setReplyText('');
  };

  const handleSendReply = async () => {
    if (!activeTicket) return;

    setSendingReply(true);
    try {
      // If reply text provided
      if (replyText.trim()) {
        await apiClient.post(`/support/${activeTicket._id}/reply`, {
          message: replyText.trim(),
        });
      }

      // If status changed
      if (newStatus && newStatus !== activeTicket.status) {
        await apiClient.patch(`/support/${activeTicket._id}/status`, {
          status: newStatus,
        });
      }

      setReplyText('');
      setActiveTicket(null);
      await fetchTickets();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to update ticket.');
    } finally {
      setSendingReply(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-editorial font-bold text-[#1A1A1A]">
          Help & Support Ticket Inbox
        </h1>
        <p className="text-xs text-[#525252] mt-0.5">
          Review faculty inquiries, inspect error screenshots, reply to issues, and resolve tickets.
        </p>
      </div>

      {/* Filters */}
      <div className="bg-white border border-[#E5E5E5] p-3 rounded-xs flex flex-wrap items-center gap-3 shadow-xs">
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="Filter Status"
          className="px-2.5 py-1.5 text-xs bg-[#FAFAF9] border border-[#E5E5E5] rounded-xs text-[#1A1A1A] focus-ring"
        >
          <option value="">All Statuses</option>
          <option value="OPEN">Open Only</option>
          <option value="IN_PROGRESS">In Progress</option>
          <option value="RESOLVED">Resolved</option>
          <option value="CLOSED">Closed</option>
        </select>

        <select
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value)}
          aria-label="Filter Priority"
          className="px-2.5 py-1.5 text-xs bg-[#FAFAF9] border border-[#E5E5E5] rounded-xs text-[#1A1A1A] focus-ring"
        >
          <option value="">All Priorities</option>
          <option value="CRITICAL">Critical</option>
          <option value="HIGH">High</option>
          <option value="MEDIUM">Medium</option>
          <option value="LOW">Low</option>
        </select>

        <span className="text-xs text-[#737373] ml-auto">
          Found <strong>{tickets.length}</strong> tickets
        </span>
      </div>

      {/* Tickets List */}
      {isLoading ? (
        <div className="p-8 text-center bg-white border border-[#E5E5E5] rounded-xs text-xs text-[#737373]">
          Loading support tickets...
        </div>
      ) : tickets.length === 0 ? (
        <div className="p-12 text-center bg-white border border-[#E5E5E5] rounded-xs shadow-xs">
          <HelpCircle className="w-10 h-10 text-[#A8A29E] mx-auto mb-2" />
          <h3 className="text-sm font-semibold text-[#1A1A1A]">No Tickets Matching Filters</h3>
          <p className="text-xs text-[#737373] mt-1">All faculty support inquiries have been handled.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {tickets.map((t) => (
            <div
              key={t._id}
              onClick={() => handleOpenTicket(t)}
              className="p-4 bg-white border border-[#E5E5E5] hover:border-gbu-maroon/50 rounded-xs transition-colors cursor-pointer shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-bold text-gbu-maroon">{t.ticketNumber}</span>
                  <span className="text-xs font-semibold text-[#1A1A1A]">{t.subject}</span>
                </div>
                <p className="text-xs text-[#525252] line-clamp-1">{t.description}</p>
                <div className="text-[11px] text-[#737373] flex items-center gap-3">
                  <span>Faculty: <strong>{t.facultyId?.name}</strong> ({t.facultyId?.facultyId})</span>
                  <span>&bull;</span>
                  <span>{t.category.replace('_', ' ')}</span>
                  <span>&bull;</span>
                  <span>{t.replies.length} replies</span>
                </div>
              </div>

              <div className="flex items-center gap-2 self-start sm:self-center">
                <Badge
                  variant={
                    t.status === 'RESOLVED'
                      ? 'available'
                      : t.status === 'IN_PROGRESS'
                      ? 'pending'
                      : t.status === 'CLOSED'
                      ? 'locked'
                      : 'neutral'
                  }
                >
                  {t.status}
                </Badge>
                <span
                  className={`text-[11px] font-bold px-2 py-0.5 rounded-xs border ${
                    t.priority === 'CRITICAL'
                      ? 'bg-rose-50 text-rose-800 border-rose-300'
                      : t.priority === 'HIGH'
                      ? 'bg-amber-50 text-amber-800 border-amber-300'
                      : 'bg-[#F5F5F4] text-[#737373] border-[#E5E5E5]'
                  }`}
                >
                  {t.priority}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Ticket Details & Reply Modal */}
      {activeTicket && (
        <Modal
          isOpen={!!activeTicket}
          onClose={() => setActiveTicket(null)}
          title={`${activeTicket.ticketNumber} &bull; ${activeTicket.subject}`}
          subtitle={`From: ${activeTicket.facultyId?.name} (${activeTicket.facultyId?.email})`}
          maxWidth="xl"
        >
          <div className="space-y-4 text-xs">
            {/* Description & Screenshot */}
            <div className="p-3.5 bg-[#FAFAF9] border border-[#E5E5E5] rounded-xs space-y-2">
              <div>
                <span className="text-[#737373] block uppercase text-[10px] font-bold">Issue Description:</span>
                <p className="text-[#1A1A1A] mt-1 whitespace-pre-wrap">{activeTicket.description}</p>
              </div>

              {activeTicket.screenshotUrl && (
                <div className="mt-2 pt-2 border-t border-[#E5E5E5]">
                  <span className="text-[10px] font-bold uppercase text-[#737373] block mb-1">
                    Attached Screenshot:
                  </span>
                  <a
                    href={activeTicket.screenshotUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-block border border-[#E5E5E5] rounded-xs overflow-hidden max-w-sm"
                  >
                    <img src={activeTicket.screenshotUrl} alt="Attached issue screenshot" className="w-full h-auto" />
                  </a>
                </div>
              )}
            </div>

            {/* Replies Thread */}
            <div className="space-y-2 pt-2">
              <span className="text-[10px] font-bold uppercase text-[#737373] block">Discussion History:</span>
              {activeTicket.replies.length === 0 ? (
                <p className="text-xs text-[#A8A29E] italic">No replies on this ticket yet.</p>
              ) : (
                <div className="space-y-2">
                  {activeTicket.replies.map((reply, idx) => (
                    <div
                      key={idx}
                      className={`p-3 rounded-xs text-xs border ${
                        reply.senderRole === 'SUPER ADMIN'
                          ? 'bg-gbu-maroon-50/50 border-gbu-maroon-200'
                          : 'bg-[#FAFAF9] border-[#E5E5E5]'
                      }`}
                    >
                      <div className="flex items-center justify-between text-[11px] font-semibold mb-1">
                        <span className={reply.senderRole === 'SUPER ADMIN' ? 'text-gbu-maroon' : 'text-[#1A1A1A]'}>
                          {reply.senderId?.name || (reply.senderRole === 'SUPER ADMIN' ? 'Super Administrator' : 'Faculty')} ({reply.senderRole})
                        </span>
                        <span className="text-[#737373] font-mono">{reply.createdAtIST}</span>
                      </div>
                      <p className="text-[#1A1A1A] whitespace-pre-wrap">{reply.message}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Status Selector & Reply Textarea */}
            <div className="pt-3 border-t border-[#E5E5E5] space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[#1A1A1A] mb-1.5 uppercase">
                  Update Ticket Status
                </label>
                <select
                  value={newStatus}
                  onChange={(e) => setNewStatus(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-white border border-[#E5E5E5] rounded-xs focus-ring"
                >
                  <option value="OPEN">OPEN</option>
                  <option value="IN_PROGRESS">IN_PROGRESS</option>
                  <option value="RESOLVED">RESOLVED</option>
                  <option value="CLOSED">CLOSED</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#1A1A1A] mb-1.5 uppercase">
                  Super Admin Reply (Sends In-App Notification to Faculty)
                </label>
                <textarea
                  rows={3}
                  placeholder="Provide resolution or instructions for faculty member..."
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-white border border-[#E5E5E5] rounded-xs focus-ring text-[#1A1A1A]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button variant="secondary" size="md" onClick={() => setActiveTicket(null)}>
                  Close
                </Button>
                <Button
                  variant="primary"
                  size="md"
                  isLoading={sendingReply}
                  disabled={sendingReply || (!replyText.trim() && newStatus === activeTicket.status)}
                  onClick={handleSendReply}
                >
                  Save & Dispatch Reply
                </Button>
              </div>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
};
