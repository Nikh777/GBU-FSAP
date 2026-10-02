import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import path from 'path';
import fs from 'fs';
import { config } from '../config/index.js';
import { User } from '../models/User.js';
import { Program } from '../models/Program.js';
import { Semester } from '../models/Semester.js';
import { Subject } from '../models/Subject.js';
import { Allocation } from '../models/Allocation.js';
import { AllocationWindow } from '../models/AllocationWindow.js';
import { SupportTicket } from '../models/SupportTicket.js';
import { Notification } from '../models/Notification.js';
import { AuditLog } from '../models/AuditLog.js';
import { SystemSettings } from '../models/SystemSettings.js';
import { parseWorkbook, importWorkbookToDatabase } from '../services/excel/excelImportService.js';
import { formatIST } from './istTime.js';

const seed = async () => {
  try {
    console.log(`[Seed] Connecting to MongoDB: ${config.mongoUri}...`);
    await mongoose.connect(config.mongoUri);
    console.log(`[Seed] Connected to MongoDB.`);

    // 1. System Settings
    let settings = await SystemSettings.findOne();
    if (!settings) {
      settings = await SystemSettings.create({
        institutionName: 'Gautam Buddha University (GBU)',
        shortName: 'GBU-FSAP',
        school: 'School of Information and Communication Technology (ICT)',
        maxAllocationsPerFaculty: 4,
        allowFacultyRelease: false,
        liveActivityLimit: 20,
      });
      console.log(`[Seed] System settings initialized.`);
    } else {
      settings.maxAllocationsPerFaculty = 4;
      await settings.save();
    }

    // 2. Provision Super Admin from environment variables
    const adminPasswordHash = await bcrypt.hash(config.superAdmin.password, 10);
    let admin = await User.findOne({ email: config.superAdmin.email.toLowerCase() });

    if (!admin) {
      admin = await User.create({
        name: config.superAdmin.name,
        email: config.superAdmin.email.toLowerCase(),
        facultyId: config.superAdmin.facultyId,
        passwordHash: adminPasswordHash,
        role: 'SUPER ADMIN',
        department: 'School of ICT',
        designation: 'Dean / System Administrator',
        phoneNumber: '+91-120-2344200',
        isActive: true,
      });
      console.log(`[Seed] Super Admin provisioned: ${admin.email}`);
    } else {
      admin.passwordHash = adminPasswordHash;
      await admin.save();
      console.log(`[Seed] Super Admin updated: ${admin.email}`);
    }

    // 3. Provision Test Faculty Members
    const testFaculties = [
      {
        name: 'Dr. Anurag Sharma',
        email: 'anurag.sharma@gbu.ac.in',
        facultyId: 'GBU-FAC-101',
        designation: 'Associate Professor',
        department: 'School of ICT',
        phoneNumber: '+91-9876543210',
      },
      {
        name: 'Dr. Priya Verma',
        email: 'priya.verma@gbu.ac.in',
        facultyId: 'GBU-FAC-102',
        designation: 'Assistant Professor',
        department: 'School of ICT',
        phoneNumber: '+91-9876543211',
      },
      {
        name: 'Dr. Rajesh Singh',
        email: 'rajesh.singh@gbu.ac.in',
        facultyId: 'GBU-FAC-103',
        designation: 'Professor',
        department: 'School of ICT',
        phoneNumber: '+91-9876543212',
      },
      {
        name: 'Dr. Neha Gupta',
        email: 'neha.gupta@gbu.ac.in',
        facultyId: 'GBU-FAC-104',
        designation: 'Assistant Professor',
        department: 'School of ICT',
        phoneNumber: '+91-9876543213',
      },
      {
        name: 'Dr. Vikram Patel',
        email: 'vikram.patel@gbu.ac.in',
        facultyId: 'GBU-FAC-105',
        designation: 'Assistant Professor',
        department: 'School of ICT',
        phoneNumber: '+91-9876543214',
      },
      {
        name: 'Dr. Sunita Yadav',
        email: 'sunita.yadav@gbu.ac.in',
        facultyId: 'GBU-FAC-106',
        designation: 'Associate Professor',
        department: 'School of ICT',
        phoneNumber: '+91-9876543215',
      },
    ];

    const facultyPasswordHash = await bcrypt.hash(config.testFacultyPassword, 10);
    const createdFacultyDocs = [];

    for (const fac of testFaculties) {
      let facultyUser = await User.findOne({ email: fac.email });
      if (!facultyUser) {
        facultyUser = await User.create({
          ...fac,
          passwordHash: facultyPasswordHash,
          role: 'FACULTY',
          isActive: true,
        });
        console.log(`[Seed] Faculty member created: ${facultyUser.name} (${facultyUser.facultyId})`);
      }
      createdFacultyDocs.push(facultyUser);
    }

    // 4. Parse & Import actual institutional subject_allocation.xlsx
    const templatePaths = [
      path.resolve('../subject_allocation.xlsx'),
      path.resolve('subject_allocation.xlsx'),
      path.resolve('c:/Users/nikmi/OneDrive/Desktop/Minor/subject_allocation.xlsx'),
    ];
    let templateFile = templatePaths.find((p) => fs.existsSync(p));

    if (templateFile) {
      console.log(`[Seed] Parsing authoritative Excel template: ${templateFile}...`);
      const parsed = await parseWorkbook(templateFile);
      console.log(`[Seed] Found ${parsed.sheets.length} sheets, ${parsed.subjectsCount} total subjects.`);
      const importStats = await importWorkbookToDatabase(parsed, admin, '127.0.0.1');
      console.log(`[Seed] Database Import Complete:`, importStats);
    } else {
      console.warn(`[Seed Warning] subject_allocation.xlsx not found on disk during seed.`);
    }

    // 5. Open Allocation Window
    const now = new Date();
    const startTime = new Date(now.getTime() - 15 * 60 * 1000); // 15 mins ago
    const endTime = new Date(now.getTime() + 4 * 60 * 60 * 1000); // 4 hours in future

    let window = await AllocationWindow.findOne().sort({ createdAt: -1 });
    if (!window) {
      window = await AllocationWindow.create({
        title: 'Odd Semester 2025-26 Faculty Subject Allocation Window',
        academicSession: '2025-26',
        status: 'OPEN',
        startTime,
        endTime,
        timezone: 'Asia/Kolkata',
      });
      console.log(`[Seed] Allocation Window created (Status: OPEN).`);
    } else {
      window.status = 'OPEN';
      window.startTime = startTime;
      window.endTime = endTime;
      await window.save();
      console.log(`[Seed] Existing Allocation Window updated to OPEN.`);
    }

    // 6. Create sample support ticket
    const ticketCount = await SupportTicket.countDocuments();
    if (ticketCount === 0 && createdFacultyDocs.length > 0) {
      await SupportTicket.create({
        ticketNumber: 'Ticket #1001',
        facultyId: createdFacultyDocs[0]._id,
        category: 'ALLOCATION_ISSUE',
        subject: 'Elective basket query for B.Tech AI Sem 7',
        description: 'Unable to select elective E5 basket subjects. Please clarify eligibility.',
        priority: 'HIGH',
        status: 'OPEN',
        replies: [],
      });
      console.log(`[Seed] Sample support ticket created.`);
    }

    // 7. Create sample notification
    const notifCount = await Notification.countDocuments();
    if (notifCount === 0) {
      await Notification.create({
        title: 'Allocation Window is Now OPEN',
        message: 'The Odd Semester 2025-26 FCFS Subject Allocation window is currently OPEN until 4:00 PM IST.',
        type: 'WINDOW_OPENED',
        createdAtIST: formatIST(now),
      });
      console.log(`[Seed] Sample notification created.`);
    }

    console.log(`\n=============================================================`);
    console.log(`[GBU-FSAP] SEEDING COMPLETED SUCCESSFULLY`);
    console.log(`Super Admin: ${config.superAdmin.email} / (Password configured in .env)`);
    console.log(`Faculty Test Accounts: anurag.sharma@gbu.ac.in, priya.verma@gbu.ac.in`);
    console.log(`Faculty Password: Faculty@GBU2026`);
    console.log(`=============================================================\n`);

    process.exit(0);
  } catch (error) {
    console.error(`[Seed Error]:`, error);
    process.exit(1);
  }
};

seed();
