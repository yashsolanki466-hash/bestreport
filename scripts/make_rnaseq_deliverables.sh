#!/usr/bin/env bash
# ==============================================================================
# Universal RNA-Seq Deliverables Builder for nodreport
# ==============================================================================
# Scans an upstream RNA-seq project directory (across any folder naming layout),
# copies/links files from all analysis directories into the exact structure
# expected by `report-comprehensive-refactored`, and LEAVES 01_* & 02_* untouched.
#
# Usage:
#   bash make_rnaseq_deliverables.sh <source_project_dir> [output_deliverables_dir] [--dry-run] [--symlink] [--overwrite]
#
# Examples:
#   bash make_rnaseq_deliverables.sh /data/003_NGS_research_projects/NGS_260213_RNASeq
#   bash make_rnaseq_deliverables.sh /data/003_NGS_research_projects/NGS_260213_RNASeq /data/.../Final_Deliverables --symlink
#   bash make_rnaseq_deliverables.sh . ./Deliverables_Report --dry-run
# ==============================================================================

set -euo pipefail

if [[ $# -lt 1 || "$1" == "-h" || "$1" == "--help" ]]; then
  sed -n '2,17p' "$0"
  exit 0
fi

SRC_DIR="$(cd "$1" && pwd)"
shift

DEST_DIR=""
DRY_RUN=0
USE_SYMLINK=0
OVERWRITE=0

while [[ $# -gt 0 ]]; do
  case "$1" in
    --dry-run)   DRY_RUN=1 ;;
    --symlink)   USE_SYMLINK=1 ;;
    --overwrite) OVERWRITE=1 ;;
    -*)          echo "Unknown option: $1" >&2; exit 1 ;;
    *)
      if [[ -z "$DEST_DIR" ]]; then
        DEST_DIR="$1"
      else
        echo "Unexpected argument: $1" >&2
        exit 1
      fi
      ;;
  esac
  shift
done

if [[ -z "$DEST_DIR" ]]; then
  DEST_DIR="${SRC_DIR}/RNAseq_Deliverables"
fi

# Resolve destination cleanly without requiring it to exist yet
mkdir -p "$DEST_DIR"
DEST_DIR="$(cd "$DEST_DIR" && pwd)"

echo "=================================================================="
echo " Universal RNA-Seq Deliverables Builder (leaving 01_* & 02_* untouched)"
echo "=================================================================="
echo " Source      : $SRC_DIR"
echo " Destination : $DEST_DIR"
echo " Mode        : $( [[ $DRY_RUN -eq 1 ]] && echo 'DRY-RUN' || ([[ $USE_SYMLINK -eq 1 ]] && echo 'SYMLINK' || echo 'COPY') )"
echo "------------------------------------------------------------------"

# Create standard report_comprehensive-refactored deliverable folders (03..08 + PCA/Correlation)
D03="$DEST_DIR/03_Mapping"
D04="$DEST_DIR/04_transcript_assembly_gtf"
D05="$DEST_DIR/05_differential_expression_analysis"
D06="$DEST_DIR/06_Significant_DGE_GO"
D07="$DEST_DIR/07_Significant_DGE_pathways"
D08="$DEST_DIR/08_Significant_DGE_Enrichment"
DPCA="$DEST_DIR/09_PCA_and_Correlation"

if [[ $DRY_RUN -eq 0 ]]; then
  mkdir -p "$D03" "$D04" "$D05" "$D06" "$D07/pathway_images" "$D08" "$DPCA"
fi

COPIED_COUNT=0
SKIPPED_COUNT=0

transfer_file() {
  local src="$1"
  local dst="$2"

  if [[ "$src" == "$DEST_DIR"* ]]; then
    return 0
  fi
  if [[ -e "$dst" && $OVERWRITE -eq 0 ]]; then
    SKIPPED_COUNT=$((SKIPPED_COUNT + 1))
    return 0
  fi

  if [[ $DRY_RUN -eq 1 ]]; then
    echo "  [DRY-RUN] $src -> $dst"
    COPIED_COUNT=$((COPIED_COUNT + 1))
    return 0
  fi

  mkdir -p "$(dirname "$dst")"
  if [[ $USE_SYMLINK -eq 1 ]]; then
    ln -sfn "$src" "$dst"
  else
    cp -f "$src" "$dst"
  fi
  COPIED_COUNT=$((COPIED_COUNT + 1))
}

# 1. Copy root metadata files (Readme.txt, wet_lab_data.json, metadata.json)
for root_file in "Readme.txt" "README.txt" "readme.txt" "wet_lab_data.json" "metadata.json"; do
  if [[ -f "$SRC_DIR/$root_file" ]]; then
    transfer_file "$SRC_DIR/$root_file" "$DEST_DIR/$root_file"
  fi
done

# 2. Scan all files in SRC_DIR while STRICTLY skipping 01_* and 02_* directories,
#    destination folder, raw sequencing/alignment binaries, and temp/cache dirs.
while IFS= read -r -d '' filepath; do
  rel="${filepath#$SRC_DIR/}"
  top_dir="${rel%%/*}"
  top_lower="$(echo "$top_dir" | tr '[:upper:]' '[:lower:]')"
  rel_lower="$(echo "$rel" | tr '[:upper:]' '[:lower:]')"
  base="$(basename "$filepath")"
  base_lower="$(echo "$base" | tr '[:upper:]' '[:lower:]')"

  # Leave 01 (Raw Data) and 02 (Reference Genome & GFF) directories untouched,
  # while still allowing 01_Differential_Expression / 02_MA_Plots if run inside a DGE subfolder.
  if [[ "$top_lower" == "01" || "$top_lower" == "02" || "$top_lower" == 01_raw* || "$top_lower" == 01_hq* || "$top_lower" == 01_cutadapt* || "$top_lower" == 02_ref* || "$top_lower" == 02_genome* ]]; then
    continue
  fi

  # Skip destination, git, node_modules, virtualenvs, and heavy binary/raw files
  if [[ "$filepath" == "$DEST_DIR"* ]]; then continue; fi
  if [[ "$rel_lower" == *".git/"* || "$rel_lower" == *"node_modules/"* || "$rel_lower" == *".venv/"* ]]; then continue; fi
  if [[ "$base_lower" =~ \.(fastq|fq|fastq\.gz|fq\.gz|bam|sam|bai|cram|sra|ubam)$ ]]; then continue; fi
  if [[ "$base_lower" == ".report_cache.json" ]]; then continue; fi

  # Only collect relevant bioinformatics deliverable extensions
  if [[ ! "$base_lower" =~ \.(xlsx|xls|csv|tsv|txt|gtf|gff|gff3|fa|fasta|png|jpg|jpeg|tiff|tif|pdf|svg|html|json|log)$ ]]; then
    continue
  fi

  # --- Routing Rules matching src/dataParser.ts & src/statsDiscovery.ts ---

  # A. Enrichment (08_Significant_DGE_Enrichment)
  if [[ "$rel_lower" == *"enrichment"* || "$base_lower" == *"enrichment"* || "$base_lower" == *"shinygo"* ]]; then
    transfer_file "$filepath" "$D08/$base"

  # B. Pathways / KEGG (07_Significant_DGE_pathways)
  elif [[ "$rel_lower" == *"pathway"* || "$rel_lower" == *"kegg"* || "$base_lower" == *"pathway"* || "$base_lower" == *"kegg"* ]]; then
    if [[ "$base_lower" =~ \.(png|jpg|jpeg|svg)$ && "$base_lower" =~ ko[0-9]+ ]]; then
      transfer_file "$filepath" "$D07/pathway_images/$base"
    else
      transfer_file "$filepath" "$D07/$base"
    fi

  # C. Gene Ontology / Blast2GO (06_Significant_DGE_GO)
  elif [[ "$base_lower" == "z2_sigdge_go_statistics.txt" || "$rel_lower" == *"_go/"* || "$rel_lower" == *"/go/"* || "$base_lower" == *"_go."* || "$base_lower" == *"blast2go"* || "$base_lower" == *"go_stat"* || "$base_lower" == *"significant_dge_with_go"* ]]; then
    transfer_file "$filepath" "$D06/$base"

  # D. PCA / PCoA / Correlation (09_PCA_and_Correlation)
  elif [[ "$rel_lower" == *"pca"* || "$rel_lower" == *"pcoa"* || "$rel_lower" == *"correlation"* || "$base_lower" == *"pca"* || "$base_lower" == *"pcoa"* || "$base_lower" == *"correlation"* ]]; then
    transfer_file "$filepath" "$DPCA/$base"

  # E. Differential Expression, MA, Volcano, Heatmaps, Venn, Count Matrices (05_differential_expression_analysis)
  elif [[ "$base_lower" == "z1_dge_statistics.txt" || "$rel_lower" == *"differential_expression"* || "$rel_lower" == *"dge"* || "$rel_lower" == *"deseq"* || "$rel_lower" == *"edger"* || "$rel_lower" == *"ma_plot"* || "$rel_lower" == *"volcano"* || "$rel_lower" == *"heatmap"* || "$rel_lower" == *"venn"* || "$base_lower" == *"dge"* || "$base_lower" == *"count_matrix"* || "$base_lower" == *"volcano"* || "$base_lower" == *"_ma."* || "$base_lower" == *"heatmap"* ]]; then
    transfer_file "$filepath" "$D05/$base"

  # F. Transcript Assembly / StringTie / GTF / FASTA (04_transcript_assembly_gtf)
  elif [[ "$rel_lower" == *"assembly"* || "$rel_lower" == *"stringtie"* || "$rel_lower" == *"gffcompare"* || "$base_lower" =~ \.(gtf|gff|gff3)$ || "$base_lower" == *"assembly"* || "$base_lower" == *"stringtie"* || "$base_lower" == *"transcript"* ]]; then
    transfer_file "$filepath" "$D04/$base"

  # G. Mapping Stats / HISAT2 / STAR / Alignment (03_Mapping)
  elif [[ "$rel_lower" == *"mapping"* || "$rel_lower" == *"hisat"* || "$rel_lower" == *"star"* || "$rel_lower" == *"align"* || "$base_lower" == *"mapping"* || "$base_lower" == *"star"* || "$base_lower" == *"flagstat"* ]]; then
    transfer_file "$filepath" "$D03/$base"
  fi

done < <(find "$SRC_DIR" -maxdepth 5 -type f -print0)

echo "------------------------------------------------------------------"
echo " Finished: $COPIED_COUNT file(s) $( [[ $USE_SYMLINK -eq 1 ]] && echo 'linked' || echo 'copied' ), $SKIPPED_COUNT skipped (already existed)."
echo "------------------------------------------------------------------"

if [[ $DRY_RUN -eq 0 ]]; then
  echo " Deliverables readiness check:"
  check_dir() {
    local label="$1"
    local dir="$2"
    local count
    count=$(find "$dir" -maxdepth 2 -type f 2>/dev/null | wc -l | tr -d ' ')
    printf "   %-36s : %s file(s)\n" "$label" "$count"
  }
  check_dir "03_Mapping" "$D03"
  check_dir "04_transcript_assembly_gtf" "$D04"
  check_dir "05_differential_expression_analysis" "$D05"
  check_dir "06_Significant_DGE_GO" "$D06"
  check_dir "07_Significant_DGE_pathways" "$D07"
  check_dir "08_Significant_DGE_Enrichment" "$D08"
  check_dir "09_PCA_and_Correlation" "$DPCA"

  echo ""
  echo " Note: 01_* and 02_* directories were left untouched."
  echo " Next step — generate final RNA-seq report:"
  echo "   node dist/cli.js generate -i \"$DEST_DIR\" -o Final_RNAseq_Report -f html,pdf,docx --template report-comprehensive-refactored"
fi
