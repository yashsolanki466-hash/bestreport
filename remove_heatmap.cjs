const fs = require('fs');
let content = fs.readFileSync('templates/files/standalone_dge.ejs', 'utf-8');

// Remove the heatmap tab button
content = content.replace(/<button id="dge-tab-heatmap"[^>]+>Heatmap<\/button>/g, '');

// Remove the plots tab button (since there's only one tab now, we don't need a tab switcher)
// Wait, the user might still want the header to look nice. Let's just remove the tab container entirely if possible, or just the heatmap button.
content = content.replace(/<button id="dge-tab-plots" class="dge-tab-btn"[^>]+>Plots<\/button>/g, '<span style="font-weight: 600; font-size: 14px; padding: 6px 16px;">Interactive Plots</span>');

// Remove heatmap view
content = content.replace(/<div id="heatmap-view"[\s\S]*?<\/div>\s*<\/div>\s*(?=<div id="fullscreen-overlay")/g, '');
// Wait, the regex might be tricky. Let's just remove heatmap-view specifically:
const heatmapViewRegex = /<div id="heatmap-view" style="display: none;[^>]+>[\s\S]*?<img id="heatmap-img"[^>]+>[\s\S]*?<\/div>/;
content = content.replace(heatmapViewRegex, '');

// Remove heatmap references in JS
content = content.replace(/var heatmapImg = document.getElementById\('heatmap-img'\);/g, '');
content = content.replace(/var heatmapTabBtn = document.getElementById\('dge-tab-heatmap'\);/g, '');
content = content.replace(/if \(data\.heatmapSrc\) \{[\s\S]*?\} else \{[\s\S]*?\}/g, '');

// Remove dgeSwitchTab function
content = content.replace(/function dgeSwitchTab\(tabName\) \{[\s\S]*?\n\}/g, '');

fs.writeFileSync('templates/files/standalone_dge.ejs', content);
console.log('Heatmap functionality removed from standalone_dge.ejs');
