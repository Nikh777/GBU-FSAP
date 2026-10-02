import { Router } from 'express';
import {
  previewExcelImport,
  confirmExcelImport,
  downloadFinalExcel,
} from '../controllers/excelController.js';
import { requireAuth, requireSuperAdmin } from '../middleware/authMiddleware.js';
import { uploadExcel } from '../middleware/uploadMiddleware.js';

const router = Router();

router.post('/preview-import', requireAuth, requireSuperAdmin, uploadExcel.single('file'), previewExcelImport);
router.post('/confirm-import', requireAuth, requireSuperAdmin, uploadExcel.single('file'), confirmExcelImport);
router.get('/export-final', requireAuth, requireSuperAdmin, downloadFinalExcel);

export default router;
