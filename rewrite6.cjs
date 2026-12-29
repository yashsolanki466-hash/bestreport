const fs = require('fs');
let content = fs.readFileSync('templates/files/standalone_dge.ejs', 'utf-8');

// 1. We replace the header to add Fullscreen toggle
content = content.replace(
  '<button class="dge-theme-toggle" id="dge-theme-toggle" type="button" aria-label="Toggle dark mode">',
  `<button class="dge-theme-toggle" id="dge-fullscreen-toggle" type="button" aria-label="Toggle fullscreen" onclick="dgeToggleFullscreen()" style="margin-right: 8px;">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="16" height="16"><path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"></path></svg>
      </button>
      <button class="dge-theme-toggle" id="dge-theme-toggle" type="button" aria-label="Toggle dark mode">`
);

// 2. We replace everything from <main class="dge-main"> to </main>
const mainStart = content.indexOf('<main class="dge-main">');
const mainEnd = content.indexOf('</main>', mainStart) + 7;

const newMain = `
<main class="dge-main">
  <% if (typeof dge_figures !== 'undefined' && dge_figures.length > 0) { %>
    <script>
      window.dgeData = window.dgeData || {};
      window.dgeComparisons = [];
      window.dgeSelectedGenes = window.dgeSelectedGenes || {};
      window.dgeSelectedGenes['ma-chart-main'] = new Set();
      window.dgeSelectedGenes['volcano-chart-main'] = new Set();

      <% dge_figures.forEach(function(fig) { 
          const stat = (typeof diff_expr_stats !== 'undefined' ? diff_expr_stats.find(s => s.comparison === fig.comparison) : null) || {};
          const compKey = String(fig.comparison || 'comparison').replace(/[^a-zA-Z0-9]/g, '_');
      %>
        window.dgeData["<%= compKey %>"] = {
          comparison: "<%= fig.comparison %>",
          tested: <%= stat.total_genes || 0 %>,
          up: <%= stat.sig_up || 0 %>,
          down: <%= stat.sig_down || 0 %>,
          sig: <%= stat.total_sig || 0 %>,
          pct: "<%= stat.total_genes > 0 ? ((stat.total_sig / stat.total_genes) * 100).toFixed(1) : '0.0' %>",
          heatmapSrc: "<%= fig.heatmap_png_src ? fig.heatmap_png_src.replace(/\\\\/g, '/') : '' %>",
          plotData: <%- fig.plot_data_json || '{}' %>
        };
        window.dgeComparisons.push("<%= compKey %>");
      <% }); %>
    </script>
    
    <section class="dge-panel dge-visible" id="dge-panel-main">
      <div class="dge-stats" style="display: flex; align-items: center; padding: 12px 28px; border-bottom: 1px solid var(--line); gap: 24px;">
        <div style="display: flex; align-items: center; gap: 14px; border-right: 1px solid var(--line); padding-right: 28px;">
          <label style="font-size: 12px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.5px; color: var(--muted);">Comparison</label>
          <div class="dge-select-wrapper">
            <select class="dge-comp-select" id="dge-comp-selector" onchange="dgeSwitchComparison(this.value)">
              <% dge_figures.forEach(function(f2) { 
                  const sC = String(f2.comparison || 'comparison').replace(/[^a-zA-Z0-9]/g, '_'); 
                  const sT = (typeof diff_expr_stats !== 'undefined' ? diff_expr_stats.find(s => s.comparison === f2.comparison) : null) || {};
              %>
                <option value="<%= sC %>"><%= f2.comparison %> (<%= sT.total_sig || 0 %> DEGs)</option>
              <% }); %>
            </select>
            <div class="dge-select-icon">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"></polyline></svg>
            </div>
          </div>
        </div>
        
        <div style="display: flex; align-items: center; gap: 30px;">
          <div style="border:none; padding:0;" class="dge-stat">
            <div style="border:none; padding:0;" class="dge-stat-value" id="stat-tested">0</div>
            <div style="border:none; padding:0;" class="dge-stat-label">Genes tested</div>
          </div>
          <div style="border:none; padding:0;" class="dge-stat is-up">
            <div style="border:none; padding:0;" class="dge-stat-value"><span class="dge-dot" style="background:var(--up)"></span><span id="stat-up">0</span></div>
            <div style="border:none; padding:0;" class="dge-stat-label">Upregulated</div>
          </div>
          <div style="border:none; padding:0;" class="dge-stat is-down">
            <div style="border:none; padding:0;" class="dge-stat-value"><span class="dge-dot" style="background:var(--down)"></span><span id="stat-down">0</span></div>
            <div style="border:none; padding:0;" class="dge-stat-label">Downregulated</div>
          </div>
          <div style="border:none; padding:0;" class="dge-stat">
            <div style="border:none; padding:0;" class="dge-stat-value"><span id="stat-pct">0</span>%</div>
            <div style="border:none; padding:0;" class="dge-stat-label">Significant of total</div>
          </div>
        </div>
        
        <div style="margin-left: auto; display: flex; gap: 10px;">
          <button class="dge-btn" id="btn-heatmap-toggle" onclick="toggleHeatmapModal()" type="button" style="display: none; padding: 6px 12px; color: var(--accent-ink); border-color: var(--accent); background: var(--accent-soft);">
            <svg viewBox="0 0 24 24" width="16" height="16" stroke="currentColor" stroke-width="2" fill="none" style="margin-right: 6px;"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect><rect x="7" y="7" width="3" height="3"></rect><rect x="14" y="7" width="3" height="3"></rect><rect x="7" y="14" width="3" height="3"></rect><rect x="14" y="14" width="3" height="3"></rect></svg>
            View Heatmap
          </button>
          
          <button class="dge-btn" style="padding: 6px 12px;" onclick="document.getElementById('main-explorer-wrapper').classList.toggle('collapsed')" type="button">
            <svg viewBox="0 0 24 24" width="16" height="16" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round" style="margin-right: 6px;"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect><line x1="15" y1="3" x2="15" y2="21"></line></svg>
            Toggle Table
          </button>
        </div>
      </div>
      
      <div class="dge-layout">
        <div class="dge-plots">
          <div class="dge-card">
            <div class="dge-card-head">
              <div class="dge-card-title">MA Plot</div>
              <div class="dge-legend">
                <span><i style="background:var(--up)"></i>Up</span>
                <span><i style="background:var(--down)"></i>Down</span>
                <span><i style="background:var(--ns)"></i>NS</span>
              </div>
              <div style="display: flex; gap: 6px;">
                <button class="dge-btn" onclick="resetZoom('ma')" type="button" title="Reset Zoom">
                  <svg viewBox="0 0 24 24" width="14" height="14" stroke="currentColor" stroke-width="2" fill="none"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line><line x1="11" y1="8" x2="11" y2="14"></line><line x1="8" y1="11" x2="14" y2="11"></line></svg>
                </button>
                <button class="dge-btn" onclick="downloadChart('ma-chart-main', 'MA_Plot.png')" type="button">
                  <svg viewBox="0 0 16 16" fill="none"><path d="M8 2v8m0 0L5 7m3 3l3-3M3 13h10" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>
                  PNG
                </button>
              </div>
            </div>
            <div class="dge-card-body">
              <canvas id="ma-chart-main" style="width:100%; height:100%;"></canvas>
            </div>
          </div>

          <div class="dge-card">
            <div class="dge-card-head">
              <div class="dge-card-title">Volcano Plot</div>
              <div class="dge-legend">
                <span><i style="background:var(--up)"></i>Up</span>
                <span><i style="background:var(--down)"></i>Down</span>
                <span><i style="background:var(--ns)"></i>NS</span>
              </div>
              <div style="display: flex; gap: 6px;">
                <button class="dge-btn" onclick="resetZoom('volcano')" type="button" title="Reset Zoom">
                  <svg viewBox="0 0 24 24" width="14" height="14" stroke="currentColor" stroke-width="2" fill="none"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line><line x1="11" y1="8" x2="11" y2="14"></line><line x1="8" y1="11" x2="14" y2="11"></line></svg>
                </button>
                <button class="dge-btn" onclick="downloadChart('volcano-chart-main', 'Volcano_Plot.png')" type="button">
                  <svg viewBox="0 0 16 16" fill="none"><path d="M8 2v8m0 0L5 7m3 3l3-3M3 13h10" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>
                  PNG
                </button>
              </div>
            </div>
            <div class="dge-card-body">
              <canvas id="volcano-chart-main" style="width:100%; height:100%;"></canvas>
            </div>
          </div>
        </div>

        <div class="dge-explorer-wrapper" id="main-explorer-wrapper">
          <div class="dge-explorer">
            <div class="dge-explorer-head">
              <div style="display: flex; justify-content: space-between; align-items: center;">
                <h4 style="margin: 0;">Gene Explorer</h4>
              </div>
              <div class="dge-search" style="margin-top: 11px;">
                <svg viewBox="0 0 16 16" fill="none"><path d="M10.8 10.8L14 14M12.5 7.5a5 5 0 11-10 0 5 5 0 0110 0z" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>
                <input type="text" id="shared-search-main" placeholder="Search gene symbol..." aria-label="Search gene symbol">
              </div>
              <div class="dge-helper" style="margin-top: 8px;">Click rows to highlight. Selected genes are labeled in PNG.</div>
              <div class="dge-chips" id="dge-chips-main" style="margin-top: 8px;"></div>
            </div>
            <div class="dge-table-wrap">
              <table class="dge-gene-table">
                <thead>
                  <tr>
                    <th>Gene</th>
                    <th style="text-align:right">log2FC</th>
                    <th style="text-align:right">-log10(P)</th>
                  </tr>
                </thead>
                <tbody id="shared-tbody-main">
                </tbody>
              </table>
            </div>
            <div class="dge-footer">
              <span id="footer-comp-name">Comparison</span>
              <span>Showing significant genes</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  <% } %>
</main>

<div id="heatmap-modal" style="display: none; position: fixed; inset: 0; z-index: 9999; background: rgba(0,0,0,0.8); align-items: center; justify-content: center; flex-direction: column;">
  <div style="background: var(--panel); border-radius: var(--radius); overflow: hidden; display: flex; flex-direction: column; width: 90vw; height: 90vh; box-shadow: 0 25px 50px -12px rgba(0,0,0,0.5);">
    <div style="padding: 16px 24px; border-bottom: 1px solid var(--line); display: flex; justify-content: space-between; align-items: center;">
      <h3 style="margin: 0; font-size: 16px; color: var(--ink); display: flex; align-items: center; gap: 8px;">
        <svg viewBox="0 0 24 24" width="18" height="18" stroke="currentColor" stroke-width="2" fill="none"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect><rect x="7" y="7" width="3" height="3"></rect><rect x="14" y="7" width="3" height="3"></rect><rect x="7" y="14" width="3" height="3"></rect><rect x="14" y="14" width="3" height="3"></rect></svg>
        <span id="heatmap-title">Heatmap</span>
      </h3>
      <button class="dge-btn" onclick="toggleHeatmapModal()" type="button" style="border: none; background: var(--line); border-radius: 50%; width: 32px; height: 32px; padding: 0; display: flex; align-items: center; justify-content: center; cursor: pointer;">
        <svg viewBox="0 0 24 24" width="18" height="18" stroke="currentColor" stroke-width="2" fill="none"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
      </button>
    </div>
    <div style="flex: 1; padding: 24px; overflow: auto; display: flex; align-items: center; justify-content: center; background: var(--paper);">
      <img id="heatmap-img" src="" alt="Heatmap" style="max-width: 100%; max-height: 100%; object-fit: contain; box-shadow: var(--shadow-md); border: 1px solid var(--line); background: #fff;" />
    </div>
  </div>
</div>
`;

content = content.slice(0, mainStart) + newMain + content.slice(mainEnd);

// 3. We replace the scripts at the bottom
const scriptStart = content.indexOf('<script>', content.indexOf('</main>'));
const scriptEnd = content.indexOf('</script>', content.lastIndexOf('<script>')) + 9;

const newScripts = `
<script>
var maChartInstance = null;
var volChartInstance = null;

function dgeInitTheme() {
  var root = document.documentElement;
  var stored = null;
  try { stored = localStorage.getItem('dge-theme'); } catch (e) {}
  if (stored) root.setAttribute('data-theme', stored);

  var toggle = document.getElementById('dge-theme-toggle');
  if (!toggle) return;
  toggle.addEventListener('click', function () {
    var current = root.getAttribute('data-theme');
    var isDark = current === 'dark' || (!current && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
    var next = isDark ? 'light' : 'dark';
    root.setAttribute('data-theme', next);
    try { localStorage.setItem('dge-theme', next); } catch (e) {}
    dgeApplyChartTheme();
  });
}

function dgeToggleFullscreen() {
  if (!document.fullscreenElement) {
    document.documentElement.requestFullscreen().catch(err => {
      console.log("Error attempting to enable full-screen mode: " + err.message);
    });
  } else {
    document.exitFullscreen();
  }
}

function dgeApplyChartTheme() {
  var theme = dgeThemeColors();
  [maChartInstance, volChartInstance].forEach(function(c) {
    if (!c) return;
    if (c.options.scales.x) {
      c.options.scales.x.ticks.color = theme.tickText;
      c.options.scales.x.grid.color = theme.grid;
      if (c.options.scales.x.title) c.options.scales.x.title.color = theme.text;
    }
    if (c.options.scales.y) {
      c.options.scales.y.ticks.color = theme.tickText;
      c.options.scales.y.grid.color = theme.grid;
      if (c.options.scales.y.title) c.options.scales.y.title.color = theme.text;
    }
    c.update('none');
  });
}

function dgeThemeColors() {
  var isDark = document.documentElement.getAttribute('data-theme') === 'dark';
  return {
    text: isDark ? '#eceff2' : '#12181d',
    tickText: isDark ? '#8b95a1' : '#6b7280',
    grid: isDark ? '#2c353f' : '#e3e2dd'
  };
}

function downloadChart(canvasId, filename) {
  var canvas = document.getElementById(canvasId);
  if (!canvas) return;
  var chart = (canvasId === 'ma-chart-main') ? maChartInstance : volChartInstance;
  if (!chart) return;

  chart._isExporting = true;
  var origPixelRatio = chart.options.devicePixelRatio || window.devicePixelRatio || 1;
  chart.options.devicePixelRatio = 3;
  chart.resize();
  chart.update('none');

  setTimeout(function () {
    var tempCanvas = document.createElement('canvas');
    tempCanvas.width = canvas.width;
    tempCanvas.height = canvas.height;
    var tempCtx = tempCanvas.getContext('2d');
    tempCtx.fillStyle = document.documentElement.getAttribute('data-theme') === 'dark' ? '#161d24' : '#ffffff';
    tempCtx.fillRect(0, 0, tempCanvas.width, tempCanvas.height);
    tempCtx.drawImage(canvas, 0, 0);

    var link = document.createElement('a');
    link.download = filename;
    link.href = tempCanvas.toDataURL('image/png', 1.0);
    link.click();

    chart._isExporting = false;
    chart.options.devicePixelRatio = origPixelRatio;
    chart.resize();
    chart.update('none');
  }, 100);
}

function toggleHeatmapModal() {
  var modal = document.getElementById('heatmap-modal');
  if (modal.style.display === 'none' || modal.style.display === '') {
    modal.style.display = 'flex';
  } else {
    modal.style.display = 'none';
  }
}

function resetZoom(type) {
  if (type === 'ma' && maChartInstance) maChartInstance.resetZoom();
  if (type === 'volcano' && volChartInstance) volChartInstance.resetZoom();
}

function createExportLabelsPlugin(canvasId) {
  return {
    id: 'exportLabels',
    afterDatasetsDraw: function (chart) {
      if (!chart._isExporting) return;
      var cctx = chart.ctx;
      cctx.save();
      cctx.font = '12px sans-serif';
      cctx.textBaseline = 'middle';
      cctx.textAlign = 'left';

      var selectedSet = window.dgeSelectedGenes[canvasId] || new Set();
      if (selectedSet.size === 0) {
        cctx.fillStyle = '#64748b';
        cctx.fillText('No genes selected for labeling.', 20, 20);
        cctx.restore();
        return;
      }

      var drawnBoxes = [];
      function intersects(b1, b2) { return !(b2.left > b1.right + 2 || b2.right < b1.left - 2 || b2.top > b1.bottom + 2 || b2.bottom < b1.top - 2); }

      chart.data.datasets.forEach(function (dataset, i) {
        var meta = chart.getDatasetMeta(i);
        if (!meta.hidden) {
          meta.data.forEach(function (element, index) {
            var point = dataset.data[index];
            if (point.label && selectedSet.has(point.label)) {
              var text = point.label;
              var w = cctx.measureText(text).width;
              var h = 14;
              var p = 7;
              var attempts = [
                { x: element.x + p, y: element.y }, { x: element.x - w - p, y: element.y },
                { x: element.x + p, y: element.y - h - 2 }, { x: element.x + p, y: element.y + h + 2 },
                { x: element.x - w - p, y: element.y - h - 2 }, { x: element.x - w - p, y: element.y + h + 2 },
                { x: element.x - w / 2, y: element.y - h - p }, { x: element.x - w / 2, y: element.y + h + p }
              ];

              var placed = false;
              for (var a = 0; a < attempts.length; a++) {
                var pos = attempts[a];
                var box = { left: pos.x, right: pos.x + w, top: pos.y - h / 2, bottom: pos.y + h / 2 };
                var overlap = false;
                for (var b = 0; b < drawnBoxes.length; b++) { if (intersects(box, drawnBoxes[b])) { overlap = true; break; } }
                if (box.left < chart.chartArea.left || box.right > chart.chartArea.right || box.top < chart.chartArea.top || box.bottom > chart.chartArea.bottom) { overlap = true; }
                if (!overlap) {
                  cctx.fillStyle = 'rgba(255,255,255,0.85)';
                  cctx.fillRect(box.left - 1, box.top - 1, w + 2, h + 2);
                  cctx.fillStyle = '#111';
                  cctx.fillText(text, pos.x, pos.y);
                  drawnBoxes.push(box);

                  if (a > 1) {
                    cctx.beginPath();
                    cctx.moveTo(element.x, element.y);
                    var tx = (pos.x < element.x) ? box.right : box.left;
                    var ty = pos.y;
                    if (a >= 6) { tx = pos.x + w / 2; ty = (pos.y < element.y) ? box.bottom : box.top; }
                    cctx.lineTo(tx, ty);
                    cctx.strokeStyle = 'rgba(0,0,0,0.35)';
                    cctx.lineWidth = 0.75;
                    cctx.stroke();
                  }
                  placed = true;
                  break;
                }
              }
              if (!placed) {
                cctx.fillStyle = '#000';
                cctx.fillText(text, element.x + 7, element.y);
              }
            }
          });
        }
      });
      cctx.restore();
    }
  };
}

function initGlobalCharts() {
  var theme = dgeThemeColors();
  var maCtx = document.getElementById('ma-chart-main');
  var volCtx = document.getElementById('volcano-chart-main');

  var zoomOptions = {
    pan: { enabled: true, mode: 'xy', threshold: 10 },
    zoom: {
      wheel: { enabled: true },
      pinch: { enabled: true },
      mode: 'xy'
    }
  };

  if (maCtx) {
    maChartInstance = new Chart(maCtx.getContext('2d'), {
      type: 'scatter',
      plugins: [createExportLabelsPlugin('ma-chart-main')],
      data: { datasets: [] },
      options: {
        responsive: true, maintainAspectRatio: false,
        animation: { duration: 400, easing: 'easeOutQuart' },
        plugins: {
          legend: { display: false },
          zoom: zoomOptions,
          tooltip: {
            backgroundColor: 'rgba(18,24,29,0.92)', padding: 9, cornerRadius: 6, titleFont: { family: 'JetBrains Mono', size: 11 }, bodyFont: { family: 'JetBrains Mono', size: 11 },
            callbacks: { label: function (c) { return (c.raw.label || '') + '  (' + c.raw.x.toFixed(2) + ', ' + c.raw.y.toFixed(2) + ')'; } }
          }
        },
        scales: {
          x: { title: { display: true, text: 'log CPM', font: { size: 11, family: 'Space Grotesk' }, color: theme.text }, grid: { color: theme.grid }, ticks: { color: theme.tickText, font: { family: 'JetBrains Mono', size: 10 } } },
          y: { title: { display: true, text: 'log2 FC', font: { size: 11, family: 'Space Grotesk' }, color: theme.text }, grid: { color: theme.grid }, ticks: { color: theme.tickText, font: { family: 'JetBrains Mono', size: 10 } } }
        },
        onClick: function (e, elements) {
          if (elements.length > 0) {
            var el = elements[0];
            var pt = maChartInstance.data.datasets[el.datasetIndex].data[el.index];
            handleChartClick(pt.label);
          }
        }
      }
    });
  }

  if (volCtx) {
    volChartInstance = new Chart(volCtx.getContext('2d'), {
      type: 'scatter',
      plugins: [createExportLabelsPlugin('volcano-chart-main')],
      data: { datasets: [] },
      options: {
        responsive: true, maintainAspectRatio: false,
        animation: { duration: 400, easing: 'easeOutQuart' },
        plugins: {
          legend: { display: false },
          zoom: zoomOptions,
          tooltip: {
            backgroundColor: 'rgba(18,24,29,0.92)', padding: 9, cornerRadius: 6, titleFont: { family: 'JetBrains Mono', size: 11 }, bodyFont: { family: 'JetBrains Mono', size: 11 },
            callbacks: { label: function (c) { return (c.raw.label || '') + '  (' + c.raw.x.toFixed(2) + ', ' + c.raw.y.toFixed(2) + ')'; } }
          }
        },
        scales: {
          x: { title: { display: true, text: 'log2 FC', font: { size: 11, family: 'Space Grotesk' }, color: theme.text }, grid: { color: theme.grid }, ticks: { color: theme.tickText, font: { family: 'JetBrains Mono', size: 10 } } },
          y: { title: { display: true, text: '-log10 P', font: { size: 11, family: 'Space Grotesk' }, color: theme.text }, grid: { color: theme.grid }, ticks: { color: theme.tickText, font: { family: 'JetBrains Mono', size: 10 } } }
        },
        onClick: function (e, elements) {
          if (elements.length > 0) {
            var el = elements[0];
            var pt = volChartInstance.data.datasets[el.datasetIndex].data[el.index];
            handleChartClick(pt.label);
          }
        }
      }
    });
  }
}

function dirColor(isUp) { return isUp ? 'var(--up)' : 'var(--down)'; }

function renderTable(up, down) {
  var tbody = document.getElementById('shared-tbody-main');
  var sig = up.concat(down).sort(function (a, b) { return Math.abs(b.x) - Math.abs(a.x); });
  var rowsHTML = '';
  sig.forEach(function (p) {
    if (!p.label) return;
    var isUp = up.indexOf(p) !== -1;
    rowsHTML += '<tr data-label="' + p.label + '">' +
      '<td><div class="dge-gene-cell"><span class="dge-dir-dot" style="background:' + dirColor(isUp) + '"></span>' +
      '<span class="dge-gene-name">' + p.label + '</span></div></td>' +
      '<td style="text-align:right">' + p.x.toFixed(2) + '</td>' +
      '<td style="text-align:right">' + p.y.toFixed(2) + '</td></tr>';
  });
  if (tbody) {
    tbody.innerHTML = rowsHTML || '<tr class="dge-empty-row"><td colspan="3">No significant genes found.</td></tr>';
  }
}

function updateChartDatasets(chart, up, down, ns) {
  chart.data.datasets = [
    { label: 'Up', data: up, pointRadius: 2.5, pointHoverRadius: 6, backgroundColor: 'rgba(193,74,52,0.45)', borderColor: 'rgba(193,74,52,0)', borderWidth: 1.5 },
    { label: 'Down', data: down, pointRadius: 2.5, pointHoverRadius: 6, backgroundColor: 'rgba(47,95,158,0.45)', borderColor: 'rgba(47,95,158,0)', borderWidth: 1.5 },
    { label: 'NS', data: ns, pointRadius: 1.5, pointHoverRadius: 3, backgroundColor: 'rgba(160,160,160,0.18)', borderColor: 'rgba(160,160,160,0)', borderWidth: 1 }
  ];
  chart.resetZoom();
  chart.update();
}

function dgeSwitchComparison(compKey) {
  var data = window.dgeData[compKey];
  if (!data) return;

  document.getElementById('stat-tested').innerText = data.tested.toLocaleString();
  document.getElementById('stat-up').innerText = data.up.toLocaleString();
  document.getElementById('stat-down').innerText = data.down.toLocaleString();
  document.getElementById('stat-pct').innerText = data.pct;
  document.getElementById('footer-comp-name').innerText = data.comparison;

  var heatmapToggleBtn = document.getElementById('btn-heatmap-toggle');
  var heatmapImg = document.getElementById('heatmap-img');
  var heatmapTitle = document.getElementById('heatmap-title');
  if (data.heatmapSrc) {
    heatmapToggleBtn.style.display = 'inline-flex';
    heatmapImg.src = data.heatmapSrc;
    heatmapTitle.innerText = data.comparison + " - Heatmap";
  } else {
    heatmapToggleBtn.style.display = 'none';
  }

  var raw = data.plotData || {};
  var maUp = raw.ma ? (raw.ma.up || []) : [];
  var maDown = raw.ma ? (raw.ma.down || []) : [];
  var maNs = raw.ma ? (raw.ma.ns || []) : [];
  if (maChartInstance) updateChartDatasets(maChartInstance, maUp, maDown, maNs);

  var volUp = raw.volcano ? (raw.volcano.up || []) : [];
  var volDown = raw.volcano ? (raw.volcano.down || []) : [];
  var volNs = raw.volcano ? (raw.volcano.ns || []) : [];
  if (volChartInstance) updateChartDatasets(volChartInstance, volUp, volDown, volNs);

  // Clear selections
  window.dgeSelectedGenes['ma-chart-main'].clear();
  window.dgeSelectedGenes['volcano-chart-main'].clear();
  renderChips();
  
  // Use volcano up/down as source of truth for table
  renderTable(volUp, volDown);
}

function handleChartClick(label) {
  if (!label) return;
  var searchInput = document.getElementById('shared-search-main');
  if (searchInput) {
    searchInput.value = label;
    searchInput.dispatchEvent(new Event('keyup'));
  }
}

function toggleGene(label) {
  var maSet = window.dgeSelectedGenes['ma-chart-main'];
  var volSet = window.dgeSelectedGenes['volcano-chart-main'];
  if (maSet.has(label)) {
    maSet.delete(label);
    volSet.delete(label);
  } else {
    maSet.add(label);
    volSet.add(label);
  }
  renderChips();
}

function renderChips() {
  var set = window.dgeSelectedGenes['ma-chart-main'] || new Set();
  var chipsEl = document.getElementById('dge-chips-main');
  var rows = document.querySelectorAll('#shared-tbody-main tr');
  
  if (chipsEl) {
    var arr = Array.from(set);
    if (arr.length === 0) {
      chipsEl.innerHTML = '';
      chipsEl.style.display = 'none';
    } else {
      chipsEl.style.display = 'flex';
      var html = '';
      arr.forEach(function (label) {
        html += '<span class="dge-chip" onclick="toggleGene(\\'' + label + '\\')">' + label + '<svg viewBox="0 0 16 16" fill="none"><path d="M12 4L4 12M4 4l8 8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg></span>';
      });
      if (arr.length > 0) {
        html += '<button class="dge-chip-clear" onclick="window.dgeSelectedGenes[\\'ma-chart-main\\'].clear(); window.dgeSelectedGenes[\\'volcano-chart-main\\'].clear(); renderChips();">Clear all</button>';
      }
      chipsEl.innerHTML = html;
    }
  }

  rows.forEach(function(row) {
    var label = row.getAttribute('data-label');
    if (set.has(label)) row.classList.add('selected');
    else row.classList.remove('selected');
  });
}

document.addEventListener('DOMContentLoaded', function () {
  dgeInitTheme();
  initGlobalCharts();
  
  if (window.dgeComparisons && window.dgeComparisons.length > 0) {
    dgeSwitchComparison(window.dgeComparisons[0]);
  }

  var searchInput = document.getElementById('shared-search-main');
  var tbody = document.getElementById('shared-tbody-main');
  if (searchInput && tbody) {
    searchInput.addEventListener('keyup', function (e) {
      if (e.key === 'Enter') {
        var val = this.value.trim();
        if (val) {
          var matchedRow = null;
          var rows = tbody.querySelectorAll('tr');
          for (var i = 0; i < rows.length; i++) {
            if (rows[i].getAttribute('data-label') === val) { matchedRow = rows[i]; break; }
          }
          if (matchedRow) {
            toggleGene(val);
            matchedRow.scrollIntoView({ behavior: 'smooth', block: 'center' });
          } else {
            alert('Gene not found in this comparison.');
          }
        }
      }
    });
  }

  if (tbody) {
    tbody.addEventListener('click', function(e) {
      var tr = e.target.closest('tr');
      if (tr && tr.hasAttribute('data-label')) {
        toggleGene(tr.getAttribute('data-label'));
      }
    });
  }
});
</script>
`;

content = content.slice(0, scriptStart) + newScripts + content.slice(scriptEnd);
fs.writeFileSync('templates/files/standalone_dge.ejs', content);
console.log('Successfully rewrote EJS.');
