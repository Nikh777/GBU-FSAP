import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { apiClient } from '../../api/client';
import { FacultyProfileData, FacultyCurrentAllocation } from '../../types';
import { Badge } from '../common/Badge';
import { Button } from '../common/Button';
import {
  X,
  User,
  Mail,
  Building,
  GraduationCap,
  Phone,
  BookOpen,
  Calendar,
  Clock,
  Layers,
  Trash2,
  ArrowRightLeft,
  AlertTriangle,
  CheckCircle2,
  History,
  Shield,
  UserX,
  UserCheck,
  RefreshCw,
} from 'lucide-react';

interface FacultyProfileDrawerProps {
  facultyId: string | null;
  isOpen: boolean;
  onClose: () => void;
  onFacultyUpdated?: () => void;
}

export const FacultyProfileDrawer: React.FC<FacultyProfileDrawerProps> = ({
  facultyId,
  isOpen,
  onClose,
  onFacultyUpdated,
}) => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [profile, setProfile] = useState<FacultyProfileData | null>(null);
  const [errorMessage, setErrorMessage] = useState('');

  // Confirmation Modals State
  const [subjectToRemove, setSubjectToRemove] = useState<FacultyCurrentAllocation | null>(null);
  const [isRemovingSubject, setIsRemovingSubject] = useState(false);

  const [showDeactivateDialog, setShowDeactivateDialog] = useState(false);
  const [isDeactivating, setIsDeactivating] = useState(false);

  const [isReactivating, setIsReactivating] = useState(false);

  // Fetch complete faculty profile
  const fetchProfile = async (id: string) => {
    setLoading(true);
    setErrorMessage('');
    try {
      const res = await apiClient.get(`/admin/faculty/${id}/profile`);
      if (res.data.success) {
        setProfile(res.data);
      } else {
        setErrorMessage(res.data.message || 'Failed to load faculty profile.');
      }
    } catch (err: any) {
      console.error('[Fetch Faculty Profile Error]:', err);
      setErrorMessage(err.response?.data?.message || 'Failed to fetch faculty profile.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen && facultyId) {
      fetchProfile(facultyId);
    } else if (!isOpen) {
      setProfile(null);
      setSubjectToRemove(null);
      setShowDeactivateDialog(false);
      setErrorMessage('');
    }
  }, [isOpen, facultyId]);

  // Handle Remove Subject
  const handleConfirmRemoveSubject = async () => {
    if (!subjectToRemove || !profile) return;
    setIsRemovingSubject(true);
    try {
      const res = await apiClient.post('/admin/unassign', {
        allocationId: subjectToRemove.allocationId,
        subjectId: subjectToRemove.subjectId,
        facultyId: profile.faculty.id || profile.faculty._id,
        action: 'FACULTY_SUBJECT_REMOVED',
        reason: 'Super Admin Subject Removal from Faculty Profile',
      });

      if (res.data.success) {
        setSubjectToRemove(null);
        await fetchProfile(facultyId!);
        if (onFacultyUpdated) onFacultyUpdated();
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to remove subject allocation.');
    } finally {
      setIsRemovingSubject(false);
    }
  };

  // Handle Deactivate Faculty
  const handleConfirmDeactivate = async (releaseAllocations: boolean) => {
    if (!profile) return;
    setIsDeactivating(true);
    try {
      const targetId = profile.faculty.id || profile.faculty._id;
      const res = await apiClient.post(`/admin/faculty/${targetId}/deactivate`, {
        releaseAllocations,
        reason: 'Administrative Deactivation from Super Admin Dashboard Profile',
      });

      if (res.data.success) {
        setShowDeactivateDialog(false);
        await fetchProfile(facultyId!);
        if (onFacultyUpdated) onFacultyUpdated();
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to deactivate faculty account.');
    } finally {
      setIsDeactivating(false);
    }
  };

  // Handle Reactivate Faculty
  const handleReactivateFaculty = async () => {
    if (!profile) return;
    setIsReactivating(true);
    try {
      const targetId = profile.faculty.id || profile.faculty._id;
      const res = await apiClient.post(`/admin/faculty/${targetId}/reactivate`);
      if (res.data.success) {
        await fetchProfile(facultyId!);
        if (onFacultyUpdated) onFacultyUpdated();
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to reactivate faculty account.');
    } finally {
      setIsReactivating(false);
    }
  };

  // Handle Reassign click
  const handleReassign = (subject: FacultyCurrentAllocation) => {
    onClose();
    navigate(`/admin/reassignment?subjectId=${subject.subjectId}&facultyId=${profile?.faculty.id || profile?.faculty._id}`);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 overflow-hidden flex justify-end">
      {/* Backdrop */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="fixed inset-0 bg-stone-900/50 backdrop-blur-xs transition-opacity"
      />

      {/* Slide-over Drawer Panel */}
      <motion.div
        initial={{ x: '100%' }}
        animate={{ x: 0 }}
        exit={{ x: '100%' }}
        transition={{ type: 'spring', damping: 28, stiffness: 300 }}
        className="relative z-10 w-full max-w-3xl bg-white shadow-2xl flex flex-col h-full overflow-hidden border-l border-[#E5E5E5]"
      >
        {/* Header */}
        <div className="px-6 py-5 bg-[#FAFAFA] border-b border-[#E5E5E5] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-gbu-maroon-50 border border-gbu-maroon-200 flex items-center justify-center text-gbu-maroon shrink-0">
              <User className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold font-editorial text-[#1A1A1A]">
                  {profile?.faculty.name || 'Faculty Profile'}
                </h2>
                {profile && (
                  <Badge
                    variant={profile.faculty.isActive ? 'available' : 'locked'}
                    className="font-mono text-[10px]"
                  >
                    {profile.faculty.isActive ? 'ACTIVE' : 'DEACTIVATED'}
                  </Badge>
                )}
              </div>
              <p className="text-xs text-[#737373] font-mono mt-0.5">
                {profile?.faculty.facultyId || facultyId}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 text-[#737373] hover:text-[#1A1A1A] hover:bg-stone-100 rounded-sm transition-colors"
            title="Close Profile"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {loading ? (
            <div className="py-20 text-center space-y-3">
              <RefreshCw className="w-6 h-6 animate-spin mx-auto text-gbu-maroon" />
              <p className="text-xs text-[#737373]">Loading complete authoritative faculty profile...</p>
            </div>
          ) : errorMessage ? (
            <div className="p-4 bg-rose-50 border border-rose-200 rounded-xs text-rose-800 text-xs">
              {errorMessage}
            </div>
          ) : profile ? (
            <>
              {/* SECTION 1: FACULTY INFORMATION */}
              <div className="bg-white border border-[#E5E5E5] rounded-xs p-5 shadow-xs space-y-4">
                <div className="flex items-center justify-between border-b border-[#F0F0F0] pb-2.5">
                  <h3 className="text-xs font-bold text-[#1A1A1A] uppercase tracking-wider flex items-center gap-1.5">
                    <Shield className="w-3.5 h-3.5 text-gbu-maroon" />
                    Faculty Information
                  </h3>
                  <span className="text-[11px] font-mono text-[#737373]">
                    GBU-FSAP Verified Account
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
                  <div>
                    <span className="text-[#737373] block text-[11px]">Faculty Name</span>
                    <span className="font-semibold text-[#1A1A1A] text-sm block">
                      {profile.faculty.name}
                    </span>
                  </div>

                  <div>
                    <span className="text-[#737373] block text-[11px]">Faculty ID</span>
                    <span className="font-mono font-bold text-gbu-maroon text-sm block">
                      {profile.faculty.facultyId}
                    </span>
                  </div>

                  <div>
                    <span className="text-[#737373] block text-[11px]">Official Email</span>
                    <a
                      href={`mailto:${profile.faculty.email}`}
                      className="font-medium text-[#1A1A1A] hover:text-gbu-maroon flex items-center gap-1 mt-0.5"
                    >
                      <Mail className="w-3.5 h-3.5 text-[#737373]" />
                      <span>{profile.faculty.email}</span>
                    </a>
                  </div>

                  <div>
                    <span className="text-[#737373] block text-[11px]">Contact Number</span>
                    <span className="font-medium text-[#1A1A1A] flex items-center gap-1 mt-0.5">
                      <Phone className="w-3.5 h-3.5 text-[#737373]" />
                      <span>{profile.faculty.phoneNumber || 'Not provided'}</span>
                    </span>
                  </div>

                  <div>
                    <span className="text-[#737373] block text-[11px]">Department / School</span>
                    <span className="font-medium text-[#1A1A1A] flex items-center gap-1 mt-0.5">
                      <Building className="w-3.5 h-3.5 text-[#737373] shrink-0" />
                      <span>{profile.faculty.department}</span>
                    </span>
                  </div>

                  <div>
                    <span className="text-[#737373] block text-[11px]">Designation</span>
                    <span className="font-medium text-[#1A1A1A] flex items-center gap-1 mt-0.5">
                      <GraduationCap className="w-3.5 h-3.5 text-[#737373] shrink-0" />
                      <span>{profile.faculty.designation}</span>
                    </span>
                  </div>

                  <div>
                    <span className="text-[#737373] block text-[11px]">Account Status</span>
                    <div className="mt-1">
                      <Badge variant={profile.faculty.isActive ? 'available' : 'locked'}>
                        {profile.faculty.status || (profile.faculty.isActive ? 'ACTIVE' : 'DEACTIVATED')}
                      </Badge>
                    </div>
                  </div>

                  <div>
                    <span className="text-[#737373] block text-[11px]">Verification Status</span>
                    <div className="mt-1">
                      <Badge variant="info">
                        {profile.faculty.verificationStatus || 'Verified'}
                      </Badge>
                    </div>
                  </div>
                </div>
              </div>

              {/* SECTION 2: ALLOCATION SUMMARY */}
              <div className="bg-white border border-[#E5E5E5] rounded-xs p-5 shadow-xs space-y-3">
                <div className="flex items-center justify-between border-b border-[#F0F0F0] pb-2.5">
                  <h3 className="text-xs font-bold text-[#1A1A1A] uppercase tracking-wider flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-gbu-maroon" />
                    Allocation Summary
                  </h3>
                  <span className="text-xs font-semibold text-[#737373]">
                    Policy: Strict Max 4 Subjects
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div className="p-3.5 bg-stone-50 border border-[#E5E5E5] rounded-xs text-center">
                    <span className="text-[11px] font-bold text-[#737373] uppercase tracking-wider block">
                      Current Subjects
                    </span>
                    <span className="text-xl font-bold text-gbu-maroon mt-0.5 block">
                      {profile.allocationSummary.currentCount} / {profile.allocationSummary.maxAllowed}
                    </span>
                    <span className="text-[10px] text-[#737373]">Active confirmed</span>
                  </div>

                  <div className="p-3.5 bg-emerald-50/60 border border-emerald-200 rounded-xs text-center">
                    <span className="text-[11px] font-bold text-emerald-800 uppercase tracking-wider block">
                      Available Slots
                    </span>
                    <span className="text-xl font-bold text-emerald-700 mt-0.5 block">
                      {profile.allocationSummary.remainingSlots}
                    </span>
                    <span className="text-[10px] text-emerald-600">Remaining capacity</span>
                  </div>

                  <div className="p-3.5 bg-stone-50 border border-[#E5E5E5] rounded-xs text-center">
                    <span className="text-[11px] font-bold text-[#737373] uppercase tracking-wider block">
                      Active Allocations
                    </span>
                    <span className="text-xl font-bold text-[#1A1A1A] mt-0.5 block">
                      {profile.allocationSummary.activeAllocations}
                    </span>
                    <span className="text-[10px] text-[#737373]">In system</span>
                  </div>
                </div>
              </div>

              {/* SECTION 3: CURRENT SUBJECTS */}
              <div className="bg-white border border-[#E5E5E5] rounded-xs p-5 shadow-xs space-y-4">
                <div className="flex items-center justify-between border-b border-[#F0F0F0] pb-2.5">
                  <div>
                    <h3 className="text-xs font-bold text-[#1A1A1A] uppercase tracking-wider flex items-center gap-1.5">
                      <BookOpen className="w-3.5 h-3.5 text-gbu-maroon" />
                      Current Subjects ({profile.currentAllocations.length})
                    </h3>
                    <p className="text-[11px] text-[#737373] mt-0.5">
                      Authoritative active allocations. Every active course is displayed in full detail.
                    </p>
                  </div>
                  <span className="text-xs font-mono font-bold text-gbu-maroon">
                    {profile.currentAllocations.length} / 4
                  </span>
                </div>

                {profile.currentAllocations.length === 0 ? (
                  <div className="p-8 text-center bg-stone-50 border border-dashed border-[#E5E5E5] rounded-xs">
                    <BookOpen className="w-8 h-8 text-[#A3A3A3] mx-auto mb-2 opacity-60" />
                    <p className="text-xs font-semibold text-[#525252]">No Active Subject Allocations</p>
                    <p className="text-[11px] text-[#737373] mt-0.5">
                      This faculty member currently has no confirmed subjects.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {profile.currentAllocations.map((alloc) => (
                      <div
                        key={alloc.allocationId || alloc.subjectId}
                        className="p-4 bg-stone-50 border border-[#E5E5E5] rounded-xs hover:border-gbu-maroon-200 transition-colors space-y-3"
                      >
                        {/* Course Title Bar */}
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-stone-200/60 pb-2.5">
                          <div className="flex items-center gap-2">
                            <span className="px-2 py-0.5 bg-gbu-maroon-50 border border-gbu-maroon-200 text-gbu-maroon font-mono font-bold text-xs rounded-xs">
                              {alloc.subjectCode}
                            </span>
                            <span className="font-bold text-xs text-[#1A1A1A]">
                              {alloc.subjectName}
                            </span>
                          </div>
                          <Badge variant="available" className="self-start sm:self-auto font-mono text-[10px]">
                            ACTIVE
                          </Badge>
                        </div>

                        {/* Subject Details Grid */}
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-[11px]">
                          <div>
                            <span className="text-[#737373] block">Program / Course:</span>
                            <span className="font-semibold text-[#1A1A1A] block truncate">
                              {alloc.program || alloc.course || 'B.Tech CSE'}
                            </span>
                          </div>

                          <div>
                            <span className="text-[#737373] block">Department / School:</span>
                            <span className="font-semibold text-[#1A1A1A] block truncate">
                              {alloc.department}
                            </span>
                          </div>

                          <div>
                            <span className="text-[#737373] block">Semester / Class:</span>
                            <span className="font-semibold text-[#1A1A1A] block">
                              {alloc.class || `Semester ${alloc.semester}`}
                            </span>
                          </div>

                          <div>
                            <span className="text-[#737373] block">Credits & Type:</span>
                            <span className="font-semibold text-[#1A1A1A] block">
                              {alloc.credits} Credits • {alloc.subjectType || 'Core'}
                            </span>
                          </div>

                          <div>
                            <span className="text-[#737373] block">Allocation Type:</span>
                            <span className="font-semibold text-[#1A1A1A] block">
                              {alloc.allocationType}
                            </span>
                          </div>

                          <div>
                            <span className="text-[#737373] block">Allocated By:</span>
                            <span className="font-semibold text-[#1A1A1A] block">
                              {alloc.allocatedBy}
                            </span>
                          </div>

                          <div className="col-span-2 sm:col-span-3">
                            <span className="text-[#737373] inline-block mr-2">Selection Time:</span>
                            <span className="font-mono font-medium text-[#1A1A1A]">
                              {alloc.selectedAt}
                            </span>
                          </div>
                        </div>

                        {/* Subject Actions */}
                        <div className="flex items-center justify-end gap-2 pt-2 border-t border-stone-200/60">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleReassign(alloc)}
                            className="text-xs gap-1.5 h-8"
                          >
                            <ArrowRightLeft className="w-3.5 h-3.5" />
                            <span>Reassign</span>
                          </Button>

                          <Button
                            size="sm"
                            variant="danger"
                            onClick={() => setSubjectToRemove(alloc)}
                            className="text-xs gap-1.5 h-8"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Remove Subject</span>
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* SECTION 4: ALLOCATION HISTORY */}
              <div className="bg-white border border-[#E5E5E5] rounded-xs p-5 shadow-xs space-y-3">
                <div className="flex items-center justify-between border-b border-[#F0F0F0] pb-2.5">
                  <h3 className="text-xs font-bold text-[#1A1A1A] uppercase tracking-wider flex items-center gap-1.5">
                    <History className="w-3.5 h-3.5 text-gbu-maroon" />
                    Allocation History
                  </h3>
                  <span className="text-[11px] text-[#737373]">
                    Authoritative Audit Trail
                  </span>
                </div>

                {profile.allocationHistory.length === 0 ? (
                  <p className="text-xs text-[#737373] py-4 text-center">
                    No historical allocation activity recorded for this faculty member.
                  </p>
                ) : (
                  <div className="divide-y divide-[#F0F0F0] max-h-60 overflow-y-auto text-xs">
                    {profile.allocationHistory.map((item) => (
                      <div key={item.id} className="py-2.5 flex items-start justify-between gap-3">
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-[#1A1A1A]">{item.subject}</span>
                            <Badge
                              variant={
                                item.action.includes('REMOVED') || item.action.includes('UNSELECT')
                                  ? 'locked'
                                  : item.action.includes('REASSIGN')
                                  ? 'pending'
                                  : 'available'
                              }
                              className="font-mono text-[9px] px-1.5 py-0"
                            >
                              {item.action}
                            </Badge>
                          </div>
                          <p className="text-[11px] text-[#525252]">
                            Actor: <span className="font-medium text-[#1A1A1A]">{item.actor}</span>
                            {item.reason && item.reason !== '—' && (
                              <span className="ml-2 text-stone-500 italic">({item.reason})</span>
                            )}
                          </p>
                        </div>
                        <span className="font-mono text-[10px] text-[#737373] shrink-0">
                          {item.timestamp}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : null}
        </div>

        {/* Footer with Faculty Account Lifecycle Actions */}
        {profile && (
          <div className="px-6 py-4 bg-[#FAFAFA] border-t border-[#E5E5E5] flex items-center justify-between shrink-0">
            <div>
              <span className="text-[11px] text-[#737373] block">Administrative Faculty Action</span>
              <span className="text-xs font-semibold text-[#1A1A1A]">
                {profile.faculty.isActive ? 'Active University Staff' : 'Deactivated Account'}
              </span>
            </div>

            <div className="flex items-center gap-2">
              {profile.faculty.isActive ? (
                <Button
                  size="sm"
                  variant="danger"
                  onClick={() => setShowDeactivateDialog(true)}
                  className="gap-1.5"
                >
                  <UserX className="w-4 h-4" />
                  <span>Remove / Deactivate Faculty</span>
                </Button>
              ) : (
                <Button
                  size="sm"
                  variant="primary"
                  onClick={handleReactivateFaculty}
                  isLoading={isReactivating}
                  className="gap-1.5 bg-emerald-700 hover:bg-emerald-800 border-emerald-800"
                >
                  <UserCheck className="w-4 h-4" />
                  <span>Reactivate Faculty</span>
                </Button>
              )}
            </div>
          </div>
        )}
      </motion.div>

      {/* CONFIRMATION MODAL 1: REMOVE SUBJECT */}
      <AnimatePresence>
        {subjectToRemove && profile && (
          <div className="fixed inset-0 z-60 overflow-y-auto flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSubjectToRemove(null)}
              className="fixed inset-0 bg-stone-900/60 backdrop-blur-xs"
            />

            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="relative z-10 w-full max-w-md bg-white rounded-xs shadow-2xl border border-[#E5E5E5] p-6 space-y-4"
            >
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-full bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-700 shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-[#1A1A1A]">Remove Subject?</h3>
                  <p className="text-xs text-[#525252] mt-0.5">
                    You are about to remove:
                  </p>
                </div>
              </div>

              <div className="p-3 bg-stone-50 border border-[#E5E5E5] rounded-xs text-xs space-y-1">
                <span className="font-mono font-bold text-gbu-maroon block">
                  {subjectToRemove.subjectCode} — {subjectToRemove.subjectName}
                </span>
                <span className="text-[#737373] block">
                  From: <strong className="text-[#1A1A1A]">{profile.faculty.name}</strong> ({profile.faculty.facultyId})
                </span>
              </div>

              <p className="text-xs text-amber-900 bg-amber-50 p-2.5 rounded-xs border border-amber-200">
                The subject will become <strong>UNALLOCATED</strong>. It will <strong>NOT</strong> automatically be assigned to another faculty.
              </p>

              <div className="flex items-center justify-end gap-2 pt-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setSubjectToRemove(null)}
                  disabled={isRemovingSubject}
                >
                  Cancel
                </Button>
                <Button
                  size="sm"
                  variant="danger"
                  onClick={handleConfirmRemoveSubject}
                  isLoading={isRemovingSubject}
                >
                  Remove Subject
                </Button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* CONFIRMATION MODAL 2: DEACTIVATE FACULTY */}
      <AnimatePresence>
        {showDeactivateDialog && profile && (
          <div className="fixed inset-0 z-60 overflow-y-auto flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowDeactivateDialog(false)}
              className="fixed inset-0 bg-stone-900/60 backdrop-blur-xs"
            />

            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="relative z-10 w-full max-w-lg bg-white rounded-xs shadow-2xl border border-[#E5E5E5] p-6 space-y-4"
            >
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-full bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-700 shrink-0">
                  <UserX className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-[#1A1A1A]">Remove / Deactivate Faculty?</h3>
                  <p className="text-xs text-[#525252] mt-0.5">
                    {profile.faculty.name} ({profile.faculty.facultyId})
                  </p>
                </div>
              </div>

              {profile.currentAllocations.length > 0 ? (
                <>
                  <div className="p-3 bg-rose-50 border border-rose-200 rounded-xs text-xs space-y-1.5">
                    <span className="font-bold text-rose-900 block">
                      This faculty currently has {profile.currentAllocations.length} active subject allocation{profile.currentAllocations.length > 1 ? 's' : ''}:
                    </span>
                    <ul className="list-disc list-inside space-y-0.5 text-rose-800 font-mono text-[11px]">
                      {profile.currentAllocations.map((a) => (
                        <li key={a.allocationId}>
                          {a.subjectCode} — {a.subjectName}
                        </li>
                      ))}
                    </ul>
                  </div>

                  <p className="text-xs text-[#525252]">
                    What should happen to these allocations? The faculty account will be deactivated, but the subject allocations must be handled explicitly:
                  </p>

                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2 pt-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setShowDeactivateDialog(false)}
                      disabled={isDeactivating}
                    >
                      Cancel
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => handleConfirmDeactivate(false)}
                      isLoading={isDeactivating}
                      className="text-xs"
                    >
                      Deactivate Faculty Only
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={() => handleConfirmDeactivate(true)}
                      isLoading={isDeactivating}
                      className="text-xs whitespace-nowrap"
                    >
                      Deactivate + Mark Subjects Unallocated
                    </Button>
                  </div>
                </>
              ) : (
                <>
                  <p className="text-xs text-[#525252]">
                    This will deactivate the faculty account and prevent future login and subject selection.
                    Existing allocation records and audit history will be preserved.
                  </p>

                  <div className="flex items-center justify-end gap-2 pt-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setShowDeactivateDialog(false)}
                      disabled={isDeactivating}
                    >
                      Cancel
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={() => handleConfirmDeactivate(false)}
                      isLoading={isDeactivating}
                    >
                      Remove Faculty
                    </Button>
                  </div>
                </>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};
