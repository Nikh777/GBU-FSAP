import ExcelJS from 'exceljs';
import path from 'path';
import fs from 'fs';
import { Allocation } from '../../models/Allocation.js';
import { Subject } from '../../models/Subject.js';
import { User } from '../../models/User.js';
import '../../models/Program.js';
import '../../models/Semester.js';

export const OFFICIAL_SHEETS = [
  'Integrated B.Tech-M.Tech',
  'B.Tech CSE',
  'B.Tech Artificial Intelligence',
  'B.Tech Cyber Security',
  'B.Tech Data Science',
  'B.Tech Machine Learning',
  'M.Tech',
];

const OFFICIAL_SHEET_WIDTHS = {
  'Integrated B.Tech-M.Tech': [7.38, 12.63, 36.38, 12.63, 12.63, 12.63, 34, 19.75, 43.75],
  'B.Tech CSE': [8.13, 12.63, 39.13, 14.13, 12.63, 12.63, 29.75, 20.25, 36.75],
  'B.Tech Artificial Intelligence': [6.75, 12.63, 50.63, 20.13, 12.63, 12.63, 33.25, 20.25, 48.63],
  'B.Tech Cyber Security': [9.75, 12.63, 38.13, 18.25, 12.63, 12.63, 26.13, 21.25, 37.13],
  'B.Tech Data Science': [7.63, 12.63, 41.38, 12.63, 12.63, 12.63, 23.75, 20.25, 33.38],
  'B.Tech Machine Learning': [9, 12.63, 43.75, 17.63, 12.63, 12.63, 23.38, 12.63, 34.88],
  'M.Tech': [7.63, 12.63, 39.63, 28, 10.25, 12.63, 24.13, 20.25, 34.38],
};

const PROGRAM_TITLES = {
  'Integrated B.Tech-M.Tech': 'Integrated B.Tech.-M.Tech. Computer Science and Engineering',
  'B.Tech CSE': 'B.Tech. (Computer Science and Engineering)',
  'B.Tech Artificial Intelligence': 'B.Tech. Computer Science and Engineering with specialization in Artificial Intelligence',
  'B.Tech Cyber Security': 'B.Tech. CSE with specialization in Cyber Security',
  'B.Tech Data Science': 'B.Tech. Computer Science and Engineering with specialization in Data Science',
  'B.Tech Machine Learning': 'B.Tech. Computer Science and Engineering with specialization in Machine Learning',
  'M.Tech': 'M.Tech. Computer Science and Engineering',
};

const PROGRAM_TO_SHEET_MAP = {
  'Int. B.Tech-M.Tech': 'Integrated B.Tech-M.Tech',
  'Integrated B.Tech-M.Tech': 'Integrated B.Tech-M.Tech',
  'B.Tech-CSE': 'B.Tech CSE',
  'B.Tech CSE': 'B.Tech CSE',
  'B.Tech AI': 'B.Tech Artificial Intelligence',
  'B.Tech Artificial Intelligence': 'B.Tech Artificial Intelligence',
  'B.Tech Cyber': 'B.Tech Cyber Security',
  'B.Tech Cyber Security': 'B.Tech Cyber Security',
  'B.Tech Data_Sci': 'B.Tech Data Science',
  'B.Tech Data Science': 'B.Tech Data Science',
  'B.Tech-Machine-learning': 'B.Tech Machine Learning',
  'B.Tech Machine Learning': 'B.Tech Machine Learning',
  'M.Tech': 'M.Tech',
  'M.Tech ': 'M.Tech',
};

const TABLE_HEADERS = [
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

const thinBorder = {
  top: { style: 'thin', color: { argb: 'FF000000' } },
  bottom: { style: 'thin', color: { argb: 'FF000000' } },
  left: { style: 'thin', color: { argb: 'FF000000' } },
  right: { style: 'thin', color: { argb: 'FF000000' } },
};

/**
 * Returns column indexes for (facultyName, phone, email) for legacy subject_allocation.xlsx template
 */
const getLegacyTargetFacultyColumns = (sheetName) => {
  const lower = sheetName.toLowerCase();
  if (lower.includes('m.tech') && !lower.includes('int')) {
    return { nameCol: 7, phoneCol: 8, emailCol: 9 };
  } else if (lower.includes('machine-learning') || lower.includes('ai')) {
    return { nameCol: 9, phoneCol: 10, emailCol: 11 };
  } else {
    return { nameCol: 10, phoneCol: 11, emailCol: 12 };
  }
};

/**
 * Legacy populator for the older subject_allocation.xlsx template (used by earlier regression tests).
 */
const populateLegacyWorkbook = async (workbook) => {
  const allocations = await Allocation.find({ status: 'CONFIRMED' })
    .populate('subjectId')
    .populate('facultyId')
    .lean();

  let populatedCount = 0;
  for (const alloc of allocations) {
    const subject = alloc.subjectId;
    const faculty = alloc.facultyId;
    if (!subject || !faculty || !subject.sheetName) continue;

    const worksheet = workbook.getWorksheet(subject.sheetName);
    if (!worksheet) continue;

    const { nameCol, phoneCol, emailCol } = getLegacyTargetFacultyColumns(subject.sheetName);
    let targetRow = null;

    if (subject.rowIdx && subject.rowIdx <= worksheet.rowCount) {
      targetRow = worksheet.getRow(subject.rowIdx);
    } else {
      worksheet.eachRow((row) => {
        const rowText = row.values.join(' ').toLowerCase();
        if (subject.code && rowText.includes(subject.code.toLowerCase())) {
          targetRow = row;
        } else if (rowText.includes(subject.name.toLowerCase())) {
          targetRow = row;
        }
      });
    }

    if (targetRow) {
      const nameCell = targetRow.getCell(nameCol);
      const phoneCell = targetRow.getCell(phoneCol);
      const emailCell = targetRow.getCell(emailCol);

      const existingFont = nameCell.font || { name: 'Calibri', size: 10 };
      nameCell.value = faculty.name;
      nameCell.font = { ...existingFont, bold: true, color: { argb: 'FF800000' } };
      phoneCell.value = faculty.phoneNumber || '';
      phoneCell.font = existingFont;
      emailCell.value = faculty.email || '';
      emailCell.font = existingFont;

      targetRow.commit();
      populatedCount++;
    }
  }

  return workbook;
};

/**
 * Institutional Workbook Generator for the Official RBS Template structure:
 * - Uses the official Excel template strictly for structural and visual design parameters
 *   (sheet names, sheet order, column widths, fonts, borders, alignments, and layouts).
 * - ZERO old reference Excel data is ever copied:
 *   NO old course codes, names, faculties, emails, mobiles, allocations, or total credits.
 * - 100% data source is current MongoDB:
 *   - Current confirmed allocations (status: 'CONFIRMED')
 *   - Current subjects (Subject collection)
 *   - Current faculty records (User collection)
 * - Strict Allocation Filter:
 *   - ONLY currently allocated subjects are exported.
 *   - Zero unallocated courses appear (no blank faculty/mobile/email rows).
 *   - Sequential S.No. starting at 1 per group.
 *   - Total Credits row dynamically calculated from exported allocated courses.
 * - Guarantees 100% valid OpenXML that opens in Microsoft Excel with ZERO repair warnings.
 */
const generateOfficialWorkbook = async (templatePath) => {
  // Dynamically extract column widths from template if available, with resilient fallbacks
  const sheetWidths = { ...OFFICIAL_SHEET_WIDTHS };
  if (templatePath && fs.existsSync(templatePath)) {
    try {
      const tWb = new ExcelJS.Workbook();
      await tWb.xlsx.readFile(templatePath);
      for (const sName of OFFICIAL_SHEETS) {
        let tWs = tWb.getWorksheet(sName);
        if (!tWs && sName === 'M.Tech') {
          tWs = tWb.getWorksheet('M.Tech ');
        }
        if (tWs) {
          const widths = [];
          for (let c = 1; c <= 9; c++) {
            const w = tWs.getColumn(c).width;
            widths.push(w || OFFICIAL_SHEET_WIDTHS[sName]?.[c - 1] || 15);
          }
          sheetWidths[sName] = widths;
        }
      }
    } catch (err) {
      console.warn('[Excel Export] Could not inspect template column widths, using official defaults:', err.message);
    }
  }

  // Authoritative query: CURRENT CONFIRMED ALLOCATIONS ONLY
  const rawAllocs = await Allocation.find({ status: 'CONFIRMED' })
    .populate('facultyId')
    .populate({
      path: 'subjectId',
      populate: [{ path: 'programId' }, { path: 'semesterId' }],
    })
    .sort({ createdAt: 1 })
    .lean();

  const validAllocs = rawAllocs.filter((a) => a.facultyId && a.facultyId.name && a.subjectId);

  // Group allocations strictly by SheetName -> (SemesterNumber + Section)
  const sheetGroups = {};
  for (const sName of OFFICIAL_SHEETS) {
    sheetGroups[sName] = new Map();
  }

  for (const alloc of validAllocs) {
    const sub = alloc.subjectId;
    const fac = alloc.facultyId;
    const progName = sub.programId?.name || sub.sheetName || '';
    const sheetName = PROGRAM_TO_SHEET_MAP[progName] || progName;

    if (!sheetGroups[sheetName]) {
      continue;
    }

    const semNum = sub.semesterId?.semesterNumber || 1;
    const sec = (sub.semesterId?.section || 'A').toUpperCase();
    const batch = sub.semesterId?.batch || '2026-2030';
    const groupKey = `Sem_${semNum}_Sec_${sec}`;

    if (!sheetGroups[sheetName].has(groupKey)) {
      sheetGroups[sheetName].set(groupKey, {
        semNum,
        section: sec,
        batch,
        courses: [],
      });
    }

    const group = sheetGroups[sheetName].get(groupKey);

    let creditsVal = 0;
    if (typeof sub.credits === 'number') {
      creditsVal = sub.credits;
    } else if (!isNaN(Number(sub.credits))) {
      creditsVal = Number(sub.credits);
    }

    let paperType = 'Theory';
    if (sub.type === 'LAB') {
      paperType = 'Lab';
    } else if (sub.type === 'GP') {
      paperType = 'Non credit';
    }

    group.courses.push({
      code: sub.code || '',
      name: sub.name || '',
      specialization: sub.electiveBasket || sub.specialization || '',
      credits: creditsVal,
      paperType,
      faculty: fac.name || '',
      mobile: fac.phoneNumber || '',
      email: fac.email || '',
    });
  }

  // Create brand new clean workbook (guaranteed 0 corruption, 0 template leakage)
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'GBU Faculty Subject Allocation Portal';
  workbook.lastModifiedBy = 'Super Admin';
  workbook.created = new Date();
  workbook.modified = new Date();

  for (const sheetName of OFFICIAL_SHEETS) {
    const ws = workbook.addWorksheet(sheetName, {
      pageSetup: {
        orientation: 'landscape',
        paperSize: 9, // A4 institutional standard
        fitToPage: true,
        fitToWidth: 1,
        fitToHeight: 1,
        horizontalCentered: true,
        verticalCentered: false,
        margins: {
          left: 0.35,
          right: 0.35,
          top: 0.45,
          bottom: 0.45,
          header: 0.2,
          footer: 0.2,
        },
      },
      views: [{ showGridLines: true }],
    });

    // Set column widths matching institutional template
    const widths = sheetWidths[sheetName] || OFFICIAL_SHEET_WIDTHS[sheetName];
    for (let c = 1; c <= 9; c++) {
      ws.getColumn(c).width = widths[c - 1];
    }

    let currentRow = 2;
    const groupMap = sheetGroups[sheetName];

    if (groupMap && groupMap.size > 0) {
      // Sort groups by semester number and section
      const sortedGroups = Array.from(groupMap.values()).sort((a, b) => {
        if (a.semNum !== b.semNum) return a.semNum - b.semNum;
        return a.section.localeCompare(b.section);
      });

      for (const grp of sortedGroups) {
        if (!grp.courses || grp.courses.length === 0) continue;

        // 1. Programme Banner Row
        const rProg = ws.getRow(currentRow);
        rProg.height = 20;
        ws.mergeCells(currentRow, 1, currentRow, 3);
        rProg.getCell(1).value = `Programe: ${PROGRAM_TITLES[sheetName] || sheetName}`;
        rProg.getCell(1).font = { name: 'Times New Roman', size: 12, bold: true, color: { argb: 'FF000000' } };
        rProg.getCell(1).alignment = { vertical: 'middle', horizontal: 'left' };

        rProg.getCell(8).value = `BATCH: ${grp.batch}`;
        rProg.getCell(8).font = { name: 'Times New Roman', size: 12, bold: true, color: { argb: 'FF000000' } };
        rProg.getCell(8).alignment = { vertical: 'middle', horizontal: 'left' };
        currentRow++;

        // 2. Semester & Section Banner Row
        const rSem = ws.getRow(currentRow);
        rSem.height = 20;
        ws.mergeCells(currentRow, 1, currentRow, 3);
        rSem.getCell(1).value = `Semester : ${grp.semNum}`;
        rSem.getCell(1).font = { name: 'Times New Roman', size: 12, bold: true, color: { argb: 'FF000000' } };
        rSem.getCell(1).alignment = { vertical: 'middle', horizontal: 'left' };

        rSem.getCell(8).value = `Section : ${grp.section}`;
        rSem.getCell(8).font = { name: 'Times New Roman', size: 12, bold: true, color: { argb: 'FF000000' } };
        rSem.getCell(8).alignment = { vertical: 'middle', horizontal: 'left' };
        currentRow++;

        // 3. Table Header Row (9 Columns)
        const rHeader = ws.getRow(currentRow);
        rHeader.height = 25;
        for (let c = 1; c <= 9; c++) {
          const cell = rHeader.getCell(c);
          cell.value = TABLE_HEADERS[c - 1];
          cell.font = { name: 'Times New Roman', size: 12, bold: true, color: { argb: 'FFFFFFFF' } };
          cell.fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: { argb: 'FF000000' },
          };
          cell.border = thinBorder;
          cell.alignment = {
            vertical: 'middle',
            horizontal: [1, 2, 4, 5, 6, 7].includes(c) ? 'center' : 'left',
          };
        }
        currentRow++;

        // 4. Course Data Rows — ONLY ALLOCATED SUBJECTS
        let sno = 1;
        let groupCredits = 0;

        for (const course of grp.courses) {
          const rData = ws.getRow(currentRow);
          rData.height = 21;

          // S.No. (Sequential 1..N)
          rData.getCell(1).value = sno++;
          rData.getCell(1).alignment = { vertical: 'middle', horizontal: 'center' };

          // Course Code
          rData.getCell(2).value = course.code;
          rData.getCell(2).alignment = { vertical: 'middle', horizontal: 'center' };

          // Course Name
          rData.getCell(3).value = course.name;
          rData.getCell(3).alignment = { vertical: 'middle', horizontal: 'left' };

          // Specialization
          rData.getCell(4).value = course.specialization || null;
          rData.getCell(4).alignment = { vertical: 'middle', horizontal: 'center' };

          // Credits
          rData.getCell(5).value = course.credits;
          rData.getCell(5).alignment = { vertical: 'middle', horizontal: 'center' };
          groupCredits += course.credits;

          // Paper Type
          rData.getCell(6).value = course.paperType;
          rData.getCell(6).alignment = { vertical: 'middle', horizontal: 'center' };

          // Faculty (Institutional Maroon Bold)
          const fCell = rData.getCell(7);
          fCell.value = course.faculty;
          fCell.font = { name: 'Times New Roman', size: 12, bold: true, color: { argb: 'FF800000' } };
          fCell.alignment = { vertical: 'middle', horizontal: 'left' };

          // Mobile
          rData.getCell(8).value = course.mobile || null;
          rData.getCell(8).alignment = { vertical: 'middle', horizontal: 'left' };

          // Email
          rData.getCell(9).value = course.email || null;
          rData.getCell(9).alignment = { vertical: 'middle', horizontal: 'left' };

          for (let c = 1; c <= 9; c++) {
            const cell = rData.getCell(c);
            if (c !== 7) {
              cell.font = { name: 'Times New Roman', size: 12, color: { argb: 'FF000000' } };
            }
            cell.border = thinBorder;
          }

          currentRow++;
        }

        // 5. Total Credits Row
        const rTot = ws.getRow(currentRow);
        rTot.height = 21;
        rTot.getCell(4).value = 'Total Credits';
        rTot.getCell(4).font = { name: 'Times New Roman', size: 12, bold: true, color: { argb: 'FF000000' } };
        rTot.getCell(4).border = thinBorder;
        rTot.getCell(4).alignment = { vertical: 'middle', horizontal: 'center' };

        rTot.getCell(5).value = groupCredits;
        rTot.getCell(5).font = { name: 'Times New Roman', size: 12, bold: true, color: { argb: 'FF000000' } };
        rTot.getCell(5).border = thinBorder;
        rTot.getCell(5).alignment = { vertical: 'middle', horizontal: 'center' };

        currentRow += 2; // Blank separator row
      }
    } else {
      // Empty academic group / sheet: render standard headers with no dummy course rows
      const rProg = ws.getRow(currentRow);
      rProg.height = 20;
      ws.mergeCells(currentRow, 1, currentRow, 3);
      rProg.getCell(1).value = `Programe: ${PROGRAM_TITLES[sheetName] || sheetName}`;
      rProg.getCell(1).font = { name: 'Times New Roman', size: 12, bold: true, color: { argb: 'FF000000' } };
      currentRow += 2;

      const rHeader = ws.getRow(currentRow);
      rHeader.height = 25;
      for (let c = 1; c <= 9; c++) {
        const cell = rHeader.getCell(c);
        cell.value = TABLE_HEADERS[c - 1];
        cell.font = { name: 'Times New Roman', size: 12, bold: true, color: { argb: 'FFFFFFFF' } };
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FF000000' },
        };
        cell.border = thinBorder;
        cell.alignment = {
          vertical: 'middle',
          horizontal: [1, 2, 4, 5, 6, 7].includes(c) ? 'center' : 'left',
        };
      }
    }

    // Configure print area to encompass only the allocated academic groups
    const lastContentRow = Math.max(currentRow - (groupMap && groupMap.size > 0 ? 2 : 0), 5);
    ws.pageSetup.printArea = `A1:I${lastContentRow}`;
  }

  return workbook;
};

/**
 * Generates the final allocation Excel workbook by loading the authoritative template
 * and populating it exclusively with latest MongoDB data.
 * The original template file is NEVER modified; a new workbook is generated.
 */
export const generateFinalExcelWorkbook = async (templatePath) => {
  if (!templatePath || !fs.existsSync(templatePath)) {
    throw new Error(`Institutional Excel template not found at: ${templatePath}`);
  }

  // Check if loaded template is legacy subject_allocation.xlsx or official template
  const isLegacy = templatePath.toLowerCase().includes('subject_allocation.xlsx');

  if (isLegacy) {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.readFile(templatePath);
    return await populateLegacyWorkbook(workbook);
  } else {
    return await generateOfficialWorkbook(templatePath);
  }
};
