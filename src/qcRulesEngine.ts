import { QCReport, QCSampleRow } from './types/qcReport.js';

/**
 * Calculates yield from concentration (ng/µl) and volume (µl).
 * Yield = (concentration * volume) / 1000 µg.
 * Returns "-" if concentration is null or invalid.
 */
export function calculateYield(concentration: number | null | undefined, volume: number | null | undefined, decimals: number = 2): string {
  if (concentration === null || concentration === undefined || isNaN(concentration) || concentration <= 0) {
    return '-';
  }
  const vol = volume && !isNaN(volume) ? volume : 0;
  const yieldUg = (concentration * vol) / 1000;
  return Number(yieldUg.toFixed(decimals)).toString();
}

/**
 * Normalizes PI Name to ensure proper spacing and standard title format.
 * e.g. "Dr.Gulshan Kumar" -> { title: "Dr.", name: "Gulshan Kumar", fullName: "Dr. Gulshan Kumar" }
 */
export function normalizePIName(rawName: string, defaultTitle: string = 'Dr.'): { title: string; name: string; fullName: string } {
  if (!rawName) return { title: defaultTitle, name: '', fullName: defaultTitle };
  const trimmed = rawName.trim();
  const titleMatch = trimmed.match(/^(Dr|Mr|Ms|Mrs|Prof)\.?\s*(.*)$/i);
  if (titleMatch) {
    const title = titleMatch[1].charAt(0).toUpperCase() + titleMatch[1].slice(1).toLowerCase() + '.';
    const name = titleMatch[2].trim();
    return { title, name, fullName: `${title} ${name}` };
  }
  return { title: defaultTitle, name: trimmed, fullName: `${defaultTitle} ${trimmed}` };
}

/**
 * Formats date into standard DD/MM/YYYY.
 */
export function formatQCDate(dateStr: string): string {
  if (!dateStr) return '';
  const trimmed = dateStr.trim();
  // Match ISO YYYY-MM-DD
  if (/^\d{4}-\d{1,2}-\d{1,2}$/.test(trimmed)) {
    const [y, m, d] = trimmed.split('-');
    return `${d.padStart(2, '0')}/${m.padStart(2, '0')}/${y}`;
  }
  // Match DD/MM/YYYY or D/M/YYYY
  const parts = trimmed.split('/');
  if (parts.length === 3) {
    const [d, m, y] = parts;
    return `${d.padStart(2, '0')}/${m.padStart(2, '0')}/${y}`;
  }
  return trimmed;
}

/**
 * Generates standardized extraction method text.
 */
export function generateExtractionMethodText(report: QCReport): string {
  if (report.extraction?.customMethodText) {
    return report.extraction.customMethodText;
  }
  if (report.extraction?.mode === 'received') {
    return `${report.analyte || 'DNA'} samples were received.`;
  }
  const count = report.totalSamples || (report.samples ? report.samples.length : 1);
  const isPlural = count > 1;
  const sampleWord = isPlural ? 'samples' : 'sample';
  const wasWere = isPlural ? 'were' : 'was';
  const defaultMethod = (report.analyte || 'DNA') === 'DNA' ? 'CTAB extraction method' : 'TRIzol extraction method';
  const method = report.extraction?.method || defaultMethod;
  const sampleType = report.sampleType || 'given';

  let text = `${report.analyte || 'DNA'} ${sampleWord} ${wasWere} extracted from ${sampleType} ${sampleWord} using the ${method}.`;
  if (report.extraction?.attempts && report.extraction.attempts > 1) {
    const attemptWord = report.extraction.attempts === 2 ? 'twice' : `${report.extraction.attempts} times`;
    text += ` Extraction was attempted ${attemptWord}.`;
  }
  return text;
}

/**
 * Generates quantitation and integrity method bullets with proper spelling fixes:
 * "Fluorometer" (not "Flourometer"), "performed" (not "preformed"), "analyzed" (not "analysed").
 */
export function generateQuantMethodBullets(report: QCReport): string[] {
  const count = report.totalSamples || (report.samples ? report.samples.length : 1);
  const isPlural = count > 1;
  const sampleWord = isPlural ? 'samples' : 'sample';
  const wasWere = isPlural ? 'were' : 'was';
  const agarose = report.gel?.agarosePercent ? report.gel.agarosePercent.toFixed(1) : '1.0';

  const bullets = [
    `${report.analyte || 'DNA'} ${sampleWord} ${wasWere} quantified by Qubit® 4.0 Fluorometer.`,
    `${report.analyte || 'DNA'} ${sampleWord} ${wasWere} analyzed on ${agarose}% agarose gel (Figure 1).`
  ];

  if (report.quant?.nanodropIncluded) {
    bullets.push('QC has been performed using NanoDrop, and the corresponding data is provided below.');
  }

  return bullets;
}

/**
 * Deterministically generates conclusion bullets according to verdicts and options.
 */
export function generateConclusionBullets(report: QCReport): string[] {
  if (report.extras?.customConclusionBullets && report.extras.customConclusionBullets.length > 0) {
    return report.extras.customConclusionBullets;
  }

  if (report.showRemarksColumn === false) {
    // Viral best-effort case (e.g. NGS-260326)
    return [
      'The agarose gel profile does not allow an assessment of the presence or absence of viral nucleic acid due to low viral load or host genomic background. Therefore, the presence or absence of viral nucleic acid cannot be confirmed at this stage.',
      'Sequencing will be performed on a best-effort basis. Applicable sequencing charges will remain payable regardless of whether viral nucleic acid is detected or whether the sequencing generates the expected results.'
    ];
  }

  const sampleRows = report.samples || [];
  const fails = sampleRows.filter(s => s.verdict === 'FAIL');
  const partials = sampleRows.filter(s => s.verdict === 'Partially Degraded');
  const degradeds = sampleRows.filter(s => s.verdict === 'Degraded');
  const passes = sampleRows.filter(s => s.verdict === 'PASS');
  const bullets: string[] = [];
  const count = report.totalSamples || sampleRows.length;
  const isPlural = count > 1;

  // Case 1: All PASS
  if (fails.length === 0 && partials.length === 0 && degradeds.length === 0) {
    bullets.push(isPlural ? `All ${report.analyte} samples PASSED QC criteria.` : `The ${report.analyte} sample PASSED the QC criteria.`);
    if (report.extras.identification) {
      bullets.push(`QC passed ${report.analyte} sample was subjected to identification using ${report.extras.identification.primer}.`);
      bullets.push(`Based on BLAST analysis, the sample was showing ${report.extras.identification.organism}.`);
      bullets.push('Client confirmation required to proceed further for library preparation and sequencing.');
    } else {
      bullets.push('QC passed Samples will be processed further for library preparation and sequencing.');
    }
    return bullets;
  }

  // Case 2: All FAIL
  if (passes.length === 0 && partials.length === 0 && degradeds.length === 0) {
    bullets.push(isPlural ? `All ${report.analyte} samples FAILED QC criteria.` : `The sample FAILED QC criteria.`);
    return bullets;
  }

  // Case 3: Majority FAIL, minority PASS (e.g. NGS-260395)
  if (passes.length > 0 && fails.length > passes.length && partials.length === 0 && degradeds.length === 0) {
    const passNums = passes.map(s => s.sn).join(', ');
    bullets.push(`All ${report.analyte} samples FAILED QC, except sample No (${passNums}) which is QC PASSED.`);
    return bullets;
  }

  // Case 4: General PASS with FAIL exceptions and/or Partially Degraded / Degraded
  if (fails.length > 0) {
    const failNums = fails.map(s => s.sn).join(',');
    bullets.push(`All ${report.analyte} samples PASSED QC criteria except sample no. (${failNums})`);
  } else if (passes.length > 0) {
    bullets.push(`All ${report.analyte} samples PASSED QC criteria.`);
  }

  if (partials.length > 0) {
    const partialNums = partials.map(s => s.sn).join(',');
    bullets.push(`Processing ahead with a partially degraded sample can have the risk of losing transcripts. Client confirmation is required to proceed further for sample no. (${partialNums}).`);
  }

  if (degradeds.length > 0) {
    const degradedNums = degradeds.map(s => s.sn).join(',');
    bullets.push(`Sample no. (${degradedNums}) showed degraded ${report.analyte} profile. Processing ahead with degraded samples can have the risk of losing transcripts. Client confirmation is required to proceed further for sample no. (${degradedNums}).`);
  }

  if (passes.length > 0 || partials.length > 0 || degradeds.length > 0) {
    bullets.push('QC passed Samples will be processed further for library preparation and sequencing.');
  }

  return bullets;
}

/**
 * Deterministically generates Note text according to verdicts and options.
 */
export function generateNoteText(report: QCReport): string {
  if (report.extras?.customNote !== undefined && report.extras.customNote !== null && report.extras.customNote !== '') {
    return report.extras.customNote;
  }

  if (report.showRemarksColumn === false) {
    return 'N/A';
  }

  const sampleRows = report.samples || [];
  const fails = sampleRows.filter(s => s.verdict === 'FAIL');
  const passes = sampleRows.filter(s => s.verdict === 'PASS');
  const partials = sampleRows.filter(s => s.verdict === 'Partially Degraded');
  const degradeds = sampleRows.filter(s => s.verdict === 'Degraded');

  if (passes.length === 0 && partials.length === 0 && degradeds.length === 0 && fails.length > 0) {
    return 'RE-SAMPLE REQUIRED';
  }

  if (fails.length > 0 && passes.length > 0 && fails.length > passes.length) {
    return 'All the samples are QC Failed due to low concentration.\nResampling is required for the QC failed Samples.';
  }

  if (fails.length > 0) {
    return 'Resampling is required for the QC failed Samples.';
  }

  return 'N/A';
}

/**
 * Splits samples into 1 or 2 column pairs for the gel lane mapping table.
 */
export function partitionLaneTable(samples: QCSampleRow[], columns: 1 | 2 = 1): Array<{ col1: QCSampleRow; col2?: QCSampleRow }> {
  if (columns === 1 || samples.length <= 10) {
    return samples.map(s => ({ col1: s }));
  }
  const half = Math.ceil(samples.length / 2);
  const left = samples.slice(0, half);
  const right = samples.slice(half);
  const pairs: Array<{ col1: QCSampleRow; col2?: QCSampleRow }> = [];
  for (let i = 0; i < half; i++) {
    pairs.push({
      col1: left[i],
      col2: right[i] || undefined
    });
  }
  return pairs;
}
