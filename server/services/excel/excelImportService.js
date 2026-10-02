import ExcelJS from 'exceljs';
import { Program } from '../../models/Program.js';
import { Semester } from '../../models/Semester.js';
import { Subject } from '../../models/Subject.js';
import { User } from '../../models/User.js';
import { AuditLog } from '../../models/AuditLog.js';
import { formatIST } from '../../utils/istTime.js';

/**
 * Determine column positions dynamically based on header row cells.
 */
const getColumnPositions = (headerRowCells, isMTech = false) => {
  let snoCol = 1;
  let codeCol = 2;
  let nameCol = isMTech ? 3 : 4;
  let creditsCol = isMTech ? 4 : 6;
  let facultyCol = isMTech ? 7 : 10;
  let phoneCol = isMTech ? 8 : 11;
  let emailCol = isMTech ? 9 : 12;

  for (const [colIdx, val] of Object.entries(headerRowCells)) {
    const text = String(val).toLowerCase().trim();
    const col = parseInt(colIdx, 10);
    if (text.includes('course code')) codeCol = col;
    else if (text.includes('course name')) nameCol = col;
    else if (text.includes('credit')) creditsCol = col;
    else if (text.includes('name of the faculty') || text.includes('faculty')) facultyCol = col;
    else if (text.includes('phone')) phoneCol = col;
    else if (text.includes('email')) emailCol = col;
    else if (text.includes('s.no')) snoCol = col;
  }

  return { snoCol, codeCol, nameCol, creditsCol, facultyCol, phoneCol, emailCol };
};

/**
 * Parse an Excel workbook (buffer or filePath) conforming to subject_allocation.xlsx.
 * Returns parsed academic hierarchy without modifying database (preview mode).
 */
export const parseWorkbook = async (source) => {
  const workbook = new ExcelJS.Workbook();
  if (typeof source === 'string') {
    await workbook.xlsx.readFile(source);
  } else {
    await workbook.xlsx.load(source);
  }

  const result = {
    valid: true,
    totalSheets: workbook.worksheets.length,
    sheets: [],
    programsCount: 0,
    semestersCount: 0,
    subjectsCount: 0,
    warnings: [],
  };

  const expectedSheets = [
    'Instructions',
    'B.Tech-CSE',
    'Int. B.Tech-M.Tech',
    'B.Tech Cyber',
    'B.Tech-Machine-learning',
    'B.Tech AI',
    'B.Tech Data_Sci',
    'M.Tech',
  ];

  for (const sheet of workbook.worksheets) {
    const sheetName = sheet.name;
    if (sheetName === 'Instructions') {
      result.sheets.push({
        sheetName,
        type: 'INSTRUCTIONS',
        subjectCount: 0,
        status: 'PRESERVED',
      });
      continue;
    }

    const isMTech = sheetName.toLowerCase().includes('m.tech') && !sheetName.toLowerCase().includes('int');
    const sheetSubjects = [];
    let currentProgramName = sheetName;
    let currentSemesterNum = 1;
    let currentBatch = '';
    let currentSection = 'A';
    let currentStudentStrength = '';
    let colPositions = { snoCol: 1, codeCol: 2, nameCol: isMTech ? 3 : 4, creditsCol: isMTech ? 4 : 6, facultyCol: isMTech ? 7 : 10, phoneCol: isMTech ? 8 : 11, emailCol: isMTech ? 9 : 12 };

    sheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
      const rowValues = {};
      const maxCol = Math.min(row.actualCellCount ? row.actualCellCount + 5 : 25, 25);
      for (let colNumber = 1; colNumber <= maxCol; colNumber++) {
        const cell = row.getCell(colNumber);
        if (cell && cell.value !== null && cell.value !== undefined) {
          rowValues[colNumber] = typeof cell.value === 'object' && cell.value.text ? cell.value.text : String(cell.value).trim();
        }
      }

      // Detect Metadata (Program, Semester, Batch, Section)
      for (const [colIdx, val] of Object.entries(rowValues)) {
        const text = String(val);
        
        // Semester detection: e.g. "Semester : 7"
        const semMatch = text.match(/Semester\s*:\s*(\d+)/i);
        if (semMatch) {
          currentSemesterNum = parseInt(semMatch[1], 10);
        }

        // Batch detection: e.g. "Batch:2023-27"
        const batchMatch = text.match(/Batch\s*:\s*([0-9\-]+)/i);
        if (batchMatch) {
          currentBatch = batchMatch[1];
        }

        // Section detection: e.g. "Section : A"
        const secMatch = text.match(/Section\s*:\s*([A-Za-z0-9]+)/i);
        if (secMatch) {
          currentSection = secMatch[1].toUpperCase();
        }

        // Student Strength: e.g. "Number of Students= 50+"
        const strengthMatch = text.match(/(?:Number of Students|No\. of Students)\s*=?\s*(.+)/i);
        if (strengthMatch) {
          currentStudentStrength = strengthMatch[1].trim();
        }
      }

      // Detect Table Header row
      const isHeaderRow = Object.values(rowValues).some(
        (v) => String(v).toLowerCase().includes('course code') || String(v).toLowerCase().includes('course name')
      );

      if (isHeaderRow) {
        colPositions = getColumnPositions(rowValues, isMTech);
        return;
      }

      // Check if this is a subject row
      const snoVal = rowValues[colPositions.snoCol];
      const codeVal = rowValues[colPositions.codeCol] || '';
      const nameVal = rowValues[colPositions.nameCol];
      const creditsVal = rowValues[colPositions.creditsCol];

      // Check for Total row or Instructions row
      if (nameVal && (nameVal.toLowerCase().includes('total') || nameVal.toLowerCase().includes('instructions'))) {
        return;
      }

      // Valid course row usually has an integer S.No. or valid course name
      const isNumericSno = snoVal && /^\d+$/.test(String(snoVal).trim());
      if (isNumericSno && nameVal) {
        let creditsNum = 3;
        if (creditsVal) {
          const parsed = parseFloat(creditsVal);
          if (!isNaN(parsed)) creditsNum = parsed;
        }

        let type = 'CORE';
        const lowerName = nameVal.toLowerCase();
        if (lowerName.includes('lab') || lowerName.includes('laboratory') || lowerName.includes('practical')) {
          type = 'LAB';
        } else if (lowerName.includes('project') || lowerName.includes('dissertation')) {
          type = 'PROJECT';
        } else if (lowerName.includes('elective')) {
          type = 'ELECTIVE';
        } else if (codeVal.toUpperCase() === 'GP' || lowerName.includes('general proficiency')) {
          type = 'GP';
          creditsNum = 0;
        }

        sheetSubjects.push({
          rowIdx: rowNumber,
          sno: parseInt(snoVal, 10),
          code: codeVal.trim(),
          name: nameVal.trim(),
          credits: creditsNum,
          type,
          programName: currentProgramName,
          semesterNumber: currentSemesterNum,
          batch: currentBatch,
          section: currentSection,
          studentStrength: currentStudentStrength,
          facultyName: rowValues[colPositions.facultyCol] || '',
          phoneNumber: rowValues[colPositions.phoneCol] || '',
          email: rowValues[colPositions.emailCol] || '',
        });
      }
    });

    result.subjectsCount += sheetSubjects.length;
    result.sheets.push({
      sheetName,
      type: isMTech ? 'PG' : 'UG',
      subjectCount: sheetSubjects.length,
      subjects: sheetSubjects,
    });
  }

  return result;
};

/**
 * Execute authoritative import of parsed workbook into MongoDB.
 */
export const importWorkbookToDatabase = async (parsedData, adminUser, ipAddress = '') => {
  const stats = {
    programsCreated: 0,
    semestersCreated: 0,
    subjectsCreated: 0,
    subjectsUpdated: 0,
  };

  const programMap = new Map();
  const semesterMap = new Map();

  for (const sheetData of parsedData.sheets) {
    if (sheetData.sheetName === 'Instructions') continue;

    // 1. Upsert Program
    let program = await Program.findOne({ sheetName: sheetData.sheetName });
    if (!program) {
      const code = sheetData.sheetName.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 10);
      program = await Program.create({
        name: sheetData.sheetName,
        code: `${code}_PROG`,
        sheetName: sheetData.sheetName,
        type: sheetData.type === 'PG' ? 'PG' : 'UG',
        department: 'School of ICT',
      });
      stats.programsCreated++;
    }
    programMap.set(sheetData.sheetName, program);

    // 2. Process Subjects & Semesters
    for (const sub of sheetData.subjects || []) {
      const semesterKey = `${program._id}_${sub.semesterNumber}_${sub.section}`;
      let semester = semesterMap.get(semesterKey);

      if (!semester) {
        semester = await Semester.findOne({
          programId: program._id,
          semesterNumber: sub.semesterNumber,
          section: sub.section,
        });

        if (!semester) {
          semester = await Semester.create({
            programId: program._id,
            semesterNumber: sub.semesterNumber,
            academicYear: '2025-26',
            term: sub.semesterNumber % 2 === 1 ? 'ODD' : 'EVEN',
            batch: sub.batch,
            section: sub.section,
            studentStrength: sub.studentStrength,
          });
          stats.semestersCreated++;
        }
        semesterMap.set(semesterKey, semester);
      }

      // Upsert Subject by sheetName and rowIdx (exact Excel cell coordinate)
      let subject = await Subject.findOne({
        sheetName: sheetData.sheetName,
        rowIdx: sub.rowIdx,
      });

      if (!subject) {
        await Subject.create({
          code: sub.code,
          name: sub.name,
          programId: program._id,
          semesterId: semester._id,
          credits: sub.credits,
          type: sub.type,
          capacity: 1, // Default capacity 1 per specification
          status: 'AVAILABLE',
          sheetName: sheetData.sheetName,
          rowIdx: sub.rowIdx,
          active: true,
        });
        stats.subjectsCreated++;
      } else {
        subject.code = sub.code;
        subject.name = sub.name;
        subject.credits = sub.credits;
        subject.type = sub.type;
        await subject.save();
        stats.subjectsUpdated++;
      }
    }
  }

  // Record audit log
  await AuditLog.create({
    actorId: adminUser._id,
    actorName: adminUser.name,
    actorRole: 'SUPER ADMIN',
    action: 'IMPORT_EXCEL',
    entity: 'System',
    entityId: 'subject_allocation.xlsx',
    metadata: stats,
    ipAddress,
    timestamp: new Date(),
    timestampIST: formatIST(new Date()),
  });

  return stats;
};
