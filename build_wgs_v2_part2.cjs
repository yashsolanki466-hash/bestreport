const fs = require('fs');
const { ejsPart1, js } = require('./build_wgs_v2_part1.cjs');

let ejsPart2 = `
      <!-- Section 7 -->
      <section id="section-7" class="section-card">
        <div class="section-header">
          <h2><span class="section-number">7.</span> Bioinformatics Analysis</h2>
          <span class="date-badge">Date: <%= typeof report_date !== 'undefined' ? report_date : '' %></span>
        </div>
        <div class="section-header-accent"></div>
        <div class="section-body">
          
          <h3 id="section-7-1">7.1 Bioinformatics Workflow</h3>
          <div class="figure-block">
            <% if (typeof workflow_figure_src !== 'undefined' && workflow_figure_src) { %>
              <% if (workflow_figure_src.trim().startsWith('<svg')) { %>
                <div style="text-align:center;"><%- workflow_figure_src %></div>
              <% } else { %>
                <img src="<%= workflow_figure_src %>" class="figure-img max-700" alt="Bioinformatics Workflow">
              <% } %>
            <% } %>
            <div class="caption">Figure <%= figCounter++ %>: Bioinformatics Analysis Workflow.</div>
          </div>

          <h3 id="section-7-2">7.2 Detail of Software Used for Analysis</h3>
          <div class="table-title">TABLE <%= tableCounter++ %>: SOFTWARE USED FOR ANALYSIS</div>
          <div class="table-scroll">
            <table>
              <thead><tr><th>Software</th><th>Version</th><th>Application</th></tr></thead>
              <tbody>
                <% if (typeof software !== 'undefined') { %>
                <% software.forEach(s => { %>
                  <tr>
                    <td><%= s.name %></td>
                    <td>
                      <% if (s.version) { %>
                        <span class="pill"><%= s.version %></span>
                      <% } %>
                    </td>
                    <td><%= s.application %></td>
                  </tr>
                <% }) %>
                <% } %>
              </tbody>
            </table>
          </div>

          <h3 id="section-7-3">7.3 Data Statistics</h3>
          <p>Next-generation sequencing of the submitted samples was carried out on the Illumina platform, generating high-throughput paired-end reads for each library. Raw sequencing reads were first assessed for base-call quality, adapter contamination, and per-cycle quality distribution. The raw data statistics presented in Table <%= tableCounter %> summarize, for each sample, the total number of forward (R1) and reverse (R2) reads, the combined total read count, the total number of bases sequenced, and the overall data yield in gigabases. These metrics provide a first checkpoint on sequencing depth and library complexity ahead of downstream assembly and annotation. Prior to any further analysis, raw reads were subjected to stringent quality filtering to remove low-quality bases and residual adapter sequences; only the resulting high-quality (HQ), filtered reads were carried forward into de novo assembly and all subsequent bioinformatics steps. The raw sequencing data for all samples is provided in the data deliverables folder <strong class="dir">"01_Raw_Data"</strong>.</p>
          <div class="inline-note"><strong>Note:</strong> The raw sequencing data is provided in the deliverables folder <strong class="dir">"01_Raw_Data"</strong>.</div>
          
          <div class="table-title">TABLE <%= tableCounter++ %>: RAW DATA STATISTICS</div>
          <div class="table-scroll">
            <table>
              <thead>
                <tr><th>Sample</th><th class="num">Total Reads in R1</th><th class="num">Total Reads in R2</th><th class="num">Total Reads</th><th class="num">Total Bases (R1+R2)</th><th class="num">Total Data (Gb)</th></tr>
              </thead>
              <tbody>
                <% if (typeof sequencing_stats !== 'undefined') { %>
                <% sequencing_stats.forEach(row => { %>
                  <tr>
                    <td><%= row.sample %></td>
                    <td class="num"><%= row.reads_r1 %></td>
                    <td class="num"><%= row.reads_r2 %></td>
                    <td class="num"><%= row.total_reads %></td>
                    <td class="num"><%= row.total_bases %></td>
                    <td class="num"><%= row.total_data_gb %></td>
                  </tr>
                <% }) %>
                <% } %>
              </tbody>
            </table>
          </div>

          <h3 id="section-7-4">7.4 Denovo Assembly</h3>
          <p>Filtered, high-quality paired-end reads for each sample were assembled de novo using the SPAdes assembler. Assembly summary elements reported for the final assembly — scaffold counts, genome size, and length statistics — were computed from the resulting scaffold set using an in-house Perl script. A scaffold is a contiguous sequence block in which gaps between adjoining, order- and orientation-supported contigs are represented by runs of "N" characters; assembly contiguity is summarized by the N50 statistic, defined as the sequence length at which 50% of the total assembled genome is contained in scaffolds of that length or longer. Table <%= tableCounter %> reports, per sample, the total number of scaffolds, genome size both including and excluding gap ("N") characters, the scaffold N50 value, and the average, maximum, and minimum scaffold lengths.<% if (typeof contaminant_screening !== 'undefined' && contaminant_screening.performed) { %> The primary assemblies were additionally screened for similarity against the NCBI Nucleotide (NT) database, and scaffolds showing matches to <%= contaminant_screening.excluded_species.join(', ') %> were excluded from the assembly; the statistics presented above reflect the assembly after removal of these contaminant sequences.<% } %> The accompanying scaffold length distribution table and bar chart, generated per sample, group scaffolds into size bins and plot the number of scaffolds falling into each bin, offering a visual complement to the summary statistics and highlighting whether the assembly is dominated by a small number of large scaffolds or fragmented across many shorter pieces. Assembly output files (scaffold FASTA sequences and length-distribution data) are provided in the data deliverables folder <strong class="dir">"02_Denovo_Assembly"</strong>.</p>
          
          <% if (typeof contaminant_screening !== 'undefined' && contaminant_screening.performed) { %>
          <div class="inline-note"><strong>Note:</strong> Primary assemblies were screened against the NCBI Nucleotide (NT) database and scaffolds matching <%= contaminant_screening.excluded_species.join(', ') %> were excluded. The reported assembly stats reflect the assembly <strong>after</strong> removal of those sequences.</div>
          <% } %>

          <div class="table-title">TABLE <%= tableCounter++ %>: ASSEMBLY STATS</div>
          <div class="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Description</th>
                  <% if (typeof samples !== 'undefined') { %>
                  <% samples.forEach(s => { %> <th class="num"><%= s.name %></th> <% }) %>
                  <% } %>
                </tr>
              </thead>
              <tbody>
                <% 
                   const assemblyFields = [
                     { key: 'scaffolds', label: 'Total no. of Scaffolds' },
                     { key: 'genome_size_incl_gaps', label: 'Total genome size incl. gaps (\\'Ns\\') (bp)' },
                     { key: 'genome_size_excl_gaps', label: 'Total genome size w/o gaps (\\'Ns\\') (bp)' },
                     { key: 'n50', label: 'Scaffolds N50 (bp)' },
                     { key: 'avg_scaffold_len', label: 'Average scaffold length (bp)' },
                     { key: 'max_scaffold_len', label: 'Maximum scaffold length (bp)' },
                     { key: 'min_scaffold_len', label: 'Minimum scaffold length (bp)' }
                   ];
                %>
                <% if (typeof assembly_stats !== 'undefined' && typeof samples !== 'undefined') { %>
                <% assemblyFields.forEach(field => { %>
                  <tr>
                    <td><%= field.label %></td>
                    <% samples.forEach(s => { 
                         const stat = assembly_stats.find(a => a.sample === s.name);
                    %>
                    <td class="num"><%= stat ? stat[field.key] : '-' %></td>
                    <% }) %>
                  </tr>
                <% }) %>
                <% } %>
              </tbody>
            </table>
          </div>

          <div class="table-title">TABLE <%= tableCounter++ %>: SCAFFOLDS LENGTH DISTRIBUTION</div>
          <div class="table-scroll no-print-hide">
            <table>
              <thead>
                <tr>
                  <th>Scaffold Length Range (bp)</th>
                  <% if (typeof samples !== 'undefined') { %>
                  <% samples.forEach(s => { %> <th class="num"><%= s.name %></th> <% }) %>
                  <% } %>
                </tr>
              </thead>
              <tbody>
                <% if (typeof scaffolds_length_distribution !== 'undefined' && typeof samples !== 'undefined') { %>
                <% scaffolds_length_distribution.forEach(row => { %>
                  <tr>
                    <td><%= row.bucket_label %></td>
                    <% samples.forEach(s => { %>
                      <td class="num"><%= row[s.id] || 0 %></td>
                    <% }) %>
                  </tr>
                <% }) %>
                <% } %>
              </tbody>
            </table>
          </div>

          <% if (typeof samples !== 'undefined') { %>
          <% samples.forEach(s => { %>
            <div class="figure-block">
              <h4>Scaffold length distribution of <%= s.name %></h4>
              <div style="height: 350px; width: 100%; max-width: 800px; margin: 0 auto;">
                <canvas id="chart-scaffold-<%= s.id %>"></canvas>
              </div>
              <div class="caption">Figure <%= figCounter++ %>: Scaffold length distribution of <%= s.name %>.</div>
            </div>
            <script>
              document.addEventListener('DOMContentLoaded', function() {
                const ctx = document.getElementById('chart-scaffold-<%= s.id %>');
                if(!ctx) return;
                <% if (typeof scaffolds_length_distribution !== 'undefined') { %>
                const data = <%- JSON.stringify(scaffolds_length_distribution) %>;
                const labels = data.map(d => d.bucket_label);
                const values = data.map(d => d['<%= s.id %>'] || 0);
                new Chart(ctx, {
                  type: 'bar',
                  data: {
                    labels: labels,
                    datasets: [{
                      label: 'Scaffolds',
                      data: values,
                      backgroundColor: '#E06D1B'
                    }]
                  },
                  options: {
                    indexAxis: 'y',
                    responsive: true,
                    maintainAspectRatio: false,
                    scales: { x: { beginAtZero: true } },
                    plugins: { legend: { display: false } }
                  }
                });
                <% } %>
              });
            </script>
          <% }) %>
          <% } %>
          <div class="inline-note"><strong>Note:</strong> Assembly output files are provided in the data deliverables folder <strong class="dir">"02_Denovo_Assembly"</strong>.</div>

          <h3 id="section-7-5">7.5 Assembly Completeness Check</h3>
          <p>Genome assembly completeness was assessed using BUSCO (Benchmarking Universal Single-Copy Orthologs) against the <strong><%= typeof busco_reference_db !== 'undefined' ? busco_reference_db : '' %></strong> reference lineage database. BUSCO provides a quantitative estimate of assembly completeness by searching for a curated set of single-copy orthologous genes that are expected to be present, in a single copy, across essentially all genomes within the chosen lineage; each searched ortholog is classified as Complete and single-copy, Complete and duplicated, Fragmented, or Missing in the assembly. Table <%= tableCounter %> reports these counts and percentages per sample, alongside the total number of BUSCO groups searched, and the accompanying stacked-bar figures visualize the same breakdown for each sample. A high proportion of Complete, single-copy BUSCOs supports both the completeness and the correctness of the assembly, whereas an elevated proportion of Fragmented or Missing BUSCOs can indicate incomplete genome recovery — often attributable to insufficient sequencing depth/coverage relative to genome size or complexity — and should be interpreted alongside the raw data yield and assembly statistics reported in the preceding sections.</p>
          
          <div class="table-title">TABLE <%= tableCounter++ %>: BUSCO ANALYSIS</div>
          <div class="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Description</th>
                  <% if (typeof samples !== 'undefined') { %>
                  <% samples.forEach(s => { %> <th class="num"><%= s.name %></th> <% }) %>
                  <% } %>
                </tr>
              </thead>
              <tbody>
                <% 
                   const buscoFields = [
                     { key: 'complete', pct: 'complete_pct', label: 'Complete BUSCOs (C)' },
                     { key: 'single_copy', pct: 'single_copy_pct', label: 'Complete and single-copy BUSCOs (S)' },
                     { key: 'duplicated', pct: 'duplicated_pct', label: 'Complete and duplicated BUSCOs (D)' },
                     { key: 'fragmented', pct: 'fragmented_pct', label: 'Fragmented BUSCOs (F)' },
                     { key: 'missing', pct: 'missing_pct', label: 'Missing BUSCOs (M)' },
                     { key: 'total_searched', pct: null, label: 'Total BUSCO groups searched' }
                   ];
                %>
                <% if (typeof busco_stats !== 'undefined' && typeof samples !== 'undefined') { %>
                <% buscoFields.forEach(field => { %>
                  <tr>
                    <td><%= field.label %></td>
                    <% samples.forEach(s => { 
                         const stat = busco_stats.find(b => b.sample === s.name);
                         if (stat) {
                           let val = stat[field.key];
                           if (field.pct) { val += ' (' + stat[field.pct] + '%)'; }
                    %>
                    <td class="num"><%= val %></td>
                    <% } else { %><td class="num">-</td><% } %>
                    <% }) %>
                  </tr>
                <% }) %>
                <% } %>
              </tbody>
            </table>
          </div>

          <% if (typeof busco_image_srcs !== 'undefined' && busco_image_srcs.length > 0) { %>
            <% busco_image_srcs.forEach(img => { %>
              <div class="figure-block">
                <img src="<%= img.image_src %>" class="figure-img max-700" alt="BUSCO Plot <%= img.sample %>">
                <div class="caption">Figure <%= figCounter++ %>: BUSCO result plot for <%= img.sample %>.</div>
              </div>
            <% }) %>
          <% } %>

          <h3 id="section-7-6">7.6 SSR (Simple Sequence Repeats) Identification</h3>
          <p>Simple sequence repeats (SSRs), also known as microsatellites, are tandem repeats of short nucleotide motifs (2–6 bp) that are highly polymorphic and ubiquitously distributed across known genomes, making them valuable markers for genotyping, population genetics, and marker-assisted studies. SSRs were identified in the assembled scaffold sequences of each sample using the MISA Perl script, applying the standard repeat-count criteria listed above. Table <%= tableCounter %> summarizes, per sample, the total number and size of sequences examined, the total number of SSRs identified, the number of SSR-containing sequences, the number of sequences containing more than one SSR, and the number of SSRs occurring in compound formation (i.e., two or more SSRs positioned close enough together to be treated as a single compound locus). Table <%= tableCounter+1 %> further breaks down the identified SSRs by repeat unit size (di- through hexa-nucleotide). To support downstream marker development, each identified SSR was extracted together with 150 bp of flanking sequence on both the upstream and downstream sides, as illustrated in the schematic above, using an in-house Python script; Table <%= tableCounter+2 %> reports how many of the total identified SSRs carried the full 150 bp of flanking sequence on both sides and were therefore suitable for primer design. Primer3 was used to design primers against these flanking sequences using the parameters listed above, and the number of SSR loci for which primers were successfully designed is reported per sample. Detailed SSR identification results, flanking-sequence FASTA files (in which SSR repeat regions are represented in CAPITAL letters and flanking sequence in lowercase), and the designed primer sequences are provided in the data deliverables folder <strong class="dir">"13_SSR_Identification"</strong>.</p>
          <ul>
            <li>Di-nucleotide pattern ≥ 6 repeats</li>
            <li>Tri-, Tetra-, Penta-, Hexa-nucleotide patterns ≥ 5 repeats each</li>
          </ul>

          <div class="table-title" style="margin-top:20px;">TABLE <%= tableCounter++ %>: SUMMARY OF SSR IDENTIFIED</div>
          <div class="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Description</th>
                  <% if (typeof samples !== 'undefined') { %>
                  <% samples.forEach(s => { %> <th class="num"><%= s.name %></th> <% }) %>
                  <% } %>
                </tr>
              </thead>
              <tbody>
                <% if (typeof ssr_summary !== 'undefined' && typeof samples !== 'undefined') { %>
                <% ssr_summary.forEach(row => { %>
                  <tr>
                    <td><%= row.description_row %></td>
                    <% samples.forEach(s => { %>
                      <td class="num"><%= row[s.id] || '-' %></td>
                    <% }) %>
                  </tr>
                <% }) %>
                <% } %>
              </tbody>
            </table>
          </div>

          <div class="table-title">TABLE <%= tableCounter++ %>: SUMMARY OF SSR</div>
          <div class="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Unit Size</th>
                  <% if (typeof samples !== 'undefined') { %>
                  <% samples.forEach(s => { %> <th class="num"><%= s.name %></th> <% }) %>
                  <% } %>
                </tr>
              </thead>
              <tbody>
                <% if (typeof ssr_unit_distribution !== 'undefined' && typeof samples !== 'undefined') { %>
                <% ssr_unit_distribution.forEach(row => { %>
                  <tr>
                    <td><%= row.unit_size %></td>
                    <% samples.forEach(s => { %>
                      <td class="num"><%= row[s.id] || '-' %></td>
                    <% }) %>
                  </tr>
                <% }) %>
                <% } %>
              </tbody>
            </table>
          </div>

          <div style="display:flex; justify-content:center; align-items:center; font-family:var(--font-mono); font-size:12px; margin:32px 0;">
            <div style="border:1px solid var(--border-color); padding:8px 24px; border-radius:4px 0 0 4px;">|--- 150bp ---|</div>
            <div style="border:1px solid var(--border-color); border-left:none; border-right:none; background:var(--secondary-color); color:#fff; padding:8px 24px; font-weight:700;">SSR</div>
            <div style="border:1px solid var(--border-color); padding:8px 24px; border-radius:0 4px 4px 0;">|--- 150bp ---|</div>
          </div>

          <div class="table-title">TABLE <%= tableCounter++ %>: SSR DISTRIBUTION</div>
          <div class="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Description</th>
                  <% if (typeof samples !== 'undefined') { %>
                  <% samples.forEach(s => { %> <th class="num"><%= s.name %></th> <% }) %>
                  <% } %>
                </tr>
              </thead>
              <tbody>
                <% if (typeof ssr_flanking_stats !== 'undefined' && typeof samples !== 'undefined') { %>
                <% ssr_flanking_stats.forEach(row => { %>
                  <tr>
                    <td><%= row.description_row %></td>
                    <% samples.forEach(s => { %>
                      <td class="num"><%= row[s.id] || '-' %></td>
                    <% }) %>
                  </tr>
                <% }) %>
                <% } %>
              </tbody>
            </table>
          </div>
          
          <div style="margin-bottom:16px;">
            <p>Primer3 was used to design primers against these flanking sequences using the following parameters:</p>
            <div class="table-scroll" style="max-width: 400px; margin: 0;">
              <table>
                <tbody>
                  <% if (typeof primer3_params !== 'undefined') { %>
                    <tr><td>PRIMER_OPT_SIZE</td><td class="num"><%= primer3_params.opt_size %></td></tr>
                    <tr><td>PRIMER_MIN_SIZE</td><td class="num"><%= primer3_params.min_size %></td></tr>
                    <tr><td>PRIMER_MAX_SIZE</td><td class="num"><%= primer3_params.max_size %></td></tr>
                    <tr><td>PRIMER_PRODUCT_SIZE_RANGE</td><td class="num"><%= primer3_params.product_size_range %></td></tr>
                    <tr><td>PRIMER_MIN_TM</td><td class="num"><%= primer3_params.min_tm %></td></tr>
                    <tr><td>PRIMER_OPT_TM</td><td class="num"><%= primer3_params.opt_tm %></td></tr>
                    <tr><td>PRIMER_MAX_TM</td><td class="num"><%= primer3_params.max_tm %></td></tr>
                  <% } %>
                </tbody>
              </table>
            </div>
            <% if (typeof ssr_primers_designed !== 'undefined') { %>
            <p style="margin-top:16px;">The number of SSR loci for which primers were successfully designed are: 
              <%= ssr_primers_designed.map(s => s.sample + ' (' + s.count + ')').join(', ') %>.
            </p>
            <% } %>
          </div>
          <div class="inline-note"><strong>Note:</strong> Detailed SSR identification results, FASTA files (SSR in CAPITAL, flanking in lowercase), and primer sequences are in <strong class="dir">"13_SSR_Identification"</strong>.</div>

          <h3 id="section-7-7">7.7 Non-coding RNA Prediction</h3>
          <h4>Identification of tRNAs</h4>
          <p>Transfer RNA (tRNA) genes were identified using tRNAscan-SE, run in bacterial search mode with the <code>–omf</code> output-format parameter, which combines covariance-model and sequence-based scanning to detect tRNA genes with high sensitivity, including selenocysteine tRNAs and tRNA-derived pseudogenes, and to classify each detected tRNA by its decoded amino acid. A complete, appropriately diverse complement of tRNA genes is a basic requirement for accurate and efficient translation. Table <%= tableCounter %> summarizes the tRNA genes detected per sample, including tRNAs decoding the standard 20 amino acids, selenocysteine tRNAs, any possible suppressor tRNAs, tRNAs of undetermined isotype, predicted tRNA-derived pseudogenes, and the overall total. Detailed tRNA prediction results are provided in the data deliverables folder <strong class="dir">"03_tRNAs"</strong>.</p>
          
          <div class="table-title">TABLE <%= tableCounter++ %>: tRNAs STATISTICS</div>
          <div class="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Description</th>
                  <% if (typeof samples !== 'undefined') { %>
                  <% samples.forEach(s => { %> <th class="num"><%= s.name %></th> <% }) %>
                  <% } %>
                </tr>
              </thead>
              <tbody>
                <% 
                   const trnaFields = [
                     { key: 'standard_20aa', label: 'tRNAs decoding Standard 20 AA' },
                     { key: 'selenocysteine', label: 'Selenocysteine tRNAs (TCA)' },
                     { key: 'suppressor', label: 'Possible suppressor tRNAs (CTA, TTA, TCA)' },
                     { key: 'undetermined', label: 'tRNAs with undetermined/unknown isotypes' },
                     { key: 'pseudogenes', label: 'Predicted pseudogenes' },
                     { key: 'total', label: 'Total tRNAs' }
                   ];
                %>
                <% if (typeof trna_stats !== 'undefined' && typeof samples !== 'undefined') { %>
                <% trnaFields.forEach(field => { %>
                  <tr>
                    <td><%= field.label %></td>
                    <% samples.forEach(s => { 
                         const stat = trna_stats.find(t => t.sample === s.name);
                    %>
                    <td class="num"><%= stat ? stat[field.key] : '-' %></td>
                    <% }) %>
                  </tr>
                <% }) %>
                <% } %>
              </tbody>
            </table>
          </div>
          <div class="inline-note"><strong>Note:</strong> Detailed tRNA prediction results are provided in <strong class="dir">"03_tRNAs"</strong>.</div>

          <h4>Identification of rRNAs</h4>
          <p>Ribosomal RNA (rRNA) genes were predicted using the Barrnap software package, run in bacterial mode, which identifies rRNA genes by homology to curated reference rRNA sequence models. Table <%= tableCounter %> reports the number of 18S, 28S, 5S, and 5.8S rRNA genes identified per sample, along with the total. Detailed rRNA prediction results are provided in the data deliverables folder <strong class="dir">"04_rRNAs"</strong>.</p>
          
          <div class="table-title">TABLE <%= tableCounter++ %>: rRNAs IDENTIFICATION</div>
          <div class="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Description</th>
                  <% if (typeof samples !== 'undefined') { %>
                  <% samples.forEach(s => { %> <th class="num"><%= s.name %></th> <% }) %>
                  <% } %>
                </tr>
              </thead>
              <tbody>
                <% 
                   const rrnaFields = [
                     { key: 's18', label: '18S_rRNA' },
                     { key: 's28', label: '28S_rRNA' },
                     { key: 's5', label: '5S_rRNA' },
                     { key: 's5_8', label: '5.8S_rRNA' },
                     { key: 'total', label: 'Total' }
                   ];
                %>
                <% if (typeof rrna_stats !== 'undefined' && typeof samples !== 'undefined') { %>
                <% rrnaFields.forEach(field => { %>
                  <tr>
                    <td><%= field.label %></td>
                    <% samples.forEach(s => { 
                         const stat = rrna_stats.find(r => r.sample === s.name);
                    %>
                    <td class="num"><%= stat ? stat[field.key] : '-' %></td>
                    <% }) %>
                  </tr>
                <% }) %>
                <% } %>
              </tbody>
            </table>
          </div>
          <div class="inline-note"><strong>Note:</strong> Detailed rRNA prediction results are provided in <strong class="dir">"04_rRNAs"</strong>.</div>

          <h3 id="section-7-8">7.8 Coding Gene Prediction</h3>
          <p>The assembled scaffolds from each sample were subjected to coding gene prediction using AUGUSTUS. Because Augustus is a eukaryotic gene-prediction tool, it was run using the <strong><%= typeof gene_prediction_model !== 'undefined' ? gene_prediction_model : '' %></strong> trained gene model, selected as the closest well-characterized reference available for the organism under study. Table <%= tableCounter %> reports, per sample, the total number of predicted coding genes, the total and average predicted gene length, and the maximum gene length observed. Predicted gene FASTA sequences (CDS, coding, and protein) are provided in the data deliverables folder <strong class="dir">"05_Gene_Sequences"</strong>, and the accompanying gene length distribution table and per-sample bar charts summarize how predicted gene lengths are distributed across size bins.</p>
          
          <div class="table-title">TABLE <%= tableCounter++ %>: GENE STATS</div>
          <div class="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Description</th>
                  <% if (typeof samples !== 'undefined') { %>
                  <% samples.forEach(s => { %> <th class="num"><%= s.name %></th> <% }) %>
                  <% } %>
                </tr>
              </thead>
              <tbody>
                <% 
                   const geneFields = [
                     { key: 'total_genes', label: 'Total no. of genes' },
                     { key: 'total_length_bp', label: 'Total gene length in bp' },
                     { key: 'avg_len', label: 'Average gene length in bp' },
                     { key: 'max_len', label: 'Maximum gene length in bp' }
                   ];
                %>
                <% if (typeof gene_stats !== 'undefined' && typeof samples !== 'undefined') { %>
                <% geneFields.forEach(field => { %>
                  <tr>
                    <td><%= field.label %></td>
                    <% samples.forEach(s => { 
                         const stat = gene_stats.find(g => g.sample === s.name);
                    %>
                    <td class="num"><%= stat ? stat[field.key] : '-' %></td>
                    <% }) %>
                  </tr>
                <% }) %>
                <% } %>
              </tbody>
            </table>
          </div>
          <div class="inline-note"><strong>Note:</strong> Predicted gene FASTA sequences are provided in <strong class="dir">"05_Gene_Sequences"</strong>.</div>

          <div class="table-title">TABLE <%= tableCounter++ %>: GENE LENGTH DISTRIBUTION</div>
          <div class="table-scroll no-print-hide">
            <table>
              <thead>
                <tr>
                  <th>Gene Length Range (bp)</th>
                  <% if (typeof samples !== 'undefined') { %>
                  <% samples.forEach(s => { %> <th class="num"><%= s.name %></th> <% }) %>
                  <% } %>
                </tr>
              </thead>
              <tbody>
                <% if (typeof gene_length_distribution !== 'undefined' && typeof samples !== 'undefined') { %>
                <% gene_length_distribution.forEach(row => { %>
                  <tr>
                    <td><%= row.bucket_label %></td>
                    <% samples.forEach(s => { %>
                      <td class="num"><%= row[s.id] || 0 %></td>
                    <% }) %>
                  </tr>
                <% }) %>
                <% } %>
              </tbody>
            </table>
          </div>

          <% if (typeof samples !== 'undefined') { %>
          <% samples.forEach(s => { %>
            <div class="figure-block">
              <h4>Gene length distribution of <%= s.name %></h4>
              <div style="height: 350px; width: 100%; max-width: 800px; margin: 0 auto;">
                <canvas id="chart-gene-<%= s.id %>"></canvas>
              </div>
              <div class="caption">Figure <%= figCounter++ %>: Gene length distribution of <%= s.name %>.</div>
            </div>
            <script>
              document.addEventListener('DOMContentLoaded', function() {
                const ctx = document.getElementById('chart-gene-<%= s.id %>');
                if(!ctx) return;
                <% if (typeof gene_length_distribution !== 'undefined') { %>
                const data = <%- JSON.stringify(gene_length_distribution) %>;
                const labels = data.map(d => d.bucket_label);
                const values = data.map(d => d['<%= s.id %>'] || 0);
                new Chart(ctx, {
                  type: 'bar',
                  data: {
                    labels: labels,
                    datasets: [{
                      label: 'Genes',
                      data: values,
                      backgroundColor: '#E06D1B'
                    }]
                  },
                  options: {
                    indexAxis: 'y',
                    responsive: true,
                    maintainAspectRatio: false,
                    scales: { x: { beginAtZero: true } },
                    plugins: { legend: { display: false } }
                  }
                });
                <% } %>
              });
            </script>
          <% }) %>
          <% } %>

          <h4>BLAST vs NR</h4>
          <p>Predicted protein sequences from each sample were queried against the NCBI non-redundant (NR) protein database using BLASTP, applying an e-value threshold of <strong><%= typeof blast_nr_evalue !== 'undefined' ? blast_nr_evalue : '1e-5' %></strong> to retain only statistically significant hits. Table <%= tableCounter %> reports, per sample, the total number of predicted proteins searched, the number returning at least one significant hit, and the number with no hit. Aggregating the top BLAST hit for every annotated gene produces a top-hit species distribution, summarized in the accompanying figures for each sample; a distribution concentrated on the expected organism (or its closest relatives) supports the integrity of the assembly and gene predictions, while an unexpected or broadly scattered distribution can flag possible contamination or mis-assembly. Complete NR annotation output is provided in the data deliverables folder <strong class="dir">"06_Gene_Annotation_NR"</strong>.</p>
          
          <div class="table-title">TABLE <%= tableCounter++ %>: BLAST STATISTICS AGAINST NR DATABASE</div>
          <div class="table-scroll">
            <table>
              <thead>
                <tr><th>Sample Name</th><th class="num">Total Protein</th><th class="num">No. of Proteins with Hits</th><th class="num">No. of Proteins with No Hits</th></tr>
              </thead>
              <tbody>
                <% if (typeof blast_nr_stats !== 'undefined') { %>
                <% blast_nr_stats.forEach(row => { %>
                  <tr>
                    <td><%= row.sample %></td>
                    <td class="num"><%= row.total_protein %></td>
                    <td class="num"><%= row.with_hits %></td>
                    <td class="num"><%= row.no_hits %></td>
                  </tr>
                <% }) %>
                <% } %>
              </tbody>
            </table>
          </div>
          <div class="inline-note"><strong>Note:</strong> Output is provided in <strong class="dir">"06_Gene_Annotation_NR"</strong>.</div>

          <% if (typeof blast_nr_species_image_srcs !== 'undefined') { %>
          <% blast_nr_species_image_srcs.forEach(img => { 
               let topSp = '';
               if (typeof blast_nr_top_species !== 'undefined') {
                 const spObj = blast_nr_top_species.find(x => x.sample === img.sample);
                 if (spObj && spObj.top_species.length) {
                   topSp = "The dominant top-hit species for " + img.sample + " was " + spObj.top_species.join(' and ') + ".";
                 }
               }
          %>
            <div class="figure-block">
              <% if (topSp) { %><p><%= topSp %></p><% } %>
              <img src="<%= img.image_src %>" class="figure-img max-700" alt="Species Distribution <%= img.sample %>">
              <div class="caption">Figure <%= figCounter++ %>: Top-hit species distribution of <%= img.sample %>.</div>
            </div>
          <% }) %>
          <% } %>

          <h4>BLAST vs Pfam / Uniprot / KOG</h4>
          <p>To complement NR annotation with domain-level and orthology-based functional context, predicted proteins were additionally searched, using BLASTP at the same e-value threshold, against the Pfam domain database, the manually curated UniProt/Swiss-Prot database, and the KOG (eukaryotic Orthologous Groups) database. Querying multiple, independently curated databases increases confidence in functional assignments and captures complementary facets of gene function: Pfam identifies conserved protein domains and structural/functional motifs, UniProt provides high-quality, experimentally supported functional annotation, and KOG assigns genes to broad, evolutionarily conserved eukaryotic functional categories spanning information storage and processing, cellular processes and signaling, and metabolism. Per-sample statistics for all three databases are reported in Tables <%= tableCounter %>–<%= tableCounter+2 %>, and the accompanying KOG functional classification figures summarize, per sample, the number of genes assigned to each KOG functional category, giving an at-a-glance functional profile of the genome. The Top-10 Pfam domains tables list the most frequently observed Pfam domains per sample together with their hit counts, highlighting the dominant functional/structural themes present in the predicted proteome. Output from these searches is provided in the data deliverables folders <strong class="dir">"07_Gene_Annotation_Uniprot"</strong>, <strong class="dir">"08_Gene_Annotation_Pfam"</strong>, and <strong class="dir">"09_Gene_Annotation_KOG"</strong>.</p>
          
          <% if (typeof samples !== 'undefined') { %>
          <% samples.forEach((s, idx) => { %>
            <div class="table-title">TABLE <%= tableCounter++ %>: BLAST STATISTICS AGAINST PFAM, UNIPROT AND KOG DATABASE FOR <%= s.name.toUpperCase() %></div>
            <div class="table-scroll">
              <table>
                <thead>
                  <tr><th>Database</th><th class="num">Total Proteins</th><th class="num">No. of Proteins with Hits</th><th class="num">No. of Proteins with No Hits</th></tr>
                </thead>
                <tbody>
                  <% 
                     const sampleObj = locals['blast_other_stats_' + s.id] || locals['blast_other_stats_' + s.name];
                     if (sampleObj) {
                       sampleObj.forEach(row => {
                  %>
                    <tr>
                      <td><%= row.database %></td>
                      <td class="num"><%= row.total_protein %></td>
                      <td class="num"><%= row.with_hits %></td>
                      <td class="num"><%= row.no_hits %></td>
                    </tr>
                  <%     });
                     } else { %>
                    <tr><td colspan="4" style="text-align:center;">Data not found for <%= s.name %></td></tr>
                  <% } %>
                </tbody>
              </table>
            </div>
          <% }) %>
          <% } %>

          <div class="inline-note"><strong>Note:</strong> Output from these searches is provided in <strong class="dir">"07_Gene_Annotation_Uniprot"</strong>, <strong class="dir">"08_Gene_Annotation_Pfam"</strong>, and <strong class="dir">"09_Gene_Annotation_KOG"</strong>.</div>

          <% if (typeof kog_image_srcs !== 'undefined') { %>
          <% kog_image_srcs.forEach(img => { %>
            <div class="figure-block">
              <img src="<%= img.image_src %>" class="figure-img max-700" alt="KOG Classification <%= img.sample %>">
              <div class="caption">Figure <%= figCounter++ %>: KOG functional classification of <%= img.sample %>.</div>
            </div>
          <% }) %>
          <% } %>

          <h4>Top-10 Pfam Domains</h4>
          <div class="grid-2">
          <% if (typeof samples !== 'undefined') { %>
          <% samples.forEach((s) => { %>
            <div class="table-scroll" style="margin:0;">
              <div class="table-title">Top 10 Pfam Domains for <%= s.name %></div>
              <table>
                <thead>
                  <tr><th>Pfam Domain</th><th class="num">Count</th></tr>
                </thead>
                <tbody>
                  <% 
                     const pfamObj = locals['pfam_' + s.id] || locals['pfam_' + s.name];
                     if (pfamObj) {
                       pfamObj.slice(0, 10).forEach(row => {
                  %>
                    <tr><td><%= row.pfam_domain %></td><td class="num"><%= row.count %></td></tr>
                  <%     });
                     } else { %>
                    <tr><td colspan="2" style="text-align:center;">Data not found</td></tr>
                  <% } %>
                </tbody>
              </table>
            </div>
          <% }) %>
          <% } %>
          </div>

          <h3 id="section-7-9">7.9 GO Sequence Distribution</h3>
          <p>Gene Ontology (GO) annotation was obtained for NR-annotated proteins using Blast2GO, which maps BLAST hit information onto the GO term hierarchy to assign functionally informative terms to each gene. GO sequence distribution specifies, for each of the three independent GO domains — Biological Process (BP), Cellular Component (CC), and Molecular Function (MF) — the annotated functional groups to which genes with similar functions are assigned; a single gene may carry more than one GO term across these categories. Table <%= tableCounter %> summarizes, per sample, the number of sequences successfully assigned at least one GO term, along with counts broken down across the BP, CC, and MF domains. The accompanying GO Level-2 distribution figures present the second-level GO categories represented in each sample's annotation set, offering a broad functional snapshot of the genome and supporting comparative functional characterization across samples. The full list of genes annotated in each GO category is provided in the data deliverables folder <strong class="dir">"10_Gene_ontology_for_NR"</strong>.</p>
          
          <div class="table-title">TABLE <%= tableCounter++ %>: GO CLASSIFICATION FOR THE SAMPLE</div>
          <div class="table-scroll">
            <table>
              <thead>
                <tr><th>Sample</th><th class="num"># seq with GO</th><th class="num">BP</th><th class="num">CC</th><th class="num">MF</th></tr>
              </thead>
              <tbody>
                <% if (typeof go_classification !== 'undefined') { %>
                <% go_classification.forEach(row => { %>
                  <tr>
                    <td><%= row.sample %></td>
                    <td class="num"><%= row.seq_with_go %></td>
                    <td class="num"><%= row.bp %></td>
                    <td class="num"><%= row.cc %></td>
                    <td class="num"><%= row.mf %></td>
                  </tr>
                <% }) %>
                <% } %>
              </tbody>
            </table>
          </div>

          <% if (typeof go_image_srcs !== 'undefined') { %>
          <% go_image_srcs.forEach(img => { %>
            <div class="figure-block">
              <img src="<%= img.image_src %>" class="figure-img max-700" alt="GO Distribution <%= img.sample %>">
              <div class="caption">Figure <%= figCounter++ %>: GO distribution at level 2 of <%= img.sample %>.</div>
            </div>
          <% }) %>
          <% } %>
          <div class="inline-note"><strong>Note:</strong> The full list of genes annotated is provided in <strong class="dir">"10_Gene_ontology_for_NR"</strong>.</div>

          <h3 id="section-7-10">7.10 Pathway Analysis</h3>
          <p>Pathway analysis, ortholog assignment, and mapping of predicted genes to biological pathways were performed using the KEGG Automatic Annotation Server (KAAS). All predicted gene sequences from each sample were compared against the KEGG reference gene sets using BLASTP, applying the KAAS webserver's default bit-score threshold of <strong><%= typeof kaas_params !== 'undefined' ? kaas_params.bitscore_threshold : '60' %></strong>. The mapped proteins represent metabolic pathways for major biomolecule classes — carbohydrates, lipids, nucleotides, amino acids, glycans, cofactors, vitamins, terpenoids, and polyketides, among others — as well as genes involved in genetic information processing, environmental information processing, and cellular processes. Table <%= tableCounter %> presents this mapping as a hierarchy of KEGG Level 1 categories and their constituent Level 2 sub-categories, together with the number of genes assigned to each, per sample. The representative pathway figure illustrates one such mapped pathway in detail, with genes identified in the sample's genome highlighted directly on the standard KEGG pathway diagram. Detail of the genes falling within each particular pathway, along with the full set of pathway images, is provided in the data deliverables folder <strong class="dir">"11_Gene_Pathways"</strong>.</p>
          
          <div class="inline-note"><strong>Note:</strong> Non-specific-organism KEGG pathway hits are obtained in the pathway results as a consequence of the lenient bit-score threshold (bit score: <%= typeof kaas_params !== 'undefined' ? kaas_params.bitscore_threshold : '60' %>) applied by the KAAS webserver; pathway assignments should therefore be treated as putative and are best used for broad functional context rather than as definitive, organism-specific evidence of a particular metabolic capability.</div>
          <div class="inline-note"><strong>Note:</strong> Pathway statistics and the related KEGG pathway images are provided in the data deliverables folder <strong class="dir">"11_Gene_Pathways/kegg_pathway_images"</strong>.</div>

          <div class="table-title">TABLE <%= tableCounter++ %>: PATHWAY DISTRIBUTION</div>
          <div class="table-scroll">
            <table style="min-width: <%= typeof samples !== 'undefined' ? (480 + samples.length * 80) : 600 %>px">
              <thead>
                <tr>
                  <th>Level 1 Category</th>
                  <th>Level 2 Category</th>
                  <% if (typeof samples !== 'undefined') { %>
                  <% samples.forEach(s => { %> <th class="num"><%= s.name %></th> <% }) %>
                  <% } %>
                </tr>
              </thead>
              <tbody>
                <% if (typeof pathway_distribution !== 'undefined') { %>
                <% 
                   let currentL1 = "";
                   pathway_distribution.forEach(row => { 
                     let showL1 = row.level1 !== currentL1;
                     if (showL1) currentL1 = row.level1;
                %>
                  <tr>
                    <td><%= showL1 ? row.level1 : '' %></td>
                    <td><%= row.level2 %></td>
                    <% if (typeof samples !== 'undefined') { %>
                    <% samples.forEach(s => { %>
                      <td class="num"><%= row[s.id] || 0 %></td>
                    <% }) %>
                    <% } %>
                  </tr>
                <% }) %>
                <% } %>
              </tbody>
            </table>
          </div>

          <% if (typeof pathway_image_src !== 'undefined' && pathway_image_src) { %>
            <div class="figure-block">
              <img src="<%= pathway_image_src %>" class="figure-img max-700" alt="KEGG Pathway">
              <div class="caption">Figure <%= figCounter++ %>: Representative <%= typeof pathway_representative_name !== 'undefined' ? pathway_representative_name : 'Metabolic' %> pathway for the sample. Purple color entry has been assigned to at least one gene entry whereas a pink color entry corresponds to an ortholog table entry, which corresponds to a gene that is a part of a functional unit on the pathway.</div>
            </div>
          <% } %>

          <h3 id="section-7-11">7.11 Comparative Analysis</h3>
          <p>To assess the degree of consistency and complementarity across the functional annotation databases used in this analysis (NR, Pfam, UniProt, and KOG), a Venn diagram was generated per sample summarizing the overlap in gene annotation coverage across the four database searches. Genes falling within the shared, central region of the diagram received a consistent functional signal across multiple independent databases, lending higher confidence to their assigned function; genes unique to a single database's annotated set typically reflect either database-specific detection sensitivity or genes whose functional signal is only captured by that database's particular reference content. Reviewing this overlap supports a more complete picture of overall functional annotation coverage and highlights which portion of the predicted gene set carries the strongest multi-database functional support. Venn diagram output and the underlying comparative annotation data are provided in the data deliverables folder <strong class="dir">"12_Comparative_Annotations"</strong>.</p>
          
          <div class="grid-2">
          <% if (typeof venn_image_srcs !== 'undefined') { %>
          <% venn_image_srcs.forEach(img => { %>
            <div class="grid-item">
              <img src="<%= img.image_src %>" alt="Venn Diagram <%= img.sample %>">
              <div class="caption">Figure <%= figCounter++ %>: Venn diagram for <%= img.sample %> gene annotation.</div>
            </div>
          <% }) %>
          <% } %>
          </div>
          <div class="inline-note"><strong>Note:</strong> Venn diagram output is provided in <strong class="dir">"12_Comparative_Annotations"</strong>.</div>

          <h3 id="section-7-12">7.12 AMR (Anti-Microbial Resistance) Gene Identification Analysis</h3>
          <p>Antimicrobial resistance (AMR) and virulence gene content was screened using ABRicate, a bioinformatics tool designed for rapid, efficient screening of nucleotide sequences — such as assembled genomes or metagenomic datasets — against curated databases of AMR genes, virulence factors, plasmids, and other genetic elements. For this analysis, de novo assembled scaffolds for each sample were used as input and screened against the following databases: <strong><%= typeof abricate_databases !== 'undefined' ? abricate_databases.join(', ') : '' %></strong>. By default, ABRicate reports a hit only where a query sequence meets or exceeds a minimum DNA identity of <strong><%= typeof abricate_identity_threshold !== 'undefined' ? abricate_identity_threshold : '80' %>%</strong> and a minimum DNA coverage of <strong><%= typeof abricate_coverage_threshold !== 'undefined' ? abricate_coverage_threshold : '80' %>%</strong> relative to the reference gene — a threshold intended to balance sensitivity with confidence in the gene-level match.
          
          <% 
             let hasHits = false;
             if (typeof abricate_results !== 'undefined' && abricate_results.length > 0) {
               abricate_results.forEach(r => {
                 Object.keys(r).forEach(k => {
                   if (k !== 'sample' && r[k] > 0) hasHits = true;
                 });
               });
             }
          %>
          <% if (!hasHits) { %>
            Result statistics obtained for all screened databases are summarized below; no hits were obtained against any of the databases for any sample, and empty result files were therefore generated for each database.</p>
            <div class="inline-note"><strong>Note:</strong> No significant matches were found against the screened databases.</div>
          <% } else { %>
            Table <%= tableCounter %> summarizes, per sample and per database, the number of genes detected meeting this criterion; a non-zero count in a given database column indicates that the corresponding resistance or virulence determinant(s) were identified in that sample's assembly and warrants closer inspection of the underlying per-hit report (gene identity, coverage, and flanking context) for further interpretation.</p>
            
            <div class="table-title">TABLE <%= tableCounter++ %>: AMR GENE SCREENING RESULTS</div>
            <div class="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Sample Name</th>
                    <% if (typeof abricate_databases !== 'undefined') { %>
                    <% abricate_databases.forEach(db => { %> <th><%= db %></th> <% }) %>
                    <% } %>
                  </tr>
                </thead>
                <tbody>
                  <% if (typeof abricate_results !== 'undefined') { %>
                  <% abricate_results.forEach(row => { %>
                    <tr>
                      <td><%= row.sample %></td>
                      <% if (typeof abricate_databases !== 'undefined') { %>
                      <% abricate_databases.forEach(db => { %>
                        <td class="num"><%= row[db] || 0 %></td>
                      <% }) %>
                      <% } %>
                    </tr>
                  <% }) %>
                  <% } %>
                </tbody>
              </table>
            </div>
          <% } %>
        </div>
      </section>

      <!-- Section 8 -->
      <section id="section-8" class="section-card">
        <div class="section-header">
          <h2><span class="section-number">8.</span> Deliverables</h2>
          <span class="date-badge">Date: <%= typeof report_date !== 'undefined' ? report_date : '' %></span>
        </div>
        <div class="section-header-accent"></div>
        <div class="section-body">
          <p>The analyzed data results are supplied in digital format, organized in a structured deliverables folder as outlined below.</p>
          
          <div class="deliverables-card">
            <div class="deliverables-top">
              <div class="dot red"></div>
              <div class="dot yel"></div>
              <div class="dot grn"></div>
              <div class="deliverables-title"><%= typeof project_id !== 'undefined' ? project_id : 'Project_Data' %></div>
            </div>
            <% if (typeof deliverables_tree !== 'undefined') { %>
              <div class="deliverables-pre">
                <%- Array.isArray(deliverables_tree) ? 
                      deliverables_tree.map(item => {
                        let str = item.name;
                        if (item.type === 'directory') str = '<strong class="dir" style="color:var(--secondary-color);">' + str + '</strong>';
                        return item.prefix + str;
                      }).join('<br>') : 
                      deliverables_tree %>
              </div>
            <% } %>
          </div>
        </div>
      </section>

    </main>
  </div>
  <script>${js}</script>
</body>
</html>`;

fs.writeFileSync('templates/report_wgs_new.ejs', ejsPart1 + ejsPart2);
console.log('Template generated successfully!');
