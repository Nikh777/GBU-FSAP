import React from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Navbar } from '../components/layout/Navbar';
import { Button } from '../components/common/Button';
import { LiveDot } from '../components/common/LiveDot';
import {
  Clock,
  ShieldCheck,
  FileSpreadsheet,
  Users,
  Award,
  BookOpen,
  ArrowRight,
  CheckCircle2,
} from 'lucide-react';

// Campus Images
import gbuLogo from '../assets/images/01-gbu-logo.png';
import heroIctBuilding from '../assets/images/02-hero-ict-building-day.jpeg';
import domeBuilding from '../assets/images/03-dome-building-dusk.jpeg';
import facultyGroup from '../assets/images/05-faculty-group-photo.jpeg';
import statuesSky from '../assets/images/07-statues-dramatic-sky.jpg';
import fountainSunset from '../assets/images/09-fountain-walkway-sunset.jpg';
import hostelNight from '../assets/images/06-hostel-courtyard-night.jpg';

export const LandingPage: React.FC = () => {
  return (
    <div className="min-h-screen bg-white text-[#1A1A1A] flex flex-col selection:bg-gbu-maroon-100 selection:text-gbu-maroon-900">
      <Navbar />

      {/* Hero Section */}
      <section className="relative pt-8 pb-16 lg:pt-14 lg:pb-24 border-b border-[#E5E5E5] bg-white overflow-hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            {/* Left Column: Institutional Headline & Value Proposition */}
            <div className="lg:col-span-7 space-y-6">
              <div className="inline-flex items-center gap-2 px-3 py-1 bg-[#F5F5F4] border border-[#E7E5E4] rounded-xs text-xs font-semibold text-[#525252]">
                <span>School of Information and Communication Technology</span>
                <span className="w-1 h-1 rounded-full bg-[#A8A29E]" />
                <span className="text-gbu-maroon">Official Academic Portal</span>
              </div>

              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-editorial font-bold text-[#1A1A1A] leading-[1.15] tracking-tight">
                Real-Time Faculty Subject Allocation System
              </h1>

              <p className="text-base sm:text-lg text-[#525252] max-w-2xl leading-relaxed font-normal">
                Gautam Buddha University’s centralized platform for automated, race-condition-protected First-Come-First-Serve (FCFS) subject distribution. Built strictly around the official university academic structure and course matrices.
              </p>

              {/* Key Institutional Pillars */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
                <div className="p-3 bg-[#FAFAF9] border border-[#E5E5E5] rounded-xs">
                  <Clock className="w-4 h-4 text-gbu-maroon mb-1.5" />
                  <h4 className="text-xs font-bold text-[#1A1A1A]">Atomic FCFS Order</h4>
                  <p className="text-[11px] text-[#737373] mt-0.5">Authoritative server timestamps eliminate double allocations.</p>
                </div>
                <div className="p-3 bg-[#FAFAF9] border border-[#E5E5E5] rounded-xs">
                  <FileSpreadsheet className="w-4 h-4 text-gbu-maroon mb-1.5" />
                  <h4 className="text-xs font-bold text-[#1A1A1A]">Template Fidelity</h4>
                  <p className="text-[11px] text-[#737373] mt-0.5">Populates directly into the institutional GBU Excel matrix.</p>
                </div>
                <div className="p-3 bg-[#FAFAF9] border border-[#E5E5E5] rounded-xs">
                  <ShieldCheck className="w-4 h-4 text-gbu-maroon mb-1.5" />
                  <h4 className="text-xs font-bold text-[#1A1A1A]">Two-Factor Verification</h4>
                  <p className="text-[11px] text-[#737373] mt-0.5">6-character email verification code authentication.</p>
                </div>
              </div>

              {/* CTAs */}
              <div className="flex flex-wrap items-center gap-3 pt-4">
                <Link to="/login">
                  <Button variant="primary" size="lg" className="text-sm font-semibold gap-2">
                    <span>Sign In to Portal</span>
                    <ArrowRight className="w-4 h-4" />
                  </Button>
                </Link>
                <Link to="/register">
                  <Button variant="outline" size="lg" className="text-sm font-semibold gap-2 border-gbu-maroon text-gbu-maroon hover:bg-rose-50">
                    <span>Register as Faculty</span>
                  </Button>
                </Link>
                <a
                  href="#guidelines"
                  className="px-5 py-2.5 text-sm font-medium text-[#404040] hover:text-[#1A1A1A] hover:bg-[#F5F5F4] border border-[#E5E5E5] rounded-xs transition-colors"
                >
                  Allocation Guidelines
                </a>
              </div>
            </div>

            {/* Right Column: Controlled Editorial Campus Media Panel */}
            <div className="lg:col-span-5">
              <div className="relative border border-[#E5E5E5] rounded-xs overflow-hidden bg-[#FAFAF9] shadow-subtle p-2">
                <div className="overflow-hidden rounded-xs aspect-[4/3] bg-stone-200">
                  <img
                    src={heroIctBuilding}
                    alt="School of Information and Communication Technology, Gautam Buddha University"
                    className="w-full h-full object-cover object-center"
                    loading="eager"
                  />
                </div>
                <div className="p-3 bg-white border-t border-[#E5E5E5] mt-2 flex items-center justify-between text-xs">
                  <div>
                    <span className="font-bold text-[#1A1A1A] block">School of ICT Building</span>
                    <span className="text-[#737373]">Gautam Buddha University Campus</span>
                  </div>
                  <LiveDot label="Portal Active" />
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Institutional Architecture & Legacy Section */}
      <section className="py-16 bg-[#FAFAF9] border-b border-[#E5E5E5]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl mb-12">
            <span className="text-xs font-bold uppercase tracking-wider text-gbu-maroon">Academic Environment</span>
            <h2 className="text-2xl sm:text-3xl font-editorial font-bold text-[#1A1A1A] mt-1.5">
              Institutional Excellence in Technology & Research
            </h2>
            <p className="text-sm text-[#525252] mt-2 leading-relaxed">
              Established under Uttar Pradesh Act (9) of 2002, Gautam Buddha University is a premier multidisciplinary research university situated over a sprawling 511-acre green campus in Greater Noida.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            <div className="bg-white border border-[#E5E5E5] rounded-xs overflow-hidden shadow-xs">
              <div className="aspect-[16/9] overflow-hidden bg-stone-100">
                <img
                  src={domeBuilding}
                  alt="Iconic Domed Academic Building, GBU"
                  className="w-full h-full object-cover"
                  loading="lazy"
                />
              </div>
              <div className="p-5">
                <h3 className="text-base font-bold text-[#1A1A1A]">Iconic Academic Architecture</h3>
                <p className="text-xs text-[#525252] mt-1.5 leading-relaxed">
                  The campus architecture seamlessly blends timeless sandstone craftsmanship with state-of-the-art computational laboratories, smart lecture complexes, and research centers.
                </p>
              </div>
            </div>

            <div className="bg-white border border-[#E5E5E5] rounded-xs overflow-hidden shadow-xs">
              <div className="aspect-[16/9] overflow-hidden bg-stone-100">
                <img
                  src={statuesSky}
                  alt="Campus Heritage and Sculpture Walkways"
                  className="w-full h-full object-cover"
                  loading="lazy"
                />
              </div>
              <div className="p-5">
                <h3 className="text-base font-bold text-[#1A1A1A]">Values & Educational Heritage</h3>
                <p className="text-xs text-[#525252] mt-1.5 leading-relaxed">
                  Named in honor of Lord Buddha, the university instills ethical inquiry, scientific rigor, and academic freedom across undergraduate, postgraduate, and doctoral curricula.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Allocation Guidelines Section */}
      <section id="guidelines" className="py-16 bg-white border-b border-[#E5E5E5]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
            <div className="lg:col-span-5 space-y-4">
              <span className="text-xs font-bold uppercase tracking-wider text-gbu-maroon">Institutional Policy</span>
              <h2 className="text-2xl sm:text-3xl font-editorial font-bold text-[#1A1A1A]">
                Subject Allocation Protocol & Guidelines
              </h2>
              <p className="text-xs sm:text-sm text-[#525252] leading-relaxed">
                As detailed in the official university workbook (<code className="bg-[#F5F5F4] px-1 py-0.5 rounded-xs font-mono text-gbu-maroon text-xs">subject_allocation.xlsx</code>), faculty members must observe the following rules during the active allocation window.
              </p>

              <div className="border border-[#E5E5E5] rounded-xs overflow-hidden mt-6 bg-[#FAFAF9]">
                <img
                  src={facultyGroup}
                  alt="Faculty and Academic Staff, School of ICT"
                  className="w-full h-48 object-cover"
                  loading="lazy"
                />
                <div className="p-3 text-[11px] text-[#737373] text-center border-t border-[#E5E5E5]">
                  Faculty & Academic Council &bull; School of ICT, Gautam Buddha University
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 bg-[#FAFAF9] border border-[#E5E5E5] rounded-xs p-6 space-y-4">
              <h3 className="text-sm font-bold text-[#1A1A1A] border-b border-[#E5E5E5] pb-2">
                Mandatory Allocation Rules
              </h3>

              <ul className="space-y-3 text-xs text-[#404040]">
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                  <span>
                    <strong>First-Come-First-Serve Basis:</strong> Subjects become immediately locked upon selection. Server-side timestamps determine priority with atomic database locking.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                  <span>
                    <strong>Allocation Capacity Limit:</strong> Each faculty member may allocate up to their configured quota (default: 1 primary subject per session) during the initial FCFS window.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                  <span>
                    <strong>Elective Basket Coordination:</strong> Elective course codes without predefined prefixes will be organized according to specialization baskets (E3, E4, E5).
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                  <span>
                    <strong>Finalization & Freeze:</strong> Once the Super Admin closes and finalizes allocations, all changes are locked and the authoritative report is compiled into the institutional template.
                  </span>
                </li>
              </ul>

              <div className="pt-4 border-t border-[#E5E5E5] flex items-center justify-between">
                <span className="text-xs text-[#737373]">Questions regarding subject eligibility?</span>
                <Link to="/login" className="text-xs font-semibold text-gbu-maroon hover:underline">
                  Submit Support Ticket &rarr;
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Ambience & Institutional Footer */}
      <section className="relative py-12 bg-[#FAFAF9] border-b border-[#E5E5E5] overflow-hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center space-y-4">
          <img src={gbuLogo} alt="GBU Seal" className="w-12 h-12 mx-auto rounded-full" />
          <h2 className="text-xl font-editorial font-bold text-[#1A1A1A]">
            Gautam Buddha University Faculty Allocation System
          </h2>
          <p className="text-xs text-[#525252] max-w-xl mx-auto">
            Greater Noida, Yamuna Expressway, Gautam Budh Nagar, Uttar Pradesh 201312, India.
          </p>
          <div className="pt-2">
            <Link to="/login">
              <Button variant="primary" size="md">
                Log In with Email Verification Code
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* Footer Band */}
      <footer className="py-6 bg-white text-center text-xs text-[#737373]">
        <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-3">
          <span>&copy; 2026 Gautam Buddha University. All Rights Reserved.</span>
          <span>School of Information and Communication Technology (ICT)</span>
        </div>
      </footer>
    </div>
  );
};
