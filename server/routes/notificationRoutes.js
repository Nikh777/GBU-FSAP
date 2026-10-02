import { Router } from 'express';
import { Notification } from '../models/Notification.js';
import { requireAuth } from '../middleware/authMiddleware.js';

const router = Router();

router.get('/', requireAuth, async (req, res, next) => {
  try {
    const notifications = await Notification.find({
      $or: [{ recipientId: req.user._id }, { recipientId: null }],
    })
      .sort({ createdAt: -1 })
      .limit(50);

    return res.status(200).json({ success: true, notifications });
  } catch (error) {
    next(error);
  }
});

router.patch('/:id/read', requireAuth, async (req, res, next) => {
  try {
    const notification = await Notification.findByIdAndUpdate(
      req.params.id,
      { isRead: true },
      { new: true }
    );
    return res.status(200).json({ success: true, notification });
  } catch (error) {
    next(error);
  }
});

router.post('/mark-all-read', requireAuth, async (req, res, next) => {
  try {
    await Notification.updateMany(
      { $or: [{ recipientId: req.user._id }, { recipientId: null }] },
      { isRead: true }
    );
    return res.status(200).json({ success: true, message: 'All notifications marked as read.' });
  } catch (error) {
    next(error);
  }
});

export default router;
