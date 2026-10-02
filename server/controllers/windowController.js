import { AllocationWindow } from '../models/AllocationWindow.js';
import { AuditLog } from '../models/AuditLog.js';
import { broadcastWindowUpdated, broadcastLiveActivity } from '../sockets/socketHandler.js';
import { formatIST } from '../utils/istTime.js';

export const getActiveWindow = async (req, res, next) => {
  try {
    let window = await AllocationWindow.findOne().sort({ createdAt: -1 });

    if (!window) {
      // Default initial window if none exists
      const now = new Date();
      const endTime = new Date(now.getTime() + 2 * 60 * 60 * 1000); // 2 hours window
      window = await AllocationWindow.create({
        title: 'Odd Semester 2025-26 Faculty Subject Allocation Window',
        academicSession: '2025-26',
        status: 'UPCOMING',
        startTime: now,
        endTime: endTime,
        timezone: 'Asia/Kolkata',
      });
    }

    const now = new Date();
    // Auto status evaluation if autoClose is true
    if (window.status === 'OPEN' && now >= window.endTime) {
      window.status = 'CLOSED';
      await window.save();
      broadcastWindowUpdated({
        windowId: window._id,
        status: 'CLOSED',
      });
    } else if (window.status === 'UPCOMING' && now >= window.startTime && now < window.endTime) {
      window.status = 'OPEN';
      await window.save();
      broadcastWindowUpdated({
        windowId: window._id,
        status: 'OPEN',
      });
    }

    const remainingSeconds = Math.max(0, Math.floor((window.endTime - now) / 1000));
    const isWindowOpen = window.status === 'OPEN' || window.status === 'CLOSING_SOON';

    return res.status(200).json({
      success: true,
      window,
      serverTimeIST: formatIST(now),
      serverTimestamp: now.toISOString(),
      remainingSeconds,
      isWindowOpen,
    });
  } catch (error) {
    next(error);
  }
};

export const updateWindow = async (req, res, next) => {
  try {
    const { title, academicSession, status, startTime, endTime } = req.body;
    let window = await AllocationWindow.findOne().sort({ createdAt: -1 });

    if (!window) {
      window = new AllocationWindow();
    }

    const oldStatus = window.status;

    if (title) window.title = title;
    if (academicSession) window.academicSession = academicSession;
    if (status) window.status = status;
    if (startTime) window.startTime = new Date(startTime);
    if (endTime) window.endTime = new Date(endTime);

    await window.save();

    const now = new Date();
    const nowIST = formatIST(now);

    await AuditLog.create({
      actorId: req.user._id,
      actorName: req.user.name,
      actorRole: 'SUPER ADMIN',
      action: 'WINDOW_STATUS_CHANGE',
      entity: 'AllocationWindow',
      entityId: window._id.toString(),
      oldValue: { status: oldStatus },
      newValue: { status: window.status, startTime: window.startTime, endTime: window.endTime },
      ipAddress: req.ip,
      timestamp: now,
      timestampIST: nowIST,
    });

    broadcastWindowUpdated({
      windowId: window._id,
      status: window.status,
      startTime: window.startTime,
      endTime: window.endTime,
      serverTimeIST: nowIST,
    });

    broadcastLiveActivity({
      type: 'WINDOW_UPDATE',
      message: `Allocation Window state changed to: ${window.status}`,
      timestampIST: nowIST,
    });

    return res.status(200).json({
      success: true,
      message: `Allocation window updated to ${window.status}.`,
      window,
    });
  } catch (error) {
    next(error);
  }
};
