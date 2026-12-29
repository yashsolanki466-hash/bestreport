import React, { useState, useEffect, useRef } from 'react';
import {
  FileText,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  Upload,
  Download,
  Printer,
  ChevronRight,
  ChevronLeft,
  ArrowRight,
  Eye,
  Edit3,
  RotateCcw,
  Sparkles,
  Loader2,
  Table as TableIcon,
  FlaskConical,
  Image as ImageIcon,
  Check,
  X,
  FileSpreadsheet,
  Plus,
  Trash2
} from 'lucide-react';
import { QCReport, QCSampleRow, QCVerdict, QCConcentrationFlag } from '../../src/types/qcReport.js';
import {
  calculateYield,
  generateExtractionMethodText,
  generateQuantMethodBullets,
  generateConclusionBullets,
  generateNoteText,
  normalizePIName,
  formatQCDate
} from '../../src/qcRulesEngine.js';
import { checkQCConsistency } from '../../src/qcConsistencyChecker.js';
import { parseQubitCsv, parseSampleListPaste, mergeSamplesWithQubit } from '../../src/qcIntakeParser.js';

interface QCReportBuilderProps {
  onBackToHome: () => void;
  showToast: (text: string, type?: 'success' | 'error' | 'info' | 'warning') => void;
  defaultProjectId?: string;
  defaultClientName?: string;
}

export default function QCReportBuilder({
  onBackToHome,
  showToast,
  defaultProjectId = '',
  defaultClientName = ''
}: QCReportBuilderProps) {
  // Navigation: 4 screens (Start -> Qubit & Samples -> Review -> Export)
  const [currentStep, setCurrentStep] = useState<'start' | 'qubit' | 'review' | 'export'>('start');

  // Metadata State
  const [ngsId, setNgsId] = useState(defaultProjectId || '260155');
  const [reportDate, setReportDate] = useState(() => {
    const today = new Date();
    return `${String(today.getDate()).padStart(2, '0')}/${String(today.getMonth() + 1).padStart(2, '0')}/${today.getFullYear()}`;
  });
  const [piName, setPiName] = useState(defaultClientName || 'Dr. Sudharson Narayanan');
  const [sampleType, setSampleType] = useState('PELLETED Cell');
  const [totalSamplesInput, setTotalSamplesInput] = useState('');
  const [projectTitle, setProjectTitle] = useState('Whole Genome Sequencing & Analysis on Illumina Platforms');
  const [analyte, setAnalyte] = useState<'DNA' | 'RNA'>('DNA');

  // Extraction & Methods State
  const [extractionMode, setExtractionMode] = useState<'extracted' | 'received'>('extracted');
  const [extractionMethod, setExtractionMethod] = useState('CTAB extraction method');
  const [attempts, setAttempts] = useState(1);
  const [ladder, setLadder] = useState('100 BP Ladder');
  const [agarosePercent, setAgarosePercent] = useState(1.0);
  const [gelImages, setGelImages] = useState<Array<{
    id: string;
    file: string;
    caption: string;
    laneHeaders: [string, string];
    laneRows: Array<{ laneId: string; sampleName: string }>;
  }>>([
    {
      id: 'gel1',
      file: '',
      caption: 'Figure 01. QC on 1.0 % agarose gel',
      laneHeaders: ['Sr no', 'Sample name'],
      laneRows: []
    }
  ]);
  const [pasteGelIdx, setPasteGelIdx] = useState<number | null>(null);
  const [pasteGelText, setPasteGelText] = useState('');

  // Samples State
  const [samples, setSamples] = useState<QCSampleRow[]>([
    {
      sn: 1,
      laneId: '1',
      sampleId: 'LP1',
      poolId: null,
      concentration: 7.8,
      volume: 60,
      verdict: 'PASS',
      remarks: 'QC PASS'
    }
  ]);
  const [selectedSampleIndex, setSelectedSampleIndex] = useState(0);

  // Optional Feature Toggles
  const [hasPoolId, setHasPoolId] = useState(false);
  const [hasIdentification, setHasIdentification] = useState(false);
  const [primer, setPrimer] = useState('16s universal primers');
  const [organism, setOrganism] = useState('Lactococcus garvieae');
  const [nanodropIncluded, setNanodropIncluded] = useState(false);
  const [showRemarksColumn, setShowRemarksColumn] = useState(true);

  // Manual Overrides State
  const [isEditingConclusion, setIsEditingConclusion] = useState(false);
  const [customConclusionText, setCustomConclusionText] = useState('');
  const [isEditingNote, setIsEditingNote] = useState(false);
  const [customNoteText, setCustomNoteText] = useState('');
  const [showOptionalNote, setShowOptionalNote] = useState<boolean | null>(null);

  // Paste / Drop Modal States
  const [showPasteModal, setShowPasteModal] = useState(false);
  const [pastedText, setPastedText] = useState('');

  // Generating & Export States
  const [isGenerating, setIsGenerating] = useState(false);
  const [generatingFormat, setGeneratingFormat] = useState<string | null>(null);
  const [downloadableFiles, setDownloadableFiles] = useState<Array<{ name: string; url: string; size: number }>>([]);

  // Auto-switch default method when analyte toggles
  const handleAnalyteChange = (newAnalyte: 'DNA' | 'RNA') => {
    setAnalyte(newAnalyte);
    if (newAnalyte === 'DNA') {
      if (extractionMethod.includes('TRIzol')) setExtractionMethod('CTAB extraction method');
      if (ladder === 'None') setLadder('100 BP Ladder');
      if (sampleType === 'Tissue' || sampleType === 'Fish Tissue') setSampleType('PELLETED Cell');
    } else {
      if (extractionMethod.includes('CTAB')) setExtractionMethod('TRIzol extraction method');
      if (sampleType === 'PELLETED Cell') setSampleType('Tissue');
    }
  };

  // Keyboard shortcut listener for Review Screen (p = PASS, d = Partially Degraded, g = Degraded, f = FAIL)
  useEffect(() => {
    if (currentStep !== 'review') return;

    const handleKeyDown = (e: KeyboardEvent) => {
      // Don't trigger shortcuts if user is typing in an input or textarea
      const target = e.target as HTMLElement;
      if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') return;

      if (e.key === 'p' || e.key === 'P') {
        updateVerdict(selectedSampleIndex, 'PASS');
      } else if (e.key === 'd' || e.key === 'D') {
        updateVerdict(selectedSampleIndex, 'Partially Degraded');
      } else if (e.key === 'g' || e.key === 'G') {
        updateVerdict(selectedSampleIndex, 'Degraded');
      } else if (e.key === 'f' || e.key === 'F') {
        updateVerdict(selectedSampleIndex, 'FAIL');
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedSampleIndex(prev => Math.min(prev + 1, samples.length - 1));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedSampleIndex(prev => Math.max(prev - 1, 0));
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [currentStep, selectedSampleIndex, samples.length]);

  // Update verdict for sample
  const updateVerdict = (index: number, newVerdict: QCVerdict) => {
    setSamples(prev => {
      const next = [...prev];
      if (index >= 0 && index < next.length) {
        next[index] = {
          ...next[index],
          verdict: newVerdict,
          remarks:
            newVerdict === 'FAIL'
              ? 'QC FAIL'
              : newVerdict === 'Partially Degraded'
                ? 'Partially Degraded'
                : newVerdict === 'Degraded'
                  ? 'Degraded'
                  : 'QC PASS'
        };
      }
      return next;
    });
  };

  const [bulkVolumeInput, setBulkVolumeInput] = useState('50');

  const effectiveTotalSamples =
    totalSamplesInput.trim() !== '' && !isNaN(Number(totalSamplesInput))
      ? Math.max(0, parseInt(totalSamplesInput, 10))
      : samples.length;

  // Build normalized QCReport object
  const buildCurrentQCReport = (): QCReport => {
    const piInfo = normalizePIName(piName);
    return {
      ngsId,
      revision: 0,
      reportDate: formatQCDate(reportDate),
      pi: piInfo,
      sampleType,
      totalSamples: effectiveTotalSamples,
      projectTitle,
      analyte,
      extraction: {
        mode: extractionMode,
        method: extractionMethod,
        attempts
      },
      quant: {
        instrument: 'Qubit® 4.0 Fluorometer',
        nanodropIncluded
      },
      gel: {
        agarosePercent,
        ladder: ladder !== 'None' ? ladder : undefined,
        images: gelImages.map((g, i) => ({
          id: g.id || `gel${i + 1}`,
          file: g.file,
          caption: g.caption,
          laneHeaders: g.laneHeaders,
          laneRows: g.laneRows
        }))
      },
      showRemarksColumn,
      samples,
      extras: {
        identification: hasIdentification ? { primer, organism } : null,
        customConclusionBullets: isEditingConclusion && customConclusionText.trim()
          ? customConclusionText.split('\n').filter(l => l.trim())
          : null,
        customNote: showOptionalNote === false
          ? 'N/A'
          : (isEditingNote && customNoteText.trim() ? customNoteText.trim() : null)
      }
    };
  };

  const currentReport = buildCurrentQCReport();
  const consistencyResult = checkQCConsistency(currentReport);
  const autoConclusionBullets = generateConclusionBullets(currentReport);
  const autoNoteText = generateNoteText(currentReport);

  // Parse pasted CSV or sample text
  const handleProcessPastedData = () => {
    if (!pastedText.trim()) {
      setShowPasteModal(false);
      return;
    }

    // First try full Qubit CSV parsing
    const parsedQubit = parseQubitCsv(pastedText);
    if (parsedQubit.samples.length > 0) {
      const newSamples = mergeSamplesWithQubit([], parsedQubit.samples);
      setSamples(newSamples);
      if (newSamples.some(s => s.poolId)) setHasPoolId(true);
      showToast(`Successfully parsed ${newSamples.length} samples from Qubit data!`, 'success');
      setShowPasteModal(false);
      setPastedText('');
      return;
    }

    // Otherwise parse as plain sample names list
    const parsedNames = parseSampleListPaste(pastedText);
    if (parsedNames.length > 0) {
      const newSamples = parsedNames.map((name, idx) => ({
        sn: idx + 1,
        laneId: String(idx + 1),
        sampleId: name,
        poolId: null,
        concentration: 50.0,
        volume: 50,
        verdict: 'PASS' as QCVerdict,
        remarks: 'QC PASS'
      }));
      setSamples(newSamples);
      showToast(`Imported ${newSamples.length} samples from list!`, 'success');
      setShowPasteModal(false);
      setPastedText('');
      return;
    }

    showToast('Could not detect valid sample rows from pasted text.', 'error');
  };

  // Gel image upload & multi-gel handlers
  const handleGelImageUpload = (idx: number, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = () => {
        setGelImages(prev => prev.map((g, i) => i === idx ? { ...g, file: reader.result as string } : g));
        showToast(`Gel image ${idx + 1} attached successfully!`, 'success');
      };
      reader.readAsDataURL(file);
    }
  };

  const addGelImage = () => {
    setGelImages(prev => [
      ...prev,
      {
        id: `gel${prev.length + 1}_${Date.now()}`,
        file: '',
        caption: `Figure 0${prev.length + 1}. QC on ${agarosePercent.toFixed(1)} % agarose gel`,
        laneHeaders: ['Sr no', 'Sample name'],
        laneRows: []
      }
    ]);
  };

  const removeGelImage = (idx: number) => {
    setGelImages(prev => prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev);
    if (pasteGelIdx === idx) {
      setPasteGelIdx(null);
      setPasteGelText('');
    }
  };

  const updateGelCaption = (idx: number, caption: string) => {
    setGelImages(prev => prev.map((g, i) => i === idx ? { ...g, caption } : g));
  };

  const updateGelLaneHeader = (gelIdx: number, colIdx: 0 | 1, val: string) => {
    setGelImages(prev => prev.map((g, i) => {
      if (i !== gelIdx) return g;
      const nextHeaders: [string, string] = [g.laneHeaders[0], g.laneHeaders[1]];
      nextHeaders[colIdx] = val;
      return { ...g, laneHeaders: nextHeaders };
    }));
  };

  const addGelLaneRow = (gelIdx: number) => {
    setGelImages(prev => prev.map((g, i) => {
      if (i !== gelIdx) return g;
      return {
        ...g,
        laneRows: [...g.laneRows, { laneId: String(g.laneRows.length + 1), sampleName: '' }]
      };
    }));
  };

  const updateGelLaneRow = (gelIdx: number, rowIdx: number, field: 'laneId' | 'sampleName', val: string) => {
    setGelImages(prev => prev.map((g, i) => {
      if (i !== gelIdx) return g;
      const nextRows = g.laneRows.map((r, ri) => ri === rowIdx ? { ...r, [field]: val } : r);
      return { ...g, laneRows: nextRows };
    }));
  };

  const removeGelLaneRow = (gelIdx: number, rowIdx: number) => {
    setGelImages(prev => prev.map((g, i) => {
      if (i !== gelIdx) return g;
      return { ...g, laneRows: g.laneRows.filter((_, ri) => ri !== rowIdx) };
    }));
  };

  const applyPasteGelTable = (gelIdx: number) => {
    const lines = pasteGelText.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    if (lines.length === 0) {
      setPasteGelIdx(null);
      return;
    }
    const parsed = lines.map(line => {
      const parts = line.includes('\t') ? line.split('\t') : line.split(',');
      return parts.map(p => p.trim());
    }).filter(p => p.length >= 1 && p[0] !== '');

    if (parsed.length === 0) return;

    let startIdx = 0;
    let newHeaders: [string, string] | null = null;
    const first0 = (parsed[0][0] || '').toLowerCase();
    const first1 = (parsed[0][1] || '').toLowerCase();
    if (first0.includes('sr') || first0.includes('lane') || first1.includes('sample') || first1.includes('name')) {
      newHeaders = [parsed[0][0] || 'Sr no', parsed[0][1] || 'Sample name'];
      startIdx = 1;
    }

    const newRows = parsed.slice(startIdx).map((p, idx) => ({
      laneId: p.length >= 2 ? p[0] : String(idx + 1),
      sampleName: p.length >= 2 ? p.slice(1).join(' ') : p[0]
    }));

    setGelImages(prev => prev.map((g, i) => {
      if (i !== gelIdx) return g;
      return {
        ...g,
        laneHeaders: newHeaders || g.laneHeaders,
        laneRows: newRows
      };
    }));
    setPasteGelIdx(null);
    setPasteGelText('');
    showToast(`Pasted ${newRows.length} lane rows into Gel #${gelIdx + 1}!`, 'success');
  };

  // Generate Report Trigger
  const handleTriggerGenerate = async (format: 'html' | 'pdf' | 'docx' | 'all') => {
    setIsGenerating(true);
    setGeneratingFormat(format);

    try {
      const formatsToRequest = format === 'all' ? ['html', 'pdf', 'docx'] : [format];
      const payload = {
        ...currentReport,
        project_id: ngsId,
        client_name: piName,
        sample_type: sampleType,
        service_type: projectTitle,
        gel_image_src: gelImages[0]?.file || '',
        gel_images: gelImages,
        qubit_rows: samples.map(s => [
          s.sampleId,
          s.concentration !== null ? String(s.concentration) : 'Too Low',
          String(s.volume),
          calculateYield(s.concentration, s.volume),
          s.remarks || (s.verdict === 'FAIL' ? 'QC FAIL' : s.verdict === 'Partially Degraded' ? 'Partially Degraded' : s.verdict === 'Degraded' ? 'Degraded' : 'QC PASS')
        ])
      };

      const res = await fetch('/api/generate-report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectPath: '',
          wetLabData: payload,
          reportType: 'qc',
          template: 'report_qc',
          formats: formatsToRequest
        })
      });

      const data = await res.json();
      if (data.success && data.files) {
        const mapped = data.files.map((f: any) => ({
          name: f.path?.split(/[\\/]/).pop() || `NGS_${ngsId}_qc_report`,
          url: f.downloadUrl || `/api/download-report?path=${encodeURIComponent(f.path)}`,
          size: f.size || 0
        }));
        setDownloadableFiles(mapped);

        // Auto trigger download for requested format
        const target = mapped.find((f: any) => f.name.toLowerCase().endsWith(`.${format}`));
        if (target) {
          const a = document.createElement('a');
          a.href = target.url;
          a.download = target.name;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
        }

        showToast(`QC Report successfully compiled in ${format.toUpperCase()} format!`, 'success');
      } else {
        showToast(data.error || 'Report generation failed', 'error');
      }
    } catch (err: any) {
      showToast('Network error: ' + err.message, 'error');
    } finally {
      setIsGenerating(false);
      setGeneratingFormat(null);
    }
  };

  // Download raw QC JSON
  const handleDownloadJson = () => {
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(currentReport, null, 2));
    const dlAnchorElem = document.createElement('a');
    dlAnchorElem.setAttribute('href', dataStr);
    dlAnchorElem.setAttribute('download', `NGS_${ngsId}_qc_report.json`);
    dlAnchorElem.click();
  };

  // Generate live preview HTML for iframe
  const generateIframeHtml = () => {
    const extractionText = generateExtractionMethodText(currentReport);
    const quantBullets = generateQuantMethodBullets(currentReport);
    const conclusionBullets = isEditingConclusion && customConclusionText.trim()
      ? customConclusionText.split('\n').filter(l => l.trim())
      : autoConclusionBullets;
    const isNoteActive = showOptionalNote === true || (showOptionalNote === null && autoNoteText !== 'N/A');
    const noteText = !isNoteActive ? '' : (isEditingNote && customNoteText.trim() ? customNoteText.trim() : autoNoteText);

    const renderSampleRow = (s: QCSampleRow) => {
      const isFail = s.verdict === 'FAIL';
      const yieldUg = calculateYield(s.concentration, s.volume);
      return `
        <tr class="${isFail ? 'fail-row' : ''}" style="${isFail ? 'color: #DC2626; font-weight: bold;' : ''}">
          <td style="text-align: center; border: 1.5px solid #2B579A; padding: 4px 6px;">${s.sn}</td>
          <td style="border: 1.5px solid #2B579A; padding: 4px 6px; font-weight: 600;">${s.sampleId}</td>
          ${hasPoolId ? `<td style="border: 1.5px solid #2B579A; padding: 4px 6px;">${s.poolId || '-'}</td>` : ''}
          <td style="text-align: center; border: 1.5px solid #2B579A; padding: 4px 6px;">${s.concentration !== null ? s.concentration : 'Too Low'}</td>
          <td style="text-align: center; border: 1.5px solid #2B579A; padding: 4px 6px;">${s.volume}</td>
          <td style="text-align: center; border: 1.5px solid #2B579A; padding: 4px 6px;">${yieldUg}</td>
          ${showRemarksColumn ? `<td style="text-align: center; border: 1.5px solid #2B579A; padding: 4px 6px; ${isFail ? 'color: #DC2626; font-weight: bold;' : ''}">${s.remarks || (isFail ? 'QC FAIL' : 'QC PASS')}</td>` : ''}
        </tr>
      `;
    };

    const ROWS_PER_PAGE = 22;
    const sampleChunks: QCSampleRow[][] = [];
    for (let i = 0; i < samples.length; i += ROWS_PER_PAGE) {
      sampleChunks.push(samples.slice(i, i + ROWS_PER_PAGE));
    }
    if (sampleChunks.length === 0) sampleChunks.push([]);

    const samplePagesHtml = sampleChunks.map((chunk, chunkIdx) => {
      const isFirst = chunkIdx === 0;
      const isLast = chunkIdx === sampleChunks.length - 1;
      const pageNum = 3 + chunkIdx;
      return `
        <div class="page">
          <div class="title">${isFirst ? 'QC Results Summary' : 'QC Results Summary (Continued)'}</div>
          <table class="table">
            <thead>
              <tr>
                <th style="text-align: center; width: 8%;">Sr no.</th>
                <th>Sample ID</th>
                ${hasPoolId ? `<th>Pool ID</th>` : ''}
                <th style="text-align: center; width: 22%;">Concentration</th>
                <th style="text-align: center; width: 14%;">Volume</th>
                <th style="text-align: center; width: 14%;">Yield</th>
                ${showRemarksColumn ? `<th style="text-align: center; width: 18%;">Remarks</th>` : ''}
              </tr>
            </thead>
            <tbody>${chunk.map(renderSampleRow).join('')}</tbody>
          </table>

          ${isLast ? `
            <div style="font-size: 9px; line-height: 1.4; color: #334155; margin-top: 12px;">
              <strong>General Note:</strong> “Please verify all sample IDs and inform us of any discrepancies before we proceed further. Any corrections or mismatches in the sample IDs may be addressed up to the QC stage. Once the samples have progressed beyond this stage, no changes will be accepted”
            </div>
            <div style="text-align: center; font-weight: bold; font-size: 10px; color: #475569; margin-top: 12px; letter-spacing: 1px;">
              -------------------END OF REPORT-------------------
            </div>
          ` : ''}

          <div class="footer">
            <span></span><span style="font-weight: bold; color: #1B365D;">Confidential Restricted use only.</span><span>${pageNum} | Page</span>
          </div>
        </div>
      `;
    }).join('');

    const lanesHtml = samples.map(s => `
      <tr style="${s.verdict === 'FAIL' ? 'color: #DC2626; font-weight: bold;' : ''}">
        <td style="text-align: center; border: 1.5px solid #2B579A; padding: 4px 6px;">${s.laneId}</td>
        <td style="border: 1.5px solid #2B579A; padding: 4px 6px;">${s.sampleId}</td>
      </tr>
    `).join('');

    return `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <style>
          body { font-family: 'Segoe UI', Calibri, sans-serif; margin: 0; padding: 16px; background: #f8fafc; color: #1e293b; font-size: 11px; }
          .page { background: #fff; width: 100%; max-width: 680px; margin: 0 auto 20px auto; border: 1px solid #cbd5e1; padding: 24px; box-shadow: 0 2px 8px rgba(0,0,0,0.06); box-sizing: border-box; }
          .title { text-align: center; font-size: 16px; font-weight: bold; color: #1B365D; text-decoration: underline; margin-bottom: 8px; }
          .section { text-align: center; font-size: 13px; font-weight: bold; color: #1B365D; text-decoration: underline; margin: 12px 0 6px 0; }
          .table { width: 100%; border-collapse: collapse; border: 1.5px solid #2B579A; font-size: 10px; margin: 6px 0; }
          .table th { background: #2B579A; color: #fff; padding: 4px 6px; text-align: left; border: 1.5px solid #2B579A; }
          .box { border: 1.5px solid #2B579A; padding: 6px 10px; margin-bottom: 8px; font-size: 10.5px; }
          .box ul { margin: 0; padding-left: 16px; }
          .box li { margin: 2px 0; }
          .note-box { border: 1.5px solid #2B579A; padding: 6px 10px; text-align: center; font-weight: 600; }
          .footer { display: flex; justify-content: space-between; border-top: 1px solid #cbd5e1; padding-top: 6px; margin-top: 16px; font-size: 9.5px; }
        </style>
      </head>
      <body>
        <div class="page">
          <div style="text-align: right; font-size: 14px; font-weight: bold; color: #E06D1B; margin-bottom: 2px;">UNIGENOME</div>
          <div style="text-align: center; font-size: 8.5px; color: #475569; border-bottom: 1px solid #e2e8f0; padding-bottom: 6px; margin-bottom: 12px;">
            Lab Facility: 2A,3A,3B PASL -House, Beside Sahjanand college, Panjarapole, Ambawadi, Ahmedabad-380015 | Ph: +91-79-49006800
          </div>
          <div class="title">QC Report</div>
          <div class="section">Project General Information</div>
          <table class="table">
            <tr>
              <th style="width: 18%;">NGS ID</th><td style="border: 1.5px solid #2B579A; padding: 4px 6px; font-weight: bold; color: #1B365D;">${ngsId}</td>
              <th style="width: 18%;">Report Date</th><td style="border: 1.5px solid #2B579A; padding: 4px 6px; font-weight: bold; color: #1B365D;">${reportDate}</td>
              <th style="text-align: center;">Total samples</th>
            </tr>
            <tr>
              <td style="border: 1.5px solid #2B579A; padding: 4px 6px; font-weight: bold;">PI Name</td><td style="border: 1.5px solid #2B579A; padding: 4px 6px;">${piName}</td>
              <td style="border: 1.5px solid #2B579A; padding: 4px 6px; font-weight: bold;">Samples Type</td><td style="border: 1.5px solid #2B579A; padding: 4px 6px;">${sampleType}</td>
              <td style="text-align: center; border: 1.5px solid #2B579A; padding: 4px 6px; font-weight: bold;">${effectiveTotalSamples}</td>
            </tr>
            <tr>
              <td style="border: 1.5px solid #2B579A; padding: 4px 6px; font-weight: bold;">Project Title</td>
              <td colspan="4" style="border: 1.5px solid #2B579A; padding: 4px 6px;">${projectTitle}</td>
            </tr>
          </table>

          <div class="section">QC Methods</div>
          <div style="font-weight: bold; color: #1B365D; margin-top: 6px;">Extraction method</div>
          <div class="box"><ul><li>${extractionText}</li></ul></div>

          <div style="font-weight: bold; color: #1B365D; margin-top: 6px;">Sample Quantitation & Integrity</div>
          <div class="box"><ul>${quantBullets.map(b => `<li>${b}</li>`).join('')}</ul></div>

          <div style="font-weight: bold; color: #1B365D; margin-top: 6px;">Conclusion of QC Results</div>
          <div class="box"><ul>${conclusionBullets.map(b => `<li>${b}</li>`).join('')}</ul></div>

          ${noteText && noteText.trim() !== '' && noteText.trim() !== 'N/A' ? `
            <div style="font-weight: bold; color: #1B365D; margin-top: 6px;">Note</div>
            <div class="note-box" ${noteText.includes('REQUIRED') || noteText.includes('Failed') ? 'style="color: #DC2626;"' : ''}>${noteText.replace(/\n/g, '<br>')}</div>
          ` : ''}

          <div class="footer">
            <span></span><span style="font-weight: bold; color: #1B365D;">Confidential Restricted use only.</span><span>1 | Page</span>
          </div>
        </div>

        <div class="page">
          <div class="title">QC Result</div>
          <div style="font-weight: bold; color: #1B365D; margin-bottom: 6px;">Agarose Gel Electrophoresis Result</div>
          ${gelImages.filter(g => g.file || g.laneRows.length > 0).length > 1 ? `
            <div style="display: grid; grid-template-columns: repeat(2, 1fr); gap: 12px; margin-bottom: 10px; align-items: start;">
              ${gelImages.filter(g => g.file || g.laneRows.length > 0).map(g => `
                <div style="text-align: center;">
                  ${g.file ? `<img src="${g.file}" style="max-height: 150px; max-width: 100%; border: 1px solid #ccc; display: block; margin: 0 auto;">` : ''}
                  <div style="font-size: 9.5px; color: #334155; margin-top: 4px;">${g.caption}</div>
                  ${g.laneRows.length > 0 ? `
                    <table class="table" style="margin-top: 6px; width: 100%;">
                      <tr><th style="width: 30%; text-align: center;">${g.laneHeaders[0] || 'Sr no'}</th><th>${g.laneHeaders[1] || 'Sample name'}</th></tr>
                      ${g.laneRows.map(r => `<tr><td style="text-align: center; border: 1.5px solid #2B579A; padding: 3px;">${r.laneId}</td><td style="border: 1.5px solid #2B579A; padding: 3px;">${r.sampleName}</td></tr>`).join('')}
                    </table>
                  ` : ''}
                </div>
              `).join('')}
            </div>
            ${!gelImages.some(g => g.laneRows.length > 0) ? `
              <table class="table" style="margin-top: 0; margin-bottom: 10px;">
                <tr><th style="width: 30%; text-align: center;">Lane id</th><th>Sample name</th></tr>
                ${ladder !== 'None' ? `<tr><td style="text-align: center; font-weight: bold; border: 1.5px solid #2B579A; padding: 4px;">L</td><td style="border: 1.5px solid #2B579A; padding: 4px;">${ladder}</td></tr>` : ''}
                ${lanesHtml}
              </table>
            ` : ''}
          ` : `
            <div style="display: flex; gap: 12px; margin-bottom: 12px;">
              <div style="flex: 1; text-align: center;">
                ${gelImages[0]?.file ? `<img src="${gelImages[0].file}" style="max-height: 160px; max-width: 100%; border: 1px solid #ccc; display: block; margin: 0 auto;">` : `<div style="height: 120px; border: 1px dashed #cbd5e1; display: flex; align-items: center; justify-content: center; font-size: 10px; color: #94a3b8;">[Gel Image]</div>`}
                <div style="font-size: 9.5px; color: #334155; margin-top: 4px;">${gelImages[0]?.caption || ''}</div>
              </div>
              <div style="flex: 1;">
                ${gelImages[0]?.laneRows?.length > 0 ? `
                  <table class="table" style="margin-top: 0;">
                    <tr><th style="width: 30%; text-align: center;">${gelImages[0].laneHeaders[0] || 'Sr no'}</th><th>${gelImages[0].laneHeaders[1] || 'Sample name'}</th></tr>
                    ${gelImages[0].laneRows.map(r => `<tr><td style="text-align: center; border: 1.5px solid #2B579A; padding: 4px;">${r.laneId}</td><td style="border: 1.5px solid #2B579A; padding: 4px;">${r.sampleName}</td></tr>`).join('')}
                  </table>
                ` : `
                  <table class="table" style="margin-top: 0;">
                    <tr><th style="width: 30%; text-align: center;">Lane id</th><th>Sample name</th></tr>
                    ${ladder !== 'None' ? `<tr><td style="text-align: center; font-weight: bold; border: 1.5px solid #2B579A; padding: 4px;">L</td><td style="border: 1.5px solid #2B579A; padding: 4px;">${ladder}</td></tr>` : ''}
                    ${lanesHtml}
                  </table>
                `}
              </div>
            </div>
          `}

          <div class="footer">
            <span></span><span style="font-weight: bold; color: #1B365D;">Confidential Restricted use only.</span><span>2 | Page</span>
          </div>
        </div>

        ${samplePagesHtml}
      </body>
      </html>
    `;
  };

  return (
    <div className="flex flex-col h-full bg-surface">
      {/* Top Protocol Header */}
      <header className="px-6 py-4 bg-surface-container-lowest border-b border-outline-variant/30 flex items-center justify-between shadow-2xs">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBackToHome}
            className="p-2 rounded-xl bg-surface-container-low hover:bg-surface-container text-on-surface hover:text-primary transition-colors cursor-pointer"
            title="Return to Workspace Home"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-700 font-mono text-[10px] font-bold uppercase">
                Milestone Protocol
              </span>
              <span className="text-xs font-bold text-on-surface">Sample Quality Control (QC) Builder</span>
            </div>
            <p className="text-[11px] text-outline mt-0.5">NGS-{ngsId} • {effectiveTotalSamples} Samples • Regulated QC Milestone</p>
          </div>
        </div>

        {/* 4-Step Breadcrumb Navigator */}
        <div className="flex items-center gap-1 bg-surface-container-low p-1 rounded-xl border border-outline-variant/30 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setCurrentStep('start')}
            className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-all cursor-pointer ${
              currentStep === 'start' ? 'bg-primary text-white shadow-2xs font-bold' : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            <span className="w-4 h-4 rounded-full bg-white/20 flex items-center justify-center text-[10px]">1</span>
            <span>Start & Gel</span>
          </button>

          <span className="text-outline">/</span>

          <button
            type="button"
            onClick={() => setCurrentStep('qubit')}
            className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-all cursor-pointer ${
              currentStep === 'qubit' ? 'bg-primary text-white shadow-2xs font-bold' : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            <span className="w-4 h-4 rounded-full bg-white/20 flex items-center justify-center text-[10px]">2</span>
            <span>Qubit & Samples ({samples.length})</span>
          </button>

          <span className="text-outline">/</span>

          <button
            type="button"
            onClick={() => setCurrentStep('review')}
            className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-all cursor-pointer ${
              currentStep === 'review' ? 'bg-primary text-white shadow-2xs font-bold' : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            <span className="w-4 h-4 rounded-full bg-white/20 flex items-center justify-center text-[10px]">3</span>
            <span>Review & Verdicts</span>
          </button>

          <span className="text-outline">/</span>

          <button
            type="button"
            onClick={() => setCurrentStep('export')}
            className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-all cursor-pointer ${
              currentStep === 'export' ? 'bg-primary text-white shadow-2xs font-bold' : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            <span className="w-4 h-4 rounded-full bg-white/20 flex items-center justify-center text-[10px]">4</span>
            <span>Export</span>
          </button>
        </div>
      </header>

      {/* Main Workspace Body */}
      <div className="flex-1 overflow-y-auto p-6">
        {/* ========================================================= */}
        {/* SCREEN 1: START (INTAKE) */}
        {/* ========================================================= */}
        {currentStep === 'start' && (
          <div className="max-w-7xl mx-auto space-y-6">
            <div className="bg-surface-container-lowest border border-outline-variant/30 rounded-2xl p-6 shadow-xs space-y-5">
              <div className="flex items-center justify-between pb-3 border-b border-outline-variant/20">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-blue-500/10 text-blue-600 flex items-center justify-center">
                    <FileText className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-sm font-bold text-on-surface uppercase tracking-wider">Project General Information</h2>
                    <p className="text-[11px] text-outline">Parameters printed in the master header and general table</p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleAnalyteChange('DNA')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      analyte === 'DNA' ? 'bg-blue-600 text-white shadow-2xs' : 'bg-surface-container-low text-outline hover:text-on-surface'
                    }`}
                  >
                    DNA Sequencing
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAnalyteChange('RNA')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      analyte === 'RNA' ? 'bg-purple-600 text-white shadow-2xs' : 'bg-surface-container-low text-outline hover:text-on-surface'
                    }`}
                  >
                    RNA Sequencing
                  </button>
                </div>
              </div>

              {/* Grid of Inputs */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="text-[11px] font-semibold text-outline uppercase block mb-1">NGS ID</label>
                  <input
                    type="text"
                    value={ngsId}
                    onChange={e => setNgsId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-outline-variant/40 bg-surface-container-low text-xs font-mono font-bold focus:border-primary focus:bg-white outline-none"
                    placeholder="e.g. 260155"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-semibold text-outline uppercase block mb-1">Report Date</label>
                  <input
                    type="text"
                    value={reportDate}
                    onChange={e => setReportDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-outline-variant/40 bg-surface-container-low text-xs font-mono font-bold focus:border-primary focus:bg-white outline-none"
                    placeholder="DD/MM/YYYY"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-semibold text-outline uppercase block mb-1">PI / Client Name</label>
                  <input
                    type="text"
                    value={piName}
                    onChange={e => setPiName(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-outline-variant/40 bg-surface-container-low text-xs font-medium focus:border-primary focus:bg-white outline-none"
                    placeholder="e.g. Dr. Sudharson Narayanan"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-semibold text-outline uppercase block mb-1">Sample Type</label>
                  <input
                    type="text"
                    value={sampleType}
                    onChange={e => setSampleType(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-outline-variant/40 bg-surface-container-low text-xs font-medium focus:border-primary focus:bg-white outline-none"
                    placeholder="e.g. PELLETED Cell, Tissue"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-semibold text-outline uppercase block mb-1">
                    Total No. of Samples
                    <span className="ml-1 font-normal lowercase text-outline/80">(leave blank = {samples.length})</span>
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min={0}
                      value={totalSamplesInput}
                      onChange={e => setTotalSamplesInput(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-outline-variant/40 bg-surface-container-low text-xs font-mono font-bold focus:border-primary focus:bg-white outline-none"
                      placeholder={`Auto (${samples.length})`}
                    />
                    {totalSamplesInput !== '' && (
                      <button
                        type="button"
                        onClick={() => setTotalSamplesInput('')}
                        className="px-2 py-2 rounded-xl border border-outline-variant/40 text-[10px] font-bold text-outline hover:text-on-surface cursor-pointer"
                        title="Reset to match Qubit sample count"
                      >
                        Auto
                      </button>
                    )}
                  </div>
                </div>

                <div className="sm:col-span-3">
                  <label className="text-[11px] font-semibold text-outline uppercase block mb-1">Project Title</label>
                  <input
                    type="text"
                    value={projectTitle}
                    onChange={e => setProjectTitle(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-outline-variant/40 bg-surface-container-low text-xs font-medium focus:border-primary focus:bg-white outline-none"
                    placeholder="e.g. Whole Genome Sequencing & Analysis on Illumina Platforms"
                  />
                </div>
              </div>
            </div>

            {/* Methods & Gel Image Card */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Extraction & Integrity */}
              <div className="bg-surface-container-lowest border border-outline-variant/30 rounded-2xl p-6 shadow-xs space-y-4">
                <div className="flex items-center gap-2.5 pb-2 border-b border-outline-variant/20">
                  <div className="w-8 h-8 rounded-xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
                    <FlaskConical className="w-4 h-4" />
                  </div>
                  <h3 className="text-xs font-bold text-on-surface uppercase tracking-wider">Extraction & QC Protocol</h3>
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="text-[11px] font-semibold text-outline block mb-1">Extraction Mode</label>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setExtractionMode('extracted')}
                        className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-semibold border transition-all cursor-pointer ${
                          extractionMode === 'extracted' ? 'bg-primary text-white border-primary' : 'bg-surface-container-low border-outline-variant/30 text-outline'
                        }`}
                      >
                        Extracted by Lab
                      </button>
                      <button
                        type="button"
                        onClick={() => setExtractionMode('received')}
                        className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-semibold border transition-all cursor-pointer ${
                          extractionMode === 'received' ? 'bg-primary text-white border-primary' : 'bg-surface-container-low border-outline-variant/30 text-outline'
                        }`}
                      >
                        Samples Received
                      </button>
                    </div>
                  </div>

                  {extractionMode === 'extracted' && (
                    <div>
                      <label className="text-[11px] font-semibold text-outline block mb-1">Extraction Method</label>
                      <input
                        type="text"
                        value={extractionMethod}
                        onChange={e => setExtractionMethod(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-outline-variant/40 bg-surface-container-low text-xs font-medium focus:border-primary focus:bg-white outline-none"
                        placeholder="e.g. CTAB extraction method, TRIzol isolation method"
                      />
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-[11px] font-semibold text-outline block mb-1">Ladder</label>
                      <select
                        value={ladder}
                        onChange={e => setLadder(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-outline-variant/40 bg-surface-container-low text-xs font-semibold focus:border-primary focus:bg-white outline-none"
                      >
                        <option value="None">No Ladder</option>
                        <option value="100 BP Ladder">100 BP Ladder</option>
                        <option value="Hind III DNA Ladder">Hind III DNA Ladder</option>
                        <option value="1 KB DNA Ladder">1 KB DNA Ladder</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-[11px] font-semibold text-outline block mb-1">Agarose Gel %</label>
                      <input
                        type="number"
                        step="0.1"
                        value={agarosePercent}
                        onChange={e => setAgarosePercent(parseFloat(e.target.value) || 1.0)}
                        className="w-full px-3 py-2 rounded-xl border border-outline-variant/40 bg-surface-container-low text-xs font-medium focus:border-primary focus:bg-white outline-none"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Gel Image Upload Card (Multiple Images Supported) */}
              <div className={`bg-surface-container-lowest border border-outline-variant/30 rounded-2xl p-6 shadow-xs space-y-4 ${gelImages.length > 1 ? 'md:col-span-2' : ''}`}>
                <div className="flex items-center justify-between pb-2 border-b border-outline-variant/20">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-purple-500/10 text-purple-600 flex items-center justify-center">
                      <ImageIcon className="w-4 h-4" />
                    </div>
                    <h3 className="text-xs font-bold text-on-surface uppercase tracking-wider">Agarose Gel QC Images ({gelImages.length})</h3>
                  </div>
                  <button
                    type="button"
                    onClick={addGelImage}
                    className="px-3 py-1.5 rounded-lg bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-200 text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Gel Image</span>
                  </button>
                </div>

                <div className={gelImages.length > 1 ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4' : 'space-y-4'}>
                  {gelImages.map((gel, idx) => (
                    <div key={gel.id} className="p-3 rounded-xl border border-outline-variant/30 bg-surface-container-low/50 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold text-on-surface">Gel Image #{idx + 1}</span>
                        {gelImages.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeGelImage(idx)}
                            className="text-outline hover:text-error text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                            title="Remove this gel image"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Remove</span>
                          </button>
                        )}
                      </div>

                      <label className="border-2 border-dashed border-outline-variant/40 hover:border-primary/60 rounded-xl p-3 flex flex-col items-center justify-center gap-1.5 bg-surface-container-low hover:bg-surface-container cursor-pointer transition-colors text-center">
                        <input type="file" accept="image/*" onChange={e => handleGelImageUpload(idx, e)} className="hidden" />
                        {gel.file ? (
                          <div className="space-y-1.5">
                            <img src={gel.file} alt={`Gel Preview ${idx + 1}`} className="max-h-20 mx-auto rounded-lg shadow-2xs border border-outline-variant/40" />
                            <span className="text-[10px] text-primary font-bold block">Click to replace image</span>
                          </div>
                        ) : (
                          <>
                            <Upload className="w-5 h-5 text-outline" />
                            <span className="text-[11px] font-bold text-on-surface">Drop or Browse Gel Image #{idx + 1}</span>
                            <span className="text-[10px] text-outline">PNG, JPG, TIFF supported</span>
                          </>
                        )}
                      </label>

                      <div>
                        <label className="text-[11px] font-semibold text-outline block mb-1">Description / Figure Caption</label>
                        <input
                          type="text"
                          value={gel.caption}
                          onChange={e => updateGelCaption(idx, e.target.value)}
                          className="w-full px-3 py-1.5 rounded-lg border border-outline-variant/40 bg-white text-xs font-medium focus:border-primary outline-none"
                          placeholder={`e.g. Figure 0${idx + 1}. QC on ${agarosePercent.toFixed(1)} % agarose gel`}
                        />
                      </div>

                      {/* Custom Lane Table under this Gel Image */}
                      <div className="pt-2 border-t border-outline-variant/20 space-y-2">
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[11px] font-bold text-on-surface">
                            Table Under Gel ({gel.laneRows.length} rows)
                          </span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setPasteGelIdx(pasteGelIdx === idx ? null : idx);
                                setPasteGelText('');
                              }}
                              className="px-2 py-0.5 rounded bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-[10px] font-bold cursor-pointer"
                            >
                              Paste Excel
                            </button>
                            <button
                              type="button"
                              onClick={() => addGelLaneRow(idx)}
                              className="px-2 py-0.5 rounded bg-surface-container-high hover:bg-surface-container text-on-surface text-[10px] font-bold cursor-pointer"
                            >
                              + Row
                            </button>
                          </div>
                        </div>

                        {pasteGelIdx === idx && (
                          <div className="p-2 rounded-lg bg-white border border-blue-200 space-y-1.5">
                            <textarea
                              rows={4}
                              value={pasteGelText}
                              onChange={e => setPasteGelText(e.target.value)}
                              placeholder={"Paste 2 columns from Excel:\n1\tPC\n2\tPositive control\n3\tNon Template control\n4\t100 bp Ladder"}
                              className="w-full px-2 py-1.5 rounded border border-outline-variant/40 text-[11px] font-mono outline-none focus:border-primary"
                            />
                            <div className="flex justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => setPasteGelIdx(null)}
                                className="px-2 py-0.5 rounded text-[10px] font-semibold text-outline hover:text-on-surface cursor-pointer"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                onClick={() => applyPasteGelTable(idx)}
                                className="px-2.5 py-0.5 rounded bg-blue-600 text-white text-[10px] font-bold cursor-pointer"
                              >
                                Apply Table
                              </button>
                            </div>
                          </div>
                        )}

                        {gel.laneRows.length > 0 && (
                          <div className="rounded-lg border border-outline-variant/30 overflow-hidden bg-white">
                            <table className="w-full text-[11px] border-collapse">
                              <thead>
                                <tr className="bg-surface-container-low border-b border-outline-variant/30">
                                  <th className="p-1 w-20">
                                    <input
                                      type="text"
                                      value={gel.laneHeaders[0]}
                                      onChange={e => updateGelLaneHeader(idx, 0, e.target.value)}
                                      className="w-full px-1.5 py-0.5 text-[10px] font-bold text-center bg-transparent border border-transparent focus:border-primary rounded outline-none"
                                    />
                                  </th>
                                  <th className="p-1">
                                    <input
                                      type="text"
                                      value={gel.laneHeaders[1]}
                                      onChange={e => updateGelLaneHeader(idx, 1, e.target.value)}
                                      className="w-full px-1.5 py-0.5 text-[10px] font-bold bg-transparent border border-transparent focus:border-primary rounded outline-none"
                                    />
                                  </th>
                                  <th className="w-6"></th>
                                </tr>
                              </thead>
                              <tbody>
                                {gel.laneRows.map((row, rIdx) => (
                                  <tr key={rIdx} className="border-t border-outline-variant/20">
                                    <td className="p-1">
                                      <input
                                        type="text"
                                        value={row.laneId}
                                        onChange={e => updateGelLaneRow(idx, rIdx, 'laneId', e.target.value)}
                                        className="w-full px-1.5 py-0.5 text-[11px] text-center font-mono bg-surface-container-low/50 rounded border border-outline-variant/20 focus:border-primary outline-none"
                                      />
                                    </td>
                                    <td className="p-1">
                                      <input
                                        type="text"
                                        value={row.sampleName}
                                        onChange={e => updateGelLaneRow(idx, rIdx, 'sampleName', e.target.value)}
                                        placeholder="Sample name"
                                        className="w-full px-1.5 py-0.5 text-[11px] bg-surface-container-low/50 rounded border border-outline-variant/20 focus:border-primary outline-none"
                                      />
                                    </td>
                                    <td className="p-1 text-center">
                                      <button
                                        type="button"
                                        onClick={() => removeGelLaneRow(idx, rIdx)}
                                        className="text-outline hover:text-error cursor-pointer"
                                        title="Remove row"
                                      >
                                        <X className="w-3 h-3" />
                                      </button>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Bottom Actions to Proceed to Qubit & Samples Page */}
            <div className="flex justify-between items-center pt-2">
              <button
                type="button"
                onClick={onBackToHome}
                className="px-4 py-2.5 rounded-xl border border-outline-variant/40 bg-surface-container-low text-xs font-semibold text-outline hover:text-on-surface cursor-pointer"
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={() => setCurrentStep('qubit')}
                className="px-6 py-2.5 rounded-xl bg-primary hover:bg-secondary text-white text-xs font-bold flex items-center gap-2 shadow-sm transition-all cursor-pointer"
              >
                <span>Next: Qubit & Sample Table ({samples.length})</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* SCREEN 2: DEDICATED QUBIT FLUOROMETER & SAMPLE TABLE PAGE */}
        {/* ========================================================= */}
        {currentStep === 'qubit' && (
          <div className="max-w-7xl mx-auto space-y-5">
            {/* Quick Paste / Excel Import Card */}
            <div className="bg-surface-container-lowest border border-outline-variant/30 rounded-2xl p-5 shadow-xs space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-amber-500/10 text-amber-600 flex items-center justify-center">
                    <TableIcon className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-sm font-bold text-on-surface uppercase tracking-wider">Qubit Fluorometry & Sample Intake</h2>
                    <p className="text-[11px] text-outline">
                      Paste directly from Excel or Qubit CSV (with or without headers — all rows including Row 1 and Remarks/PC are parsed).
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-1 rounded-full bg-primary/10 text-primary text-xs font-mono font-bold">
                    {samples.length} sample row(s)
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-4 gap-3 items-stretch">
                <textarea
                  value={pastedText}
                  onChange={e => setPastedText(e.target.value)}
                  rows={4}
                  placeholder={`Paste Excel rows directly here (e.g. Sample ID, Conc, Vol, Yield, Remarks)...\nWD1\t195\t50\t9.75\tQC PASS\nWI1\t200\t50\t10\tQC PASS\nPC\t1.16\t30\t0.03\tQC PASS`}
                  className="lg:col-span-3 w-full p-3 rounded-xl border border-outline-variant/40 bg-surface-container-low text-xs font-mono focus:border-primary focus:bg-white outline-none resize-y"
                />
                <div className="flex flex-col justify-between gap-2">
                  <button
                    type="button"
                    onClick={handleProcessPastedData}
                    disabled={!pastedText.trim()}
                    className="w-full py-2.5 px-4 rounded-xl bg-primary hover:bg-secondary disabled:opacity-40 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-2xs transition-all cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Parse & Load Rows</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const nextSn = samples.length + 1;
                      setSamples(prev => [
                        ...prev,
                        {
                          sn: nextSn,
                          laneId: String(nextSn),
                          sampleId: `Sample_${nextSn}`,
                          poolId: null,
                          concentration: 50,
                          volume: Number(bulkVolumeInput) || 50,
                          verdict: 'PASS',
                          remarks: 'QC PASS'
                        }
                      ]);
                    }}
                    className="w-full py-2 px-3 rounded-xl border border-outline-variant/40 bg-surface-container-low hover:bg-surface-container text-xs font-bold text-on-surface flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Empty Row</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSamples([]);
                      setPastedText('');
                    }}
                    className="w-full py-1.5 px-3 rounded-xl border border-error/30 text-error hover:bg-error/5 text-[11px] font-bold cursor-pointer"
                  >
                    Clear All Rows
                  </button>
                </div>
              </div>
            </div>

            {/* Bulk Actions & Column Toggles */}
            <div className="bg-surface-container-lowest border border-outline-variant/30 rounded-2xl p-4 shadow-xs flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-bold text-outline uppercase mr-1">Bulk Edit:</span>
                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    min={1}
                    value={bulkVolumeInput}
                    onChange={e => setBulkVolumeInput(e.target.value)}
                    className="w-16 px-2 py-1 rounded-lg border border-outline-variant/40 bg-surface-container-low text-xs font-mono font-bold text-center"
                    title="Volume in µl"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const v = parseFloat(bulkVolumeInput);
                      if (!isNaN(v) && v > 0) {
                        setSamples(prev => prev.map(s => ({ ...s, volume: v })));
                        showToast(`Set volume to ${v} µl for all ${samples.length} rows`, 'success');
                      }
                    }}
                    className="px-2.5 py-1 rounded-lg bg-surface-container-high hover:bg-primary hover:text-white text-[11px] font-bold transition-colors cursor-pointer"
                  >
                    Apply Vol (µl)
                  </button>
                </div>

                <span className="text-outline-variant">|</span>

                <button
                  type="button"
                  onClick={() => setSamples(prev => prev.map(s => ({ ...s, verdict: 'PASS', remarks: 'QC PASS' })))}
                  className="px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/20 text-[11px] font-bold cursor-pointer"
                >
                  All QC PASS
                </button>
                <button
                  type="button"
                  onClick={() => setSamples(prev => prev.map(s => ({ ...s, verdict: 'Degraded', remarks: 'Degraded' })))}
                  className="px-2.5 py-1 rounded-lg bg-orange-500/10 text-orange-700 hover:bg-orange-500/20 text-[11px] font-bold cursor-pointer"
                >
                  All Degraded
                </button>
                <button
                  type="button"
                  onClick={() => setSamples(prev => prev.map(s => ({ ...s, verdict: 'Partially Degraded', remarks: 'Partially Degraded' })))}
                  className="px-2.5 py-1 rounded-lg bg-amber-500/10 text-amber-700 hover:bg-amber-500/20 text-[11px] font-bold cursor-pointer"
                >
                  All Partial
                </button>
              </div>

              <div className="flex items-center gap-4 text-xs">
                <label className="flex items-center gap-1.5 cursor-pointer font-semibold text-on-surface-variant">
                  <input
                    type="checkbox"
                    checked={hasPoolId}
                    onChange={e => setHasPoolId(e.target.checked)}
                    className="rounded accent-primary"
                  />
                  <span>Pool ID Column</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer font-semibold text-on-surface-variant">
                  <input
                    type="checkbox"
                    checked={showRemarksColumn}
                    onChange={e => setShowRemarksColumn(e.target.checked)}
                    className="rounded accent-primary"
                  />
                  <span>Show Remarks in Report</span>
                </label>
              </div>
            </div>

            {/* Full-Width Inline-Editable Sample Table */}
            <div className="bg-surface-container-lowest border border-outline-variant/30 rounded-2xl shadow-xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-surface-container-low border-b border-outline-variant/30 font-bold text-outline uppercase text-[10px]">
                    <tr>
                      <th className="p-2.5 text-center w-12">S.N.</th>
                      <th className="p-2.5 min-w-[150px]">Sample ID</th>
                      {hasPoolId && <th className="p-2.5 min-w-[110px]">Pool ID</th>}
                      <th className="p-2.5 text-right w-32">Conc (ng/µl)</th>
                      <th className="p-2.5 text-right w-24">Vol (µl)</th>
                      <th className="p-2.5 text-right w-24">Yield (µg)</th>
                      <th className="p-2.5 text-center min-w-[230px]">Verdict</th>
                      <th className="p-2.5 min-w-[160px]">Remarks (incl. PC)</th>
                      <th className="p-2.5 text-center w-12">Del</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant/20">
                    {samples.length === 0 ? (
                      <tr>
                        <td colSpan={hasPoolId ? 9 : 8} className="p-8 text-center text-outline text-xs">
                          No samples loaded yet. Paste Excel rows above or click "Add Empty Row".
                        </td>
                      </tr>
                    ) : (
                      samples.map((s, idx) => (
                        <tr key={idx} className={`hover:bg-surface-container-low/40 ${s.verdict === 'FAIL' ? 'bg-error/5' : ''}`}>
                          <td className="p-2 text-center font-mono font-bold text-outline">{idx + 1}</td>
                          <td className="p-1.5">
                            <input
                              type="text"
                              value={s.sampleId}
                              onChange={e => {
                                const val = e.target.value;
                                setSamples(prev => prev.map((row, i) => i === idx ? { ...row, sampleId: val } : row));
                              }}
                              className="w-full px-2 py-1.5 rounded-lg border border-outline-variant/30 bg-white text-xs font-semibold focus:border-primary outline-none"
                            />
                          </td>
                          {hasPoolId && (
                            <td className="p-1.5">
                              <input
                                type="text"
                                value={s.poolId || ''}
                                onChange={e => {
                                  const val = e.target.value;
                                  setSamples(prev => prev.map((row, i) => i === idx ? { ...row, poolId: val || null } : row));
                                }}
                                placeholder="-"
                                className="w-full px-2 py-1.5 rounded-lg border border-outline-variant/30 bg-white text-xs focus:border-primary outline-none"
                              />
                            </td>
                          )}
                          <td className="p-1.5">
                            <input
                              type="text"
                              value={s.concentration === null ? 'Too Low' : String(s.concentration)}
                              onChange={e => {
                                const raw = e.target.value.trim();
                                const parsed = parseFloat(raw);
                                setSamples(prev => prev.map((row, i) => {
                                  if (i !== idx) return row;
                                  if (!raw || raw.toLowerCase().includes('low') || isNaN(parsed)) {
                                    return { ...row, concentration: null, concentrationFlag: 'TOO_LOW' };
                                  }
                                  return { ...row, concentration: parsed, concentrationFlag: 'NORMAL' };
                                }));
                              }}
                              className={`w-full px-2 py-1.5 rounded-lg border border-outline-variant/30 bg-white text-xs font-mono text-right font-bold focus:border-primary outline-none ${
                                s.concentration === null ? 'text-error' : 'text-on-surface'
                              }`}
                            />
                          </td>
                          <td className="p-1.5">
                            <input
                              type="number"
                              min={0}
                              step="any"
                              value={s.volume}
                              onChange={e => {
                                const val = parseFloat(e.target.value);
                                setSamples(prev => prev.map((row, i) => i === idx ? { ...row, volume: isNaN(val) ? 0 : val } : row));
                              }}
                              className="w-full px-2 py-1.5 rounded-lg border border-outline-variant/30 bg-white text-xs font-mono text-right focus:border-primary outline-none"
                            />
                          </td>
                          <td className="p-2 text-right font-mono font-bold text-primary">
                            {calculateYield(s.concentration, s.volume)}
                          </td>
                          <td className="p-1.5 text-center">
                            <div className="inline-flex items-center gap-1 bg-surface-container-low p-0.5 rounded-lg border border-outline-variant/30">
                              {(['PASS', 'Partially Degraded', 'Degraded', 'FAIL'] as QCVerdict[]).map(v => (
                                <button
                                  key={v}
                                  type="button"
                                  onClick={() => handleSetVerdict(idx, v)}
                                  className={`px-2 py-0.5 rounded text-[10px] font-bold transition-all cursor-pointer ${
                                    s.verdict === v
                                      ? v === 'PASS'
                                        ? 'bg-emerald-600 text-white'
                                        : v === 'Partially Degraded'
                                          ? 'bg-amber-600 text-white'
                                          : v === 'Degraded'
                                            ? 'bg-orange-600 text-white'
                                            : 'bg-red-600 text-white'
                                      : 'text-outline hover:text-on-surface'
                                  }`}
                                >
                                  {v === 'Partially Degraded' ? 'PARTIAL' : v.toUpperCase()}
                                </button>
                              ))}
                            </div>
                          </td>
                          <td className="p-1.5">
                            <input
                              type="text"
                              value={s.remarks || ''}
                              onChange={e => {
                                const val = e.target.value;
                                setSamples(prev => prev.map((row, i) => i === idx ? { ...row, remarks: val } : row));
                              }}
                              placeholder="QC PASS / PC / custom remark"
                              className="w-full px-2 py-1.5 rounded-lg border border-outline-variant/30 bg-white text-xs focus:border-primary outline-none"
                            />
                          </td>
                          <td className="p-1.5 text-center">
                            <button
                              type="button"
                              onClick={() => {
                                setSamples(prev =>
                                  prev
                                    .filter((_, i) => i !== idx)
                                    .map((row, newIdx) => ({ ...row, sn: newIdx + 1, laneId: String(newIdx + 1) }))
                                );
                              }}
                              className="p-1.5 rounded-lg text-outline hover:text-error hover:bg-error/10 cursor-pointer"
                              title="Remove sample row"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Bottom Navigation */}
            <div className="flex justify-between items-center pt-2">
              <button
                type="button"
                onClick={() => setCurrentStep('start')}
                className="px-4 py-2.5 rounded-xl border border-outline-variant/40 bg-surface-container-low text-xs font-semibold text-outline hover:text-on-surface flex items-center gap-1.5 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Back to Start & Gel</span>
              </button>

              <button
                type="button"
                onClick={() => setCurrentStep('review')}
                className="px-6 py-2.5 rounded-xl bg-primary hover:bg-secondary text-white text-xs font-bold flex items-center gap-2 shadow-sm transition-all cursor-pointer"
              >
                <span>Proceed to Review & Verdicts</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* SCREEN 2: REVIEW (SPLIT SCREEN WITH LIVE PREVIEW) */}
        {/* ========================================================= */}
        {currentStep === 'review' && (
          <div className="h-[calc(100vh-140px)] flex flex-col md:flex-row gap-6">
            {/* Left Pane: Interactive Verdicts & Controls */}
            <div className="flex-1 flex flex-col bg-surface-container-lowest border border-outline-variant/30 rounded-2xl p-5 shadow-xs overflow-y-auto space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-outline-variant/20">
                <div>
                  <h2 className="text-sm font-bold text-on-surface uppercase tracking-wider">Human Integrity Verdicts</h2>
                  <p className="text-[11px] text-outline">
                    Keyboard shortcuts: select row and tap <kbd className="px-1.5 py-0.5 bg-surface-container-high rounded text-[10px] font-mono font-bold text-primary">P</kbd> for Pass, <kbd className="px-1.5 py-0.5 bg-surface-container-high rounded text-[10px] font-mono font-bold text-amber-600">D</kbd> for Partial, <kbd className="px-1.5 py-0.5 bg-surface-container-high rounded text-[10px] font-mono font-bold text-orange-600">G</kbd> for Degraded, <kbd className="px-1.5 py-0.5 bg-surface-container-high rounded text-[10px] font-mono font-bold text-error">F</kbd> for Fail.
                  </p>
                </div>
                <span className="text-[11px] font-mono font-bold text-primary">{samples.length} Samples</span>
              </div>

              {/* Consistency Check Alerts */}
              {!consistencyResult.valid && (
                <div className="p-3 rounded-xl bg-error/10 border border-error/30 space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-error">
                    <AlertCircle className="w-4 h-4" />
                    <span>Consistency Checks Failed ({consistencyResult.errors.length})</span>
                  </div>
                  <ul className="text-[11px] text-error space-y-0.5 pl-5 list-disc">
                    {consistencyResult.errors.map((err, i) => <li key={i}>{err}</li>)}
                  </ul>
                </div>
              )}

              {consistencyResult.warnings.length > 0 && (
                <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-amber-900">
                    <AlertTriangle className="w-4 h-4" />
                    <span>Notices ({consistencyResult.warnings.length})</span>
                  </div>
                  <ul className="text-[11px] text-amber-800 space-y-0.5 pl-5 list-disc">
                    {consistencyResult.warnings.map((warn, i) => <li key={i}>{warn}</li>)}
                  </ul>
                </div>
              )}

              {/* Interactive Samples List */}
              <div className="space-y-2 flex-1 overflow-y-auto">
                {samples.map((s, idx) => {
                  const isSelected = selectedSampleIndex === idx;
                  return (
                    <div
                      key={idx}
                      onClick={() => setSelectedSampleIndex(idx)}
                      className={`p-3 rounded-xl border transition-all cursor-pointer flex items-center justify-between ${
                        isSelected ? 'bg-primary/5 border-primary shadow-xs' : 'bg-surface-container-low border-outline-variant/30 hover:bg-surface-container'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <span className="w-6 h-6 rounded-full bg-surface-container-high flex items-center justify-center font-mono text-[10px] font-bold text-outline">
                          {s.laneId}
                        </span>
                        <div>
                          <span className="font-bold text-xs text-on-surface block">{s.sampleId}</span>
                          <span className="text-[10px] font-mono text-outline">
                            Conc: {s.concentration !== null ? `${s.concentration} ng/µl` : 'Too Low'} • Yield: {calculateYield(s.concentration, s.volume)} µg
                          </span>
                        </div>
                      </div>

                      {/* Chip Verdict Selectors */}
                      <div className="flex items-center gap-1 flex-wrap justify-end">
                        <button
                          type="button"
                          onClick={e => { e.stopPropagation(); updateVerdict(idx, 'PASS'); }}
                          className={`px-2 py-1 rounded-lg text-[10px] font-bold uppercase transition-all cursor-pointer ${
                            s.verdict === 'PASS' ? 'bg-emerald-600 text-white shadow-2xs' : 'bg-surface-container-high text-outline hover:text-on-surface'
                          }`}
                        >
                          PASS
                        </button>
                        <button
                          type="button"
                          onClick={e => { e.stopPropagation(); updateVerdict(idx, 'Partially Degraded'); }}
                          className={`px-2 py-1 rounded-lg text-[10px] font-bold uppercase transition-all cursor-pointer ${
                            s.verdict === 'Partially Degraded' ? 'bg-amber-600 text-white shadow-2xs' : 'bg-surface-container-high text-outline hover:text-on-surface'
                          }`}
                        >
                          Partial
                        </button>
                        <button
                          type="button"
                          onClick={e => { e.stopPropagation(); updateVerdict(idx, 'Degraded'); }}
                          className={`px-2 py-1 rounded-lg text-[10px] font-bold uppercase transition-all cursor-pointer ${
                            s.verdict === 'Degraded' ? 'bg-orange-600 text-white shadow-2xs' : 'bg-surface-container-high text-outline hover:text-on-surface'
                          }`}
                        >
                          Degraded
                        </button>
                        <button
                          type="button"
                          onClick={e => { e.stopPropagation(); updateVerdict(idx, 'FAIL'); }}
                          className={`px-2 py-1 rounded-lg text-[10px] font-bold uppercase transition-all cursor-pointer ${
                            s.verdict === 'FAIL' ? 'bg-error text-white shadow-2xs' : 'bg-surface-container-high text-outline hover:text-on-surface'
                          }`}
                        >
                          FAIL
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Auto-derived Conclusion Preview with override toggle */}
              <div className="pt-3 border-t border-outline-variant/20 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-on-surface uppercase tracking-wider flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-primary" />
                    <span>Conclusion Text</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      if (!isEditingConclusion) setCustomConclusionText(autoConclusionBullets.join('\n'));
                      setIsEditingConclusion(!isEditingConclusion);
                    }}
                    className="text-[11px] text-primary hover:underline font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <Edit3 className="w-3 h-3" />
                    <span>{isEditingConclusion ? 'Revert to Auto' : 'Edit for this report'}</span>
                  </button>
                </div>

                {isEditingConclusion ? (
                  <textarea
                    value={customConclusionText}
                    onChange={e => setCustomConclusionText(e.target.value)}
                    rows={3}
                    className="w-full p-2.5 rounded-xl border border-outline-variant/40 bg-surface-container-low text-xs font-medium focus:border-primary focus:bg-white outline-none"
                    placeholder="Enter custom conclusion bullets (one per line)..."
                  />
                ) : (
                  <div className="p-2.5 rounded-xl bg-surface-container-low border border-outline-variant/30 text-xs text-on-surface-variant space-y-1">
                    {autoConclusionBullets.map((b, i) => (
                      <p key={i} className="flex items-start gap-1.5">
                        <span className="text-primary font-bold">•</span>
                        <span>{b}</span>
                      </p>
                    ))}
                  </div>
                )}
              </div>

              {/* Optional Note Section (After Conclusion) */}
              <div className="space-y-2 pt-2 border-t border-outline-variant/20">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-on-surface-variant flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-amber-600" /> Optional Note (After Conclusion)
                  </h3>
                  {(showOptionalNote === true || (showOptionalNote === null && autoNoteText !== 'N/A')) ? (
                    <div className="flex items-center gap-2">
                      {!isEditingNote && (
                        <button
                          onClick={() => {
                            setIsEditingNote(true);
                            setShowOptionalNote(true);
                            setCustomNoteText(autoNoteText !== 'N/A' ? autoNoteText : '');
                          }}
                          className="text-xs font-semibold text-primary hover:underline flex items-center gap-1"
                        >
                          <Edit3 className="w-3 h-3" /> Edit Note
                        </button>
                      )}
                      <button
                        onClick={() => {
                          setShowOptionalNote(false);
                          setIsEditingNote(false);
                          setCustomNoteText('');
                        }}
                        className="text-xs font-semibold text-error hover:underline"
                      >
                        Remove Note
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={() => {
                        setShowOptionalNote(true);
                        setIsEditingNote(true);
                        setCustomNoteText(autoNoteText !== 'N/A' ? autoNoteText : '');
                      }}
                      className="text-xs font-semibold text-primary hover:underline flex items-center gap-1"
                    >
                      + Add Optional Note
                    </button>
                  )}
                </div>
                {(showOptionalNote === true || (showOptionalNote === null && autoNoteText !== 'N/A')) ? (
                  isEditingNote ? (
                    <textarea
                      value={customNoteText}
                      onChange={e => setCustomNoteText(e.target.value)}
                      rows={2}
                      placeholder="Enter project-specific note (e.g. Re-sample instructions, special remarks)..."
                      className="w-full p-2.5 rounded-xl border border-primary/50 bg-surface-container-low text-xs font-medium focus:outline-none focus:ring-2 focus:ring-primary/20"
                    />
                  ) : (
                    <div className="p-2.5 rounded-xl bg-amber-50/70 border border-amber-200 text-xs text-amber-900">
                      {autoNoteText}
                    </div>
                  )
                ) : (
                  <p className="text-[11px] text-outline italic">
                    No note will be rendered in the report. Click "+ Add Optional Note" if needed for this project.
                  </p>
                )}
              </div>

              {/* Bottom Action Buttons */}
              <div className="flex justify-between items-center pt-3 border-t border-outline-variant/20">
                <button
                  type="button"
                  onClick={() => setCurrentStep('qubit')}
                  className="px-4 py-2 rounded-xl border border-outline-variant/40 bg-surface-container-low text-xs font-semibold text-outline hover:text-on-surface cursor-pointer"
                >
                  ← Back to Qubit & Samples
                </button>

                <button
                  type="button"
                  onClick={() => setCurrentStep('export')}
                  className="px-6 py-2 rounded-xl bg-primary hover:bg-secondary text-white text-xs font-bold flex items-center gap-2 shadow-sm transition-all cursor-pointer"
                >
                  <span>Proceed to Export</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Right Pane: Live HTML Preview */}
            <div className="flex-1 flex flex-col bg-surface-container-lowest border border-outline-variant/30 rounded-2xl p-4 shadow-xs">
              <div className="flex items-center justify-between pb-2.5 mb-2 border-b border-outline-variant/20">
                <div className="flex items-center gap-2 text-xs font-bold text-on-surface uppercase tracking-wider">
                  <Eye className="w-4 h-4 text-primary" />
                  <span>Live Render Preview (report_qc.ejs)</span>
                </div>
                <span className="px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-700 text-[10px] font-mono font-bold">
                  Instant Synced
                </span>
              </div>
              <iframe
                title="Live QC Report Preview"
                srcDoc={generateIframeHtml()}
                className="w-full flex-1 border border-outline-variant/30 rounded-xl bg-white shadow-inner"
              />
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* SCREEN 3: EXPORT */}
        {/* ========================================================= */}
        {currentStep === 'export' && (
          <div className="max-w-3xl mx-auto space-y-6">
            <div className="bg-surface-container-lowest border border-outline-variant/30 rounded-2xl p-6 shadow-xs space-y-6">
              <div className="flex items-center justify-between pb-3 border-b border-outline-variant/20">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
                    <Download className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-sm font-bold text-on-surface uppercase tracking-wider">Compiled Deliverables Export</h2>
                    <p className="text-[11px] text-outline">Generate verified client-ready HTML, vector PDF, and editable Word documents</p>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-surface-container-high text-primary font-mono text-[10px] font-bold">
                  NGS-{ngsId}
                </span>
              </div>

              {/* 4 Download Action Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* HTML Report */}
                <div className="p-4 rounded-xl border border-outline-variant/30 bg-surface-container-low hover:bg-surface-container transition-all flex flex-col justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center shrink-0">
                      <FileText className="w-5 h-5" />
                    </div>
                    <div>
                      <span className="text-xs font-bold text-on-surface block">Standalone HTML (.html)</span>
                      <p className="text-[11px] text-outline mt-0.5">Self-contained browser file with embedded base64 assets</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleTriggerGenerate('html')}
                    disabled={isGenerating}
                    className="w-full py-2 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-2 shadow-2xs transition-all cursor-pointer disabled:opacity-50"
                  >
                    {isGenerating && generatingFormat === 'html' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                    <span>Download HTML Report</span>
                  </button>
                </div>

                {/* PDF Report */}
                <div className="p-4 rounded-xl border border-outline-variant/30 bg-surface-container-low hover:bg-surface-container transition-all flex flex-col justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                      <Printer className="w-5 h-5" />
                    </div>
                    <div>
                      <span className="text-xs font-bold text-on-surface block">Vector PDF Document (.pdf)</span>
                      <p className="text-[11px] text-outline mt-0.5">Exact 2-page print layout for regulated client presentation</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleTriggerGenerate('pdf')}
                    disabled={isGenerating}
                    className="w-full py-2 px-3 rounded-lg bg-primary hover:bg-secondary text-white text-xs font-bold flex items-center justify-center gap-2 shadow-2xs transition-all cursor-pointer disabled:opacity-50"
                  >
                    {isGenerating && generatingFormat === 'pdf' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Printer className="w-3.5 h-3.5" />}
                    <span>Download / Print PDF</span>
                  </button>
                </div>

                {/* Word DOCX Report */}
                <div className="p-4 rounded-xl border border-outline-variant/30 bg-surface-container-low hover:bg-surface-container transition-all flex flex-col justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-xl bg-blue-500/10 text-blue-600 flex items-center justify-center shrink-0">
                      <FileText className="w-5 h-5" />
                    </div>
                    <div>
                      <span className="text-xs font-bold text-on-surface block">Microsoft Word (.docx)</span>
                      <p className="text-[11px] text-outline mt-0.5">Formatted native Word doc with all tables and callout boxes</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleTriggerGenerate('docx')}
                    disabled={isGenerating}
                    className="w-full py-2 px-3 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center justify-center gap-2 shadow-2xs transition-all cursor-pointer disabled:opacity-50"
                  >
                    {isGenerating && generatingFormat === 'docx' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                    <span>Download Word (.docx)</span>
                  </button>
                </div>

                {/* Raw QC JSON */}
                <div className="p-4 rounded-xl border border-outline-variant/30 bg-surface-container-low hover:bg-surface-container transition-all flex flex-col justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-xl bg-purple-500/10 text-purple-600 flex items-center justify-center shrink-0">
                      <FileSpreadsheet className="w-5 h-5" />
                    </div>
                    <div>
                      <span className="text-xs font-bold text-on-surface block">Normalized QC Data (.json)</span>
                      <p className="text-[11px] text-outline mt-0.5">Source-of-truth JSON artifact preserving full run audit</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleDownloadJson}
                    className="w-full py-2 px-3 rounded-lg bg-surface-container-high hover:bg-surface-container-highest text-on-surface border border-outline-variant/40 text-xs font-bold flex items-center justify-center gap-2 shadow-2xs transition-all cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download QC JSON</span>
                  </button>
                </div>
              </div>

              {/* Ready Deliverables Tray if generated */}
              {downloadableFiles.length > 0 && (
                <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 space-y-2">
                  <span className="text-xs font-bold text-emerald-800 block">Generated Files Ready in Storage:</span>
                  <div className="flex flex-wrap gap-2">
                    {downloadableFiles.map((file, i) => (
                      <a
                        key={i}
                        href={file.url}
                        download={file.name}
                        className="px-3 py-1.5 rounded-lg bg-white border border-emerald-300 text-xs font-semibold text-emerald-900 hover:bg-emerald-600 hover:text-white transition-all shadow-2xs flex items-center gap-1.5"
                      >
                        <Download className="w-3 h-3" />
                        <span>{file.name}</span>
                      </a>
                    ))}
                  </div>
                </div>
              )}

              {/* Bottom Nav */}
              <div className="flex justify-between items-center pt-3 border-t border-outline-variant/20">
                <button
                  type="button"
                  onClick={() => setCurrentStep('review')}
                  className="px-4 py-2 rounded-xl border border-outline-variant/40 bg-surface-container-low text-xs font-semibold text-outline hover:text-on-surface cursor-pointer"
                >
                  ← Back to Review
                </button>

                <button
                  type="button"
                  onClick={onBackToHome}
                  className="px-6 py-2 rounded-xl bg-surface-container-high hover:bg-surface-container-highest text-on-surface border border-outline-variant/40 text-xs font-bold cursor-pointer"
                >
                  Back to Workspace Home
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Paste Qubit CSV / Excel List Modal */}
      {showPasteModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-surface-container-lowest border border-outline-variant/30 rounded-2xl p-6 max-w-xl w-full shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-outline-variant/20">
              <div className="flex items-center gap-2">
                <TableIcon className="w-5 h-5 text-primary" />
                <h3 className="text-sm font-bold text-on-surface uppercase tracking-wider">Paste Qubit Data or Sample List</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowPasteModal(false)}
                className="text-outline hover:text-on-surface"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-outline">
              Paste spreadsheet data from Excel or Qubit CSV export. Column headers like <code className="text-primary font-mono font-bold">Sample ID</code>, <code className="text-primary font-mono font-bold">Concentration</code>, <code className="text-primary font-mono font-bold">Volume</code> are detected automatically.
            </p>

            <textarea
              value={pastedText}
              onChange={e => setPastedText(e.target.value)}
              rows={8}
              className="w-full p-3 rounded-xl border border-outline-variant/40 bg-surface-container-low font-mono text-xs focus:border-primary focus:bg-white outline-none"
              placeholder={`Sample ID\tConcentration (ng/µl)\tVolume (µl)\nS1\t45.5\t50\nS2\tToo Low\t50`}
            />

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowPasteModal(false)}
                className="px-4 py-2 rounded-xl border border-outline-variant/40 bg-surface-container-low text-xs font-semibold text-outline hover:text-on-surface cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleProcessPastedData}
                className="px-5 py-2 rounded-xl bg-primary hover:bg-secondary text-white text-xs font-bold shadow-2xs cursor-pointer"
              >
                Parse & Import Samples
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

