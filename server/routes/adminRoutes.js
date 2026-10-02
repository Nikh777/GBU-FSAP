import { Router } from 'express';
import {
  getDashboardOverview,
  getFacultyList,
  getFacultyById,
  getFacultyProfile,
  searchFaculty,
  deactivateFaculty,
  reactivateFaculty,
  createFaculty,
  updateFaculty,
  deleteFaculty,
  getAuditLogs,
  resetAllocations,
} from '../controllers/adminController.js';
import { handleUnfinalizeAllocations, handleAdminUnassign } from '../controllers/allocationController.js';
import { requireAuth, requireSuperAdmin } from '../middleware/authMiddleware.js';

const router = Router();

router.use(requireAuth, requireSuperAdmin);

router.get('/overview', getDashboardOverview);
router.get('/faculty/search', searchFaculty);
router.get('/faculty', getFacultyList);
router.get('/faculty/:id/profile', getFacultyProfile);
router.get('/faculty/:id', getFacultyProfile);
router.post('/faculty/:id/deactivate', deactivateFaculty);
router.post('/faculty/:id/reactivate', reactivateFaculty);
router.post('/faculty', createFaculty);
router.put('/faculty/:id', updateFaculty);
router.delete('/faculty/:id', deleteFaculty);
router.get('/audit-logs', getAuditLogs);
router.post('/reset-allocations', resetAllocations);
router.post('/unassign', handleAdminUnassign);
router.post('/allocation-window/unfinalize', handleUnfinalizeAllocations);

export default router;
