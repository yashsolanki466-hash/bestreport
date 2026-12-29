const fs = require('fs');
let text = fs.readFileSync('src/dataParser.ts', 'utf8');

// Add import
if (!text.includes('optimizeImageForWeb')) {
  text = text.replace(
    "import { getAssetsDir, getComponentsDir, getStaticContentPath, PACKAGE_ROOT, getWetLabNotesDocx } from './paths.js';",
    "import { getAssetsDir, getComponentsDir, getStaticContentPath, PACKAGE_ROOT, getWetLabNotesDocx } from './paths.js';\nimport { optimizeImageForWeb } from './imageOptimizer.js';"
  );
}

// Replace line 1395
text = text.replace(
  /tapestation_images = tapeImages\.map\(\(p, idx\) => \{([\s\S]*?)const base64 = fs\.readFileSync\(p\)\.toString\('base64'\);([\s\S]*?)return \{ sample_id: sId, src \};\s*\}\);/,
  `tapestation_images = await Promise.all(tapeImages.map(async (p, idx) => {$1
          const buffer = await fs.readFile(p);
          let finalBuf = buffer;
          let finalExt = ext;
          if (['png', 'jpg', 'jpeg'].includes(ext)) {
             finalBuf = await optimizeImageForWeb(buffer);
             finalExt = 'jpeg';
          }
          const base64 = finalBuf.toString('base64');$2return { sample_id: sId, src };
    }));`
);

// Replace line 1650
text = text.replace(
  /tapestation_images: tapestation_images \? tapestation_images\.map\(\(img: any\) => \{([\s\S]*?)const base64 = fs\.readFileSync\(resolved\)\.toString\('base64'\);\s*src = \`data:image\/\$\{ext\};base64,\$\{base64\}\`;([\s\S]*?)return \{ \.\.\.img, src \};\s*\}\) : \[\],/,
  `tapestation_images: tapestation_images ? await Promise.all(tapestation_images.map(async (img: any) => {$1
             const buffer = await fs.readFile(resolved);
             let finalBuf = buffer;
             let finalExt = ext;
             if (['png', 'jpg', 'jpeg'].includes(ext)) {
               finalBuf = await optimizeImageForWeb(buffer);
               finalExt = 'jpeg';
             }
             const base64 = finalBuf.toString('base64');
             src = \`data:image/\$\{finalExt\};base64,\$\{base64\}\`;$2return { ...img, src };
    })) : [],`
);

fs.writeFileSync('src/dataParser.ts', text);
console.log('Successfully updated dataParser.ts with image compression.');
