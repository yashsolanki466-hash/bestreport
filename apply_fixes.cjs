const fs = require('fs');

let ejs = fs.readFileSync('templates/files/standalone_dge.ejs', 'utf-8');

// 1. Add tabs to header
const headerTarget = `<div class="dge-brand-text">
          <h1>Differential Expression Explorer</h1>
          <p class="dge-brand-sub">Interactive volcano &amp; MA plots, per comparison</p>
        </div>`;
const headerReplacement = `<div class="dge-brand-text" style="display:flex; justify-content:space-between; align-items:flex-end; width:100%;">
          <div>
            <h1>Differential Expression Explorer</h1>
            <p class="dge-brand-sub">Interactive volcano &amp; MA plots, per comparison</p>
          </div>
          <div style="display:flex; gap:8px; margin-left: 32px; background: var(--line); padding: 4px; border-radius: 6px;">
            <button id="dge-tab-plots" class="dge-tab-btn active" onclick="dgeSwitchTab('plots')" style="border:none; padding: 6px 16px; border-radius: 4px; font-weight: 600; cursor: pointer; background: var(--panel); color: var(--ink); box-shadow: 0 1px 2px rgba(0,0,0,0.1);">Plots</button>
            <button id="dge-tab-heatmap" class="dge-tab-btn" onclick="dgeSwitchTab('heatmap')" style="border:none; padding: 6px 16px; border-radius: 4px; font-weight: 500; cursor: pointer; background: transparent; color: var(--muted);">Heatmap</button>
          </div>
        </div>`;

ejs = ejs.replace(headerTarget, headerReplacement);

// 2. Modify Fullscreen toggle logic
ejs = ejs.replace(`document.documentElement.requestFullscreen()`, `document.querySelector('.dge-app').requestFullscreen()`);

// 3. Remove the old "View Heatmap" button
const heatmapBtnTarget = `<button class="dge-btn" id="btn-heatmap-toggle" onclick="toggleHeatmapModal()" type="button" style="display: none; padding: 6px 12px; color: var(--accent-ink); border-color: var(--accent); background: var(--accent-soft);">
            <svg viewBox="0 0 24 24" width="16" height="16" stroke="currentColor" stroke-width="2" fill="none" style="margin-right: 6px;"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect><rect x="7" y="7" width="3" height="3"></rect><rect x="14" y="7" width="3" height="3"></rect><rect x="7" y="14" width="3" height="3"></rect><rect x="14" y="14" width="3" height="3"></rect></svg>
            View Heatmap
          </button>`;
ejs = ejs.replace(heatmapBtnTarget, '');

// 4. Update the heatmap modal container to be a normal view toggled by the tabs instead of a fixed modal
const modalTarget = `<div id="heatmap-modal" style="display: none; position: fixed; inset: 0; z-index: 9999; background: rgba(0,0,0,0.8); align-items: center; justify-content: center; flex-direction: column;">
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
</div>`;
const modalReplacement = `<div id="heatmap-view" style="display: none; padding: 24px; height: calc(100vh - 70px); overflow: auto; background: var(--paper); align-items: center; justify-content: center;">
      <img id="heatmap-img" src="" alt="Heatmap" style="max-width: 100%; max-height: 100%; object-fit: contain; box-shadow: var(--shadow-md); border: 1px solid var(--line); background: #fff; border-radius: 4px;" />
</div>`;
ejs = ejs.replace(modalTarget, modalReplacement);

// 5. Add JS functions for tabs and highlighting
const jsInsertTarget = `function toggleGene(label) {`;
const jsInsert = `
function updateChartHighlighting() {
  [maChartInstance, volChartInstance].forEach(function(chartInstance) {
    if (!chartInstance) return;
    var canvasId = chartInstance.canvas.id;
    var selected = window.dgeSelectedGenes[canvasId] || new Set();
    
    chartInstance.data.datasets.forEach(function (ds, dsIndex) {
      if (!ds.originalBorderColor) ds.originalBorderColor = ds.borderColor;
      if (!ds.originalBackgroundColor) ds.originalBackgroundColor = ds.backgroundColor;
      if (!ds.originalPointRadius) ds.originalPointRadius = ds.pointRadius;
      if (!ds.originalBorderWidth) ds.originalBorderWidth = ds.borderWidth;

      var bColor = [];
      var bgCol = [];
      var pRad = [];
      var bWidth = [];
      
      ds.data.forEach(function (pt) {
        if (selected.has(pt.label)) {
          if (dsIndex === 0) { bColor.push('#7a2c1c'); bgCol.push('#c14a34'); }
          else if (dsIndex === 1) { bColor.push('#173a63'); bgCol.push('#2f5f9e'); }
          else { bColor.push('#334155'); bgCol.push('#475569'); }
          pRad.push(7);
          bWidth.push(2);
        } else {
          bColor.push(ds.originalBorderColor);
          bgCol.push(ds.originalBackgroundColor);
          pRad.push(ds.originalPointRadius);
          bWidth.push(ds.originalBorderWidth);
        }
      });
      ds.borderColor = bColor;
      ds.backgroundColor = bgCol;
      ds.pointRadius = pRad;
      ds.borderWidth = bWidth;
    });
    chartInstance.update('none');
  });
}

function dgeSwitchTab(tabName) {
  var plotsTabBtn = document.getElementById('dge-tab-plots');
  var heatmapTabBtn = document.getElementById('dge-tab-heatmap');
  var plotsView = document.getElementById('dge-panel-main');
  var heatmapView = document.getElementById('heatmap-view');
  
  if (tabName === 'plots') {
    plotsTabBtn.style.background = 'var(--panel)';
    plotsTabBtn.style.color = 'var(--ink)';
    plotsTabBtn.style.fontWeight = '600';
    plotsTabBtn.style.boxShadow = '0 1px 2px rgba(0,0,0,0.1)';
    
    heatmapTabBtn.style.background = 'transparent';
    heatmapTabBtn.style.color = 'var(--muted)';
    heatmapTabBtn.style.fontWeight = '500';
    heatmapTabBtn.style.boxShadow = 'none';
    
    plotsView.style.display = 'block';
    heatmapView.style.display = 'none';
  } else {
    heatmapTabBtn.style.background = 'var(--panel)';
    heatmapTabBtn.style.color = 'var(--ink)';
    heatmapTabBtn.style.fontWeight = '600';
    heatmapTabBtn.style.boxShadow = '0 1px 2px rgba(0,0,0,0.1)';
    
    plotsTabBtn.style.background = 'transparent';
    plotsTabBtn.style.color = 'var(--muted)';
    plotsTabBtn.style.fontWeight = '500';
    plotsTabBtn.style.boxShadow = 'none';
    
    plotsView.style.display = 'none';
    heatmapView.style.display = 'flex';
  }
}

function toggleGene(label) {`;
ejs = ejs.replace(jsInsertTarget, jsInsert);

// 6. Fix dgeSwitchComparison for Heatmap tab disabling/enabling
const dgeSwitchCompTarget = `var heatmapToggleBtn = document.getElementById('btn-heatmap-toggle');
  var heatmapImg = document.getElementById('heatmap-img');
  var heatmapTitle = document.getElementById('heatmap-title');
  if (data.heatmapSrc) {
    heatmapToggleBtn.style.display = 'inline-flex';
    heatmapImg.src = data.heatmapSrc;
    heatmapTitle.innerText = data.comparison + " - Heatmap";
  } else {
    heatmapToggleBtn.style.display = 'none';
  }`;
const dgeSwitchCompReplacement = `var heatmapImg = document.getElementById('heatmap-img');
  var heatmapTabBtn = document.getElementById('dge-tab-heatmap');
  if (data.heatmapSrc) {
    heatmapTabBtn.style.display = 'inline-block';
    heatmapImg.src = data.heatmapSrc;
  } else {
    heatmapTabBtn.style.display = 'none';
    dgeSwitchTab('plots');
  }`;
ejs = ejs.replace(dgeSwitchCompTarget, dgeSwitchCompReplacement);

// 7. Inject updateChartHighlighting() inside renderChips()
const renderChipsTarget = `rows.forEach(function(row) {
    var label = row.getAttribute('data-label');
    if (set.has(label)) row.classList.add('selected');
    else row.classList.remove('selected');
  });
}`;
const renderChipsReplacement = `rows.forEach(function(row) {
    var label = row.getAttribute('data-label');
    if (set.has(label)) row.classList.add('selected');
    else row.classList.remove('selected');
  });
  updateChartHighlighting();
}`;
ejs = ejs.replace(renderChipsTarget, renderChipsReplacement);

// 8. Make sure tooltip text fits nice in black theme, and background is not fully opaque
const toggleHeatmapModalFunction = `function toggleHeatmapModal() {
  var modal = document.getElementById('heatmap-modal');
  if (modal.style.display === 'none' || modal.style.display === '') {
    modal.style.display = 'flex';
  } else {
    modal.style.display = 'none';
  }
}`;
ejs = ejs.replace(toggleHeatmapModalFunction, '');

fs.writeFileSync('templates/files/standalone_dge.ejs', ejs);
console.log('Successfully updated EJS');
