import { QCReport, QCConsistencyResult } from './types/qcReport.js';

/**
 * Validates cross-table coherence, text consistency, and logical integrity of a QCReport.
 * Returns errors (which block export) and warnings (which require user acknowledgement).
 */
export function checkQCConsistency(report: QCReport): QCConsistencyResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  // 1. Sample count verification
  const actualSampleCount = report.samples.length;
  if (report.totalSamples !== actualSampleCount) {
    errors.push(
      `Total sample count in Project General Information (${report.totalSamples}) does not match the number of sample rows (${actualSampleCount}).`
    );
  }

  // 2. Duplicate or empty Sample IDs
  const sampleIdMap = new Map<string, number[]>();
  report.samples.forEach((sample, idx) => {
    const sid = (sample.sampleId || '').trim();
    if (!sid) {
      errors.push(`Row ${sample.sn || idx + 1} has an empty Sample ID.`);
    } else {
      const existing = sampleIdMap.get(sid) || [];
      existing.push(sample.sn || idx + 1);
      sampleIdMap.set(sid, existing);
    }

    const lid = (sample.laneId || '').trim();
    if (!lid) {
      errors.push(`Row ${sample.sn || idx + 1} (${sample.sampleId}) has an empty Lane ID.`);
    }
  });

  sampleIdMap.forEach((rows, sid) => {
    if (rows.length > 1) {
      errors.push(`Duplicate Sample ID "${sid}" found in rows: ${rows.join(', ')}.`);
    }
  });

  // 3. Extraction method text vs sample type check
  if (report.extraction.mode === 'extracted' && report.extraction.customMethodText) {
    const text = report.extraction.customMethodText.toLowerCase();
    const st = (report.sampleType || '').toLowerCase().trim();
    if (st && st !== 'tissue' && text.includes('tissue samples') && !text.includes(st)) {
      errors.push(
        `Method text states "Tissue samples" but Project General Information specifies Sample Type as "${report.sampleType}".`
      );
    }
  }

  // 4. Gel integrity and verdicts parity
  if (report.showRemarksColumn) {
    const fails = report.samples.filter(s => s.verdict === 'FAIL');
    const partials = report.samples.filter(s => s.verdict === 'Partially Degraded');
    const degradeds = report.samples.filter(s => s.verdict === 'Degraded');
    const passes = report.samples.filter(s => s.verdict === 'PASS');

    // Check conclusion text parity if custom bullets are provided
    if (report.extras.customConclusionBullets && report.extras.customConclusionBullets.length > 0) {
      const fullConclusion = report.extras.customConclusionBullets.join(' ');

      // Check if partially degraded samples were omitted from conclusion
      if (partials.length > 0) {
        const missingPartials = partials.filter(p => !fullConclusion.includes(String(p.sn)));
        if (missingPartials.length > 0) {
          errors.push(
            `Partially Degraded sample no. (${missingPartials.map(p => p.sn).join(', ')}) are missing from the conclusion text.`
          );
        }
      }

      // Check if degraded samples were omitted from conclusion
      if (degradeds.length > 0) {
        const missingDegradeds = degradeds.filter(d => !fullConclusion.includes(String(d.sn)));
        if (missingDegradeds.length > 0) {
          errors.push(
            `Degraded sample no. (${missingDegradeds.map(d => d.sn).join(', ')}) are missing from the conclusion text.`
          );
        }
      }

      // Check if FAIL samples were omitted from exception list
      if (fails.length > 0 && passes.length > 0) {
        const missingFails = fails.filter(f => !fullConclusion.includes(String(f.sn)));
        if (missingFails.length > 0) {
          errors.push(
            `QC FAIL sample no. (${missingFails.map(f => f.sn).join(', ')}) are missing from the conclusion exception list.`
          );
        }
      }
    }

    // 5. Note contradiction check
    const note = (report.extras.customNote || '').toLowerCase();
    if (note) {
      const claimsAllFailed = note.includes('all the samples are qc failed') || note.includes('all samples failed');
      if (claimsAllFailed && passes.length > 0) {
        errors.push(
          `Note states that all samples failed QC, which contradicts ${passes.length} passing sample(s) in the table.`
        );
      }
    }

    // 6. "Too Low" concentration consistency
    report.samples.forEach(s => {
      const isTooLow = s.concentration === null || s.concentrationFlag === 'TOO_LOW' || (s.concentration !== null && s.concentration <= 0);
      if (isTooLow && s.verdict === 'PASS') {
        errors.push(
          `Sample "${s.sampleId}" (Row ${s.sn}) has "Too Low" concentration but is marked "QC PASS".`
        );
      }
      if (isTooLow && s.verdict === 'Partially Degraded' && !s.verdictReason) {
        warnings.push(
          `Sample "${s.sampleId}" (Row ${s.sn}) has "Too Low" concentration and is marked "Partially Degraded" without an override reason.`
        );
      }
    });
  }

  // 7. NanoDrop vs Qubit divergence warning
  report.samples.forEach(s => {
    if (s.concentration && s.nanodropConcentration) {
      if (s.nanodropConcentration > s.concentration * 3) {
        warnings.push(
          `Sample "${s.sampleId}": NanoDrop reading (${s.nanodropConcentration} ng/µl) is >3x higher than Qubit reading (${s.concentration} ng/µl). Consider adding the Qubit vs NanoDrop explanation note.`
        );
      }
    }
  });

  return {
    valid: errors.length === 0,
    errors,
    warnings
  };
}

