import { SupportTicket } from '../models/SupportTicket.js';
import { Notification } from '../models/Notification.js';
import { broadcastTicketUpdate, sendNotificationToUser } from '../sockets/socketHandler.js';
import { formatIST } from '../utils/istTime.js';

export const createTicket = async (req, res, next) => {
  try {
    const { category, subject, description, priority } = req.body;

    if (!subject || !description) {
      return res.status(400).json({
        success: false,
        message: 'Subject and description are required.',
      });
    }

    // Generate unique Ticket ID: e.g. "Ticket #1024"
    const count = await SupportTicket.countDocuments();
    const ticketNumber = `Ticket #${1001 + count}`;

    let screenshotUrl = null;
    if (req.file) {
      screenshotUrl = `/uploads/screenshots/${req.file.filename}`;
    }

    const now = new Date();
    const nowIST = formatIST(now);

    const ticket = await SupportTicket.create({
      ticketNumber,
      facultyId: req.user._id,
      category: category || 'ALLOCATION_ISSUE',
      subject,
      description,
      priority: priority || 'MEDIUM',
      status: 'OPEN',
      screenshotUrl,
      replies: [],
    });

    // Notify Super Admin
    broadcastTicketUpdate({
      ticketId: ticket._id,
      ticketNumber: ticket.ticketNumber,
      subject: ticket.subject,
      facultyName: req.user.name,
      priority: ticket.priority,
      status: ticket.status,
      action: 'CREATED',
    });

    return res.status(201).json({
      success: true,
      message: `Support ticket ${ticketNumber} created successfully.`,
      ticket,
    });
  } catch (error) {
    next(error);
  }
};

export const getTickets = async (req, res, next) => {
  try {
    const filter = {};
    if (req.user.role === 'FACULTY') {
      filter.facultyId = req.user._id;
    } else {
      // Super admin can filter by status or faculty
      if (req.query.status) filter.status = req.query.status;
      if (req.query.priority) filter.priority = req.query.priority;
    }

    const tickets = await SupportTicket.find(filter)
      .populate('facultyId', 'name email facultyId department phoneNumber')
      .populate('replies.senderId', 'name role')
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      tickets,
    });
  } catch (error) {
    next(error);
  }
};

export const getTicketById = async (req, res, next) => {
  try {
    const { id } = req.params;
    const ticket = await SupportTicket.findById(id)
      .populate('facultyId', 'name email facultyId department designation phoneNumber')
      .populate('replies.senderId', 'name role');

    if (!ticket) {
      return res.status(404).json({ success: false, message: 'Ticket not found.' });
    }

    // Faculty can only view their own tickets
    if (req.user.role === 'FACULTY' && ticket.facultyId._id.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, message: 'Access denied to this ticket.' });
    }

    return res.status(200).json({
      success: true,
      ticket,
    });
  } catch (error) {
    next(error);
  }
};

export const replyTicket = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { message } = req.body;

    if (!message || !message.trim()) {
      return res.status(400).json({ success: false, message: 'Reply message cannot be empty.' });
    }

    const ticket = await SupportTicket.findById(id);
    if (!ticket) {
      return res.status(404).json({ success: false, message: 'Ticket not found.' });
    }

    const now = new Date();
    const nowIST = formatIST(now);

    ticket.replies.push({
      senderId: req.user._id,
      senderRole: req.user.role,
      message: message.trim(),
      createdAt: now,
      createdAtIST: nowIST,
    });

    // If Admin replies, update status to IN_PROGRESS if OPEN
    if (req.user.role === 'SUPER ADMIN' && ticket.status === 'OPEN') {
      ticket.status = 'IN_PROGRESS';
    }

    await ticket.save();

    // Create Notification for the faculty member if admin replied
    if (req.user.role === 'SUPER ADMIN') {
      await Notification.create({
        recipientId: ticket.facultyId,
        title: `Reply on ${ticket.ticketNumber}`,
        message: `Admin replied: "${message.slice(0, 80)}${message.length > 80 ? '...' : ''}"`,
        type: 'TICKET_REPLY',
        link: `/faculty/support`,
        createdAtIST: nowIST,
      });

      sendNotificationToUser(ticket.facultyId.toString(), {
        title: `Reply on ${ticket.ticketNumber}`,
        message: `Admin replied: "${message.slice(0, 80)}..."`,
      });
    }

    broadcastTicketUpdate({
      ticketId: ticket._id,
      ticketNumber: ticket.ticketNumber,
      action: 'REPLY_ADDED',
      senderRole: req.user.role,
      facultyId: ticket.facultyId.toString(),
    });

    return res.status(200).json({
      success: true,
      message: 'Reply posted successfully.',
      ticket,
    });
  } catch (error) {
    next(error);
  }
};

export const updateTicketStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { status, priority } = req.body;

    const ticket = await SupportTicket.findById(id);
    if (!ticket) {
      return res.status(404).json({ success: false, message: 'Ticket not found.' });
    }

    const now = new Date();
    const nowIST = formatIST(now);

    if (status) {
      ticket.status = status;
      if (status === 'RESOLVED' || status === 'CLOSED') {
        ticket.resolvedAt = now;
        ticket.resolvedAtIST = nowIST;
      }
    }
    if (priority) ticket.priority = priority;

    await ticket.save();

    // Notify faculty of resolution
    if (status === 'RESOLVED') {
      await Notification.create({
        recipientId: ticket.facultyId,
        title: `${ticket.ticketNumber} Resolved`,
        message: `Your support ticket regarding "${ticket.subject}" has been marked as RESOLVED.`,
        type: 'TICKET_REPLY',
        link: `/faculty/support`,
        createdAtIST: nowIST,
      });
    }

    broadcastTicketUpdate({
      ticketId: ticket._id,
      ticketNumber: ticket.ticketNumber,
      action: 'STATUS_UPDATED',
      status: ticket.status,
      facultyId: ticket.facultyId.toString(),
    });

    return res.status(200).json({
      success: true,
      message: `Ticket status updated to ${ticket.status}.`,
      ticket,
    });
  } catch (error) {
    next(error);
  }
};
