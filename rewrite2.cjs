const fs = require('fs');
let content = fs.readFileSync('templates/files/standalone_dge.ejs', 'utf-8');

// 1. Remove the global .dge-tabs select wrapper
content = content.replace(/<div class="dge-tabs"[^>]*>[\s\S]*?<\/div>\s*<main class="dge-main">/, '<main class="dge-main">');

// 2. Rewrite the layout CSS
content = content.replace(`.dge-layout {
  display: flex;
  flex-direction: column;
  gap: 20px;
  flex: 1;
  min-height: 0;
}`, `.dge-layout {
  display: flex;
  flex-direction: row;
  gap: 20px;
  flex: 1;
  min-height: 0;
  padding: 16px 28px;
}`);

content = content.replace(`.dge-explorer-wrapper {
  margin-top: 10px;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--panel);
  box-shadow: var(--shadow);
  overflow: hidden;
  display: flex;
  flex-direction: column;
  max-height: 50vh;
}
.dge-explorer-wrapper.collapsed .dge-table-wrap { display: none; }
.dge-explorer-wrapper.collapsed .dge-chips { display: none; }
.dge-explorer-wrapper.collapsed .dge-footer { display: none; }`, `.dge-explorer-wrapper {
  flex: 0 0 350px;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--panel);
  box-shadow: var(--shadow);
  overflow: hidden;
  display: flex;
  flex-direction: column;
  transition: width 0.3s ease, opacity 0.3s ease, margin 0.3s ease;
}
.dge-explorer-wrapper.collapsed {
  width: 0;
  flex: 0 0 0;
  border: none;
  opacity: 0;
  margin-left: -20px;
}`);

// Also fix .dge-plots inside the CSS
content = content.replace(`.dge-plots {
  flex: 1 1 auto;
  display: flex;
  flex-direction: row;
  gap: 16px;
  min-height: 380px;
}`, `.dge-plots {
  flex: 1 1 auto;
  display: flex;
  flex-direction: row;
  gap: 16px;
  min-width: 0;
}`);

// 3. Update the .dge-stats container inside the loop
// We need to match the entire .dge-stats block
content = content.replace(/<div class="dge-stats">([\s\S]*?)<\/div>\s*<div class="dge-layout">/g, (match, statsInner) => {
  return `<div class="dge-stats" style="display: flex; align-items: center; padding: 12px 28px; border-bottom: 1px solid var(--line); gap: 24px;">
    <!-- Selector -->
    <div style="display: flex; align-items: center; gap: 10px; border-right: 1px solid var(--line); padding-right: 24px;">
      <label style="font-size: 13px; font-weight: 500; color: var(--muted);">Select Comparison:</label>
      <select class="dge-comp-select" onchange="dgeShowTab(this.value)" style="padding: 6px 12px; border-radius: 6px; border: 1px solid var(--line-strong); font-size: 14px; font-weight: 600; background: var(--panel); color: var(--ink); cursor: pointer; outline: none; min-width: 200px;">
        <% dge_figures.forEach(function(f2) { 
             const sC = String(f2.comparison || 'comparison').replace(/[^a-zA-Z0-9]/g, '_'); 
             const sT = (typeof diff_expr_stats !== 'undefined' ? diff_expr_stats.find(s => s.comparison === f2.comparison) : null) || {};
        %>
          <option value="<%= sC %>" <%= f2.comparison === fig.comparison ? 'selected' : '' %>><%= f2.comparison %> (<%= sT.total_sig || 0 %> DEGs)</option>
        <% }); %>
      </select>
    </div>
    <!-- Stats -->
    <div style="display: flex; align-items: center; gap: 30px;">
      ${statsInner.replace(/<div class="dge-stat/g, '<div style="border:none; padding:0;" class="dge-stat')}
    </div>
    <!-- Toggle Button -->
    <div style="margin-left: auto;">
      <button class="dge-btn" style="padding: 6px 12px;" onclick="this.closest('.dge-panel').querySelector('.dge-explorer-wrapper').classList.toggle('collapsed')" type="button">
        <svg viewBox="0 0 24 24" width="16" height="16" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round" style="margin-right: 6px;"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect><line x1="15" y1="3" x2="15" y2="21"></line></svg>
        Toggle Gene Table
      </button>
    </div>
  </div>
  <div class="dge-layout">`;
});

// 4. Update the Gene Explorer Table Header to not have the expand/collapse text since it's now handled by the button
content = content.replace(/<h4 style="margin: 0; display: flex; align-items: center; gap: 8px;">Gene Explorer Table <span[\s\S]*?<\/span><\/h4>/g, '<h4 style="margin: 0;">Gene Explorer Table</h4>');
// Remove the SVG arrow and the onclick from the explorer head
content = content.replace(/<div style="display: flex; justify-content: space-between; align-items: center; cursor: pointer; user-select: none;" onclick="this.closest\('\.dge-explorer-wrapper'\)\.classList\.toggle\('collapsed'\)">/g, '<div style="display: flex; justify-content: space-between; align-items: center;">');
content = content.replace(/<svg viewBox="0 0 24 24" width="16" height="16" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"><\/polyline><\/svg>/g, '');
// Ensure it's not collapsed by default
content = content.replace(/<div class="dge-explorer-wrapper collapsed">/g, '<div class="dge-explorer-wrapper">');

// 5. Update dgeShowTab to update all selects
content = content.replace(/function dgeShowTab\(comp\) \{[\s\S]*?if \(sel && sel\.value !== comp\) sel\.value = comp;/, `function dgeShowTab(comp) {
  var selects = document.querySelectorAll('.dge-comp-select');
  selects.forEach(function(sel) { if (sel.value !== comp) sel.value = comp; });`);

fs.writeFileSync('templates/files/standalone_dge.ejs', content);
console.log('Update complete.');
