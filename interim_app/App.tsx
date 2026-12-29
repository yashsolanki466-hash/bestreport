import React, { useState, useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import * as XLSX from 'xlsx';
import logo from './assets/logo.png';
import { CheckCircle2, FileText, LayoutDashboard, List, Settings, FileSpreadsheet, Beaker, RotateCcw, RefreshCw, Eye, EyeOff, FileArchive, SlidersHorizontal } from 'lucide-react';
import FileManager from './components/FileManager';
import SidebarNavigation from './components/SidebarNavigation';
import ReviewScreen from './components/ReviewScreen';
import MethodsScreen from './components/MethodsScreen';
import ExportScreen from './components/ExportScreen';
import QCReportBuilder from './components/QCReportBuilder';

// Helper functions for client-side Excel parsing
function normCol(c: string): string {
  return c
    .toLowerCase()
    .replace(/%/g, 'pct')
    .replace(/[^a-z0-9]+/g, '');
}

function pickColumn(row: Record<string, unknown>, aliases: string[]): unknown {
  if (!row || aliases.length === 0) return undefined;
  const normMap: Record<string, string> = {};
  for (const col of Object.keys(row)) {
    normMap[normCol(col)] = col;
  }
  for (const alias of aliases) {
    const key = normMap[normCol(alias)];
    if (key !== undefined && row[key] !== undefined && row[key] !== '') {
      return row[key];
    }
  }
  for (const alias of aliases) {
    const nc = normCol(alias);
    const matchedKey = Object.keys(row).find((c) => normCol(c).includes(nc));
    if (matchedKey !== undefined && row[matchedKey] !== undefined && row[matchedKey] !== '') {
      return row[matchedKey];
    }
  }
  return undefined;
}

// Interfaces
interface QubitRow {
  sample_id: string;
  conc: string;
  vol: string;
  yield: string;
  remarks: string;
  qc_status: 'PASS' | 'FAIL' | 'WARN';
}

interface LaneRow {
  lane: string;
  sample: string;
}

interface TapeStationImage {
  sample_id: string;
  src: string;
}

interface CustomPage {
  id: string;
  title: string;
  content: string;
}

interface ReportPage {
  id: string;
  title: string;
  hidden: boolean;
  type: 'cover' | 'project' | 'samples' | 'gel' | 'tapestation' | 'conclusions' | 'custom';
  customId?: string;
}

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

const STATIC_TEMPLATES: StaticContentTemplate[] = [
  {
    id: 'kapa',
    name: 'KAPA mRNA HyperPrep Kit',
    description: 'Standard mRNA enrichment workflow utilizing the KAPA mRNA HyperPrep Kit (CAT #KK8581) with In-house RNA isolation method.',
    diffExplanation: 'Uses KAPA mRNA HyperPrep Kit (500-1000 ng input), In-house RNA isolation, and Novaseq X Plus sequencing (~8-10GB/sample). No separate Cluster Gen section.',
    rnaExtractionHeader: 'Isolation and Quantitative analysis of RNA:',
    rnaExtractionContent: 'RNA were isolated from given samples by RNA isolation using In-house method. RNA quantity was measured using Qubit® 4.0 fluorometer and quality were analyzed by using agarose gel.',
    libraryPrepHeader: 'Preparation of library:',
    libraryPrepContent: 'The paired-end sequencing library was prepared using KAPA mRNA HyperPrep Kit for Illumina. (CAT #KK8581). The library preparation process was initiated with 500-1000 ng input. mRNA enrichment was performed as per user manual and mRNA was subjected to fragmentation, first & second-strand cDNA synthesis, end-repair, 3´ adenylating, adapter ligation, selective enrichment of adapter-ligated DNA fragments through PCR amplification, followed by validation of Library on Agilent 4150 tape station. The final library was pooled with other samples, denatured & loaded on to flow cell. On the flow cell, cluster generation & sequencing was performed using Illumina Novaseq X Plus platform to generate 2×150bp paired-end (PE) read',
    sequencingHeader: 'Cluster Generation and Sequencing:',
    sequencingContent: 'After obtaining the Qubit concentration for the library and the mean peak size from Tape Station profile, library will be loaded onto Illumina Novaseq X Plus for cluster generation and sequencing. Paired-End sequencing allows the template fragments to be sequenced in both the forward and reverse directions. The library molecules will bind to complementary adapter oligos on flow cell. The adapters are designed to allow selective cleavage of the forward strands after re-synthesis of the reverse strand during sequencing. The copied reverse strand is then used to sequence from the opposite end of the fragment.',
    qcDescriptionHeader: 'Quantity and quality check (QC) of library on Agilent Tape Station 4150:',
    qcDescriptionContent: 'The amplified libraries were analyzed on TapeStation 4150 (Agilent Technologies) using HSD100 ScreenTape® as per manufacturer\'s instructions.',
    conclusionHeader: 'Conclusions:',
    conclusionContent: '- The libraries were prepared from the samples by KAPA mRNA HyperPrep Kit for Illumina (CAT #KK8581).\n- The average size of libraries is 465bp, 491bp, 424bp, 443bp, 368bp, 441bp and 436bp respectively for samples S1, S2, F1, F2, SF2, C1 and C2.\n- The libraries were sequenced on Illumina Novaseq X Plus platform (2 x 150 bp chemistry) to generate ~8-10GB data/Sample.'
  },
  {
    id: 'bacteria',
    name: 'NGS_RNA-Ribo-Bacteria',
    description: 'Bacterial ribodepletion workflow using the NEBNext® Ultra™ RNA Kit (NEB #E7770) combined with bacterial-specific ribodepletion (Cat.no. NEB #E7850X).',
    diffExplanation: 'Uses NEBNext Ultra RNA Kit (1000 ng input) with bacterial ribodepletion (NEB #E7850X), Trizol RNA isolation, and Novaseq X Plus sequencing (~6-8GB/sample). Has separate Cluster Gen section.',
    rnaExtractionHeader: 'Isolation and Quantitative analysis of DNA:',
    rnaExtractionContent: 'RNA was extracted from all given sample using Trizol RNA isolation method. RNA quantity was measured using Qubit® 4.0 fluorometer and quality were analyzed by using agarose gel.',
    libraryPrepHeader: 'Preparation of library:',
    libraryPrepContent: 'The paired-end sequencing library was prepared using NEBNext® Ultra™ RNA Library Prep Kit for Illumina. (NEB #E7770) The library preparation process was initiated with 1000 ng input. Ribosomal RNA was removed using depletion was carried out using bacterial specific ribodepletion kit (Cat.no. NEB #E7850X) as per user manual. Ribo-depleted RNA was subjected to fragmentation, first & second-strand cDNA synthesis, end-repair, 3´ adapter ligation, selective enrichment of adapter-ligated DNA fragments through PCR amplification, followed by validation of Library on Agilent 4150 tape station. The final library was pooled with other samples, denatured & loaded on to flow cell. On the flowcell, cluster generation & sequencing was performed using Illumina Novaseq X Plus platform to generate 2×150bp pairedend (PE) reads.',
    sequencingHeader: 'Cluster Generation and Sequencing:',
    sequencingContent: 'After obtaining the Qubit concentration for the library and the mean peak size from Tape Station profile, library will be loaded onto Illumina Novaseq X Plus for cluster generation and sequencing. Paired-End sequencing allows the template fragments to be sequenced in both the forward and reverse directions. The library molecules will bind to complementary adapter oligos on paired-end flow cell. The adapters are designed to allow selective cleavage of the forward strands after re-synthesis of the reverse strand during sequencing. The copied reverse strand is then used to sequence from the opposite end of the fragment.',
    qcDescriptionHeader: 'Quantity and quality check (QC) of library on Agilent Tape Station 4150:',
    qcDescriptionContent: 'The amplified libraries were analyzed on TapeStation 4150 (Agilent Technologies) using High Sensitivity D1000 ScreenTape® as per manufacturer\'s instructions.',
    conclusionHeader: 'Conclusions:',
    conclusionContent: '- The libraries were prepared from the samples by NEBNext® Ultra™ RNA Library Prep Kit for Illumina. (NEB #E7770).\n- The average size of libraries is 479bp, 503bp, 487bp, 539bp, 377bp, 424bp, 469bp, 456bp, 413bp and 405bp for 01460HNTB, 01462HNTB, 01464HNTB, 01469HNTB, 01470HNTB, 01471HNTB, 01473HNTB and 01474HNTB.\n- The libraries were sequenced on Illumina Novaseq X Plus platform using 2-x 150 bp chemistry to generate ~08-9GB/Sample.'
  },
  {
    id: 'hmr',
    name: 'KAPA RNA HyperPrep with RiboErase (HMR)',
    description: 'Bacterial/Human/Mouse/Rat (HMR) ribodepletion workflow using the KAPA RNA HyperPrep Kit with RiboErase (HMR) (Cat no: KK8561) and QIAGEN RNeasy isolation.',
    diffExplanation: 'Uses KAPA RNA HyperPrep Kit with RiboErase (HMR) (100 ng input), QIAGEN RNeasy isolation, and Novaseq X Plus sequencing. Has separate Cluster Gen section.',
    rnaExtractionHeader: 'Isolation and Quantitative analysis of RNA:',
    rnaExtractionContent: 'RNA sample was extracted from tissue sample using QIAGEN RNeasy mini kit (CAT.NO:74106). RNA quantity was measured using Qubit® 4.0 fluorometer and quality were analyzed by using agarose gel.',
    libraryPrepHeader: 'Preparation of library:',
    libraryPrepContent: 'The paired-end sequencing library was prepared using NEBNext® Ultra™ RNA Library Prep Kit for Illumina. (NEB #E7770). The library preparation process was initiated with 100 ng input. Ribosomal RNA was removed using depletion was carried out using ribodepletion kit KAPA RNA HyperPrep Kit with RiboErase (HMR), Cat no: KK8561) as per user manual. Ribo-depleted RNA was subjected to fragmentation, first & second-strand cDNA synthesis, end-repair, 3´ adapter ligation, selective enrichment of adapter-ligated DNA fragments through PCR amplification, followed by validation of Library on Agilent 4150 tape station. The final library was pooled with other samples, denatured & loaded on to flow cell. On the flowcell, cluster generation & sequencing was performed using Illumina Novaseq X plus platform to generate 2×150bp paired-end (PE) reads.',
    sequencingHeader: 'Cluster Generation and Sequencing:',
    sequencingContent: 'After obtaining the Qubit concentration for the library and the mean peak size from Tape Station profile, library will be loaded onto Illumina Novaseq X Plus for cluster generation and sequencing. Paired-End sequencing allows the template fragments to be sequenced in both the forward and reverse directions. The library molecules will bind to complementary adapter oligos on paired-end flow cell. The adapters are designed to allow selective cleavage of the forward strands after re-synthesis of the reverse strand during sequencing. The copied reverse strand is then used to sequence from the opposite end of the fragment.',
    qcDescriptionHeader: 'Quantity and quality check (QC) of library on Agilent Tape Station 4150:',
    qcDescriptionContent: 'The amplified library analyzed on TapeStation 4150 (Agilent Technologies) using High Sensitivity D1000 ScreenTape® as per manufacturer\'s instructions.',
    conclusionHeader: 'Conclusions:',
    conclusionContent: '- The library was prepared from the samples using KAPA RNA HyperPrep Kit with RiboErase (HMR), Cat no: KK8561.\n- The average size of library is 342bp.\n- The library will be sequenced on Illumina Novaseq X plus platform using 2x150 bp PE chemistry.'
  },
  {
    id: '16s',
    name: '16s V3-V4 Metagenome',
    description: '16s V3-V4 Metagenome Sequencing & Analysis on Illumina Platform.',
    diffExplanation: 'Uses Nextera XT Indices kit, Alexgen Soil DNA Kit, and PE300 kit on Miseq platform.',
    rnaExtractionHeader: 'Isolation and Quantitative analysis of DNA:',
    rnaExtractionContent: 'DNA was extracted from Soil Samples using Alexgen Soil DNA Kit. (Cat. No. 1008). DNA quantity was measured using Qubit® 4.0 fluorometer and DNA sample was amplified using 16s primer set and analyzed by gel electrophoresis.',
    libraryPrepHeader: 'Preparation of library:',
    libraryPrepContent: 'The V3-V4 (Product size ~459bp) region of 16s RNA gene was amplified using specific primers. PCR amplified product will be re-amplified using specific V3-F and V4-R primers with overhang adapter via PCR.\n\nV3-F =16S Amplicon PCR Forward Primer \nTCGTCGGCAGCGTCAGATGTGTATAAGAGACAGCCTACGGGNGGCWGCAG\n\nV4-R =16S Amplicon PCR Reverse Primer \nGTCTCGTGGGCTCGGAGATGTGTATAAGAGACAGGACTACHVGGGTATCTAATCC. \n\nAfterwards, PCR products were purified by using Ampure XP beads. The purified amplicons were subjected to index PCR using Nextera XT indices kit. The resulting indexed amplicons were purified using AmPure XP beads and checked on Agilent tapestation. Libraries were quantified using Qubit HS and qPCR mix pooled together for sequencing',
    sequencingHeader: 'Cluster Generation and Sequencing:',
    sequencingContent: 'The pooled PCR products (library) were loaded on sequencer for cluster generation by hybridization onto the oligonucleotide-coated surface of the flowcell. Immobilized DNA template copies were amplified by bridge amplification to generate clonal DNA clusters. Sequencing was performed using PE300 kit for sequencing of 16S sequencing on Miseq platform.',
    qcDescriptionHeader: 'Quantity and quality check (QC) of library on Agilent Tape Station 4150:',
    qcDescriptionContent: 'The amplified library analyzed on TapeStation 4150 (Agilent Technologies) using High Sensitivity D1000 ScreenTape® as per manufacturer\'s instructions.',
    conclusionHeader: 'Conclusions:',
    conclusionContent: '- The library was prepared from the samples by using Nextera XT Indices kit.\n- The average size of library is 617bp.\n- The library was sequenced on Illumina Miseq platform (2 x 300 bp chemistry) to generate ~0.1 M reads /sample.'
  },
  {
    id: 'its',
    name: 'ITS Metagenome & Analysis',
    description: 'ITS Meta Genome & Analysis on Illumina platform (PE300 on MiSeq platform).',
    diffExplanation: 'Uses Alexgen Soil DNA Kit, Nextera XT Index Kit (ITS1/ITS4, ITS2 hyper-variable region), TapeStation 4150 HSD1000, and Miseq PE300 platform (~60,000-1,00,000 reads/sample).',
    rnaExtractionHeader: 'Isolation and Quantitative analysis of DNA:',
    rnaExtractionContent: 'DNA samples were extracted from soil using Alexgen Soil DNA Kit. (Cat. No. 1008). DNA quantity was measured using Qubit® 4.0 fluorometer and quality. Isolated DNA were amplified with ITS Specific Primer (ITS1 and ITS4) amplicon were analyzed by gel electrophoresis.',
    libraryPrepHeader: 'Preparation of library:',
    libraryPrepContent: 'The amplicon library was prepared using Nextera XT Index Kit (Illumina Inc.) as per the 16S Metagenomic Sequencing Library preparation protocol Primers for the amplification of the ITS2 hyper-variable region we are using following primers.\n\nITS2-Forward PCR Forward Primer\nTCGTCGGCAGCGTCAGATGTGTATAAGAGACAGGCATCGATGAAGAACGCAGC\n\nITS2-Reverse PCR Reverse Primer\nGTCTCGTGGGCTCGGAGATGTGTATAAGAGACAGTCCTCCGCTTATTGATATGC\n\nAfterwards, PCR products were purified by using Ampure XP beads. The purified amplicons were subjected to index PCR using Nextera XT indices kit. The resulting indexed amplicons were purified using AmPure XP beads and checked on Agilent tapestation. Libraries were quantified Qubit Fluorometer 4.0 using Qubit 1xdsDNA HS Assay kit (Invitrogen Technologies).',
    sequencingHeader: 'Cluster Generation and Sequencing:',
    sequencingContent: 'The pooled PCR products (library) were loaded on sequencer for cluster generation by hybridization onto the oligonucleotide-coated surface of the flowcell. Immobilized DNA template copies were amplified by bridge amplification to generate clonal DNA clusters. Sequencing was performed using PE300 kit for sequencing of ITS sequencing on Miseq platform.',
    qcDescriptionHeader: 'Quantity and quality check (QC) of library on Agilent Tape Station 4150:',
    qcDescriptionContent: 'The amplified libraries were analyzed on TapeStation 4150 (Agilent Technologies) using High Sensitivity D1000 ScreenTape® as per manufacturer\'s instructions.',
    conclusionHeader: 'Conclusions:',
    conclusionContent: '- The library prepared from the sample using Nextera XT Indices kit.\n- The average size of libraries is 544bp respectively for samples Pool-1\n- The library will be sequenced on Illumina Miseq platform (2 x 300 bp chemistry) to generate ~60,000 reads/sample.'
  },
  {
    id: 'wgs',
    name: 'Whole Genome Sequencing (Twist)',
    description: 'Whole Genome Sequencing & Analysis on Illumina Novaseq X Plus Platform.',
    diffExplanation: 'Uses Qiagen DNA Blood extraction kit, Twist NGS Library Prep Kit (50 ng input), Illumina Novaseq X Plus Platform (~10GB/Sample).',
    rnaExtractionHeader: 'Extraction and Quantitative analysis of DNA:',
    rnaExtractionContent: 'DNA were extracted from Blood samples using Qiagen DNA Blood extraction kit. (Cat No: 51306). DNA was quantified by Qubit® 4.0 Flourometer and DNA sample was analysed on agarose gel.',
    libraryPrepHeader: 'Preparation of library:',
    libraryPrepContent: 'The paired-end sequencing library was prepared using Twist NGS Library Preparation Kits for Illumina® (CAT No. /ID 104119). The library preparation process was initiated with 50 ng input. DNA was enzymatically sheared into smaller fragments by kit protocol and continuous step of end-repair and A-tailing where an ‘A’ is added to the 3’ ends making the DNA fragments ready for adapter ligation. Following this step, illumina specific adapters are ligated to both ends of the DNA fragments. These adapters contain sequences essential for binding barcoded libraries to a flow cell for sequencing, allowing for PCR amplification of adapter-ligated fragments, and binding standard Illumina sequencing primers. To ensure maximum yields from limited amounts of starting material, a high-fidelity amplification step was performed using HiFi PCR Master Mix.',
    sequencingHeader: 'Cluster Generation and Sequencing:',
    sequencingContent: 'After obtaining the Qubit concentration for the library and the mean peak size from Tape Station profile, library will be loaded onto Illumina Novaseq X Plus for cluster generation and sequencing. Paired-End sequencing allows the template fragments to be sequenced in both the forward and reverse directions. The library molecules will bind to complementary adapter oligos on paired-end flow cell. The adapters are designed to allow selective cleavage of the forward strands after re-synthesis of the reverse strand during sequencing. The copied reverse strand is then used to sequence from the opposite end of the fragment.',
    qcDescriptionHeader: 'Quantity and quality check (QC) of library on Agilent Tape Station 4150:',
    qcDescriptionContent: 'The amplified libraries were analyzed on TapeStation 4150 (Agilent Technologies) using High Sensitivity D1000 ScreenTape® as per manufacturer\'s instructions.',
    conclusionHeader: 'Conclusions:',
    conclusionContent: '- The libraries were prepared from the samples by Twist NGS Library Preparation Kits for Illumina® (CAT No. /ID 104119).\n- The average size of libraries is 416bp, 424BP, 427bp, 425bp, 442bp, 380bp and 415bp for M1, M2, 4, 8, 11, 19 and 62.\n- The libraries were sequenced on Illumina NovaseqX Plus platform using 2-x 150 bp chemistry to generate ~10GB/Sample.'
  },
  {
    id: 'wes',
    name: 'Whole Exome Sequencing (WES)',
    description: 'Whole Exome Sequencing & Analysis on Illumina Novaseq X Plus Platform using Twist Bioscience kit.',
    diffExplanation: 'Uses Twist Bioscience 2.0 (CAT# 104207) for exome capture (50ng input), DNeasy Blood & Tissue Kit, ~10-12GB/Sample data throughput on Novaseq X Plus.',
    rnaExtractionHeader: 'Quantitative analysis of DNA:',
    rnaExtractionContent: 'DNA was extracted from tissue sample using DNeasy Blood & Tissue Kit (Cat no. / ID. 69504). DNA sample was quantified by Qubit® 4.0 Flourometer and DNA sample was analysed on agarose gel.',
    libraryPrepHeader: 'Preparation of library:',
    libraryPrepContent: 'The exome libraries were prepared using Twist Bioscience 2.0 (CAT# 104207) Briefly, 50ng of high quality genomic DNA of each sample was taken as input material for library preparation. DNA was enzymatically sheared into smaller fragments followed by continuous step of end-repair and A-tailing where an ‘A’ is added to the 3’ ends making the DNA fragments ready for adapter ligation. Following this step, Illumina specific adapters are ligated to both ends of the DNA fragments. These adapters contain sequences essential for binding barcoded libraries to a flow cell for sequencing, allowing for PCR amplification of adapter-ligated fragments, and binding standard Illumina sequencing primers. Eight samples were pooled together to perform exome capture using Twist Bioscience probe kit which spans a target region of the human genome with design size of only 50 Mb. Final amplification reaction is performed for enriching the exonic region followed by quality check using tape station',
    sequencingHeader: 'Cluster Generation and Sequencing:',
    sequencingContent: 'After obtaining the Qubit concentration for the library and the mean peak size from Tape Station profile, library will be loaded onto Illumina Novaseq X Plus for cluster generation and sequencing. Paired-End sequencing allows the template fragments to be sequenced in both the forward and reverse directions. The library molecules will bind to complementary adapter oligos on paired-end flow cell. The adapters are designed to allow selective cleavage of the forward strands after re-synthesis of the reverse strand during sequencing. The copied reverse strand is then used to sequence from the opposite end of the fragment.',
    qcDescriptionHeader: 'Quantity and quality check (QC) of library on Agilent Tape Station 4150:',
    qcDescriptionContent: 'The amplified libraries were analyzed on TapeStation 4150 (Agilent Technologies) using High Sensitivity D1000 ScreenTape® as per manufacturer\'s instructions.',
    conclusionHeader: 'Conclusions:',
    conclusionContent: '- The library was prepared from the samples by Twist Bioscience 2.0 (CAT# 104207)\n- The average library size ranged from 421bp for samples Twist-Pool.\n- The library was sequenced on Illumina NovaseqX Plus platform using 2-x 150 bp chemistry to generate ~10-12GB/Sample.'
  },
  {
    id: 'shotgun_metagenomics',
    name: 'Shotgun Metagenomics Sequencing',
    description: 'Shotgun Metagenomics Sequencing & Analysis on Illumina Novaseq X Plus Platform.',
    diffExplanation: 'Uses CTAB DNA isolation method, Twist NGS Library Prep Kit (50 ng input), and Illumina Novaseq X Plus Platform (~5-6GB/Sample).',
    rnaExtractionHeader: 'Extraction and Quantitative analysis of DNA:',
    rnaExtractionContent: 'DNA was extracted from Cell pallet using CTAB DNA isolation method. DNA was quantified by Qubit® 4.0 Flourometer and DNA sample was analysed on agarose gel.',
    libraryPrepHeader: 'Preparation of library:',
    libraryPrepContent: 'The paired-end sequencing library was prepared using Twist NGS Library Preparation Kits for Illumina® (CAT No. /ID 104119). The library preparation process was initiated with 50 ng input. DNA was enzymatically sheared into smaller fragments by kit protocol and continuous step of end-repair and A-tailing where an ‘A’ is added to the 3’ ends making the DNA fragments ready for adapter ligation. Following this step, illumina specific adapters are ligated to both ends of the DNA fragments. These adapters contain sequences essential for binding barcoded libraries to a flow cell for sequencing, allowing for PCR amplification of adapter-ligated fragments, and binding standard Illumina sequencing primers. To ensure maximum yields from limited amounts of starting material, a high-fidelity amplification step was performed using HiFi PCR Master Mix.',
    sequencingHeader: 'Cluster Generation and Sequencing:',
    sequencingContent: 'After obtaining the Qubit concentration for the library and the mean peak size from Tape Station profile, library will be loaded onto Illumina Novaseq X Plus for cluster generation and sequencing. Paired-End sequencing allows the template fragments to be sequenced in both the forward and reverse directions. The library molecules will bind to complementary adapter oligos on paired-end flow cell. The adapters are designed to allow selective cleavage of the forward strands after re-synthesis of the reverse strand during sequencing. The copied reverse strand is then used to sequence from the opposite end of the fragment.',
    qcDescriptionHeader: 'Quantity and quality check (QC) of library on Agilent Tape Station 4150:',
    qcDescriptionContent: 'The amplified libraries were analyzed on TapeStation 4150 (Agilent Technologies) using High Sensitivity D1000 ScreenTape® as per manufacturer\'s instructions.',
    conclusionHeader: 'Conclusions:',
    conclusionContent: '- The library was prepared from the samples by Twist NGS Library Preparation Kits for Illumina® (CAT No. /ID 104119).\n- The average size of libraries is 451bp for R6T1.\n- The library was sequenced on Illumina NovaseqX Plus platform using 2-x 150 bp chemistry to generate ~05-6GB/Sample.'
  },
  {
    id: 'viral_wgs',
    name: 'Viral Whole Genome Sequencing (RNA & DNA)',
    description: 'Viral Whole Genome Sequencing & Analysis for RNA & DNA samples using iScript cDNA + Twist NGS Library Prep Kit.',
    diffExplanation: 'Supports both Viral RNA (iScript™ cDNA Synthesis Kit Cat no. 1708890) and DNA using Twist NGS Library Preparation Kits (50 ng input) on Novaseq X Plus (~15GB/Sample).',
    rnaExtractionHeader: 'Quantitative analysis of RNA and DNA:',
    rnaExtractionContent: 'RNA and DNA concentrations were quantified using a Qubit® 4.0 Fluorometer. The quality assessment of RNA and DNA samples was performed using a NanoDrop spectrophotometer and agarose gel electrophoresis.',
    libraryPrepHeader: 'Preparation of library:',
    libraryPrepContent: 'For RNA Samples:\n- First step: RNA was converted to cDNA using the iScript™ cDNA Synthesis Kit (Cat no. 1708890), and the cDNA was used for library preparation.\n- Second step: The paired-end sequencing library was prepared using Twist NGS Library Preparation Kits for Illumina® (CAT No. /ID 104119). The library preparation process was initiated with 50 ng input. DNA was enzymatically sheared into smaller fragments by kit protocol and continuous step of end-repair and A-tailing where an ‘A’ is added to the 3’ ends making the DNA fragments ready for adapter ligation. Following this step, Illumina specific adapters are ligated to both ends of the DNA fragments. These adapters contain sequences essential for binding barcoded libraries to a flow cell for sequencing, allowing for PCR amplification of adapter-ligated fragments, and binding standard Illumina sequencing primers. To ensure maximum yields from limited amounts of starting material, a high-fidelity amplification step was performed using HiFi PCR Master Mix.\n\nFor DNA Samples:\n- The paired-end sequencing library was prepared using Twist NGS Library Preparation Kits for Illumina® (CAT No. /ID 104119). The library preparation process was initiated with 50 ng input. DNA was enzymatically sheared into smaller fragments by kit protocol and continuous step of end-repair and A-tailing where an ‘A’ is added to the 3’ ends making the DNA fragments ready for adapter ligation. Following this step, Illumina specific adapters are ligated to both ends of the DNA fragments. These adapters contain sequences essential for binding barcoded libraries to a flow cell for sequencing, allowing for PCR amplification of adapter-ligated fragments, and binding standard Illumina sequencing primers. To ensure maximum yields from limited amounts of starting material, a high-fidelity amplification step was performed using HiFi PCR Master Mix.',
    sequencingHeader: 'Cluster Generation and Sequencing:',
    sequencingContent: 'After obtaining the Qubit concentration for the library and the mean peak size from Tape Station profile, library will be loaded onto Illumina Novaseq X Plus for cluster generation and sequencing. Paired-End sequencing allows the template fragments to be sequenced in both the forward and reverse directions. The library molecules will bind to complementary adapter oligos on paired-end flow cell. The adapters are designed to allow selective cleavage of the forward strands after re-synthesis of the reverse strand during sequencing. The copied reverse strand is then used to sequence from the opposite end of the fragment.',
    qcDescriptionHeader: 'Quantity and quality check (QC) of library on Agilent Tape Station 4150:',
    qcDescriptionContent: 'The amplified libraries were analyzed on TapeStation 4150 (Agilent Technologies) using High Sensitivity D1000 ScreenTape® as per manufacturer\'s instructions.',
    conclusionHeader: 'Conclusions:',
    conclusionContent: '- The libraries were prepared from the samples by Twist NGS Library Preparation Kits for Illumina® (CAT No. /ID 104119).\n- The libraries were sequenced on Illumina Novaseq X Plus platform using 2 x 150 bp chemistry to generate ~15GB/Sample.'
  }
];

// ─── File Classification Helpers ─────────────────────────────────────────────
// These run on the CLIENT side (browser-uploaded files or path-string arrays
// returned from the server scan API).  The same logic mirrors src/api.ts so
// that behaviour is identical whether you are using the web tunnel or the
// local desktop path browser.

/** Returns the bare lowercase stem of a filename (no extension, no path). */
function fileStem(name: string): string {
  return name.split(/[/\\]/).pop()!.toLowerCase().replace(/\.(xlsx|xls|csv|png|jpg|jpeg)$/i, '');
}

/** Returns the bare lowercase basename WITH extension. */
function fileBase(name: string): string {
  return name.split(/[/\\]/).pop()!.toLowerCase();
}

/** True if the file looks like a qubit / quantification spreadsheet. */
function isQubitFilename(name: string): boolean {
  const stem = fileStem(name);
  return stem === 'qubit' || stem.startsWith('qubit') || stem.includes('qubit') || stem.includes('quant');
}

/** True if the file looks like a lane-mapping spreadsheet. */
function isLaneFilename(name: string): boolean {
  const stem = fileStem(name);
  return stem === 'lane' || stem.startsWith('lane') || stem.includes('lane');
}

/** Pick the best qubit file from an array of filenames.
 *  Prefers an exact-named "qubit.*" file; falls back to any file whose stem
 *  contains 'qubit' or 'quant'. */
function pickQubitFile(files: string[]): string[] {
  const exact = files.filter(f => fileStem(f) === 'qubit');
  return exact.length > 0 ? exact : files.filter(isQubitFilename);
}

/** Pick the best lane-map file from an array of filenames. */
function pickLaneFile(files: string[]): string[] {
  const exact = files.filter(f => fileStem(f) === 'lane');
  return exact.length > 0 ? exact : files.filter(isLaneFilename);
}

/** Classify an array of image path strings and return them in canonical order:
 *  1. Agarose gel images  (A-Z)
 *  2. TapeStation images   (A-Z)
 *  3. Everything else      (A-Z)
 */
function classifyAndOrderImages(images: string[]): {
  gel: string[];
  tapestation: string[];
  rnaQc: string[];
  bioanalyzer: string[];
  qubit: string[];
  ordered: string[];
} {
  const byBase = (a: string, b: string) => fileBase(a).localeCompare(fileBase(b));

  const sortedAll = [...images].sort(byBase);

  const gel = sortedAll.length > 0 ? [sortedAll[0]] : [];
  const tapestation = sortedAll.length > 1 ? sortedAll.slice(1) : [];

  return { gel, tapestation, rnaQc: [], bioanalyzer: [], qubit: [], ordered: sortedAll };
}
// ─────────────────────────────────────────────────────────────────────────────

export default function App() {

  const tabsList = ['init', 'project', 'lanes', 'samples', 'static', 'qc', 'preview', 'export'] as const;
  type TabType = typeof tabsList[number];

  const fileInputRef = useRef<HTMLInputElement>(null);

  // App mode: 'home' (Portal Landing Page), 'builder' (Report Builder Pipeline), 'archive' (Clinical Report Archive), 'qc' (QC Report Builder)
  const [appMode, setAppMode] = useState<'home' | 'builder' | 'archive' | 'qc'>('home');
  const [uiVariant, setUiVariant] = useState<'simplified' | 'classic'>('classic');
  // Navigation active tab for builder
  const [activeTab, setActiveTab] = useState<TabType>('init');
  const [archiveStats, setArchiveStats] = useState<{ projects: number; files: number }>({ projects: 0, files: 0 });

  useEffect(() => {
    fetch('/api/archive/interim')
      .then(res => res.json())
      .then(data => {
        if (data.success && Array.isArray(data.archive)) {
          const filesCount = data.archive.reduce((acc: number, p: any) => acc + (p.files?.length || 0), 0);
          setArchiveStats({ projects: data.archive.length, files: filesCount });
        }
      })
      .catch(() => { });
  }, []);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showWebGuide, setShowWebGuide] = useState(false);
  const [selectedThemeId, setSelectedThemeId] = useState<'classic' | 'creative'>('classic');
  const [showPreview, setShowPreview] = useState(true);

  // Directory setup
  const [projectPath, setProjectPath] = useState('');
  const [loading, setLoading] = useState(false);
  const [scanResult, setScanResult] = useState<any>(null);
  const [dragOver, setDragOver] = useState(false);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);

  // Generation status tracking for visual feedback
  const [generatingButton, setGeneratingButton] = useState<'interim' | 'comprehensive' | 'interim_docx' | 'comprehensive_docx' | null>(null);
  const [generationSuccess, setGenerationSuccess] = useState<boolean>(false);
  // Download links returned by the server when running via web/cloudflare tunnel
  const [downloadableFiles, setDownloadableFiles] = useState<Array<{ path: string; size: number; downloadUrl: string | null }>>([]);

  // Wet Lab Interim Report Request Notifications
  interface InterimRequest {
    id: string;
    ngsId: string;
    serviceType: string;
    requestedBy: string;
    priority: 'normal' | 'urgent';
    notes?: string;
    status: 'pending' | 'in_progress' | 'completed';
    createdAt: string;
  }
  const [interimRequests, setInterimRequests] = useState<InterimRequest[]>([]);
  const [showRequestModal, setShowRequestModal] = useState(false);
  const [reqNgsId, setReqNgsId] = useState('');
  const [reqServiceType, setReqServiceType] = useState('Transcriptome Sequencing');
  const [reqRequestedBy, setReqRequestedBy] = useState('');
  const [reqPriority, setReqPriority] = useState<'normal' | 'urgent'>('normal');
  const [reqNotes, setReqNotes] = useState('');
  const [submittingRequest, setSubmittingRequest] = useState(false);

  const fetchInterimRequests = async () => {
    try {
      const r = await fetch('/api/interim-requests');
      const data = await r.json();
      if (data.success && Array.isArray(data.requests)) {
        setInterimRequests(data.requests);
      }
    } catch { }
  };

  useEffect(() => {
    fetchInterimRequests();
    const timer = setInterval(fetchInterimRequests, 30000);
    return () => clearInterval(timer);
  }, []);

  const submitInterimRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reqNgsId.trim()) return;
    setSubmittingRequest(true);
    try {
      const r = await fetch('/api/interim-requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ngsId: reqNgsId.trim(),
          serviceType: reqServiceType,
          requestedBy: reqRequestedBy.trim() || 'Bioinfo / PM Team',
          priority: reqPriority,
          notes: reqNotes.trim(),
        }),
      });
      const data = await r.json();
      if (data.success) {
        setInterimRequests(data.requests || []);
        setReqNgsId('');
        setReqNotes('');
        setReqPriority('normal');
        setShowRequestModal(false);
        showToast(`Interim request submitted for ${data.request.ngsId}`, 'success');
      } else {
        showToast(data.error || 'Failed to submit request', 'error');
      }
    } catch {
      showToast('Network error submitting request', 'error');
    } finally {
      setSubmittingRequest(false);
    }
  };

  const updateInterimRequestStatus = async (id: string, status?: 'pending' | 'in_progress' | 'completed', action?: 'delete') => {
    try {
      const r = await fetch('/api/interim-requests/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, status, action }),
      });
      const data = await r.json();
      if (data.success && Array.isArray(data.requests)) {
        setInterimRequests(data.requests);
      }
    } catch { }
  };

  const openRequestInBuilder = (reqItem: InterimRequest) => {
    setProjectId(reqItem.ngsId);
    if (reqItem.serviceType) setServiceType(reqItem.serviceType);
    if (reqItem.status === 'pending') {
      updateInterimRequestStatus(reqItem.id, 'in_progress');
    }
    setAppMode('builder');
    setActiveTab('init');
    showToast(`Loaded request ${reqItem.ngsId} into Interim Builder`, 'info');
  };

  const activeInterimRequests = interimRequests.filter(r => r.status !== 'completed');

  // 1. Project Details
  const [projectId, setProjectId] = useState('');
  const [submittedTo, setSubmittedTo] = useState('Dr. Amit Gupta');
  const [refGenomeLink, setRefGenomeLink] = useState('https://ftp.ncbi.nlm.nih.gov/genomes/all/GCF/000/001/405/GCF_000001405.40_GRCh38.p14/');
  const [institution, setInstitution] = useState('Unigenome Bioinformatics Lab');
  const [reportDate, setReportDate] = useState(new Date().toLocaleDateString('en-GB').replace(/\//g, '-'));
  const [serviceType, setServiceType] = useState('Transcriptome Sequencing');
  const [platform, setPlatform] = useState('Illumina Novaseq X Plus');
  const [readLength, setReadLength] = useState('2 X 150 PE');
  const [noOfSamples, setNoOfSamples] = useState('0');
  const [noOfLibrariesPrepared, setNoOfLibrariesPrepared] = useState('0');
  const [samplesPreparedText, setSamplesPreparedText] = useState('');
  const [dataOutput, setDataOutput] = useState('~06GB / Sample');
  const [sampleType, setSampleType] = useState('Leaf');
  const [shippingCondition, setShippingCondition] = useState('Dry Ice');

  // 2. Samples Information Table
  const [qubitHeaders, setQubitHeaders] = useState<string[]>([
    'Sample ID', 'Concentration (ng/µl)', 'Volume (µl)', 'Yield (µg)', 'Remarks'
  ]);
  const [qubitRows, setQubitRows] = useState<string[][]>([]);
  const [showPasteModal, setShowPasteModal] = useState(false);
  const [excelPasteText, setExcelPasteText] = useState('');

  // 3. Static Content (using exact text from wet_lab_notes.txt)
  const [useStandardTemplate, setUseStandardTemplate] = useState(true);
  const [selectedTemplateId, setSelectedTemplateId] = useState<'kapa' | 'bacteria' | 'hmr' | '16s' | 'its' | 'wgs' | 'wes' | 'shotgun_metagenomics' | 'viral_wgs'>('kapa');

  const [rnaExtractionHeader, setRnaExtractionHeader] = useState('Isolation and Quantitative analysis of RNA:');
  const [rnaExtractionMethod, setRnaExtractionMethod] = useState(STATIC_TEMPLATES[0].rnaExtractionContent);

  const [libraryPrepHeader, setLibraryPrepHeader] = useState('Preparation of library:');
  const [libraryPrepMethod, setLibraryPrepMethod] = useState(STATIC_TEMPLATES[0].libraryPrepContent);

  const [sequencingHeader, setSequencingHeader] = useState('Cluster Generation and Sequencing:');
  const [sequencingMethod, setSequencingMethod] = useState(STATIC_TEMPLATES[0].sequencingContent);

  const [qcDescriptionHeader, setQcDescriptionHeader] = useState('Quantity and quality check (QC) of library on Agilent Tape Station 4150:');
  const [qcDescription, setQcDescription] = useState(STATIC_TEMPLATES[0].qcDescriptionContent);

  const [conclusionHeader, setConclusionHeader] = useState('Conclusions:');
  const [conclusionSection, setConclusionSection] = useState(STATIC_TEMPLATES[0].conclusionContent);

  const applyTemplate = (tplId: 'kapa' | 'bacteria' | 'hmr' | '16s' | 'its' | 'wgs' | 'wes' | 'shotgun_metagenomics' | 'viral_wgs') => {
    setSelectedTemplateId(tplId);
    const tpl = STATIC_TEMPLATES.find(t => t.id === tplId);
    if (tpl) {
      setRnaExtractionHeader(tpl.rnaExtractionHeader);
      setRnaExtractionMethod(tpl.rnaExtractionContent);
      setLibraryPrepHeader(tpl.libraryPrepHeader);
      setLibraryPrepMethod(tpl.libraryPrepContent);
      setSequencingHeader(tpl.sequencingHeader);
      setSequencingMethod(tpl.sequencingContent);
      setQcDescriptionHeader(tpl.qcDescriptionHeader);
      setQcDescription(tpl.qcDescriptionContent);
      setConclusionHeader(tpl.conclusionHeader);
      setConclusionSection(tpl.conclusionContent);

      if (tplId === '16s') {
        setServiceType('16s V3-V4 Metagenome Sequencing & Analysis');
        setPlatform('Illumina Miseq');
        setReadLength('2 X 300 bp PE');
        setDataOutput('~0.1 M reads / sample');
        setSampleType('Soil');
      } else if (tplId === 'its') {
        setServiceType('ITS Metagenome Sequencing');
        setPlatform('Illumina Miseq platform');
        setReadLength('2 X 300 PE');
        setDataOutput('~60,000-1,00,000 reads/sample');
        setSampleType('Soil');
        setShippingCondition('NA');
        setNoOfSamples('6');
        setNoOfLibrariesPrepared('6');
        setSamplesPreparedText('MYR T3, MYR S2, MYR B6, MYR P1, MYR N5 and MYR K4.');
        if (qubitRows.length === 0 || qubitRows.every(r => !r[0] || r[0].startsWith('Sample') || r[0] === 'S1')) {
          setSubmittedTo('Dr. Puja Sakhalkar');
          setInstitution('Carmel College of Arts, Science and Commerce for Women');
          setQubitHeaders(['Sample ID', 'Concentration (ng/µl)', 'Volume (µl)', 'Yield (µg)', 'Remarks']);
          setQubitRows([
            ['MYR T3', '80.8', '20', '1.62', 'QC PASS'],
            ['MYR S2', '77.2', '20', '1.54', 'QC PASS'],
            ['MYR B6', '79.6', '20', '1.59', 'QC PASS'],
            ['MYR P1', '80.2', '20', '1.60', 'QC PASS'],
            ['MYR N5', '68.6', '20', '1.37', 'QC PASS'],
            ['MYR K4', '76.8', '20', '1.54', 'QC PASS']
          ]);
          setLaneHeaders(['Lane ID', 'Sample Name']);
          setLaneRows([
            ['L', '100bp DNA Ladder'],
            ['1', 'MYR T3'],
            ['2', 'MYR S2'],
            ['3', 'MYR B6'],
            ['4', 'MYR P1'],
            ['5', 'MYR N5'],
            ['6', 'MYR K4'],
            ['NC', 'Non template control'],
            ['PC', 'Positive control']
          ]);
        }
      } else if (tplId === 'shotgun_metagenomics') {
        setServiceType('Shotgun Metagenomics Sequencing & Analysis');
        setPlatform('Illumina Novaseq X Plus Platform');
        setReadLength('2 X 150 PE');
        setDataOutput('~5-6GB / Sample');
        setSampleType('Cell Pellet');
      } else if (tplId === 'wgs') {
        setServiceType('Whole Genome Sequencing & Analysis');
        setPlatform('Illumina Novaseq X Plus Platform');
        setReadLength('2 X 150 PE');
        setDataOutput('~02GB / Sample');
        setSampleType('DNA (Fungus)');
      } else if (tplId === 'wes') {
        setServiceType('Whole Exome Sequencing');
        setPlatform('Illumina Novaseq X Plus');
        setReadLength('2 X 150 PE');
        setDataOutput('~10-12GB/Sample');
        setSampleType('Tissue');
      } else if (tplId === 'kapa') {
        setServiceType('Transcriptome Sequencing');
        setPlatform('Illumina Novaseq X Plus');
        setReadLength('2 X 150 bp PE');
        setDataOutput('~8-10GB / Sample');
        setSampleType('Leaf');
      } else if (tplId === 'bacteria') {
        setServiceType('Transcriptome Sequencing');
        setPlatform('Illumina Novaseq X Plus');
        setReadLength('2 X 150 bp PE');
        setDataOutput('~06-08GB / Sample');
        setSampleType('Bacteria');
      } else if (tplId === 'hmr') {
        setServiceType('Transcriptome Sequencing');
        setPlatform('Illumina Novaseq X Plus');
        setReadLength('2 X 150 bp PE');
        setDataOutput('~08-09GB / Sample');
        setSampleType('Tissue');
      }

      // update page titles for DNA/RNA
      const isDnaTpl = tplId === '16s' || tplId === 'its' || tplId === 'wgs' || tplId === 'wes' || tplId === 'shotgun_metagenomics';
      setReportPages(prev => prev.map(p => {
        if (p.id === 'samples') {
          return { ...p, title: `3. ${isDnaTpl ? 'DNA' : 'RNA'} QC Quantification` };
        }
        return p;
      }));
    }
  };

  const handleServiceTypeChange = (newVal: string) => {
    setServiceType(newVal);
    const lower = newVal.toLowerCase();
    if (lower.includes('16s')) {
      if (selectedTemplateId !== '16s') applyTemplate('16s');
    } else if (lower.includes('its')) {
      if (selectedTemplateId !== 'its') applyTemplate('its');
    } else if (lower.includes('shotgun')) {
      if (selectedTemplateId !== 'shotgun_metagenomics') applyTemplate('shotgun_metagenomics');
    } else if (lower.includes('exome') || lower.includes('wes')) {
      if (selectedTemplateId !== 'wes') applyTemplate('wes');
    } else if (lower.includes('viral')) {
      if (selectedTemplateId !== 'viral_wgs') applyTemplate('viral_wgs');
    } else if (lower.includes('whole genome') || lower.includes('wgs')) {
      if (selectedTemplateId !== 'wgs') applyTemplate('wgs');
    } else if (lower.includes('bacteri')) {
      if (selectedTemplateId !== 'bacteria') applyTemplate('bacteria');
    } else if (lower.includes('human') || lower.includes('mouse') || lower.includes('hmr')) {
      if (selectedTemplateId !== 'hmr') applyTemplate('hmr');
    }
  };

  const isWgs = serviceType.toLowerCase().includes('wgs') ||
    serviceType.toLowerCase().includes('whole genome') ||
    (serviceType.toLowerCase().includes('genome') && !serviceType.toLowerCase().includes('exome'));
  const isWes = serviceType.toLowerCase().includes('wes') ||
    serviceType.toLowerCase().includes('whole exome') ||
    serviceType.toLowerCase().includes('exome') ||
    (selectedTemplateId as string) === 'wes';
  const isViralWgs = (selectedTemplateId as string) === 'viral_wgs' || serviceType.toLowerCase().includes('viral');
  const isDna = !isViralWgs && (isWgs ||
    isWes ||
    serviceType.toLowerCase().includes('16s') ||
    serviceType.toLowerCase().includes('its') ||
    serviceType.toLowerCase().includes('dna') ||
    serviceType.toLowerCase().includes('metagenome') ||
    (['16s', 'its', 'wgs', 'wes', 'shotgun_metagenomics'] as string[]).includes(selectedTemplateId));

  // Synchronize reportPages when service type or template changes
  useEffect(() => {
    setReportPages(prev => prev.map(p => {
      if (p.id === 'samples') {
        return { ...p, title: `3. ${isDna ? 'DNA' : 'RNA'} QC Quantification` };
      }
      return p;
    }));
  }, [isDna]);

  // 4. Auto Mapped & Classified Images
  const [detectedImages, setDetectedImages] = useState<{
    rnaQc: string[];
    tapestation: string[];
    bioanalyzer: string[];
    gel: string[];
    qubit: string[];
  }>({
    rnaQc: [],
    tapestation: [],
    bioanalyzer: [],
    gel: [],
    qubit: []
  });

  const [laneHeaders, setLaneHeaders] = useState<string[]>(['Lane ID', 'Sample Name']);
  const [laneRows, setLaneRows] = useState<string[][]>([]);
  const [selectedGelImage, setSelectedGelImage] = useState('');
  const [selectedGelImage2, setSelectedGelImage2] = useState('');
  const [tapestationImages, setTapestationImages] = useState<TapeStationImage[]>([]);
  const [librarySizes, setLibrarySizes] = useState<number[]>([]);

  // 5. Outline / Customization
  const [reportPages, setReportPages] = useState<ReportPage[]>([
    { id: 'cover', title: '1. Cover Page', hidden: false, type: 'cover' },
    { id: 'project', title: '2. Project details', hidden: false, type: 'project' },
    { id: 'samples', title: '3. RNA QC Quantification', hidden: false, type: 'samples' },
    { id: 'gel', title: '4. Agarose Gel Analysis', hidden: false, type: 'gel' },
    { id: 'tapestation', title: '5. TapeStation Size Distribution', hidden: false, type: 'tapestation' },
    { id: 'conclusions', title: '6. Interim Conclusion', hidden: false, type: 'conclusions' },
  ]);
  const [customPages, setCustomPages] = useState<CustomPage[]>([]);
  const [showAddPageModal, setShowAddPageModal] = useState(false);
  const [newPageTitle, setNewPageTitle] = useState('');
  const [newPageContent, setNewPageContent] = useState('');

  // Advanced toggles
  const [autoNumberFigures, setAutoNumberFigures] = useState(true);
  const [autoGenerateConclusions, setAutoGenerateConclusions] = useState(true);
  const [autoInsertHeaderFooter, setAutoInsertHeaderFooter] = useState(true);
  const [confidentialWatermark, setConfidentialWatermark] = useState(false);
  const [useClientBranding, setUseClientBranding] = useState(false);

  // Header & Footer
  const [companyLogo, setCompanyLogo] = useState<string | null>(null);
  const [clientLogo, setClientLogo] = useState<string | null>(null);
  const [logoPath, setLogoPath] = useState('');
  const [unipathLogoPath, setUnipathLogoPath] = useState('');
  const [headerText, setHeaderText] = useState('UNIGENOME BIOTECH - INTERIM REPORT');
  const [footerText, setFooterText] = useState('Page {page} of {total}');
  const [confidentialStatement, setConfidentialStatement] = useState('Confidential - For Internal Use Only');

  const [toast, setToast] = useState<{ text: string; type: 'success' | 'error' | 'info' | 'warning' } | null>(null);

  const showToast = (text: string, type: 'success' | 'error' | 'info' | 'warning' = 'success') => {
    setToast({ text, type });
    setTimeout(() => setToast(null), 4000);
  };


  // Dynamic Step Status calculation for SidebarNavigation
  const getStepStatuses = (): Record<string, { state: 'done' | 'auto' | 'attention' | 'todo'; note?: string }> => {
    const statuses: Record<string, { state: 'done' | 'auto' | 'attention' | 'todo'; note?: string }> = {};

    // 1. Project step
    if (!projectId) {
      statuses.project = { state: 'todo', note: 'Pick project & service' };
    } else if (!submittedTo || !serviceType) {
      statuses.project = { state: 'attention', note: 'Missing client/service' };
    } else {
      statuses.project = { state: 'done', note: `${projectId} • ${serviceType}` };
    }

    // 2. Match lanes step
    if (laneRows.length === 0) {
      statuses.lanes = { state: projectId ? 'auto' : 'todo', note: 'No lanes loaded' };
    } else {
      const unmapped = laneRows.filter(r => !r[1] || r[1].trim() === '' || r[1].toUpperCase() === 'N/A' || r[1] === 'Unassigned').length;
      if (unmapped > 0) {
        statuses.lanes = { state: 'attention', note: `${unmapped} unmapped` };
      } else {
        statuses.lanes = { state: 'done', note: `${laneRows.length} mapped` };
      }
    }

    // 3. Concentrations (Qubit) step
    if (qubitRows.length === 0) {
      statuses.samples = { state: projectId ? 'auto' : 'todo', note: 'No samples' };
    } else {
      const failed = qubitRows.filter(r => (r[4] || '').toUpperCase().includes('FAIL')).length;
      const missing = qubitRows.filter(r => !r[1] || r[1].trim() === '' || isNaN(parseFloat(r[1]))).length;
      if (failed > 0 || missing > 0) {
        statuses.samples = { state: 'attention', note: failed > 0 ? `${failed} failed QC` : `${missing} missing conc` };
      } else {
        statuses.samples = { state: 'done', note: `${qubitRows.length} passed` };
      }
    }

    // 4. QC images step
    const hasGel = Boolean(selectedGelImage && selectedGelImage.trim() !== '');
    const tsCount = tapestationImages ? tapestationImages.length : 0;
    if (!hasGel && tsCount === 0) {
      statuses.qc = { state: projectId ? 'attention' : 'todo', note: 'No gel or traces' };
    } else if (!hasGel) {
      statuses.qc = { state: 'attention', note: 'Missing gel' };
    } else {
      statuses.qc = { state: 'done', note: `${hasGel ? 'Gel' : ''}${hasGel && tsCount ? ' + ' : ''}${tsCount ? `${tsCount} traces` : ''}` };
    }

    // 5. Methods (static content) step
    if (selectedTemplateId) {
      statuses.static = { state: 'auto', note: 'Standard text' };
    } else {
      statuses.static = { state: 'done', note: 'Methods ready' };
    }

    // 6. Preview step
    if (!projectId) {
      statuses.preview = { state: 'todo', note: 'Check report' };
    } else {
      statuses.preview = { state: 'done', note: 'Live compiler' };
    }

    // 7. Export step
    if (!projectId) {
      statuses.export = { state: 'todo', note: 'PDF, HTML, Word' };
    } else {
      statuses.export = { state: 'done', note: 'Ready to export' };
    }

    return statuses;
  };

  const [showMappingModal, setShowMappingModal] = useState(false);
  const [mappingData, setMappingData] = useState<string[][]>([]);
  const [mappingHeaders, setMappingHeaders] = useState<string[]>([]);
  const [firstRowIsHeader, setFirstRowIsHeader] = useState(true);
  const [sampleIdIndex, setSampleIdIndex] = useState<number>(-1);
  const [concIndex, setConcIndex] = useState<number>(-1);
  const [volIndex, setVolIndex] = useState<number>(-1);
  const [yieldIndex, setYieldIndex] = useState<number>(-1);
  const [remarksIndex, setRemarksIndex] = useState<number>(-1);

  const [isWebMode, setIsWebMode] = useState(false);

  useEffect(() => {
    const checkApi = async () => {
      setIsWebMode(false);
    };
    checkApi();
  }, []);

  const resolveImageSrc = (src: string) => {
    if (!src) return '';
    if (src.startsWith('data:') || src.startsWith('blob:') || src.startsWith('http')) {
      return src;
    }
    return `/api/file?path=${encodeURIComponent(src)}&projectPath=${encodeURIComponent(projectPath)}`;
  };

  const prepareMapping = (rowsGrid: string[][]) => {
    if (rowsGrid.length === 0) {
      showToast('No data found to import', 'error');
      return;
    }
    const cleanedGrid = rowsGrid.filter(row => row && row.some(cell => cell !== undefined && cell !== null && String(cell).trim() !== ''));
    if (cleanedGrid.length === 0) {
      showToast('No data rows found', 'error');
      return;
    }

    const headers = firstRowIsHeader
      ? cleanedGrid[0].map((h, i) => String(h || '').trim() || `Column ${i + 1}`)
      : cleanedGrid[0].map((_, i) => `Column ${i + 1}`);

    setMappingHeaders(headers);
    setMappingData(cleanedGrid);

    let sIdx = -1;
    let cIdx = -1;
    let vIdx = -1;
    let yIdx = -1;
    let rIdx = -1;

    headers.forEach((h, idx) => {
      const norm = h.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (['sample', 'sampleid', 'id', 'name', 'samplename', 'pool', 'poolid'].some(kw => norm.includes(kw))) {
        if (sIdx === -1) sIdx = idx;
      }
      else if (['conc', 'concentration', 'ngul', 'qubit', 'quant', 'value'].some(kw => norm.includes(kw))) {
        if (cIdx === -1) cIdx = idx;
      }
      else if (['vol', 'volume', 'ul'].some(kw => norm.includes(kw))) {
        if (vIdx === -1) vIdx = idx;
      }
      else if (['yield', 'ug', 'yieldval'].some(kw => norm.includes(kw))) {
        if (yIdx === -1) yIdx = idx;
      }
      else if (['remark', 'remarks', 'note', 'notes', 'comment', 'comments', 'qc'].some(kw => norm.includes(kw))) {
        if (rIdx === -1) rIdx = idx;
      }
    });

    if (sIdx === -1 && headers.length > 0) sIdx = 0;
    if (cIdx === -1 && headers.length > 1) cIdx = 1;
    if (vIdx === -1 && headers.length > 2) vIdx = 2;
    if (yIdx === -1 && headers.length > 3) yIdx = 3;
    if (rIdx === -1 && headers.length > 4) rIdx = 4;

    setSampleIdIndex(sIdx);
    setConcIndex(cIdx);
    setVolIndex(vIdx);
    setYieldIndex(yIdx);
    setRemarksIndex(rIdx);

    setShowMappingModal(true);
  };

  const parseQubitExcelClient = (file: File) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target?.result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: 'array' });
        const sheet = workbook.Sheets[workbook.SheetNames[0]];
        const rawRows = XLSX.utils.sheet_to_json(sheet, { header: 1 }) as string[][];
        if (rawRows.length > 0) {
          const cleanedGrid = rawRows.filter(row => row && row.some(cell => cell !== undefined && cell !== null && String(cell).trim() !== ''));
          if (cleanedGrid.length > 0) {
            if (firstRowIsHeader) {
              setQubitHeaders(cleanedGrid[0].map((h, i) => String(h || '').trim() || `Column ${i + 1}`));
              setQubitRows(cleanedGrid.slice(1).map(row => row.map(cell => String(cell || '').trim())));
            } else {
              setQubitHeaders(cleanedGrid[0].map((_, i) => `Column ${i + 1}`));
              setQubitRows(cleanedGrid.map(row => row.map(cell => String(cell || '').trim())));
            }
            showToast(`Successfully imported Qubit Excel data!`, 'success');
          }
        }
      } catch (err: any) {
        showToast('Error parsing Excel: ' + err.message, 'error');
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const parseLaneMapExcelClient = (file: File) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target?.result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: 'array' });
        const sheet = workbook.Sheets[workbook.SheetNames[0]];
        const rawRows = XLSX.utils.sheet_to_json(sheet, { header: 1 }) as string[][];
        if (rawRows.length > 0) {
          const cleanedGrid = rawRows.filter(row => row && row.some(cell => cell !== undefined && cell !== null && String(cell).trim() !== ''));
          if (cleanedGrid.length > 0) {
            if (firstRowIsHeader) {
              setLaneHeaders(cleanedGrid[0].map((h, i) => String(h || '').trim() || `Column ${i + 1}`));
              setLaneRows(cleanedGrid.slice(1).map(row => row.map(cell => String(cell || '').trim())));
            } else {
              setLaneHeaders(cleanedGrid[0].map((_, i) => `Column ${i + 1}`));
              setLaneRows(cleanedGrid.map(row => row.map(cell => String(cell || '').trim())));
            }
            showToast(`Successfully imported Lane Mapping Excel data!`, 'success');
          }
        }
      } catch (err: any) {
        showToast('Error parsing Lane Map: ' + err.message, 'error');
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const handleGelImageUpload = (file: File) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const dataUrl = e.target?.result as string;
      setSelectedGelImage(dataUrl);
      setDetectedImages(prev => ({
        ...prev,
        gel: [...prev.gel.filter(x => !x.startsWith('data:')), dataUrl]
      }));
      showToast('Gel Image uploaded successfully!', 'success');
    };
    reader.readAsDataURL(file);
  };

  const handleGelImage2Upload = (file: File) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const dataUrl = e.target?.result as string;
      setSelectedGelImage2(dataUrl);
      setDetectedImages(prev => ({
        ...prev,
        gel: [...prev.gel.filter(x => !x.startsWith('data:')), dataUrl]
      }));
      showToast('Additional Gel Image uploaded successfully!', 'success');
    };
    reader.readAsDataURL(file);
  };

  const handleTapeStationImagesUpload = (files: FileList) => {
    const fileArray = Array.from(files);
    let loadedCount = 0;
    const newImages: TapeStationImage[] = [];
    const imagePaths: string[] = [];

    fileArray.forEach((file, idx) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        const dataUrl = e.target?.result as string;
        imagePaths.push(dataUrl);

        const sampleIdColIdx = qubitHeaders.findIndex(h => {
          const norm = h.toLowerCase().replace(/[^a-z0-9]/g, '');
          return ['sample', 'sampleid', 'id', 'name', 'samplename'].some(kw => norm.includes(kw));
        });
        const colIdx = sampleIdColIdx !== -1 ? sampleIdColIdx : 0;
        const sampleId = qubitRows[idx]?.[colIdx] || `Sample_${idx + 1}`;
        newImages.push({
          sample_id: sampleId,
          src: dataUrl
        });

        loadedCount++;
        if (loadedCount === fileArray.length) {
          setTapestationImages(prev => {
            const existing = [...prev];
            newImages.forEach(newImg => {
              const index = existing.findIndex(e => e.sample_id === newImg.sample_id);
              if (index > -1) {
                existing[index] = newImg;
              } else {
                existing.push(newImg);
              }
            });
            return existing;
          });

          setDetectedImages(prev => ({
            ...prev,
            tapestation: [...prev.tapestation.filter(x => !x.startsWith('data:')), ...imagePaths]
          }));
          showToast(`Uploaded ${loadedCount} TapeStation images!`, 'success');
        }
      };
      reader.readAsDataURL(file);
    });
  };

  const handleLogoUpload = (file: File, type: 'logo' | 'unipath') => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const dataUrl = e.target?.result as string;
      if (type === 'logo') {
        setLogoPath(dataUrl);
      } else {
        setUnipathLogoPath(dataUrl);
      }
      showToast('Logo uploaded successfully!', 'success');
    };
    reader.readAsDataURL(file);
  };

  const initializeWebEmptyProject = () => {
    setProjectId('NGS-WEB-PROJECT');
    setSubmittedTo('Dr. Amit Gupta');
    setInstitution('Unigenome Web Lab');
    setReportDate(new Date().toLocaleDateString('en-GB').replace(/\//g, '-'));

    setQubitHeaders(['Sample ID', 'Concentration (ng/µl)', 'Volume (µl)', 'Yield (µg)', 'Remarks']);
    setQubitRows([
      ['S1', '25.4', '15', '0.38', 'Good Quality'],
      ['S2', '18.1', '15', '0.27', 'Low Conc'],
      ['S3', '32.0', '15', '0.48', 'Good Quality']
    ]);
    setSamplesPreparedText('S1, S2, S3');

    setLaneHeaders(['Lane ID', 'Sample Name']);
    setLaneRows([
      ['1', 'S1'],
      ['2', 'S2'],
      ['3', 'S3']
    ]);

    setScanResult({
      success: true,
      imageFiles: []
    });

    showToast('Workspace initialized!', 'success');
  };

  const loadWebDemoData = () => {
    setProjectId('NGS-COMP-2026');
    setSubmittedTo('Dr. Sarah Jenkins');
    setInstitution('Institute of Genomics & Biotech');
    setReportDate(new Date().toLocaleDateString('en-GB').replace(/\//g, '-'));
    setServiceType('Transcriptome Sequencing');
    setPlatform('Illumina Novaseq X Plus');
    setReadLength('2 X 150 PE');
    setDataOutput('~06GB / Sample');
    setSampleType('Leaf / Arabidopsis');
    setShippingCondition('Dry Ice');

    setQubitHeaders(['Sample ID', 'Concentration (ng/µl)', 'Volume (µl)', 'Yield (µg)', 'Remarks']);
    setQubitRows([
      ['WT_Rep1', '45.2', '20', '0.90', 'High Quality'],
      ['WT_Rep2', '38.8', '20', '0.78', 'High Quality'],
      ['KO_Rep1', '22.4', '20', '0.45', 'Acceptable'],
      ['KO_Rep2', '14.5', '20', '0.29', 'Low Concentration'],
      ['KO_Rep3', '4.8', '20', '0.10', 'Failed QC']
    ]);
    setSamplesPreparedText('WT_Rep1, WT_Rep2, KO_Rep1, KO_Rep2, KO_Rep3');

    setLaneHeaders(['Lane ID', 'Sample Name']);
    setLaneRows([
      ['1', 'S1'],
      ['2', 'S2'],
      ['3', 'S3']
    ]);

    const mockGelSvg = 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="400" height="200" viewBox="0 0 400 200"><rect width="100%" height="100%" fill="%23111"/><text x="20" y="30" fill="%23fff" font-family="monospace" font-size="12">M  1  2  3  4  5</text><line x1="20" y1="50" x2="380" y2="50" stroke="%23333" stroke-width="2"/><line x1="25" y1="60" x2="35" y2="60" stroke="%2388f" stroke-width="4" opacity="0.8"/><line x1="55" y1="80" x2="65" y2="80" stroke="%238f8" stroke-width="6"/><line x1="85" y1="83" x2="95" y2="83" stroke="%238f8" stroke-width="6"/><line x1="115" y1="90" x2="125" y2="90" stroke="%238f8" stroke-width="4"/><line x1="145" y1="100" x2="155" y2="100" stroke="%238f8" stroke-width="4"/><line x1="175" y1="130" x2="185" y2="130" stroke="%23f88" stroke-width="2"/></svg>';
    const mockTS1 = 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="300" height="150" viewBox="0 0 300 150"><rect width="100%" height="100%" fill="%23fff" stroke="%23ccc"/><path d="M10 130 Q 80 130 150 50 T 290 130" fill="none" stroke="%231e3a8a" stroke-width="3"/><text x="110" y="30" fill="%231e3a8a" font-family="sans-serif" font-size="12" font-weight="bold">Peak: 450 bp</text></svg>';

    setSelectedGelImage(mockGelSvg);
    setTapestationImages([
      { sample_id: 'WT_Rep1', src: mockTS1 },
      { sample_id: 'WT_Rep2', src: mockTS1 },
      { sample_id: 'KO_Rep1', src: mockTS1 }
    ]);

    setDetectedImages({
      rnaQc: [],
      tapestation: [mockTS1],
      bioanalyzer: [],
      gel: [mockGelSvg],
      qubit: []
    });

    setScanResult({
      success: true,
      imageFiles: [mockGelSvg, mockTS1]
    });

    showToast('Loaded demo project data successfully!', 'success');
  };

  const handleBrowserPrint = () => {
    const iframe = document.querySelector('iframe');
    if (iframe && iframe.contentWindow) {
      iframe.contentWindow.focus();
      iframe.contentWindow.print();
    } else {
      showToast('Could not find report preview iframe to print', 'error');
    }
  };

  useEffect(() => {
    const saved = localStorage.getItem('ngs_project_path');
    if (saved) {
      setProjectPath(saved);
    }
  }, []);

  // Get all sample names from Lane Mapping or Qubit
  const getDiscoveredSampleOptions = (): Array<{ value: string; label: string }> => {
    if (laneRows.length > 0) {
      return laneRows.map(row => {
        const lane = row[0]?.trim();
        const sample = row[1]?.trim();
        return {
          value: sample || lane || '',
          label: lane && sample ? `Lane ${lane}` : ''
        };
      }).filter(opt => opt.value);
    }
    if (qubitRows.length > 0) {
      const sampleIdColIdx = qubitHeaders.findIndex(h => {
        const norm = h.toLowerCase().replace(/[^a-z0-9]/g, '');
        return ['sample', 'sampleid', 'id', 'name', 'samplename'].some(kw => norm.includes(kw));
      });
      const colIdx = sampleIdColIdx !== -1 ? sampleIdColIdx : 0;
      return qubitRows.map((row, idx) => ({
        value: row[colIdx]?.trim() || '',
        label: `Row ${idx + 1}`
      })).filter(opt => opt.value);
    }
    return [];
  };

  useEffect(() => {
    const options = getDiscoveredSampleOptions();
    if (options.length > 0) {
      setTapestationImages(prev => {
        const newImages = [...prev];
        if (newImages.length < options.length) {
          for (let i = newImages.length; i < options.length; i++) {
            const src = detectedImages.tapestation[i] || '';
            newImages.push({
              sample_id: options[i].value,
              src
            });
          }
        } else if (newImages.length > options.length) {
          newImages.splice(options.length);
        }

        return newImages.map((img, idx) => {
          const isDefault = !img.sample_id || /^Sample_\d+$/i.test(img.sample_id);
          return {
            ...img,
            sample_id: isDefault ? (options[idx]?.value || `Sample_${idx + 1}`) : img.sample_id
          };
        });
      });
    }
  }, [laneRows, qubitRows, qubitHeaders, detectedImages.tapestation]);

  // HTML Folder Browser Modal states
  const [showFolderBrowser, setShowFolderBrowser] = useState(false);
  const [browserPath, setBrowserPath] = useState('');
  const [browserDirs, setBrowserDirs] = useState<string[]>([]);
  const [browserParent, setBrowserParent] = useState('');
  const [browserLoading, setBrowserLoading] = useState(false);

  const fetchDirs = async (pathStr: string) => {
    setBrowserLoading(true);
    try {
      const response = await fetch(`/api/list-dirs?path=${encodeURIComponent(pathStr)}`);
      const res = await response.json();
      if (res.success) {
        setBrowserPath(res.currentPath);
        setBrowserDirs(res.dirs || []);
        setBrowserParent(res.parentPath || '');
      } else {
        showToast('Error listing directory: ' + (res.error || 'Unknown error'), 'error');
      }
    } catch (e: any) {
      showToast('Failed to load directory: ' + e.message, 'error');
    } finally {
      setBrowserLoading(false);
    }
  };

  const toBase64 = (file: File): Promise<string> => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = () => {
      const res = reader.result as string;
      const base64 = res.split(',')[1];
      resolve(base64);
    };
    reader.onerror = error => reject(error);
  });

  const getFilesFromEntry = async (entry: any): Promise<File[]> => {
    const files: File[] = [];
    if (entry.isFile) {
      const file = await new Promise<File>((resolve, reject) => entry.file(resolve, reject));
      (file as any).customRelativePath = entry.fullPath.substring(1);
      files.push(file);
    } else if (entry.isDirectory) {
      const dirReader = entry.createReader();
      const readAllEntries = async (): Promise<any[]> => {
        const allEntries: any[] = [];
        const read = async () => {
          const batch = await new Promise<any[]>((resolve, reject) => dirReader.readEntries(resolve, reject));
          if (batch.length > 0) {
            allEntries.push(...batch);
            await read();
          }
        };
        await read();
        return allEntries;
      };
      const entries = await readAllEntries();
      for (const childEntry of entries) {
        const childFiles = await getFilesFromEntry(childEntry);
        files.push(...childFiles);
      }
    }
    return files;
  };

  const uploadAndProcessFiles = async (files: File[]) => {
    setLoading(true);
    try {
      const ALLOWED_EXT = /\.(xlsx|xls|csv|png|jpg|jpeg|docx|txt|json)$/i;
      const relevantFiles = files.filter(f => ALLOWED_EXT.test(f.name) && f.size < 15 * 1024 * 1024);

      if (relevantFiles.length === 0) {
        showToast('No relevant QC, Excel, or Notes files found in selected folder', 'error');
        setLoading(false);
        return;
      }

      const payloadFiles = await Promise.all(relevantFiles.map(async f => {
        const content = await toBase64(f);
        return {
          name: f.name,
          path: (f as any).customRelativePath || f.webkitRelativePath || f.name,
          content
        };
      }));

      const response = await fetch('/api/upload-project', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ files: payloadFiles })
      });
      const res = await response.json();
      if (res.success) {
        setProjectPath(res.projectPath);
        setScanResult(res.scanResult);
        setLogoPath(res.scanResult.logoPath || '');
        setUnipathLogoPath(res.scanResult.unipathLogoPath || '');

        // Populate metadata
        const data = res.scanResult.wetLabData.project_id ? res.scanResult.wetLabData : res.scanResult.metadata;
        setProjectId(data.project_id || res.scanResult.metadata.project_id || 'Project');
        setSubmittedTo(data.submitted_to || 'Dr. Amit Gupta');
        setRefGenomeLink(data.ref_genome_link || res.scanResult.metadata.ref_genome_link || 'https://ftp.ncbi.nlm.nih.gov/genomes/all/GCF/000/001/405/GCF_000001405.40_GRCh38.p14/');
        setInstitution(data.client_org || res.scanResult.metadata.client_org || data.institution || 'Unigenome Bioinformatics Lab');
        setReportDate(data.report_date || reportDate);
        setServiceType(data.service_type || serviceType);
        setPlatform(data.platform || platform);
        setReadLength(data.read_length || readLength);
        setDataOutput(data.data_throughput || dataOutput);
        setSampleType(data.sample_type || 'Leaf');
        setShippingCondition(data.shipping_condition || 'Dry Ice');

        const resolvedSamplesVal = data.no_of_samples || String(data.sample_count || '0');
        if (resolvedSamplesVal !== '0') {
          setNoOfSamples(resolvedSamplesVal);
        }
        const resolvedLibsVal = data.no_of_libraries_prepared || data.no_of_samples || String(data.sample_count || '0');
        if (resolvedLibsVal !== '0') {
          setNoOfLibrariesPrepared(resolvedLibsVal);
        }

        // Auto-classify images using shared helper (gel first A-Z, then tape A-Z)
        const allImages = res.scanResult.imageFiles || [];
        const classified = classifyAndOrderImages(allImages);
        setDetectedImages({
          rnaQc: classified.rnaQc,
          tapestation: classified.tapestation,
          bioanalyzer: classified.bioanalyzer,
          gel: classified.gel,
          qubit: classified.qubit
        });

        // Parse Qubit — prefer exact-named qubit file from server, then client-side pick
        const allExcel = res.scanResult.excelFiles || [];
        const bestQubitFiles = res.scanResult.qubitFiles?.length > 0 ? res.scanResult.qubitFiles : pickQubitFile(allExcel);
        if (bestQubitFiles.length > 0) {
          parseQubitExcel(bestQubitFiles[0]);
        } else if (data.qubit_data) {
          if (data.qubit_data.headers && data.qubit_data.rows) {
            setQubitHeaders(data.qubit_data.headers);
            setQubitRows(data.qubit_data.rows);
          } else if (Array.isArray(data.qubit_data)) {
            setQubitHeaders(['Sample ID', 'Concentration (ng/µl)', 'Volume (µl)', 'Yield (µg)', 'Remarks']);
            setQubitRows(data.qubit_data.map(r => [
              String(r.sample_id || ''),
              String(r.conc || ''),
              String(r.vol || ''),
              String(r.yield || ''),
              String(r.remarks || '')
            ]));
          }
        }

        // Parse Lane Map — prefer exact-named lane file from server, then client-side pick
        const bestLaneFiles = res.scanResult.laneMapFiles?.length > 0
          ? res.scanResult.laneMapFiles
          : pickLaneFile(allExcel);
        if (data.lane_mapping && data.lane_mapping.rows && data.lane_mapping.rows.length > 0) {
          setLaneHeaders(data.lane_mapping.headers || ['Lane ID', 'Sample Name']);
          setLaneRows(data.lane_mapping.rows);
        } else if (bestLaneFiles.length > 0) {
          parseLaneMapExcel(bestLaneFiles[0]);
        }

        // Auto Gel Image (already A-Z sorted)
        if (data.gel_image_src) {
          setSelectedGelImage(data.gel_image_src);
        } else {
          const serverGel = res.scanResult.gelImages;
          if (serverGel && serverGel.length > 0) {
            setSelectedGelImage(serverGel[0]);
          } else if (classified.gel.length > 0) {
            setSelectedGelImage(classified.gel[0]);
          }
        }

        if (data.gel_image_src2) {
          setSelectedGelImage2(data.gel_image_src2);
        } else {
          const serverGel = res.scanResult.gelImages;
          if (serverGel && serverGel.length > 1) {
            setSelectedGelImage2(serverGel[1]);
          } else if (classified.gel.length > 1) {
            setSelectedGelImage2(classified.gel[1]);
          } else {
            setSelectedGelImage2('');
          }
        }

        // TapeStation images (A-Z sorted)
        if (data.tapestation_images) {
          setTapestationImages(data.tapestation_images);
        } else {
          const tapeSrcs = (res.scanResult.tapestationImages && res.scanResult.tapestationImages.length > 0)
            ? res.scanResult.tapestationImages
            : classified.tapestation;
          if (tapeSrcs.length > 0) {
            const samples = data.samples || [];
            setTapestationImages(tapeSrcs.map((src: string, i: number) => ({
              sample_id: samples[i] || `Sample_${i + 1}`,
              src
            })));
          }
        }

        showToast('Project folder uploaded and parsed successfully!', 'success');
      } else {
        showToast(res.error || 'Failed to upload folder', 'error');
      }
    } catch (err: any) {
      showToast('Upload error: ' + err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleDirectorySelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length > 0) {
      const ALLOWED_EXT = /\.(xlsx|xls|csv|png|jpg|jpeg|docx|txt|json)$/i;
      const relevantFiles = files.filter(f => ALLOWED_EXT.test(f.name) && f.size < 15 * 1024 * 1024);

      if (relevantFiles.length === 0) {
        showToast('No relevant QC, Excel, or Notes files found in selected folder', 'error');
        return;
      }
      setSelectedFiles(relevantFiles);
      const firstFile = relevantFiles[0];
      const pathPart = firstFile.webkitRelativePath || firstFile.name;
      const folderName = pathPart.split(/[\\/]/)[0] || 'Selected Folder';
      setProjectPath(folderName);
    }
  };

  const handleBrowse = () => {
    fileInputRef.current?.click();
  };

  const handleSelectBrowserFolder = () => {
    setProjectPath(browserPath);
    setShowFolderBrowser(false);
    handleScanFromPath(browserPath);
  };

  const handleScan = async () => {
    if (selectedFiles.length > 0) {
      await uploadAndProcessFiles(selectedFiles);
    } else {
      if (!projectPath.trim()) {
        showToast('Please specify a project folder path or select a folder first', 'error');
        return;
      }
      await handleScanFromPath(projectPath.trim());
    }
  };

  const handleScanFromPath = async (path: string) => {
    setLoading(true);

    // Reset all project-specific states to default values before scanning new folder
    setProjectId('');
    setSubmittedTo('Dr. Amit Gupta');
    setRefGenomeLink('https://ftp.ncbi.nlm.nih.gov/genomes/all/GCF/000/001/405/GCF_000001405.40_GRCh38.p14/');
    setInstitution('Unigenome Bioinformatics Lab');
    setReportDate(new Date().toLocaleDateString('en-GB').replace(/\//g, '-'));
    setServiceType('Transcriptome Sequencing');
    setPlatform('Illumina Novaseq X Plus');
    setReadLength('2 X 150 PE');
    setNoOfSamples('0');
    setNoOfLibrariesPrepared('0');
    setDataOutput('~06GB / Sample');
    setSampleType('Leaf');
    setShippingCondition('Dry Ice');

    setQubitRows([]);
    setLaneRows([]);
    setSelectedGelImage('');
    setTapestationImages([]);
    setLibrarySizes([]);
    setLogoPath('');
    setUnipathLogoPath('');
    setDetectedImages({
      rnaQc: [],
      tapestation: [],
      bioanalyzer: [],
      gel: [],
      qubit: []
    });

    try {
      localStorage.setItem('ngs_project_path', path);
      const response = await fetch('/api/scan-project', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectPath: path })
      });
      const res = await response.json();
      if (!res.success) {
        showToast(res.error || 'Failed to scan folder', 'error');
        return;
      }

      setScanResult(res);
      setLogoPath(res.logoPath || '');
      setUnipathLogoPath(res.unipathLogoPath || '');
      showToast('Project folder scanned successfully!', 'success');
      setActiveTab('project');

      // Populate metadata
      const data = res.wetLabData.project_id ? res.wetLabData : res.metadata;
      setProjectId(data.project_id || res.metadata.project_id || path.split(/[\\/]/).pop() || '');
      setSubmittedTo(data.submitted_to || 'Dr. Amit Gupta');
      setRefGenomeLink(data.ref_genome_link || res.metadata.ref_genome_link || 'https://ftp.ncbi.nlm.nih.gov/genomes/all/GCF/000/001/405/GCF_000001405.40_GRCh38.p14/');

      // Fixed: Support client_org mapping to Institution form field
      setInstitution(data.client_org || res.metadata.client_org || data.institution || 'Unigenome Bioinformatics Lab');

      setReportDate(data.report_date || reportDate);
      setServiceType(data.service_type || serviceType);
      setPlatform(data.platform || platform);
      setReadLength(data.read_length || readLength);
      setDataOutput(data.data_throughput || dataOutput);
      setSampleType(data.sample_type || 'Leaf');
      setShippingCondition(data.shipping_condition || 'Dry Ice');

      const resolvedSamplesVal = data.no_of_samples || String(data.sample_count || '0');
      if (resolvedSamplesVal !== '0') {
        setNoOfSamples(resolvedSamplesVal);
      }
      const resolvedLibsVal = data.no_of_libraries_prepared || data.no_of_samples || String(data.sample_count || '0');
      if (resolvedLibsVal !== '0') {
        setNoOfLibrariesPrepared(resolvedLibsVal);
      }

      if (data.samples && data.samples.length > 0) {
        setSamplesPreparedText(data.samples.join(', '));
      } else if (res.samples && res.samples.length > 0) {
        setSamplesPreparedText(res.samples.join(', '));
      } else {
        setSamplesPreparedText('');
      }

      // Auto-classify all found images using shared helper (gel first A-Z, then tape A-Z)
      const allImages = res.imageFiles || [];
      const classified = classifyAndOrderImages(allImages);
      setDetectedImages({
        rnaQc: classified.rnaQc,
        tapestation: classified.tapestation,
        bioanalyzer: classified.bioanalyzer,
        gel: classified.gel,
        qubit: classified.qubit
      });

      // Parse Qubit — prefer exact-named qubit file, then client-side pick
      const allExcel = res.excelFiles || [];
      const bestQubitFiles = res.qubitFiles?.length > 0 ? res.qubitFiles : pickQubitFile(allExcel);
      if (bestQubitFiles.length > 0) {
        parseQubitExcel(bestQubitFiles[0]);
      } else if (data.qubit_data) {
        if (data.qubit_data.headers && data.qubit_data.rows) {
          setQubitHeaders(data.qubit_data.headers);
          setQubitRows(data.qubit_data.rows);
        } else if (Array.isArray(data.qubit_data)) {
          setQubitHeaders(['Sample ID', 'Concentration (ng/µl)', 'Volume (µl)', 'Yield (µg)', 'Remarks']);
          setQubitRows(data.qubit_data.map(r => [
            String(r.sample_id || ''),
            String(r.conc || ''),
            String(r.vol || ''),
            String(r.yield || ''),
            String(r.remarks || '')
          ]));
        }
      }

      // Parse Lane Map — prefer exact-named lane file, then client-side pick
      const bestLaneFiles = res.laneMapFiles?.length > 0 ? res.laneMapFiles : pickLaneFile(allExcel);
      if (data.lane_mapping && data.lane_mapping.rows && data.lane_mapping.rows.length > 0) {
        setLaneHeaders(data.lane_mapping.headers || ['Lane ID', 'Sample Name']);
        setLaneRows(data.lane_mapping.rows);
      } else if (bestLaneFiles.length > 0) {
        parseLaneMapExcel(bestLaneFiles[0]);
      }

      // Auto Gel Image (already A-Z sorted)
      if (data.gel_image_src) {
        setSelectedGelImage(data.gel_image_src);
      } else if (res.gelImages && res.gelImages.length > 0) {
        setSelectedGelImage(res.gelImages[0]);
      } else if (classified.gel.length > 0) {
        setSelectedGelImage(classified.gel[0]);
      }

      if (data.gel_image_src2) {
        setSelectedGelImage2(data.gel_image_src2);
      } else if (res.gelImages && res.gelImages.length > 1) {
        setSelectedGelImage2(res.gelImages[1]);
      } else if (classified.gel.length > 1) {
        setSelectedGelImage2(classified.gel[1]);
      } else {
        setSelectedGelImage2('');
      }

      // TapeStation images (A-Z sorted)
      if (data.tapestation_images) {
        setTapestationImages(data.tapestation_images);
      } else {
        const tapeSrcs = (res.tapestationImages && res.tapestationImages.length > 0)
          ? res.tapestationImages
          : classified.tapestation;
        if (tapeSrcs.length > 0) {
          const samples = data.samples || [];
          setTapestationImages(tapeSrcs.map((src: string, i: number) => ({
            sample_id: samples[i] || `Sample_${i + 1}`,
            src
          })));
        }
      }

      // Load static content values from wetLabData if available
      if (res.wetLabData) {
        if (res.wetLabData.rna_isolation_qc) setRnaExtractionMethod(res.wetLabData.rna_isolation_qc);
        if (res.wetLabData.rna_isolation_qc_header) setRnaExtractionHeader(res.wetLabData.rna_isolation_qc_header);
        if (res.wetLabData.library_preparation) setLibraryPrepMethod(res.wetLabData.library_preparation);
        if (res.wetLabData.library_preparation_header) setLibraryPrepHeader(res.wetLabData.library_preparation_header);
        if (res.wetLabData.cluster_generation) setSequencingMethod(res.wetLabData.cluster_generation);
        if (res.wetLabData.cluster_generation_header) setSequencingHeader(res.wetLabData.cluster_generation_header);
        if (res.wetLabData.library_qc) setQcDescription(res.wetLabData.library_qc);
        if (res.wetLabData.library_qc_header) setQcDescriptionHeader(res.wetLabData.library_qc_header);
        if (res.wetLabData.conclusions_header) setConclusionHeader(res.wetLabData.conclusions_header);
        const conclusionsData = res.wetLabData.conclusions || res.wetLabData.inferences || res.wetLabData.wet_lab_inferences || res.wetLabData.conclusion;
        if (conclusionsData && conclusionsData.length > 0) {
          setConclusionSection(Array.isArray(conclusionsData) ? conclusionsData.join('\n') : String(conclusionsData));
        }
        if (res.wetLabData.selected_template_id) setSelectedTemplateId(res.wetLabData.selected_template_id);
        if (res.wetLabData.rna_isolation_qc || res.wetLabData.selected_template_id) {
          setUseStandardTemplate(false);
        }
      }

      setActiveTab('project');

    } catch (e: any) {
      showToast('Scan error: ' + e.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const parseQubitExcel = async (file: string) => {
    try {
      const response = await fetch('/api/parse-qubit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ filePath: file })
      });
      const res = await response.json();
      if (res.success && res.qubitData) {
        const data = res.qubitData;
        if (data.length > 0) {
          setQubitHeaders(['Sample ID', 'Concentration (ng/µl)', 'Volume (µl)', 'Yield (µg)', 'Remarks']);
          setQubitRows(data.map(r => [
            String(r.sample_id || ''),
            String(r.conc || ''),
            String(r.vol || ''),
            String(r.yield || ''),
            String(r.remarks || '')
          ]));
        }
        setLibrarySizes(data.map(() => 350));
      }
    } catch (e: any) {
      showToast('Failed to parse Qubit file: ' + e.message, 'error');
    }
  };

  const parseLaneMapExcel = async (file: string) => {
    try {
      const response = await fetch('/api/parse-lane-map', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ filePath: file })
      });
      const res = await response.json();
      if (res.success && res.lanes) {
        setLaneHeaders(['Lane ID', 'Sample Name']);
        setLaneRows(res.lanes.map(l => [String(l.lane || ''), String(l.sample || '')]));
      }
    } catch (e: any) {
      showToast('Failed to parse Gel lane map: ' + e.message, 'error');
    }
  };

  // Drag and drop events
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(true);
  };

  const handleDragLeave = () => {
    setDragOver(false);
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);

    const items = e.dataTransfer.items;
    if (items && items.length > 0) {
      const files: File[] = [];
      for (let i = 0; i < items.length; i++) {
        const entry = items[i].webkitGetAsEntry();
        if (entry) {
          const entryFiles = await getFilesFromEntry(entry);
          files.push(...entryFiles);
        }
      }
      if (files.length > 0) {
        const ALLOWED_EXT = /\.(xlsx|xls|csv|png|jpg|jpeg|docx|txt|json)$/i;
        const relevantFiles = files.filter(f => ALLOWED_EXT.test(f.name) && f.size < 15 * 1024 * 1024);

        if (relevantFiles.length === 0) {
          showToast('No relevant QC, Excel, or Notes files found in selected folder', 'error');
          return;
        }
        setSelectedFiles(relevantFiles);
        const firstFile = relevantFiles[0];
        const pathPart = (firstFile as any).customRelativePath || firstFile.webkitRelativePath || firstFile.name;
        const folderName = pathPart.split(/[\\/]/)[0] || 'Selected Folder';
        setProjectPath(folderName);
      }
    }
  };

  // Editable table helpers
  const handleUpdateQubitHeader = (colIdx: number, val: string) => {
    const updated = [...qubitHeaders];
    updated[colIdx] = val;
    setQubitHeaders(updated);
  };

  const handleUpdateQubitCell = (rowIdx: number, colIdx: number, val: string) => {
    const updated = [...qubitRows];
    updated[rowIdx] = [...updated[rowIdx]];
    updated[rowIdx][colIdx] = val;
    setQubitRows(updated);
  };

  const handleAddQubitRow = () => {
    const newRow = Array(qubitHeaders.length).fill('');
    newRow[0] = `S${qubitRows.length + 1}`;
    setQubitRows([...qubitRows, newRow]);
  };

  const handleDeleteQubitRow = (rowIdx: number) => {
    setQubitRows(qubitRows.filter((_, i) => i !== rowIdx));
  };

  const handleAddQubitColumn = () => {
    setQubitHeaders([...qubitHeaders, `New Column`]);
    setQubitRows(qubitRows.map(row => [...row, '']));
  };

  const handleDeleteQubitColumn = (colIdx: number) => {
    setQubitHeaders(qubitHeaders.filter((_, i) => i !== colIdx));
    setQubitRows(qubitRows.map(row => row.filter((_, i) => i !== colIdx)));
  };

  const handleUpdateLaneHeader = (colIdx: number, val: string) => {
    const updated = [...laneHeaders];
    updated[colIdx] = val;
    setLaneHeaders(updated);
  };

  const handleUpdateLaneCell = (rowIdx: number, colIdx: number, val: string) => {
    const updated = [...laneRows];
    updated[rowIdx] = [...updated[rowIdx]];
    updated[rowIdx][colIdx] = val;
    setLaneRows(updated);
  };

  const handleAddLaneRow = () => {
    const newRow = Array(laneHeaders.length).fill('');
    newRow[0] = String(laneRows.length + 1);
    setLaneRows([...laneRows, newRow]);
  };

  const handleDeleteLaneRow = (rowIdx: number) => {
    setLaneRows(laneRows.filter((_, i) => i !== rowIdx));
  };

  const handleAddLaneColumn = () => {
    setLaneHeaders([...laneHeaders, `New Column`]);
    setLaneRows(laneRows.map(row => [...row, '']));
  };

  const handleDeleteLaneColumn = (colIdx: number) => {
    setLaneHeaders(laneHeaders.filter((_, i) => i !== colIdx));
    setLaneRows(laneRows.map(row => row.filter((_, i) => i !== colIdx)));
  };

  const handleExcelPaste = () => {
    if (!excelPasteText.trim()) return;
    const lines = excelPasteText.trim().split('\n');
    const grid = lines.map(line => line.split('\t').map(cell => cell.trim()));
    if (grid.length === 0) return;

    if (activeTab === 'samples') {
      if (firstRowIsHeader) {
        setQubitHeaders(grid[0]);
        setQubitRows(grid.slice(1));
      } else {
        setQubitHeaders(grid[0].map((_, i) => `Column ${i + 1}`));
        setQubitRows(grid);
      }
      showToast(`Successfully pasted Qubit data!`, 'success');
    } else {
      if (firstRowIsHeader) {
        setLaneHeaders(grid[0]);
        setLaneRows(grid.slice(1));
      } else {
        setLaneHeaders(grid[0].map((_, i) => `Column ${i + 1}`));
        setLaneRows(grid);
      }
      showToast(`Successfully pasted Lane mapping!`, 'success');
    }
    setShowPasteModal(false);
    setExcelPasteText('');
  };

  // CSV Import / Export
  const handleImportCSV = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result as string;
      const lines = text.split('\n').filter(Boolean);
      const grid = lines.map(line => {
        return line.split(',').map(cell => cell.replace(/^["']|["']$/g, '').trim());
      });
      if (grid.length === 0) return;

      if (activeTab === 'samples') {
        if (firstRowIsHeader) {
          setQubitHeaders(grid[0]);
          setQubitRows(grid.slice(1));
        } else {
          setQubitHeaders(grid[0].map((_, i) => `Column ${i + 1}`));
          setQubitRows(grid);
        }
        showToast(`Successfully imported Qubit CSV!`, 'success');
      } else {
        if (firstRowIsHeader) {
          setLaneHeaders(grid[0]);
          setLaneRows(grid.slice(1));
        } else {
          setLaneHeaders(grid[0].map((_, i) => `Column ${i + 1}`));
          setLaneRows(grid);
        }
        showToast(`Successfully imported Lane CSV!`, 'success');
      }
    };
    reader.readAsText(file);
  };

  const handleExportCSV = () => {
    if (activeTab === 'samples') {
      const csvContent = [
        qubitHeaders.map(h => `"${h}"`).join(','),
        ...qubitRows.map(row => row.map(cell => `"${cell}"`).join(','))
      ].join('\n');
      const blob = new Blob([csvContent], { type: 'text/csv' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${projectId || 'NGS'}_sample_metadata.csv`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('Exported CSV file', 'success');
    } else {
      const csvContent = [
        laneHeaders.map(h => `"${h}"`).join(','),
        ...laneRows.map(row => row.map(cell => `"${cell}"`).join(','))
      ].join('\n');
      const blob = new Blob([csvContent], { type: 'text/csv' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${projectId || 'NGS'}_lane_mapping.csv`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('Exported Lane Mapping CSV file', 'success');
    }
  };

  // Custom pages addition
  const handleAddCustomPage = () => {
    if (!newPageTitle.trim()) return;
    const pageId = `custom_${Date.now()}`;
    const newPage: CustomPage = {
      id: pageId,
      title: newPageTitle,
      content: newPageContent
    };
    setCustomPages([...customPages, newPage]);
    setReportPages([
      ...reportPages,
      { id: pageId, title: `Custom: ${newPageTitle}`, hidden: false, type: 'custom', customId: pageId }
    ]);
    setNewPageTitle('');
    setNewPageContent('');
    setShowAddPageModal(false);
    showToast('Added custom page successfully!', 'success');
  };

  const movePage = (index: number, direction: 'up' | 'down') => {
    if (direction === 'up' && index === 0) return;
    if (direction === 'down' && index === reportPages.length - 1) return;
    const targetIdx = direction === 'up' ? index - 1 : index + 1;
    const copy = [...reportPages];
    const temp = copy[index];
    copy[index] = copy[targetIdx];
    copy[targetIdx] = temp;
    setReportPages(copy);
  };

  const togglePageVisibility = (id: string) => {
    setReportPages(
      reportPages.map(p => p.id === id ? { ...p, hidden: !p.hidden } : p)
    );
  };

  // Navigation wizard
  const handleNextTab = () => {
    const currentIdx = tabsList.indexOf(activeTab);
    if (currentIdx < tabsList.length - 1) {
      setActiveTab(tabsList[currentIdx + 1]);
    }
  };

  const handlePrevTab = () => {
    const currentIdx = tabsList.indexOf(activeTab);
    if (currentIdx > 0) {
      setActiveTab(tabsList[currentIdx - 1]);
    }
  };

  // Compile full report payload and call generator
  const triggerGenerate = async (
    type: 'interim' | 'comprehensive',
    format: 'pdf' | 'docx' | 'html' | 'all' = 'all',
    templateOverride?: string
  ) => {
    const effectiveProjectPath = projectPath || `scratch/uploaded_project/${(projectId || 'NGS').replace(/[^a-zA-Z0-9_-]/g, '_')}`;

    const buttonKey = templateOverride
      ? 'alt_a4'
      : format === 'docx'
        ? (type === 'interim' ? 'interim_docx' : 'comprehensive_docx')
        : type;
    setGeneratingButton(buttonKey);
    setGenerationSuccess(false);

    try {
      const activePages = reportPages.filter(p => !p.hidden).map(p => p.type);
      const payload = {
        activePages,
        project_id: projectId,
        report_date: reportDate,
        client_name: submittedTo,
        submitted_to: submittedTo,
        ref_genome_link: refGenomeLink,
        client_org: institution, // Maps to client_org in EJS and parsed json backend
        service_type: serviceType,
        platform: platform,
        read_length: readLength,
        no_of_samples: noOfSamples,
        no_of_libraries_prepared: noOfLibrariesPrepared,
        data_throughput: dataOutput,
        sample_type: sampleType,
        shipping_condition: shippingCondition,
        samples: samplesPreparedText.split(',').map(s => s.trim()).filter(Boolean),
        qubit_data: { headers: qubitHeaders, rows: qubitRows },
        library_sizes: librarySizes.length ? librarySizes : qubitRows.map(() => 350),
        gel_image_src: selectedGelImage,
        gel_image_src2: selectedGelImage2,
        lane_mapping: {
          headers: laneHeaders,
          rows: laneRows
        },
        tapestation_images: tapestationImages.filter(img => img.src),
        rna_isolation_qc: isDna ? rnaExtractionMethod.replace(/\bmRNA\b/g, 'DNA').replace(/\bRNA\b/g, 'DNA') : rnaExtractionMethod,
        rna_isolation_qc_header: isDna ? rnaExtractionHeader.replace(/\bmRNA\b/g, 'DNA').replace(/\bRNA\b/g, 'DNA') : rnaExtractionHeader,
        library_preparation: isDna ? libraryPrepMethod.replace(/\bmRNA\b/g, 'DNA').replace(/\bRNA\b/g, 'DNA') : libraryPrepMethod,
        library_preparation_header: isDna ? libraryPrepHeader.replace(/\bmRNA\b/g, 'DNA').replace(/\bRNA\b/g, 'DNA') : libraryPrepHeader,
        cluster_generation: isDna ? sequencingMethod.replace(/Novaseq 6000/gi, 'Novaseq X Plus').replace(/\bmRNA\b/g, 'DNA').replace(/\bRNA\b/g, 'DNA') : sequencingMethod.replace(/Novaseq 6000/gi, 'Novaseq X Plus'),
        cluster_generation_header: sequencingHeader,
        library_qc: qcDescription,
        library_qc_header: qcDescriptionHeader,
        conclusions: [isDna ? conclusionSection.replace(/\bmRNA\b/g, 'DNA').replace(/\bRNA\b/g, 'DNA') : conclusionSection],
        conclusions_header: conclusionHeader,
        selected_template_id: selectedTemplateId,
        selected_report_template: selectedTemplateId === '16s' ? 'report_16s' : 'report_comprehensive',
        advanced: {
          autoNumberFigures,
          autoGenerateConclusions,
          autoInsertHeaderFooter,
          confidentialWatermark,
          useClientBranding
        },
        branding: {
          headerText,
          footerText,
          confidentialStatement
        }
      };

      const finalType = format === 'docx' ? 'interim' : type;
      // Main buttons MUST always generate the primary report_interim template.
      // Alternate creative template is only used when explicitly requested via templateOverride.
      const targetTemplate = templateOverride || (finalType === 'interim'
        ? 'report_interim'
        : (selectedTemplateId === '16s' ? 'report_16s' : 'report_comprehensive'));

      const requestedFormats = format === 'docx'
        ? ['docx']
        : format === 'html'
        ? ['html']
        : format === 'pdf'
        ? ['html', 'pdf']
        : ['html', 'pdf', 'docx'];

      const response = await fetch('/api/generate-report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectPath: effectiveProjectPath,
          wetLabData: payload,
          reportType: finalType,
          template: targetTemplate,
          formats: requestedFormats
        })
      });
      const res = await response.json();
      if (res.success) {
        setGenerationSuccess(true);
        // Store downloadable file links
        if (res.files && res.files.length > 0) {
          setDownloadableFiles(res.files);
          
          // Determine which files to automatically download
          const filesToAutoDownload = (format === 'docx')
            ? res.files.filter((f: any) => f.path?.toLowerCase().endsWith('.docx') || f.name?.toLowerCase().endsWith('.docx'))
            : (format === 'html')
            ? res.files.filter((f: any) => f.path?.toLowerCase().endsWith('.html') || f.name?.toLowerCase().endsWith('.html'))
            : res.files; // For 'pdf' (Generate PDF & HTML) or 'all', download both/all compiled deliverables

          filesToAutoDownload.forEach((targetFile: any, index: number) => {
            if (targetFile && targetFile.downloadUrl) {
              setTimeout(() => {
                const a = document.createElement('a');
                a.href = targetFile.downloadUrl;
                const fileName = targetFile.name || targetFile.path?.split(/[\\/]/).pop() || `${projectId || 'NGS'}_${finalType}_report`;
                a.download = fileName;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
              }, index * 400);
            }
          });
        } else {
          setDownloadableFiles([]);
        }
        if (!res.isWebUpload) {
          showToast(`Successfully generated report in deliverables directory!`, 'success');
        } else {
          showToast(`Report ready — click the download buttons below!`, 'success');
        }
        setTimeout(() => {
          setGenerationSuccess(false);
          setGeneratingButton(null);
          // Keep downloadableFiles visible so user can still download
        }, 3000);
      } else {
        showToast(res.error || 'Generation failed', 'error');
        setGeneratingButton(null);
      }
    } catch (e: any) {
      showToast('Network error during generation: ' + e.message, 'error');
      setGeneratingButton(null);
    }
  };

  const downloadWetLabJson = () => {
    const payload = {
      project_id: projectId,
      report_date: reportDate,
      client_name: submittedTo,
      submitted_to: submittedTo,
      ref_genome_link: refGenomeLink,
      client_org: institution,
      service_type: serviceType,
      platform: platform,
      read_length: readLength,
      no_of_samples: noOfSamples,
      no_of_libraries_prepared: noOfLibrariesPrepared,
      data_throughput: dataOutput,
      sample_type: sampleType,
      shipping_condition: shippingCondition,
      samples: samplesPreparedText.split(',').map(s => s.trim()).filter(Boolean),
      qubit_data: { headers: qubitHeaders, rows: qubitRows },
      library_sizes: librarySizes.length ? librarySizes : qubitRows.map(() => 350),
      gel_image_src: selectedGelImage,
      gel_image_src2: selectedGelImage2,
      lane_mapping: {
        headers: laneHeaders,
        rows: laneRows
      },
      tapestation_images: tapestationImages.filter(img => img.src),
      rna_isolation_qc: isDna ? rnaExtractionMethod.replace(/\bmRNA\b/g, 'DNA').replace(/\bRNA\b/g, 'DNA') : rnaExtractionMethod,
      rna_isolation_qc_header: isDna ? rnaExtractionHeader.replace(/\bmRNA\b/g, 'DNA').replace(/\bRNA\b/g, 'DNA') : rnaExtractionHeader,
      library_preparation: isDna ? libraryPrepMethod.replace(/\bmRNA\b/g, 'DNA').replace(/\bRNA\b/g, 'DNA') : libraryPrepMethod,
      library_preparation_header: isDna ? libraryPrepHeader.replace(/\bmRNA\b/g, 'DNA').replace(/\bRNA\b/g, 'DNA') : libraryPrepHeader,
      cluster_generation: isDna ? sequencingMethod.replace(/Novaseq 6000/gi, 'Novaseq X Plus').replace(/\bmRNA\b/g, 'DNA').replace(/\bRNA\b/g, 'DNA') : sequencingMethod.replace(/Novaseq 6000/gi, 'Novaseq X Plus'),
      cluster_generation_header: sequencingHeader,
      library_qc: qcDescription,
      library_qc_header: qcDescriptionHeader,
      conclusions: [isDna ? conclusionSection.replace(/\bmRNA\b/g, 'DNA').replace(/\bRNA\b/g, 'DNA') : conclusionSection],
      conclusions_header: conclusionHeader,
      selected_template_id: selectedTemplateId,
      selected_report_template: selectedTemplateId === '16s' ? 'report_16s' : 'report_comprehensive',
    };

    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(payload, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute("href", dataStr);
    downloadAnchor.setAttribute("download", `${projectId || 'project'}_wet_lab_data.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
    showToast('Downloaded wet_lab_data.json successfully!', 'success');
  };

  const handleTemplateToggle = (checked: boolean) => {
    setUseStandardTemplate(checked);
    if (checked) {
      const tpl = STATIC_TEMPLATES.find(t => t.id === selectedTemplateId) || STATIC_TEMPLATES[0];
      setRnaExtractionHeader(tpl.rnaExtractionHeader);
      setRnaExtractionMethod(tpl.rnaExtractionContent);
      setLibraryPrepHeader(tpl.libraryPrepHeader);
      setLibraryPrepMethod(tpl.libraryPrepContent);
      setSequencingHeader(tpl.sequencingHeader);
      setSequencingMethod(tpl.sequencingContent);
      setQcDescriptionHeader(tpl.qcDescriptionHeader);
      setQcDescription(tpl.qcDescriptionContent);
      setConclusionHeader(tpl.conclusionHeader);
      setConclusionSection(tpl.conclusionContent);
    }
  };

  // Compile mock HTML for instantaneous preview inside standard template style
  const generateLivePreviewHtml = () => {
    const activePages = reportPages.filter(p => !p.hidden);
    const isCreative = selectedThemeId === 'creative';
    const isWgs = serviceType.toLowerCase().includes('wgs') ||
      serviceType.toLowerCase().includes('whole genome') ||
      (serviceType.toLowerCase().includes('genome') && !serviceType.toLowerCase().includes('exome'));
    const isWes = serviceType.toLowerCase().includes('wes') ||
      serviceType.toLowerCase().includes('whole exome') ||
      serviceType.toLowerCase().includes('exome') ||
      (selectedTemplateId as string) === 'wes';
    const isDna = isWgs ||
      isWes ||
      serviceType.toLowerCase().includes('16s') ||
      serviceType.toLowerCase().includes('its') ||
      serviceType.toLowerCase().includes('dna') ||
      serviceType.toLowerCase().includes('metagenome') ||
      (['16s', 'its', 'wgs', 'wes', 'shotgun_metagenomics'] as string[]).includes(selectedTemplateId);
    let previewStyles = isCreative ? `
      body { font-family: 'Inter', sans-serif; color: #334155; padding: 24px 0; background: #faf5ff; margin: 0; }
      .page { width: 210mm; min-height: 297mm; max-width: 95%; margin: 0 auto 24px auto; box-sizing: border-box; border: 1px solid #e2e8f0; padding: 18mm 20mm; box-shadow: 0 4px 16px rgba(109,40,217,0.08); background: #fff; border-radius: 8px; position: relative; }
      .logo-bar { display: flex; justify-content: space-between; border-bottom: 1px solid #f1f5f9; padding-bottom: 12px; margin-bottom: 30px; font-size: 11px; color: #64748b; font-weight: 600; }
      .title { font-size: 28px; font-weight: 800; color: #1e1b4b; margin-top: 100px; text-transform: uppercase; }
      .subtitle { font-size: 18px; color: #6d28d9; font-weight: 600; margin-bottom: 100px; }
      h2 { color: #1e1b4b; border-left: 4px solid #6d28d9; padding-left: 14px; margin-top: 24px; font-size: 18px; }
      table { width: 100%; border-collapse: collapse; font-size: 11.5px; margin-top: 15px; border-radius: 8px; overflow: hidden; border: 1px solid #e2e8f0; }
      table th { background: #f5f3ff; color: #6d28d9; padding: 10px 12px; text-align: left; font-weight: 700; text-transform: uppercase; font-size: 10px; }
      table td { border-bottom: 1px solid #f1f5f9; padding: 8px 12px; }
      table tr:nth-child(even) td { background: #fafbfd; }
      .watermark { position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%) rotate(-45deg); font-size: 60px; font-weight: bold; color: rgba(109, 40, 217, 0.08); pointer-events: none; z-index: 10; text-transform: uppercase; }
      .footer { position: absolute; bottom: 20px; left: 40px; right: 40px; display: flex; justify-content: space-between; font-size: 10px; color: #94a3b8; border-top: 1px solid #f1f5f9; padding-top: 8px; }
    ` : `
      body { font-family: 'Inter', sans-serif; color: #1e293b; padding: 24px 0; background: #f1f5f9; margin: 0; }
      .page { width: 210mm; min-height: 297mm; max-width: 95%; margin: 0 auto 24px auto; box-sizing: border-box; border: 1px solid #cbd5e1; padding: 18mm 20mm; box-shadow: 0 4px 16px rgba(0,0,0,0.08); background: #fff; border-radius: 4px; position: relative; }
      .logo-bar { display: flex; justify-content: space-between; border-bottom: 1px solid #e2e8f0; padding-bottom: 12px; margin-bottom: 30px; font-size: 11px; color: #64748b; font-weight: 600; }
      .title { font-size: 28px; font-weight: 800; color: #1e3a8a; margin-top: 100px; text-transform: uppercase; }
      .subtitle { font-size: 18px; color: #ea580c; font-weight: 600; margin-bottom: 100px; }
      h2 { color: #1e3a8a; border-bottom: 2px solid #ea580c; padding-bottom: 6px; margin-top: 24px; font-size: 20px; }
      table { width: 100%; border-collapse: collapse; font-size: 11px; margin-top: 15px; }
      table th { background: #1e3a8a; color: white; padding: 8px; text-align: left; }
      table td { border: 1px solid #e2e8f0; padding: 6px 8px; }
      table tr:nth-child(even) { background: #f8fafc; }
      .watermark { position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%) rotate(-45deg); font-size: 60px; font-weight: bold; color: rgba(226, 232, 240, 0.4); pointer-events: none; z-index: 10; text-transform: uppercase; }
      .footer { position: absolute; bottom: 20px; left: 40px; right: 40px; display: flex; justify-content: space-between; font-size: 10px; color: #94a3b8; border-top: 1px solid #f1f5f9; padding-top: 8px; }
    `;

    let html = `<html><head><style>${previewStyles}</style></head><body>`;

    activePages.forEach((page, index) => {
      html += `<div class="page">`;
      if (confidentialWatermark) {
        html += `<div class="watermark">CONFIDENTIAL</div>`;
      }
      if (autoInsertHeaderFooter) {
        html += `
          <div class="logo-bar">
            <span>${headerText}</span>
            <span>${projectId ? 'PROJ: ' + projectId : 'INTERIM REPORT'}</span>
          </div>
        `;
      }

      // Render content depending on page type
      if (page.type === 'cover') {
        html += `
          <div style="display: flex; justify-content: space-between; align-items: center; width: 100%; margin-bottom: 40px; padding-bottom: 20px;">
            ${logoPath ? `<img src="${resolveImageSrc(logoPath)}" style="max-height: 45px; max-width: 180px; object-fit: contain;" />` : `<div style="font-weight: 800; font-size: 20px; color: #1e3a8a;">UNIGENOME</div>`}
            ${unipathLogoPath ? `<img src="${resolveImageSrc(unipathLogoPath)}" style="max-height: 45px; max-width: 180px; object-fit: contain;" />` : ''}
          </div>
          <div style="text-align: center; padding-top: 40px;">
            <div style="font-size: 14px; text-transform: uppercase; font-weight: bold; color: #64748b; tracking: 0.1em;">Interim Quality Control & Sequencing Report</div>
            <div class="title">${projectId || 'NGS PROJECT REPORT'}</div>
            <div class="subtitle">${serviceType}</div>
            
            <div style="margin-top: 80px; font-size: 14px; line-height: 1.8;">
              <div><strong>Submitted To:</strong> ${submittedTo || 'N/A'}</div>
              <div><strong>Institution:</strong> ${institution || 'N/A'}</div>
              <div><strong>Date:</strong> ${reportDate}</div>
              <div><strong>Platform:</strong> ${platform}</div>
            </div>

            <div style="margin-top: 120px; font-size: 12px; color: #64748b;">
              Submitted by: Unigenome Biotech
            </div>
          </div>
        `;
      } else if (page.type === 'project') {
        html += `
          <h2>1. Project Specifications</h2>
          <table style="margin-top: 24px;">
            <tr><td><strong>Project ID</strong></td><td>${projectId || 'N/A'}</td></tr>
            <tr><td><strong>Submitted To</strong></td><td>${submittedTo || 'N/A'}</td></tr>
            <tr><td><strong>Institution</strong></td><td>${institution || 'N/A'}</td></tr>
            <tr><td><strong>Service Type</strong></td><td>${serviceType}</td></tr>
            <tr><td><strong>Platform</strong></td><td>${platform}</td></tr>
            <tr><td><strong>Read Length</strong></td><td>${readLength}</td></tr>
            <tr><td><strong>No. of Samples</strong></td><td>${noOfSamples}</td></tr>
            <tr><td><strong>No. of Libraries Prepared</strong></td><td>${noOfLibrariesPrepared}</td></tr>
            <tr><td><strong>Data output target</strong></td><td>${dataOutput}</td></tr>
            <tr><td><strong>Sample Type</strong></td><td>${sampleType}</td></tr>
            <tr><td><strong>Shipping Condition</strong></td><td>${shippingCondition}</td></tr>
          </table>

          <h3 style="margin-top: 30px; font-size: 14px; color: #1e3a8a;">${isDna ? rnaExtractionHeader.replace(/\bm?RNA\b/g, 'DNA') : rnaExtractionHeader}</h3>
          <p style="font-size: 12px; line-height: 1.6; color: #334155;">${isDna ? rnaExtractionMethod.replace(/\bm?RNA\b/g, 'DNA') : rnaExtractionMethod}</p>
        `;
      } else if (page.type === 'samples') {
        html += `
          <h2>2. ${isDna ? 'DNA' : 'RNA'} QC Quantification</h2>
          <p style="font-size: 12px; margin-bottom: 20px;">The samples were quantified using Qubit Fluorometric assay to determine precise concentrations.</p>
          <table>
            <thead>
              <tr>
                <th>S.N</th>
                ${qubitHeaders.map(h => `<th>${h}</th>`).join('')}
              </tr>
            </thead>
            <tbody>
              ${qubitRows.map((row, i) => `
                <tr>
                  <td>${i + 1}</td>
                  ${row.map(cell => `<td>${cell}</td>`).join('')}
                </tr>
              `).join('')}
            </tbody>
          </table>
        `;
      } else if (page.type === 'gel') {
        html += `
          <h2>3. Agarose Gel Analysis</h2>
          <p style="font-size: 12px;">${isDna ? 'DNA quality was validated using agarose Gel electrophoresis.' : 'Total RNA integrity was resolved on a agarose gel for assessment of 28S/18S ribosomal RNA bands.'}</p>
          <div style="border: 1px dashed #cbd5e1; height: 320px; display: flex; align-items: center; justify-content: center; background: #f8fafc; margin: 20px 0; border-radius: 8px;">
            ${selectedGelImage ?
            `<img src="${resolveImageSrc(selectedGelImage)}" style="max-height: 100%; max-width: 100%; object-fit: contain;"/>` :
            `<span style="color: #94a3b8; font-size: 12px;">[ Agarose Gel QC Image Not Loaded ]</span>`
          }
          </div>
          <div style="font-size: 11px; text-align: center; font-style: italic; color: #64748b; margin-bottom: 20px;">Figure 3.1: ${isDna ? 'DNA QC on Agarose Gel' : 'agarose Gel profile of experimental RNA samples.'}</div>
          ${laneRows && laneRows.length > 0 ? `
          <div style="margin-top: 20px; overflow-x: auto;">
            <div style="font-weight: bold; font-size: 12px; margin-bottom: 8px; color: #1e3a8a;">Lane ID to Sample Name Mapping</div>
            <table style="width: 100%; border-collapse: collapse; font-size: 11px;">
              <thead>
                <tr>
                  ${laneHeaders.map(h => `<th>${h}</th>`).join('')}
                </tr>
              </thead>
              <tbody>
                ${laneRows.map(row => `
                  <tr>
                    ${row.map(cell => `<td>${cell}</td>`).join('')}
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
          ` : ''}
        `;
      } else if (page.type === 'tapestation') {
        html += `
          <h2>4. TapeStation Size Distribution</h2>
          <p style="font-size: 12px;">Electrophoretic distribution profile of fragmented samples or final library preparation sizing.</p>
          <div style="grid-template-columns: repeat(2, 1fr); gap: 16px; display: grid; margin-top: 20px;">
            ${tapestationImages.filter(img => img.src).map(img => `
              <div style="border: 1px solid #e2e8f0; padding: 8px; border-radius: 6px; text-align: center; background: #fafafa;">
                <div style="font-weight: bold; font-size: 11px; margin-bottom: 6px; color: #1e3a8a;">${img.sample_id}</div>
                <div style="height: 120px; display: flex; align-items: center; justify-content: center; background: #fff;">
                  <img src="${resolveImageSrc(img.src)}" style="max-height: 100%; max-width: 100%; object-fit: contain;"/>
                </div>
              </div>
            `).join('')}
            ${tapestationImages.filter(img => img.src).length === 0 ? `<div style="grid-column: span 2; text-align: center; color: #94a3b8; padding: 40px; font-size: 12px;">[ No TapeStation Profile Images Assigned ]</div>` : ''}
          </div>
        `;
      } else if (page.type === 'conclusions') {
        html += `
          <h2>5. ${conclusionHeader}</h2>
          <div style="background: #f0fdf4; border-left: 4px solid #16a34a; padding: 16px; margin: 20px 0; border-radius: 4px;">
            <p style="font-size: 13px; font-weight: bold; color: #166534; margin: 0 0 8px 0;">Sequence Ready Verdict: PASS</p>
            <p style="font-size: 12px; margin: 0; color: #14532d; white-space: pre-line;">${isDna ? conclusionSection.replace(/\bm?RNA\b/g, 'DNA') : conclusionSection}</p>
          </div>
          
          <h3 style="margin-top: 20px; font-size: 14px; color: #1e3a8a;">${isDna ? libraryPrepHeader.replace(/\bm?RNA\b/g, 'DNA') : libraryPrepHeader}</h3>
          <p style="font-size: 12px; line-height: 1.6; color: #334155;">${isDna ? libraryPrepMethod.replace(/\bm?RNA\b/g, 'DNA') : libraryPrepMethod}</p>
          
          <h3 style="margin-top: 20px; font-size: 14px; color: #1e3a8a;">${qcDescriptionHeader}</h3>
          <p style="font-size: 12px; line-height: 1.6; color: #334155;">${qcDescription}</p>

          ${sequencingMethod.trim() ? `
          <h3 style="margin-top: 20px; font-size: 14px; color: #1e3a8a;">${sequencingHeader}</h3>
          <p style="font-size: 12px; line-height: 1.6; color: #334155;">${isDna ? sequencingMethod.replace(/Novaseq 6000/gi, 'Novaseq X Plus').replace(/\bm?RNA\b/g, 'DNA') : sequencingMethod.replace(/Novaseq 6000/gi, 'Novaseq X Plus')}</p>
          ` : ''}
        `;
      } else if (page.type === 'custom') {
        const cPage = customPages.find(cp => cp.id === page.customId);
        html += `
          <h2>${cPage?.title || 'Custom Section'}</h2>
          <div style="font-size: 12px; line-height: 1.6; margin-top: 20px; white-space: pre-wrap;">${cPage?.content || ''}</div>
        `;
      }

      if (autoInsertHeaderFooter) {
        html += `
          <div class="footer">
            <span>${confidentialStatement}</span>
            <span>Page ${index + 1} of ${activePages.length}</span>
          </div>
        `;
      }
      html += `</div>`;
    });

    html += `</body></html>`;
    return html;
  };

  return (
    <div className="h-screen w-full flex flex-col bg-[var(--bg-body)] font-sans text-slate-900 overflow-hidden">

      {/* Toast Notification */}
      {toast && (
        <div className="fixed top-20 right-4 z-50 animate-in fade-in slide-in-from-top-3 duration-200">
          <div className={`px-4 py-3 rounded-md border border-slate-200/50 shadow-lg text-sm font-semibold flex items-center gap-2 ${toast.type === 'success' ? 'bg-emerald-50 border-emerald-250 text-emerald-800' :
            toast.type === 'error' ? 'bg-rose-50 border-rose-250 text-rose-800' :
              'bg-sky-50 border-sky-200 text-sky-800'
            }`}>
            <span className={`w-2 h-2 rounded-full ${toast.type === 'success' ? 'bg-emerald-500 animate-pulse' : toast.type === 'error' ? 'bg-rose-500' : 'bg-sky-500'}`}></span>
            <span>{toast.text}</span>
          </div>
        </div>
      )}

      {/* Top Navbar Navigation */}
      <header className="w-full bg-surface-container-lowest/95 backdrop-blur-md border-b border-outline-variant/30 shrink-0 z-30 shadow-xs sticky top-0">
        <div className="w-full px-6 flex items-center justify-between h-16">

          {/* Left: Logo & Portal Home / Navigation Controls */}
          <div className="flex items-center shrink-0 gap-3 mr-4">
            <img
              src={logo}
              alt="Unigenome Logo"
              className="h-7 w-auto object-contain shrink-0 cursor-pointer hover:opacity-90 transition-opacity"
              onClick={() => setAppMode('home')}
              title="Return to Portal Home"
            />
            {appMode !== 'home' && (
              <button
                onClick={() => setAppMode('home')}
                className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-surface-container-low hover:bg-surface-container text-xs font-semibold text-on-surface border border-outline-variant/30 transition-colors shadow-2xs cursor-pointer"
                title="Return to Portal Home"
              >
                <span className="material-symbols-outlined text-sm">home</span>
                <span className="hidden sm:inline">Portal</span>
              </button>
            )}
          </div>

          {/* Center: Contextual Navigation depending on Mode */}
          {appMode === 'home' ? (
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-semibold text-outline uppercase tracking-wider hidden sm:inline">
                Clinical Genomics Operational Portal
              </span>
            </div>
          ) : appMode === 'archive' ? (
            <div className="flex items-center gap-2">
              <span className="px-3 py-1 rounded-lg bg-surface-container-high text-primary font-mono text-xs font-bold flex items-center gap-1.5 border border-primary/20">
                <span className="material-symbols-outlined text-base">folder_special</span>
                <span>Report Archive Repository</span>
              </span>
            </div>
          ) : appMode === 'qc' ? (
            <div className="flex items-center gap-2">
              <span className="px-3 py-1 rounded-lg bg-emerald-500/10 text-emerald-700 font-mono text-xs font-bold flex items-center gap-1.5 border border-emerald-500/30">
                <span className="material-symbols-outlined text-base">fact_check</span>
                <span>QC Report Automation Builder</span>
              </span>
            </div>
          ) : (
            /* Interim Builder 8-Step Pipeline */
            <nav className="flex-1 flex justify-start items-center h-full overflow-x-auto no-scrollbar gap-1.5 px-1">
              {[
                { id: 'init', label: 'Initialize' },
                { id: 'project', label: 'Project Info' },
                { id: 'lanes', label: 'Lane Mapper' },
                { id: 'samples', label: 'Sample Qubit' },
                { id: 'static', label: 'Method Text' },
                { id: 'qc', label: 'QC Media' },
                { id: 'preview', label: 'Report Preview' },
                { id: 'export', label: 'Export Center' },
              ].map((step, index) => {
                const isActive = activeTab === step.id;
                return (
                  <button
                    key={step.id}
                    onClick={() => setActiveTab(step.id as TabType)}
                    className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs transition-all relative shrink-0 cursor-pointer ${isActive
                        ? 'bg-surface-container text-primary font-semibold shadow-2xs border border-primary/25'
                        : 'text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface font-medium'
                      }`}
                  >
                    <span className={`w-5 h-5 rounded-full flex items-center justify-center font-mono text-[10px] font-bold shrink-0 transition-colors ${isActive
                        ? 'bg-primary text-on-primary shadow-xs'
                        : 'bg-surface-container-high text-on-surface'
                      }`}>
                      {index + 1}
                    </span>
                    <span>{step.label}</span>
                  </button>
                );
              })}
            </nav>
          )}

          {/* Right: Quick Switchers & Project Indicator */}
          <div className="flex items-center gap-2.5 shrink-0 ml-4">
            {/* UI Mode Switcher */}
            {appMode === 'builder' && (
              <button
                type="button"
                onClick={() => setUiVariant(v => v === 'simplified' ? 'classic' : 'simplified')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all shadow-2xs border cursor-pointer ${uiVariant === 'simplified'
                    ? 'bg-primary text-white border-primary shadow-xs hover:bg-primary/90'
                    : 'bg-surface-container-low hover:bg-surface-container text-on-surface border-outline-variant/30'
                  }`}
                title={uiVariant === 'simplified' ? 'Switch to Classic Studio' : 'Switch to Simplified View (v2)'}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">
                  {uiVariant === 'simplified' ? 'Simplified View' : 'Classic Studio'}
                </span>
              </button>
            )}

            {appMode === 'builder' ? (
              <>
                <button
                  onClick={() => setAppMode('qc')}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-surface-container-low hover:bg-surface-container text-xs font-semibold text-emerald-700 border border-outline-variant/30 transition-colors shadow-2xs cursor-pointer"
                  title="Switch to QC Report Builder"
                >
                  <span className="material-symbols-outlined text-sm">fact_check</span>
                  <span className="hidden md:inline">QC Builder</span>
                </button>
                <button
                  onClick={() => setAppMode('archive')}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-surface-container-low hover:bg-surface-container text-xs font-semibold text-primary border border-outline-variant/30 transition-colors shadow-2xs cursor-pointer"
                  title="Switch to Report Archive"
                >
                  <span className="material-symbols-outlined text-sm">folder_open</span>
                  <span className="hidden md:inline">Report Archive</span>
                </button>
              </>
            ) : appMode === 'qc' ? (
              <>
                <button
                  onClick={() => { setAppMode('builder'); setActiveTab('init'); }}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-surface-container-low hover:bg-surface-container text-xs font-semibold text-primary border border-outline-variant/30 transition-colors shadow-2xs cursor-pointer"
                  title="Switch to Interim Builder"
                >
                  <span className="material-symbols-outlined text-sm">biotech</span>
                  <span className="hidden md:inline">Interim Builder</span>
                </button>
                <button
                  onClick={() => setAppMode('archive')}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-surface-container-low hover:bg-surface-container text-xs font-semibold text-secondary border border-outline-variant/30 transition-colors shadow-2xs cursor-pointer"
                  title="Switch to Report Archive"
                >
                  <span className="material-symbols-outlined text-sm">folder_open</span>
                  <span className="hidden md:inline">Report Archive</span>
                </button>
              </>
            ) : appMode === 'archive' ? (
              <>
                <button
                  onClick={() => setAppMode('qc')}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-surface-container-low hover:bg-surface-container text-xs font-semibold text-emerald-700 border border-outline-variant/30 transition-colors shadow-2xs cursor-pointer"
                  title="Open QC Report Builder"
                >
                  <span className="material-symbols-outlined text-sm">fact_check</span>
                  <span className="hidden md:inline">QC Builder</span>
                </button>
                <button
                  onClick={() => { setAppMode('builder'); setActiveTab('init'); }}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary hover:bg-secondary text-xs font-semibold text-white shadow-xs transition-colors cursor-pointer"
                  title="Open Interim Report Builder"
                >
                  <span className="material-symbols-outlined text-sm">construction</span>
                  <span>Interim Builder</span>
                </button>
              </>
            ) : null}

            {(appMode === 'home' || appMode === 'builder') && (
              <button
                type="button"
                onClick={() => setShowRequestModal(true)}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300/70 text-xs font-semibold transition-colors shadow-2xs cursor-pointer"
                title="Request an Interim Report from Wet Lab"
              >
                <span className="material-symbols-outlined text-sm">notifications_active</span>
                <span className="hidden sm:inline">Request Interim</span>
                {activeInterimRequests.length > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-amber-600 text-white font-mono text-[10px] font-bold leading-none">
                    {activeInterimRequests.length}
                  </span>
                )}
              </button>
            )}

            <div className="flex items-center gap-2 px-2.5 py-1 rounded bg-surface-container-low border border-outline-variant/40">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-secondary-fixed-dim opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-secondary"></span>
              </span>
              <span className="font-mono text-xs font-semibold text-on-surface">
                {projectId || 'PRJ-STANDBY'}
              </span>
            </div>
          </div>
        </div>
      </header>

      {/* Main Workspace Frame */}
      <main className="flex-1 flex overflow-hidden relative bg-surface">
        {appMode === 'home' ? (
          /* ============================================================== */
          /* 0. PORTAL LANDING / MODE SELECTION PAGE                        */
          /* ============================================================== */
          <div className="w-full h-full overflow-y-auto px-6 py-10 flex flex-col items-center justify-center">
            <div className="max-w-7xl w-full mx-auto space-y-9 my-auto">

              {/* Header Title Section */}
              <div className="text-center space-y-3">
                <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-primary-fixed text-on-primary-fixed font-mono text-[11px] font-bold tracking-wide shadow-2xs">
                  <span className="material-symbols-outlined text-sm">genetics</span>
                  <span>CLINICAL GENOMICS WORKSPACE</span>
                </div>
                <h1 className="text-3xl sm:text-4xl font-extrabold text-on-surface tracking-tight">
                  Precision NGS Operational Suite
                </h1>
                <p className="text-sm text-on-surface-variant max-w-2xl mx-auto leading-relaxed">
                  Select an operational module to initiate a new interim report pipeline, compile rapid sample QC verdicts, or browse, search, and download archived clinical sequencing dossiers.
                </p>
              </div>

              {/* Compact Wet Lab Interim Request Notification Strip (Main Portal) */}
              {activeInterimRequests.length > 0 && (
                <div className="max-w-5xl mx-auto w-full rounded-xl border border-amber-300/80 bg-amber-50/80 px-3.5 py-2 shadow-2xs flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap min-w-0">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-amber-900 shrink-0">
                      <span className="material-symbols-outlined text-sm text-amber-600">notifications_active</span>
                      <span>Wet Lab Requests ({activeInterimRequests.length}):</span>
                    </span>
                    {activeInterimRequests.map((reqItem) => (
                      <div
                        key={reqItem.id}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-white border border-amber-200 px-2.5 py-1 text-[11px] shadow-2xs"
                      >
                        <span className="font-mono font-bold text-on-surface">{reqItem.ngsId}</span>
                        {reqItem.priority === 'urgent' && (
                          <span className="px-1 py-0.2 rounded bg-red-100 text-red-700 font-mono text-[9px] font-bold uppercase">
                            Urgent
                          </span>
                        )}
                        <span className="text-on-surface-variant hidden sm:inline">
                          • {reqItem.serviceType.split(' ')[0]} ({reqItem.requestedBy})
                        </span>
                        <button
                          type="button"
                          onClick={() => openRequestInBuilder(reqItem)}
                          className="ml-1 px-2 py-0.5 rounded bg-primary hover:bg-secondary text-white text-[10px] font-semibold cursor-pointer transition-colors"
                          title={reqItem.notes || 'Open in Interim Builder'}
                        >
                          Open
                        </button>
                        <button
                          type="button"
                          onClick={() => updateInterimRequestStatus(reqItem.id, 'completed')}
                          className="px-1.5 py-0.5 rounded bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-[10px] font-semibold cursor-pointer transition-colors"
                          title="Mark Done"
                        >
                          ✓
                        </button>
                      </div>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowRequestModal(true)}
                    className="text-[11px] font-semibold text-amber-800 hover:text-amber-950 underline underline-offset-2 cursor-pointer shrink-0"
                  >
                    + Request
                  </button>
                </div>
              )}

              {/* Three Core Module Cards */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 pt-1">

                {/* CARD 1: INTERIM REPORT BUILDER */}
                <div
                  onClick={() => { setAppMode('builder'); setActiveTab('init'); }}
                  className="group relative flex flex-col justify-between p-8 rounded-2xl bg-surface-container-lowest border border-outline-variant/30 hover:border-primary/60 shadow-sm hover:shadow-xl hover:-translate-y-1 transition-all duration-200 cursor-pointer"
                >
                  <div className="space-y-5">
                    <div className="flex items-center justify-between">
                      <div className="w-14 h-14 rounded-2xl bg-primary-fixed text-primary flex items-center justify-center shadow-xs group-hover:scale-105 transition-transform">
                        <span className="material-symbols-outlined text-3xl" style={{ fontVariationSettings: "'FILL' 1" }}>
                          biotech
                        </span>
                      </div>
                      <span className="px-2.5 py-1 rounded-full bg-surface-container-high text-primary font-mono text-[10px] font-bold uppercase tracking-wider">
                        Active Pipeline
                      </span>
                    </div>

                    <div>
                      <h2 className="text-2xl font-bold text-on-surface tracking-tight group-hover:text-primary transition-colors">
                        Interim Report Builder
                      </h2>
                      <p className="text-xs font-semibold text-secondary mt-1">
                        Sequential Wet Lab &amp; Analytics Compiler
                      </p>
                      <p className="text-xs text-on-surface-variant mt-2.5 leading-relaxed">
                        Execute the 8-stage verified wet lab interim workflow. Ingest run parameters, map agarose gel lanes, calculate Qubit quantification yields, tailor clinical narrative methods, and compile instant EJS reports.
                      </p>
                    </div>

                    {/* Features list */}
                    <div className="space-y-2 pt-1 border-t border-outline-variant/20">
                      {[
                        '8-Stage Step-by-Step Guided Protocol',
                        'Automatic Qubit & Yield Calculations',
                        'TapeStation 4150 & Gel QC Media Linking',
                        'Multi-Format Export (HTML, PDF, Word DOCX)'
                      ].map((item, idx) => (
                        <div key={idx} className="flex items-center gap-2 text-xs text-on-surface">
                          <span className="material-symbols-outlined text-sm text-secondary shrink-0">
                            check_circle
                          </span>
                          <span>{item}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Card Action Button */}
                  <div className="pt-6 mt-4 border-t border-outline-variant/20 flex flex-col gap-2">
                    <button
                      className="w-full py-3 px-4 rounded-xl bg-primary hover:bg-secondary text-white font-semibold text-xs flex items-center justify-center gap-2 shadow-sm transition-all group-hover:shadow-md cursor-pointer"
                      type="button"
                    >
                      <span>Launch Interim Builder</span>
                      <span className="material-symbols-outlined text-base group-hover:translate-x-0.5 transition-transform">
                        arrow_forward
                      </span>
                    </button>
                    <div className="flex items-center justify-between text-[11px] font-mono text-outline pt-1">
                      <span>Status: {projectId ? `Loaded (${projectId})` : 'Standby Workspace'}</span>
                      <span>8 Workflow Steps</span>
                    </div>
                  </div>
                </div>

                {/* CARD 2: QC REPORT BUILDER */}
                <div
                  onClick={() => setAppMode('qc')}
                  className="group relative flex flex-col justify-between p-8 rounded-2xl bg-surface-container-lowest border border-outline-variant/30 hover:border-emerald-500/70 shadow-sm hover:shadow-xl hover:-translate-y-1 transition-all duration-200 cursor-pointer"
                >
                  <div className="space-y-5">
                    <div className="flex items-center justify-between">
                      <div className="w-14 h-14 rounded-2xl bg-emerald-100 text-emerald-800 flex items-center justify-center shadow-xs group-hover:scale-105 transition-transform">
                        <span className="material-symbols-outlined text-3xl" style={{ fontVariationSettings: "'FILL' 1" }}>
                          fact_check
                        </span>
                      </div>
                      <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 font-mono text-[10px] font-bold uppercase tracking-wider border border-emerald-200">
                        Fast 3-Screen Intake
                      </span>
                    </div>

                    <div>
                      <h2 className="text-2xl font-bold text-on-surface tracking-tight group-hover:text-emerald-700 transition-colors">
                        QC Report Builder
                      </h2>
                      <p className="text-xs font-semibold text-emerald-700 mt-1">
                        Sample Quality Control &amp; Gel Verdicts
                      </p>
                      <p className="text-xs text-on-surface-variant mt-2.5 leading-relaxed">
                        Rapidly compile official 2–4 page Unigenome Sample QC Reports. Ingest Qubit fluorometer CSVs, apply rapid keyboard verdict tagging (P/D/F), verify gel lane mappings, and compile HTML, vector PDF, and Word DOCX deliverables.
                      </p>
                    </div>

                    {/* Features list */}
                    <div className="space-y-2 pt-1 border-t border-outline-variant/20">
                      {[
                        'Rapid 3-Screen Workflow (Start → Review → Export)',
                        'Keyboard Verdict Shortcuts (P: Pass, D: Degraded, F: Fail)',
                        'Deterministic Yield & Coherence Validation',
                        'Multi-Format Deliverables (HTML, Vector PDF, Word DOCX)'
                      ].map((item, idx) => (
                        <div key={idx} className="flex items-center gap-2 text-xs text-on-surface">
                          <span className="material-symbols-outlined text-sm text-emerald-600 shrink-0">
                            check_circle
                          </span>
                          <span>{item}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Card Action Button */}
                  <div className="pt-6 mt-4 border-t border-outline-variant/20 flex flex-col gap-2">
                    <button
                      className="w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs flex items-center justify-center gap-2 shadow-sm transition-all group-hover:shadow-md cursor-pointer"
                      type="button"
                    >
                      <span>Launch QC Builder</span>
                      <span className="material-symbols-outlined text-base group-hover:translate-x-0.5 transition-transform">
                        arrow_forward
                      </span>
                    </button>
                    <div className="flex items-center justify-between text-[11px] font-mono text-outline pt-1">
                      <span>Status: Intake Standby</span>
                      <span>3 Express Steps</span>
                    </div>
                  </div>
                </div>

                {/* CARD 3: REPORT ARCHIVE */}
                <div
                  onClick={() => setAppMode('archive')}
                  className="group relative flex flex-col justify-between p-8 rounded-2xl bg-surface-container-lowest border border-outline-variant/30 hover:border-secondary/60 shadow-sm hover:shadow-xl hover:-translate-y-1 transition-all duration-200 cursor-pointer"
                >
                  <div className="space-y-5">
                    <div className="flex items-center justify-between">
                      <div className="w-14 h-14 rounded-2xl bg-secondary-container text-on-secondary-container flex items-center justify-center shadow-xs group-hover:scale-105 transition-transform">
                        <span className="material-symbols-outlined text-3xl" style={{ fontVariationSettings: "'FILL' 1" }}>
                          folder_special
                        </span>
                      </div>
                      <span className="px-2.5 py-1 rounded-full bg-secondary-fixed text-on-secondary-fixed font-mono text-[10px] font-bold uppercase tracking-wider">
                        Repository
                      </span>
                    </div>

                    <div>
                      <h2 className="text-2xl font-bold text-on-surface tracking-tight group-hover:text-secondary transition-colors">
                        Report Archive
                      </h2>
                      <p className="text-xs font-semibold text-secondary mt-1">
                        Historical Clinical Sequencing Dossiers
                      </p>
                      <p className="text-xs text-on-surface-variant mt-2.5 leading-relaxed">
                        Explore, search, filter, and inspect preserved interim dossiers across all sequencing services. Seamlessly preview interactive HTML reports and download compiled run deliverables safely.
                      </p>
                    </div>

                    {/* Features list */}
                    <div className="space-y-2 pt-1 border-t border-outline-variant/20">
                      {[
                        'Multi-Service Taxonomy (RNA, WGS, WES, 16S, Microbial)',
                        'Full-Text Query & Instant NGS ID Search (⌘K)',
                        'In-App Tabbed HTML & PDF Document Previews',
                        'Preserved Storage Integrity & One-Click Downloads'
                      ].map((item, idx) => (
                        <div key={idx} className="flex items-center gap-2 text-xs text-on-surface">
                          <span className="material-symbols-outlined text-sm text-secondary shrink-0">
                            check_circle
                          </span>
                          <span>{item}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Card Action Button */}
                  <div className="pt-6 mt-4 border-t border-outline-variant/20 flex flex-col gap-2">
                    <button
                      className="w-full py-3 px-4 rounded-xl bg-secondary hover:bg-secondary/90 text-on-secondary font-semibold text-xs flex items-center justify-center gap-2 shadow-sm transition-all group-hover:shadow-md cursor-pointer"
                      type="button"
                    >
                      <span>Explore Report Archive</span>
                      <span className="material-symbols-outlined text-base group-hover:translate-x-0.5 transition-transform">
                        folder_open
                      </span>
                    </button>
                    <div className="flex items-center justify-between text-[11px] font-mono text-outline pt-1">
                      <span>Indexed: {archiveStats.projects} Projects</span>
                      <span>{archiveStats.files} Total Deliverables</span>
                    </div>
                  </div>
                </div>

              </div>

              {/* Bottom Quick Info Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-outline-variant/20 text-xs text-on-surface-variant">
                <div className="flex items-center gap-2.5 bg-surface-container-low px-4 py-3 rounded-xl border border-outline-variant/30">
                  <span className="material-symbols-outlined text-primary text-xl">storage</span>
                  <div>
                    <span className="font-semibold text-on-surface block">Storage Integrity</span>
                    <span className="text-[11px] text-outline font-mono">storage/interim_reports</span>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 bg-surface-container-low px-4 py-3 rounded-xl border border-outline-variant/30">
                  <span className="material-symbols-outlined text-secondary text-xl">speed</span>
                  <div>
                    <span className="font-semibold text-on-surface block">Multi-Platform Ready</span>
                    <span className="text-[11px] text-outline">NovaSeq X, MiSeq, AVITI, Oxford</span>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 bg-surface-container-low px-4 py-3 rounded-xl border border-outline-variant/30">
                  <span className="material-symbols-outlined text-tertiary text-xl">verified</span>
                  <div>
                    <span className="font-semibold text-on-surface block">Clinical Standards</span>
                    <span className="text-[11px] text-outline">EJS • Puppeteer PDF • Docx</span>
                  </div>
                </div>
              </div>

            </div>
          </div>
        ) : appMode === 'archive' ? (
          <div className="w-full h-full flex flex-col overflow-hidden">
            <FileManager />
          </div>
        ) : appMode === 'qc' ? (
          <div className="w-full h-full flex flex-col overflow-hidden">
            <QCReportBuilder
              onBackToHome={() => setAppMode('home')}
              showToast={showToast}
              defaultProjectId={projectId}
              defaultClientName={submittedTo}
            />
          </div>
        ) : (
          /* appMode === 'builder' */
          <div className="h-full overflow-y-auto p-6 pb-24 relative bg-surface w-full">
            <div className="max-w-full space-y-6 px-4">

              {/* Header bar inside active pane */}
              <div className="flex justify-between items-center mb-6">
                <div>
                  <span className="font-mono text-[10px] font-bold text-primary uppercase tracking-widest block">
                    Workspace Pipeline Panel
                  </span>
                  <h1 className="text-2xl font-bold text-on-surface tracking-tight mt-0.5">
                    {uiVariant === 'simplified' ? (
                      activeTab === 'project' ? 'Project Details & Service' :
                        (activeTab === 'lanes' || activeTab === 'samples' || activeTab === 'qc') ? 'Review & Verification' :
                          activeTab === 'static' ? 'Laboratory Methods & Narrative' :
                            activeTab === 'preview' ? 'Report Live Preview' :
                              activeTab === 'export' ? 'Export Deliverables' : 'Workspace Initialization'
                    ) : (
                      activeTab === 'init' ? 'Workspace Initialization' :
                        activeTab === 'project' ? 'Project Details' :
                          activeTab === 'lanes' ? 'Agarose Gel Lane Mapping' :
                            activeTab === 'samples' ? 'Sample Concentration & Yield' :
                              activeTab === 'static' ? 'Clinical Method Description' :
                                activeTab === 'qc' ? 'Quality Control Media' :
                                  activeTab === 'preview' ? 'EJS Report Compiler' :
                                    'Export Center'
                    )}
                  </h1>
                </div>

                <div className="flex items-center gap-3">
                  {scanResult && (
                    <>
                      <button
                        onClick={() => setScanResult(null)}
                        className="text-xs font-semibold text-on-surface hover:text-primary bg-surface-container-lowest border border-outline-variant/40 hover:bg-surface-container-low px-3 py-1.5 rounded-lg shadow-xs transition-all"
                      >
                        Reset Workspace
                      </button>
                      {isWebMode ? (
                        <label className="text-xs font-semibold text-on-primary bg-primary hover:bg-primary-container px-3.5 py-1.5 rounded-lg shadow-xs transition-all cursor-pointer flex items-center gap-1.5">
                          <FileSpreadsheet className="w-3.5 h-3.5" />
                          <span>Import Qubit</span>
                          <input
                            type="file"
                            accept=".xlsx,.xls"
                            className="hidden"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) parseQubitExcelClient(file);
                            }}
                          />
                        </label>
                      ) : (
                        <button
                          onClick={handleScan}
                          className="text-xs font-semibold text-on-primary bg-primary hover:bg-primary-container px-3.5 py-1.5 rounded-lg shadow-xs transition-all flex items-center gap-1.5"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          <span>Refresh Scan</span>
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>

              <AnimatePresence mode="wait">
                <motion.div
                  key={activeTab}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.2 }}
                  className="space-y-6 animate-in fade-in duration-300"
                >
                  {/* TAB 1: INITIALIZE */}
                  {activeTab === 'init' && (
                    <div className="space-y-4 animate-in fade-in slide-in-from-bottom-2 duration-300">
                      {/* Compact Wet Lab Interim Requests Strip (Builder Main Page) */}
                      {activeInterimRequests.length > 0 && (
                        <div className="rounded-xl border border-amber-300/80 bg-amber-50/80 px-3.5 py-2 shadow-2xs flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 flex-wrap min-w-0">
                            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-amber-900 shrink-0">
                              <span className="material-symbols-outlined text-sm text-amber-600">notifications_active</span>
                              <span>Requested ({activeInterimRequests.length}):</span>
                            </span>
                            {activeInterimRequests.map((reqItem) => (
                              <div
                                key={reqItem.id}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-white border border-amber-200 px-2.5 py-1 text-[11px] shadow-2xs"
                              >
                                <span className="font-mono font-bold text-on-surface">{reqItem.ngsId}</span>
                                {reqItem.priority === 'urgent' && (
                                  <span className="px-1 py-0.2 rounded bg-red-100 text-red-700 font-mono text-[9px] font-bold uppercase">
                                    Urgent
                                  </span>
                                )}
                                <span className="text-on-surface-variant hidden sm:inline">
                                  • {reqItem.serviceType.split(' ')[0]} ({reqItem.requestedBy})
                                </span>
                                <button
                                  type="button"
                                  onClick={() => openRequestInBuilder(reqItem)}
                                  className="ml-1 px-2 py-0.5 rounded bg-primary hover:bg-secondary text-white text-[10px] font-semibold cursor-pointer transition-colors"
                                  title={reqItem.notes || 'Pre-fill Project ID & Service'}
                                >
                                  Use
                                </button>
                                <button
                                  type="button"
                                  onClick={() => updateInterimRequestStatus(reqItem.id, 'completed')}
                                  className="px-1.5 py-0.5 rounded bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-[10px] font-semibold cursor-pointer transition-colors"
                                  title="Mark Done"
                                >
                                  ✓
                                </button>
                              </div>
                            ))}
                          </div>
                          <button
                            type="button"
                            onClick={() => setShowRequestModal(true)}
                            className="text-[11px] font-semibold text-amber-800 hover:text-amber-950 underline underline-offset-2 cursor-pointer shrink-0"
                          >
                            + Request
                          </button>
                        </div>
                      )}

                      <div className="bg-surface-container-lowest border border-outline-variant/30 rounded-2xl p-8 space-y-6 shadow-xs">
                        <div className="text-center space-y-2">
                          <div className="w-12 h-12 rounded-xl bg-surface-container-high flex items-center justify-center text-primary mx-auto shadow-xs">
                            <span className="material-symbols-outlined text-2xl">folder_special</span>
                          </div>
                          {isWebMode ? (
                            <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-secondary-fixed text-on-secondary-fixed border border-secondary/20 rounded-full text-[10px] font-bold uppercase tracking-wider">
                              <span className="w-1.5 h-1.5 rounded-full bg-secondary animate-pulse"></span>
                              Web Mode Active
                            </div>
                          ) : (
                            <p className="text-xs text-outline font-medium">Select a project deliverables folder containing raw QC and quantification files.</p>
                          )}
                        </div>

                        {isWebMode ? (
                          <div className="space-y-4 pt-2">
                            <div className="border border-outline-variant/30 bg-surface-container-low/60 rounded-xl p-5 text-center space-y-3">
                              <p className="text-xs text-on-surface-variant leading-relaxed">
                                You are running in <strong>Web Mode</strong> (standalone deployment). You can initialize an empty report workspace or load pre-built demo data instantly to test the application.
                              </p>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-md mx-auto">
                                <button
                                  onClick={initializeWebEmptyProject}
                                  className="bg-surface-container-lowest hover:bg-surface-container text-on-surface font-semibold text-xs border border-outline-variant/30 rounded-xl px-4 py-2.5 shadow-2xs transition-all flex items-center justify-center gap-2 cursor-pointer"
                                >
                                  <span className="material-symbols-outlined text-base text-primary">note_add</span>
                                  <span>Start Empty Project</span>
                                </button>
                                <button
                                  onClick={loadWebDemoData}
                                  className="bg-primary hover:bg-secondary text-white font-semibold text-xs rounded-xl px-4 py-2.5 shadow-xs transition-all flex items-center justify-center gap-2 cursor-pointer"
                                >
                                  <span className="material-symbols-outlined text-base">science</span>
                                  <span>Load Demo Data</span>
                                </button>
                              </div>
                            </div>

                            <div className="border-t border-outline-variant/20 pt-4">
                              <label className="block text-[11px] font-semibold text-outline uppercase tracking-wider mb-2">Or Upload Qubit Excel Sheet</label>
                              <label className="border border-dashed border-outline-variant/50 hover:border-primary/50 bg-surface-container-low/40 hover:bg-surface-container-low rounded-xl p-6 flex flex-col items-center justify-center cursor-pointer transition-all">
                                <span className="material-symbols-outlined text-3xl text-outline mb-1.5">upload_file</span>
                                <span className="text-xs font-semibold text-on-surface">Select Qubit Excel file</span>
                                <span className="text-[10px] text-outline mt-0.5">Direct client-side spreadsheet parse (.xlsx, .xls)</span>
                                <input
                                  type="file"
                                  accept=".xlsx,.xls"
                                  className="hidden"
                                  onChange={(e) => {
                                    const file = e.target.files?.[0];
                                    if (file) {
                                      setProjectId(file.name.replace(/\.[^/.]+$/, ''));
                                      initializeWebEmptyProject();
                                      parseQubitExcelClient(file);
                                    }
                                  }}
                                />
                              </label>
                            </div>
                          </div>
                        ) : (
                          <>
                            <div
                              className={`relative border-2 border-dashed rounded-xl p-10 flex flex-col items-center justify-center transition text-center min-h-[16rem] ${dragOver ? 'border-primary bg-primary/5' : 'border-outline-variant/40 bg-surface-container-low/50 hover:bg-surface-container-low hover:border-outline-variant'
                                } ${loading ? 'opacity-50 pointer-events-none' : ''}`}
                            >
                              <input
                                type="file" {...({ webkitdirectory: "true", directory: "true", multiple: true } as any)}
                                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                                ref={fileInputRef}
                                onChange={handleDirectorySelect}
                                onDragOver={handleDragOver}
                                onDragLeave={handleDragLeave}
                                onDrop={handleDrop}
                                disabled={loading}
                                title=""
                              />

                              {selectedFiles.length > 0 ? (
                                <div className="space-y-3 pointer-events-none">
                                  <div className="w-12 h-12 rounded-full bg-secondary-fixed text-on-secondary-fixed flex items-center justify-center mx-auto shadow-xs">
                                    <span className="material-symbols-outlined text-2xl">check_circle</span>
                                  </div>
                                  <span className="block text-sm font-bold text-on-surface">Folder Selected Successfully</span>
                                  <span className="block text-xs text-outline font-mono bg-surface-container border border-outline-variant/30 px-3 py-1.5 rounded-lg inline-block">
                                    {projectPath}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={(e) => { e.stopPropagation(); e.preventDefault(); setSelectedFiles([]); setProjectPath(''); }}
                                    className="pointer-events-auto bg-surface-container-lowest hover:bg-surface-container text-on-surface font-semibold text-xs border border-outline-variant/30 px-3.5 py-1.5 rounded-lg shadow-2xs transition-all cursor-pointer"
                                  >
                                    Clear Selection
                                  </button>
                                </div>
                              ) : (
                                <div className="space-y-2 pointer-events-none">
                                  <div className="w-12 h-12 rounded-xl bg-surface-container-high text-primary flex items-center justify-center mx-auto shadow-xs">
                                    <span className="material-symbols-outlined text-2xl">drive_folder_upload</span>
                                  </div>
                                  <span className="block text-sm font-bold text-on-surface">Drag & Drop Project Folder Here or Click to Browse</span>
                                  <span className="block text-xs text-outline">Select the deliverables folder containing raw QC and quantification files</span>
                                </div>
                              )}
                            </div>

                            <div className="space-y-4">
                              <div>
                                <label className="block text-[11px] font-semibold text-outline uppercase tracking-wider mb-1.5">Or Paste Path Manually</label>
                                <div className="flex gap-2">
                                  <input
                                    type="text"
                                    placeholder="e.g. C:\Users\Lab\Deliverables_260046"
                                    value={selectedFiles.length > 0 ? '' : projectPath}
                                    disabled={selectedFiles.length > 0 || loading}
                                    onChange={(e) => setProjectPath(e.target.value)}
                                    className="flex-1 bg-surface-container-low border border-outline-variant/40 rounded-lg px-3.5 py-2 text-xs font-mono text-on-surface placeholder:text-outline focus:outline-none focus:bg-surface-container focus:border-primary disabled:opacity-50 transition-all"
                                  />
                                  <button
                                    type="button"
                                    onClick={handleBrowse}
                                    disabled={loading}
                                    className="bg-surface-container-low hover:bg-surface-container text-on-surface font-semibold text-xs border border-outline-variant/30 rounded-lg px-4 py-2 transition-all shadow-2xs cursor-pointer disabled:opacity-50 shrink-0"
                                  >
                                    Browse Folder
                                  </button>
                                </div>
                              </div>

                              <button
                                type="button"
                                onClick={handleScan}
                                disabled={loading || (!projectPath.trim() && selectedFiles.length === 0)}
                                className="w-full bg-primary hover:bg-secondary text-white font-semibold text-xs rounded-xl py-3 shadow-xs transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                              >
                                {loading ? (
                                  <>
                                    <span className="material-symbols-outlined text-base animate-spin">progress_activity</span>
                                    <span>{selectedFiles.length > 0 ? 'Uploading & Processing Folder...' : 'Scanning & Auto-Mapping...'}</span>
                                  </>
                                ) : (
                                  <>
                                    <span className="material-symbols-outlined text-base">rocket_launch</span>
                                    <span>{selectedFiles.length > 0 ? 'Upload & Initialize Workspace' : 'Initialize Workspace'}</span>
                                  </>
                                )}
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    </div>
                  )}

                  {/* TAB 2: PROJECT INFO */}
                  {activeTab === 'project' && (
                    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-300">
                      {/* Primary Project Details */}
                      <div className="bg-surface-container-lowest border border-outline-variant/30 rounded-xl p-6 shadow-xs">
                        <div className="flex items-center gap-3 mb-6 pb-4 border-b border-outline-variant/20">
                          <div className="w-10 h-10 rounded-xl bg-surface-container-high flex items-center justify-center text-primary shrink-0 shadow-xs">
                            <span className="material-symbols-outlined text-2xl">description</span>
                          </div>
                          <div>
                            <h2 className="text-base font-bold text-on-surface tracking-tight">Project Details</h2>
                            <p className="text-xs text-outline">Primary sequencing and institutional parameters</p>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                          <div>
                            <label className="block text-[11px] font-semibold text-outline uppercase tracking-wider mb-1.5">Project ID</label>
                            <input
                              type="text"
                              value={projectId}
                              onChange={(e) => setProjectId(e.target.value)}
                              className="w-full bg-surface-container-low border border-outline-variant/40 rounded-lg px-3 py-2 text-xs font-mono text-on-surface placeholder:text-outline focus:outline-none focus:bg-surface-container focus:border-primary transition-all"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-outline uppercase tracking-wider mb-1.5">Submitted To</label>
                            <input
                              type="text"
                              value={submittedTo}
                              onChange={(e) => setSubmittedTo(e.target.value)}
                              className="w-full bg-surface-container-low border border-outline-variant/40 rounded-lg px-3 py-2 text-xs text-on-surface placeholder:text-outline focus:outline-none focus:bg-surface-container focus:border-primary transition-all"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-outline uppercase tracking-wider mb-1.5">Reference Genome Link</label>
                            <input
                              type="text"
                              value={refGenomeLink}
                              onChange={(e) => setRefGenomeLink(e.target.value)}
                              className="w-full bg-surface-container-low border border-outline-variant/40 rounded-lg px-3 py-2 text-xs text-on-surface placeholder:text-outline focus:outline-none focus:bg-surface-container focus:border-primary transition-all"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-outline uppercase tracking-wider mb-1.5">Institution</label>
                            <input
                              type="text"
                              value={institution}
                              onChange={(e) => setInstitution(e.target.value)}
                              className="w-full bg-surface-container-low border border-outline-variant/40 rounded-lg px-3 py-2 text-xs text-on-surface placeholder:text-outline focus:outline-none focus:bg-surface-container focus:border-primary transition-all"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-outline uppercase tracking-wider mb-1.5">Report Date</label>
                            <input
                              type="text"
                              value={reportDate}
                              onChange={(e) => setReportDate(e.target.value)}
                              className="w-full bg-surface-container-low border border-outline-variant/40 rounded-lg px-3 py-2 text-xs text-on-surface placeholder:text-outline focus:outline-none focus:bg-surface-container focus:border-primary transition-all"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-outline uppercase tracking-wider mb-1.5">Service Type</label>
                            <input
                              type="text"
                              value={serviceType}
                              onChange={(e) => handleServiceTypeChange(e.target.value)}
                              className="w-full bg-surface-container-low border border-outline-variant/40 rounded-lg px-3 py-2 text-xs text-on-surface placeholder:text-outline focus:outline-none focus:bg-surface-container focus:border-primary transition-all"
                            />
                            {uiVariant === 'simplified' && (
                              <div className="flex flex-wrap items-center gap-1.5 mt-2">
                                <span className="text-[10px] font-medium text-outline">Quick presets:</span>
                                {[
                                  { label: '16S Metagenome', id: '16s' },
                                  { label: 'ITS Metagenome', id: 'its' },
                                  { label: 'Whole Genome (WGS)', id: 'wgs' },
                                  { label: 'Whole Exome (WES)', id: 'wes' },
                                  { label: 'RNA-Seq (Kapa)', id: 'kapa' },
                                  { label: 'Shotgun Metagenome', id: 'shotgun_metagenomics' }
                                ].map(preset => (
                                  <button
                                    key={preset.id}
                                    type="button"
                                    onClick={() => {
                                      applyTemplate(preset.id as any);
                                      showToast(`Applied ${preset.label} defaults`, 'info');
                                    }}
                                    className={`px-2 py-0.5 rounded text-[10px] font-semibold transition-all border cursor-pointer ${selectedTemplateId === preset.id
                                        ? 'bg-primary text-white border-primary shadow-xs'
                                        : 'bg-surface-container-lowest text-on-surface hover:bg-surface-container-high border-outline-variant/30'
                                      }`}
                                  >
                                    {preset.label}
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-outline uppercase tracking-wider mb-1.5">Sequencing Platform</label>
                            <input
                              type="text"
                              value={platform}
                              onChange={(e) => setPlatform(e.target.value)}
                              className="w-full bg-surface-container-low border border-outline-variant/40 rounded-lg px-3 py-2 text-xs text-on-surface placeholder:text-outline focus:outline-none focus:bg-surface-container focus:border-primary transition-all"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-outline uppercase tracking-wider mb-1.5">Read Length</label>
                            <input
                              type="text"
                              value={readLength}
                              onChange={(e) => setReadLength(e.target.value)}
                              className="w-full bg-surface-container-low border border-outline-variant/40 rounded-lg px-3 py-2 text-xs font-mono text-on-surface placeholder:text-outline focus:outline-none focus:bg-surface-container focus:border-primary transition-all"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-outline uppercase tracking-wider mb-1.5">Number of Samples</label>
                            <input
                              type="text"
                              value={noOfSamples}
                              onChange={(e) => setNoOfSamples(e.target.value)}
                              className="w-full bg-surface-container-low border border-outline-variant/40 rounded-lg px-3 py-2 text-xs text-on-surface placeholder:text-outline focus:outline-none focus:bg-surface-container focus:border-primary transition-all"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-outline uppercase tracking-wider mb-1.5">Number of Libraries Prepared</label>
                            <input
                              type="text"
                              value={noOfLibrariesPrepared}
                              onChange={(e) => setNoOfLibrariesPrepared(e.target.value)}
                              className="w-full bg-surface-container-low border border-outline-variant/40 rounded-lg px-3 py-2 text-xs text-on-surface placeholder:text-outline focus:outline-none focus:bg-surface-container focus:border-primary transition-all"
                            />
                          </div>
                          <div className="md:col-span-2 lg:col-span-2">
                            <label className="block text-[11px] font-semibold text-outline uppercase tracking-wider mb-1.5">Samples ID of Libraries Prepared (Comma separated)</label>
                            <textarea
                              value={samplesPreparedText}
                              onChange={(e) => setSamplesPreparedText(e.target.value)}
                              rows={2}
                              className="w-full bg-surface-container-low border border-outline-variant/40 rounded-lg px-3 py-2 text-xs text-on-surface placeholder:text-outline focus:outline-none focus:bg-surface-container focus:border-primary transition-all"
                              placeholder="e.g. S1, S2, S3"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-outline uppercase tracking-wider mb-1.5">Data Output Target</label>
                            <input
                              type="text"
                              value={dataOutput}
                              onChange={(e) => setDataOutput(e.target.value)}
                              className="w-full bg-surface-container-low border border-outline-variant/40 rounded-lg px-3 py-2 text-xs font-mono text-on-surface placeholder:text-outline focus:outline-none focus:bg-surface-container focus:border-primary transition-all"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-outline uppercase tracking-wider mb-1.5">Sample Type</label>
                            <input
                              type="text"
                              value={sampleType}
                              onChange={(e) => setSampleType(e.target.value)}
                              className="w-full bg-surface-container-low border border-outline-variant/40 rounded-lg px-3 py-2 text-xs text-on-surface placeholder:text-outline focus:outline-none focus:bg-surface-container focus:border-primary transition-all"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-outline uppercase tracking-wider mb-1.5">Shipping Condition</label>
                            <input
                              type="text"
                              value={shippingCondition}
                              onChange={(e) => setShippingCondition(e.target.value)}
                              className="w-full bg-surface-container-low border border-outline-variant/40 rounded-lg px-3 py-2 text-xs text-on-surface placeholder:text-outline focus:outline-none focus:bg-surface-container focus:border-primary transition-all"
                            />
                          </div>
                        </div>
                      </div>

                      {/* Branding Config */}
                      <div className="bg-surface-container-lowest border border-outline-variant/30 rounded-xl p-6 shadow-xs">
                        <div className="flex items-center gap-3 mb-6 pb-4 border-b border-outline-variant/20">
                          <div className="w-10 h-10 rounded-xl bg-surface-container-high flex items-center justify-center text-primary shrink-0 shadow-xs">
                            <span className="material-symbols-outlined text-2xl">palette</span>
                          </div>
                          <div>
                            <h2 className="text-base font-bold text-on-surface tracking-tight">Branding & Headers Settings</h2>
                            <p className="text-xs text-outline">Dossier branding, header indicators, and organization logos</p>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                          <div>
                            <label className="block text-[11px] font-semibold text-outline uppercase tracking-wider mb-1.5">Header Label</label>
                            <input
                              type="text"
                              value={headerText}
                              onChange={(e) => setHeaderText(e.target.value)}
                              className="w-full bg-surface-container-low border border-outline-variant/40 rounded-lg px-3 py-2 text-xs text-on-surface placeholder:text-outline focus:outline-none focus:bg-surface-container focus:border-primary transition-all"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-outline uppercase tracking-wider mb-1.5">Footer Page Indicator</label>
                            <input
                              type="text"
                              value={footerText}
                              onChange={(e) => setFooterText(e.target.value)}
                              className="w-full bg-surface-container-low border border-outline-variant/40 rounded-lg px-3 py-2 text-xs text-on-surface placeholder:text-outline focus:outline-none focus:bg-surface-container focus:border-primary transition-all"
                            />
                          </div>
                          <div className="md:col-span-2">
                            <label className="block text-[11px] font-semibold text-outline uppercase tracking-wider mb-1.5">Confidential Statement</label>
                            <input
                              type="text"
                              value={confidentialStatement}
                              onChange={(e) => setConfidentialStatement(e.target.value)}
                              className="w-full bg-surface-container-low border border-outline-variant/40 rounded-lg px-3 py-2 text-xs text-on-surface placeholder:text-outline focus:outline-none focus:bg-surface-container focus:border-primary transition-all"
                            />
                          </div>
                          {isWebMode && (
                            <>
                              <div>
                                <label className="block text-[11px] font-semibold text-outline uppercase tracking-wider mb-1.5">Company/Primary Logo</label>
                                <label className="bg-surface-container-low hover:bg-surface-container text-on-surface font-semibold text-xs border border-outline-variant/30 rounded-lg px-3 py-2 shadow-2xs transition-all flex items-center justify-center gap-2 cursor-pointer">
                                  <span className="material-symbols-outlined text-base text-primary">upload</span>
                                  <span>Upload Logo Image</span>
                                  <input
                                    type="file"
                                    accept="image/*"
                                    className="hidden"
                                    onChange={(e) => {
                                      const file = e.target.files?.[0];
                                      if (file) handleLogoUpload(file, 'logo');
                                    }}
                                  />
                                </label>
                              </div>
                              <div>
                                <label className="block text-[11px] font-semibold text-outline uppercase tracking-wider mb-1.5">Client/Secondary Logo</label>
                                <label className="bg-surface-container-low hover:bg-surface-container text-on-surface font-semibold text-xs border border-outline-variant/30 rounded-lg px-3 py-2 shadow-2xs transition-all flex items-center justify-center gap-2 cursor-pointer">
                                  <span className="material-symbols-outlined text-base text-primary">upload</span>
                                  <span>Upload Logo Image</span>
                                  <input
                                    type="file"
                                    accept="image/*"
                                    className="hidden"
                                    onChange={(e) => {
                                      const file = e.target.files?.[0];
                                      if (file) handleLogoUpload(file, 'unipath');
                                    }}
                                  />
                                </label>
                              </div>
                            </>
                          )}
                        </div>
                      </div>

                      {/* Advanced Config */}
                      <div className="bg-surface-container-lowest border border-outline-variant/30 rounded-xl p-6 shadow-xs">
                        <div className="flex items-center gap-3 mb-6 pb-4 border-b border-outline-variant/20">
                          <div className="w-10 h-10 rounded-xl bg-surface-container-high flex items-center justify-center text-secondary shrink-0 shadow-xs">
                            <span className="material-symbols-outlined text-2xl">tune</span>
                          </div>
                          <div>
                            <h2 className="text-base font-bold text-on-surface tracking-tight">Advanced Config Settings</h2>
                            <p className="text-xs text-outline">Automated document formatting and layout controls</p>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                          <label className="flex items-start gap-3 p-3.5 rounded-xl bg-surface-container-low border border-outline-variant/30 hover:bg-surface-container cursor-pointer transition-all">
                            <input
                              type="checkbox"
                              checked={autoNumberFigures}
                              onChange={(e) => setAutoNumberFigures(e.target.checked)}
                              className="rounded border border-outline-variant/60 text-primary focus:ring-primary w-4 h-4 accent-primary mt-0.5 cursor-pointer"
                            />
                            <div className="min-w-0">
                              <span className="text-xs font-semibold text-on-surface block">Auto Number Figures</span>
                              <span className="text-[10px] text-outline block">Sequential figure labeling</span>
                            </div>
                          </label>
                          <label className="flex items-start gap-3 p-3.5 rounded-xl bg-surface-container-low border border-outline-variant/30 hover:bg-surface-container cursor-pointer transition-all">
                            <input
                              type="checkbox"
                              checked={autoGenerateConclusions}
                              onChange={(e) => setAutoGenerateConclusions(e.target.checked)}
                              className="rounded border border-outline-variant/60 text-primary focus:ring-primary w-4 h-4 accent-primary mt-0.5 cursor-pointer"
                            />
                            <div className="min-w-0">
                              <span className="text-xs font-semibold text-on-surface block">Auto Generate Conclusions</span>
                              <span className="text-[10px] text-outline block">Smart analytical summary</span>
                            </div>
                          </label>
                          <label className="flex items-start gap-3 p-3.5 rounded-xl bg-surface-container-low border border-outline-variant/30 hover:bg-surface-container cursor-pointer transition-all">
                            <input
                              type="checkbox"
                              checked={autoInsertHeaderFooter}
                              onChange={(e) => setAutoInsertHeaderFooter(e.target.checked)}
                              className="rounded border border-outline-variant/60 text-primary focus:ring-primary w-4 h-4 accent-primary mt-0.5 cursor-pointer"
                            />
                            <div className="min-w-0">
                              <span className="text-xs font-semibold text-on-surface block">Insert Header/Footer</span>
                              <span className="text-[10px] text-outline block">Formal document metadata</span>
                            </div>
                          </label>
                          <label className="flex items-start gap-3 p-3.5 rounded-xl bg-surface-container-low border border-outline-variant/30 hover:bg-surface-container cursor-pointer transition-all">
                            <input
                              type="checkbox"
                              checked={confidentialWatermark}
                              onChange={(e) => setConfidentialWatermark(e.target.checked)}
                              className="rounded border border-outline-variant/60 text-primary focus:ring-primary w-4 h-4 accent-primary mt-0.5 cursor-pointer"
                            />
                            <div className="min-w-0">
                              <span className="text-xs font-semibold text-on-surface block">Confidential Watermark</span>
                              <span className="text-[10px] text-outline block">Restricted distribution stamp</span>
                            </div>
                          </label>
                          <label className="flex items-start gap-3 p-3.5 rounded-xl bg-surface-container-low border border-outline-variant/30 hover:bg-surface-container cursor-pointer transition-all">
                            <input
                              type="checkbox"
                              checked={useClientBranding}
                              onChange={(e) => setUseClientBranding(e.target.checked)}
                              className="rounded border border-outline-variant/60 text-primary focus:ring-primary w-4 h-4 accent-primary mt-0.5 cursor-pointer"
                            />
                            <div className="min-w-0">
                              <span className="text-xs font-semibold text-on-surface block">Use Client Branding</span>
                              <span className="text-[10px] text-outline block">Apply institutional themes</span>
                            </div>
                          </label>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* SIMPLIFIED REVIEW SCREEN (UNIFIES LANES, SAMPLES, QC MEDIA) */}
                  {uiVariant === 'simplified' && (activeTab === 'lanes' || activeTab === 'samples' || activeTab === 'qc') && (
                    <ReviewScreen
                      initialTab={activeTab as 'lanes' | 'samples' | 'qc'}
                      laneRows={laneRows}
                      setLaneRows={setLaneRows}
                      qubitHeaders={qubitHeaders}
                      qubitRows={qubitRows}
                      setQubitRows={setQubitRows}
                      selectedGelImage={selectedGelImage}
                      setSelectedGelImage={setSelectedGelImage}
                      selectedGelImage2={selectedGelImage2}
                      setSelectedGelImage2={setSelectedGelImage2}
                      tapestationImages={tapestationImages}
                      setTapestationImages={setTapestationImages}
                      scanResult={scanResult}
                      isWebMode={isWebMode}
                      generateLivePreviewHtml={generateLivePreviewHtml}
                      showToast={showToast}
                      getDiscoveredSampleOptions={getDiscoveredSampleOptions}
                      setShowPasteModal={setShowPasteModal}
                    />
                  )}

                  {/* TAB 3: LANE MAPPING (CLASSIC) */}
                  {uiVariant === 'classic' && activeTab === 'lanes' && (
                    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-300">
                      <div className="bg-surface-container-lowest border border-outline-variant/30 rounded-xl p-6 shadow-xs">
                        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6 pb-4 border-b border-outline-variant/20">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-surface-container-high flex items-center justify-center text-primary shrink-0 shadow-xs">
                              <span className="material-symbols-outlined text-2xl">view_column</span>
                            </div>
                            <div>
                              <h2 className="text-base font-bold text-on-surface tracking-tight">
                                {isDna ? 'DNA' : 'RNA'} Agarose Gel Lane Mapping
                              </h2>
                              <p className="text-xs text-outline">Associate gel lanes with corresponding experimental samples</p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            {isWebMode && (
                              <label className="bg-surface-container-low hover:bg-surface-container text-on-surface font-semibold text-xs border border-outline-variant/30 rounded-lg px-3 py-2 shadow-2xs transition-all flex items-center gap-1.5 cursor-pointer">
                                <span className="material-symbols-outlined text-base text-primary">upload_file</span>
                                <span>Import Lane Map Excel</span>
                                <input
                                  type="file"
                                  accept=".xlsx,.xls"
                                  className="hidden"
                                  onChange={(e) => {
                                    const file = e.target.files?.[0];
                                    if (file) parseLaneMapExcelClient(file);
                                  }}
                                />
                              </label>
                            )}
                            <button
                              onClick={handleAddLaneRow}
                              className="bg-primary hover:bg-secondary text-white font-semibold text-xs rounded-lg px-3.5 py-2 shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
                            >
                              <span className="material-symbols-outlined text-base">add</span>
                              <span>Add Lane</span>
                            </button>
                          </div>
                        </div>

                        <div className="border border-outline-variant/30 rounded-xl overflow-hidden shadow-xs bg-surface-container-lowest mb-6">
                          <table className="w-full text-left border-collapse">
                            <thead>
                              <tr className="bg-surface-container-low text-on-surface-variant text-[11px] font-semibold uppercase tracking-wider border-b border-outline-variant/30">
                                <th className="px-4 py-2.5 w-16 text-center">S.N</th>
                                {laneHeaders.map((header, colIdx) => (
                                  <th key={colIdx} className="px-4 py-2.5">
                                    <div className="flex items-center gap-1.5">
                                      <input
                                        type="text"
                                        value={header}
                                        onChange={(e) => handleUpdateLaneHeader(colIdx, e.target.value)}
                                        className="bg-transparent border-none text-on-surface font-bold text-[11px] uppercase focus:outline-none focus:ring-1 focus:ring-primary/40 rounded px-1 w-full"
                                      />
                                      <button
                                        type="button"
                                        onClick={() => handleDeleteLaneColumn(colIdx)}
                                        className="text-outline hover:text-error text-xs font-bold px-1 transition-colors"
                                        title="Delete Column"
                                      >
                                        ✕
                                      </button>
                                    </div>
                                  </th>
                                ))}
                                <th className="px-4 py-2.5 text-center w-24">
                                  <button
                                    type="button"
                                    onClick={handleAddLaneColumn}
                                    className="bg-secondary/10 hover:bg-secondary/20 text-secondary border border-secondary/30 rounded px-2 py-0.5 font-bold text-[10px] uppercase tracking-wider transition-colors"
                                  >
                                    + Col
                                  </button>
                                </th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-outline-variant/20">
                              {laneRows.map((row, rowIdx) => (
                                <tr key={rowIdx} className="hover:bg-surface-container-low/40 transition-colors border-b border-outline-variant/20 last:border-b-0 text-xs text-on-surface">
                                  <td className="px-4 py-2.5 text-center font-mono font-semibold text-outline">{rowIdx + 1}</td>
                                  {row.map((cell, colIdx) => (
                                    <td key={colIdx} className="px-3 py-2">
                                      <input
                                        type="text"
                                        value={cell}
                                        onChange={(e) => handleUpdateLaneCell(rowIdx, colIdx, e.target.value)}
                                        className="w-full bg-surface-container-low border border-outline-variant/40 rounded-md px-2.5 py-1 text-xs font-mono text-on-surface focus:outline-none focus:border-primary focus:bg-surface-container transition-all"
                                      />
                                    </td>
                                  ))}
                                  <td className="px-4 py-2 text-center">
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteLaneRow(rowIdx)}
                                      className="text-outline hover:text-error text-xs font-bold p-1 transition-colors"
                                      title="Delete Row"
                                    >
                                      ✕
                                    </button>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* TAB 4: SAMPLE INFO (CLASSIC) */}
                  {uiVariant === 'classic' && activeTab === 'samples' && (
                    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-300">
                      <div className="bg-surface-container-lowest border border-outline-variant/30 rounded-xl p-6 shadow-xs">
                        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6 pb-4 border-b border-outline-variant/20">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-surface-container-high flex items-center justify-center text-primary shrink-0 shadow-xs">
                              <span className="material-symbols-outlined text-2xl">biotech</span>
                            </div>
                            <div>
                              <h2 className="text-base font-bold text-on-surface tracking-tight">Sample Information & Quantification</h2>
                              <p className="text-xs text-outline">Manage, paste, or import raw {isDna ? 'DNA' : 'RNA'} quantification tables</p>
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              onClick={() => setShowPasteModal(true)}
                              className="bg-surface-container-low hover:bg-surface-container text-on-surface font-semibold text-xs border border-outline-variant/30 rounded-lg px-3 py-2 shadow-2xs transition-all flex items-center gap-1.5 cursor-pointer"
                            >
                              <span className="material-symbols-outlined text-base text-primary">content_paste</span>
                              <span>Paste from Excel</span>
                            </button>
                            <label className="bg-surface-container-low hover:bg-surface-container text-on-surface font-semibold text-xs border border-outline-variant/30 rounded-lg px-3 py-2 shadow-2xs transition-all flex items-center gap-1.5 cursor-pointer">
                              <span className="material-symbols-outlined text-base text-secondary">upload_file</span>
                              <span>Import CSV</span>
                              <input type="file" accept=".csv" className="hidden" onChange={handleImportCSV} />
                            </label>
                            <button
                              onClick={handleExportCSV}
                              className="bg-surface-container-low hover:bg-surface-container text-on-surface font-semibold text-xs border border-outline-variant/30 rounded-lg px-3 py-2 shadow-2xs transition-all flex items-center gap-1.5 cursor-pointer"
                            >
                              <span className="material-symbols-outlined text-base">download</span>
                              <span>Export CSV</span>
                            </button>
                          </div>
                        </div>

                        <div className="border border-outline-variant/30 rounded-xl overflow-hidden shadow-xs bg-surface-container-lowest mb-4">
                          <table className="w-full text-left border-collapse">
                            <thead>
                              <tr className="bg-surface-container-low text-on-surface-variant text-[11px] font-semibold uppercase tracking-wider border-b border-outline-variant/30">
                                <th className="px-4 py-2.5 w-16 text-center">S.N</th>
                                {qubitHeaders.map((header, colIdx) => (
                                  <th key={colIdx} className="px-4 py-2.5">
                                    <div className="flex items-center gap-1.5">
                                      <input
                                        type="text"
                                        value={header}
                                        onChange={(e) => handleUpdateQubitHeader(colIdx, e.target.value)}
                                        className="bg-transparent border-none text-on-surface font-bold text-[11px] uppercase focus:outline-none focus:ring-1 focus:ring-primary/40 rounded px-1 w-full"
                                      />
                                      <button
                                        type="button"
                                        onClick={() => handleDeleteQubitColumn(colIdx)}
                                        className="text-outline hover:text-error text-xs font-bold px-1 transition-colors"
                                        title="Delete Column"
                                      >
                                        ✕
                                      </button>
                                    </div>
                                  </th>
                                ))}
                                <th className="px-4 py-2.5 text-center w-24">
                                  <button
                                    type="button"
                                    onClick={handleAddQubitColumn}
                                    className="bg-secondary/10 hover:bg-secondary/20 text-secondary border border-secondary/30 rounded px-2 py-0.5 font-bold text-[10px] uppercase tracking-wider transition-colors"
                                  >
                                    + Col
                                  </button>
                                </th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-outline-variant/20">
                              {qubitRows.map((row, rowIdx) => (
                                <tr key={rowIdx} className="hover:bg-surface-container-low/40 transition-colors border-b border-outline-variant/20 last:border-b-0 text-xs text-on-surface">
                                  <td className="px-4 py-2.5 text-center font-mono font-semibold text-outline">{rowIdx + 1}</td>
                                  {row.map((cell, colIdx) => (
                                    <td key={colIdx} className="px-3 py-2">
                                      <input
                                        type="text"
                                        value={cell}
                                        onChange={(e) => handleUpdateQubitCell(rowIdx, colIdx, e.target.value)}
                                        className="w-full bg-surface-container-low border border-outline-variant/40 rounded-md px-2.5 py-1 text-xs font-mono text-on-surface focus:outline-none focus:border-primary focus:bg-surface-container transition-all"
                                      />
                                    </td>
                                  ))}
                                  <td className="px-4 py-2 text-center">
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteQubitRow(rowIdx)}
                                      className="text-outline hover:text-error text-xs font-bold p-1 transition-colors"
                                      title="Delete Row"
                                    >
                                      ✕
                                    </button>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>

                        <button
                          onClick={handleAddQubitRow}
                          className="w-full bg-primary hover:bg-secondary text-white font-semibold text-xs rounded-xl py-2.5 shadow-xs transition-all flex items-center justify-center gap-2 cursor-pointer mt-4"
                        >
                          <span className="material-symbols-outlined text-base">add</span>
                          <span>Add Sample Row</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* TAB 5: METHODS SCREEN (SIMPLIFIED) */}
                  {uiVariant === 'simplified' && activeTab === 'static' && (
                    <MethodsScreen
                      selectedTemplateId={selectedTemplateId}
                      applyTemplate={applyTemplate}
                      staticTemplates={STATIC_TEMPLATES}
                      rnaExtractionHeader={rnaExtractionHeader}
                      setRnaExtractionHeader={setRnaExtractionHeader}
                      rnaExtractionMethod={rnaExtractionMethod}
                      setRnaExtractionMethod={setRnaExtractionMethod}
                      libraryPrepHeader={libraryPrepHeader}
                      setLibraryPrepHeader={setLibraryPrepHeader}
                      libraryPrepMethod={libraryPrepMethod}
                      setLibraryPrepMethod={setLibraryPrepMethod}
                      sequencingHeader={sequencingHeader}
                      setSequencingHeader={setSequencingHeader}
                      sequencingMethod={sequencingMethod}
                      setSequencingMethod={setSequencingMethod}
                      qcDescriptionHeader={qcDescriptionHeader}
                      setQcDescriptionHeader={setQcDescriptionHeader}
                      qcDescription={qcDescription}
                      setQcDescription={setQcDescription}
                      conclusionHeader={conclusionHeader}
                      setConclusionHeader={setConclusionHeader}
                      conclusionSection={conclusionSection}
                      setConclusionSection={setConclusionSection}
                      showToast={showToast}
                    />
                  )}

                  {/* TAB 5: STATIC CONTENT & TEMPLATES (CLASSIC) */}
                  {uiVariant === 'classic' && activeTab === 'static' && (
                    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-300">
                      <div className="bg-surface-container-lowest border border-outline-variant/30 rounded-xl p-6 shadow-xs">
                        {/* Top Bar Header */}
                        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6 pb-4 border-b border-outline-variant/20">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-surface-container-high flex items-center justify-center text-primary shrink-0 shadow-xs">
                              <span className="material-symbols-outlined text-2xl">menu_book</span>
                            </div>
                            <div>
                              <h2 className="text-base font-bold text-on-surface tracking-tight">Static Content & Protocols</h2>
                              <p className="text-xs text-outline">Select workflow templates or unlock for custom laboratory narrative</p>
                            </div>
                          </div>

                          <div className="flex items-center gap-3 bg-surface-container-low border border-outline-variant/30 px-3.5 py-2 rounded-xl">
                            <div className="flex flex-col text-right">
                              <span className="text-xs font-semibold text-on-surface">Lock Template Defaults</span>
                              <span className="text-[10px] text-outline">Prevent manual override</span>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleTemplateToggle(!useStandardTemplate)}
                              className={`w-10 h-5 rounded-full transition-colors duration-200 relative shrink-0 ${useStandardTemplate ? 'bg-primary' : 'bg-outline-variant/60'
                                }`}
                            >
                              <span
                                className={`absolute top-0.5 left-0.5 bg-white w-4 h-4 rounded-full shadow-xs transition-transform duration-200 ${useStandardTemplate ? 'translate-x-5' : 'translate-x-0'
                                  }`}
                              />
                            </button>
                          </div>
                        </div>

                        {/* Template Selection Grid */}
                        <div className="mb-6 bg-surface-container-low rounded-xl p-6 border border-outline-variant/30">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 mb-5 border-b border-outline-variant/20">
                            <div>
                              <h3 className="text-xs font-bold text-on-surface uppercase tracking-wider">Baseline Protocol Configurations</h3>
                              <p className="text-[11px] text-outline mt-0.5">Choose an established standard to populate methodology sections</p>
                            </div>
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-surface-container-lowest border border-outline-variant/30 text-on-surface shadow-2xs">
                              <span className="w-1.5 h-1.5 rounded-full bg-secondary"></span>
                              {STATIC_TEMPLATES.length} Protocols Available
                            </span>
                          </div>

                          <div className="space-y-6">
                            {/* RNA-SEQ SECTION */}
                            <div>
                              <div className="flex items-center gap-2 mb-3">
                                <span className="text-xs font-bold text-primary uppercase tracking-wider">RNA-Seq Workflows</span>
                                <div className="h-px flex-1 bg-outline-variant/20"></div>
                              </div>
                              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                {STATIC_TEMPLATES.filter(t => ['kapa', 'bacteria', 'hmr'].includes(t.id)).map((tpl) => {
                                  const isSelected = selectedTemplateId === tpl.id;
                                  return (
                                    <div
                                      key={tpl.id}
                                      onClick={() => applyTemplate(tpl.id as any)}
                                      className={`rounded-xl p-4 border transition-all cursor-pointer flex flex-col justify-between ${isSelected
                                          ? 'border-primary bg-surface-container-lowest ring-2 ring-primary/20 shadow-xs'
                                          : 'border-outline-variant/30 bg-surface-container-lowest/80 hover:bg-surface-container-lowest hover:border-outline-variant hover:shadow-2xs'
                                        }`}
                                    >
                                      <div>
                                        <div className="flex justify-between items-start gap-2 mb-2">
                                          <span className={`text-xs font-bold ${isSelected ? 'text-primary' : 'text-on-surface'}`}>{tpl.name}</span>
                                          {isSelected && (
                                            <span className="w-5 h-5 rounded-full bg-primary text-on-primary flex items-center justify-center text-[10px] font-bold">✓</span>
                                          )}
                                        </div>
                                        <p className="text-[11px] text-outline line-clamp-2 mb-3">{tpl.description}</p>
                                      </div>
                                      <div className="border-t border-outline-variant/20 pt-2 text-[10px] text-on-surface-variant">
                                        <span className="font-semibold block text-[9px] uppercase text-outline">Details</span>
                                        <span className="line-clamp-2">{tpl.diffExplanation}</span>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>

                            {/* DNA-SEQ / WGS SECTION */}
                            <div>
                              <div className="flex items-center gap-2 mb-3">
                                <span className="text-xs font-bold text-secondary uppercase tracking-wider">DNA-Seq / WGS Workflows</span>
                                <div className="h-px flex-1 bg-outline-variant/20"></div>
                              </div>
                              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                {STATIC_TEMPLATES.filter(t => ['wgs', 'wes', 'viral_wgs'].includes(t.id)).map((tpl) => {
                                  const isSelected = selectedTemplateId === tpl.id;
                                  return (
                                    <div
                                      key={tpl.id}
                                      onClick={() => applyTemplate(tpl.id as any)}
                                      className={`rounded-xl p-4 border transition-all cursor-pointer flex flex-col justify-between ${isSelected
                                          ? 'border-primary bg-surface-container-lowest ring-2 ring-primary/20 shadow-xs'
                                          : 'border-outline-variant/30 bg-surface-container-lowest/80 hover:bg-surface-container-lowest hover:border-outline-variant hover:shadow-2xs'
                                        }`}
                                    >
                                      <div>
                                        <div className="flex justify-between items-start gap-2 mb-2">
                                          <span className={`text-xs font-bold ${isSelected ? 'text-primary' : 'text-on-surface'}`}>{tpl.name}</span>
                                          {isSelected && (
                                            <span className="w-5 h-5 rounded-full bg-primary text-on-primary flex items-center justify-center text-[10px] font-bold">✓</span>
                                          )}
                                        </div>
                                        <p className="text-[11px] text-outline line-clamp-2 mb-3">{tpl.description}</p>
                                      </div>
                                      <div className="border-t border-outline-variant/20 pt-2 text-[10px] text-on-surface-variant">
                                        <span className="font-semibold block text-[9px] uppercase text-outline">Details</span>
                                        <span className="line-clamp-2">{tpl.diffExplanation}</span>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>

                            {/* 16S METAGENOME SECTION */}
                            <div>
                              <div className="flex items-center gap-2 mb-3">
                                <span className="text-xs font-bold text-primary-container uppercase tracking-wider">Metagenome Workflows</span>
                                <div className="h-px flex-1 bg-outline-variant/20"></div>
                              </div>
                              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                {STATIC_TEMPLATES.filter(t => ['16s', 'its', 'shotgun_metagenomics'].includes(t.id)).map((tpl) => {
                                  const isSelected = selectedTemplateId === tpl.id;
                                  return (
                                    <div
                                      key={tpl.id}
                                      onClick={() => applyTemplate(tpl.id as any)}
                                      className={`rounded-xl p-4 border transition-all cursor-pointer flex flex-col justify-between ${isSelected
                                          ? 'border-primary bg-surface-container-lowest ring-2 ring-primary/20 shadow-xs'
                                          : 'border-outline-variant/30 bg-surface-container-lowest/80 hover:bg-surface-container-lowest hover:border-outline-variant hover:shadow-2xs'
                                        }`}
                                    >
                                      <div>
                                        <div className="flex justify-between items-start gap-2 mb-2">
                                          <span className={`text-xs font-bold ${isSelected ? 'text-primary' : 'text-on-surface'}`}>{tpl.name}</span>
                                          {isSelected && (
                                            <span className="w-5 h-5 rounded-full bg-primary text-on-primary flex items-center justify-center text-[10px] font-bold">✓</span>
                                          )}
                                        </div>
                                        <p className="text-[11px] text-outline line-clamp-2 mb-3">{tpl.description}</p>
                                      </div>
                                      <div className="border-t border-outline-variant/20 pt-2 text-[10px] text-on-surface-variant">
                                        <span className="font-semibold block text-[9px] uppercase text-outline">Details</span>
                                        <span className="line-clamp-2">{tpl.diffExplanation}</span>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Dynamic Editable Forms */}
                        <div className="space-y-4">
                          {/* Section 1: Extraction & Quantification */}
                          <div className="bg-surface-container-low/50 border border-outline-variant/30 rounded-xl p-5 space-y-3 shadow-2xs">
                            <div className="flex justify-between items-baseline">
                              <label className="text-xs font-semibold text-on-surface uppercase tracking-wider">Section 1 Header (Editable)</label>
                              <span className="text-[10px] text-outline">{useStandardTemplate ? 'Auto-locked' : 'Custom'}</span>
                            </div>
                            <input
                              type="text"
                              disabled={useStandardTemplate}
                              value={rnaExtractionHeader}
                              onChange={(e) => setRnaExtractionHeader(e.target.value)}
                              className="w-full bg-surface-container-lowest border border-outline-variant/40 rounded-lg px-3.5 py-2 text-xs font-semibold text-on-surface focus:outline-none focus:border-primary transition-all disabled:opacity-75"
                            />
                            <div>
                              <label className="block text-xs font-medium text-outline mb-1.5">Extraction & Procedure Narrative</label>
                              <textarea
                                disabled={useStandardTemplate}
                                value={rnaExtractionMethod}
                                onChange={(e) => setRnaExtractionMethod(e.target.value)}
                                rows={3}
                                className="w-full bg-surface-container-lowest border border-outline-variant/40 rounded-xl p-3.5 text-xs text-on-surface leading-relaxed focus:outline-none focus:border-primary transition-all disabled:opacity-75 shadow-2xs"
                              />
                            </div>
                          </div>

                          {/* Section 2: Library Preparation */}
                          <div className="bg-surface-container-low/50 border border-outline-variant/30 rounded-xl p-5 space-y-3 shadow-2xs">
                            <div className="flex justify-between items-baseline">
                              <label className="text-xs font-semibold text-on-surface uppercase tracking-wider">Section 2 Header (Editable)</label>
                              <span className="text-[10px] text-outline">{useStandardTemplate ? 'Auto-locked' : 'Custom'}</span>
                            </div>
                            <input
                              type="text"
                              disabled={useStandardTemplate}
                              value={libraryPrepHeader}
                              onChange={(e) => setLibraryPrepHeader(e.target.value)}
                              className="w-full bg-surface-container-lowest border border-outline-variant/40 rounded-lg px-3.5 py-2 text-xs font-semibold text-on-surface focus:outline-none focus:border-primary transition-all disabled:opacity-75"
                            />
                            <div>
                              <label className="block text-xs font-medium text-outline mb-1.5">Library Prep & Flowcell Load</label>
                              <textarea
                                disabled={useStandardTemplate}
                                value={libraryPrepMethod}
                                onChange={(e) => setLibraryPrepMethod(e.target.value)}
                                rows={5}
                                className="w-full bg-surface-container-lowest border border-outline-variant/40 rounded-xl p-3.5 text-xs text-on-surface leading-relaxed focus:outline-none focus:border-primary transition-all disabled:opacity-75 shadow-2xs"
                              />
                            </div>
                          </div>

                          {/* Section 3: Library QC */}
                          <div className="bg-surface-container-low/50 border border-outline-variant/30 rounded-xl p-5 space-y-3 shadow-2xs">
                            <div className="flex justify-between items-baseline">
                              <label className="text-xs font-semibold text-on-surface uppercase tracking-wider">Section 3 Header (Editable)</label>
                              <span className="text-[10px] text-outline">{useStandardTemplate ? 'Auto-locked' : 'Custom'}</span>
                            </div>
                            <input
                              type="text"
                              disabled={useStandardTemplate}
                              value={qcDescriptionHeader}
                              onChange={(e) => setQcDescriptionHeader(e.target.value)}
                              className="w-full bg-surface-container-lowest border border-outline-variant/40 rounded-lg px-3.5 py-2 text-xs font-semibold text-on-surface focus:outline-none focus:border-primary transition-all disabled:opacity-75"
                            />
                            <div>
                              <label className="block text-xs font-medium text-outline mb-1.5">Agilent Profile QC Description</label>
                              <textarea
                                disabled={useStandardTemplate}
                                value={qcDescription}
                                onChange={(e) => setQcDescription(e.target.value)}
                                rows={3}
                                className="w-full bg-surface-container-lowest border border-outline-variant/40 rounded-xl p-3.5 text-xs text-on-surface leading-relaxed focus:outline-none focus:border-primary transition-all disabled:opacity-75 shadow-2xs"
                              />
                            </div>
                          </div>

                          {/* Section 4: Sequencing / Cluster Gen */}
                          <div className="bg-surface-container-low/50 border border-outline-variant/30 rounded-xl p-5 space-y-3 shadow-2xs">
                            <div className="flex justify-between items-baseline">
                              <label className="text-xs font-semibold text-on-surface uppercase tracking-wider">Section 4 Header (Optional)</label>
                              <span className="text-[10px] text-outline">{useStandardTemplate ? 'Auto-locked' : 'Custom'}</span>
                            </div>
                            <input
                              type="text"
                              disabled={useStandardTemplate}
                              value={sequencingHeader}
                              onChange={(e) => setSequencingHeader(e.target.value)}
                              className="w-full bg-surface-container-lowest border border-outline-variant/40 rounded-lg px-3.5 py-2 text-xs font-semibold text-on-surface focus:outline-none focus:border-primary transition-all disabled:opacity-75"
                            />
                            <div>
                              <label className="block text-xs font-medium text-outline mb-1.5">Sequencing & Cluster Generation Narrative (Optional)</label>
                              <textarea
                                disabled={useStandardTemplate}
                                value={sequencingMethod}
                                onChange={(e) => setSequencingMethod(e.target.value)}
                                rows={4}
                                className="w-full bg-surface-container-lowest border border-outline-variant/40 rounded-xl p-3.5 text-xs text-on-surface leading-relaxed focus:outline-none focus:border-primary transition-all disabled:opacity-75 shadow-2xs"
                                placeholder="Enter sequencing cluster generation methodology details here. Leave blank for protocols that do not require a separate section."
                              />
                            </div>
                          </div>

                          {/* Section 5: Conclusions */}
                          <div className="bg-surface-container-low/50 border border-outline-variant/30 rounded-xl p-5 space-y-3 shadow-2xs">
                            <div className="flex justify-between items-baseline">
                              <label className="text-xs font-semibold text-on-surface uppercase tracking-wider">Conclusions Header (Editable)</label>
                              <span className="text-[10px] text-outline">{useStandardTemplate ? 'Auto-locked' : 'Custom'}</span>
                            </div>
                            <input
                              type="text"
                              disabled={useStandardTemplate}
                              value={conclusionHeader}
                              onChange={(e) => setConclusionHeader(e.target.value)}
                              className="w-full bg-surface-container-lowest border border-outline-variant/40 rounded-lg px-3.5 py-2 text-xs font-semibold text-on-surface focus:outline-none focus:border-primary transition-all disabled:opacity-75"
                            />
                            <div>
                              <label className="block text-xs font-medium text-outline mb-1.5">Conclusions Narrative</label>
                              <textarea
                                disabled={useStandardTemplate}
                                value={conclusionSection}
                                onChange={(e) => setConclusionSection(e.target.value)}
                                rows={4}
                                className="w-full bg-surface-container-lowest border border-outline-variant/40 rounded-xl p-3.5 text-xs text-on-surface leading-relaxed focus:outline-none focus:border-primary transition-all disabled:opacity-75 shadow-2xs"
                              />
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* TAB 6: QC MEDIA (CLASSIC) */}
                  {uiVariant === 'classic' && activeTab === 'qc' && (
                    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-300">
                      {/* Auto Mapping Status */}
                      <div className="bg-surface-container-lowest border border-outline-variant/30 rounded-xl p-6 shadow-xs">
                        <div className="flex items-center gap-3 mb-6 pb-4 border-b border-outline-variant/20">
                          <div className="w-10 h-10 rounded-xl bg-surface-container-high flex items-center justify-center text-primary shrink-0 shadow-xs">
                            <span className="material-symbols-outlined text-2xl">verified</span>
                          </div>
                          <div>
                            <h2 className="text-base font-bold text-on-surface tracking-tight">Auto Mapping Status</h2>
                            <p className="text-xs text-outline">Automated recognition and binding of lab assets</p>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                          <div className="flex items-center gap-3.5 bg-surface-container-low border border-outline-variant/30 rounded-xl p-4 shadow-2xs">
                            <div className="w-8 h-8 rounded-lg bg-secondary-fixed text-on-secondary-fixed flex items-center justify-center shrink-0">
                              <span className="material-symbols-outlined text-lg">check</span>
                            </div>
                            <div>
                              <div className="text-xs font-bold text-on-surface">{isDna ? 'DNA' : 'RNA'} QC Images</div>
                              <div className="text-[11px] text-outline mt-0.5">{detectedImages.rnaQc.length || 0} images mapped automatically</div>
                            </div>
                          </div>
                          <div className="flex items-center gap-3.5 bg-surface-container-low border border-outline-variant/30 rounded-xl p-4 shadow-2xs">
                            <div className="w-8 h-8 rounded-lg bg-secondary-fixed text-on-secondary-fixed flex items-center justify-center shrink-0">
                              <span className="material-symbols-outlined text-lg">check</span>
                            </div>
                            <div>
                              <div className="text-xs font-bold text-on-surface">TapeStation Profiles</div>
                              <div className="text-[11px] text-outline mt-0.5">{tapestationImages.length || 0} profiles active</div>
                            </div>
                          </div>
                          <div className="flex items-center gap-3.5 bg-surface-container-low border border-outline-variant/30 rounded-xl p-4 shadow-2xs">
                            <div className="w-8 h-8 rounded-lg bg-secondary-fixed text-on-secondary-fixed flex items-center justify-center shrink-0">
                              <span className="material-symbols-outlined text-lg">check</span>
                            </div>
                            <div>
                              <div className="text-xs font-bold text-on-surface">Quantification Table</div>
                              <div className="text-[11px] text-outline mt-0.5">{qubitRows.length} records bound</div>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Scanned QC Image Inventory */}
                      <div className="bg-surface-container-lowest border border-outline-variant/30 rounded-xl p-6 shadow-xs">
                        <div className="flex items-center gap-3 mb-6 pb-4 border-b border-outline-variant/20">
                          <div className="w-10 h-10 rounded-xl bg-surface-container-high flex items-center justify-center text-primary shrink-0 shadow-xs">
                            <span className="material-symbols-outlined text-2xl">collections</span>
                          </div>
                          <div>
                            <h2 className="text-base font-bold text-on-surface tracking-tight">Scanned QC Image Inventory</h2>
                            <p className="text-xs text-outline">Detected imagery classified across laboratory instrumentation</p>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3.5 mb-6">
                          <div className="bg-surface-container-low border border-outline-variant/30 rounded-xl p-3.5 text-center shadow-2xs">
                            <div className="text-lg font-bold text-on-surface font-mono">{detectedImages.rnaQc.length}</div>
                            <div className="text-[10px] text-outline uppercase font-semibold mt-0.5">{isDna ? 'DNA' : 'RNA'} QC Images</div>
                          </div>
                          <div className="bg-surface-container-low border border-outline-variant/30 rounded-xl p-3.5 text-center shadow-2xs">
                            <div className="text-lg font-bold text-on-surface font-mono">{detectedImages.tapestation.length}</div>
                            <div className="text-[10px] text-outline uppercase font-semibold mt-0.5">TapeStation</div>
                          </div>
                          <div className="bg-surface-container-low border border-outline-variant/30 rounded-xl p-3.5 text-center shadow-2xs">
                            <div className="text-lg font-bold text-on-surface font-mono">{detectedImages.bioanalyzer.length}</div>
                            <div className="text-[10px] text-outline uppercase font-semibold mt-0.5">Bioanalyzer</div>
                          </div>
                          <div className="bg-surface-container-low border border-outline-variant/30 rounded-xl p-3.5 text-center shadow-2xs">
                            <div className="text-lg font-bold text-on-surface font-mono">{detectedImages.gel.length}</div>
                            <div className="text-[10px] text-outline uppercase font-semibold mt-0.5">Gel Images</div>
                          </div>
                          <div className="bg-surface-container-low border border-outline-variant/30 rounded-xl p-3.5 text-center shadow-2xs">
                            <div className="text-lg font-bold text-on-surface font-mono">{detectedImages.qubit.length}</div>
                            <div className="text-[10px] text-outline uppercase font-semibold mt-0.5">Qubit Profiles</div>
                          </div>
                        </div>

                        <h3 className="text-xs font-semibold text-outline uppercase tracking-wider mb-3">Scanned Image Previews</h3>
                        <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-3">
                          {scanResult?.imageFiles?.map((f: string, idx: number) => (
                            <div key={idx} className="border border-outline-variant/30 rounded-xl overflow-hidden bg-surface-container-low p-2 flex flex-col items-center shadow-2xs hover:border-primary/40 transition-all">
                              <img src={resolveImageSrc(f)} alt="scanned-qc" className="h-16 w-full object-contain rounded bg-surface-container-lowest" />
                              <span className="text-[9px] text-outline font-mono truncate w-full text-center mt-1.5">
                                {f.split(/[\\/]/).pop()?.startsWith('data:') ? `Upload_${idx + 1}` : f.split(/[\\/]/).pop()}
                              </span>
                            </div>
                          ))}
                          {(!scanResult?.imageFiles || scanResult?.imageFiles?.length === 0) && (
                            <div className="col-span-full py-8 text-center text-xs text-outline font-medium">No images found in scanned folder</div>
                          )}
                        </div>
                      </div>

                      {/* Agarose Gel Image Mapping */}
                      <div className="bg-surface-container-lowest border border-outline-variant/30 rounded-xl p-6 shadow-xs">
                        <div className="flex items-center gap-3 mb-6 pb-4 border-b border-outline-variant/20">
                          <div className="w-10 h-10 rounded-xl bg-surface-container-high flex items-center justify-center text-primary shrink-0 shadow-xs">
                            <span className="material-symbols-outlined text-2xl">crop_original</span>
                          </div>
                          <div>
                            <h2 className="text-base font-bold text-on-surface tracking-tight">Agarose Gel Mapping</h2>
                            <p className="text-xs text-outline">Assign physical gel documentation imagery</p>
                          </div>
                        </div>

                        <div className="space-y-6">
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 border-b border-outline-variant/20 pb-6">
                            <div>
                              <label className="block text-[11px] font-semibold text-outline uppercase tracking-wider mb-1.5">Assigned Gel Image 1</label>
                              <div className="flex gap-2">
                                <select
                                  value={selectedGelImage}
                                  onChange={(e) => setSelectedGelImage(e.target.value)}
                                  className="w-full bg-surface-container-low border border-outline-variant/40 rounded-lg px-3 py-2 text-xs font-mono text-on-surface focus:outline-none focus:bg-surface-container focus:border-primary transition-all"
                                >
                                  <option value="">-- Choose Gel Image 1 --</option>
                                  {(scanResult?.imageFiles || []).map((f: string) => (
                                    <option key={f} value={f}>{f.split(/[\\/]/).pop()}</option>
                                  ))}
                                </select>
                                {isWebMode && (
                                  <label className="bg-surface-container-low hover:bg-surface-container text-on-surface font-semibold text-xs border border-outline-variant/30 rounded-lg px-3.5 py-2 shadow-2xs transition-all flex items-center gap-1.5 cursor-pointer shrink-0">
                                    <span className="material-symbols-outlined text-base text-primary">upload</span>
                                    <span>Upload</span>
                                    <input
                                      type="file"
                                      accept="image/*"
                                      className="hidden"
                                      onChange={(e) => {
                                        const file = e.target.files?.[0];
                                        if (file) handleGelImageUpload(file);
                                      }}
                                    />
                                  </label>
                                )}
                              </div>
                            </div>
                            {selectedGelImage && (
                              <div className="border border-outline-variant/30 rounded-xl p-3 bg-surface-container-lowest flex items-center justify-center h-48 shadow-2xs animate-in zoom-in-95 duration-200">
                                <img src={resolveImageSrc(selectedGelImage)} alt="Gel 1" className="max-h-full max-w-full object-contain" />
                              </div>
                            )}
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            <div>
                              <label className="block text-[11px] font-semibold text-outline uppercase tracking-wider mb-1.5">Assigned Gel Image 2 (Optional)</label>
                              <div className="flex gap-2">
                                <select
                                  value={selectedGelImage2}
                                  onChange={(e) => setSelectedGelImage2(e.target.value)}
                                  className="w-full bg-surface-container-low border border-outline-variant/40 rounded-lg px-3 py-2 text-xs font-mono text-on-surface focus:outline-none focus:bg-surface-container focus:border-primary transition-all"
                                >
                                  <option value="">-- Choose Gel Image 2 --</option>
                                  {(scanResult?.imageFiles || []).map((f: string) => (
                                    <option key={f} value={f}>{f.split(/[\\/]/).pop()}</option>
                                  ))}
                                </select>
                                {isWebMode && (
                                  <label className="bg-surface-container-low hover:bg-surface-container text-on-surface font-semibold text-xs border border-outline-variant/30 rounded-lg px-3.5 py-2 shadow-2xs transition-all flex items-center gap-1.5 cursor-pointer shrink-0">
                                    <span className="material-symbols-outlined text-base text-primary">upload</span>
                                    <span>Upload</span>
                                    <input
                                      type="file"
                                      accept="image/*"
                                      className="hidden"
                                      onChange={(e) => {
                                        const file = e.target.files?.[0];
                                        if (file) handleGelImage2Upload(file);
                                      }}
                                    />
                                  </label>
                                )}
                              </div>
                            </div>
                            {selectedGelImage2 && (
                              <div className="border border-outline-variant/30 rounded-xl p-3 bg-surface-container-lowest flex items-center justify-center h-48 shadow-2xs animate-in zoom-in-95 duration-200">
                                <img src={resolveImageSrc(selectedGelImage2)} alt="Gel 2" className="max-h-full max-w-full object-contain" />
                              </div>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* TapeStation Sample Assignment */}
                      <div className="bg-surface-container-lowest border border-outline-variant/30 rounded-xl p-6 shadow-xs">
                        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6 pb-4 border-b border-outline-variant/20">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-surface-container-high flex items-center justify-center text-primary shrink-0 shadow-xs">
                              <span className="material-symbols-outlined text-2xl">analytics</span>
                            </div>
                            <div>
                              <h2 className="text-base font-bold text-on-surface tracking-tight">TapeStation Sample Assignments</h2>
                              <p className="text-xs text-outline">Bind electropherograms and gel tracks to individual sample identifiers</p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                const options = getDiscoveredSampleOptions();
                                if (options.length > 0) {
                                  setTapestationImages(options.map((opt, i) => ({
                                    sample_id: opt.value,
                                    src: detectedImages.tapestation[i] || ''
                                  })));
                                  showToast('Auto-filled samples from lane mapping!', 'success');
                                } else {
                                  showToast('No lane mapping or Qubit samples discovered to auto-fill', 'warning');
                                }
                              }}
                              className="bg-surface-container-low hover:bg-surface-container text-on-surface font-semibold text-xs border border-outline-variant/30 rounded-lg px-3 py-2 shadow-2xs transition-all cursor-pointer"
                            >
                              Auto-fill from Lanes
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setTapestationImages([...tapestationImages, { sample_id: `Sample_${tapestationImages.length + 1}`, src: '' }]);
                              }}
                              className="bg-primary hover:bg-secondary text-white font-semibold text-xs rounded-lg px-3.5 py-2 shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
                            >
                              <span className="material-symbols-outlined text-base">add</span>
                              <span>Add Profile</span>
                            </button>
                          </div>
                        </div>

                        {isWebMode && (
                          <div className="mb-5 bg-surface-container-low border border-outline-variant/30 rounded-xl p-4 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 shadow-2xs">
                            <div>
                              <h4 className="text-xs font-bold text-on-surface">Bulk Upload TapeStation Profiles</h4>
                              <p className="text-[11px] text-outline mt-0.5">Select multiple profile images to map to samples sequentially.</p>
                            </div>
                            <label className="bg-surface-container-lowest hover:bg-surface-container text-on-surface font-semibold text-xs border border-outline-variant/30 rounded-lg px-3.5 py-2 shadow-2xs transition-all flex items-center gap-1.5 cursor-pointer shrink-0">
                              <span className="material-symbols-outlined text-base text-primary">upload</span>
                              <span>Upload Profiles</span>
                              <input
                                type="file"
                                accept="image/*"
                                multiple
                                className="hidden"
                                onChange={(e) => {
                                  if (e.target.files) handleTapeStationImagesUpload(e.target.files);
                                }}
                              />
                            </label>
                          </div>
                        )}

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          {tapestationImages.map((img, idx) => (
                            <div key={idx} className="border border-outline-variant/30 rounded-xl p-4 bg-surface-container-lowest flex items-center justify-between gap-3 shadow-2xs hover:border-primary/30 transition-all">
                              <input
                                type="text"
                                list={`samples-list-${idx}`}
                                value={img.sample_id}
                                onChange={(e) => {
                                  const updated = [...tapestationImages];
                                  updated[idx].sample_id = e.target.value;
                                  setTapestationImages(updated);
                                }}
                                placeholder="Sample Caption"
                                className="w-32 bg-surface-container-low border border-outline-variant/40 rounded-lg px-2.5 py-1.5 text-xs font-mono font-semibold text-on-surface focus:outline-none focus:border-primary shrink-0"
                              />
                              <datalist id={`samples-list-${idx}`}>
                                {getDiscoveredSampleOptions().map((opt) => (
                                  <option key={opt.value} value={opt.value}>
                                    {opt.label}
                                  </option>
                                ))}
                              </datalist>

                              <div className="flex-1 min-w-0">
                                <div className="flex gap-2 items-center">
                                  <select
                                    value={img.src}
                                    onChange={(e) => {
                                      const updated = [...tapestationImages];
                                      updated[idx].src = e.target.value;
                                      setTapestationImages(updated);
                                    }}
                                    className="w-full bg-surface-container-low border border-outline-variant/40 rounded-lg px-2.5 py-1.5 text-xs text-on-surface focus:outline-none focus:border-primary font-mono truncate"
                                  >
                                    <option value="">-- No Tape Image --</option>
                                    {(scanResult?.imageFiles || []).map((f: string) => (
                                      <option key={f} value={f}>{f.split(/[\\/]/).pop()}</option>
                                    ))}
                                  </select>
                                  {isWebMode && (
                                    <label className="bg-surface-container-low hover:bg-surface-container text-on-surface border border-outline-variant/30 rounded-lg p-1.5 transition-all cursor-pointer shrink-0" title="Upload Image">
                                      <span className="material-symbols-outlined text-base text-primary">upload</span>
                                      <input
                                        type="file"
                                        accept="image/*"
                                        className="hidden"
                                        onChange={(e) => {
                                          const file = e.target.files?.[0];
                                          if (file) {
                                            const reader = new FileReader();
                                            reader.onload = (ev) => {
                                              const dataUrl = ev.target?.result as string;
                                              setTapestationImages(prev => {
                                                const updated = [...prev];
                                                updated[idx].src = dataUrl;
                                                return updated;
                                              });
                                            };
                                            reader.readAsDataURL(file);
                                          }
                                        }}
                                      />
                                    </label>
                                  )}
                                </div>
                              </div>

                              <div className="flex items-center gap-2 shrink-0">
                                {img.src && (
                                  <img src={resolveImageSrc(img.src)} alt="Profile" className="w-12 h-9 object-cover rounded-md border border-outline-variant/30 bg-surface-container-low" />
                                )}
                                <button
                                  type="button"
                                  onClick={() => {
                                    setTapestationImages(tapestationImages.filter((_, i) => i !== idx));
                                  }}
                                  className="text-outline hover:text-error p-1 rounded-md transition-colors cursor-pointer"
                                  title="Remove Profile"
                                >
                                  ✕
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* TAB 7: REPORT PREVIEW */}
                  {activeTab === 'preview' && (
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 max-w-none animate-in fade-in slide-in-from-bottom-2 duration-300">
                      <div className="lg:col-span-4 space-y-6">
                        <div className="bg-surface-container-lowest border border-outline-variant/30 rounded-xl p-5 shadow-xs">
                          <div className="flex justify-between items-center mb-5 pb-3 border-b border-outline-variant/20">
                            <h3 className="text-xs font-bold text-on-surface uppercase tracking-wider flex items-center gap-2">
                              <span className="material-symbols-outlined text-base text-primary">format_list_bulleted</span>
                              <span>Document Outline</span>
                            </h3>
                            <button
                              onClick={() => setShowAddPageModal(true)}
                              className="text-xs font-semibold text-primary hover:text-primary-container transition-colors flex items-center gap-1 cursor-pointer"
                            >
                              <span className="material-symbols-outlined text-sm">add</span>
                              <span>Add Page</span>
                            </button>
                          </div>

                          <div className="space-y-2.5">
                            {reportPages.map((page, idx) => (
                              <div key={page.id} className="flex items-center justify-between bg-surface-container-low border border-outline-variant/30 rounded-xl p-3 text-xs shadow-2xs transition-all">
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <button
                                    onClick={() => togglePageVisibility(page.id)}
                                    className={`w-6 h-6 rounded-md flex items-center justify-center font-bold text-xs transition-colors cursor-pointer ${page.hidden ? 'bg-surface-container text-outline' : 'bg-secondary text-white shadow-2xs'
                                      }`}
                                    title={page.hidden ? 'Hidden — Click to show' : 'Visible — Click to hide'}
                                  >
                                    {page.hidden ? '✕' : '✓'}
                                  </button>
                                  <span className={`font-medium truncate ${page.hidden ? 'text-outline line-through' : 'text-on-surface'}`}>
                                    {page.title}
                                  </span>
                                </div>
                                <div className="flex gap-1 shrink-0">
                                  <button onClick={() => movePage(idx, 'up')} className="px-2 py-1 rounded bg-surface-container-lowest border border-outline-variant/30 text-on-surface hover:bg-surface-container text-xs cursor-pointer">▲</button>
                                  <button onClick={() => movePage(idx, 'down')} className="px-2 py-1 rounded bg-surface-container-lowest border border-outline-variant/30 text-on-surface hover:bg-surface-container text-xs cursor-pointer">▼</button>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>

                      <div className="lg:col-span-8 flex flex-col space-y-4">
                        <div className="bg-surface-container-lowest border border-outline-variant/30 rounded-xl p-5 shadow-xs flex flex-col h-[750px] overflow-hidden">
                          <div className="flex items-center justify-between border-b border-outline-variant/20 pb-3 mb-4">
                            <span className="text-xs font-bold text-on-surface uppercase tracking-wider flex items-center gap-2">
                              <span className="material-symbols-outlined text-base text-primary">visibility</span>
                              <span>Live EJS Preview</span>
                            </span>
                          </div>

                          <iframe
                            title="Live Report"
                            srcDoc={generateLivePreviewHtml()}
                            className="w-full flex-1 border border-outline-variant/30 rounded-xl bg-white shadow-inner"
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {/* TAB 8: EXPORT SCREEN (SIMPLIFIED) */}
                  {uiVariant === 'simplified' && activeTab === 'export' && (
                    <ExportScreen
                      projectId={projectId}
                      serviceType={serviceType}
                      submittedTo={submittedTo}
                      laneRows={laneRows}
                      qubitRows={qubitRows}
                      selectedGelImage={selectedGelImage}
                      tapestationImages={tapestationImages}
                      isWebMode={isWebMode}
                      handleBrowserPrint={handleBrowserPrint}
                      triggerGenerate={triggerGenerate}
                      generatingButton={generatingButton}
                      downloadWetLabJson={downloadWetLabJson}
                      showToast={showToast}
                      generateLivePreviewHtml={generateLivePreviewHtml}
                      downloadableFiles={downloadableFiles}
                    />
                  )}

                  {/* TAB 8: EXPORT CENTER (CLASSIC) */}
                  {uiVariant === 'classic' && activeTab === 'export' && (
                    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-300">
                      <div className="bg-surface-container-lowest border border-outline-variant/30 rounded-2xl p-8 shadow-xs w-full max-w-4xl mx-auto text-center space-y-6">
                        <div className="w-14 h-14 rounded-2xl bg-surface-container-high text-primary flex items-center justify-center mx-auto shadow-xs">
                          <span className="material-symbols-outlined text-3xl">download_for_offline</span>
                        </div>
                        <div>
                          <h2 className="text-2xl font-bold text-on-surface tracking-tight">Generate Final Reports</h2>
                          <p className="text-xs text-outline mt-1.5 max-w-md mx-auto">Compile structured laboratory notes, tables, and QC metrics into final deliverables.</p>
                        </div>

                        <div className="pt-6 border-t border-outline-variant/20">
                          {isWebMode ? (
                            <div className="space-y-3.5 w-full max-w-lg mx-auto">
                              <button
                                onClick={handleBrowserPrint}
                                className="w-full bg-primary hover:bg-secondary text-white font-semibold text-xs rounded-xl py-3 shadow-xs transition-all flex items-center justify-center gap-2 cursor-pointer"
                              >
                                <span className="material-symbols-outlined text-base">print</span>
                                <span>Print / Save Report as PDF</span>
                              </button>
                              <button
                                onClick={() => triggerGenerate('interim', 'docx')}
                                disabled={generatingButton !== null}
                                className="w-full bg-surface-container-low hover:bg-surface-container text-on-surface font-semibold text-xs border border-outline-variant/30 rounded-xl py-3 shadow-2xs transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                              >
                                {generatingButton === 'interim_docx' ? (
                                  <>
                                    <span className="material-symbols-outlined text-base animate-spin">progress_activity</span>
                                    <span>Generating Word DOCX...</span>
                                  </>
                                ) : (
                                  <>
                                    <span className="material-symbols-outlined text-base text-primary">description</span>
                                    <span>Generate & Download DOCX</span>
                                  </>
                                )}
                              </button>
                              <button
                                onClick={downloadWetLabJson}
                                className="w-full bg-surface-container-low hover:bg-surface-container text-on-surface font-semibold text-xs border border-outline-variant/30 rounded-xl py-3 shadow-2xs transition-all flex items-center justify-center gap-2 cursor-pointer"
                              >
                                <span className="material-symbols-outlined text-base text-secondary">data_object</span>
                                <span>Download Wet Lab JSON (for Bioinfo)</span>
                              </button>
                              <p className="text-[11px] text-outline mt-3 leading-relaxed">
                                PDF report compiling is handled in-browser via the print utility. Select "Save as PDF" to retain vector typography. DOCX will download directly.
                              </p>
                            </div>
                          ) : (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-left">
                              {/* Interim Report Card */}
                              <div className="bg-surface-container-lowest border border-outline-variant/30 rounded-xl p-6 flex flex-col justify-between space-y-6 shadow-xs hover:border-primary/40 hover:shadow-md transition-all">
                                <div>
                                  <div className="flex items-center gap-2.5">
                                    <div className="w-8 h-8 rounded-lg bg-surface-container-high text-primary flex items-center justify-center shrink-0">
                                      <span className="material-symbols-outlined text-lg">science</span>
                                    </div>
                                    <h3 className="text-sm font-bold text-on-surface">Interim Report (Wet Lab)</h3>
                                  </div>
                                  <p className="text-xs text-outline mt-2 leading-relaxed">
                                    Focuses on wet lab milestones: isolation, library construction, agarose electrophoresis, Qubit fluorometry, and TapeStation electropherograms.
                                  </p>
                                </div>

                                <div className="space-y-3">
                                  <button
                                    onClick={() => triggerGenerate('interim', 'pdf')}
                                    disabled={generatingButton !== null}
                                    className="w-full bg-primary hover:bg-secondary text-white font-semibold text-xs rounded-xl py-3 shadow-xs transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                                  >
                                    {generatingButton === 'interim' ? (
                                      <>
                                        <span className="material-symbols-outlined text-base animate-spin">progress_activity</span>
                                        <span>Compiling PDF & HTML...</span>
                                      </>
                                    ) : (
                                      <>
                                        <span className="material-symbols-outlined text-base">picture_as_pdf</span>
                                        <span>Generate PDF & HTML</span>
                                      </>
                                    )}
                                  </button>

                                  <button
                                    onClick={() => triggerGenerate('interim', 'docx')}
                                    disabled={generatingButton !== null}
                                    className="w-full bg-surface-container-low hover:bg-surface-container text-on-surface font-semibold text-xs border border-outline-variant/30 rounded-xl py-3 shadow-2xs transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                                  >
                                    {generatingButton === 'interim_docx' ? (
                                      <>
                                        <span className="material-symbols-outlined text-base animate-spin">progress_activity</span>
                                        <span>Saving Word DOCX...</span>
                                      </>
                                    ) : (
                                      <>
                                        <span className="material-symbols-outlined text-base text-primary">description</span>
                                        <span>Generate Word DOCX</span>
                                      </>
                                    )}
                                  </button>

                                  <button
                                    onClick={downloadWetLabJson}
                                    className="w-full bg-surface-container-low hover:bg-surface-container text-on-surface font-semibold text-xs border border-outline-variant/30 rounded-xl py-3 shadow-2xs transition-all flex items-center justify-center gap-2 cursor-pointer"
                                  >
                                    <span className="material-symbols-outlined text-base text-secondary">data_object</span>
                                    <span>Download JSON (for Bioinfo)</span>
                                  </button>
                                </div>
                              </div>

                              {/* Comprehensive Report Card */}
                              <div className="bg-surface-container-lowest border border-outline-variant/30 rounded-xl p-6 flex flex-col justify-between space-y-6 shadow-xs hover:border-secondary/40 hover:shadow-md transition-all">
                                <div>
                                  <div className="flex items-center gap-2.5">
                                    <div className="w-8 h-8 rounded-lg bg-surface-container-high text-secondary flex items-center justify-center shrink-0">
                                      <span className="material-symbols-outlined text-lg">assessment</span>
                                    </div>
                                    <h3 className="text-sm font-bold text-on-surface">Comprehensive Report</h3>
                                  </div>
                                  <p className="text-xs text-outline mt-2 leading-relaxed">
                                    Combines wet lab metrics with full bioinformatic analysis, read mapping yield, pathway enrichment diagrams, and differential expression results.
                                  </p>
                                </div>

                                <div className="space-y-3">
                                  <button
                                    onClick={() => triggerGenerate('comprehensive', 'pdf')}
                                    disabled={generatingButton !== null}
                                    className="w-full bg-secondary hover:bg-secondary/90 text-on-secondary font-semibold text-xs rounded-xl py-3 shadow-xs transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                                  >
                                    {generatingButton === 'comprehensive' ? (
                                      <>
                                        <span className="material-symbols-outlined text-base animate-spin">progress_activity</span>
                                        <span>Compiling Comprehensive PDF...</span>
                                      </>
                                    ) : (
                                      <>
                                        <span className="material-symbols-outlined text-base">picture_as_pdf</span>
                                        <span>Generate PDF & HTML</span>
                                      </>
                                    )}
                                  </button>

                                  <button
                                    onClick={() => triggerGenerate('comprehensive', 'docx')}
                                    disabled={generatingButton !== null}
                                    className="w-full bg-surface-container-low hover:bg-surface-container text-on-surface font-semibold text-xs border border-outline-variant/30 rounded-xl py-3 shadow-2xs transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                                  >
                                    {generatingButton === 'comprehensive_docx' ? (
                                      <>
                                        <span className="material-symbols-outlined text-base animate-spin">progress_activity</span>
                                        <span>Generating DOCX...</span>
                                      </>
                                    ) : (
                                      <>
                                        <span className="material-symbols-outlined text-base text-secondary">description</span>
                                        <span>Generate DOCX</span>
                                      </>
                                    )}
                                  </button>
                                </div>
                              </div>
                            </div>
                          )}

                        {/* Download Panel */}
                        {downloadableFiles.length > 0 && downloadableFiles.some(f => f.downloadUrl) && (
                          <div className="mt-6 bg-surface-container-low border border-outline-variant/30 rounded-xl p-5 text-left w-full shadow-xs">
                            <div className="flex items-center gap-2 mb-2">
                              <span className="material-symbols-outlined text-secondary text-lg">check_circle</span>
                              <h3 className="text-sm font-bold text-on-surface">Report Generated — Ready to Download</h3>
                            </div>
                            <p className="text-xs text-outline mb-4">
                              Files have compiled cleanly. Click each button below to download to your workstation.
                            </p>
                            <div className="space-y-2.5">
                              {downloadableFiles.filter(f => f.downloadUrl).map((f, idx) => {
                                const ext = f.path.split('.').pop()?.toUpperCase() || 'FILE';
                                const fileName = f.path.split(/[\\/]/).pop() || `report.${ext.toLowerCase()}`;
                                const sizeKb = (f.size / 1024).toFixed(0);
                                const isPdf = ext === 'PDF';
                                const isDocx = ext === 'DOCX';
                                const isHtml = ext === 'HTML';
                                return (
                                  <a
                                    key={idx}
                                    href={f.downloadUrl!}
                                    download={fileName}
                                    className="w-full flex items-center justify-between px-4 py-3 bg-surface-container-lowest border border-outline-variant/30 hover:border-primary/50 hover:shadow-2xs rounded-xl text-xs font-semibold text-on-surface transition-all"
                                  >
                                    <span className="flex items-center gap-2.5">
                                      <span className="material-symbols-outlined text-base text-primary">
                                        {isPdf ? 'picture_as_pdf' : isDocx ? 'description' : isHtml ? 'html' : 'data_object'}
                                      </span>
                                      <span>Download {ext} — {fileName}</span>
                                    </span>
                                    <span className="text-[11px] font-mono text-outline">{sizeKb} KB ↓</span>
                                  </a>
                                  );
                                })}
                              </div>
                              <button
                                onClick={() => setDownloadableFiles([])}
                                className="mt-4 px-3.5 py-1.5 rounded-lg bg-surface-container-lowest hover:bg-surface-container border border-outline-variant/30 text-xs font-medium text-outline transition-all cursor-pointer"
                              >
                                Clear downloads
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                </motion.div>
              </AnimatePresence>
            </div>
          </div>
        )}

        {/* Persistent Action Footer Bar with Back / Next Navigation (ONLY visible in Interim Builder) */}
        {appMode === 'builder' && (
          <footer className="absolute bottom-0 left-0 right-0 h-16 bg-surface-container-lowest/90 backdrop-blur-md border-t border-outline-variant/30 px-8 flex items-center justify-between z-10">
            <div>
              {tabsList.indexOf(activeTab) > 0 && (
                <button
                  onClick={handlePrevTab}
                  className="px-4 py-2 rounded-xl bg-surface-container-low hover:bg-surface-container text-on-surface font-semibold text-xs border border-outline-variant/30 transition-all flex items-center gap-1.5 shadow-2xs cursor-pointer"
                >
                  <span className="material-symbols-outlined text-sm">arrow_back</span>
                  <span>Back</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-4">
              <span className="text-xs font-mono font-semibold text-on-surface-variant">
                Step {tabsList.indexOf(activeTab) + 1} of {tabsList.length}
              </span>
              {tabsList.indexOf(activeTab) < tabsList.length - 1 ? (
                <button
                  onClick={handleNextTab}
                  className="px-5 py-2 rounded-xl bg-primary hover:bg-secondary text-white font-semibold text-xs transition-all flex items-center gap-1.5 shadow-sm cursor-pointer"
                >
                  <span>Next Section</span>
                  <span className="material-symbols-outlined text-sm">arrow_forward</span>
                </button>
              ) : (
                <span className="text-xs font-mono font-bold text-secondary bg-secondary-fixed px-3 py-1.5 rounded-lg border border-secondary/20 shadow-xs flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-secondary animate-pulse"></span>
                  Ready to Export
                </span>
              )}
            </div>
          </footer>
        )}

      </main>

      {/* Excel paste modal */}
      {/* Excel paste modal */}
      {showPasteModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant/30 max-w-2xl w-full p-6 space-y-4 shadow-2xl animate-in zoom-in-95 duration-200">
            <div>
              <h3 className="font-bold text-on-surface text-base">Paste Samples from Excel</h3>
              <p className="text-xs text-outline mt-1">Copy and paste rows directly from spreadsheets (e.g. S1, conc, vol, yield).</p>
            </div>
            <textarea
              placeholder="Sample1&#9;45.2&#9;20&#9;0.90"
              rows={8}
              value={excelPasteText}
              onChange={(e) => setExcelPasteText(e.target.value)}
              className="w-full bg-surface-container-low border border-outline-variant/40 rounded-xl p-3 text-xs font-mono text-on-surface focus:outline-none focus:border-primary focus:bg-surface-container transition-all"
            />
            <div className="flex justify-end gap-3 pt-2">
              <button
                onClick={() => setShowPasteModal(false)}
                className="px-4 py-2 rounded-xl bg-surface-container-low hover:bg-surface-container text-on-surface font-semibold text-xs border border-outline-variant/30 transition-all cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleExcelPaste}
                className="px-4 py-2 rounded-xl bg-primary hover:bg-secondary text-white font-semibold text-xs transition-all shadow-xs cursor-pointer"
              >
                Import Table
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Page Modal */}
      {showAddPageModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant/30 max-w-2xl w-full p-6 space-y-4 shadow-2xl animate-in zoom-in-95 duration-200">
            <h3 className="font-bold text-on-surface text-base">Add Custom Report Page</h3>
            <div>
              <label className="block text-[11px] font-semibold text-outline uppercase tracking-wider mb-1.5">Page Title</label>
              <input
                type="text"
                value={newPageTitle}
                onChange={(e) => setNewPageTitle(e.target.value)}
                className="w-full bg-surface-container-low border border-outline-variant/40 rounded-xl px-3.5 py-2 text-xs text-on-surface focus:outline-none focus:border-primary focus:bg-surface-container transition-all"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-outline uppercase tracking-wider mb-1.5">Page Content</label>
              <textarea
                rows={6}
                value={newPageContent}
                onChange={(e) => setNewPageContent(e.target.value)}
                className="w-full bg-surface-container-low border border-outline-variant/40 rounded-xl p-3.5 text-xs text-on-surface focus:outline-none focus:border-primary focus:bg-surface-container transition-all"
              />
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <button
                onClick={() => setShowAddPageModal(false)}
                className="px-4 py-2 rounded-xl bg-surface-container-low hover:bg-surface-container text-on-surface font-semibold text-xs border border-outline-variant/30 transition-all cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleAddCustomPage}
                className="px-4 py-2 rounded-xl bg-primary hover:bg-secondary text-white font-semibold text-xs transition-all shadow-xs cursor-pointer"
              >
                Insert Page
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Folder Browser Modal */}
      {showFolderBrowser && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant/30 max-w-2xl w-full p-6 space-y-4 flex flex-col h-[560px] shadow-2xl animate-in zoom-in-95 duration-200">
            <div className="flex justify-between items-center shrink-0 border-b border-outline-variant/20 pb-3">
              <div>
                <h3 className="font-bold text-on-surface text-base">Select Project Directory</h3>
                <p className="text-xs text-outline mt-0.5">Navigate to the folder containing your project files.</p>
              </div>
              <button
                onClick={() => setShowFolderBrowser(false)}
                className="text-outline hover:text-on-surface text-xl transition-colors cursor-pointer"
              >
                ×
              </button>
            </div>

            <div className="flex gap-2 shrink-0">
              <button
                disabled={!browserParent}
                onClick={() => fetchDirs(browserParent)}
                className="bg-surface-container-low hover:bg-surface-container text-on-surface font-semibold text-xs border border-outline-variant/30 rounded-xl px-3 py-1.5 transition-all flex items-center gap-1 cursor-pointer disabled:opacity-50"
              >
                <span>↑ Up</span>
              </button>
              <input
                type="text"
                value={browserPath}
                onChange={(e) => setBrowserPath(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') fetchDirs(browserPath); }}
                className="flex-1 bg-surface-container-low border border-outline-variant/40 rounded-xl px-3 py-1.5 text-xs font-mono text-on-surface focus:outline-none focus:border-primary focus:bg-surface-container"
              />
              <button
                onClick={() => fetchDirs(browserPath)}
                className="bg-primary hover:bg-secondary text-white font-semibold text-xs rounded-xl px-4 py-1.5 transition-all shadow-xs cursor-pointer"
              >
                Go
              </button>
            </div>

            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              <span className="text-xs text-outline font-semibold">Quick locations:</span>
              <button onClick={() => fetchDirs('.')} className="px-2.5 py-1 rounded-lg bg-surface-container-low hover:bg-surface-container border border-outline-variant/30 text-[11px] font-mono text-on-surface transition-colors cursor-pointer">Workspace Root</button>
              <button onClick={() => fetchDirs('C:\\\\')} className="px-2.5 py-1 rounded-lg bg-surface-container-low hover:bg-surface-container border border-outline-variant/30 text-[11px] font-mono text-on-surface transition-colors cursor-pointer">C:\\</button>
              <button onClick={() => fetchDirs('D:\\\\')} className="px-2.5 py-1 rounded-lg bg-surface-container-low hover:bg-surface-container border border-outline-variant/30 text-[11px] font-mono text-on-surface transition-colors cursor-pointer">D:\\</button>
            </div>

            <div className="flex-1 min-h-0 border border-outline-variant/30 rounded-xl overflow-y-auto bg-surface-container-low/30 divide-y divide-outline-variant/20">
              {browserLoading ? (
                <div className="flex flex-col items-center justify-center h-full gap-2 text-xs text-outline font-semibold">
                  <span className="material-symbols-outlined text-2xl animate-spin text-primary">progress_activity</span>
                  <span>Loading directories...</span>
                </div>
              ) : browserDirs.length === 0 ? (
                <div className="flex items-center justify-center h-full text-xs text-outline font-medium">
                  No subdirectories found.
                </div>
              ) : (
                browserDirs.map((dir) => (
                  <div
                    key={dir}
                    onClick={() => {
                      const nextPath = browserPath ? (browserPath.endsWith('/') || browserPath.endsWith('\\\\') ? browserPath + dir : browserPath + (browserPath.includes('\\\\') ? '\\\\' : '/') + dir) : dir;
                      fetchDirs(nextPath);
                    }}
                    className="flex items-center gap-2.5 px-4 py-2.5 hover:bg-surface-container cursor-pointer text-xs font-mono text-on-surface transition-colors"
                  >
                    <span className="material-symbols-outlined text-base text-primary shrink-0">folder</span>
                    <span className="truncate">{dir}</span>
                  </div>
                ))
              )}
            </div>

            <div className="flex justify-between items-center shrink-0 border-t border-outline-variant/20 pt-3">
              <span className="text-xs text-outline font-mono truncate max-w-xs sm:max-w-sm">
                Selected: <span className="bg-surface-container px-2 py-0.5 rounded text-on-surface font-semibold">{browserPath}</span>
              </span>
              <div className="flex gap-2">
                <button
                  onClick={() => setShowFolderBrowser(false)}
                  className="px-4 py-2 rounded-xl bg-surface-container-low hover:bg-surface-container text-on-surface font-semibold text-xs border border-outline-variant/30 transition-all cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSelectBrowserFolder}
                  className="px-4 py-2 rounded-xl bg-primary hover:bg-secondary text-white font-semibold text-xs transition-all shadow-xs cursor-pointer"
                >
                  Select Folder
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Request Interim Report Modal */}
      {showRequestModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="bg-surface-container-lowest border border-outline-variant/40 rounded-2xl shadow-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-outline-variant/20 pb-3">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-amber-600">notifications_active</span>
                <h3 className="text-base font-bold text-on-surface">Request Interim Report (Wet Lab)</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowRequestModal(false)}
                className="text-outline hover:text-on-surface cursor-pointer"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <form onSubmit={submitInterimRequest} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-on-surface mb-1">
                  NGS Project ID <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={reqNgsId}
                  onChange={(e) => setReqNgsId(e.target.value)}
                  placeholder="e.g. NGS_260321 or 260301-RNA"
                  className="w-full px-3 py-2 rounded-lg border border-outline-variant/40 bg-surface text-xs font-mono text-on-surface focus:outline-none focus:border-primary"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-on-surface mb-1">Service Type</label>
                <select
                  value={reqServiceType}
                  onChange={(e) => setReqServiceType(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-outline-variant/40 bg-surface text-xs text-on-surface focus:outline-none focus:border-primary"
                >
                  <option value="Transcriptome Sequencing">Transcriptome Sequencing (RNA-Seq)</option>
                  <option value="16S Metagenome Sequencing">16S Metagenome Sequencing</option>
                  <option value="ITS Metagenome Sequencing">ITS Metagenome Sequencing</option>
                  <option value="Whole Genome Sequencing">Whole Genome Sequencing (WGS)</option>
                  <option value="Whole Exome Sequencing">Whole Exome Sequencing (WES)</option>
                  <option value="Shotgun Metagenomics">Shotgun Metagenomics</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-on-surface mb-1">Requested By</label>
                  <input
                    type="text"
                    value={reqRequestedBy}
                    onChange={(e) => setReqRequestedBy(e.target.value)}
                    placeholder="Your name / team"
                    className="w-full px-3 py-2 rounded-lg border border-outline-variant/40 bg-surface text-xs text-on-surface focus:outline-none focus:border-primary"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-on-surface mb-1">Priority</label>
                  <select
                    value={reqPriority}
                    onChange={(e) => setReqPriority(e.target.value as 'normal' | 'urgent')}
                    className="w-full px-3 py-2 rounded-lg border border-outline-variant/40 bg-surface text-xs text-on-surface focus:outline-none focus:border-primary"
                  >
                    <option value="normal">Normal</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-on-surface mb-1">Notes (Optional)</label>
                <textarea
                  rows={2}
                  value={reqNotes}
                  onChange={(e) => setReqNotes(e.target.value)}
                  placeholder="Client deadline, specific samples, or remarks..."
                  className="w-full px-3 py-2 rounded-lg border border-outline-variant/40 bg-surface text-xs text-on-surface focus:outline-none focus:border-primary"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-outline-variant/20">
                <button
                  type="button"
                  onClick={() => setShowRequestModal(false)}
                  className="px-4 py-2 rounded-xl bg-surface-container-low hover:bg-surface-container text-on-surface font-semibold text-xs border border-outline-variant/30 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingRequest}
                  className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-semibold text-xs shadow-xs cursor-pointer disabled:opacity-50"
                >
                  {submittingRequest ? 'Submitting...' : 'Send Request to Wet Lab'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}


    </div>
  );
}
