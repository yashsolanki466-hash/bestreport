import React, { useState, useRef } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Image as ImageIcon,
  List,
  Plus,
  Table2,
  Trash2,
  Upload,
  Wand2,
  Eye,
  FileSpreadsheet
} from 'lucide-react';

export interface TapeStationImage {
  sample_id: string;
  src: string;
}

interface AttentionItem {
  id: string;
  type: 'lane' | 'qubit_conc' | 'qubit_qc' | 'gel_image';
  title: string;
  detail: string;
  targetId: string;
}

interface ReviewScreenProps {
  initialTab?: 'lanes' | 'samples' | 'qc';
  laneRows: string[][];
  setLaneRows: React.Dispatch<React.SetStateAction<string[][]>>;
  qubitHeaders: string[];
  qubitRows: string[][];
  setQubitRows: React.Dispatch<React.SetStateAction<string[][]>>;
  selectedGelImage: string;
  setSelectedGelImage: (s: string) => void;
  selectedGelImage2: string;
  setSelectedGelImage2: (s: string) => void;
  tapestationImages: TapeStationImage[];
  setTapestationImages: React.Dispatch<React.SetStateAction<TapeStationImage[]>>;
  scanResult: any;
  isWebMode: boolean;
  generateLivePreviewHtml: () => string;
  showToast: (text: string, type?: 'success' | 'error' | 'info' | 'warning') => void;
  getDiscoveredSampleOptions: () => Array<{ value: string; label: string }>;
  setShowPasteModal?: (show: boolean) => void;
}

export default function ReviewScreen({
  initialTab = 'lanes',
  laneRows,
  setLaneRows,
  qubitHeaders,
  qubitRows,
  setQubitRows,
  selectedGelImage,
  setSelectedGelImage,
  selectedGelImage2,
  setSelectedGelImage2,
  tapestationImages,
  setTapestationImages,
  scanResult,
  isWebMode,
  generateLivePreviewHtml,
  showToast,
  getDiscoveredSampleOptions,
  setShowPasteModal,
}: ReviewScreenProps) {
  const [activeSection, setActiveSection] = useState<'all' | 'lanes' | 'samples' | 'qc'>(initialTab);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);

  // Scan attention items
  const attentionItems: AttentionItem[] = [];

  // Check unmapped lanes
  laneRows.forEach((row, idx) => {
    const laneName = row[0] || `Lane ${idx + 1}`;
    const sample = (row[1] || '').trim();
    if (!sample || sample.toUpperCase() === 'N/A' || sample === 'Unassigned') {
      attentionItems.push({
        id: `lane-${idx}`,
        type: 'lane',
        title: `Unmapped Lane: ${laneName}`,
        detail: 'Sample name is not assigned to this lane.',
        targetId: `lane-row-${idx}`,
      });
    }
  });

  // Check qubit missing conc or failed QC
  qubitRows.forEach((row, idx) => {
    const sampleName = row[0] || `Sample ${idx + 1}`;
    const conc = (row[1] || '').trim();
    const remarks = (row[4] || '').toUpperCase();

    if (!conc || isNaN(parseFloat(conc))) {
      attentionItems.push({
        id: `qubit-conc-${idx}`,
        type: 'qubit_conc',
        title: `Missing Concentration: ${sampleName}`,
        detail: 'Sample has blank or non-numeric concentration.',
        targetId: `qubit-row-${idx}`,
      });
    } else if (remarks.includes('FAIL')) {
      attentionItems.push({
        id: `qubit-qc-${idx}`,
        type: 'qubit_qc',
        title: `QC Failed: ${sampleName}`,
        detail: `Sample remarks indicate QC failure (${row[4] || 'FAIL'}).`,
        targetId: `qubit-row-${idx}`,
      });
    }
  });

  // Check gel image
  if (!selectedGelImage || selectedGelImage.trim() === '') {
    attentionItems.push({
      id: 'gel-missing',
      type: 'gel_image',
      title: 'Missing Gel Electrophoresis Image',
      detail: 'No primary agarose gel image has been selected or uploaded.',
      targetId: 'gel-image-container',
    });
  }

  const jumpToItem = (targetId: string) => {
    setHighlightedId(targetId);
    const el = document.getElementById(targetId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      // If it has an input, focus it
      const input = el.querySelector('input, select');
      if (input && 'focus' in input) {
        (input as HTMLElement).focus();
      }
    }
    setTimeout(() => setHighlightedId(null), 3000);
  };

  const autoMapLanesFromQubit = () => {
    if (qubitRows.length === 0) {
      showToast('No Qubit sample rows available to auto-map', 'warning');
      return;
    }
    const sampleNames = qubitRows.map(r => r[0]).filter(Boolean);
    const newLanes: string[][] = [
      ['L', 'DNA Ladder'],
      ...sampleNames.map((s, idx) => [`${idx + 1}`, s]),
      ['NC', 'Negative Control']
    ];
    setLaneRows(newLanes);
    showToast(`Auto-mapped ${sampleNames.length} samples to lanes with controls!`, 'success');
  };

  return (
    <div className="w-full space-y-6">
      {/* 1. TOP ATTENTION / CONFIRMATION BANNER */}
      {attentionItems.length > 0 ? (
        <div
          className="rounded-2xl p-5 border shadow-sm transition-all"
          style={{
            backgroundColor: 'rgba(251, 191, 36, 0.08)',
            borderColor: 'var(--sidebarWarn)',
          }}
        >
          <div className="flex items-start gap-3">
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
              style={{ backgroundColor: 'rgba(251, 191, 36, 0.18)', color: 'var(--sidebarWarn)' }}
            >
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-800 tracking-tight">
                  Needs attention ({attentionItems.length})
                </h3>
                <span className="text-xs text-amber-700 font-medium">Click any item to fix</span>
              </div>
              <p className="text-xs text-slate-600 mt-0.5">
                Review and resolve the items below to ensure your interim report compiles with complete laboratory metrics.
              </p>

              {/* Attention List */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 mt-3.5">
                {attentionItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => jumpToItem(item.targetId)}
                    className="flex flex-col text-left p-2.5 rounded-xl bg-white/80 hover:bg-white border border-amber-200/80 hover:border-amber-400 shadow-2xs hover:shadow-xs transition-all cursor-pointer group"
                  >
                    <span className="text-xs font-semibold text-slate-800 group-hover:text-amber-800 truncate flex items-center justify-between">
                      <span>{item.title}</span>
                      <span className="text-[10px] text-amber-600 font-mono font-bold">Fix →</span>
                    </span>
                    <span className="text-[11px] text-slate-500 truncate mt-0.5">{item.detail}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl p-5 bg-emerald-50/70 border border-emerald-200/80 shadow-xs flex items-center gap-3.5">
          <div className="w-9 h-9 rounded-xl bg-emerald-500 text-white flex items-center justify-center shrink-0 shadow-2xs">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <div className="flex-1">
            <h3 className="text-sm font-bold text-emerald-950">All checks passed!</h3>
            <p className="text-xs text-emerald-800 mt-0.5">
              Everything matched: all lanes are linked, concentrations are valid, and quality control media are ready for export.
            </p>
          </div>
          <span className="px-3 py-1 bg-emerald-100 text-emerald-800 rounded-full text-xs font-semibold">
            Ready to Export
          </span>
        </div>
      )}

      {/* 2. SPLIT-PANE: INPUTS LEFT, LIVE PREVIEW RIGHT */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN: Combined Review Sections */}
        <div className="xl:col-span-7 space-y-6">
          {/* Quick Sub-navigation Pills */}
          <div className="flex items-center gap-2 p-1.5 bg-slate-100 rounded-xl border border-slate-200/70">
            <button
              type="button"
              onClick={() => setActiveSection('all')}
              className={`flex-1 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer ${activeSection === 'all'
                ? 'bg-white text-slate-800 shadow-xs'
                : 'text-slate-500 hover:text-slate-800'
                }`}
            >
              All Sections
            </button>
            <button
              type="button"
              onClick={() => setActiveSection('lanes')}
              className={`flex-1 py-1.5 text-xs font-semibold rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${activeSection === 'lanes'
                ? 'bg-white text-slate-800 shadow-xs'
                : 'text-slate-500 hover:text-slate-800'
                }`}
            >
              <List className="w-3.5 h-3.5 text-blue-600" />
              <span>Lanes ({laneRows.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveSection('samples')}
              className={`flex-1 py-1.5 text-xs font-semibold rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${activeSection === 'samples'
                ? 'bg-white text-slate-800 shadow-xs'
                : 'text-slate-500 hover:text-slate-800'
                }`}
            >
              <Table2 className="w-3.5 h-3.5 text-teal-600" />
              <span>Qubit ({qubitRows.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveSection('qc')}
              className={`flex-1 py-1.5 text-xs font-semibold rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${activeSection === 'qc'
                ? 'bg-white text-slate-800 shadow-xs'
                : 'text-slate-500 hover:text-slate-800'
                }`}
            >
              <ImageIcon className="w-3.5 h-3.5 text-indigo-600" />
              <span>QC Media ({tapestationImages.length + (selectedGelImage ? 1 : 0)})</span>
            </button>
          </div>

          {/* SECTION A: LANES MATCHING */}
          {(activeSection === 'all' || activeSection === 'lanes') && (
            <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                    <List className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-800">Match Lanes</h3>
                    <p className="text-xs text-slate-500">Link gel electrophoresis lane IDs to sample identities.</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={autoMapLanesFromQubit}
                    className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-700 transition-colors shadow-2xs cursor-pointer"
                    title="Auto-assign lanes from Qubit rows"
                  >
                    <Wand2 className="w-3.5 h-3.5 text-blue-600" />
                    <span>Auto-map</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setLaneRows(prev => [...prev, [`${prev.length + 1}`, '']])}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-primary hover:bg-secondary text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Lane</span>
                  </button>
                </div>
              </div>

              {/* Lanes Table */}
              <div className="overflow-x-auto max-h-72 border border-slate-100 rounded-xl">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600 font-semibold uppercase text-[10px] tracking-wider sticky top-0 z-1">
                    <tr>
                      <th className="py-2.5 px-3 w-28">Lane ID</th>
                      <th className="py-2.5 px-3">Sample Identity</th>
                      <th className="py-2.5 px-3 w-14 text-center">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {laneRows.map((row, idx) => {
                      const isRowHighlighted = highlightedId === `lane-row-${idx}`;
                      const isUnmapped = !row[1] || row[1].trim() === '' || row[1] === 'Unassigned';
                      return (
                        <tr
                          key={idx}
                          id={`lane-row-${idx}`}
                          className={`transition-colors ${isRowHighlighted
                            ? 'bg-amber-100 ring-2 ring-amber-400'
                            : isUnmapped
                              ? 'bg-amber-50/40 hover:bg-amber-50/80'
                              : 'hover:bg-slate-50/60'
                            }`}
                        >
                          <td className="p-2">
                            <input
                              type="text"
                              value={row[0] || ''}
                              onChange={(e) => {
                                const updated = [...laneRows];
                                updated[idx] = [e.target.value, row[1] || ''];
                                setLaneRows(updated);
                              }}
                              className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 font-mono font-semibold text-slate-800 text-xs focus:bg-white focus:outline-none focus:border-blue-600"
                              placeholder="e.g. 1"
                            />
                          </td>
                          <td className="p-2">
                            <input
                              type="text"
                              value={row[1] || ''}
                              onChange={(e) => {
                                const updated = [...laneRows];
                                updated[idx] = [row[0] || '', e.target.value];
                                setLaneRows(updated);
                              }}
                              className={`w-full bg-slate-50 border rounded-lg px-2.5 py-1.5 text-xs focus:bg-white focus:outline-none ${isUnmapped
                                ? 'border-amber-300 text-amber-900 focus:border-amber-500'
                                : 'border-slate-200 text-slate-800 focus:border-blue-600'
                                }`}
                              placeholder="Enter sample name or select..."
                              list="discovered-samples"
                            />
                          </td>
                          <td className="p-2 text-center">
                            <button
                              type="button"
                              onClick={() => setLaneRows(prev => prev.filter((_, i) => i !== idx))}
                              className="p-1 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                              title="Delete lane"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* SECTION B: SAMPLE CONCENTRATIONS (QUBIT) */}
          {(activeSection === 'all' || activeSection === 'samples') && (
            <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-teal-50 text-teal-600 flex items-center justify-center">
                    <Table2 className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-800">Concentrations & Yield</h3>
                    <p className="text-xs text-slate-500">Qubit fluorometry concentration, volume, and total yield.</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {setShowPasteModal && (
                    <button
                      type="button"
                      onClick={() => setShowPasteModal(true)}
                      className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-700 transition-colors shadow-2xs cursor-pointer"
                      title="Paste rows from Excel"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5 text-teal-600" />
                      <span>Paste Excel</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setQubitRows(prev => [...prev, [`Sample-${prev.length + 1}`, '', '20', '', 'QC PASS']])}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Sample</span>
                  </button>
                </div>
              </div>

              {/* Qubit Table */}
              <div className="overflow-x-auto max-h-72 border border-slate-100 rounded-xl">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600 font-semibold uppercase text-[10px] tracking-wider sticky top-0 z-1">
                    <tr>
                      <th className="py-2.5 px-3">Sample ID</th>
                      <th className="py-2.5 px-3 w-28">Conc (ng/µl)</th>
                      <th className="py-2.5 px-3 w-20">Vol (µl)</th>
                      <th className="py-2.5 px-3 w-20">Yield (µg)</th>
                      <th className="py-2.5 px-3 w-28">QC Remarks</th>
                      <th className="py-2.5 px-3 w-12 text-center">Del</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {qubitRows.map((row, idx) => {
                      const isRowHighlighted = highlightedId === `qubit-row-${idx}`;
                      const isMissingConc = !row[1] || row[1].trim() === '' || isNaN(parseFloat(row[1]));
                      const isFail = (row[4] || '').toUpperCase().includes('FAIL');
                      return (
                        <tr
                          key={idx}
                          id={`qubit-row-${idx}`}
                          className={`transition-colors ${isRowHighlighted
                            ? 'bg-amber-100 ring-2 ring-amber-400'
                            : isFail
                              ? 'bg-rose-50/50 hover:bg-rose-50'
                              : isMissingConc
                                ? 'bg-amber-50/40 hover:bg-amber-50'
                                : 'hover:bg-slate-50/60'
                            }`}
                        >
                          <td className="p-2">
                            <input
                              type="text"
                              value={row[0] || ''}
                              onChange={(e) => {
                                const updated = [...qubitRows];
                                updated[idx][0] = e.target.value;
                                setQubitRows(updated);
                              }}
                              className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 font-mono text-xs text-slate-800 focus:bg-white focus:outline-none focus:border-teal-500 font-medium"
                              placeholder="Sample ID"
                            />
                          </td>
                          <td className="p-2">
                            <input
                              type="text"
                              value={row[1] || ''}
                              onChange={(e) => {
                                const val = e.target.value;
                                const updated = [...qubitRows];
                                updated[idx][1] = val;
                                // Auto-calculate yield = (conc * vol) / 1000
                                const vol = parseFloat(updated[idx][2]) || 0;
                                const conc = parseFloat(val) || 0;
                                if (conc && vol) {
                                  updated[idx][3] = ((conc * vol) / 1000).toFixed(2);
                                }
                                setQubitRows(updated);
                              }}
                              className={`w-full bg-slate-50 border rounded-lg px-2 py-1.5 font-mono text-xs text-slate-800 focus:bg-white focus:outline-none ${isMissingConc ? 'border-amber-400 bg-amber-50' : 'border-slate-200 focus:border-teal-500'
                                }`}
                              placeholder="0.00"
                            />
                          </td>
                          <td className="p-2">
                            <input
                              type="text"
                              value={row[2] || ''}
                              onChange={(e) => {
                                const val = e.target.value;
                                const updated = [...qubitRows];
                                updated[idx][2] = val;
                                const conc = parseFloat(updated[idx][1]) || 0;
                                const vol = parseFloat(val) || 0;
                                if (conc && vol) {
                                  updated[idx][3] = ((conc * vol) / 1000).toFixed(2);
                                }
                                setQubitRows(updated);
                              }}
                              className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5 font-mono text-xs text-slate-800 focus:bg-white focus:outline-none focus:border-teal-500"
                              placeholder="20"
                            />
                          </td>
                          <td className="p-2">
                            <input
                              type="text"
                              value={row[3] || ''}
                              onChange={(e) => {
                                const updated = [...qubitRows];
                                updated[idx][3] = e.target.value;
                                setQubitRows(updated);
                              }}
                              className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5 font-mono text-xs text-slate-800 focus:bg-white focus:outline-none"
                              placeholder="Yield"
                            />
                          </td>
                          <td className="p-2">
                            <select
                              value={row[4] || 'QC PASS'}
                              onChange={(e) => {
                                const updated = [...qubitRows];
                                updated[idx][4] = e.target.value;
                                setQubitRows(updated);
                              }}
                              className={`w-full border rounded-lg px-2 py-1.5 text-xs font-semibold focus:outline-none ${isFail
                                ? 'bg-rose-50 border-rose-300 text-rose-700'
                                : 'bg-emerald-50 border-emerald-300 text-emerald-800'
                                }`}
                            >
                              <option value="QC PASS">QC PASS</option>
                              <option value="QC FAIL">QC FAIL</option>
                              <option value="QC WARN">QC WARN</option>
                            </select>
                          </td>
                          <td className="p-2 text-center">
                            <button
                              type="button"
                              onClick={() => setQubitRows(prev => prev.filter((_, i) => i !== idx))}
                              className="p-1 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                              title="Delete sample"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* SECTION C: QC IMAGES */}
          {(activeSection === 'all' || activeSection === 'qc') && (
            <div id="gel-image-container" className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-5">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
                    <ImageIcon className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-800">Quality Control Images</h3>
                    <p className="text-xs text-slate-500">Agarose gel photographs and TapeStation size profiles.</p>
                  </div>
                </div>
              </div>

              {/* Gel Image Selection */}
              <div className="space-y-3">
                <label className="text-xs font-semibold text-slate-700 block">
                  Agarose Gel Image (Primary)
                </label>
                <div className="flex items-center gap-3">
                  <select
                    value={selectedGelImage}
                    onChange={(e) => setSelectedGelImage(e.target.value)}
                    className="flex-1 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-mono text-slate-800 focus:bg-white focus:outline-none focus:border-indigo-500 truncate"
                  >
                    <option value="">-- Select Gel Image --</option>
                    {(scanResult?.imageFiles || []).map((img: string) => (
                      <option key={img} value={img}>{img.split(/[\\/]/).pop()}</option>
                    ))}
                  </select>

                  {isWebMode && (
                    <label className="bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 transition-colors flex items-center gap-1.5 cursor-pointer shadow-2xs">
                      <Upload className="w-3.5 h-3.5 text-indigo-600" />
                      <span>Upload</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) {
                            const reader = new FileReader();
                            reader.onload = (ev) => setSelectedGelImage(ev.target?.result as string);
                            reader.readAsDataURL(file);
                          }
                        }}
                      />
                    </label>
                  )}
                </div>

                {selectedGelImage && (
                  <div className="p-3 bg-slate-50 rounded-xl border border-slate-100 flex items-center gap-3">
                    <img
                      src={selectedGelImage}
                      alt="Gel Preview"
                      className="h-14 w-auto rounded-lg object-contain bg-black/90 p-1 border border-slate-200"
                    />
                    <div className="text-xs">
                      <span className="font-semibold text-slate-700 block truncate max-w-md">
                        {selectedGelImage.startsWith('data:') ? 'Custom Uploaded Gel Image' : selectedGelImage.split(/[\\/]/).pop()}
                      </span>
                      <span className="text-[11px] text-slate-400">Attached to Section 4 (Agarose Gel Analysis)</span>
                    </div>
                  </div>
                )}
              </div>

              {/* TapeStation Profiles */}
              <div className="pt-3 border-t border-slate-100 space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-700">
                    TapeStation Electropherograms ({tapestationImages.length})
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      const options = getDiscoveredSampleOptions();
                      if (options.length > 0) {
                        setTapestationImages(options.map((opt, i) => ({
                          sample_id: opt.value,
                          src: scanResult?.imageFiles?.[i] || ''
                        })));
                        showToast('Auto-filled TapeStation slots from samples!', 'success');
                      }
                    }}
                    className="text-xs text-indigo-600 hover:text-indigo-800 font-semibold cursor-pointer"
                  >
                    Auto-fill from samples
                  </button>
                </div>

                <div className="space-y-2 max-h-56 overflow-y-auto">
                  {tapestationImages.map((ts, idx) => (
                    <div key={idx} className="flex items-center gap-2 p-2 rounded-xl border border-slate-100 bg-slate-50/60">
                      <input
                        type="text"
                        value={ts.sample_id}
                        onChange={(e) => {
                          const updated = [...tapestationImages];
                          updated[idx].sample_id = e.target.value;
                          setTapestationImages(updated);
                        }}
                        className="w-32 bg-white border border-slate-200 rounded-lg px-2.5 py-1 text-xs font-mono text-slate-800 font-medium"
                        placeholder="Caption"
                      />
                      <select
                        value={ts.src}
                        onChange={(e) => {
                          const updated = [...tapestationImages];
                          updated[idx].src = e.target.value;
                          setTapestationImages(updated);
                        }}
                        className="flex-1 bg-white border border-slate-200 rounded-lg px-2.5 py-1 text-xs text-slate-700 truncate"
                      >
                        <option value="">-- No Tape Image --</option>
                        {(scanResult?.imageFiles || []).map((img: string) => (
                          <option key={img} value={img}>{img.split(/[\\/]/).pop()}</option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => setTapestationImages(prev => prev.filter((_, i) => i !== idx))}
                        className="p-1 text-slate-400 hover:text-red-600 rounded"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() => setTapestationImages(prev => [...prev, { sample_id: '', src: '' }])}
                    className="w-full py-2 border border-dashed border-slate-200 rounded-xl text-xs text-slate-500 hover:text-slate-800 hover:border-slate-300 font-medium cursor-pointer"
                  >
                    + Add TapeStation Image Slot
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* RIGHT COLUMN: Live Report Preview */}
        <div className="xl:col-span-5 sticky top-4">
          <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden flex flex-col h-[820px]">
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between bg-slate-50/80">
              <div className="flex items-center gap-2">
                <Eye className="w-4 h-4 text-blue-600" />
                <span className="text-xs font-bold text-slate-800 tracking-tight">Live Report Preview</span>
              </div>
              <span className="text-[11px] font-mono text-slate-400">Updates in real-time</span>
            </div>
            <iframe
              title="Live Interim Report Preview"
              srcDoc={generateLivePreviewHtml()}
              className="w-full flex-1 border-none bg-white"
            />
          </div>
        </div>
      </div>

      {/* Datalist for discovered samples */}
      <datalist id="discovered-samples">
        {getDiscoveredSampleOptions().map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </datalist>
    </div>
  );
}

