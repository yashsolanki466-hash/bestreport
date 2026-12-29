const fs = require('fs');
['templates/files/sections/01-06-wgs-basics.ejs', 'templates/files/sections/07-wgs-bioinformatics.ejs'].forEach(file => {
    let text = fs.readFileSync(file, 'utf8');
    text = text.replace(/\\\\'/g, "'");
    text = text.replace(/\\\\"/g, '"');
    text = text.replace(/\\\\`/g, '`');
    fs.writeFileSync(file, text);
});
console.log('Successfully fixed escapes.');
