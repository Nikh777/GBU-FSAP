import React, { useState, useEffect } from 'react';
import { apiClient } from '../../api/client';
import { SupportTicket } from '../../types';
import { Button } from '../../components/common/Button';
import { Input } from '../../components/common/Input';
import { Badge } from '../../components/common/Badge';
import { Modal } from '../../components/common/Modal';
import { HelpCircle, Plus, Send, Paperclip, MessageSquare, Clock } from 'lucide-react';

export const HelpSupportPage: React.FC = () => {
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [activeTicket, setActiveTicket] = useState<SupportTicket | null>(null);

  // New Ticket Form State
  const [isNewModalOpen, setIsNewModalOpen] = useState(false);
  const [category, setCategory] = useState('ALLOCATION_ISSUE');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState('MEDIUM');
  const [screenshot, setScreenshot] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Reply state
  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);

  const fetchTickets = async () => {
    try {
      const res = await apiClient.get('/support');
      if (res.data.success) {
        setTickets(res.data.tickets);
      }
    } catch (err) {
      console.error('[Fetch Tickets Error]:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchTickets();
  }, []);

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !description.trim()) {
      setFormError('Subject and description are required.');
      return;
    }

    setSubmitting(true);
    setFormError(null);

    const formData = new FormData();
    formData.append('category', category);
    formData.append('subject', subject.trim());
    formData.append('description', description.trim());
    formData.append('priority', priority);
    if (screenshot) {
      formData.append('screenshot', screenshot);
    }

    try {
      const res = await apiClient.post('/support', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      if (res.data.success) {
        setIsNewModalOpen(false);
        setSubject('');
        setDescription('');
        setScreenshot(null);
        await fetchTickets();
      }
    } catch (err: any) {
      setFormError(err.response?.data?.message || 'Failed to submit support ticket.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendReply = async () => {
    if (!activeTicket || !replyText.trim()) return;

    setSendingReply(true);
    try {
      const res = await apiClient.post(`/support/${activeTicket._id}/reply`, {
        message: replyText.trim(),
      });

      if (res.data.success) {
        setReplyText('');
        // Update ticket in state
        setActiveTicket(res.data.ticket);
        await fetchTickets();
      }
    } catch (err: any) {
      console.error('[Send Reply Error]:', err);
    } finally {
      setSendingReply(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-editorial font-bold text-[#1A1A1A]">Help & Support</h1>
          <p className="text-xs text-[#525252] mt-0.5">
            Submit questions, report allocation discrepancies, or attach screenshots for administrative assistance.
          </p>
        </div>

        <Button variant="primary" size="md" onClick={() => setIsNewModalOpen(true)} className="gap-2">
          <Plus className="w-4 h-4" />
          <span>New Support Ticket</span>
        </Button>
      </div>

      {/* Ticket List */}
      {isLoading ? (
        <div className="p-8 text-center bg-white border border-[#E5E5E5] rounded-xs text-xs text-[#737373]">
          Loading your support tickets...
        </div>
      ) : tickets.length === 0 ? (
        <div className="p-12 text-center bg-white border border-[#E5E5E5] rounded-xs shadow-xs">
          <HelpCircle className="w-10 h-10 text-[#A8A29E] mx-auto mb-2" />
          <h3 className="text-sm font-semibold text-[#1A1A1A]">No Active Tickets</h3>
          <p className="text-xs text-[#737373] mt-1">You haven't opened any support tickets yet.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {tickets.map((t) => (
            <div
              key={t._id}
              onClick={() => setActiveTicket(t)}
              className="p-4 bg-white border border-[#E5E5E5] hover:border-gbu-maroon/50 rounded-xs transition-colors cursor-pointer shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-bold text-gbu-maroon">{t.ticketNumber}</span>
                  <span className="text-xs font-semibold text-[#1A1A1A]">{t.subject}</span>
                </div>
                <p className="text-xs text-[#525252] line-clamp-1">{t.description}</p>
                <div className="text-[11px] text-[#737373] flex items-center gap-3">
                  <span>Category: {t.category.replace('_', ' ')}</span>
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
                <span className="text-[11px] font-bold text-[#737373] px-2 py-0.5 bg-[#F5F5F4] rounded-xs border border-[#E5E5E5]">
                  {t.priority}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* New Ticket Modal */}
      <Modal
        isOpen={isNewModalOpen}
        onClose={() => setIsNewModalOpen(false)}
        title="Open Support Ticket"
        subtitle="Submit your issue directly to the Super Administrator"
        maxWidth="lg"
      >
        <form onSubmit={handleCreateTicket} className="space-y-4">
          {formError && (
            <div role="alert" className="p-3 text-xs bg-rose-50 border border-rose-300 text-rose-800 rounded-xs">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#1A1A1A] mb-1.5 uppercase">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-white border border-[#E5E5E5] rounded-xs focus-ring"
              >
                <option value="ALLOCATION_ISSUE">Allocation Conflict / Issue</option>
                <option value="TECHNICAL_GLITCH">Technical Glitch / Error</option>
                <option value="SUBJECT_DISCREPANCY">Subject or Credit Discrepancy</option>
                <option value="ACCOUNT_ACCESS">Account or Profile Issue</option>
                <option value="OTHER">Other Academic Query</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#1A1A1A] mb-1.5 uppercase">Priority</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-white border border-[#E5E5E5] rounded-xs focus-ring"
              >
                <option value="LOW">Low</option>
                <option value="MEDIUM">Medium</option>
                <option value="HIGH">High (Urgent)</option>
                <option value="CRITICAL">Critical (Window Issue)</option>
              </select>
            </div>
          </div>

          <Input
            label="Subject / Topic"
            placeholder="e.g. Unable to select AI401 due to department restriction"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            required
          />

          <div>
            <label className="block text-xs font-semibold text-[#1A1A1A] mb-1.5 uppercase">Description</label>
            <textarea
              rows={4}
              placeholder="Describe the issue in detail..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-white border border-[#E5E5E5] rounded-xs focus-ring text-[#1A1A1A]"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#1A1A1A] mb-1.5 uppercase">
              Attach Screenshot (Optional)
            </label>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => setScreenshot(e.target.files?.[0] || null)}
              className="block w-full text-xs text-[#525252] file:mr-4 file:py-1.5 file:px-3 file:rounded-xs file:border-0 file:text-xs file:font-semibold file:bg-[#F5F5F4] file:text-[#1A1A1A] hover:file:bg-[#E7E5E4]"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-[#E5E5E5]">
            <Button variant="secondary" size="md" type="button" onClick={() => setIsNewModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" size="md" type="submit" isLoading={submitting}>
              Submit Ticket
            </Button>
          </div>
        </form>
      </Modal>

      {/* Ticket Details & Thread Modal */}
      {activeTicket && (
        <Modal
          isOpen={!!activeTicket}
          onClose={() => setActiveTicket(null)}
          title={`${activeTicket.ticketNumber} — ${activeTicket.subject}`}
          subtitle={`Status: ${activeTicket.status} | Priority: ${activeTicket.priority}`}
          maxWidth="xl"
        >
          <div className="space-y-4">
            <div className="p-3 bg-[#FAFAF9] border border-[#E5E5E5] rounded-xs text-xs text-[#1A1A1A]">
              <strong className="block text-gbu-maroon mb-1">Issue Description:</strong>
              <p className="whitespace-pre-wrap">{activeTicket.description}</p>
              {activeTicket.screenshotUrl && (
                <div className="mt-3 pt-3 border-t border-[#E5E5E5]">
                  <span className="text-[11px] font-semibold text-[#737373] block mb-1">Attached Screenshot:</span>
                  <a
                    href={activeTicket.screenshotUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-block border border-[#E5E5E5] rounded-xs overflow-hidden max-w-xs"
                  >
                    <img src={activeTicket.screenshotUrl} alt="Attached screenshot" className="w-full h-auto" />
                  </a>
                </div>
              )}
            </div>

            {/* Replies Thread */}
            <div className="space-y-3 pt-2">
              <h4 className="text-xs font-bold uppercase text-[#737373]">Discussion & Admin Replies</h4>
              {activeTicket.replies.length === 0 ? (
                <p className="text-xs text-[#A8A29E] italic">No replies yet. An administrator will respond shortly.</p>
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

            {/* Reply Input */}
            {activeTicket.status !== 'CLOSED' && (
              <div className="pt-3 border-t border-[#E5E5E5] space-y-2">
                <textarea
                  rows={3}
                  placeholder="Type your reply to the administrator..."
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-white border border-[#E5E5E5] rounded-xs focus-ring text-[#1A1A1A]"
                />
                <div className="flex justify-end">
                  <Button
                    variant="primary"
                    size="sm"
                    disabled={!replyText.trim() || sendingReply}
                    isLoading={sendingReply}
                    onClick={handleSendReply}
                  >
                    Send Reply
                  </Button>
                </div>
              </div>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
};
