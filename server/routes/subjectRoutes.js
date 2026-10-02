import { Router } from 'express';
import {
  getLiveSubjectSheet,
  createSubject,
  updateSubject,
  deleteSubject,
  getPrograms,
  getSemesters,
} from '../controllers/subjectController.js';
import { requireAuth, requireSuperAdmin } from '../middleware/authMiddleware.js';

const router = Router();

// Primary workflow: faculty & admin view live subject sheet
router.get('/sheet', requireAuth, getLiveSubjectSheet);
router.get('/programs', requireAuth, getPrograms);
router.get('/semesters', requireAuth, getSemesters);

// Super admin subject operations
router.post('/', requireAuth, requireSuperAdmin, createSubject);
router.put('/:id', requireAuth, requireSuperAdmin, updateSubject);
router.delete('/:id', requireAuth, requireSuperAdmin, deleteSubject);

export default router;
