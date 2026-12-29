const fs = require('fs');
['templates/files/sections/01-06-wgs-basics.ejs', 'templates/files/sections/07-wgs-bioinformatics.ejs'].forEach(file => {
    let text = fs.readFileSync(file, 'utf8');
    
    // Replace section wrappers
    text = text.replace(/<section id="([^"]+)" class="section-card">[\s\S]*?<div class="section-header">[\s\S]*?(<h2[^>]*>.*?<\/h2>)[\s\S]*?<\/div>[\s\S]*?<div class="section-header-accent"><\/div>[\s\S]*?<div class="section-body">/g, '<div id="$1" class="section">\n  $2');
    
    // Replace closing section tags
    text = text.replace(/<\/section>/g, '</div>');
    
    fs.writeFileSync(file, text);
});
console.log('Successfully refactored section wrappers.');
