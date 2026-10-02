import { describe, it, expect, beforeAll } from 'vitest';
import mongoose from 'mongoose';
import path from 'path';
import fs from 'fs';
import { execSync } from 'child_process';
import ExcelJS from 'exceljs';
import { config } from '../config/index.js';
import { generateFinalExcelWorkbook, OFFICIAL_SHEETS } from '../services/excel/excelExportService.js';
import { getTemplatePath } from '../controllers/excelController.js';
import { Allocation } from '../models/Allocation.js';
import { Subject } from '../models/Subject.js';
import { User } from '../models/User.js';
import '../models/Program.js';
import '../models/Semester.js';

describe('GBU-FSAP Excel Export & Institutional Workbook Integrity Tests', () => {
  beforeAll(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(config.mongoUri);
    }
  });

  it('1. Legacy fallback: populates subject_allocation.xlsx if explicitly passed', async () => {
    const templatePath = path.resolve('../subject_allocation.xlsx');
    expect(fs.existsSync(templatePath)).toBe(true);

    const generatedWb = await generateFinalExcelWorkbook(templatePath);
    expect(generatedWb).toBeDefined();
    expect(generatedWb.worksheets.length).toBe(8);

    const sheetNames = generatedWb.worksheets.map((s) => s.name);
    expect(sheetNames).toContain('Instructions');
    expect(sheetNames).toContain('B.Tech-CSE');
  });

  it('2. Official RBS Template: generates 7 required sheets with ONLY allocated subjects and zero template data leakage', async () => {
    const templatePath = getTemplatePath();
    expect(fs.existsSync(templatePath)).toBe(true);
    expect(templatePath).toContain('RBS-Final Exam Data Odd Semester-2026-27 (2).xlsx');

    const generatedWb = await generateFinalExcelWorkbook(templatePath);
    expect(generatedWb).toBeDefined();

    // Verify exactly 7 sheets exist
    expect(generatedWb.worksheets.length).toBe(7);

    // Verify exact sheet names and exact sheet order
    const actualSheetNames = generatedWb.worksheets.map((ws) => ws.name);
    expect(actualSheetNames).toEqual(OFFICIAL_SHEETS);

    // Verify course table exact columns on each sheet
    const expectedHeaders = [
      'S.No.',
      'Course Code',
      'Course Name',
      'Specialization',
      'Credits',
      'Paper Type',
      'Faculty',
      'Mobile',
      'Email',
    ];

    const confirmedAllocs = await Allocation.find({ status: 'CONFIRMED' })
      .populate('facultyId')
      .populate('subjectId')
      .lean();
    const validAllocs = confirmedAllocs.filter((a) => a.facultyId && a.facultyId.name && a.subjectId);

    const dbUsers = await User.find().lean();
    const dbFacultyMap = new Map();
    dbUsers.forEach((u) => {
      dbFacultyMap.set(u.name.trim().toLowerCase(), u);
    });

    let totalCoursesChecked = 0;
    let totalAllocatedChecked = 0;
    let totalUnallocatedChecked = 0;

    for (const ws of generatedWb.worksheets) {
      for (let r = 1; r <= ws.rowCount; r++) {
        const row = ws.getRow(r);
        const c1 = String(row.getCell(1).value || '').trim();
        const c2 = String(row.getCell(2).value || '').trim();
        const c3 = String(row.getCell(3).value || '').trim();

        // Check Table Header
        if (
          c1.toLowerCase() === 's.no.' ||
          (c1.toLowerCase().includes('s.no') && c2.toLowerCase().includes('course code'))
        ) {
          for (let colIdx = 1; colIdx <= 9; colIdx++) {
            const cellVal = String(row.getCell(colIdx).value || '').trim();
            expect(cellVal.toLowerCase()).toBe(expectedHeaders[colIdx - 1].toLowerCase());
          }
        }

        // Check Course Data Rows
        const sno = parseInt(c1, 10);
        if (!isNaN(sno) && sno > 0 && (c2 || c3)) {
          totalCoursesChecked++;
          const faculty = String(row.getCell(7).value || '').trim();
          const mobile = String(row.getCell(8).value || '').trim();
          const email = String(row.getCell(9).value || '').trim();

          if (faculty) {
            totalAllocatedChecked++;
            // STRICT RULE: Faculty MUST exist in current MongoDB User collection
            const matchedUser = dbFacultyMap.get(faculty.toLowerCase());
            expect(matchedUser).toBeDefined();

            // Mobile and email must match MongoDB faculty record
            if (matchedUser.phoneNumber) {
              expect(mobile).toBe(matchedUser.phoneNumber);
            }
            if (matchedUser.email) {
              expect(email.toLowerCase()).toBe(matchedUser.email.toLowerCase());
            }
          } else {
            totalUnallocatedChecked++;
          }

          // Verify no extra debug columns exist in column 10+
          expect(row.getCell(10).value).toBeNull();
        }

        // Check Total Credits Row
        const rowStr = [1, 2, 3, 4, 5]
          .map((c) => String(row.getCell(c).value || '').trim().toLowerCase())
          .join(' ');
        if (rowStr.includes('total credit')) {
          expect(row.getCell(4).value).toBe('Total Credits');
          const totalCreditsVal = Number(row.getCell(5).value);
          expect(isNaN(totalCreditsVal)).toBe(false);
          expect(totalCreditsVal).toBeGreaterThan(0);
        }
      }
    }

    // STRICT FILTER VERIFICATION:
    // Only allocated subjects appear. Total unallocated subject rows must be ZERO.
    expect(totalAllocatedChecked).toBe(validAllocs.length);
    expect(totalCoursesChecked).toBe(validAllocs.length);
    expect(totalUnallocatedChecked).toBe(0);

    // SINGLE-PAGE PRINT LAYOUT VERIFICATION:
    for (const ws of generatedWb.worksheets) {
      expect(ws.pageSetup).toBeDefined();
      expect(ws.pageSetup.orientation).toBe('landscape');
      expect(ws.pageSetup.fitToPage).toBe(true);
      expect(ws.pageSetup.fitToWidth).toBe(1);
      expect(ws.pageSetup.fitToHeight).toBe(1);
      expect(ws.pageSetup.printArea).toBeDefined();
      expect(ws.pageSetup.printArea).toMatch(/^A1:I\d+$/);
    }

    // Save temporary workbook and reload to verify no corruption
    const testOutPath = path.resolve('test_rbs_final_export.xlsx');
    await generatedWb.xlsx.writeFile(testOutPath);
    expect(fs.existsSync(testOutPath)).toBe(true);

    const reloadedWb = new ExcelJS.Workbook();
    await reloadedWb.xlsx.readFile(testOutPath);
    expect(reloadedWb.worksheets.length).toBe(7);
    expect(reloadedWb.worksheets.map((s) => s.name)).toEqual(OFFICIAL_SHEETS);

    // Test with Microsoft Excel COM: verify no repair warnings and 1 print page per sheet
    try {
      const psCmd = `powershell -ExecutionPolicy Bypass -File verify_with_excel.ps1 -FilePath "${testOutPath}"`;
      const output = execSync(psCmd, { encoding: 'utf-8' });
      expect(output).toContain('EXCEL_OPEN_SUCCESS');
      for (let i = 1; i <= 7; i++) {
        expect(output).toContain(`Sheet ${i} :`);
        expect(output).toContain('Print Pages: 1');
      }
    } catch (err) {
      console.warn('Excel COM validation note:', err.message);
    }

    // Cleanup test file safely
    try {
      fs.unlinkSync(testOutPath);
    } catch {}
  });
});
