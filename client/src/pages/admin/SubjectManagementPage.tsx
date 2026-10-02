import React, { useState, useEffect } from 'react';
import { apiClient } from '../../api/client';
import { Subject, Program } from '../../types';
import { Button } from '../../components/common/Button';
import { Input } from '../../components/common/Input';
import { Modal } from '../../components/common/Modal';
import { Badge } from '../../components/common/Badge';
import { BookOpen, Plus, Search, Edit2, Trash2 } from 'lucide-react';

export const SubjectManagementPage: React.FC = () => {
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [programs, setPrograms] = useState<Program[]>([]);
  const [search, setSearch] = useState('');
  const [selectedProgram, setSelectedProgram] = useState('');
  const [isLoading, setIsLoading] = useState(true);

  // Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingSubject, setEditingSubject] = useState<Subject | null>(null);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [credits, setCredits] = useState('3');
  const [capacity, setCapacity] = useState('1');
  const [modalError, setModalError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const fetchSubjects = async () => {
    try {
      const [subsRes, progsRes] = await Promise.all([
        apiClient.get('/subjects/sheet'),
        apiClient.get('/subjects/programs'),
      ]);
      if (subsRes.data.success) setSubjects(subsRes.data.subjects);
      if (progsRes.data.success) setPrograms(progsRes.data.programs);
    } catch (err) {
      console.error('[Fetch Subjects Error]:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchSubjects();
  }, []);

  const handleOpenEdit = (sub: Subject) => {
    setEditingSubject(sub);
    setCode(sub.code || '');
    setName(sub.name);
    setCredits(String(sub.credits));
    setCapacity(String(sub.capacity));
    setModalError(null);
    setIsModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setModalError('Subject name is required.');
      return;
    }

    setSubmitting(true);
    setModalError(null);

    try {
      if (editingSubject) {
        await apiClient.put(`/subjects/${editingSubject._id}`, {
          code: code.trim(),
          name: name.trim(),
          credits: parseFloat(credits) || 3,
          capacity: parseInt(capacity, 10) || 1,
        });
      }
      setIsModalOpen(false);
      await fetchSubjects();
    } catch (err: any) {
      setModalError(err.response?.data?.message || 'Failed to update subject.');
    } finally {
      setSubmitting(false);
    }
  };

  const filteredSubjects = subjects.filter((s) => {
    if (selectedProgram && s.programId?._id !== selectedProgram) return false;
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return s.code?.toLowerCase().includes(q) || s.name.toLowerCase().includes(q);
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-editorial font-bold text-[#1A1A1A]">Subject Management</h1>
        <p className="text-xs text-[#525252] mt-0.5">
          Manage academic courses, maximum faculty capacities, and eligibility parameters.
        </p>
      </div>

      {/* Filters */}
      <div className="bg-white border border-[#E5E5E5] p-3 rounded-xs flex flex-wrap items-center justify-between gap-3 shadow-xs">
        <div className="flex items-center gap-2 w-full sm:w-80">
          <Search className="w-4 h-4 text-[#A8A29E]" />
          <input
            type="text"
            placeholder="Search by code or course name..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full text-xs bg-transparent focus:outline-none placeholder-[#A8A29E] text-[#1A1A1A]"
          />
        </div>

        <select
          value={selectedProgram}
          onChange={(e) => setSelectedProgram(e.target.value)}
          aria-label="Filter Programme"
          className="px-2.5 py-1.5 text-xs bg-[#FAFAF9] border border-[#E5E5E5] rounded-xs text-[#1A1A1A] focus-ring"
        >
          <option value="">All Programmes ({programs.length})</option>
          {programs.map((p) => (
            <option key={p._id} value={p._id}>
              {p.name}
            </option>
          ))}
        </select>
      </div>

      {/* Subject Table */}
      {isLoading ? (
        <div className="p-8 text-center bg-white border border-[#E5E5E5] rounded-xs text-xs text-[#737373]">
          Loading subject matrix...
        </div>
      ) : (
        <div className="bg-white border border-[#E5E5E5] rounded-xs overflow-x-auto shadow-xs">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-[#FAFAF9] border-b border-[#E5E5E5] text-[#525252] font-semibold">
                <th className="py-2.5 px-3 w-28">Code</th>
                <th className="py-2.5 px-3">Course Name</th>
                <th className="py-2.5 px-3 w-40">Programme</th>
                <th className="py-2.5 px-3 w-20 text-center">Credits</th>
                <th className="py-2.5 px-3 w-24 text-center">Capacity</th>
                <th className="py-2.5 px-3 w-28 text-center">Status</th>
                <th className="py-2.5 px-3 w-20 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E5E5]">
              {filteredSubjects.map((s) => (
                <tr key={s._id} className="hover:bg-[#FAFAF9] transition-colors">
                  <td className="py-2.5 px-3 font-mono font-bold text-gbu-maroon">{s.code || 'Elective'}</td>
                  <td className="py-2.5 px-3 font-medium text-[#1A1A1A]">{s.name}</td>
                  <td className="py-2.5 px-3 text-[#525252]">{s.programId?.name || s.sheetName}</td>
                  <td className="py-2.5 px-3 text-center font-medium text-[#1A1A1A]">{s.credits}</td>
                  <td className="py-2.5 px-3 text-center">
                    <span className="font-mono font-semibold">
                      {s.allocatedFaculty?.length || 0} / {s.capacity}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-center">
                    <Badge variant={s.status === 'AVAILABLE' ? 'available' : 'allocated'}>
                      {s.status === 'AVAILABLE' ? 'Available' : 'Allocated'}
                    </Badge>
                  </td>
                  <td className="py-2.5 px-3 text-center">
                    <button
                      onClick={() => handleOpenEdit(s)}
                      aria-label="Edit subject"
                      className="p-1 rounded-xs hover:bg-[#E7E5E4] text-[#525252] hover:text-[#1A1A1A]"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Edit Subject Modal */}
      {editingSubject && (
        <Modal
          isOpen={isModalOpen}
          onClose={() => setIsModalOpen(false)}
          title={`Edit Subject: ${editingSubject.code || editingSubject.name}`}
          subtitle="Configure maximum faculty capacity and credits"
        >
          <form onSubmit={handleSave} className="space-y-4">
            {modalError && (
              <div role="alert" className="p-3 text-xs bg-rose-50 border border-rose-300 text-rose-800 rounded-xs">
                {modalError}
              </div>
            )}

            <Input label="Course Code" value={code} onChange={(e) => setCode(e.target.value)} />

            <Input label="Course Name" value={name} onChange={(e) => setName(e.target.value)} required />

            <div className="grid grid-cols-2 gap-3">
              <Input
                label="Credits"
                type="number"
                step="0.5"
                min="0"
                value={credits}
                onChange={(e) => setCredits(e.target.value)}
                required
              />

              <Input
                label="Capacity (Max Faculty)"
                type="number"
                min="1"
                value={capacity}
                onChange={(e) => setCapacity(e.target.value)}
                required
              />
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-[#E5E5E5]">
              <Button variant="secondary" size="md" type="button" onClick={() => setIsModalOpen(false)}>
                Cancel
              </Button>
              <Button variant="primary" size="md" type="submit" isLoading={submitting}>
                Save Changes
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
};
