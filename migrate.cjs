const fs = require('fs');
const path = require('path');

const codePath = path.join(__dirname, 'fixtures', 'code.html');
const ejsPath = path.join(__dirname, 'templates', 'files', 'standalone_enrichment.ejs');

let codeStr = fs.readFileSync(codePath, 'utf8');
const ejsStr = fs.readFileSync(ejsPath, 'utf8');

// Replace static data with EJS tag
codeStr = codeStr.replace(
  /var enrichmentData = \[\{[\s\S]*\}\];/m,
  'var enrichmentData = <%- JSON.stringify(enrichData) %>;'
);

// Replace comparison options
codeStr = codeStr.replace(
  /<select class="custom-select" id="comp-select" onchange="renderEnrichment\(\)">.*?<\/select>/s,
  `<select class="custom-select" id="comp-select" onchange="renderEnrichment()">
          <% comparisons.forEach(function(c) { %>
            <option value="<%= c %>"><%= c %></option>
          <% }); %>
        </select>`
);

// Replace logo
codeStr = codeStr.replace(
  /<div class="brand-logo-badge">[\s\S]*?<span class="">UNIGENOME<\/span>\s*<\/div>/,
  `<div class="brand-logo-badge">
        <% if (typeof logo_path !== 'undefined' && logo_path) { %>
          <img style="height:32px; width:auto; border-radius:4px;" src="<%= logo_path %>" alt="Logo">
        <% } else { %>
          <div class="brand-icon-box">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"></path>
            </svg>
          </div>
        <% } %>
        <span class="">UNIGENOME</span>
      </div>`
);

// Extract downloadChart from current EJS
const downloadChartMatch = ejsStr.match(/function downloadChart\(canvasId, filename\) \{[\s\S]*?\}\s*\/\* ---------- Init ---------- \*\//);

if (downloadChartMatch) {
  let advancedDownload = downloadChartMatch[0].replace('/* ---------- Init ---------- */', '').trim();
  // Replace simple downloadChart with advanced one
  codeStr = codeStr.replace(/function downloadChart\(canvasId, filename\) \{[\s\S]*?\n    \}/, advancedDownload);
} else {
  console.log("Could not find downloadChart in EJS");
}

fs.writeFileSync(ejsPath, codeStr);
console.log('Migration complete');
