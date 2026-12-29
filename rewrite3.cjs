const fs = require('fs');
let content = fs.readFileSync('templates/files/standalone_dge.ejs', 'utf-8');

// 1. Add CSS for the select wrapper right before </style>
const customCss = `
/* ---------- Dropdown Selector ---------- */
.dge-select-wrapper {
  position: relative;
  display: inline-block;
  min-width: 250px;
}
.dge-select-wrapper select {
  appearance: none;
  -webkit-appearance: none;
  width: 100%;
  padding: 8px 36px 8px 16px;
  border-radius: 8px;
  border: 1px solid var(--line-strong);
  font-size: 14px;
  font-weight: 600;
  font-family: var(--font-ui);
  background: var(--panel);
  color: var(--ink);
  cursor: pointer;
  outline: none;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.05);
  transition: border-color 0.2s var(--ease), box-shadow 0.2s var(--ease), background-color 0.2s var(--ease);
}
.dge-select-wrapper select:hover {
  border-color: var(--accent);
  background-color: var(--paper);
}
.dge-select-wrapper select:focus {
  border-color: var(--accent);
  box-shadow: 0 0 0 3px var(--accent-soft);
}
.dge-select-icon {
  position: absolute;
  right: 14px;
  top: 50%;
  transform: translateY(-50%);
  pointer-events: none;
  color: var(--muted);
  width: 16px;
  height: 16px;
  display: flex;
  align-items: center;
  justify-content: center;
}
`;
if (!content.includes('.dge-select-wrapper')) {
  content = content.replace('</style>', customCss + '\n</style>');
}

// 2. Replace the old inline select styling with the new wrapper markup
content = content.replace(/<div style="display: flex; align-items: center; gap: 10px; border-right: 1px solid var\(--line\); padding-right: 24px;">\s*<label[^>]*>Select Comparison:<\/label>\s*<select class="dge-comp-select" onchange="dgeShowTab\(this\.value\)" style="[^"]*">/g, `<div style="display: flex; align-items: center; gap: 14px; border-right: 1px solid var(--line); padding-right: 28px;">
      <label style="font-size: 12px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.5px; color: var(--muted);">Comparison</label>
      <div class="dge-select-wrapper">
        <select class="dge-comp-select" onchange="dgeShowTab(this.value)">`);

// 3. We also need to insert the svg icon after the select ends.
content = content.replace(/<\/select>\s*<\/div>\s*<!-- Stats -->/g, `</select>
        <div class="dge-select-icon">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"></polyline></svg>
        </div>
      </div>
    </div>
    <!-- Stats -->`);

fs.writeFileSync('templates/files/standalone_dge.ejs', content);
console.log('Dropdown styling updated.');
