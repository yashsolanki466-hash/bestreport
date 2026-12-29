const fs = require('fs');

const css = `
  :root {
    --primary-color: #0F2547;
    --secondary-color: #E06D1B;
    --primary-soft: #FDEEE2;
    --bg-color: #F5F6F8;
    --card-bg: #FFFFFF;
    --border-color: #E5E7EB;
    --text-body: #374151;
    --text-muted: #6B7280;
    --busco-complete: #3FA9F5;
    --busco-duplicated: #1B6FB5;
    --busco-fragmented: #F2D544;
    --busco-missing: #E5484D;
    --radius-sm: 4px;
    --radius-md: 8px;
    --font-sans: 'Inter', 'Outfit', -apple-system, sans-serif;
    --font-mono: 'JetBrains Mono', 'Roboto Mono', SFMono-Regular, monospace;
  }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    font-family: var(--font-sans);
    background-color: var(--bg-color);
    color: var(--text-body);
    font-size: 13px;
    line-height: 1.75;
  }
  h1 { font-size: 42px; font-weight: 700; color: var(--primary-color); line-height: 1.25; }
  h2 { font-size: 18px; font-weight: 700; text-transform: uppercase; color: var(--primary-color); }
  h3 { font-size: 15px; font-weight: 600; color: var(--primary-color); margin: 24px 0 16px; }
  h4 { font-size: 13.5px; font-weight: 600; color: var(--secondary-color); margin: 20px 0 12px; }
  p { margin-bottom: 16px; }
  strong.dir { font-family: var(--font-mono); font-weight: 600; color: var(--text-body); }
  strong { font-weight: 600; }
  
  /* Layout */
  .layout { display: flex; min-height: 100vh; }
  
  /* Cover */
  .cover-page {
    min-height: 100vh;
    display: flex;
    flex-direction: column;
    background: #fff;
    position: relative;
    z-index: 1000;
  }
  .cover-logos { display: flex; justify-content: space-between; align-items: center; padding: 24px 48px; }
  .cover-logos img { max-height: 56px; }
  .report-badge {
    display: inline-block;
    font-size: 14px;
    font-weight: 700;
    letter-spacing: 2px;
    text-transform: uppercase;
    color: var(--primary-color);
    border: 1.5px solid var(--secondary-color);
    border-radius: 999px;
    padding: 6px 20px;
    margin: 48px auto 24px;
  }
  .title-block { text-align: center; }
  .subtitle { font-size: 20px; font-weight: 500; color: var(--secondary-color); margin-top: 8px; }
  .project-id-block { text-align: center; font-size: 18px; font-weight: 700; font-family: var(--font-mono); color: var(--secondary-color); margin: 32px 0; }
  .submit-block { display: flex; justify-content: center; gap: 64px; text-align: center; margin-top: 48px; }
  .submit-col { display: flex; flex-direction: column; font-size: 13px; color: #374151; }
  .submit-col strong { font-size: 14px; font-weight: 700; color: #111827; margin-bottom: 8px; }
  .submit-col a { color: var(--secondary-color); text-decoration: none; }
  .cover-footer {
    position: absolute; bottom: 0; width: 100%;
    background: var(--primary-color); color: #fff; font-size: 11px;
    padding: 10px 48px; display: flex; justify-content: space-between;
  }
  
  /* Sidebar */
  .sidebar {
    position: fixed; top: 0; left: 0; height: 100vh; width: 280px;
    background: #fff; border-right: 1px solid var(--border-color);
    overflow-y: auto; z-index: 900;
    transition: transform 0.3s ease;
  }
  .sidebar-logo { padding: 24px; }
  .sidebar-logo img { max-height: 40px; }
  .nav-list { list-style: none; padding: 0 16px 24px; }
  .nav-item { margin-bottom: 4px; }
  .nav-link {
    display: block; padding: 8px 12px; font-size: 13px;
    color: var(--text-body); text-decoration: none; border-radius: var(--radius-sm);
  }
  .nav-link:hover { background: #F3F4F6; }
  .nav-link.active {
    background: #F3F4F6; color: var(--primary-color); font-weight: 600;
    border-left: 3px solid var(--secondary-color);
  }
  .nav-children { list-style: none; padding-left: 16px; display: none; }
  .nav-item.expanded .nav-children { display: block; }
  .nav-item.has-children > .nav-link::after {
    content: "▼"; float: right; font-size: 10px; transition: transform 0.2s;
  }
  .nav-item.has-children.expanded > .nav-link::after { transform: rotate(180deg); }
  
  /* Main Content */
  .main-content { margin-left: 280px; flex: 1; max-width: 960px; padding: 40px; margin: 0 auto; margin-left: max(280px, calc(50% - 480px)); }
  .section-card {
    background: var(--card-bg); padding: 32px 40px; margin-bottom: 32px;
    border-radius: var(--radius-md); box-shadow: 0 1px 3px rgba(0,0,0,0.06);
  }
  .section-header { display: flex; justify-content: space-between; align-items: baseline; }
  .date-badge { font-size: 12px; color: var(--text-muted); font-family: var(--font-mono); }
  .section-header-accent { height: 3px; width: 56px; background: var(--secondary-color); border-radius: 2px; margin: 8px 0 20px; }
  
  /* Tables */
  .table-scroll { overflow-x: auto; margin: 20px 0; }
  table { width: 100%; min-width: 480px; border-collapse: collapse; }
  th { background: var(--primary-color); color: #fff; text-transform: uppercase; font-size: 11px; letter-spacing: 0.06em; font-weight: 600; padding: 10px 12px; text-align: left; }
  td { padding: 10px 12px; font-size: 12.5px; border-bottom: 1px solid var(--border-color); }
  tr:nth-child(even) td { background: #F9FAFB; }
  tr:hover td { background: #F3F4F6; }
  td.num { text-align: right; font-family: var(--font-mono); }
  th.num { text-align: right; }
  .table-title { font-variant: small-caps; font-size: 11px; font-weight: 700; letter-spacing: 0.04em; color: var(--secondary-color); margin-bottom: 6px; }
  .pill { display: inline-block; background: var(--secondary-color); color: #fff; font-family: var(--font-mono); font-size: 11px; padding: 2px 8px; border-radius: 999px; }
  .pill-success { background: #22C55E; color: white; display: inline-block; padding: 2px 8px; border-radius: 999px; font-size: 11px; font-weight: 600; }
  .pill-warning { background: #F59E0B; color: white; display: inline-block; padding: 2px 8px; border-radius: 999px; font-size: 11px; font-weight: 600; }
  
  /* Figures */
  .figure-block { margin: 24px 0; }
  .figure-img { display: block; margin: 0 auto; max-width: 100%; border: 1px solid var(--border-color); border-radius: var(--radius-md); box-shadow: 0 1px 3px rgba(0,0,0,0.06); }
  .figure-img.max-700 { max-width: 700px; }
  .caption { font-size: 12px; font-style: italic; text-align: center; color: var(--text-muted); margin-top: 8px; }
  .grid-2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 24px; margin: 24px 0; }
  .grid-item { border: 1px solid var(--border-color); padding: 16px; border-radius: var(--radius-md); text-align: center; }
  .grid-item img { max-width: 100%; border-radius: var(--radius-sm); margin-bottom: 12px; }
  .grid-item-label { font-size: 13px; font-weight: 600; }
  
  /* Notes */
  .inline-note { border-left: 3px solid var(--secondary-color); background: #F8FAFC; font-style: italic; padding: 12px 16px; border-radius: 0 var(--radius-sm) var(--radius-sm) 0; font-size: 12.5px; margin: 16px 0; }
  .inference-block { background: var(--primary-soft); border-radius: var(--radius-md); padding: 20px 24px; margin: 16px 0; }
  .inference-block ul { padding-left: 20px; }
  .inference-block li { margin-bottom: 8px; }
  
  /* Deliverables */
  .deliverables-card { background: #1E293B; border-radius: var(--radius-md); overflow: hidden; margin: 20px 0; }
  .deliverables-top { background: #0F172A; padding: 10px 16px; display: flex; align-items: center; gap: 8px; }
  .dot { width: 10px; height: 10px; border-radius: 50%; }
  .dot.red { background: #EF4444; } .dot.yel { background: #F59E0B; } .dot.grn { background: #22C55E; }
  .deliverables-title { color: #94A3B8; font-family: var(--font-mono); font-size: 12px; margin-left: 8px; }
  .deliverables-pre { font-family: var(--font-mono); font-size: 12.5px; color: #E2E8F0; padding: 20px 24px; line-height: 1.6; overflow-x: auto; }
  
  /* Scroll Progress */
  #scroll-progress { position: fixed; top: 0; left: 0; height: 4px; background: var(--secondary-color); z-index: 999; width: 0%; display: none; }
  
  /* Print Rules */
  @media print {
    .sidebar, #scroll-progress, .hamburger-btn { display: none !important; }
    .main-content { margin-left: 0 !important; max-width: 100% !important; padding: 0 !important; }
    .cover-page { page-break-after: always; }
    .section-card { page-break-before: always; padding: 24px 0; border: none; box-shadow: none; margin-bottom: 0; }
    .deliverables-card, .deliverables-top, .deliverables-pre, .pill { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    canvas { display: none !important; }
    .no-print-hide { display: block !important; }
    .table-scroll { overflow-x: visible; }
  }
  .no-print-hide { display: none; }
`;

const js = `
  // Sidebar Accordion and Scrollspy
  document.addEventListener('DOMContentLoaded', () => {
    // Scroll progress
    window.addEventListener('scroll', () => {
      const cover = document.getElementById('cover-page');
      const progress = document.getElementById('scroll-progress');
      if (cover && progress) {
        if (window.scrollY > cover.offsetHeight) {
          progress.style.display = 'block';
          const height = document.documentElement.scrollHeight - document.documentElement.clientHeight - cover.offsetHeight;
          const scrolled = (window.scrollY - cover.offsetHeight) / height;
          progress.style.width = (scrolled * 100) + '%';
        } else {
          progress.style.display = 'none';
        }
      }
    });

    // Accordion
    document.querySelectorAll('.nav-item.has-children > .nav-link').forEach(link => {
      link.addEventListener('click', (e) => {
        const item = link.parentElement;
        item.classList.toggle('expanded');
      });
    });

    // Scrollspy
    const sections = document.querySelectorAll('.section-card[id]');
    const navLinks = document.querySelectorAll('.nav-link');
    
    const observer = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          navLinks.forEach(link => {
            link.classList.remove('active');
            if (link.getAttribute('href') === '#' + entry.target.id) {
              link.classList.add('active');
              // Expand parent if needed
              let parent = link.closest('.nav-children');
              if (parent) parent.parentElement.classList.add('expanded');
            }
          });
        }
      });
    }, { rootMargin: '-20% 0px -60% 0px' });
    
    sections.forEach(sec => observer.observe(sec));
  });
`;

let ejsPart1 = `
<% 
  let figCounter = 1; 
  let tableCounter = 1; 
  if (typeof samples !== 'undefined' && Array.isArray(samples)) {
    samples = samples.map(s => (typeof s === 'string') ? { id: s, name: s } : s);
  }
%>
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>WGS Final Report - <%= project_id %></title>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;700&display=swap" rel="stylesheet">
  <script src="https://cdn.jsdelivr.net/npm/chart.js"></script>
  <style>
    ${css}
  </style>
</head>
<body>
<%
  const toc = [
    { id: 'section-1', label: '1. Project Details' },
    { id: 'section-2', label: '2. Sample Details' },
    { id: 'section-3', label: '3. Methods', children: [
      { id: 'section-3-1', label: '3.1 Extraction & Quantitative Analysis' },
      { id: 'section-3-2', label: '3.2 Preparation of Library' },
      { id: 'section-3-3', label: '3.3 Library QC' },
      { id: 'section-3-4', label: '3.4 Cluster Generation & Sequencing' }
    ]},
    { id: 'section-4', label: '4. Results', children: [
      { id: 'section-4-1', label: '4.1 DNA QC (Agarose Gel)' },
      { id: 'section-4-2', label: '4.2 Qubit Quantification' }
    ]},
    { id: 'section-5', label: '5. Library QC (TapeStation)' },
    { id: 'section-6', label: '6. Wetlab Inference' },
    { id: 'section-7', label: '7. Bioinformatics Analysis', children: [
      { id: 'section-7-1', label: '7.1 Bioinformatics Workflow' },
      { id: 'section-7-2', label: '7.2 Software' },
      { id: 'section-7-3', label: '7.3 Data Statistics' },
      { id: 'section-7-4', label: '7.4 Denovo Assembly' },
      { id: 'section-7-5', label: '7.5 Assembly Completeness Check' },
      { id: 'section-7-6', label: '7.6 SSR Identification' },
      { id: 'section-7-7', label: '7.7 Non-coding RNA Prediction' },
      { id: 'section-7-8', label: '7.8 Coding Gene Prediction' },
      { id: 'section-7-9', label: '7.9 GO Sequence Distribution' },
      { id: 'section-7-10', label: '7.10 Pathway Analysis' },
      { id: 'section-7-11', label: '7.11 Comparative Analysis' },
      { id: 'section-7-12', label: '7.12 AMR Gene Identification Analysis' }
    ]},
    { id: 'section-8', label: '8. Deliverables' }
  ];
%>
  <div id="scroll-progress"></div>

  <!-- Cover Page -->
  <div class="cover-page" id="cover-page">
    <div class="cover-logos">
      <img src="<%= logo_path %>" alt="Unigenome Logo">
      <img src="<%= unipath_logo_path %>" alt="Unipath Logo">
    </div>
    
    <div class="title-block">
      <div class="report-badge">FINAL REPORT</div>
      <h1>Whole Genome Sequencing & Analysis</h1>
      <div class="subtitle">on <%= typeof platform !== 'undefined' ? platform : 'Illumina NovaSeq X Plus Platform' %></div>
      <div class="project-id-block"><%= project_id %></div>
    </div>
    
    <div class="submit-block">
      <div class="submit-col">
        <strong>Submitted to</strong>
        <span><%= typeof submitted_to !== 'undefined' && submitted_to ? submitted_to.name : (typeof client_name !== 'undefined' ? client_name : '') %></span>
        <span><%= typeof submitted_to !== 'undefined' && submitted_to ? submitted_to.org : (typeof client_org !== 'undefined' ? client_org : '') %></span>
        <span><%= typeof submitted_to !== 'undefined' && submitted_to ? submitted_to.country : (typeof client_country !== 'undefined' ? client_country : '') %></span>
      </div>
      <div class="submit-col">
        <strong>Submitted by</strong>
        <span>Unigenome</span>
        <span>A life sciences division of Unipath Specialty Laboratory Ltd.</span>
        <span>102, Sanoma Plaza, Beside JMC House,</span>
        <span>Opp. Parimal Garden, Ellisbridge,</span>
        <span>Ahmedabad - 380006, Gujarat, India</span>
        <span>Tel: +91-79-49006800</span>
        <a href="mailto:info@unigenome.com">info@unigenome.com</a>
        <a href="https://www.unigenome.com">www.unigenome.com</a>
      </div>
    </div>
    
    <div class="cover-footer">
      <span>Unigenome | Confidential — Restricted Use Only</span>
      <span><%= project_id %> | <%= typeof report_date !== 'undefined' ? report_date : '' %></span>
    </div>
  </div>

  <div class="layout">
    <!-- Sidebar -->
    <nav class="sidebar">
      <div class="sidebar-logo">
        <img src="<%= logo_path %>" alt="Unigenome Logo">
      </div>
      <ul class="nav-list">
        <% toc.forEach(item => { %>
          <li class="nav-item <%= item.children ? 'has-children expanded' : '' %>">
            <a href="#<%= item.id %>" class="nav-link"><%= item.label %></a>
            <% if (item.children) { %>
              <ul class="nav-children">
                <% item.children.forEach(child => { %>
                  <li><a href="#<%= child.id %>" class="nav-link"><%= child.label %></a></li>
                <% }) %>
              </ul>
            <% } %>
          </li>
        <% }) %>
      </ul>
    </nav>

    <!-- Main Content -->
    <main class="main-content">
      
      <!-- Section 1 -->
      <section id="section-1" class="section-card">
        <div class="section-header">
          <h2><span class="section-number">1.</span> Project Details</h2>
          <span class="date-badge">Date: <%= typeof report_date !== 'undefined' ? report_date : '' %></span>
        </div>
        <div class="section-header-accent"></div>
        <div class="section-body">
          <div class="table-scroll">
            <table>
              <tbody>
                <tr><td><strong>Service Type</strong></td><td><%= typeof project_details !== 'undefined' && project_details.service_type ? project_details.service_type : 'De novo Whole Genome Sequencing' %></td></tr>
                <tr><td><strong>Platform</strong></td><td><%= typeof project_details !== 'undefined' && project_details.platform ? project_details.platform : (typeof platform !== 'undefined' ? platform : '') %></td></tr>
                <tr><td><strong>Read Length</strong></td><td><%= typeof project_details !== 'undefined' && project_details.read_length ? project_details.read_length : (typeof read_length !== 'undefined' ? read_length : '') %></td></tr>
                <tr><td><strong>Data</strong></td><td><%= typeof project_details !== 'undefined' && project_details.data ? project_details.data : (typeof data_throughput !== 'undefined' ? data_throughput : '') %></td></tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <!-- Section 2 -->
      <section id="section-2" class="section-card">
        <div class="section-header">
          <h2><span class="section-number">2.</span> Sample Details</h2>
          <span class="date-badge">Date: <%= typeof report_date !== 'undefined' ? report_date : '' %></span>
        </div>
        <div class="section-header-accent"></div>
        <div class="section-body">
          <div class="table-scroll">
            <table>
              <tbody>
                <tr><td><strong>Type of Sample</strong></td><td><%= typeof sample_details !== 'undefined' && sample_details.sample_type ? sample_details.sample_type : (typeof sample_matrix !== 'undefined' ? sample_matrix : '') %></td></tr>
                <tr><td><strong>No. of Samples</strong></td><td><%= typeof sample_details !== 'undefined' && sample_details.no_of_samples ? sample_details.no_of_samples : (typeof sample_count !== 'undefined' ? sample_count : '') %></td></tr>
                <tr><td><strong>Sample Name(s)</strong></td><td>
                  <% 
                     let sNames = [];
                     if (typeof sample_details !== 'undefined' && sample_details.sample_names) {
                       sNames = sample_details.sample_names;
                     } else if (typeof samples !== 'undefined') {
                       sNames = samples.map(s => s.name);
                     }
                  %>
                  <%= sNames.length > 1 ? sNames.slice(0, -1).join(', ') + ' and ' + sNames[sNames.length - 1] : (sNames[0] || '') %>
                </td></tr>
                <tr><td><strong>Shipping Condition</strong></td><td><%= typeof sample_details !== 'undefined' && sample_details.shipping_condition ? sample_details.shipping_condition : (typeof shipping_condition !== 'undefined' ? shipping_condition : '') %></td></tr>
                <tr><td><strong>No. of Libraries Prepared</strong></td><td><%= typeof sample_details !== 'undefined' && sample_details.no_of_libraries ? sample_details.no_of_libraries : (typeof no_of_libraries_prepared !== 'undefined' ? no_of_libraries_prepared : '') %></td></tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <!-- Section 3 -->
      <section id="section-3" class="section-card">
        <div class="section-header">
          <h2><span class="section-number">3.</span> Methods</h2>
          <span class="date-badge">Date: <%= typeof report_date !== 'undefined' ? report_date : '' %></span>
        </div>
        <div class="section-header-accent"></div>
        <div class="section-body">
          <h3 id="section-3-1">3.1 Extraction and Quantitative Analysis of DNA</h3>
          <p>Genomic DNA extraction from <%= typeof sample_matrix !== 'undefined' && sample_matrix ? sample_matrix : 'the sample' %> was performed using the <%= typeof extraction_method !== 'undefined' && extraction_method ? extraction_method : 'CTAB' %> method. The extracted DNA was quantified using the Qubit 4.0 Fluorometer, which provides highly accurate and sensitive quantification of double-stranded DNA. The integrity and purity of the extracted DNA were assessed by running the sample on a 1.0% agarose gel.</p>

          <h3 id="section-3-2">3.2 Preparation of Library</h3>
          <p>Library preparation was performed using the Twist NGS Library Preparation Kit. Briefly, 50 ng of genomic DNA was subjected to enzymatic fragmentation, followed by end-repair and A-tailing to generate blunt-ended fragments with 3'-A overhangs. Illumina-compatible adapters with unique dual indices (UDI) were ligated to the A-tailed fragments. The ligated products were then purified and enriched via high-fidelity PCR amplification to generate the final sequencing libraries.</p>

          <h3 id="section-3-3">3.3 Quantity and Quality Check (QC) of Library on Agilent TapeStation 4150</h3>
          <p>The quality and size distribution of the final libraries were evaluated on the Agilent TapeStation 4150 system using the High Sensitivity D1000 ScreenTape, following the manufacturer's instructions. This step ensures that the libraries have the expected insert size and are free from adapter dimers.</p>

          <h3 id="section-3-4">3.4 Cluster Generation and Sequencing</h3>
          <p>The validated libraries were normalized, pooled, and loaded onto the <%= typeof platform !== 'undefined' && platform ? platform : 'Illumina NovaSeq X Plus' %> platform for cluster generation and paired-end sequencing. The sequencing run was performed using a <%= typeof read_length !== 'undefined' && read_length ? read_length : '2x150 bp' %> configuration, generating high-quality paired-end reads.</p>
        </div>
      </section>

      <!-- Section 4 -->
      <section id="section-4" class="section-card">
        <div class="section-header">
          <h2><span class="section-number">4.</span> Results</h2>
          <span class="date-badge">Date: <%= typeof report_date !== 'undefined' ? report_date : '' %></span>
        </div>
        <div class="section-header-accent"></div>
        <div class="section-body">
          <h3 id="section-4-1">4.1 DNA QC on 1.0% Agarose Gel</h3>
          <div class="figure-block" style="display:flex; gap:32px; align-items:flex-start; flex-wrap:wrap;">
            <div>
              <img src="<%= typeof gel_image_src !== 'undefined' ? gel_image_src : '' %>" class="figure-img" alt="Agarose Gel">
              <div class="caption">Figure <%= figCounter++ %>: QC on 1.0% agarose gel.</div>
            </div>
            <% if (typeof gel_lanes !== 'undefined' && Array.isArray(gel_lanes) && gel_lanes.length > 0) { %>
            <div class="table-scroll" style="margin:0;">
              <table>
                <thead><tr><th>Lane ID</th><th>Sample Name</th></tr></thead>
                <tbody>
                  <% gel_lanes.forEach(lane => { %>
                    <tr><td><%= lane.lane_id %></td><td><%= lane.sample_name %></td></tr>
                  <% }) %>
                </tbody>
              </table>
            </div>
            <% } %>
          </div>

          <h3 id="section-4-2">4.2 Quantification by Using Qubit® 4.0 Fluorometer</h3>
          <div class="table-title">TABLE <%= tableCounter++ %>: QUBIT QUANTIFICATION</div>
          <div class="table-scroll">
            <table>
              <thead>
                <tr><th>S.N.</th><th>Sample ID</th><th class="num">Concentration (ng/µl)</th><th class="num">Volume (µl)</th><th class="num">Yield (µg)</th><th>Remarks</th></tr>
              </thead>
              <tbody>
                <% if (typeof qubit_data !== 'undefined' && Array.isArray(qubit_data)) { %>
                <% qubit_data.forEach((row, i) => { %>
                  <tr>
                    <td><%= row.sn || (i+1) %></td>
                    <td><%= row.sample_id %></td>
                    <td class="num"><%= row.concentration_ng_ul %></td>
                    <td class="num"><%= row.volume_ul %></td>
                    <td class="num"><%= row.yield_ug %></td>
                    <td>
                      <% if (row.remarks.toUpperCase() === 'QC PASS') { %>
                        <span class="pill-success"><%= row.remarks %></span>
                      <% } else { %>
                        <span class="pill-warning"><%= row.remarks %></span>
                      <% } %>
                    </td>
                  </tr>
                <% }) %>
                <% } %>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <!-- Section 5 -->
      <section id="section-5" class="section-card">
        <div class="section-header">
          <h2><span class="section-number">5.</span> Quantity and Quality Check (QC) of Library on Agilent TapeStation 4150</h2>
          <span class="date-badge">Date: <%= typeof report_date !== 'undefined' ? report_date : '' %></span>
        </div>
        <div class="section-header-accent"></div>
        <div class="section-body">
          <h3>5.1 TapeStation 4150 Profiles of Library Loaded in Agilent High Sensitivity D1000ScreenTape®</h3>
          <div class="grid-2">
            <% if (typeof tapestation_images !== 'undefined') { %>
            <% tapestation_images.forEach((img, idx) => { %>
              <div class="grid-item">
                <img src="<%= img.image_src %>" alt="TapeStation Profile <%= img.sample_id %>">
                <div class="grid-item-label"><%= img.sample_id %></div>
                <div class="caption">Figure <%= figCounter++ %>: TapeStation profile for <%= img.sample_id %>.</div>
              </div>
            <% }) %>
            <% } %>
          </div>
        </div>
      </section>

      <!-- Section 6 -->
      <section id="section-6" class="section-card">
        <div class="section-header">
          <h2><span class="section-number">6.</span> Wetlab Inference</h2>
          <span class="date-badge">Date: <%= typeof report_date !== 'undefined' ? report_date : '' %></span>
        </div>
        <div class="section-header-accent"></div>
        <div class="section-body">
          <div class="inference-block">
            <ul>
              <% if (typeof conclusions !== 'undefined' && Array.isArray(conclusions)) { %>
              <% conclusions.forEach(c => { %>
                <%- c.startsWith('<li>') ? c : '<li>' + c + '</li>' %>
              <% }) %>
              <% } %>
            </ul>
          </div>
        </div>
      </section>
`;

module.exports = { ejsPart1, js };
