import path from 'path';
import fs from 'fs';
import { parseWorkbook, importWorkbookToDatabase } from '../services/excel/excelImportService.js';
import { generateFinalExcelWorkbook } from '../services/excel/excelExportService.js';
import { AuditLog } from '../models/AuditLog.js';
import { formatIST } from '../utils/istTime.js';

const OFFICIAL_TEMPLATE_FILENAME = 'RBS-Final Exam Data Odd Semester-2026-27 (2).xlsx';

export const getTemplatePath = () => {
  const candidateNames = [
    OFFICIAL_TEMPLATE_FILENAME,
    'RBS-Final Exam Data Odd Semester-2026-27.xlsx',
    'subject_allocation.xlsx',
  ];
  const candidateDirs = [
    path.resolve('.'),
    path.resolve('..'),
    path.resolve('server'),
    path.resolve('server/templates'),
    'c:/Users/nikmi/OneDrive/Desktop/Minor',
    'c:/Users/nikmi/OneDrive/Desktop/Minor/server',
  ];

  for (const name of candidateNames) {
    for (const dir of candidateDirs) {
      const p = path.join(dir, name);
      if (fs.existsSync(p)) return p;
    }
  }
  return path.resolve(OFFICIAL_TEMPLATE_FILENAME);
};

export const previewExcelImport = async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: 'No Excel file was uploaded. Please upload a .xlsx file.',
      });
    }

    const preview = await parseWorkbook(req.file.buffer);

    return res.status(200).json({
      success: true,
      message: 'Excel workbook parsed successfully.',
      preview,
    });
  } catch (error) {
    next(error);
  }
};

export const confirmExcelImport = async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: 'Please re-upload or provide the Excel file to confirm import.',
      });
    }

    const parsed = await parseWorkbook(req.file.buffer);
    const stats = await importWorkbookToDatabase(parsed, req.user, req.ip);

    return res.status(200).json({
      success: true,
      message: 'Academic subjects and structure imported successfully into database.',
      stats,
    });
  } catch (error) {
    next(error);
  }
};

export const downloadFinalExcel = async (req, res, next) => {
  try {
    const templatePath = getTemplatePath();

    if (!fs.existsSync(templatePath)) {
      return res.status(404).json({
        success: false,
        message: 'Institutional reference template RBS-Final Exam Data Odd Semester-2026-27 (2).xlsx not found on server.',
      });
    }

    const workbook = await generateFinalExcelWorkbook(templatePath);

    const filename = 'GBU-FSAP-Final-Subject-Allocation.xlsx';
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

    await workbook.xlsx.write(res);
    res.end();

    // Record audit log
    await AuditLog.create({
      actorId: req.user._id,
      actorName: req.user.name,
      actorRole: 'SUPER ADMIN',
      action: 'EXPORT_EXCEL',
      entity: 'ExcelReport',
      entityId: filename,
      ipAddress: req.ip,
      timestamp: new Date(),
      timestampIST: formatIST(new Date()),
    });
  } catch (error) {
    next(error);
  }
};
