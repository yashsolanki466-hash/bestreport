const fs = require('fs');
const content = fs.readFileSync('templates/files/standalone_dge.ejs', 'utf-8');
const lines = content.split('\n');
const start = lines.findIndex(l => l.includes('<header class="dge-header">'));
const end = lines.findIndex((l, i) => i > start && l.includes('</header>'));
fs.writeFileSync('head_section.txt', lines.slice(start, end + 1).join('\n'));
console.log('Saved to head_section.txt');
