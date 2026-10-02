import multer from 'multer';
import path from 'path';
import fs from 'fs';

// Ensure upload directories exist
const uploadBase = path.resolve('uploads');
const screenshotDir = path.join(uploadBase, 'screenshots');
const excelDir = path.join(uploadBase, 'excel');

if (!fs.existsSync(uploadBase)) fs.mkdirSync(uploadBase, { recursive: true });
if (!fs.existsSync(screenshotDir)) fs.mkdirSync(screenshotDir, { recursive: true });
if (!fs.existsSync(excelDir)) fs.mkdirSync(excelDir, { recursive: true });

// Screenshot storage
const screenshotStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, screenshotDir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    const uniqueName = `ticket_${Date.now()}_${Math.round(Math.random() * 1e9)}${ext}`;
    cb(null, uniqueName);
  },
});

const screenshotFilter = (req, file, cb) => {
  const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/jpg'];
  if (allowed.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error('Invalid image type. Only JPEG, PNG, and WebP are supported for screenshots.'));
  }
};

export const uploadScreenshot = multer({
  storage: screenshotStorage,
  fileFilter: screenshotFilter,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB limit
});

// Excel file upload memory storage for direct buffer parsing
export const uploadExcel = multer({
  storage: multer.memoryStorage(),
  fileFilter: (req, file, cb) => {
    const isExcel =
      file.mimetype === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' ||
      file.mimetype === 'application/vnd.ms-excel' ||
      file.originalname.endsWith('.xlsx') ||
      file.originalname.endsWith('.xls');

    if (isExcel) {
      cb(null, true);
    } else {
      cb(new Error('Invalid file type. Only Excel (.xlsx, .xls) workbooks are accepted.'));
    }
  },
  limits: { fileSize: 15 * 1024 * 1024 }, // 15MB limit
});
