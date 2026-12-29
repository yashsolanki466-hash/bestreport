import fs from 'fs';
import path from 'path';
import os from 'os';
import ejs from 'ejs';
import { parseProjectData } from './dist/dataParser.js';

async function test() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'alpha-test-'));
  
  const alphaDir = path.join(tmp, '08_Alpha_diversity');
  fs.mkdirSync(alphaDir, { recursive: true });
  
  // 1x1 transparent png in base64
  const mockPng = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');
  
  fs.writeFileSync(path.join(alphaDir, 'alpha_diversity_plot_ACE.png'), mockPng);
  fs.writeFileSync(path.join(alphaDir, 'alpha_diversity_plot_chao1.png'), mockPng);
  fs.writeFileSync(path.join(alphaDir, 'alpha_diversity_plot_metric_wise.pdf'), 'mock pdf');
  fs.writeFileSync(path.join(alphaDir, 'alpha_diversity_plot_observed_features.png'), mockPng);
  fs.writeFileSync(path.join(alphaDir, 'alpha_diversity_plot.pdf'), 'mock pdf');
  fs.writeFileSync(path.join(alphaDir, 'alpha_diversity_plot_shannon_entropy.png'), mockPng);
  fs.writeFileSync(path.join(alphaDir, 'alpha_diversity_plot_simpson_e.png'), mockPng);

  const data = await parseProjectData(tmp, {}, 'report_16s');

  console.log('--- Alpha Plots Parsed ---');
  console.log('Count:', data.metagenome_alpha_plots ? data.metagenome_alpha_plots.length : 0);
  if (data.metagenome_alpha_plots) {
    data.metagenome_alpha_plots.forEach(p => console.log('  -', p.id, ':', p.metric, '->', p.filename));
  }
  console.log('Fallback alpha plot (is PNG data URI?):', data.metagenome_alpha_plot_src.startsWith('data:image/'));

  // Test rendering in report_16s.ejs
  const templatePath = path.join(process.cwd(), 'templates', 'report_16s.ejs');
  const templateStr = fs.readFileSync(templatePath, 'utf8');
  const rendered = ejs.render(templateStr, data);

  console.log('--- Template Render Checks ---');
  console.log('Has filter toolbar:', rendered.includes('class="alpha-filter-toolbar'));
  console.log('Has switchAlphaPlot onclick:', rendered.includes('switchAlphaPlot('));
  console.log('Has Chao1 tab:', rendered.includes('Chao1'));
  console.log('Has Shannon Entropy tab:', rendered.includes('Shannon Entropy'));
  console.log('Has Observed Features tab:', rendered.includes('Observed Features'));
  console.log('Has ACE tab:', rendered.includes('ACE'));
  console.log('Has Simpson Evenness tab:', rendered.includes('Simpson Evenness'));
  console.log('Does NOT contain .pdf as img src:', !rendered.includes('alpha_diversity_plot.pdf'));

  fs.rmSync(tmp, { recursive: true, force: true });
}

test().then(() => fs.unlinkSync('test_alpha_diversity.mjs'));
