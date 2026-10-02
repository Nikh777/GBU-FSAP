import React, { useState } from 'react';
import { apiClient } from '../../api/client';
import { Button } from '../../components/common/Button';
import { Badge } from '../../components/common/Badge';
import { FileSpreadsheet, Upload, Download, CheckCircle2, AlertCircle, RefreshCw } from 'lucide-react';

export const ExcelImportExportPage: React.FC = () => {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewData, setPreviewData] = useState<any>(null);
  const [isValidating, setIsValidating] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [importResult, setImportResult] = useState<any>(null);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] || null;
    setSelectedFile(file);
    setPreviewData(null);
    setImportResult(null);
    setFeedbackError(null);
  };

  const handlePreview = async () => {
    if (!selectedFile) return;

    setIsValidating(true);
    setFeedbackError(null);

    const formData = new FormData();
    formData.append('file', selectedFile);

    try {
      const res = await apiClient.post('/excel/preview-import', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      if (res.data.success) {
        setPreviewData(res.data.preview);
      }
    } catch (err: any) {
      setFeedbackError(err.response?.data?.message || 'Failed to parse Excel file.');
    } finally {
      setIsValidating(false);
    }
  };

  const handleConfirmImport = async () => {
    if (!selectedFile) return;

    setIsImporting(true);
    setFeedbackError(null);

    const formData = new FormData();
    formData.append('file', selectedFile);

    try {
      const res = await apiClient.post('/excel/confirm-import', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      if (res.data.success) {
        setImportResult(res.data.stats);
        setPreviewData(null);
      }
    } catch (err: any) {
      setFeedbackError(err.response?.data?.message || 'Failed to commit Excel import.');
    } finally {
      setIsImporting(false);
    }
  };

  const handleDownload = async () => {
    try {
      const res = await apiClient.get('/excel/export-final', {
        responseType: 'blob',
      });
      const blob = new Blob([res.data], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'GBU-FSAP-Final-Subject-Allocation.xlsx';
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } catch {
      const token = localStorage.getItem('gbu_auth_token');
      if (token) {
        window.open(`/api/excel/export-final?token=${token}`, '_blank');
      } else {
        window.open('/api/excel/export-final', '_blank');
      }
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-xl sm:text-2xl font-editorial font-bold text-[#1A1A1A]">
          Institutional Excel Centre
        </h1>
        <p className="text-xs text-[#525252] mt-0.5">
          Import academic structures from <code className="font-mono text-gbu-maroon">subject_allocation.xlsx</code> or download the populated final allocation report.
        </p>
      </div>

      {feedbackError && (
        <div role="alert" className="p-3 bg-rose-50 border border-rose-300 text-rose-900 text-xs rounded-xs">
          {feedbackError}
        </div>
      )}

      {importResult && (
        <div className="p-4 bg-emerald-50 border border-emerald-300 rounded-xs text-xs text-emerald-900 space-y-2">
          <div className="flex items-center gap-2 font-bold text-sm">
            <CheckCircle2 className="w-5 h-5 text-emerald-700" />
            <span>Excel Import Successfully Committed to Database!</span>
          </div>
          <ul className="list-disc pl-5 space-y-1">
            <li>Programmes Created / Updated: {importResult.programsCreated}</li>
            <li>Semesters / Sections Configured: {importResult.semestersCreated}</li>
            <li>Subjects Created: {importResult.subjectsCreated}</li>
            <li>Subjects Updated: {importResult.subjectsUpdated}</li>
          </ul>
        </div>
      )}

      {/* Two Panes: Import and Export */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Export Pane */}
        <div className="bg-white border border-[#E5E5E5] p-5 rounded-xs shadow-xs space-y-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <Download className="w-4 h-4 text-gbu-maroon" />
              <h2 className="text-sm font-bold text-[#1A1A1A]">Export Final Allocation Report</h2>
            </div>
            <p className="text-xs text-[#525252] leading-relaxed">
              Generates an Excel workbook directly populating the actual institutional <code className="font-mono text-gbu-maroon">subject_allocation.xlsx</code> template with faculty names, phone numbers, and email IDs.
            </p>
            <div className="mt-4 p-3 bg-[#FAFAF9] border border-[#E5E5E5] rounded-xs text-[11px] text-[#737373] space-y-1">
              <span>&bull; Preserves all 8 worksheets (Instructions, B.Tech-CSE, M.Tech, etc.)</span>
              <br />
              <span>&bull; Preserves merged cells, header spacing, and institutional styling</span>
            </div>
          </div>

          <div className="pt-4 border-t border-[#E5E5E5]">
            <Button variant="primary" size="md" onClick={handleDownload} className="w-full gap-2">
              <FileSpreadsheet className="w-4 h-4" />
              <span>Download Populated Excel</span>
            </Button>
          </div>
        </div>

        {/* Import Pane */}
        <div className="bg-white border border-[#E5E5E5] p-5 rounded-xs shadow-xs space-y-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <Upload className="w-4 h-4 text-gbu-maroon" />
              <h2 className="text-sm font-bold text-[#1A1A1A]">Import Academic Workbook</h2>
            </div>
            <p className="text-xs text-[#525252] leading-relaxed">
              Upload a new or updated version of <code className="font-mono text-gbu-maroon">subject_allocation.xlsx</code>. The system parses all programmes, semesters, and subjects with verification.
            </p>

            <div className="mt-4">
              <label className="block text-xs font-semibold text-[#1A1A1A] mb-1.5 uppercase">
                Select Excel File (.xlsx)
              </label>
              <input
                type="file"
                accept=".xlsx, .xls"
                onChange={handleFileChange}
                className="block w-full text-xs text-[#525252] file:mr-3 file:py-1.5 file:px-3 file:rounded-xs file:border file:border-[#E5E5E5] file:text-xs file:font-semibold file:bg-[#FAFAF9] hover:file:bg-[#E7E5E4]"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-[#E5E5E5]">
            <Button
              variant="secondary"
              size="md"
              disabled={!selectedFile || isValidating}
              isLoading={isValidating}
              onClick={handlePreview}
              className="w-full"
            >
              Parse & Validate Workbook
            </Button>
          </div>
        </div>
      </div>

      {/* Validation Preview Report */}
      {previewData && (
        <div className="bg-white border border-[#E5E5E5] p-5 rounded-xs shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-[#F0F0F0] pb-3">
            <div>
              <h3 className="text-sm font-bold text-[#1A1A1A]">Workbook Validation Report</h3>
              <p className="text-xs text-[#737373]">
                Parsed {previewData.totalSheets} worksheets &bull; Found {previewData.subjectsCount} academic subjects
              </p>
            </div>
            <Badge variant="available">VALIDATION PASSED</Badge>
          </div>

          {/* Sheet Breakdown */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
            {previewData.sheets.map((s: any) => (
              <div key={s.sheetName} className="p-2.5 bg-[#FAFAF9] border border-[#E5E5E5] rounded-xs space-y-0.5">
                <span className="font-semibold text-[#1A1A1A] truncate block">{s.sheetName}</span>
                <span className="text-[11px] text-[#737373] block">
                  {s.type === 'INSTRUCTIONS' ? 'Guidelines Sheet' : `${s.subjectCount} Subjects`}
                </span>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-[#E5E5E5]">
            <span className="text-xs text-[#525252]">
              Ready to import into MongoDB without manual terminal commands.
            </span>
            <Button
              variant="primary"
              size="md"
              isLoading={isImporting}
              onClick={handleConfirmImport}
              className="gap-2"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Confirm & Commit to Database</span>
            </Button>
          </div>
        </div>
      )}
    </div>
  );
};
