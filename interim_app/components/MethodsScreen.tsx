import React, { useState } from 'react';
import {
  FlaskConical,
  ChevronDown,
  ChevronUp,
  Edit3,
  Check,
  RotateCcw,
  Sparkles,
  Info
} from 'lucide-react';

interface StaticContentTemplate {
  id: string;
  name: string;
  description: string;
  diffExplanation: string;
  rnaExtractionHeader: string;
  rnaExtractionContent: string;
  libraryPrepHeader: string;
  libraryPrepContent: string;
  sequencingHeader: string;
  sequencingContent: string;
  qcDescriptionHeader: string;
  qcDescriptionContent: string;
  conclusionHeader: string;
  conclusionContent: string;
}

interface MethodsScreenProps {
  selectedTemplateId: string;
  applyTemplate: (tplId: any) => void;
  staticTemplates: StaticContentTemplate[];
  rnaExtractionHeader: string;
  setRnaExtractionHeader: (s: string) => void;
  rnaExtractionMethod: string;
  setRnaExtractionMethod: (s: string) => void;
  libraryPrepHeader: string;
  setLibraryPrepHeader: (s: string) => void;
  libraryPrepMethod: string;
  setLibraryPrepMethod: (s: string) => void;
  sequencingHeader: string;
  setSequencingHeader: (s: string) => void;
  sequencingMethod: string;
  setSequencingMethod: (s: string) => void;
  qcDescriptionHeader: string;
  setQcDescriptionHeader: (s: string) => void;
  qcDescription: string;
  setQcDescription: (s: string) => void;
  conclusionHeader: string;
  setConclusionHeader: (s: string) => void;
  conclusionSection: string;
  setConclusionSection: (s: string) => void;
  showToast: (text: string, type?: 'success' | 'error' | 'info' | 'warning') => void;
}

export default function MethodsScreen({
  selectedTemplateId,
  applyTemplate,
  staticTemplates,
  rnaExtractionHeader,
  setRnaExtractionHeader,
  rnaExtractionMethod,
  setRnaExtractionMethod,
  libraryPrepHeader,
  setLibraryPrepHeader,
  libraryPrepMethod,
  setLibraryPrepMethod,
  sequencingHeader,
  setSequencingHeader,
  sequencingMethod,
  setSequencingMethod,
  qcDescriptionHeader,
  setQcDescriptionHeader,
  qcDescription,
  setQcDescription,
  conclusionHeader,
  setConclusionHeader,
  conclusionSection,
  setConclusionSection,
  showToast,
}: MethodsScreenProps) {
  const [canEdit, setCanEdit] = useState(false);
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    isolation: false,
    library: false,
    qc: false,
    sequencing: false,
    conclusion: false,
  });

  const toggleSection = (key: string) => {
    setOpenSections(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const currentTemplate = staticTemplates.find(t => t.id === selectedTemplateId) || staticTemplates[0];

  const resetToTemplateDefaults = () => {
    applyTemplate(selectedTemplateId);
    showToast('Reset method descriptions to template defaults', 'info');
  };

  return (
    <div className="w-full max-w-4xl mx-auto space-y-6">
      {/* Top Banner: Service Template Summary & Edit Toggle */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
            <FlaskConical className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-bold text-slate-800">{currentTemplate.name}</h2>
              <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-mono font-semibold uppercase">
                Active Template
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5 max-w-xl">
              Standard clinical laboratory methods and sequencer protocol descriptions automatically matched to your service.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={resetToTemplateDefaults}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-600 transition-colors shadow-2xs cursor-pointer"
            title="Reset text to default template"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setCanEdit(prev => !prev);
              showToast(canEdit ? 'Locked methods text' : 'Enabled custom editing for this report', 'info');
            }}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all shadow-xs cursor-pointer ${
              canEdit
                ? 'bg-amber-500 hover:bg-amber-600 text-white'
                : 'bg-indigo-600 hover:bg-indigo-700 text-white'
            }`}
          >
            <Edit3 className="w-3.5 h-3.5" />
            <span>{canEdit ? 'Lock Text' : 'Edit for this report only'}</span>
          </button>
        </div>
      </div>

      {/* Quick Kit Template Switcher Chips */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar text-xs">
        <span className="text-slate-400 font-semibold shrink-0 text-[11px] uppercase tracking-wider">
          Preset Kit:
        </span>
        {[
          { id: 'kapa', label: 'KAPA mRNA' },
          { id: 'bacteria', label: 'Bacteria RNA' },
          { id: 'hmr', label: 'HMR RNA' },
          { id: '16s', label: '16S V3-V4' },
          { id: 'its', label: 'ITS Fungal' },
          { id: 'wgs', label: 'WGS' },
          { id: 'wes', label: 'WES Exome' },
          { id: 'viral_wgs', label: 'Viral WGS' },
          { id: 'shotgun_metagenomics', label: 'Shotgun Metagenome' },
        ].map((kit) => (
          <button
            key={kit.id}
            type="button"
            onClick={() => applyTemplate(kit.id as any)}
            className={`px-3 py-1 rounded-lg font-medium transition-all shrink-0 cursor-pointer ${
              selectedTemplateId === kit.id
                ? 'bg-slate-800 text-white shadow-2xs font-semibold'
                : 'bg-white border border-slate-200/80 text-slate-600 hover:bg-slate-50'
            }`}
          >
            {kit.label}
          </button>
        ))}
      </div>

      {/* Collapsible Accordion Sections */}
      <div className="space-y-3">
        {/* Section 1: Extraction & QC */}
        <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden transition-all">
          <button
            type="button"
            onClick={() => toggleSection('isolation')}
            className="w-full px-5 py-4 flex items-center justify-between text-left hover:bg-slate-50/50 transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-3">
              <span className="w-6 h-6 rounded-lg bg-indigo-50 text-indigo-700 flex items-center justify-center font-bold text-xs">
                1
              </span>
              <div>
                <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wide">
                  {rnaExtractionHeader || 'Isolation and Quantitative analysis'}
                </h3>
                <span className="text-xs text-slate-400 truncate block max-w-lg mt-0.5">
                  {rnaExtractionMethod.slice(0, 75)}...
                </span>
              </div>
            </div>
            {openSections.isolation ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
          </button>

          {openSections.isolation && (
            <div className="px-5 pb-5 pt-2 border-t border-slate-100 space-y-3 bg-slate-50/30">
              {canEdit && (
                <input
                  type="text"
                  value={rnaExtractionHeader}
                  onChange={(e) => setRnaExtractionHeader(e.target.value)}
                  className="w-full bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-800 focus:outline-none focus:border-indigo-500"
                  placeholder="Section Header"
                />
              )}
              <textarea
                disabled={!canEdit}
                value={rnaExtractionMethod}
                onChange={(e) => setRnaExtractionMethod(e.target.value)}
                rows={4}
                className={`w-full border rounded-xl p-3.5 text-xs leading-relaxed focus:outline-none ${
                  canEdit
                    ? 'bg-white border-amber-300 text-slate-800 shadow-inner focus:border-amber-500'
                    : 'bg-white/60 border-slate-200 text-slate-600'
                }`}
              />
            </div>
          )}
        </div>

        {/* Section 2: Library Prep */}
        <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden transition-all">
          <button
            type="button"
            onClick={() => toggleSection('library')}
            className="w-full px-5 py-4 flex items-center justify-between text-left hover:bg-slate-50/50 transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-3">
              <span className="w-6 h-6 rounded-lg bg-indigo-50 text-indigo-700 flex items-center justify-center font-bold text-xs">
                2
              </span>
              <div>
                <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wide">
                  {libraryPrepHeader || 'Preparation of library'}
                </h3>
                <span className="text-xs text-slate-400 truncate block max-w-lg mt-0.5">
                  {libraryPrepMethod.slice(0, 75)}...
                </span>
              </div>
            </div>
            {openSections.library ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
          </button>

          {openSections.library && (
            <div className="px-5 pb-5 pt-2 border-t border-slate-100 space-y-3 bg-slate-50/30">
              {canEdit && (
                <input
                  type="text"
                  value={libraryPrepHeader}
                  onChange={(e) => setLibraryPrepHeader(e.target.value)}
                  className="w-full bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-800 focus:outline-none focus:border-indigo-500"
                  placeholder="Section Header"
                />
              )}
              <textarea
                disabled={!canEdit}
                value={libraryPrepMethod}
                onChange={(e) => setLibraryPrepMethod(e.target.value)}
                rows={4}
                className={`w-full border rounded-xl p-3.5 text-xs leading-relaxed focus:outline-none ${
                  canEdit
                    ? 'bg-white border-amber-300 text-slate-800 shadow-inner focus:border-amber-500'
                    : 'bg-white/60 border-slate-200 text-slate-600'
                }`}
              />
            </div>
          )}
        </div>

        {/* Section 3: QC on TapeStation */}
        <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden transition-all">
          <button
            type="button"
            onClick={() => toggleSection('qc')}
            className="w-full px-5 py-4 flex items-center justify-between text-left hover:bg-slate-50/50 transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-3">
              <span className="w-6 h-6 rounded-lg bg-indigo-50 text-indigo-700 flex items-center justify-center font-bold text-xs">
                3
              </span>
              <div>
                <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wide">
                  {qcDescriptionHeader || 'Quantity and quality check (QC) of library'}
                </h3>
                <span className="text-xs text-slate-400 truncate block max-w-lg mt-0.5">
                  {qcDescription.slice(0, 75)}...
                </span>
              </div>
            </div>
            {openSections.qc ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
          </button>

          {openSections.qc && (
            <div className="px-5 pb-5 pt-2 border-t border-slate-100 space-y-3 bg-slate-50/30">
              {canEdit && (
                <input
                  type="text"
                  value={qcDescriptionHeader}
                  onChange={(e) => setQcDescriptionHeader(e.target.value)}
                  className="w-full bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-800 focus:outline-none focus:border-indigo-500"
                  placeholder="Section Header"
                />
              )}
              <textarea
                disabled={!canEdit}
                value={qcDescription}
                onChange={(e) => setQcDescription(e.target.value)}
                rows={3}
                className={`w-full border rounded-xl p-3.5 text-xs leading-relaxed focus:outline-none ${
                  canEdit
                    ? 'bg-white border-amber-300 text-slate-800 shadow-inner focus:border-amber-500'
                    : 'bg-white/60 border-slate-200 text-slate-600'
                }`}
              />
            </div>
          )}
        </div>

        {/* Section 4: Cluster Generation & Sequencing (Optional) */}
        <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden transition-all">
          <button
            type="button"
            onClick={() => toggleSection('sequencing')}
            className="w-full px-5 py-4 flex items-center justify-between text-left hover:bg-slate-50/50 transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-3">
              <span className="w-6 h-6 rounded-lg bg-indigo-50 text-indigo-700 flex items-center justify-center font-bold text-xs">
                4
              </span>
              <div>
                <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wide">
                  {sequencingHeader || 'Cluster Generation and Sequencing'}
                </h3>
                <span className="text-xs text-slate-400 truncate block max-w-lg mt-0.5">
                  {sequencingMethod.slice(0, 75)}...
                </span>
              </div>
            </div>
            {openSections.sequencing ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
          </button>

          {openSections.sequencing && (
            <div className="px-5 pb-5 pt-2 border-t border-slate-100 space-y-3 bg-slate-50/30">
              {canEdit && (
                <input
                  type="text"
                  value={sequencingHeader}
                  onChange={(e) => setSequencingHeader(e.target.value)}
                  className="w-full bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-800 focus:outline-none focus:border-indigo-500"
                  placeholder="Section Header"
                />
              )}
              <textarea
                disabled={!canEdit}
                value={sequencingMethod}
                onChange={(e) => setSequencingMethod(e.target.value)}
                rows={4}
                className={`w-full border rounded-xl p-3.5 text-xs leading-relaxed focus:outline-none ${
                  canEdit
                    ? 'bg-white border-amber-300 text-slate-800 shadow-inner focus:border-amber-500'
                    : 'bg-white/60 border-slate-200 text-slate-600'
                }`}
              />
            </div>
          )}
        </div>

        {/* Section 5: Conclusions */}
        <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden transition-all">
          <button
            type="button"
            onClick={() => toggleSection('conclusion')}
            className="w-full px-5 py-4 flex items-center justify-between text-left hover:bg-slate-50/50 transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-3">
              <span className="w-6 h-6 rounded-lg bg-indigo-50 text-indigo-700 flex items-center justify-center font-bold text-xs">
                5
              </span>
              <div>
                <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wide">
                  {conclusionHeader || 'Conclusions'}
                </h3>
                <span className="text-xs text-slate-400 truncate block max-w-lg mt-0.5">
                  {conclusionSection.slice(0, 75)}...
                </span>
              </div>
            </div>
            {openSections.conclusion ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
          </button>

          {openSections.conclusion && (
            <div className="px-5 pb-5 pt-2 border-t border-slate-100 space-y-3 bg-slate-50/30">
              {canEdit && (
                <input
                  type="text"
                  value={conclusionHeader}
                  onChange={(e) => setConclusionHeader(e.target.value)}
                  className="w-full bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-800 focus:outline-none focus:border-indigo-500"
                  placeholder="Section Header"
                />
              )}
              <textarea
                disabled={!canEdit}
                value={conclusionSection}
                onChange={(e) => setConclusionSection(e.target.value)}
                rows={4}
                className={`w-full border rounded-xl p-3.5 text-xs leading-relaxed focus:outline-none ${
                  canEdit
                    ? 'bg-white border-amber-300 text-slate-800 shadow-inner focus:border-amber-500'
                    : 'bg-white/60 border-slate-200 text-slate-600'
                }`}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

