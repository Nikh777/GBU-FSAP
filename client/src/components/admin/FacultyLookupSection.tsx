import React, { useState, useEffect, useRef } from 'react';
import { apiClient } from '../../api/client';
import { FacultySearchResult } from '../../types';
import { Button } from '../common/Button';
import { Badge } from '../common/Badge';
import { FacultyProfileDrawer } from './FacultyProfileDrawer';
import {
  Search,
  X,
  User,
  Mail,
  Building,
  GraduationCap,
  ArrowRight,
  RefreshCw,
  Eye,
  SlidersHorizontal,
} from 'lucide-react';

interface FacultyLookupSectionProps {
  onRefreshDashboard?: () => void;
}

export const FacultyLookupSection: React.FC<FacultyLookupSectionProps> = ({ onRefreshDashboard }) => {
  const [query, setQuery] = useState('');
  const [includeDeactivated, setIncludeDeactivated] = useState(false);
  const [results, setResults] = useState<FacultySearchResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);

  // Selected faculty for Full Profile Drawer
  const [selectedFacultyId, setSelectedFacultyId] = useState<string | null>(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);

  // Debounced search
  useEffect(() => {
    const trimmed = query.trim();

    if (!trimmed) {
      setResults([]);
      setHasSearched(false);
      setIsSearching(false);
      return;
    }

    setIsSearching(true);
    const handler = setTimeout(async () => {
      try {
        const res = await apiClient.get('/admin/faculty/search', {
          params: {
            q: trimmed,
            includeDeactivated,
          },
        });
        if (res.data.success) {
          setResults(res.data.faculty);
        } else {
          setResults([]);
        }
      } catch (err) {
        console.error('[Faculty Lookup Error]:', err);
        setResults([]);
      } finally {
        setIsSearching(false);
        setHasSearched(true);
      }
    }, 300);

    return () => clearTimeout(handler);
  }, [query, includeDeactivated]);

  const handleClear = () => {
    setQuery('');
    setResults([]);
    setHasSearched(false);
  };

  const handleOpenProfile = (fid: string) => {
    setSelectedFacultyId(fid);
    setIsDrawerOpen(true);
  };

  const handleFacultyUpdated = () => {
    // Refresh search results if active query exists
    if (query.trim()) {
      apiClient
        .get('/admin/faculty/search', {
          params: { q: query.trim(), includeDeactivated },
        })
        .then((res) => {
          if (res.data.success) setResults(res.data.faculty);
        })
        .catch((err) => console.error('[Refresh Search Error]:', err));
    }
    if (onRefreshDashboard) {
      onRefreshDashboard();
    }
  };

  return (
    <div className="bg-white border border-[#E5E5E5] rounded-xs p-5 shadow-xs space-y-4">
      {/* Section Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#F0F0F0] pb-3">
        <div>
          <div className="flex items-center gap-2">
            <User className="w-4 h-4 text-gbu-maroon" />
            <h2 className="text-sm font-bold text-[#1A1A1A] uppercase tracking-wider">
              FACULTY LOOKUP
            </h2>
          </div>
          <p className="text-xs text-[#525252] mt-0.5">
            Search any faculty to view their complete profile, current allocations, academic details, and allocation history.
          </p>
        </div>

        {/* Show Deactivated Checkbox */}
        <label className="flex items-center gap-2 text-xs text-[#525252] cursor-pointer select-none self-start sm:self-auto">
          <input
            type="checkbox"
            checked={includeDeactivated}
            onChange={(e) => setIncludeDeactivated(e.target.checked)}
            className="rounded-xs border-[#D4D4D4] text-gbu-maroon focus:ring-gbu-maroon h-3.5 w-3.5"
          />
          <span>Show Deactivated</span>
        </label>
      </div>

      {/* Search Input Bar */}
      <div className="relative">
        <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#737373]">
          {isSearching ? (
            <RefreshCw className="w-4 h-4 animate-spin text-gbu-maroon" />
          ) : (
            <Search className="w-4 h-4" />
          )}
        </div>

        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search by faculty name, Faculty ID, or email..."
          className="w-full pl-10 pr-10 py-2.5 bg-stone-50 border border-[#E5E5E5] rounded-xs text-xs text-[#1A1A1A] placeholder-[#737373] focus:bg-white focus:outline-none focus:border-gbu-maroon focus:ring-1 focus:ring-gbu-maroon transition-all"
        />

        {query && (
          <button
            onClick={handleClear}
            className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-[#737373] hover:text-[#1A1A1A]"
            title="Clear search"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Search Results Area */}
      <div>
        {isSearching && results.length === 0 ? (
          <div className="py-8 text-center text-xs text-[#737373] flex items-center justify-center gap-2">
            <RefreshCw className="w-4 h-4 animate-spin text-gbu-maroon" />
            <span>Searching authoritative database...</span>
          </div>
        ) : hasSearched && results.length === 0 ? (
          <div className="py-8 text-center bg-stone-50 border border-dashed border-[#E5E5E5] rounded-xs space-y-1">
            <p className="text-xs font-semibold text-[#525252]">No faculty found matching "{query}"</p>
            <p className="text-[11px] text-[#737373]">
              Try searching by partial name (e.g. Krishna), Faculty ID (e.g. GBU-FAC-555), or official email.
            </p>
          </div>
        ) : results.length > 0 ? (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-[11px] text-[#737373] px-1">
              <span>Found {results.length} matching faculty member{results.length > 1 ? 's' : ''}:</span>
              <span>Click card to inspect complete profile</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {results.map((fac) => {
                const count = fac.currentSubjectsCount;
                const isFull = count >= 4;

                return (
                  <div
                    key={fac.id || fac._id}
                    className="p-4 bg-stone-50 border border-[#E5E5E5] rounded-xs hover:border-gbu-maroon-300 hover:shadow-xs transition-all flex flex-col justify-between space-y-3"
                  >
                    {/* Header info */}
                    <div className="space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="text-sm font-bold text-[#1A1A1A] leading-tight">
                            {fac.name}
                          </h3>
                          <span className="font-mono text-xs font-semibold text-gbu-maroon block mt-0.5">
                            {fac.facultyId}
                          </span>
                        </div>

                        <Badge
                          variant={fac.isActive ? 'available' : 'locked'}
                          className="font-mono text-[9px] px-1.5 py-0"
                        >
                          {fac.isActive ? 'ACTIVE' : 'DEACTIVATED'}
                        </Badge>
                      </div>

                      <div className="space-y-1 text-[11px] text-[#525252] pt-1">
                        <div className="flex items-center gap-1.5 text-stone-600 truncate">
                          <Mail className="w-3.5 h-3.5 shrink-0 text-[#737373]" />
                          <span className="truncate">{fac.email}</span>
                        </div>

                        <div className="flex items-center gap-1.5 text-stone-600 truncate">
                          <Building className="w-3.5 h-3.5 shrink-0 text-[#737373]" />
                          <span className="truncate">{fac.department}</span>
                        </div>

                        <div className="flex items-center gap-1.5 text-stone-600 truncate">
                          <GraduationCap className="w-3.5 h-3.5 shrink-0 text-[#737373]" />
                          <span className="truncate">{fac.designation}</span>
                        </div>
                      </div>
                    </div>

                    {/* Allocation pill and action */}
                    <div className="pt-2 border-t border-stone-200/60 flex items-center justify-between gap-2">
                      <div className="space-y-0.5">
                        <span className="text-[10px] uppercase font-bold tracking-wider text-[#737373] block">
                          Current Subjects
                        </span>
                        <span
                          className={`font-mono font-bold text-xs ${
                            isFull
                              ? 'text-amber-800'
                              : count > 0
                              ? 'text-emerald-800'
                              : 'text-stone-500'
                          }`}
                        >
                          {count} / {fac.maxAllowed || 4}
                        </span>
                      </div>

                      <Button
                        size="sm"
                        variant="primary"
                        onClick={() => handleOpenProfile(fac.id || fac._id!)}
                        className="text-xs h-8 px-3 gap-1 shadow-none"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>View Full Profile</span>
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="py-6 px-4 bg-stone-50 border border-[#E5E5E5] rounded-xs flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-full bg-gbu-maroon-50 border border-gbu-maroon-200 flex items-center justify-center text-gbu-maroon shrink-0">
                <Search className="w-4 h-4" />
              </div>
              <div>
                <p className="text-xs font-semibold text-[#1A1A1A]">
                  Fast Real-Time Academic Lookup
                </p>
                <p className="text-[11px] text-[#737373] mt-0.5">
                  Type any part of a faculty member's Name (e.g. <em>Krishna</em>), Faculty ID (e.g. <em>GBU-FAC-555</em>), or official Email above.
                </p>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Full Faculty Profile Drawer */}
      <FacultyProfileDrawer
        facultyId={selectedFacultyId}
        isOpen={isDrawerOpen}
        onClose={() => {
          setIsDrawerOpen(false);
          setSelectedFacultyId(null);
        }}
        onFacultyUpdated={handleFacultyUpdated}
      />
    </div>
  );
};
