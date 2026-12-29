const fs = require('fs');
let content = fs.readFileSync('src/reportGenerator.ts', 'utf8');

const target = `      try {
        spinner.text = 'Parsing project structure and data files...';
        let projectData = await parseProjectData(options.inputDir, options.metadata, options.template);`;

const replacement = `      try {
        const cachePath = path.join(options.inputDir, '.report_cache.json');
        let projectData: ProjectData;
        
        if (options.updateFolder) {
          spinner.text = \`Updating cache for folder: \${options.updateFolder}...\`;
          if (!await fs.pathExists(cachePath)) {
            throw new Error('No cache found. Run a full generation first without --update-folder.');
          }
          const cachedData = await fs.readJson(cachePath);
          projectData = await updateProjectData(options.inputDir, cachedData, options.updateFolder, options.metadata, options.template);
        } else {
          spinner.text = 'Parsing project structure and data files...';
          projectData = await parseProjectData(options.inputDir, options.metadata, options.template);
        }
        
        await fs.writeJson(cachePath, projectData, { spaces: 2 });`;

if (content.includes(target)) {
    content = content.replace(target, replacement);
    fs.writeFileSync('src/reportGenerator.ts', content);
    console.log('Successfully updated src/reportGenerator.ts');
} else {
    console.error('Target not found in src/reportGenerator.ts');
    // let's try finding the line index
    const lines = content.split('\n');
    const parseIndex = lines.findIndex(l => l.includes('let projectData = await parseProjectData(options.inputDir, options.metadata, options.template);'));
    if (parseIndex !== -1) {
        console.log('Found parse at line ' + parseIndex);
        lines.splice(parseIndex - 1, 2, 
            "        const cachePath = path.join(options.inputDir, '.report_cache.json');",
            "        let projectData: ProjectData;",
            "        if (options.updateFolder) {",
            "          spinner.text = `Updating cache for folder: ${options.updateFolder}...`;",
            "          if (!await fs.pathExists(cachePath)) {",
            "            throw new Error('No cache found. Run a full generation first without --update-folder.');",
            "          }",
            "          const cachedData = await fs.readJson(cachePath);",
            "          projectData = await updateProjectData(options.inputDir, cachedData, options.updateFolder, options.metadata, options.template);",
            "        } else {",
            "          spinner.text = 'Parsing project structure and data files...';",
            "          projectData = await parseProjectData(options.inputDir, options.metadata, options.template);",
            "        }",
            "        await fs.writeJson(cachePath, projectData, { spaces: 2 });"
        );
        fs.writeFileSync('src/reportGenerator.ts', lines.join('\n'));
        console.log('Updated via lines fallback');
    }
}
