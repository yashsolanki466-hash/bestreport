const fs = require('fs');

const css = fs.readFileSync('templates/files/standalone_dge.ejs', 'utf-8').split('</style>')[0] + '</style>';

const html = 
<% 
  const enrichData = func_assets?.enrichment_data || [];
  const comparisons = Array.from(new Set(enrichData.map(d => d.comparison)));
%>
<!DOCTYPE html>
<html lang="en" data-theme="light">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Enrichment Explorer</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&display=swap" rel="stylesheet">
<script src="https://cdn.jsdelivr.net/npm/chart.js"></script>
 + css.split('<style>')[1] + 
  <style>
    .enr-controls { display: flex; gap: 10px; align-items: center; }
    .enr-select { padding: 6px 12px; border: 1px solid var(--line-strong); border-radius: 4px; background: var(--panel); color: var(--ink); font-family: var(--font-ui); }
    .enr-charts { display: flex; flex-direction: column; gap: 20px; padding: 20px; overflow-y: auto; height: calc(100vh - 64px); }
    .enr-card { background: var(--panel); border: 1px solid var(--line); border-radius: var(--radius); padding: 20px; box-shadow: var(--shadow); }
    .enr-table-wrapper { overflow-x: auto; margin-top: 20px; }
    .enr-table { width: 100%; border-collapse: collapse; text-align: left; font-size: 13px; }
    .enr-table th, .enr-table td { padding: 8px 12px; border-bottom: 1px solid var(--line); }
    .enr-table th { font-weight: 600; background: var(--paper); color: var(--muted); text-transform: uppercase; font-size: 11px; letter-spacing: 0.5px; }
    .enr-table tbody tr:hover { background: var(--accent-soft); }
    .enr-table-container { max-height: 400px; overflow-y: auto; }
  </style>
</head>
<body>
  <header class="dge-header">
    <div class="dge-brand">
      <img src="<%= logo_path %>" alt="Logo" class="dge-brand-logo">
      <div class="dge-brand-divider"></div>
      <div>
        <h1 class="dge-brand-title">Enrichment Explorer</h1>
        <p class="dge-brand-sub">Interactive GO & KEGG enrichment plots</p>
      </div>
    </div>
    
    <div class="dge-summary">
      <div class="enr-controls">
        <select id="comp-select" class="enr-select" onchange="renderEnrichment()">
          <% comparisons.forEach(comp => { %>
            <option value="<%= comp %>"><%= comp %></option>
          <% }); %>
        </select>
        <select id="type-select" class="enr-select" onchange="renderEnrichment()">
          <option value="GO">GO</option>
          <option value="KEGG">KEGG</option>
        </select>
        <select id="dir-select" class="enr-select" onchange="renderEnrichment()">
          <option value="Up">Up-regulated</option>
          <option value="Down">Down-regulated</option>
        </select>
      </div>
    </div>
    
    <div class="dge-actions">
      <button class="dge-theme-toggle" id="themeToggle" aria-label="Toggle theme" onclick="dgeToggleTheme()">
        <svg class="dge-icon-sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="5"></circle><line x1="12" y1="1" x2="12" y2="3"></line><line x1="12" y1="21" x2="12" y2="23"></line><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line><line x1="1" y1="12" x2="3" y2="12"></line><line x1="21" y1="12" x2="23" y2="12"></line><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line></svg>
      </button>
    </div>
  </header>
  
  <div class="enr-charts">
    <div class="enr-card">
      <div style="font-weight: 600; margin-bottom: 10px;">Enrichment Barplot</div>
      <div style="position: relative; height: 400px; width: 100%;">
        <canvas id="barplot"></canvas>
      </div>
    </div>
    <div class="enr-card">
      <div style="font-weight: 600; margin-bottom: 10px;">Enrichment Dotplot</div>
      <div style="position: relative; height: 400px; width: 100%;">
        <canvas id="dotplot"></canvas>
      </div>
    </div>
    <div class="enr-card">
      <div style="font-weight: 600; margin-bottom: 10px;">Enrichment Results Table</div>
      <div class="enr-table-wrapper enr-table-container">
        <table class="enr-table" id="results-table">
          <thead>
            <tr>
              <th>ID</th>
              <th>Description</th>
              <th>GeneRatio</th>
              <th>BgRatio</th>
              <th>pvalue</th>
              <th>p.adjust</th>
              <th>qvalue</th>
              <th>Count</th>
            </tr>
          </thead>
          <tbody></tbody>
        </table>
      </div>
    </div>
  </div>
  
  <script>
    const enrichmentData = <%- JSON.stringify(enrichData) %>;
    let barChartInstance = null;
    let dotChartInstance = null;
    
    function dgeThemeColors() {
      var dark = document.documentElement.getAttribute('data-theme') === 'dark' ||
        (document.documentElement.getAttribute('data-theme') !== 'light' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
      return dark
        ? { grid: 'rgba(255,255,255,0.06)', text: '#8b95a1', tickText: '#626c77' }
        : { grid: 'rgba(0,0,0,0.04)', text: '#6b7280', tickText: '#98a1ab' };
    }
    
    function dgeToggleTheme() {
      var html = document.documentElement;
      var current = html.getAttribute('data-theme');
      var isDark = current === 'dark' || (!current && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
      html.setAttribute('data-theme', isDark ? 'light' : 'dark');
      renderEnrichment();
    }
    
    // Color scale for p.adjust (Red to Blue)
    function getColorForPval(pval) {
      // pval usually ranges from 0 to 0.05
      // let's use a simple red to blue gradient
      // red: 255, 0, 0
      // blue: 0, 0, 255
      // The lower the p-value, the more red it is.
      const maxP = 0.05;
      const normalized = Math.min(Math.max(pval / maxP, 0), 1);
      const r = Math.round(255 * (1 - normalized));
      const b = Math.round(255 * normalized);
      return \gb(\, 0, \)\;
    }

    function renderEnrichment() {
      const comp = document.getElementById('comp-select').value;
      const type = document.getElementById('type-select').value;
      const dir = document.getElementById('dir-select').value;
      
      const dataSet = enrichmentData.find(d => d.comparison === comp && d.type === type && d.direction === dir);
      const results = dataSet ? dataSet.results : [];
      
      // Sort by p.adjust ascending for plots (most significant at top)
      // Actually Chart.js horizontal bar renders from bottom up, so we reverse it
      const plotData = [...results].reverse();
      
      renderBarplot(plotData);
      renderDotplot(plotData);
      renderTable(results);
    }
    
    function renderBarplot(data) {
      const ctx = document.getElementById('barplot').getContext('2d');
      if (barChartInstance) barChartInstance.destroy();
      
      const theme = dgeThemeColors();
      
      barChartInstance = new Chart(ctx, {
        type: 'bar',
        data: {
          labels: data.map(d => {
            const desc = d.Description || d.ID;
            return desc.length > 40 ? desc.substring(0, 37) + '...' : desc;
          }),
          datasets: [{
            label: 'Count',
            data: data.map(d => d.Count),
            backgroundColor: data.map(d => getColorForPval(d['p.adjust'] || d.pvalue || 1)),
            borderRadius: 3
          }]
        },
        options: {
          indexAxis: 'y',
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: false },
            tooltip: {
              callbacks: {
                label: function(context) {
                  const d = data[context.dataIndex];
                  return [
                    \Count: \\,
                    \p.adjust: \\,
                    \GeneRatio: \\
                  ];
                }
              }
            }
          },
          scales: {
            x: {
              title: { display: true, text: 'Count', color: theme.text },
              grid: { color: theme.grid },
              ticks: { color: theme.tickText }
            },
            y: {
              grid: { display: false },
              ticks: { color: theme.tickText }
            }
          }
        }
      });
    }
    
    function renderDotplot(data) {
      const ctx = document.getElementById('dotplot').getContext('2d');
      if (dotChartInstance) dotChartInstance.destroy();
      
      const theme = dgeThemeColors();
      
      // For bubble chart, data needs to be {x, y, r}
      const bubbleData = data.map((d, i) => {
        let ratio = 0;
        if (d.GeneRatio && typeof d.GeneRatio === 'string' && d.GeneRatio.includes('/')) {
          const parts = d.GeneRatio.split('/');
          ratio = parseFloat(parts[0]) / parseFloat(parts[1]);
        } else if (typeof d.GeneRatio === 'number') {
          ratio = d.GeneRatio;
        } else {
          ratio = d.Count; // fallback
        }
        
        return {
          x: ratio,
          y: i, // y index
          r: Math.max(Math.min(d.Count, 20), 4), // bubble size
          raw: d
        };
      });
      
      dotChartInstance = new Chart(ctx, {
        type: 'bubble',
        data: {
          datasets: [{
            label: 'Enrichment',
            data: bubbleData,
            backgroundColor: bubbleData.map(d => getColorForPval(d.raw['p.adjust'] || d.raw.pvalue || 1))
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: false },
            tooltip: {
              callbacks: {
                label: function(context) {
                  const d = context.raw.raw;
                  return [
                    \Term: \\,
                    \Count: \\,
                    \p.adjust: \\,
                    \GeneRatio: \\
                  ];
                }
              }
            }
          },
          scales: {
            x: {
              title: { display: true, text: 'GeneRatio', color: theme.text },
              grid: { color: theme.grid },
              ticks: { color: theme.tickText }
            },
            y: {
              min: -1,
              max: data.length,
              ticks: {
                stepSize: 1,
                color: theme.tickText,
                callback: function(value) {
                  if (value >= 0 && value < data.length) {
                    const desc = data[value].Description || data[value].ID;
                    return desc.length > 40 ? desc.substring(0, 37) + '...' : desc;
                  }
                  return '';
                }
              },
              grid: { color: theme.grid }
            }
          }
        }
      });
    }
    
    function renderTable(data) {
      const tbody = document.querySelector('#results-table tbody');
      tbody.innerHTML = '';
      
      if (data.length === 0) {
        tbody.innerHTML = '<tr><td colspan="8" style="text-align: center; color: var(--muted); padding: 20px;">No enrichment results found for this selection.</td></tr>';
        return;
      }
      
      data.forEach(d => {
        const tr = document.createElement('tr');
        tr.innerHTML = \
          <td>\</td>
          <td>\</td>
          <td>\</td>
          <td>\</td>
          <td>\</td>
          <td>\</td>
          <td>\</td>
          <td>\</td>
        \;
        tbody.appendChild(tr);
      });
    }
    
    // Initial render
    window.onload = function() {
      if (enrichmentData && enrichmentData.length > 0) {
        // Set dropdowns to first available data
        const first = enrichmentData[0];
        document.getElementById('comp-select').value = first.comparison;
        document.getElementById('type-select').value = first.type;
        document.getElementById('dir-select').value = first.direction;
        renderEnrichment();
      }
    };
  </script>
</body>
</html>
\;

fs.writeFileSync('templates/files/standalone_enrichment.ejs', html);
console.log('standalone_enrichment.ejs created successfully.');
