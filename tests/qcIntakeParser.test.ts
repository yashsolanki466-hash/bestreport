import { describe, it, expect } from 'vitest';
import { parseQubitCsv, parseSampleListPaste, mergeSamplesWithQubit } from '../src/qcIntakeParser.js';

describe('QC Intake Parser - Qubit CSV & Sample Paste Tests', () => {
  it('parses standard Qubit CSV with typical lab headers', () => {
    const csv = `Sample ID,Concentration (ng/µl),Volume (µl ),Yield (µg),Remarks
MRSA 33591 Untreated S1,13.2,60,0.8,QC PASS
MRSA 33591 + IID-9 S1,15.4,60,0.9,QC PASS
MRSA 33591 + SA-78 S1,Too Low,60,-,QC FAIL`;

    const res = parseQubitCsv(csv);
    expect(res.samples.length).toBe(3);
    expect(res.detectedDelimiter).toBe(',');

    expect(res.samples[0].sampleId).toBe('MRSA 33591 Untreated S1');
    expect(res.samples[0].concentration).toBe(13.2);
    expect(res.samples[0].volume).toBe(60);
    expect(res.samples[0].verdict).toBe('PASS');

    // "Too Low" sample
    expect(res.samples[2].sampleId).toBe('MRSA 33591 + SA-78 S1');
    expect(res.samples[2].concentration).toBeNull();
    expect(res.samples[2].concentrationFlag).toBe('TOO_LOW');
    expect(res.samples[2].verdict).toBe('FAIL');
  });

  it('parses Qubit 4 fluorometer instrument export with preambles and units', () => {
    const instrumentCsv = `Model,Qubit 4.0 Fluorometer
Date,2026-09-02 14:32:00
Assay,Qubit 1X dsDNA HS Assay

Test Name,Original sample conc.,Units,Volume (uL)
Standard 1,10.0,ng/uL,10
Standard 2,200.0,ng/uL,10
C2C12 WT P17,82.6 ng/uL,ng/uL,50
C2C12 CRISPR-1 P23,64.2 ng/uL,ng/uL,50
C2C12 CRISPR-2 P25,71.0 ng/uL,ng/uL,50`;

    const res = parseQubitCsv(instrumentCsv);
    // Skips calibration standards
    expect(res.samples.length).toBe(3);
    expect(res.samples[0].sampleId).toBe('C2C12 WT P17');
    expect(res.samples[0].concentration).toBe(82.6);
    expect(res.samples[0].volume).toBe(50);
    expect(res.samples[0].verdict).toBe('PASS');
  });

  it('detects tab-delimited paste from Excel automatically', () => {
    const tsv = `Sample\tQubit Conc\tVol\tStatus
S1\t45.5\t50\tQC PASS
S2\t< 0.5\t50\tQC FAIL
S3\t120.0\t50\tPartially Degraded`;

    const res = parseQubitCsv(tsv);
    expect(res.detectedDelimiter).toBe('\t');
    expect(res.samples.length).toBe(3);
    expect(res.samples[1].concentration).toBeNull();
    expect(res.samples[1].verdict).toBe('FAIL');
    expect(res.samples[2].verdict).toBe('Partially Degraded');
  });

  it('parses pasted sample list and strips headers', () => {
    const paste = `Sample Name
LP1
LP2
LP3
"LP4"`;
    const names = parseSampleListPaste(paste);
    expect(names).toEqual(['LP1', 'LP2', 'LP3', 'LP4']);
  });

  it('merges sample list with Qubit records seamlessly', () => {
    const sampleNames = ['SampleA', 'SampleB', 'SampleC'];
    const qubitSamples = [
      { sn: 1, sampleId: 'sampleb', concentration: 94.2, volume: 50, verdict: 'PASS' as const },
      { sn: 2, sampleId: 'samplea', concentration: 15.5, volume: 50, verdict: 'PASS' as const },
      { sn: 3, sampleId: 'samplec', concentration: null, concentrationFlag: 'TOO_LOW' as const, volume: 50, verdict: 'FAIL' as const }
    ];

    const merged = mergeSamplesWithQubit(sampleNames, qubitSamples);
    expect(merged.length).toBe(3);
    // Should preserve order of sampleNames while matching concentrations by ID
    expect(merged[0].sampleId).toBe('SampleA');
    expect(merged[0].concentration).toBe(15.5);
    expect(merged[1].sampleId).toBe('SampleB');
    expect(merged[1].concentration).toBe(94.2);
    expect(merged[2].sampleId).toBe('SampleC');
    expect(merged[2].concentration).toBeNull();
    expect(merged[2].verdict).toBe('FAIL');
  });

  it('parses all 24 headerless Excel rows without dropping the first row', () => {
    const rows = [
      'WD1\t195\t50\t9.75\tQC PASS',
      'WI1\t200\t50\t10\tQC PASS',
      'WC1\t171\t50\t8.55\tQC PASS',
      'WIC1\t157\t50\t7.85\tQC PASS',
      'WD2\t312\t50\t15.6\tQC PASS',
      'WI2\t142\t50\t7.1\tQC PASS',
      'WC2\t117\t50\t5.85\tQC PASS',
      'WIC2\t122\t50\t6.1\tQC PASS',
      'WD3\t232\t50\t11.6\tQC PASS',
      'WI3\t195\t50\t9.75\tQC PASS',
      'WC3\t149\t50\t7.45\tQC PASS',
      'WIC3\t202\t50\t10.1\tQC PASS',
      'AD1\t294\t50\t14.7\tQC PASS',
      'AI1\t89.4\t50\t4.47\tQC PASS',
      'AC1\t198\t50\t9.9\tQC PASS',
      'AIC1\t133\t50\t6.65\tQC PASS',
      'AD2\t264\t50\t13.2\tQC PASS',
      'AI2\t320\t50\t16\tQC PASS',
      'AC2\t242\t50\t12.1\tQC PASS',
      'AIC2\t125\t50\t6.25\tQC PASS',
      'AD3\t107\t50\t5.35\tQC PASS',
      'AI3\t218\t50\t10.9\tQC PASS',
      'AC3\t127\t50\t6.35\tQC PASS',
      'AIC3\t81.8\t50\t4.09\tQC PASS'
    ].join('\n');

    const res = parseQubitCsv(rows);
    expect(res.headerRowIndex).toBe(-1);
    expect(res.samples.length).toBe(24);
    expect(res.samples[0].sampleId).toBe('WD1');
    expect(res.samples[0].concentration).toBe(195);
    expect(res.samples[0].volume).toBe(50);
    expect(res.samples[0].verdict).toBe('PASS');
    expect(res.samples[23].sampleId).toBe('AIC3');
    expect(res.samples[23].concentration).toBe(81.8);
  });
});

