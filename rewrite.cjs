const fs = require('fs');
let content = fs.readFileSync('templates/files/standalone_dge.ejs', 'utf-8');

// 1. Unigenome Logo Instead of DGE
content = content.replace(/<span class="dge-brand-mark">DGE<\/span>/, `<% if (typeof logo_path !== 'undefined' && logo_path) { %><img src="<%= logo_path %>" alt="Unigenome" style="height:28px; object-fit:contain;"><% } else { %><span class="dge-brand-mark">DGE</span><% } %>`);

// 2. Dropdown Instead of Tabs
content = content.replace(/<nav class="dge-tabs" id="dge-tabs">[\s\S]*?<\/nav>/, `<div class="dge-tabs" id="dge-tabs" style="padding: 10px 28px 12px; display: flex; align-items: center; gap: 12px; border-bottom: 1px solid var(--line);">
  <label for="dge-comp-select" style="font-size: 13px; font-weight: 500; color: var(--muted);">Select Comparison:</label>
  <select id="dge-comp-select" onchange="dgeShowTab(this.value)" style="padding: 6px 12px; border-radius: 6px; border: 1px solid var(--line-strong); font-size: 14px; font-weight: 600; background: var(--panel); color: var(--ink); cursor: pointer; outline: none; min-width: 250px;">
  <% if (typeof dge_figures !== 'undefined' && dge_figures.length > 0) { %>
    <% dge_figures.forEach(function(fig, idx) { %>
      <% 
        const sanitizedComp = String(fig.comparison || 'comparison').replace(/[^a-zA-Z0-9]/g, '_'); 
        const stat = (typeof diff_expr_stats !== 'undefined' ? diff_expr_stats.find(s => s.comparison === fig.comparison) : null) || {};
        const totalDegs = stat.total_sig || 0;
      %>
      <option value="<%= sanitizedComp %>"><%= fig.comparison %> (<%= totalDegs %> DEGs)</option>
    <% }); %>
  <% } %>
  </select>
</div>`);

// 3. Layout changes for Side-by-Side Plots & Collapsible Table
// We need to alter the CSS definitions
content = content.replace(`.dge-layout {
  display: flex;
  gap: 20px;
  flex: 1;
  min-height: 0;
}`, `.dge-layout {
  display: flex;
  flex-direction: column;
  gap: 20px;
  flex: 1;
  min-height: 0;
}
.dge-explorer-wrapper {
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
.dge-explorer-wrapper.collapsed .dge-footer { display: none; }
`);

content = content.replace(`.dge-plots {
  flex: 1 1 auto;
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-width: 0;
  overflow-y: auto;
  padding-right: 2px;
}`, `.dge-plots {
  flex: 1 1 auto;
  display: flex;
  flex-direction: row;
  gap: 16px;
  min-height: 380px;
}`);

content = content.replace(`.dge-explorer {
  flex: 0 0 380px;
  display: flex;
  flex-direction: column;
  min-height: 0;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--panel);
  box-shadow: var(--shadow);
  overflow: hidden;
}`, `.dge-explorer {
  display: flex;
  flex-direction: column;
  min-height: 0;
  flex: 1;
}`);

// 4. Update the HTML structure of the layout inside the loop
// We wrap the dge-explorer in .dge-explorer-wrapper
content = content.replace(/<div class="dge-explorer">([\s\S]*?)<\/div>\s*<\/div>\s*<\/section>/g, (match, explorerContent) => {
  // Add collapse toggle button in explorer head
  let headReplaced = explorerContent.replace(/<h4>Gene Explorer<\/h4>/, `<div style="display: flex; justify-content: space-between; align-items: center; cursor: pointer; user-select: none;" onclick="this.closest('.dge-explorer-wrapper').classList.toggle('collapsed')">
    <h4 style="margin: 0; display: flex; align-items: center; gap: 8px;">Gene Explorer Table <span style="font-size: 11px; font-weight: normal; color: var(--muted); background: var(--line); padding: 2px 6px; border-radius: 4px;">Click to Expand/Collapse</span></h4>
    <svg viewBox="0 0 24 24" width="16" height="16" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"></polyline></svg>
  </div>`);
  
  return `<div class="dge-explorer-wrapper collapsed"><div class="dge-explorer">${headReplaced}</div></div></div></section>`;
});

// Update dgeShowTab to sync the select
content = content.replace(/function dgeShowTab\(comp\) \{/, `function dgeShowTab(comp) {
  var sel = document.getElementById('dge-comp-select');
  if (sel && sel.value !== comp) sel.value = comp;`);

fs.writeFileSync('templates/files/standalone_dge.ejs', content);
console.log('Update complete.');
