import React, { useState, useEffect, useRef } from 'react';
import { apiClient } from '../../api/client';
import { User, AllocatedSubjectSummary } from '../../types';
import { Button } from '../../components/common/Button';
import { Input } from '../../components/common/Input';
import { Modal } from '../../components/common/Modal';
import { Badge } from '../../components/common/Badge';
import {
  Users,
  Plus,
  Search,
  Edit2,
  Trash2,
  CheckCircle2,
  X,
  AlertTriangle,
  ArrowRightLeft,
  Check,
  Eye,
  BookOpen,
  Calendar,
  Building,
  GraduationCap,
  Clock,
  UserMinus,
  RotateCw,
} from 'lucide-react';
import { Link } from 'react-router-dom';

interface UnassignTarget {
  allocationId: string;
  subjectId: string;
  subjectCode: string;
  subjectName: string;
  facultyId: string;
  facultyName: string;
}

export const FacultyManagementPage: React.FC = () => {
  const [faculty, setFaculty] = useState<User[]>([]);
  const [search, setSearch] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);

  // Edit/Add Faculty Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingFaculty, setEditingFaculty] = useState<User | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [facultyId, setFacultyId] = useState('');
  const [department, setDepartment] = useState('School of ICT');
  const [designation, setDesignation] = useState('Assistant Professor');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [password, setPassword] = useState('');
  const [modalError, setModalError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Detail View State
  const [detailFaculty, setDetailFaculty] = useState<User | null>(null);

  // Unassign / Release Modal State
  const [unassignTarget, setUnassignTarget] = useState<UnassignTarget | null>(null);
  const [unassignReason, setUnassignReason] = useState('');
  const [isUnassigning, setIsUnassigning] = useState(false);
  const [unassignError, setUnassignError] = useState<string | null>(null);

  // Notifications
  const [notification, setNotification] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const debounceTimerRef = useRef<any>(null);

  const fetchFaculty = async (searchQuery: string = search) => {
    try {
      setFetchError(null);
      const params = new URLSearchParams();
      if (searchQuery.trim()) {
        params.append('search', searchQuery.trim());
      }
      const url = `/admin/faculty${params.toString() ? `?${params.toString()}` : ''}`;
      const res = await apiClient.get(url);
      if (res.data.success) {
        setFaculty(res.data.faculty);
        // If detail view is open for a faculty member, keep it updated with fresh data
        if (detailFaculty) {
          const fresh = res.data.faculty.find((f: User) => (f._id || f.id) === (detailFaculty._id || detailFaculty.id));
          if (fresh) {
            setDetailFaculty(fresh);
          }
        }
      }
    } catch (err: any) {
      console.error('[Fetch Faculty Error]:', err);
      setFetchError('Unable to load faculty records. Please retry.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchFaculty();
  }, []);

  // Debounced server search when query changes
  const handleSearchChange = (val: string) => {
    setSearch(val);
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }
    debounceTimerRef.current = setTimeout(() => {
      fetchFaculty(val);
    }, 300);
  };

  const handleOpenAdd = () => {
    setEditingFaculty(null);
    setName('');
    setEmail('');
    setFacultyId('');
    setDepartment('School of ICT');
    setDesignation('Assistant Professor');
    setPhoneNumber('');
    setPassword('');
    setModalError(null);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (f: User) => {
    setEditingFaculty(f);
    setName(f.name);
    setEmail(f.email);
    setFacultyId(f.facultyId);
    setDepartment(f.department);
    setDesignation(f.designation);
    setPhoneNumber(f.phoneNumber || '');
    setPassword('');
    setModalError(null);
    setIsModalOpen(true);
  };

  const handleOpenDetail = (f: User) => {
    setDetailFaculty(f);
  };

  const handleOpenUnassign = (facultyMember: User, subject: AllocatedSubjectSummary) => {
    setUnassignTarget({
      allocationId: subject.allocationId,
      subjectId: subject.subjectId,
      subjectCode: subject.subjectCode,
      subjectName: subject.subjectName,
      facultyId: facultyMember._id || facultyMember.id,
      facultyName: facultyMember.name,
    });
    setUnassignReason('');
    setUnassignError(null);
  };

  const handleConfirmUnassign = async () => {
    if (!unassignTarget) return;
    setIsUnassigning(true);
    setUnassignError(null);

    try {
      const res = await apiClient.post('/allocations/unassign', {
        allocationId: unassignTarget.allocationId,
        subjectId: unassignTarget.subjectId,
        facultyId: unassignTarget.facultyId,
        reason: unassignReason.trim(),
      });

      if (res.data.success) {
        setNotification({
          type: 'success',
          message: `Subject ${unassignTarget.subjectCode || unassignTarget.subjectName} removed from ${unassignTarget.facultyName} successfully.`,
        });
        setUnassignTarget(null);
        await fetchFaculty();
      }
    } catch (err: any) {
      const msg = err.response?.data?.message || err.response?.data?.error || 'Failed to remove subject allocation.';
      setUnassignError(msg);
    } finally {
      setIsUnassigning(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setModalError(null);

    try {
      if (editingFaculty) {
        // Update
        const payload: any = { name, department, designation, phoneNumber };
        if (password) payload.password = password;
        await apiClient.put(`/admin/faculty/${editingFaculty._id || editingFaculty.id}`, payload);
      } else {
        // Create
        if (!password) {
          setModalError('Initial password is required for new faculty member.');
          setSubmitting(false);
          return;
        }
        await apiClient.post('/admin/faculty', {
          name,
          email,
          facultyId,
          department,
          designation,
          phoneNumber,
          password,
        });
      }

      setIsModalOpen(false);
      await fetchFaculty();
    } catch (err: any) {
      setModalError(err.response?.data?.message || 'Failed to save faculty record.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string, name: string) => {
    if (!window.confirm(`Are you sure you want to deactivate faculty member "${name}"?`)) return;
    try {
      await apiClient.delete(`/admin/faculty/${id}`);
      await fetchFaculty();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to deactivate faculty.');
    }
  };

  // Instant client-side filter fallback in case user types fast before debounce
  const filteredFaculty = faculty.filter((f) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      f.name.toLowerCase().includes(q) ||
      f.email.toLowerCase().includes(q) ||
      f.facultyId.toLowerCase().includes(q) ||
      f.department?.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-editorial font-bold text-[#1A1A1A]">Faculty Management</h1>
          <p className="text-xs text-[#525252] mt-0.5">
            Registered faculty roster, authentication provisioning, allocated subjects, and profile details.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link to="/admin/reassignment">
            <Button variant="outline" size="sm" className="gap-1.5 text-xs">
              <ArrowRightLeft className="w-3.5 h-3.5" />
              <span>Reassign Workflow</span>
            </Button>
          </Link>
          <Button variant="primary" size="sm" onClick={handleOpenAdd} className="gap-1.5 text-xs">
            <Plus className="w-4 h-4" />
            <span>Add Faculty Member</span>
          </Button>
        </div>
      </div>

      {/* Notification Alert */}
      {notification && (
        <div
          role="alert"
          className={`p-3 rounded-xs text-xs font-medium flex items-center justify-between shadow-xs transition-all ${
            notification.type === 'success'
              ? 'bg-emerald-50 text-emerald-900 border border-emerald-300'
              : 'bg-rose-50 text-rose-900 border border-rose-300'
          }`}
        >
          <div className="flex items-center gap-2">
            {notification.type === 'success' ? (
              <Check className="w-4 h-4 text-emerald-700 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-700 shrink-0" />
            )}
            <span>{notification.message}</span>
          </div>
          <button
            onClick={() => setNotification(null)}
            className="p-1 hover:opacity-75 text-current"
            aria-label="Dismiss notification"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Search & Stats Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white border border-[#E5E5E5] p-3 rounded-xs shadow-xs">
        <div className="flex items-center gap-2 flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#A8A29E] shrink-0" />
          <input
            type="text"
            placeholder="Search by faculty name, email, or Faculty ID..."
            value={search}
            onChange={(e) => handleSearchChange(e.target.value)}
            className="w-full text-xs bg-transparent focus:outline-none placeholder-[#A8A29E] text-[#1A1A1A]"
          />
          {search && (
            <button
              onClick={() => handleSearchChange('')}
              className="p-1 text-[#A8A29E] hover:text-[#1A1A1A]"
              title="Clear search"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="text-[11px] text-[#737373] flex items-center gap-3">
          <span>
            Total Faculty: <strong className="text-[#1A1A1A]">{faculty.length}</strong>
          </span>
          {search && (
            <span>
              Matching: <strong className="text-gbu-maroon">{filteredFaculty.length}</strong>
            </span>
          )}
        </div>
      </div>

      {/* Error State */}
      {fetchError && (
        <div className="p-4 bg-rose-50 border border-rose-200 text-rose-800 rounded-xs text-xs flex items-center justify-between">
          <span>{fetchError}</span>
          <Button variant="secondary" size="sm" onClick={() => fetchFaculty()} className="gap-1 text-xs">
            <RotateCw className="w-3 h-3" />
            <span>Retry</span>
          </Button>
        </div>
      )}

      {/* Table */}
      {isLoading ? (
        <div className="p-10 text-center bg-white border border-[#E5E5E5] rounded-xs text-xs text-[#737373] space-y-2">
          <div className="animate-spin w-5 h-5 border-2 border-gbu-maroon border-t-transparent rounded-full mx-auto" />
          <p>Loading faculty roster & active allocations...</p>
        </div>
      ) : filteredFaculty.length === 0 ? (
        <div className="p-10 text-center bg-white border border-[#E5E5E5] rounded-xs text-xs text-[#737373] space-y-2">
          <Users className="w-8 h-8 text-[#D6D3D1] mx-auto" />
          <p className="font-medium text-[#1A1A1A]">No faculty found matching your search.</p>
          <p className="text-[11px] text-[#A8A29E]">Try adjusting your search criteria by name, email, or Faculty ID.</p>
        </div>
      ) : (
        <div className="bg-white border border-[#E5E5E5] rounded-xs overflow-x-auto shadow-xs">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-[#FAFAF9] border-b border-[#E5E5E5] text-[#525252] font-semibold">
                <th className="py-2.5 px-3 w-32">Faculty ID</th>
                <th className="py-2.5 px-3">Name & Email</th>
                <th className="py-2.5 px-3">Department</th>
                <th className="py-2.5 px-3">Designation</th>
                <th className="py-2.5 px-3 min-w-[260px]">Allocated Subjects</th>
                <th className="py-2.5 px-3 w-32 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E5E5]">
              {filteredFaculty.map((f) => {
                const allocations = f.allocatedSubjects || [];
                return (
                  <tr key={f._id || f.id} className="hover:bg-[#FAFAF9] transition-colors group">
                    <td className="py-2.5 px-3 font-mono font-bold text-gbu-maroon">
                      <button
                        onClick={() => handleOpenDetail(f)}
                        className="hover:underline text-left"
                        title="Click to view complete faculty details"
                      >
                        {f.facultyId}
                      </button>
                    </td>
                    <td className="py-2.5 px-3">
                      <button
                        onClick={() => handleOpenDetail(f)}
                        className="font-semibold text-[#1A1A1A] hover:text-gbu-maroon text-left block transition-colors"
                        title="Click to view complete faculty details"
                      >
                        {f.name}
                      </button>
                      <span className="text-[11px] text-[#737373] block">{f.email}</span>
                    </td>
                    <td className="py-2.5 px-3 text-[#525252]">{f.department}</td>
                    <td className="py-2.5 px-3 text-[#525252]">{f.designation}</td>
                    <td className="py-2.5 px-3">
                      {allocations.length > 0 ? (
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {allocations.map((sub) => (
                              <span
                                key={sub.allocationId || sub.subjectId}
                                title={`${sub.subjectCode} — ${sub.subjectName}\nCourse: ${sub.course || 'Not specified'}\nClass: ${sub.class || 'Not specified'}${sub.credits ? `\nCredits: ${sub.credits}` : ''}`}
                                className="inline-flex items-center gap-1 font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-xs text-[11px]"
                              >
                                <span className="font-mono">{sub.subjectCode || sub.subjectName}</span>
                                <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" />
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleOpenUnassign(f, sub);
                                  }}
                                  title={`Remove ${sub.subjectCode || sub.subjectName} from ${f.name}`}
                                  aria-label={`Remove ${sub.subjectCode || sub.subjectName} from ${f.name}`}
                                  className="ml-0.5 p-0.5 text-emerald-700 hover:text-rose-700 hover:bg-rose-100 rounded transition-colors"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              </span>
                            ))}
                            {allocations.length > 4 && (
                              <span
                                title="Data inconsistency: Exceeds 4 active allocations"
                                className="inline-flex items-center gap-1 font-semibold text-amber-800 bg-amber-50 border border-amber-300 px-1.5 py-0.5 rounded-xs text-[10px]"
                              >
                                <AlertTriangle className="w-3 h-3 text-amber-600 shrink-0" />
                                <span>{allocations.length}/4 (Exceeded)</span>
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-[#A8A29E]">
                            <span>{allocations.length} / 4 subjects allocated</span>
                          </div>
                        </div>
                      ) : f.activeAllocation ? (
                        // Backward compatibility fallback for singular object
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            title={f.activeAllocation.subjectId?.name}
                            className="inline-flex items-center gap-1 font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-xs text-[11px]"
                          >
                            <span className="font-mono">{f.activeAllocation.subjectId?.code || f.activeAllocation.subjectId?.name}</span>
                            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                          </span>
                        </div>
                      ) : (
                        <span className="text-[#A8A29E] italic text-[11px]">Unallocated</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          onClick={() => handleOpenDetail(f)}
                          title="View complete faculty details & allocations"
                          aria-label="View Details"
                          className="p-1 rounded-xs hover:bg-emerald-50 text-[#525252] hover:text-emerald-700 transition-colors"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        {allocations.length > 0 && (
                          <Link
                            to="/admin/reassignment"
                            title="Reassign Subject to another faculty member"
                            className="p-1 rounded-xs hover:bg-blue-50 text-[#525252] hover:text-blue-700 transition-colors"
                          >
                            <ArrowRightLeft className="w-3.5 h-3.5" />
                          </Link>
                        )}
                        <button
                          onClick={() => handleOpenEdit(f)}
                          title="Edit faculty profile"
                          aria-label="Edit faculty"
                          className="p-1 rounded-xs hover:bg-[#E7E5E4] text-[#525252] hover:text-[#1A1A1A] transition-colors"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleDelete(f._id || f.id, f.name)}
                          title="Deactivate faculty account"
                          aria-label="Deactivate faculty"
                          className="p-1 rounded-xs hover:bg-rose-50 text-[#525252] hover:text-rose-700 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* FACULTY DETAIL DRAWER / MODAL */}
      <Modal
        isOpen={Boolean(detailFaculty)}
        onClose={() => setDetailFaculty(null)}
        title={detailFaculty ? `Faculty Profile — ${detailFaculty.name}` : 'Faculty Details'}
        subtitle="Complete institutional faculty record and authoritative course allocations"
      >
        {detailFaculty && (
          <div className="space-y-5 text-xs max-h-[75vh] overflow-y-auto pr-1">
            {/* SECTION 1: FACULTY INFORMATION */}
            <div className="bg-[#FAFAF9] border border-[#E5E5E5] p-3.5 rounded-xs space-y-3">
              <div className="flex items-center justify-between border-b border-[#E5E5E5] pb-2">
                <span className="font-semibold text-[#1A1A1A] text-xs flex items-center gap-1.5">
                  <GraduationCap className="w-4 h-4 text-gbu-maroon" />
                  <span>FACULTY INFORMATION</span>
                </span>
                <span className="font-mono text-xs font-bold text-gbu-maroon bg-white px-2 py-0.5 border border-[#E5E5E5] rounded-xs">
                  {detailFaculty.facultyId}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[11px]">
                <div>
                  <span className="text-[#737373] block text-[10px]">Full Name:</span>
                  <span className="font-semibold text-[#1A1A1A] text-xs">{detailFaculty.name}</span>
                </div>
                <div>
                  <span className="text-[#737373] block text-[10px]">Official Email:</span>
                  <span className="font-mono text-[#1A1A1A]">{detailFaculty.email}</span>
                </div>
                <div>
                  <span className="text-[#737373] block text-[10px]">Department / School:</span>
                  <span className="text-[#1A1A1A] flex items-center gap-1">
                    <Building className="w-3 h-3 text-[#737373]" />
                    <span>{detailFaculty.department || 'School of ICT'}</span>
                  </span>
                </div>
                <div>
                  <span className="text-[#737373] block text-[10px]">Designation:</span>
                  <span className="text-[#1A1A1A]">{detailFaculty.designation || 'Assistant Professor'}</span>
                </div>
                {detailFaculty.phoneNumber && (
                  <div>
                    <span className="text-[#737373] block text-[10px]">Contact Number:</span>
                    <span className="text-[#1A1A1A]">{detailFaculty.phoneNumber}</span>
                  </div>
                )}
                <div>
                  <span className="text-[#737373] block text-[10px]">Account Status:</span>
                  <span className={`inline-flex items-center px-1.5 py-0.5 rounded-xs text-[10px] font-semibold ${
                    detailFaculty.isActive !== false ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-rose-50 text-rose-800 border border-rose-200'
                  }`}>
                    {detailFaculty.isActive !== false ? 'Active Account' : 'Deactivated'}
                  </span>
                </div>
              </div>
            </div>

            {/* SECTION 2: CURRENT ALLOCATED SUBJECTS */}
            <div className="space-y-3">
              <div className="flex items-center justify-between border-b border-[#E5E5E5] pb-2">
                <span className="font-semibold text-[#1A1A1A] text-xs flex items-center gap-1.5">
                  <BookOpen className="w-4 h-4 text-gbu-maroon" />
                  <span>CURRENT ALLOCATED SUBJECTS</span>
                </span>
                <span className="text-[11px] font-semibold text-[#525252] bg-[#FAFAF9] px-2 py-0.5 border border-[#E5E5E5] rounded-xs">
                  {(detailFaculty.allocatedSubjects || []).length} / 4 Active Subjects
                </span>
              </div>

              {(detailFaculty.allocatedSubjects || []).length === 0 ? (
                <div className="p-6 text-center bg-[#FAFAF9] border border-dashed border-[#D6D3D1] rounded-xs text-xs text-[#737373] space-y-1">
                  <BookOpen className="w-6 h-6 text-[#D6D3D1] mx-auto" />
                  <p className="font-medium text-[#525252]">No active subjects allocated.</p>
                  <p className="text-[11px] text-[#A8A29E]">This faculty member has not selected or been assigned any courses in the current session.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {(detailFaculty.allocatedSubjects || []).map((sub, idx) => (
                    <div
                      key={sub.allocationId || idx}
                      className="bg-white border border-[#E5E5E5] rounded-xs p-3.5 shadow-2xs space-y-2.5 relative hover:border-[#D6D3D1] transition-colors"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 border-b border-[#F5F5F4] pb-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-sm text-gbu-maroon">
                              {sub.subjectCode || 'N/A'}
                            </span>
                            <span className="text-xs font-semibold text-[#1A1A1A]">
                              {sub.subjectName}
                            </span>
                          </div>
                          {sub.credits !== undefined && (
                            <span className="text-[10px] text-[#737373] block mt-0.5">
                              Course Credits: <strong>{sub.credits}</strong>
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-xs">
                            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                            <span>{sub.status || 'Allocated'}</span>
                          </span>

                          <button
                            type="button"
                            onClick={() => handleOpenUnassign(detailFaculty, sub)}
                            title={`Remove ${sub.subjectCode || sub.subjectName} from ${detailFaculty.name}`}
                            className="inline-flex items-center gap-1 text-[11px] text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 px-2 py-0.5 rounded-xs transition-colors"
                          >
                            <UserMinus className="w-3 h-3" />
                            <span>Remove</span>
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                        <div>
                          <span className="text-[#737373] block text-[10px]">Course / Programme:</span>
                          <span className="font-medium text-[#1A1A1A]">{sub.course || sub.programme || 'Not specified'}</span>
                        </div>
                        <div>
                          <span className="text-[#737373] block text-[10px]">Class / Semester:</span>
                          <span className="font-medium text-[#1A1A1A]">{sub.class || sub.semester || 'Not specified'}</span>
                        </div>
                        <div>
                          <span className="text-[#737373] block text-[10px]">Allocation Type:</span>
                          <span className="text-[#525252]">{sub.allocationType || 'Faculty Selection'}</span>
                        </div>
                        <div>
                          <span className="text-[#737373] block text-[10px]">Selection / Allocation Time:</span>
                          <span className="text-[#525252] font-mono text-[10px] flex items-center gap-1">
                            <Clock className="w-3 h-3 text-[#737373]" />
                            <span>{sub.allocatedAtIST || 'Not specified'}</span>
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex justify-end pt-3 border-t border-[#E5E5E5]">
              <Button variant="secondary" size="sm" onClick={() => setDetailFaculty(null)}>
                Close Profile
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Edit/Create Faculty Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingFaculty ? `Edit ${editingFaculty.name}` : 'Add New Faculty Member'}
        subtitle="Credentials will be provisioned with full institutional access"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {modalError && (
            <div role="alert" className="p-3 text-xs bg-rose-50 border border-rose-300 text-rose-800 rounded-xs">
              {modalError}
            </div>
          )}

          <Input
            label="Full Name"
            placeholder="e.g. Dr. Rajesh Kumar"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Official Email"
              type="email"
              placeholder="e.g. rajesh@gbu.ac.in"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={!!editingFaculty}
              required
            />

            <Input
              label="Faculty ID"
              placeholder="e.g. GBU-FAC-110"
              value={facultyId}
              onChange={(e) => setFacultyId(e.target.value.toUpperCase())}
              disabled={!!editingFaculty}
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Designation"
              placeholder="e.g. Associate Professor"
              value={designation}
              onChange={(e) => setDesignation(e.target.value)}
              required
            />

            <Input
              label="Phone Number"
              placeholder="+91-9876543210"
              value={phoneNumber}
              onChange={(e) => setPhoneNumber(e.target.value)}
            />
          </div>

          <Input
            label={editingFaculty ? 'Reset Password (Leave blank to keep unchanged)' : 'Initial Password'}
            type="password"
            placeholder="Enter secure password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required={!editingFaculty}
          />

          <div className="flex justify-end gap-2 pt-3 border-t border-[#E5E5E5]">
            <Button variant="secondary" size="md" type="button" onClick={() => setIsModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" size="md" type="submit" isLoading={submitting}>
              {editingFaculty ? 'Save Changes' : 'Create Faculty Account'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Remove / Release Confirmation Modal */}
      <Modal
        isOpen={Boolean(unassignTarget)}
        onClose={() => !isUnassigning && setUnassignTarget(null)}
        title="Remove / Release Subject"
        subtitle="Remove subject allocation from faculty member"
      >
        {unassignTarget && (
          <div className="space-y-4 text-xs">
            {unassignError && (
              <div role="alert" className="p-3 bg-rose-50 border border-rose-300 text-rose-800 rounded-xs">
                {unassignError}
              </div>
            )}

            <div className="bg-[#FAFAF9] border border-[#E5E5E5] p-3 rounded-xs space-y-2">
              <div>
                <span className="text-[#737373] block text-[11px]">Subject:</span>
                <span className="font-bold text-[#1A1A1A] font-mono text-sm">
                  {unassignTarget.subjectCode ? `${unassignTarget.subjectCode} — ` : ''}
                  {unassignTarget.subjectName}
                </span>
              </div>
              <div>
                <span className="text-[#737373] block text-[11px]">Currently assigned to:</span>
                <span className="font-semibold text-gbu-maroon">{unassignTarget.facultyName}</span>
              </div>
            </div>

            <p className="text-[#525252] leading-relaxed">
              Remove <strong className="font-mono text-gbu-maroon">{unassignTarget.subjectCode || unassignTarget.subjectName}</strong> from{' '}
              <strong className="text-[#1A1A1A]">{unassignTarget.facultyName}</strong>?
            </p>

            <div className="p-2.5 bg-amber-50 border border-amber-200 text-amber-900 rounded-xs text-[11px] leading-relaxed">
              <strong>Notice:</strong> This will remove the current allocation from this faculty. The subject will <strong>NOT</strong> be assigned to another faculty member automatically.
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#525252] mb-1">
                Reason / Administrative Note (Optional):
              </label>
              <input
                type="text"
                placeholder="e.g. Departmental reallocation or schedule adjustment"
                value={unassignReason}
                onChange={(e) => setUnassignReason(e.target.value)}
                disabled={isUnassigning}
                className="w-full text-xs p-2 border border-[#E5E5E5] rounded-xs focus:outline-none focus:border-gbu-maroon"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E5E5E5]">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setUnassignTarget(null)}
                disabled={isUnassigning}
              >
                Cancel
              </Button>
              <Button
                variant="danger"
                size="sm"
                onClick={handleConfirmUnassign}
                disabled={isUnassigning}
                className="bg-rose-700 hover:bg-rose-800 text-white"
              >
                {isUnassigning ? 'Removing Subject...' : 'Remove Subject'}
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
