const fs = require('fs');
let content = fs.readFileSync('templates/files/standalone_dge.ejs', 'utf-8');

content = content.replace(/\.dge-panel \{\s*height: 100%;\s*display: none;\s*flex-direction: column;\s*padding: 18px 28px 20px;\s*min-height: 0;\s*animation: dge-fade 0\.28s var\(--ease\);\s*\}/, `.dge-panel {
  flex: 1;
  display: none;
  flex-direction: column;
  padding: 0;
  min-height: 0;
  animation: dge-fade 0.28s var(--ease);
}`);

// Also ensure .dge-main has flex: 1
content = content.replace(/\.dge-main \{ flex: 1; min-height: 0; overflow: hidden; \}/, `.dge-main { flex: 1; display: flex; flex-direction: column; min-height: 0; overflow: hidden; }`);

fs.writeFileSync('templates/files/standalone_dge.ejs', content);
console.log('Fixed flex layout.');
