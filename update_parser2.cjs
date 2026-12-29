const fs = require('fs');
let text = fs.readFileSync('src/dataParser.ts', 'utf8');

text = text.replace(
  /if \(\['png', 'jpg', 'jpeg'\]\.includes\(ext\)\) \{\s*finalBuf = await optimizeImageForWeb\(buffer\);\s*finalExt = 'jpeg';\s*\}/g,
  `if (['png', 'jpg', 'jpeg'].includes(ext)) {
             const optimized = await optimizeImageForWeb(buffer, ext);
             finalBuf = optimized.buffer;
             finalExt = optimized.ext;
          }`
);

fs.writeFileSync('src/dataParser.ts', text);
console.log('Successfully updated dataParser.ts.');
