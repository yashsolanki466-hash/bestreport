export type QCAnalyte = 'DNA' | 'RNA';
export type QCExtractionMode = 'extracted' | 'received';
export type QCVerdict = 'PASS' | 'Partially Degraded' | 'Degraded' | 'FAIL';
export type QCConcentrationFlag = 'TOO_LOW' | 'NORMAL';

export interface QCPIName {
  title?: string; // e.g. "Dr.", "Mr.", "Prof."
  name: string;   // e.g. "Sudharson Narayanan"
}

export interface QCExtractionInfo {
  mode: QCExtractionMode;       // 'extracted' or 'received'
  method?: string;              // e.g. "CTAB extraction method", "TRIzol isolation method"
  attempts?: number;            // default 1, e.g. 2 for 240307
  customMethodText?: string;    // optional manual override
}

export interface QCQuantInfo {
  instrument: string;           // "Qubit® 4.0 Fluorometer"
  nanodropIncluded: boolean;    // true if NanoDrop data/screenshots attached
}

export interface QCGelImageInfo {
  id: string;
  file: string;                 // Path or Base64 data URL
  caption: string;              // e.g. "Figure 01. QC on 1.0 % agarose gel (L- Hind III DNA Ladder)"
  laneRange?: string;           // e.g. "Lanes 1-18" if multi-strip
  laneHeaders?: [string, string];
  laneRows?: Array<{ laneId: string; sampleName: string }>;
}

export interface QCGelInfo {
  agarosePercent: number;       // default 1.0
  ladder?: string;              // e.g. "Hind III DNA Ladder", "100 BP Ladder", or undefined
  images: QCGelImageInfo[];
}

export interface QCSampleRow {
  sn: number;                   // 1-based index
  laneId: string;               // "1", "2", "L", etc.
  sampleId: string;             // Client sample name
  poolId?: string | null;       // Grouping / Pool name with rowspan (e.g. NGS-260150)
  concentration: number | null; // null if "Too Low"
  concentrationFlag?: QCConcentrationFlag;
  volume: number;               // in µl (e.g. 50 or 60)
  verdict?: QCVerdict;          // PASS | Partially Degraded | FAIL (optional if viral)
  verdictReason?: string | null;// Required if overriding threshold
  remarks?: string;             // Custom remarks text
  nanodropConcentration?: number | null;
  nanodropA260_A280?: number | null;
  nanodropA260_A230?: number | null;
}

export interface QCExtras {
  identification?: {
    primer: string;             // e.g. "16s universal primers"
    organism: string;           // e.g. "Lactococcus garvieae" (italicized in report)
  } | null;
  nanodropImages?: string[];
  clientQueryResponse?: {
    issueSummary: string;
    explanation: string;
    originalGelImage?: string;
  } | null;
  customConclusionBullets?: string[] | null;
  customNote?: string | null;
}

export interface QCReport {
  ngsId: string;                // e.g. "260155" or "260213"
  revision: number;             // 0 for original, 1 for _re1, 2 for _re2
  reportDate: string;           // Standardized DD/MM/YYYY
  pi: QCPIName;
  sampleType: string;           // e.g. "PELLETED Cell", "Tissue", "Fish Larvae"
  totalSamples: number;
  projectTitle: string;         // e.g. "Whole Genome Sequencing & Analysis on Illumina Platforms"
  analyte: QCAnalyte;
  extraction: QCExtractionInfo;
  quant: QCQuantInfo;
  gel: QCGelInfo;
  showRemarksColumn: boolean;   // false for viral reports where gel cannot judge
  samples: QCSampleRow[];
  extras: QCExtras;
  template?: string;            // 'default' | 'viral' | 'query_response'
}

export interface QCConsistencyResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

