import React, { useState, useEffect } from 'react';
import { apiClient } from '../../api/client';
import { Subject, User } from '../../types';
import { Button } from '../../components/common/Button';
import { Modal } from '../../components/common/Modal';
import { Layers, UserPlus, CheckCircle2, AlertCircle } from 'lucide-react';

export const UnallocatedSubjectsPage: React.FC = () => {
  const [unallocated, setUnallocated] = useState<Subject[]>([]);
  const [facultyList, setFacultyList] = useState<User[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Manual Assign Modal
  const [selectedSubject, setSelectedSubject] = useState<Subject | null>(null);
  const [chosenFacultyId, setChosenFacultyId] = useState('');
  const [assigning, setAssigning] = useState(false);
  const [modalFeedback, setModalFeedback] = useState<string | null>(null);

  const fetchData = async () => {
    try {
      const [unallocRes, facRes] = await Promise.all([
        apiClient.get('/allocations/unallocated'),
        apiClient.get('/admin/faculty'),
      ]);
      if (unallocRes.data.success) setUnallocated(unallocRes.data.subjects);
      if (facRes.data.success) setFacultyList(facRes.data.faculty);
    } catch (err) {
      console.error('[Fetch Unallocated Error]:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleOpenAssign = (subject: Subject) => {
    setSelectedSubject(subject);
    setChosenFacultyId('');
    setModalFeedback(null);
  };

  const handleConfirmAssign = async () => {
    if (!selectedSubject || !chosenFacultyId) return;

    setAssigning(true);
    setModalFeedback(null);

    try {
      const res = await apiClient.post('/allocations/manual', {
        subjectId: selectedSubject._id,
        facultyId: chosenFacultyId,
      });

      if (res.data.success) {
        setSelectedSubject(null);
        await fetchData();
      }
    } catch (err: any) {
      setModalFeedback(err.response?.data?.message || 'Failed to assign subject.');
    } finally {
      setAssigning(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-editorial font-bold text-[#1A1A1A]">
          Unallocated Subjects
        </h1>
        <p className="text-xs text-[#525252] mt-0.5">
          Courses with remaining capacity after FCFS window completion. Assign eligible faculty manually.
        </p>
      </div>

      {isLoading ? (
        <div className="p-8 text-center bg-white border border-[#E5E5E5] rounded-xs text-xs text-[#737373]">
          Loading unallocated subjects...
        </div>
      ) : unallocated.length === 0 ? (
        <div className="p-12 text-center bg-white border border-[#E5E5E5] rounded-xs shadow-xs">
          <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto mb-2" />
          <h3 className="text-base font-bold text-[#1A1A1A]">100% Subject Allocation Complete</h3>
          <p className="text-xs text-[#737373] mt-1">All academic courses have been completely allocated.</p>
        </div>
      ) : (
        <div className="bg-white border border-[#E5E5E5] rounded-xs overflow-x-auto shadow-xs">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-[#FAFAF9] border-b border-[#E5E5E5] text-[#525252] font-semibold">
                <th className="py-2.5 px-3 w-28">Code</th>
                <th className="py-2.5 px-3">Course Name</th>
                <th className="py-2.5 px-3 w-40">Programme</th>
                <th className="py-2.5 px-3 w-24 text-center">Sem / Sec</th>
                <th className="py-2.5 px-3 w-20 text-center">Credits</th>
                <th className="py-2.5 px-3 w-28 text-center">Capacity Remaining</th>
                <th className="py-2.5 px-3 w-28 text-center">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E5E5]">
              {unallocated.map((sub) => {
                const remaining = sub.capacity - (sub.allocatedFaculty?.length || 0);
                return (
                  <tr key={sub._id} className="hover:bg-[#FAFAF9] transition-colors">
                    <td className="py-2.5 px-3 font-mono font-bold text-gbu-maroon">{sub.code || 'Elective'}</td>
                    <td className="py-2.5 px-3 font-medium text-[#1A1A1A]">{sub.name}</td>
                    <td className="py-2.5 px-3 text-[#525252]">{sub.programId?.name || sub.sheetName}</td>
                    <td className="py-2.5 px-3 text-center text-[#525252]">
                      Sem {sub.semesterId?.semesterNumber} ({sub.semesterId?.section || 'A'})
                    </td>
                    <td className="py-2.5 px-3 text-center font-medium text-[#1A1A1A]">{sub.credits}</td>
                    <td className="py-2.5 px-3 text-center">
                      <span className="font-mono text-amber-800 font-bold bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-xs">
                        {remaining} seat(s)
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleOpenAssign(sub)}
                        className="gap-1 text-xs py-1 min-h-[30px]"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        <span>Assign</span>
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Manual Allocation Modal */}
      {selectedSubject && (
        <Modal
          isOpen={!!selectedSubject}
          onClose={() => setSelectedSubject(null)}
          title={`Manual Assignment: ${selectedSubject.code || selectedSubject.name}`}
          subtitle="Assign this leftover course to an eligible faculty member as ADMIN_MANUAL"
        >
          <div className="space-y-4 text-xs">
            {modalFeedback && (
              <div role="alert" className="p-3 bg-rose-50 border border-rose-300 text-rose-900 rounded-xs">
                {modalFeedback}
              </div>
            )}

            <div className="p-3 bg-[#FAFAF9] border border-[#E5E5E5] rounded-xs space-y-1">
              <span className="text-[#737373] block">Target Course:</span>
              <strong className="text-sm text-[#1A1A1A] block">
                {selectedSubject.code ? `${selectedSubject.code}: ` : ''}{selectedSubject.name}
              </strong>
              <span className="text-[#525252] block">
                {selectedSubject.programId?.name} &bull; Semester {selectedSubject.semesterId?.semesterNumber}
              </span>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#1A1A1A] mb-1.5 uppercase">
                Select Eligible Faculty Member
              </label>
              <select
                value={chosenFacultyId}
                onChange={(e) => setChosenFacultyId(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-white border border-[#E5E5E5] rounded-xs focus-ring"
              >
                <option value="">-- Choose Faculty Member --</option>
                {facultyList.map((f) => (
                  <option key={f._id || f.id} value={f._id || f.id}>
                    {f.name} ({f.facultyId}) {f.activeAllocation ? '[Has Subject]' : '[Unallocated]'}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-[#E5E5E5]">
              <Button variant="secondary" size="md" onClick={() => setSelectedSubject(null)}>
                Cancel
              </Button>
              <Button
                variant="primary"
                size="md"
                disabled={!chosenFacultyId || assigning}
                isLoading={assigning}
                onClick={handleConfirmAssign}
              >
                Confirm Manual Allocation
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
};
