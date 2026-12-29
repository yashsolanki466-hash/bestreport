const fs = require('fs');
let code = fs.readFileSync('src/dataParser.ts', 'utf8');

const regex = /async function parseNovelIsoformsInfo\([\s\S]*?return null;\n}/;

const replacement = `async function parseNovelIsoformsInfo(inputDir: string): Promise<{ count: number; fileName: string } | null> {
  const possibleDirs = [
    path.join(inputDir, '03_transcript_assembly_gtf'),
    path.join(inputDir, 'Data_deliverables', '03_transcript_assembly_gtf'),
    path.join(inputDir, '03_assembly_gtf'),
    path.join(inputDir, '03_assembly'),
    inputDir
  ];

  for (const dir of possibleDirs) {
    if (!(await fs.pathExists(dir))) continue;
    const files = await fs.readdir(dir);

    const targetFile = files.find(f =>
      /novel/i.test(f) && /\\.(gtf|gff|gff3|fa|fasta|txt)$/i.test(f)
    );

    if (targetFile) {
      const filePath = path.join(dir, targetFile);
      try {
        console.log(chalk.gray(\`Parsing novel isoforms from: \${targetFile}...\`));
        let count = 0;
        const isFasta = /\\.(fa|fasta)$/i.test(targetFile);
        const transcriptIds = new Set<string>();
        let hasTranscriptType = false;

        const rl = require('readline').createInterface({
          input: require('fs').createReadStream(filePath),
          crlfDelay: Infinity
        });

        for await (const line of rl) {
          const l = line.trim();
          if (l.length === 0 || l.startsWith('#')) continue;

          if (isFasta) {
            if (l.startsWith('>')) count++;
          } else {
            const parts = l.split('\\t');
            if (parts.length >= 3 && /^(transcript|mRNA)$/i.test(parts[2])) {
              count++;
              hasTranscriptType = true;
            } else if (!hasTranscriptType) {
              const match = l.match(/transcript_id\\s+["']?([^"';]+)["']?/i);
              if (match) {
                transcriptIds.add(match[1]);
              }
            }
          }
        }

        if (!isFasta && count === 0 && transcriptIds.size > 0) {
          count = transcriptIds.size;
        }

        return count > 0 ? { count, fileName: targetFile } : null;
      } catch (e) {
        console.error(chalk.yellow(\`Warning: Could not read \${targetFile}\`), e);
        return null;
      }
    }
  }

  return null;
}`;

if (regex.test(code)) {
    code = code.replace(regex, replacement);
    fs.writeFileSync('src/dataParser.ts', code);
    console.log('Successfully updated parseNovelIsoformsInfo to use streaming.');
} else {
    console.error('Could not find parseNovelIsoformsInfo in dataParser.ts');
}
