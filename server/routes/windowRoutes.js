import { Router } from 'express';
import { getActiveWindow, updateWindow } from '../controllers/windowController.js';
import { requireAuth, requireSuperAdmin } from '../middleware/authMiddleware.js';

const router = Router();

router.get('/active', requireAuth, getActiveWindow);
router.put('/', requireAuth, requireSuperAdmin, updateWindow);

export default router;
