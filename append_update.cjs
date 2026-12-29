const fs = require('fs');

const codeToAppend = `
export async function updateProjectData(
  inputDir: string,
  cachedData: ProjectData,
  updateFolder: string,
  metadataOverride?: Record<string, string>,
  templateName?: string
): Promise<ProjectData> {
  const config = await loadConfig();
  console.log(chalk.blue(\`Targeted update for folder: \${updateFolder}\`));
  
  if (updateFolder.includes('05_differential_expression_analysis')) {
    // 1. DGE Combined Data
    const thresholds = (config as any)?.dge_thresholds || { fdr: 0.05, log2fc: 1.0 };
    const dgeCombined = await getDGECombinedData(inputDir, thresholds);
    cachedData.diff_expr_stats = dgeCombined.stats;
    cachedData.dge_chart_labels = dgeCombined.labels;
    cachedData.dge_chart_up = dgeCombined.up_counts;
    cachedData.dge_chart_down = dgeCombined.down_counts;
    cachedData.dge_figures = dgeCombined.figures;

    // 2. DGE Comparison tables
    const tables = await getDGEComparisonTables(inputDir, cachedData.diff_expr_stats, cachedData.samples);
    cachedData.dge_comparison_table = tables.dge_comparison_table;
    cachedData.dge_group_table = tables.dge_group_table;
    
    // 3. Functional Assets (GO/KEGG)
    cachedData.func_assets = await extractFunctionalAssets(inputDir);

    // 4. LncRNA logic
    const dgeDirLncRNA = path.join(inputDir, '05_differential_expression_analysis');
    cachedData.isLncRNA = (await fs.pathExists(path.join(dgeDirLncRNA, 'lncRNA'))) || (await fs.pathExists(path.join(inputDir, 'Data_deliverables', '05_differential_expression_analysis', 'lncRNA')));
  } else if (updateFolder.includes('04_transcript_assembly')) {
    cachedData.assembly_stats = await getAssemblyStats(inputDir, config);
  } else if (updateFolder.includes('03_mapping_statistics')) {
    cachedData.mapping_stats = await getMappingStats(inputDir, config);
  } else if (updateFolder.includes('01_raw_data_and_sequencing_statistics')) {
    cachedData.sequencing_stats = await getSequencingStats(inputDir, config);
    cachedData.raw_sequencing_table = await getRawSequencingTable(inputDir);
  } else {
    console.warn(chalk.yellow(\`Warning: No targeted update logic defined for folder \${updateFolder}. Proceeding with cache.\`));
  }

  return cachedData;
}
`;

fs.appendFileSync('src/dataParser.ts', codeToAppend);
console.log('Appended updateProjectData to dataParser.ts');
