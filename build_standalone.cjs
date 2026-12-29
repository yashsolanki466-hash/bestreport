const fs = require("fs");

let html = fs.readFileSync("fixtures/dgetest.html", "utf8");

// 1. Replace the company logo line with the EJS conditional
html = html.replace(
  /<img class="dge-company-logo" src="logo\.png" alt="UniGenome">/,
  `<% if (typeof logo_path !== "undefined" && logo_path) { %><img class="dge-company-logo" src="<%= logo_path %>" alt="Company logo"><% } else { %><span class="dge-brand-mark">DGE</span><% } %>`
);

// Remove the hardcoded DGE span next to the logo since we added it in the else condition
html = html.replace(/\s*<span class="dge-brand-mark">DGE<\/span>/, "");

// Remove the duplicated paragraph
html = html.replace(/<p class="dge-brand-sub">Interactive volcano &amp; MA plots, per comparison<\/p>\s*<p class="dge-brand-sub">Interactive volcano &amp; MA plots, per comparison<\/p>/, `<p class="dge-brand-sub">Interactive volcano &amp; MA plots, per comparison</p>`);

// 2. Replace the entire dge-header-report with an EJS loop
const headerReportRegex = /<div class="dge-header-report">[\s\S]*?<\/button>\s*<\/div>/;
const dynamicHeaderReport = `<% if (typeof dge_figures !== "undefined" && dge_figures.length > 0) { %>
      <div class="dge-header-report">
        <nav class="dge-header-tabs" id="dge-tabs" aria-label="Comparisons">
          <select class="dge-comparison-select" id="dge-comparison-select" aria-label="Choose comparison" onchange="dgeShowTab(this.value)">
            <% dge_figures.forEach(function(fig) {
                var compKey = String(fig.comparison || "comparison").replace(/[^a-zA-Z0-9]/g, "_");
                var stat = (typeof diff_expr_stats !== "undefined" ? diff_expr_stats.find(function(s) { return s.comparison === fig.comparison; }) : null) || {};
            %>
            <option value="<%= compKey %>"><%= fig.comparison %> - <%= stat.total_sig || 0 %> DEGs</option>
            <% }); %>
          </select>
        </nav>
        <div class="dge-header-kpis" aria-live="polite">
          <% dge_figures.forEach(function(fig, idx) {
              var compKey = String(fig.comparison || "comparison").replace(/[^a-zA-Z0-9]/g, "_");
              var stat = (typeof diff_expr_stats !== "undefined" ? diff_expr_stats.find(function(s) { return s.comparison === fig.comparison; }) : null) || {};
              var tested = stat.total_genes || 0;
              var up = stat.sig_up || 0;
              var down = stat.sig_down || 0;
              var pct = tested > 0 ? ((stat.total_sig || 0) / tested * 100).toFixed(1) : "0.0";
          %>
          <div class="dge-kpi-set<%= idx === 0 ? " dge-visible" : "" %>" id="dge-kpis-<%= compKey %>">
            <div class="dge-stat"><div class="dge-stat-value"><%= tested.toLocaleString() %></div><div class="dge-stat-label">Genes tested</div></div>
            <div class="dge-stat is-up"><div class="dge-stat-value"><span class="dge-dot" style="background:var(--up)"></span><%= up.toLocaleString() %></div><div class="dge-stat-label">Upregulated</div></div>
            <div class="dge-stat is-down"><div class="dge-stat-value"><span class="dge-dot" style="background:var(--down)"></span><%= down.toLocaleString() %></div><div class="dge-stat-label">Downregulated</div></div>
            <div class="dge-stat"><div class="dge-stat-value"><%= pct %>%</div><div class="dge-stat-label">Significant of total</div></div>
          </div>
          <% }); %>
        </div>
        <button class="dge-btn dge-sidebar-toggle" id="dge-sidebar-toggle" type="button" aria-pressed="true" onclick="toggleGeneExplorer()">
          <svg class="dge-explorer-toggle-icon" viewBox="0 0 16 16" fill="none" aria-hidden="true"><rect x="2" y="2" width="12" height="12" rx="1.5" stroke="currentColor" stroke-width="1.3"/><path d="M10 2v12" stroke="currentColor" stroke-width="1.3"/></svg>
          <span>Gene table</span>
        </button>
      </div>
      <% } %>`;
html = html.replace(headerReportRegex, dynamicHeaderReport);

// 3. Replace the dge-panel blocks
const panel1Regex = /<section class="dge-panel" id="dge-panel-Comparison1" data-comp="Comparison1">[\s\S]*?<\/section>/;
const dynamicPanel = `<% if (typeof dge_figures !== "undefined" && dge_figures.length > 0) { %>
      <% dge_figures.forEach(function(fig) {
          var compKey = String(fig.comparison || "comparison").replace(/[^a-zA-Z0-9]/g, "_");
          var maId = "ma-chart-" + compKey;
          var volId = "volcano-chart-" + compKey;
      %>
      <section class="dge-panel" id="dge-panel-<%= compKey %>" data-comp="<%= compKey %>">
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
                <div class="dge-card-actions">
                  <button class="dge-btn dge-chart-control" title="Zoom out" aria-label="Zoom out MA plot" onclick="zoomChart('<%= maId %>', 0.8)" type="button">-</button>
                  <button class="dge-btn dge-chart-control" title="Reset zoom" aria-label="Reset MA plot zoom" onclick="resetChartZoom('<%= maId %>')" type="button">1:1</button>
                  <button class="dge-btn dge-chart-control" title="Zoom in" aria-label="Zoom in MA plot" onclick="zoomChart('<%= maId %>', 1.25)" type="button">+</button>
                  <button class="dge-btn dge-chart-control" title="Full screen" aria-label="Open MA plot full screen" onclick="toggleChartFullscreen('<%= maId %>')" type="button"><svg viewBox="0 0 16 16" fill="none"><path d="M2 6V2h4M10 2h4v4M14 10v4h-4M6 14H2v-4" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
                  <button class="dge-btn dge-chart-control" title="Download PNG" aria-label="Download MA plot" onclick="downloadChart('<%= maId %>', 'MA_Plot_<%= compKey %>.png')" type="button"><svg viewBox="0 0 16 16" fill="none"><path d="M8 2v8m0 0L5 7m3 3l3-3M3 13h10" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
                </div>
              </div>
              <div class="dge-card-body">
                <canvas id="<%= maId %>" style="width:100%; height:100%;"></canvas>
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
                <div class="dge-card-actions">
                  <button class="dge-btn dge-chart-control" title="Zoom out" aria-label="Zoom out volcano plot" onclick="zoomChart('<%= volId %>', 0.8)" type="button">-</button>
                  <button class="dge-btn dge-chart-control" title="Reset zoom" aria-label="Reset volcano plot zoom" onclick="resetChartZoom('<%= volId %>')" type="button">1:1</button>
                  <button class="dge-btn dge-chart-control" title="Zoom in" aria-label="Zoom in volcano plot" onclick="zoomChart('<%= volId %>', 1.25)" type="button">+</button>
                  <button class="dge-btn dge-chart-control" title="Full screen" aria-label="Open volcano plot full screen" onclick="toggleChartFullscreen('<%= volId %>')" type="button"><svg viewBox="0 0 16 16" fill="none"><path d="M2 6V2h4M10 2h4v4M14 10v4h-4M6 14H2v-4" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
                  <button class="dge-btn dge-chart-control" title="Download PNG" aria-label="Download volcano plot" onclick="downloadChart('<%= volId %>', 'Volcano_Plot_<%= compKey %>.png')" type="button"><svg viewBox="0 0 16 16" fill="none"><path d="M8 2v8m0 0L5 7m3 3l3-3M3 13h10" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
                </div>
              </div>
              <div class="dge-card-body">
                <canvas id="<%= volId %>" style="width:100%; height:100%;"></canvas>
              </div>
            </div>
          </div>

          <aside class="dge-explorer" id="dge-explorer">
            <div class="dge-explorer-head">
              <h4>Gene Explorer</h4>
              <div class="dge-search">
                <svg viewBox="0 0 16 16" fill="none"><circle cx="7" cy="7" r="5" stroke="currentColor" stroke-width="1.4"/><path d="M11 11L14.5 14.5" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>
                <input type="text" id="shared-search-<%= compKey %>" placeholder="Search gene symbol&hellip;" autocomplete="off" spellcheck="false">
              </div>
              <p class="dge-helper">Click a row (or a point on either plot) to highlight a gene across both charts. Selections are labeled automatically in the HD export.</p>
              <div class="dge-chips" id="dge-chips-<%= compKey %>"></div>
            </div>
            <div class="dge-table-wrap">
              <table class="dge-gene-table">
                <thead>
                  <tr>
                    <th>Gene</th>
                    <th style="text-align:right">log2 FC</th>
                    <th style="text-align:right">&minus;log10 P</th>
                  </tr>
                </thead>
                <tbody id="shared-tbody-<%= compKey %>"></tbody>
              </table>
            </div>
          </aside>
        </div>
      </section>
      <% }); %>
      <% } %>`;

html = html.replace(panel1Regex, dynamicPanel);

// 4. Remove Comparison2
const panel2Regex = /<section class="dge-panel" id="dge-panel-Comparison2" data-comp="Comparison2">[\s\S]*?<\/section>/;
html = html.replace(panel2Regex, "");

// 5. Replace the static var raw = ... with the dynamic EJS dump inside the script
const rawDataRegex = /var raw = \{"ma":[\s\S]*?\}\]\};/;
html = html.replace(rawDataRegex, `<% if (typeof dge_figures !== "undefined" && dge_figures.length > 0) { %>
    window.dgeData = {};
    <% dge_figures.forEach(function(fig) {
        var compKey = String(fig.comparison || "comparison").replace(/[^a-zA-Z0-9]/g, "_");
    %>
    window.dgeData["<%= compKey %>"] = <%- fig.plot_data_json || "{}" %>;
    <% }); %>
<% } else { %>
    window.dgeData = {};
<% } %>`);

// Update init script to loop through window.dgeData keys
html = html.replace(/var comp = 'Comparison1';/, `Object.keys(window.dgeData).forEach(function(compKey) {\n      var comp = compKey;\n      var raw = window.dgeData[compKey];`);
      
// Fix closing bracket of the new loop
html = html.replace(/function setupShared\(comp\) \{/, `});\n\n  function setupShared(comp) {`);

fs.writeFileSync("templates/files/standalone_dge.ejs", html);
console.log("Success");
