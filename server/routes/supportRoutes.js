import { Router } from 'express';
import {
  createTicket,
  getTickets,
  getTicketById,
  replyTicket,
  updateTicketStatus,
} from '../controllers/supportController.js';
import { requireAuth, requireSuperAdmin } from '../middleware/authMiddleware.js';
import { uploadScreenshot } from '../middleware/uploadMiddleware.js';

const router = Router();

router.post('/', requireAuth, uploadScreenshot.single('screenshot'), createTicket);
router.get('/', requireAuth, getTickets);
router.get('/:id', requireAuth, getTicketById);
router.post('/:id/reply', requireAuth, replyTicket);
router.patch('/:id/status', requireAuth, requireSuperAdmin, updateTicketStatus);

export default router;
