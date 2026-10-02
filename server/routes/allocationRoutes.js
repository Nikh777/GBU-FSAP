import { Router } from 'express';
import {
  handleSelectSubject,
  handleUnselectSubject,
  handleManualAllocate,
  handleReassign,
  handleAdminUnassign,
  handleFinalizeAllocations,
  handleUnfinalizeAllocations,
  getMyAllocations,
  getAllAllocations,
  getUnallocatedSubjects,
} from '../controllers/allocationController.js';
import { requireAuth, requireSuperAdmin, requireFaculty } from '../middleware/authMiddleware.js';
import { allocationLimiter } from '../middleware/rateLimiter.js';

const router = Router();

// Faculty operations
router.post('/select', requireAuth, requireFaculty, allocationLimiter, handleSelectSubject);
router.post('/unselect', requireAuth, requireFaculty, allocationLimiter, handleUnselectSubject);
router.delete('/:allocationId', requireAuth, requireFaculty, allocationLimiter, handleUnselectSubject);
router.get('/my', requireAuth, requireFaculty, getMyAllocations);

// Super Admin operations
router.get('/all', requireAuth, requireSuperAdmin, getAllAllocations);
router.get('/unallocated', requireAuth, requireSuperAdmin, getUnallocatedSubjects);
router.post('/manual', requireAuth, requireSuperAdmin, handleManualAllocate);
router.post('/reassign', requireAuth, requireSuperAdmin, handleReassign);
router.post('/unassign', requireAuth, requireSuperAdmin, handleAdminUnassign);
router.post('/finalize', requireAuth, requireSuperAdmin, handleFinalizeAllocations);
router.post('/unfinalize', requireAuth, requireSuperAdmin, handleUnfinalizeAllocations);

export default router;
