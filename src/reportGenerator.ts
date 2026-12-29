import { launch, Browser } from 'puppeteer';
import ejs from 'ejs';
import fs from 'fs-extra';
import path from 'path';
import {
  Document,
  Paragraph,
  Packer,
  AlignmentType,
  HeadingLevel,
  TextRun,
  Table,
  TableRow,
  TableCell,
  BorderStyle,
  WidthType,
  ImageRun,
  PageBreak,
  Header,
  Footer,
  SimpleField,
  TableOfContents
} from 'docx';
import chalk from 'chalk';
import ora from 'ora';
import { parseProjectData, updateProjectData, ProjectData } from './dataParser.js';
import { embedAssetsInData, compressPlotData } from './embedAssets.js';
import { toTemplateContext } from './reportModel.js';
import { DEFAULT_TEMPLATE, getTemplateDir, PACKAGE_ROOT } from './paths.js';
import {
  generateExtractionMethodText,
  generateQuantMethodBullets,
  generateConclusionBullets,
  generateNoteText,
  calculateYield,
  normalizePIName,
  formatQCDate
} from './qcRulesEngine.js';
import { QCReport, QCSampleRow } from './types/qcReport.js';

interface GeneratorOptions {
  templateDir?: string;
  headless: boolean;
}

interface GenerateOptions {
  inputDir: string;
  outputName: string;
  formats: string[];
  metadata?: {
    projectId?: string;
    piName?: string;
    clientName?: string;
    client_org?: string;
    logo?: string;
    reference_organism?: string;
    report_date?: string;
    date?: string;
    dgeMethod?: string;
    theme?: 'light' | 'dark';
    heatmap?: string;
    otuCutoff?: string;
    [key: string]: any;
  };
  template?: string;
  embedImages?: boolean;
  updateFolder?: string;
}

interface GenerateResult {
  files: Array<{ path: string; size: number }>;
  duration: number;
}

export class ReportGenerator {
  private options: GeneratorOptions;
  private browser: Browser | null = null;

  constructor(options: GeneratorOptions) {
    this.options = {
      templateDir: options.templateDir ?? getTemplateDir(),
      headless: options.headless
    };
  }

  private async resolveTemplateLocation(templateName: string, templateDir: string): Promise<{ templateDir: string; templateName: string }> {
    const normalizedName = templateName.replace(/\.ejs$/i, '');
    const rootTemplateDir = getTemplateDir();
    const modularTemplateDir = path.join(rootTemplateDir, 'files');

    const candidateDirs = [
      modularTemplateDir,
      templateDir,
      rootTemplateDir
    ].filter((dir, index, arr) => dir && arr.indexOf(dir) === index);

    const candidateNames = [normalizedName];

    for (const dir of candidateDirs) {
      for (const name of candidateNames) {
        const templatePath = path.join(dir, `${name}.ejs`);
        if (await fs.pathExists(templatePath)) {
          return { templateDir: dir, templateName: name };
        }
      }
    }

    return { templateDir, templateName: normalizedName };
  }

  async init(): Promise<void> {
    if (!this.browser) {
      const paths = [
        'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
        'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
        'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
      ];
      
      if (process.env.LOCALAPPDATA) {
        paths.push(path.join(process.env.LOCALAPPDATA, 'Google\\Chrome\\Application\\chrome.exe'));
      }
      
      let chromePath: string | undefined;
      for (const p of paths) {
        if (await fs.pathExists(p)) {
          chromePath = p;
          break;
        }
      }

      const launchOptions: any = {
        headless: this.options.headless,
        args: ['--no-sandbox', '--disable-setuid-sandbox', '--allow-file-access-from-files']
      };

      if (chromePath) {
        launchOptions.executablePath = chromePath;
      }

      this.browser = await launch(launchOptions);
    }
  }

  async close(): Promise<void> {
    if (this.browser) {
      await this.browser.close();
      this.browser = null;
    }
  }

  async generate(options: GenerateOptions): Promise<GenerateResult> {
    const startTime = Date.now();
    const files: Array<{ path: string; size: number }> = [];
    const requestedTemplate = options.template || DEFAULT_TEMPLATE;
    const templateDir = this.options.templateDir!;
    const resolvedTemplate = await this.resolveTemplateLocation(requestedTemplate, templateDir);
    const templateName = resolvedTemplate.templateName;
    const resolvedDir = resolvedTemplate.templateDir;

    const needsPdf = options.formats.includes('pdf');
    const spinner = ora('Analyzing project structure...').start();

    try {
        const cachePath = path.join(options.inputDir, '.report_cache.json');
        let projectData: ProjectData;
        if (options.updateFolder) {
          spinner.text = `Updating cache for folder: ${options.updateFolder}...`;
          if (!await fs.pathExists(cachePath)) {
            throw new Error('No cache found. Run a full generation first without --update-folder.');
          }
          const cachedData = await fs.readJson(cachePath);
          projectData = await updateProjectData(options.inputDir, cachedData, options.updateFolder, options.metadata, options.template);
        } else {
          spinner.text = 'Parsing project structure and data files...';
          projectData = await parseProjectData(options.inputDir, options.metadata, options.template);
        }
        await fs.writeJson(cachePath, projectData, { spaces: 2 });
      
      if (options.embedImages !== false) {
        spinner.text = 'Embedding assets in report data (this may take a while)...';
        projectData = await embedAssetsInData(projectData, options.inputDir);
      }

      const templateContext = toTemplateContext(projectData);
      // MultiQC template extras – only injected when using a multiqc_* template
      if (templateName.startsWith('multiqc_')) {
        const theme = (options as any).metadata?.theme || 'dark';
        (templateContext as any).theme = theme;
        templateContext.mqc_compressed_plotdata = await compressPlotData(projectData);
        (templateContext as any).mqc_config = {
          template_dark_mode: theme === 'dark',
          title: projectData.project_id || 'NGS Report'
        };
      }

      // QC Report template setup
      if (templateName === 'report_qc') {
        const qcJsonPath = path.join(options.inputDir, 'report.json');
        let qcReport: QCReport | null = null;
        if (await fs.pathExists(qcJsonPath)) {
          try {
            qcReport = await fs.readJson(qcJsonPath);
            if (qcReport && (qcReport as any).qc_data) {
              qcReport = (qcReport as any).qc_data;
            }
          } catch {}
        }

        if (qcReport) {
          if (!qcReport.extraction) {
            qcReport.extraction = {
              mode: 'extracted',
              method: qcReport.analyte === 'RNA' ? 'TRIzol extraction method' : 'CTAB extraction method',
              attempts: 1
            };
          }
          if (!qcReport.quant) {
            qcReport.quant = {
              instrument: 'Qubit® 4.0 Fluorometer',
              nanodropIncluded: false
            };
          }
          if (!qcReport.gel) {
            qcReport.gel = {
              agarosePercent: 1.0,
              images: []
            };
          }
          if (!qcReport.extras) {
            qcReport.extras = {};
          }
          if (!qcReport.samples) {
            qcReport.samples = [];
          }
        }

        if (!qcReport) {
          const rawWl = (projectData as any).raw_wet_lab_data || {};
          const qubitRows = (projectData as any).qubit_rows || rawWl.qubit_rows || rawWl.samples || [];
          const laneRows = (projectData as any).lane_rows || rawWl.lane_rows || [];
          const piInfo = normalizePIName(projectData.client_name || projectData.project_pi || rawWl.client_name || 'Sudharson Narayanan');

          const samples: QCSampleRow[] = qubitRows.map((q: any, idx: number) => {
            const sn = idx + 1;
            const sid = Array.isArray(q) ? q[0] : (q.sample_id || q.sampleId || `Sample_${sn}`);
            const conc = Array.isArray(q) ? (q[1] === '-' || q[1] === 'Too Low' ? null : parseFloat(q[1])) : (q.concentration ?? null);
            const vol = Array.isArray(q) ? parseFloat(q[2]) || 50 : (q.volume || 50);
            const rem = Array.isArray(q) ? q[4] : (q.remarks || q.verdict || 'QC PASS');
            const verdict = rem && rem.toUpperCase().includes('FAIL') ? 'FAIL' : (rem && rem.toLowerCase().includes('degraded') ? 'Partially Degraded' : 'PASS');
            const matchingLane = Array.isArray(laneRows) ? laneRows.find((l: any) => (Array.isArray(l) ? l[1] : l.sample_name) === sid) : null;
            const laneId = matchingLane ? (Array.isArray(matchingLane) ? matchingLane[0] : matchingLane.lane_id) : String(sn);

            return {
              sn,
              laneId,
              sampleId: sid,
              poolId: q.pool_id || q.poolId || null,
              concentration: isNaN(conc as number) ? null : conc,
              volume: vol,
              verdict,
              remarks: rem
            };
          });

          const isDna = (projectData.service_type || '').toLowerCase().includes('dna') || 
                        (projectData.service_type || '').toLowerCase().includes('wgs') || 
                        (projectData.service_type || '').toLowerCase().includes('genome');

          qcReport = {
            ngsId: projectData.project_id || rawWl.project_id || 'NGS',
            revision: 0,
            reportDate: formatQCDate(projectData.report_date || rawWl.report_date || '21/05/2026'),
            pi: piInfo,
            sampleType: projectData.sample_type || rawWl.sample_type || (isDna ? 'PELLETED Cell' : 'Tissue'),
            totalSamples: samples.length || 1,
            projectTitle: projectData.service_type || rawWl.service_type || rawWl.project_title || 'Whole Genome Sequencing & Analysis on Illumina Platforms',
            analyte: isDna ? 'DNA' : 'RNA',
            extraction: {
              mode: (rawWl.extraction_mode as any) || 'extracted',
              method: rawWl.extraction_method || (isDna ? 'CTAB extraction method' : 'TRIzol extraction method'),
              attempts: rawWl.extraction_attempts || 1
            },
            quant: {
              instrument: 'Qubit® 4.0 Fluorometer',
              nanodropIncluded: !!rawWl.nanodrop_included
            },
            gel: {
              agarosePercent: 1.0,
              ladder: rawWl.ladder || (isDna ? '100 BP Ladder' : undefined),
              images: [{
                id: 'gel1',
                file: (projectData as any).gel_image_src || rawWl.gel_image || '',
                caption: rawWl.gel_caption || 'Figure 01. QC on 1.0 % agarose gel'
              }]
            },
            showRemarksColumn: rawWl.show_remarks_column !== false,
            samples,
            extras: {
              identification: rawWl.identification || null,
              customNote: rawWl.note || 'N/A'
            }
          };
        }

        const extractionMethodText = generateExtractionMethodText(qcReport);
        const quantBullets = generateQuantMethodBullets(qcReport);
        const conclusionBullets = generateConclusionBullets(qcReport);
        const noteText = generateNoteText(qcReport);
        const processedSamples = qcReport.samples.map(s => ({
          ...s,
          yieldUg: calculateYield(s.concentration, s.volume)
        }));

        const gelImg = qcReport.gel.images[0];
        const gelImages = (qcReport.gel.images || []).filter(g => g && g.file);

        Object.assign(templateContext, {
          ngsId: qcReport.ngsId,
          reportDate: formatQCDate(qcReport.reportDate),
          pi: qcReport.pi,
          sampleType: qcReport.sampleType,
          totalSamples: qcReport.totalSamples,
          projectTitle: qcReport.projectTitle,
          analyte: qcReport.analyte,
          extractionMethodText,
          quantBullets,
          conclusionBullets,
          noteText,
          gelImage: gelImg?.file || (projectData as any).gel_image_src || '',
          gelCaption: gelImg?.caption || 'Figure 01. QC on 1.0 % agarose gel',
          gelImages: gelImages.length > 0 ? gelImages : ((projectData as any).gel_image_src ? [{ id: 'gel1', file: (projectData as any).gel_image_src, caption: gelImg?.caption || 'Figure 01. QC on 1.0 % agarose gel' }] : []),
          gelLadder: qcReport.gel.ladder,
          samples: processedSamples,
          hasPoolId: processedSamples.some(s => s.poolId),
          showRemarksColumn: qcReport.showRemarksColumn,
          nanodropIncluded: qcReport.quant.nanodropIncluded,
          totalPages: 3
        });
      }

      // Interim & Alternate Interim image allocation and normalization
      if (templateName === 'report_interim_creative' || templateName === 'report_interim_paged' || templateName === 'report_interim') {
        const rawWl = (projectData as any).raw_wet_lab_data || {};

        // Helper to convert local images to data URI
        const convertToDataUri = async (srcPath: string): Promise<string> => {
          if (!srcPath || typeof srcPath !== 'string') return '';
          if (srcPath.startsWith('data:') || srcPath.startsWith('http://') || srcPath.startsWith('https://')) return srcPath;
          let p = srcPath;
          if (p.startsWith('file:///')) p = decodeURIComponent(p.replace('file:///', ''));
          else if (p.startsWith('file://')) p = decodeURIComponent(p.replace('file://', ''));
          if (!path.isAbsolute(p)) p = path.resolve(options.inputDir, p);
          try {
            if (await fs.pathExists(p)) {
              const buf = await fs.readFile(p);
              const ext = path.extname(p).toLowerCase().replace('.', '') || 'png';
              const mime = ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg' : `image/${ext}`;
              return `data:${mime};base64,${buf.toString('base64')}`;
            }
          } catch {}
          return srcPath;
        };

        // 1. Resolve gel image src
        if (!templateContext.gel_image_src) {
          templateContext.gel_image_src = (projectData as any).gel_image_src || (projectData as any).gelImage || (projectData as any).gel_image || rawWl.gel_image_src || rawWl.gel_image || (projectData as any).gel?.images?.[0]?.file || '';
        }
        if (!templateContext.gel_image_src2) {
          templateContext.gel_image_src2 = (projectData as any).gel_image_src2 || rawWl.gel_image_src2 || (projectData as any).gel?.images?.[1]?.file || '';
        }

        // Auto-discover image if still missing from disk
        if (!templateContext.gel_image_src) {
          const files = await fs.readdir(options.inputDir).catch(() => []);
          const foundGel = files.find(f => {
            const low = f.toLowerCase();
            return (low.includes('gel') || low.includes('agarose') || low.includes('dna_qc') || low.includes('rna_qc')) && /\.(png|jpe?g|webp)$/i.test(f);
          });
          if (foundGel) {
            templateContext.gel_image_src = path.join(options.inputDir, foundGel);
          }
        }

        if (templateContext.gel_image_src) {
          templateContext.gel_image_src = await convertToDataUri(templateContext.gel_image_src);
          projectData.gel_image_src = templateContext.gel_image_src;
        }
        if (templateContext.gel_image_src2) {
          templateContext.gel_image_src2 = await convertToDataUri(templateContext.gel_image_src2);
          projectData.gel_image_src2 = templateContext.gel_image_src2;
        }

        // 2. Resolve tapestation images
        let tsList: Array<{ sample_id: string; src: string }> = (templateContext.tapestation_images && Array.isArray(templateContext.tapestation_images))
          ? templateContext.tapestation_images
          : (rawWl.tapestation_images || []);

        if (tsList.length === 0) {
          const files = await fs.readdir(options.inputDir).catch(() => []);
          const tapeImgs = files.filter(f => {
            const low = f.toLowerCase();
            return (low.includes('tape') || low.includes('profile') || low.includes('size_dist')) && /\.(png|jpe?g|webp)$/i.test(f);
          });
          tsList = tapeImgs.map((f, i) => {
            const sItem: any = (templateContext.samples && templateContext.samples[i]) ? templateContext.samples[i] : null;
            const sid = sItem ? (sItem.sample_id || sItem.sampleId || String(sItem)) : `Sample ${i + 1}`;
            return {
              sample_id: sid,
              src: path.join(options.inputDir, f)
            };
          });
        }

        templateContext.tapestation_images = await Promise.all(tsList.map(async (ts: any) => ({
          ...ts,
          src: await convertToDataUri(ts.src || ts.file || ts.path || '')
        })));
        projectData.tapestation_images = templateContext.tapestation_images;

        // 3. Resolve logo
        if (!templateContext.logo_path) {
          const defaultLogo = path.join(PACKAGE_ROOT, 'assets', 'logo.png');
          templateContext.logo_path = await convertToDataUri(defaultLogo);
        } else {
          templateContext.logo_path = await convertToDataUri(templateContext.logo_path);
        }
      }

      spinner.text = `Loading template: ${templateName}...`;

      const templatePath = path.join(resolvedDir, `${templateName}.ejs`);
      if (!(await fs.pathExists(templatePath))) {
        throw new Error(`Template not found: ${templatePath}`);
      }

      const templateContent = await fs.readFile(templatePath, 'utf-8');
      spinner.text = 'Rendering HTML content...';
      const html = ejs.render(templateContent, templateContext, { filename: templatePath });

      const htmlPath = path.join(options.inputDir, `${options.outputName}.html`);
      if (options.formats.includes('html')) {
        spinner.text = `Writing HTML report to: ${htmlPath}`;
        await fs.writeFile(htmlPath, html, 'utf-8');
        const stats = await fs.stat(htmlPath);
        files.push({ path: htmlPath, size: stats.size });
      }

      // Generate Standalone Interactive DGE Explorer if data exists
      if (projectData.dge_figures && projectData.dge_figures.length > 0) {
        spinner.text = 'Generating Standalone DGE Explorer...';
        const dgeTemplatePath = path.join(resolvedDir, 'standalone_dge.ejs');
        if (await fs.pathExists(dgeTemplatePath)) {
          const dgeTemplateContent = await fs.readFile(dgeTemplatePath, 'utf-8');
          const dgeHtml = ejs.render(dgeTemplateContent, templateContext, { filename: dgeTemplatePath });
          const dgeOutDir = path.join(options.inputDir, '05_differential_expression_analysis');
          await fs.ensureDir(dgeOutDir);
          const dgeHtmlPath = path.join(dgeOutDir, 'interactive_dge.html');
          await fs.writeFile(dgeHtmlPath, dgeHtml, 'utf-8');
          const dgeStats = await fs.stat(dgeHtmlPath);
          files.push({ path: dgeHtmlPath, size: dgeStats.size });
        }
      }

      // Generate Standalone Interactive Enrichment Explorer if data exists
      if (projectData.func_assets && Array.isArray((projectData.func_assets as any).enrichment_data) && (projectData.func_assets as any).enrichment_data.length > 0) {
        spinner.text = 'Generating Standalone Enrichment Explorer...';
        const enrTemplatePath = path.join(resolvedDir, 'standalone_enrichment.ejs');
        if (await fs.pathExists(enrTemplatePath)) {
          const enrTemplateContent = await fs.readFile(enrTemplatePath, 'utf-8');
          const enrHtml = ejs.render(enrTemplateContent, templateContext, { filename: enrTemplatePath });
          const enrOutDir = path.join(options.inputDir, '08_Significant_DGE_Enrichment');
          await fs.ensureDir(enrOutDir);
          const enrHtmlPath = path.join(enrOutDir, 'interactive_enrichment.html');
          await fs.writeFile(enrHtmlPath, enrHtml, 'utf-8');
          const enrStats = await fs.stat(enrHtmlPath);
          files.push({ path: enrHtmlPath, size: enrStats.size });
        }
      }

      // Generate Standalone Interactive Pathways if data exists
      if (projectData.func_assets && Array.isArray((projectData.func_assets as any).pathways_all) && (projectData.func_assets as any).pathways_all.length > 0) {
        spinner.text = 'Generating Standalone Pathways Explorer...';
        const pathTemplatePath = path.join(resolvedDir, 'standalone_pathways.ejs');
        if (await fs.pathExists(pathTemplatePath)) {
          const pathTemplateContent = await fs.readFile(pathTemplatePath, 'utf-8');
          const pathHtml = ejs.render(pathTemplateContent, templateContext, { filename: pathTemplatePath });
          const pathOutDir = path.join(options.inputDir, '07_Significant_DGE_pathways');
          await fs.ensureDir(pathOutDir);
          const pathHtmlPath = path.join(pathOutDir, 'interactive_pathways.html');
          await fs.writeFile(pathHtmlPath, pathHtml, 'utf-8');
          const pathStats = await fs.stat(pathHtmlPath);
          files.push({ path: pathHtmlPath, size: pathStats.size });
        }
      }
      if (needsPdf) {
        spinner.text = 'Converting to PDF (launching browser)...';
        await this.init();
        const pdfPath = path.join(options.inputDir, `${options.outputName}.pdf`);
        await this.generatePDF(html, pdfPath, options.inputDir);
        const stats = await fs.stat(pdfPath);
        files.push({ path: pdfPath, size: stats.size });
      }

      if (options.formats.includes('docx')) {
        spinner.text = 'Generating Word document...';
        const docxPath = path.join(options.inputDir, `${options.outputName}.docx`);
        await this.generateDOCX(projectData, docxPath, templateName, templateContext);
        const stats = await fs.stat(docxPath);
        files.push({ path: docxPath, size: stats.size });
      }

      spinner.succeed('Report generation complete!');
      return { files, duration: Date.now() - startTime };
    } catch (error) {
      spinner.fail('Report generation failed');
      throw error;
    }
  }

  private async generatePDF(html: string, outputPath: string, basePath: string): Promise<void> {
    if (!this.browser) throw new Error('Browser not initialized');

    const page = await this.browser.newPage();
    page.setDefaultTimeout(180000);
    page.setDefaultNavigationTimeout(180000);

    await page.setViewport({
      width: 1200,
      height: 800,
      deviceScaleFactor: 2
    });
    const tempHtmlPath = path.join(basePath, `.ngs-report-temp-${Date.now()}.html`);

    try {
      await fs.writeFile(tempHtmlPath, html, 'utf-8');
      const fileUrl = `file:///${tempHtmlPath.replace(/\\/g, '/')}`;

      await page.goto(fileUrl, {
        waitUntil: ['load', 'domcontentloaded'],
        timeout: 180000
      });

      await page.waitForFunction('document.fonts.ready', { timeout: 15000 }).catch(() => {});

      await page.evaluate(`(() => {
        return new Promise((resolve) => {
          setTimeout(() => {
            document.querySelectorAll('canvas').forEach((canvas) => {
              try {
                const dataUrl = canvas.toDataURL('image/png');
                const img = document.createElement('img');
                img.src = dataUrl;
                img.style.maxWidth = '100%';
                img.style.height = 'auto';
                if (canvas.parentNode) canvas.parentNode.replaceChild(img, canvas);
              } catch (e) {}
            });
            resolve();
          }, 1500);
        });
      })()`);

      await new Promise((r) => setTimeout(r, 1000));

      const isPagedA4 = (html.includes('QC Report') && html.includes('QC Result')) || html.includes('class="page"');
      await page.pdf({
        path: outputPath,
        format: 'A4',
        printBackground: true,
        preferCSSPageSize: true,
        timeout: 180000,
        margin: isPagedA4 ? { top: '0', right: '0', bottom: '0', left: '0' } : { top: '20mm', right: '15mm', bottom: '20mm', left: '15mm' },
        displayHeaderFooter: !isPagedA4,
        headerTemplate: '<div></div>',
        footerTemplate:
          '<div style="font-size:9px;text-align:center;width:100%;color:#666;font-family:Georgia,serif;">Page <span class="pageNumber"></span> of <span class="totalPages"></span></div>'
      });
    } finally {
      await page.close();
      await fs.remove(tempHtmlPath).catch(() => {});
    }
  }

  private async generateDOCX(data: ProjectData, outputPath: string, templateName?: string, templateContext?: any): Promise<void> {
    if (templateName === 'report_qc') {
      await this.buildQcDocxDocument(data, templateContext, outputPath);
      return;
    }

    const children: any[] = [];
    const wl = (data.static_snippets as any)?.wet_lab || {};
    const effectiveGelSrc = data.gel_image_src || (data as any).gelImage || (data as any).gel_image || (data as any).raw_wet_lab_data?.gel_image_src || (data as any).raw_wet_lab_data?.gel_image || (data as any).gel?.images?.[0]?.file;
    const effectiveGelSrc2 = data.gel_image_src2 || (data as any).raw_wet_lab_data?.gel_image_src2 || (data as any).gel?.images?.[1]?.file;

    // 1. Cover Page
    const coverElements = createCoverPage(data, templateName);
    children.push(...coverElements);
    children.push(new Paragraph({ children: [new PageBreak()] }));

    if (templateName === 'report-comprehensive-refactored') {
      children.push(...createComprehensiveToc());
      children.push(new Paragraph({ children: [new PageBreak()] }));
    }

    // Helper to embed images in paragraphs
    const addImageIfExist = (imageSrc?: string, width = 450, height = 300): boolean => {
      if (!imageSrc) return false;
      const imgInfo = getImageBufferAndType(imageSrc);
      if (!imgInfo) return false;

      children.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          children: [
            new ImageRun({
              data: imgInfo.buffer,
              transformation: {
                width,
                height
              }
            })
          ],
          spacing: { before: 180, after: 180 }
        })
      );
      return true;
    };

    // Conditional render based on templateName
    if (templateName === 'report_interim' || templateName === 'report_interim_creative' || templateName === 'report_interim_paged') {
      // INTERIM REPORT SECTIONS WITH FORMAL LAYOUT matching report_interim.ejs
      
      const isWgs = !!(data.service_type && (
        data.service_type.toLowerCase().includes('wgs') || 
        data.service_type.toLowerCase().includes('whole genome')
      ));
      const isWes = !!(data.service_type && (
        data.service_type.toLowerCase().includes('wes') ||
        data.service_type.toLowerCase().includes('whole exome') ||
        data.service_type.toLowerCase().includes('exome')
      ));
      const isIts = !!(data.service_type && data.service_type.toLowerCase().includes('its'));
      const isDna = isWgs || isWes || isIts || !!(data.service_type && (
        data.service_type.toLowerCase().includes('16s') || 
        data.service_type.toLowerCase().includes('dna') || 
        data.service_type.toLowerCase().includes('metagenome') ||
        data.service_type.toLowerCase().includes('genome') ||
        data.service_type.toLowerCase().includes('wes') ||
        data.service_type.toLowerCase().includes('exome')
      ));
      const sampleLabel = isDna ? "DNA" : "RNA";

      let wl = { ...((data.static_snippets as any)?.wet_lab || {}) };
      if (isWgs || isWes || isDna) {
        for (const k in wl) {
          if (typeof wl[k] === 'string') {
            wl[k] = wl[k].replace(/\bmRNA\b/g, 'DNA').replace(/\bRNA\b/g, 'DNA').replace(/\brna\b/g, 'dna');
          }
        }
      }
      if (wl.cluster_generation) {
        wl.cluster_generation = wl.cluster_generation.replace(/Novaseq 6000/gi, isIts ? 'Miseq platform' : 'Novaseq X Plus');
      }

      // 1. Table of Contents Page (Page 2)
      children.push(
        new Paragraph({
          spacing: { before: 240, after: 360 },
          border: {
            bottom: {
              style: BorderStyle.SINGLE,
              size: 8,
              color: "0F2547",
              space: 6
            }
          },
          children: [
            new TextRun({
              text: "Table of Contents",
              bold: true,
              font: "Times New Roman",
              size: 32,
              color: "0F2547"
            })
          ]
        })
      );

      const resultsTitle = isDna ? "Results (DNA QC & Qubit)" : "Results (RNA QC & Qubit)";
      const tocItems = [
        { num: "1.", title: "Project Details & Sample Details", page: "Page 3" },
        { num: "2.", title: "Methods", page: "Page 4" },
        { num: "3.", title: resultsTitle, page: "Page 5" },
        { num: "4.", title: "Library QC (TapeStation)", page: "Page 6" },
        { num: "5.", title: "Conclusions", page: "Page 7" }
      ];

      const tocTableRows: TableRow[] = tocItems.map((item) => {
        return new TableRow({
          children: [
            new TableCell({
              width: { size: 5, type: WidthType.PERCENTAGE },
              borders: {
                top: { style: BorderStyle.NONE },
                bottom: { style: BorderStyle.SINGLE, size: 4, color: "EDF0F4" },
                left: { style: BorderStyle.NONE },
                right: { style: BorderStyle.NONE }
              },
              margins: { top: 120, bottom: 120, left: 60, right: 60 },
              children: [
                new Paragraph({
                  children: [
                    new TextRun({ text: item.num, bold: true, font: "Times New Roman", size: 20, color: "0F2547" })
                  ]
                })
              ]
            }),
            new TableCell({
              width: { size: 80, type: WidthType.PERCENTAGE },
              borders: {
                top: { style: BorderStyle.NONE },
                bottom: { style: BorderStyle.SINGLE, size: 4, color: "EDF0F4" },
                left: { style: BorderStyle.NONE },
                right: { style: BorderStyle.NONE }
              },
              margins: { top: 120, bottom: 120, left: 60, right: 60 },
              children: [
                new Paragraph({
                  children: [
                    new TextRun({ text: item.title, font: "Times New Roman", size: 20, color: "1C2430" })
                  ]
                })
              ]
            }),
            new TableCell({
              width: { size: 15, type: WidthType.PERCENTAGE },
              borders: {
                top: { style: BorderStyle.NONE },
                bottom: { style: BorderStyle.SINGLE, size: 4, color: "EDF0F4" },
                left: { style: BorderStyle.NONE },
                right: { style: BorderStyle.NONE }
              },
              margins: { top: 120, bottom: 120, left: 60, right: 60 },
              children: [
                new Paragraph({
                  alignment: AlignmentType.RIGHT,
                  children: [
                    new TextRun({ text: item.page, font: "Times New Roman", size: 20, color: "5B6B7F" })
                  ]
                })
              ]
            })
          ]
        });
      });

      children.push(new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: tocTableRows
      }));
      children.push(new Paragraph({ spacing: { after: 240 } }));
      children.push(new Paragraph({ children: [new PageBreak()] }));

      // Section 1: Project Details & Sample Details
      children.push(createHeading("1. Project Details & Sample Details", HeadingLevel.HEADING_1));
      children.push(createParagraph(`This interim report outlines the status of ${sampleLabel} extraction, quality control, and library preparation for the project ${data.project_id}.`));
      
      const specHeaders = ["Parameter", "Value"];
      const specRows = [
        ["Service Type", data.service_type || "Transcriptome Sequencing"],
        ["Platform", data.platform || "Illumina Novaseq X Plus"],
        ["Read Length", data.read_length || "2 X 150 PE"],
        ["Data Throughput", data.data_throughput || "~06GB / Sample"],
        ["Type of Sample", data.sample_type || "Leaf"],
        ["No. of Samples", String(data.sample_count)],
        ["Samples ID of Libraries Prepared", data.samples.join(', ')],
        ["Shipping Condition", data.shipping_condition || "NA"],
        ["No. of Libraries Prepared", data.no_of_libraries_prepared || String(data.sample_count)]
      ];
      children.push(createStyledTable(specHeaders, specRows));

      // Section 2: Methods
      children.push(new Paragraph({ children: [new PageBreak()] }));
      children.push(createHeading("2. Methods", HeadingLevel.HEADING_1));
      
      // 2.1 Extraction and Quantitative analysis
      const rawIsoHeader = wl.rna_isolation_qc_header || `Extraction and Quantitative analysis of ${sampleLabel}:`;
      const cleanIsoHeader = rawIsoHeader.replace(/^(?:\d+\.\d+\s*)?/, '').trim();
      children.push(createHeading("2.1 " + cleanIsoHeader, HeadingLevel.HEADING_2));
      const isolationText = wl.rna_isolation_qc || 
        (isWgs
          ? "DNA was extracted from samples using standard DNA extraction kit. DNA quantity was measured using Qubit® 4.0 fluorometer and quality was analyzed by agarose gel electrophoresis."
          : (isWes
            ? "DNA was extracted from tissue sample using DNeasy Blood & Tissue Kit (Cat no. / ID. 69504). DNA quantity was measured using Qubit® 4.0 fluorometer and quality was analyzed by agarose gel electrophoresis."
            : (isIts
              ? "DNA samples were extracted from soil using Alexgen Soil DNA Kit. (Cat. No. 1008). DNA quantity was measured using Qubit® 4.0 fluorometer and quality. Isolated DNA were amplified with ITS Specific Primer (ITS1 and ITS4) amplicon were analyzed by gel electrophoresis."
              : (isDna 
                ? "DNA was extracted from Soil Samples using Alexgen Soil DNA Kit. (Cat. No. 1008). DNA quantity was measured using Qubit® 4.0 fluorometer and DNA sample was amplified using 16s primer set and analyzed by gel electrophoresis."
                : "RNA was extracted from samples using standard methods. RNA quantity was measured using Qubit® 4.0 fluorometer and quality analyzed on 1% agarose gel."))));
      children.push(createParagraph(isolationText));

      // 2.2 Preparation of Library
      const rawPrepHeader = wl.library_preparation_header || "Preparation of Library:";
      const cleanPrepHeader = rawPrepHeader.replace(/^(?:\d+\.\d+\s*)?/, '').trim();
      children.push(createHeading("2.2 " + cleanPrepHeader, HeadingLevel.HEADING_2));
      const libraryPrepText = wl.library_preparation || 
        (isWgs
          ? "The paired-end sequencing library was prepared using Twist NGS Library Preparation Kits for Illumina® (CAT No. /ID 104119). DNA was enzymatically sheared, end-repaired, and adapter ligated followed by PCR amplification and validation on Agilent TapeStation."
          : (isWes
            ? "The exome libraries were prepared using Twist Bioscience 2.0 (CAT# 104207). Briefly, 50ng of high quality genomic DNA of each sample was taken as input material for library preparation. DNA was enzymatically sheared into smaller fragments followed by continuous step of end-repair and A-tailing where an ‘A’ is added to the 3’ ends making the DNA fragments ready for adapter ligation. Following this step, Illumina specific adapters are ligated to both ends of the DNA fragments. Eight samples were pooled together to perform exome capture using Twist Bioscience probe kit which spans a target region of the human genome with design size of 50 Mb. Final amplification reaction is performed for enriching the exonic region followed by quality check using TapeStation."
            : (isIts
              ? "The amplicon library was prepared using Nextera XT Index Kit (Illumina Inc.) as per the 16S Metagenomic Sequencing Library preparation protocol Primers for the amplification of the ITS2 hyper-variable region we are using following primers.\n\nITS2-Forward PCR Forward Primer\nTCGTCGGCAGCGTCAGATGTGTATAAGAGACAGGCATCGATGAAGAACGCAGC\n\nITS2-Reverse PCR Reverse Primer\nGTCTCGTGGGCTCGGAGATGTGTATAAGAGACAGTCCTCCGCTTATTGATATGC\n\nAfterwards, PCR products were purified by using Ampure XP beads. The purified amplicons were subjected to index PCR using Nextera XT indices kit. The resulting indexed amplicons were purified using AmPure XP beads and checked on Agilent tapestation. Libraries were quantified Qubit Fluorometer 4.0 using Qubit 1xdsDNA HS Assay kit (Invitrogen Technologies)."
              : (isDna 
                ? "The V3-V4 (Product size ~459bp) region of 16s RNA gene was amplified using specific primers. PCR amplified product was re-amplified using Index Primers for library preparation (Amplicon libraries). Validation of Amplicon library was performed on Agilent 4150 TapeStation."
                : "The paired-end sequencing library was prepared using NEBNext® Ultra™ RNA Library Prep Kit for Illumina. (NEB #E7770). mRNA enrichment was performed, fragmented, and subjected to cDNA synthesis and adapter ligation."))));
      children.push(createParagraph(libraryPrepText));

      // 2.3 QC on TapeStation
      const rawQcHeader = wl.library_qc_header || "Quantity and quality check (QC) of library on Agilent Tape Station 4150:";
      const cleanQcHeader = rawQcHeader.replace(/^(?:\d+\.\d+\s*)?/, '').trim();
      children.push(createHeading("2.3 " + cleanQcHeader, HeadingLevel.HEADING_2));
      const libraryQcText = wl.library_qc || 
        "The amplified libraries were analyzed on TapeStation 4150 (Agilent Technologies) using High Sensitivity D1000 ScreenTape® as per manufacturer's instructions.";
      children.push(createParagraph(libraryQcText));

      // 2.4 Cluster Generation and Sequencing (if present)
      if (wl.cluster_generation && wl.cluster_generation.trim()) {
        const rawClusterHeader = wl.cluster_generation_header || "Cluster Generation and Sequencing:";
        const cleanClusterHeader = rawClusterHeader.replace(/^(?:\d+\.\d+\s*)?/, '').trim();
        children.push(createHeading("2.4 " + cleanClusterHeader, HeadingLevel.HEADING_2));
        const clusterText = ((isWgs || isWes || isDna) ? wl.cluster_generation.replace(/\bm?RNA\b/g, 'DNA') : wl.cluster_generation).replace(/Novaseq 6000/gi, isIts ? 'Miseq platform' : 'Novaseq X Plus');
        children.push(createParagraph(clusterText));
      }

      // Section 3: Results
      children.push(new Paragraph({ children: [new PageBreak()] }));
      children.push(createHeading(`3. Results (${sampleLabel} QC & Qubit)`, HeadingLevel.HEADING_1));
      
      // 3.1 Gel QC
      children.push(createHeading(`3.1 ${sampleLabel} QC using Agarose Gel`, HeadingLevel.HEADING_2));
      children.push(createParagraph(
        isDna 
          ? "DNA quality was validated using Agarose Gel electrophoresis to ensure intact genomic DNA/amplicon bands."
          : "RNA quality was validated using 1% Agarose Gel electrophoresis to ensure intact ribosomal RNA bands (28S and 18S)."
      ));
      
      // Embed Gel QC Image
      const effectiveGelSrc = data.gel_image_src || (data as any).gelImage || (data as any).gel_image || (data as any).raw_wet_lab_data?.gel_image_src || (data as any).raw_wet_lab_data?.gel_image || (data as any).gel?.images?.[0]?.file;
      const effectiveGelSrc2 = data.gel_image_src2 || (data as any).raw_wet_lab_data?.gel_image_src2 || (data as any).gel?.images?.[1]?.file;
      if (effectiveGelSrc) {
        addImageIfExist(effectiveGelSrc, 400, 250);
        children.push(
          new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [
              new TextRun({
                text: effectiveGelSrc2 ? `Figure 1.1: ${sampleLabel} QC on Agarose Gel` : `Figure 1: ${sampleLabel} QC on Agarose Gel`,
                font: "Times New Roman",
                size: 18,
                color: "5B6B7F",
                italics: true
              })
            ],
            spacing: { before: 120, after: 240 }
          })
        );
      }

      if (effectiveGelSrc2) {
        addImageIfExist(effectiveGelSrc2, 400, 250);
        children.push(
          new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [
              new TextRun({
                text: `Figure 1.2: ${sampleLabel} QC on Agarose Gel (continued)`,
                font: "Times New Roman",
                size: 18,
                color: "5B6B7F",
                italics: true
              })
            ],
            spacing: { before: 120, after: 240 }
          })
        );
      }

      // Lane Mapping Table
      if (data.lane_mapping && data.lane_mapping.rows && data.lane_mapping.rows.length > 0) {
        children.push(createParagraph("Lane ID to Sample Name Mapping:", { bold: true }));
        children.push(createStyledTable(data.lane_mapping.headers, data.lane_mapping.rows));
        children.push(new Paragraph({ spacing: { after: 180 } }));
      }
      
      // 3.2 Qubit Quantification Data
      children.push(createHeading("3.2 Qubit Quantification Data", HeadingLevel.HEADING_2));
      children.push(createParagraph(`Table 3.2 outlines the quantitative analysis of the ${sampleLabel} samples as measured by Qubit fluorometer:`));
      
      let qHeaders: string[] = [];
      let qRows: string[][] = [];
      const qData = data.qubit_data as any;

      if (qData) {
        if (qData.headers && qData.rows) {
          qHeaders = ["S.N.", ...qData.headers];
          qRows = qData.rows.map((row: any[], idx: number) => [String(idx + 1), ...row.map(cell => String(cell || ''))]);
        } else if (Array.isArray(qData) && qData.length > 0) {
          qHeaders = ["S.N.", "Sample ID", "Conc. (ng/µL)", "Volume (µL)", "Yield (µg)", "Remarks"];
          qRows = qData.map((q: any, idx: number) => [
            String(idx + 1),
            q.sample_id || "",
            q.conc || "N/A",
            q.vol || "N/A",
            q.yield || "N/A",
            q.remarks || ""
          ]);
        }
      }

      if (qHeaders.length > 0 && qRows.length > 0) {
        children.push(createStyledTable(qHeaders, qRows));
      } else {
        children.push(createParagraph("No Qubit data available.", { italic: true }));
      }

      // Section 4: Library QC
      children.push(new Paragraph({ children: [new PageBreak()] }));
      children.push(createHeading("4. Quantity and quality check (QC) of library on Agilent Tape Station 4150", HeadingLevel.HEADING_1));
      
      children.push(createHeading("4.1 TapeStation 4150 Profiles of Library:", HeadingLevel.HEADING_2));
      children.push(createParagraph("Agilent High Sensitivity D1000 ScreenTape® profiles for prepared libraries are shown below:"));
      
      if (data.tapestation_images && data.tapestation_images.length > 0) {
        let figCount = 2;
        for (const img of data.tapestation_images) {
          children.push(createParagraph(`Sample Profile: ${img.sample_id}`, { bold: true, spacingAfter: 60 }));
          addImageIfExist(img.src, 450, 200);
          children.push(
            new Paragraph({
              alignment: AlignmentType.CENTER,
              children: [
                new TextRun({
                  text: `Figure ${figCount}: Agilent TapeStation Size Distribution Profile for sample ${img.sample_id}`,
                  font: "Times New Roman",
                  size: 18,
                  color: "5B6B7F",
                  italics: true
                })
              ],
              spacing: { before: 120, after: 240 }
            })
          );
          figCount++;
        }
      } else {
        children.push(createParagraph("TapeStation profile images not supplied or embedded.", { italic: true }));
      }

      // Section 5: Conclusions
      children.push(new Paragraph({ children: [new PageBreak()] }));
      
      const rawConcHeader = wl.conclusions_header || "Conclusions";
      const cleanConcHeader = rawConcHeader.replace(/^(?:\d+\s*)?/, '').trim();
      children.push(createHeading("5. " + cleanConcHeader, HeadingLevel.HEADING_1));

      if (data.conclusions && data.conclusions.length > 0) {
        for (let c of data.conclusions) {
          if ((isWgs || isWes || isDna) && typeof c === 'string') {
            c = c.replace(/\bmRNA\b/g, 'DNA').replace(/\bRNA\b/g, 'DNA');
          }
          children.push(createParagraph("•  " + c));
        }
      } else {
        const defaultKit = isWgs 
          ? "Twist NGS Library Preparation Kits for Illumina® (CAT No. /ID 104119)"
          : (isWes
            ? "Twist Bioscience 2.0 (CAT# 104207)"
            : (isDna 
              ? "Nextera XT DNA Library Preparation Kit" 
              : "KAPA mRNA HyperPrep Kit for Illumina (CAT #KK8581)"));
        children.push(createParagraph("•  The libraries were prepared from the samples by " + (data.library_kit || defaultKit) + "."));
        children.push(createParagraph("•  The average size of libraries is in range of " + (data.size_range || "330bp to 360bp") + " for all samples."));
        const plat = (data.platform && data.platform.includes('6000')) ? data.platform.replace(/6000/g, 'X Plus') : (data.platform || "Illumina Novaseq X Plus");
        children.push(createParagraph("•  The libraries will be sequenced on " + plat + " platform using " + (data.chemistry || "2x150 bp PE") + " chemistry."));
      }

      children.push(new Paragraph({ spacing: { before: 360, after: 360 } }));
      children.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          children: [
            new TextRun({
              text: "[END OF INTERIM REPORT]",
              bold: true,
              font: "Times New Roman",
              size: 20,
              color: "5B6B7F"
            })
          ]
        })
      );
      // [Signature Block removed as requested]

    } else if (templateName === 'report_16s') {
      // 16S METAGENOME REPORT SECTIONS

      if (data.has_interim) {
        // 1. Project Details
        children.push(createHeading("1. Project Details", HeadingLevel.HEADING_1));
        const specHeaders = ["Specification", "Detail"];
        const specRows = [
          ["Project ID", data.project_id],
          ["Service Type", data.service_type || "16S Metagenome Sequencing & Analysis"],
          ["Sequencing Platform", data.platform || "Illumina Novaseq X Plus"],
          ["Read Length", data.read_length || "2 X 150 PE"],
          ["Data Throughput", data.data_throughput || "~06GB / Sample"],
          ["No. of Samples", String(data.sample_count)]
        ];
        children.push(createStyledTable(specHeaders, specRows));

        // 2. Sample Details
        children.push(createHeading("2. Sample Details", HeadingLevel.HEADING_1));
        let qHeadersComp: string[] = [];
        let qRowsComp: string[][] = [];
        const qDataComp = data.qubit_data as any;

        if (qDataComp) {
          if (qDataComp.headers && qDataComp.rows) {
            qHeadersComp = ["S.N.", ...qDataComp.headers];
            qRowsComp = qDataComp.rows.map((row: any[], idx: number) => [String(idx + 1), ...row.map(cell => String(cell || ''))]);
          } else if (Array.isArray(qDataComp) && qDataComp.length > 0) {
            qHeadersComp = ["S.N.", "Sample ID", "Conc. (ng/µL)", "Volume (µL)", "Yield (ng)", "Remarks"];
            qRowsComp = qDataComp.map((q: any, idx: number) => [
              String(idx + 1),
              q.sample_id || "",
              q.conc || "N/A",
              q.vol || "N/A",
              q.yield || "N/A",
              q.remarks || ""
            ]);
          }
        }

        if (qHeadersComp.length > 0 && qRowsComp.length > 0) {
          children.push(createStyledTable(qHeadersComp, qRowsComp));
        } else {
          children.push(createParagraph("No Qubit data available.", { italic: true }));
        }

        // 3. Methods
        children.push(createHeading("3. Methods", HeadingLevel.HEADING_1));
        children.push(createHeading("Isolation and Quantitative analysis of DNA", HeadingLevel.HEADING_2));
        children.push(createParagraph(wl.rna_isolation_qc || "DNA was extracted from Soil Samples using Alexgen Soil DNA Kit. (Cat. No. 1008). DNA quantity was measured using Qubit® 4.0 fluorometer and DNA sample was amplified using 16s primer set and analyzed by gel electrophoresis."));
        
        children.push(createHeading("Preparation of Library", HeadingLevel.HEADING_2));
        children.push(createParagraph(wl.library_preparation || "The V3-V4 (Product size ~459bp) region of 16s RNA gene was amplified using specific primers. PCR amplified product was re-amplified using Index Primers for library preparation (Amplicon libraries). Validation of Amplicon library was performed on Agilent 4150 TapeStation."));

        // 4. Results & Library QC
        children.push(createHeading("4. Results & Library QC", HeadingLevel.HEADING_1));
        if (data.lane_mapping && data.lane_mapping.rows && data.lane_mapping.rows.length > 0) {
          children.push(createStyledTable(data.lane_mapping.headers, data.lane_mapping.rows));
        }
        if (effectiveGelSrc) {
          addImageIfExist(effectiveGelSrc, 400, 250);
        }
        if (effectiveGelSrc2) {
          addImageIfExist(effectiveGelSrc2, 400, 250);
        }
        
        if (data.tapestation_images && data.tapestation_images.length > 0) {
          children.push(createHeading("TapeStation Profiles", HeadingLevel.HEADING_2));
          for (const img of data.tapestation_images) {
            children.push(createParagraph(`Sample: ${img.sample_id}`, { bold: true }));
            addImageIfExist(img.src, 450, 180);
          }
        }
      }

      const secDataGenNum = data.has_interim ? "5" : "1";
      const secBioinfoNum = data.has_interim ? "6" : "2";
      const secDelivNum = data.has_interim ? "7" : "3";

      // Data Generation (Table 1: Raw reads stats)
      children.push(createHeading(`${secDataGenNum}. Data Generation`, HeadingLevel.HEADING_1));
      children.push(createParagraph("Table 1 provides raw sequencing data statistics generated for each sample:"));
      if (data.metagenome_raw_stats && data.metagenome_raw_stats.length > 0) {
        const rawHeaders = ["Sample ID", "PE seq", "Total reads", "Avg len", "Data (bp)", "Data (MB)"];
        const rawRows = data.metagenome_raw_stats.map(row => [
          String(row.sample_id ?? ''),
          String(row.pe_seq ?? ''),
          String(row.total_reads ?? ''),
          String(row.avg_len ?? ''),
          String(row.data_bp ?? ''),
          String(row.data_mb ?? '')
        ]);
        children.push(createStyledTable(rawHeaders, rawRows));
      }

      // Bioinformatics Analysis
      children.push(createHeading(`${secBioinfoNum}. Bioinformatics Analysis`, HeadingLevel.HEADING_1));
      children.push(createCalloutBox("QIIME2 is a next-generation microbiome bioinformatics platform that is extensible, free, open source, and micro-analytically transparent. It enables researchers to perform microbiome analysis starting with raw sequencing data.", "QIIME2 Pipeline Overview"));

      // Feature Summary
      children.push(createHeading(`${secBioinfoNum}.1 Denoised Feature Summary`, HeadingLevel.HEADING_2));
      children.push(createParagraph("Table 2 lists the features/OTUs identified per sample post join-filtering and deblur denoising:"));
      if (data.metagenome_feature_summary && data.metagenome_feature_summary.length > 0) {
        const featHeaders = ["Sample ID", "PE seq", "Joined/Filtered", "Denoised", "Filtered Seq", "OTUs"];
        const featRows = data.metagenome_feature_summary.map(row => [
          String(row.sample_id ?? ''),
          String(row.pe_seq ?? ''),
          String(row.joined_filtered ?? ''),
          String(row.denoised ?? ''),
          String(row.filtered_seq ?? ''),
          String(row.filtered_features ?? '')
        ]);
        children.push(createStyledTable(featHeaders, featRows));
      }

      // Taxonomy Distribution (Phylum)
      children.push(createHeading(`${secBioinfoNum}.2 Taxonomy Abundance Profile`, HeadingLevel.HEADING_2));
      children.push(createParagraph("Relative abundance of phyla across all samples:"));
      if (data.metagenome_taxonomy_distribution) {
        children.push(createStyledTable(data.metagenome_taxonomy_distribution.headers, data.metagenome_taxonomy_distribution.rows));
      }
      addImageIfExist(data.metagenome_phylum_chart_src, 450, 250);

      // Feature/OTU Heatmap
      children.push(createHeading(`${secBioinfoNum}.3 OTU Distribution Heatmap`, HeadingLevel.HEADING_2));
      const cutoffVal = data.metagenome_heatmap_cutoff || '10000';
      children.push(createParagraph(`Feature heatmap at different sequence cutoffs is provided in data deliverables entitled "06_Feature_heatmap". However, one heatmap of OTUs having minimum ${cutoffVal} sequence is provided in figure below for visualization purpose:`));
      addImageIfExist(data.metagenome_heatmap_src, 450, 300);

      // Alpha Diversity
      children.push(createHeading(`${secBioinfoNum}.4 Alpha Diversity`, HeadingLevel.HEADING_2));
      children.push(createParagraph("Table 3 lists Chao1, Shannon, and Observed Features alpha-diversity indices:"));
      if (data.metagenome_alpha_diversity && data.metagenome_alpha_diversity.length > 0) {
        const alphaHeaders = ["Sample ID", "Chao1", "Shannon", "Observed Features"];
        const alphaRows = data.metagenome_alpha_diversity.map(row => [
          String(row.sample_id ?? ''),
          String(row.chao1 ?? ''),
          String(row.shannon ?? ''),
          String(row.observed_features ?? '')
        ]);
        children.push(createStyledTable(alphaHeaders, alphaRows));
      }
      if (data.metagenome_alpha_plots && data.metagenome_alpha_plots.length > 0) {
        for (const p of data.metagenome_alpha_plots) {
          children.push(createParagraph(`Alpha Diversity Plot: ${p.metric}`, { bold: true }));
          addImageIfExist(p.src, 450, 250);
        }
      } else {
        addImageIfExist(data.metagenome_alpha_plot_src, 450, 250);
      }

      // Rarefaction
      children.push(createHeading(`${secBioinfoNum}.5 Rarefaction Curves`, HeadingLevel.HEADING_2));
      addImageIfExist(data.metagenome_rarefaction_src, 450, 250);

      let subSecNum = 6;
      
      // Beta Diversity (Conditional)
      if (data.metagenome_beta_matrix || data.metagenome_pcoa_src) {
        children.push(createHeading(`${secBioinfoNum}.${subSecNum} Beta Diversity`, HeadingLevel.HEADING_2));
        children.push(createParagraph("Bray-Curtis distance matrix showing dissimilarity between samples:"));
        if (data.metagenome_beta_matrix) {
          children.push(createStyledTable(data.metagenome_beta_matrix.headers, data.metagenome_beta_matrix.rows));
        }
        addImageIfExist(data.metagenome_pcoa_src, 450, 250);
        subSecNum++;
      }

      // Krona Graph (6.6 or 6.7)
      children.push(createHeading(`${secBioinfoNum}.${subSecNum} Krona Interaction Representation`, HeadingLevel.HEADING_2));
      addImageIfExist(data.metagenome_krona_src, 450, 280);

      // Deliverables
      children.push(createHeading(`${secDelivNum}. Data Deliverables`, HeadingLevel.HEADING_1));
      children.push(createParagraph("The following folder structure outlines the files delivered for the metagenome sequencing project:"));
      if (data.deliverables_tree) {
        children.push(new Paragraph({
          children: [new TextRun({ text: data.deliverables_tree, font: "Courier New", size: 16 })],
          spacing: { before: 120, after: 120 }
        }));
      }

    } else if (templateName === 'report_comprehensive') {
      buildLegacyComprehensiveDocxSections(data, children, addImageIfExist);
    } else {
      // COMPREHENSIVE TRANSCRIPTOME REPORT SECTIONS (DEFAULT)
      // Keep this order synchronized with templates/files/report-comprehensive-refactored.ejs.
      const snippets = (data.static_snippets || {}) as any;
      const wetLab = snippets.wet_lab || {};
      const bioinformatics = snippets.bioinformatics || {};
      const workflow = snippets.workflow || {};
      const reference = snippets.reference || {};
      const assembly = snippets.assembly || {};
      const dge = snippets.dge || {};
      const funcAssets = (data.func_assets || {}) as any;
      const dgeSecNum = data.novel_isoforms_count && data.novel_isoforms_count > 0 ? 8 : 7;
      const correlationSecNum = dgeSecNum + 1;
      const createHeading = createEditorialHeading;
      const createParagraph = createEditorialParagraph;
      const createStyledTable = createEditorialTable;

      const addSectionBreak = () => children.push(new Paragraph({ children: [new PageBreak()] }));
      const addTableTitle = (title: string) => children.push(new Paragraph({
        spacing: { before: 160, after: 100 },
        children: [new TextRun({ text: title.toUpperCase(), bold: true, font: "Arial", size: 18, color: "2B6CB0" })]
      }));
      const addTable = (title: string, headers: string[], rows: string[][], emptyLabel = 'No data available') => {
        addTableTitle(title);
        const safeRows = rows.length > 0 ? rows : [headers.map((_, index) => index === 0 ? emptyLabel : '')];
        children.push(createStyledTable(headers, safeRows));
      };
      const addFigure = (src: string | undefined, caption: string, width = 450, height = 300) => {
        if (src && addImageIfExist(src, width, height)) {
          children.push(createFigureCaption(caption));
        }
      };
      const rowsFromTable = (table: any): string[][] => Array.isArray(table?.rows)
        ? table.rows.map((row: any[]) => row.map((cell) => String(cell ?? '')))
        : [];
      const headersFromTable = (table: any, fallback: string[]): string[] => Array.isArray(table?.headers) && table.headers.length > 0
        ? table.headers.map((header: unknown) => String(header))
        : fallback;

      // 1. Project Details
      children.push(createHeading("1. Project Details", HeadingLevel.HEADING_1));
      addTable("Table 1.1: Project Specifications", ["Parameter", "Value"], [
        ["Project ID", data.project_id],
        ["Service Type", data.service_type || "Transcriptome Sequencing"],
        ["Platform", data.platform || "Illumina Novaseq X Plus"],
        ["Read Length", data.read_length || "2 X 150 PE"],
        ["Data Throughput", data.data_throughput || "~06GB / Sample"]
      ]);

      // 2. Sample Details
      addSectionBreak();
      children.push(createHeading("2. Sample Details", HeadingLevel.HEADING_1));
      const qData = data.qubit_data as any;
      const qHeaders = qData?.headers ? ["S.N.", ...qData.headers.map((header: unknown) => String(header))] : ["S.N.", "Sample ID", "Conc. (ng/µL)", "Volume (µL)", "Yield (µg)", "Remarks"];
      const qRows = qData?.headers && qData?.rows
        ? qData.rows.map((row: any[], index: number) => [String(index + 1), ...row.map((cell) => String(cell ?? ''))])
        : Array.isArray(qData) ? qData.map((row: any, index: number) => [String(index + 1), row.sample_id || '', row.conc || 'N/A', row.vol || 'N/A', row.yield || 'N/A', row.remarks || '']) : [];
      addTable("Table 2.1: Sample Specifications", ["Parameter", "Value"], [
        ["Type of Sample", data.sample_type || "Leaf"],
        ["No. of Samples", String(data.sample_count)],
        ["Samples ID", data.samples.join(', ')],
        ["Shipping Condition", data.shipping_condition || "NA"],
        ["No. of Libraries Prepared", data.no_of_libraries_prepared || String(data.sample_count)]
      ]);
      addTable("Table 2.2: RNA Quantification (Qubit)", qHeaders, qRows, "No Qubit data available");

      // 3. Methods
      addSectionBreak();
      children.push(createHeading("3. Methods", HeadingLevel.HEADING_1));
      children.push(createHeading("3.1. Isolation and Quantitative analysis of RNA:", HeadingLevel.HEADING_2));
      children.push(createParagraph(wetLab.rna_isolation_qc || "RNA was extracted from samples using standard methods. RNA quantity was measured using Qubit® 4.0 fluorometer and quality analyzed on 1% agarose gel."));
      children.push(createHeading("3.2. Preparation of Library:", HeadingLevel.HEADING_2));
      children.push(createParagraph(wetLab.library_preparation || "The paired-end sequencing library was prepared using KAPA mRNA HyperPrep Kit for Illumina. mRNA enrichment was performed, fragmented, and subjected to cDNA synthesis and adapter ligation."));
      children.push(createHeading("3.3. Quantity and quality check (QC) of library on Agilent Tape Station 4150:", HeadingLevel.HEADING_2));
      children.push(createParagraph(wetLab.library_qc || "The amplified libraries were analyzed on TapeStation 4150 (Agilent Technologies) using High Sensitivity D1000 ScreenTape® as per manufacturer's instructions."));
      children.push(createHeading("3.4. Cluster Generation and Sequencing:", HeadingLevel.HEADING_2));
      children.push(createParagraph(wetLab.cluster_generation || "After obtaining the Qubit concentration for the library and the mean peak size from Tape Station profile, library will be loaded onto Illumina Novaseq platform for cluster generation and sequencing."));
      children.push(createHeading("3.5. Results: RNA QC on 1.0% agarose gel", HeadingLevel.HEADING_2));
      children.push(createParagraph("RNA quality was validated using 1% Agarose Gel electrophoresis to ensure intact ribosomal RNA bands (28S and 18S)."));
      addFigure(data.gel_image_src, "Figure 3.1: RNA QC on 1% agarose gel", 430, 270);
      addFigure(data.gel_image_src2, "Figure 3.2: RNA QC on 1% agarose gel (continued)", 430, 270);
      if (data.lane_mapping?.headers?.length) {
        addTable("Lane ID to Sample Name Mapping", data.lane_mapping.headers, rowsFromTable(data.lane_mapping));
      }
      children.push(createHeading("3.6. Quantification using Qubit 4.0 Fluorometer", HeadingLevel.HEADING_2));
      addTable("Table 3.2: RNA Quantification (Qubit)", qHeaders, qRows, "No Qubit data available");

      // 4. Wet Lab QC
      addSectionBreak();
      children.push(createHeading("4. Quantity and quality check (QC) of library on Agilent Tape Station 4150", HeadingLevel.HEADING_1));
      children.push(createHeading("4.1. TapeStation profiles of library loaded in Agilent High Sensitivity D1000ScreenTape®:", HeadingLevel.HEADING_2));
      children.push(createParagraph("Agilent High Sensitivity D1000 ScreenTape® profiles for prepared libraries are shown below:"));
      if (data.tapestation_images?.length) {
        data.tapestation_images.forEach((image, index) => addFigure(image.src, `Figure 4.1.${index + 1}: ${image.sample_id}`, 450, 300));
      } else {
        children.push(createParagraph("TapeStation profile images not supplied or embedded.", { italic: true }));
      }

      // 5. Bioinformatics Analysis
      addSectionBreak();
      children.push(createHeading("5. Bioinformatics Analysis", HeadingLevel.HEADING_1));
      children.push(createParagraph(bioinformatics.analysis_intro || "Bioinformatics analysis includes read filtering, mapping, assembly, differential expression, and functional annotation."));
      addFigure(data.workflow_figure_src, "Figure 5.1: Bioinformatics Analysis Workflow", 500, 580);
      children.push(createHeading("5.1. Bioinformatics Workflow", HeadingLevel.HEADING_2));
      children.push(createParagraph(bioinformatics.workflow_narrative || "Workflow overview: Raw data was filtered to remove adapters and low-quality bases. Clean reads thus produced were used for analysis."));
      children.push(createHeading("5.2. Detail of Software used for analysis", HeadingLevel.HEADING_2));
      const softwareRows = rowsFromTable(workflow.software_table);
      addTable("Table 5.2.1: Software Stack", headersFromTable(workflow.software_table, ["Software", "Version", "Application"]), softwareRows.length ? softwareRows : [
        ["Trim Galore", "0.6.4", "Adapter and low-quality data removal"],
        ["STAR", "2.7.10", "Mapping of reads to reference genome"],
        ["Stringtie", "2.2.1", "Reference based assembly"],
        ["gffcompare", "0.12.6", "Comparing reference genome GFF with merged GFF file generated from StringTie"],
        ["Blastx", "2.30.0+", "Similarity search against NCBI NR database"],
        [data.dgeMethod || "DESeq2", data.dgeMethod === "edgeR" ? "3.6.2" : "1.34.0", "Differential expression analysis and its visualization"]
      ]);

      // 5.3. Data Statistics
      if (data.sequencing_stats?.length) {
        addSectionBreak();
        children.push(createHeading("5.3. Data statistics", HeadingLevel.HEADING_2));
        children.push(createParagraph(snippets.data_stats?.illumina_intro || "Next-generation sequencing statistics for raw data generated on the Novaseq platform are provided in the table below."));
        addTable("Table 5.3.1: Sequencing Data Statistics", ["Sample", "Total Reads in R1", "Total Reads in R2", "Total Reads (R1+R2)", "Total Bases", "Data (GB)"], data.sequencing_stats.map((row: any) => [
          String(row.sample ?? ''), String(row.total_reads_r1 ?? 'N/A'), String(row.total_reads_r2 ?? 'N/A'), String(row.total_reads ?? 'N/A'), String(row.total_bases ?? 'N/A'), String(row.data_gb ?? 'N/A')
        ]));
      }

      // 5.4. Reference Genome
      if (data.reference_organism) {
        addSectionBreak();
        children.push(createHeading("5.4. Reference genome information", HeadingLevel.HEADING_2));
        children.push(createParagraph(reference.genome_source || `The reference genome of ${data.reference_organism} was used for alignment and annotation.`));
        const refRows: string[][] = [];
        if (data.ref_stats?.total_scaffolds && data.ref_stats.total_scaffolds !== 'N/A') {
          refRows.push(["Total Chromosomes/Scaffolds", String(data.ref_stats.total_scaffolds)]);
          refRows.push(["Total Genome Length (bp)", String(data.ref_stats.genome_length || 'N/A')]);
          refRows.push(["Mean Scaffold Size", String(data.ref_stats.mean_scaffold_size || 'N/A')]);
          refRows.push(["Max Scaffold Size (bp)", String(data.ref_stats.max_scaffold_size || 'N/A')]);
        }
        refRows.push(["Total Genes Annotated", String(data.total_genes || 'N/A')]);
        addTable("Table 5.4.1: Reference Genome Statistics", ["Description", "Stats"], refRows);
        children.push(createParagraph('The reference GFF file contains genome annotation. It includes information regarding genes and proteins. The fasta sequence and corresponding GFF file are provided in the "02_Reference_Genome_and_GFF" deliverables folder.'));
        const featureRows = data.ref_stats?.features && typeof data.ref_stats.features === 'object'
          ? Object.keys(data.ref_stats.features as Record<string, unknown>).sort().map((key) => [key, Number((data.ref_stats.features as Record<string, unknown>)[key]).toLocaleString()])
          : [];
        if (featureRows.length) addTable("Table 5.4.2: Detail Information of GFF file", ["Genome elements", "# Sequences"], featureRows);
      }

      // 5.5. Mapping
      if (data.mapping_stats?.length) {
        addSectionBreak();
        children.push(createHeading("5.5. Mapping to reference genome", HeadingLevel.HEADING_2));
        children.push(createParagraph(snippets.mapping?.star_methodology || "Alignment to the reference genome allows the identification of reads originating from specific loci. Mapping results show high percentages of uniquely mapped reads for most samples."));
        addTable("Table 5.5.1: Mapping Statistics", ["Sample Name", "Total Clean Reads", "No. of Mapped Reads", "% Mapped", "# Uniquely Mapped", "% Uniquely Mapped"], data.mapping_stats.map((row: any) => [
          String(row.sample_name ?? ''), String(row.total_reads ?? 'N/A'), String(row.mapped_reads ?? 'N/A'), String(row.percent_mapped ?? 'N/A'), String(row.unique_reads ?? 'N/A'), String(row.percent_unique ?? 'N/A')
        ]));
      }

      // 5.6. Transcript Assembly
      if (data.assembly_stats?.length) {
        addSectionBreak();
        children.push(createHeading("5.6. Transcript assembly", HeadingLevel.HEADING_2));
        children.push(createParagraph(assembly.stringtie_methodology || "StringTie assembles transcripts from RNA-seq reads that have been aligned to the genome."));
        children.push(createParagraph(assembly.stringtie_merge || "After assembling each sample, the full set of assemblies is passed to StringTie's merge function."));
        addFigure(data.stringtie_merge_figure_src, "Figure 5.6.1: Explanation of merging transcript assemblies using StringTie’s merge function.", 450, 300);
        addTable("Table 5.6.1: Assembly Statistics", ["Sample Name", "# Assembled Transcripts", "Total (bp)", "Mean Size (bp)", "Max Size (bp)"], data.assembly_stats.map((row: any) => [
          String(row.sample ?? ''), String(row.num_transcripts ?? ''), String(row.total_bp ?? 'N/A'), String(row.mean_size ?? ''), String(row.max_size ?? 'N/A')
        ]));
        children.push(createParagraph('The output consists of assembled gene/transcript GTF files and transcript sequences provided in the "03_transcript_assembly_gtf" and "04_transcript_sequences_fasta" deliverables folders.'));
      }

      // 5.7. Novel Isoforms
      if (data.novel_isoforms_count && data.novel_isoforms_count > 0) {
        addSectionBreak();
        children.push(createHeading("5.7. Comparison of assembled transcripts with reference transcripts", HeadingLevel.HEADING_2));
        children.push(createParagraph(assembly.gffcompare_methodology || "For comparison of assembled transcripts with reference transcripts, Gffcompare utility was run."));
        addFigure(data.gffcompare_codes_src, "Figure 5.7.1: Different class codes and their descriptions", 450, 300);
        children.push(createHeading("5.7.1. Identification of novel isoform transcripts", HeadingLevel.HEADING_3));
        children.push(createParagraph(assembly.novel_isoforms || "To identify novel isoform transcripts not present in the reference GTF file, gffcompare utility was run."));
      }

      // 5.8. DGE and GO/KEGG analysis
      if (data.dge_figures?.length) {
        addSectionBreak();
        children.push(createHeading(`5.${dgeSecNum}. Differential expression analysis`, HeadingLevel.HEADING_2));
        children.push(createParagraph(dge.intro || ''));
        addTable(`Table 5.${dgeSecNum}.1: Comparison information`, headersFromTable(data.dge_comparison_table, ["Comparison", "Description"]), rowsFromTable(data.dge_comparison_table), "Comparison table unavailable");
        if (data.dgeMethod && data.dgeMethod.toLowerCase().includes('edger')) {
          children.push(createParagraph(
            "Note: We recommend a minimum of triplicates per group in RNA-Seq experiments to obtain statistically significant results in differential expression analysis. However, as there are no replicates in this study, we performed DEG analysis using edgeR, which is capable of producing reasonable results in single-sample comparisons.",
            { bold: true }
          ));
        }
        addTable(`Table 5.${dgeSecNum}.2: Sample description`, headersFromTable(data.dge_group_table, ["Group Name", "Sample Name"]), rowsFromTable(data.dge_group_table), "Group table unavailable");
        if (data.diff_expr_stats?.length) {
          addTable(`Table 5.${dgeSecNum}.5: Differential expression analysis statistics`, ["Comparison", "Total Genes", "Downregulated", "Upregulated", "Significantly Downregulated", "Significantly Upregulated", "Total Significant"], data.diff_expr_stats.map((row: any) => [
            String(row.comparison ?? ''), String(row.total_genes ?? 0), String(row.raw_down ?? 0), String(row.raw_up ?? 0), String(row.sig_down ?? 0), String(row.sig_up ?? 0), String(row.total_sig ?? 0)
          ]));
        }
        children.push(createHeading(`5.${dgeSecNum}.1. MA and Volcano plots for differentially expressed genes`, HeadingLevel.HEADING_3));
        children.push(createParagraph(dge.ma_plot_text || dge.volcano_plot_text || 'Differential expression plots are provided for each comparison.'));
        data.dge_figures.forEach((figure: any) => {
          if (figure.heatmap_png_src) addFigure(figure.heatmap_png_src, `Figure 5.${dgeSecNum}.3: Expression heatmap for ${figure.comparison || 'comparison'}.`, 500, 350);
        });
      }

      if (data.go_distribution?.length) {
        children.push(createHeading(`5.${dgeSecNum}.4. Gene Ontology (GO) analysis for significant DEG`, HeadingLevel.HEADING_3));
        children.push(createParagraph('GO was assigned to significant differentially expressed transcripts using Blast2go cli. The GO domain distribution is shown in the table below:'));
        addTable(`Table 5.${dgeSecNum}.6: GO Distribution`, ["Sample Name", "Significant DGE", "# Seq with GO", "Biological Process", "Cellular Component", "Molecular Function"], data.go_distribution.map((row: any) => [
          String(row.combination ?? ''), String(row.sig_dge ?? 0), String(row.sq_go ?? 0), String(row.bp ?? 0), String(row.cc ?? 0), String(row.mf ?? 0)
        ]));
      }
      if (funcAssets.kegg_results_preview?.length) {
        children.push(createHeading(`5.${dgeSecNum}.5. Pathway analysis for significant DGE`, HeadingLevel.HEADING_3));
        children.push(createParagraph(snippets.pathway?.intro || 'Ortholog assignment and mapping of significant differentially expressed transcripts to biological pathways were performed using KEGG automatic annotation server (KAAS).'));
        const keggPreview = funcAssets.kegg_results_preview as any[];
        addTable(`Table 5.${dgeSecNum}.7: KEGG pathway statistics`, keggPreview[0].map((header: unknown) => String(header)), keggPreview.slice(1).map((row: any[]) => row.map((cell) => String(cell ?? ''))));
        addFigure(funcAssets.kegg_pathway_image_src || data.pathway_ex_figure_src, `Figure 5.${dgeSecNum}.5: Example KEGG pathway image`, 500, 350);
      }

      // 5.9. Correlation
      if (data.correlation_plots?.length) {
        addSectionBreak();
        children.push(createHeading(`5.${correlationSecNum}. Correlation coefficient analysis`, HeadingLevel.HEADING_2));
        children.push(createParagraph(`Pearson's and Spearman's correlation coefficients were calculated to evaluate the similarity between biological replicates and overall sample relationships. Raw count data were filtered and normalized using the ${data.dgeMethod || 'DESeq2'} method.`));
        children.push(createParagraph('The VST-transformed expression matrix was used to compute Pearson and Spearman correlation matrices and visualize clustering patterns and reproducibility among samples.'));
        data.correlation_plots.forEach((plot, index) => addFigure(plot.src, `Figure 5.${correlationSecNum}.${index + 1}: ${plot.title} showing clustering patterns based on treatment conditions.`, 500, 350));
      }

      // 5.10. PCA
      if (data.pca_plots?.length) {
        addSectionBreak();
        children.push(createHeading(`5.${correlationSecNum + 1}. PCA Plot`, HeadingLevel.HEADING_2));
        children.push(createParagraph('Principal Component Analysis (PCA) reduces the dimensionality of complex datasets while retaining the most important information and helps identify sample relationships, outliers, and overall structure.'));
        children.push(createParagraph(`After normalization through ${data.dgeMethod || 'DESeq2'}, PCA was applied to transformed data to assess sample variation and clustering.`));
        data.pca_plots.forEach((plot, index) => addFigure(plot.src, `Figure 5.${correlationSecNum + 1}.${index + 1}: ${plot.title} showing variance in gene expression across samples.`, 500, 350));
      }

      // 5.11. Enrichment
      if (funcAssets.enrichment_plots?.length) {
        addSectionBreak();
        children.push(createHeading(`5.${correlationSecNum + 2}. Over-representation (or enrichment) analysis`, HeadingLevel.HEADING_2));
        children.push(createParagraph('Over-representation analysis identifies biological functions, pathways, or processes that are significantly enriched among differentially expressed genes.'));
        children.push(createParagraph('Functional enrichment analysis was performed using clusterProfiler to identify over-represented GO terms and KEGG pathways among significantly differentially expressed genes.'));

        const allEnrichPlots = (funcAssets.enrichment_plots as any[]).filter(p => p.plotType === 'barplot');
        let targetComp = 'c2';
        const hasC2 = allEnrichPlots.some(p => (p.comparison + ' ' + p.src).toLowerCase().includes('c2'));
        const hasC1 = allEnrichPlots.some(p => (p.comparison + ' ' + p.src).toLowerCase().includes('c1'));
        if (!hasC2 && hasC1) targetComp = 'c1';
        else if (!hasC2 && !hasC1 && allEnrichPlots.length > 0) {
          const m = (allEnrichPlots[0].comparison + ' ' + allEnrichPlots[0].src).match(/(?:comparison_?|comp_?|c)\s*(\d+)/i);
          if (m) targetComp = 'c' + m[1];
        }

        const goUp = allEnrichPlots.find(p => (p.comparison + ' ' + p.src).toLowerCase().includes(targetComp) && p.type === 'GO' && (p.comparison + ' ' + p.src).toLowerCase().includes('up'))
          || allEnrichPlots.find(p => p.type === 'GO' && (p.comparison + ' ' + p.src).toLowerCase().includes('up'));
        const goDown = allEnrichPlots.find(p => (p.comparison + ' ' + p.src).toLowerCase().includes(targetComp) && p.type === 'GO' && (p.comparison + ' ' + p.src).toLowerCase().includes('down'))
          || allEnrichPlots.find(p => p.type === 'GO' && (p.comparison + ' ' + p.src).toLowerCase().includes('down'));
        const keggUp = allEnrichPlots.find(p => (p.comparison + ' ' + p.src).toLowerCase().includes(targetComp) && p.type === 'KEGG' && (p.comparison + ' ' + p.src).toLowerCase().includes('up'))
          || allEnrichPlots.find(p => p.type === 'KEGG' && (p.comparison + ' ' + p.src).toLowerCase().includes('up'));
        const keggDown = allEnrichPlots.find(p => (p.comparison + ' ' + p.src).toLowerCase().includes(targetComp) && p.type === 'KEGG' && (p.comparison + ' ' + p.src).toLowerCase().includes('down'))
          || allEnrichPlots.find(p => p.type === 'KEGG' && (p.comparison + ' ' + p.src).toLowerCase().includes('down'));

        const formatComp = (plot: any) => {
          if (!plot) return 'Comparison 2';
          const m = (plot.comparison + ' ' + plot.src).match(/(?:comparison_?|comp_?|c)\s*(\d+)/i);
          return m ? `Comparison ${m[1]}` : (plot.comparison ? plot.comparison.replace(/_sig_(up|down)/i, '') : 'Comparison 2');
        };

        let figIdx = 1;
        if (goUp) addFigure(goUp.src, `Figure 5.${correlationSecNum + 2}.${figIdx++}: Bar plot of GO enrichment for ${formatComp(goUp)} of up-regulated genes showing the most significantly enriched Gene Ontology (GO) terms.`, 500, 350);
        if (goDown) addFigure(goDown.src, `Figure 5.${correlationSecNum + 2}.${figIdx++}: Bar plot of GO enrichment for ${formatComp(goDown)} of down-regulated genes showing the most significantly enriched Gene Ontology (GO) terms.`, 500, 350);
        if (keggUp) addFigure(keggUp.src, `Figure 5.${correlationSecNum + 2}.${figIdx++}: Bar plot of KEGG pathway enrichment for ${formatComp(keggUp)} of up-regulated genes showing the most significantly enriched KEGG pathways.`, 500, 350);
        if (keggDown) addFigure(keggDown.src, `Figure 5.${correlationSecNum + 2}.${figIdx++}: Bar plot of KEGG pathway enrichment for ${formatComp(keggDown)} of down-regulated genes showing the most significantly enriched KEGG pathways.`, 500, 350);

        if (figIdx === 1) {
          allEnrichPlots.slice(0, 4).forEach((plot) => addFigure(plot.src, `Figure 5.${correlationSecNum + 2}.${figIdx++}: Bar plot of ${plot.type || 'functional'} enrichment for ${plot.comparison || 'comparison'}.`, 500, 350));
        }
      }

      // 6. Deliverables
      addSectionBreak();
      children.push(createHeading("6. Deliverables", HeadingLevel.HEADING_1));
      children.push(createParagraph("The following deliverables were generated as part of this analysis:"));
      if (data.deliverables_tree) children.push(createCodeBlock(`${data.project_id} — deliverables\n\n${data.deliverables_tree}`));
    }

    const reportTypeLabel = (templateName === 'report_interim' || templateName === 'report_interim_creative' || templateName === 'report_interim_paged') ? 'Interim Report' : 'Final Report';

    const docHeader = new Header({
      children: [
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          borders: {
            top: { style: BorderStyle.NONE },
            bottom: { style: BorderStyle.SINGLE, size: 4, color: "EDF0F4" },
            left: { style: BorderStyle.NONE },
            right: { style: BorderStyle.NONE }
          },
          rows: [
            new TableRow({
              children: [
                new TableCell({
                  width: { size: 50, type: WidthType.PERCENTAGE },
                  borders: {
                    top: { style: BorderStyle.NONE },
                    bottom: { style: BorderStyle.SINGLE, size: 4, color: "EDF0F4" },
                    left: { style: BorderStyle.NONE },
                    right: { style: BorderStyle.NONE }
                  },
                  children: [
                    new Paragraph({
                      alignment: AlignmentType.LEFT,
                      children: [
                        new TextRun({
                          text: `Unigenome  |  ${reportTypeLabel}  |  Project ID: ${data.project_id}`,
                          font: "Times New Roman",
                          size: 16,
                          color: "5B6B7F"
                        })
                      ]
                    })
                  ]
                }),
                new TableCell({
                  width: { size: 50, type: WidthType.PERCENTAGE },
                  borders: {
                    top: { style: BorderStyle.NONE },
                    bottom: { style: BorderStyle.SINGLE, size: 4, color: "EDF0F4" },
                    left: { style: BorderStyle.NONE },
                    right: { style: BorderStyle.NONE }
                  },
                  children: [
                    new Paragraph({
                      alignment: AlignmentType.RIGHT,
                      children: [
                        new TextRun({
                          text: `Date: ${data.report_date}`,
                          font: "Times New Roman",
                          size: 16,
                          color: "5B6B7F"
                        })
                      ]
                    })
                  ]
                })
              ]
            })
          ]
        })
      ]
    });

    const docFooter = new Footer({
      children: [
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          borders: {
            top: { style: BorderStyle.SINGLE, size: 4, color: "EDF0F4" },
            bottom: { style: BorderStyle.NONE },
            left: { style: BorderStyle.NONE },
            right: { style: BorderStyle.NONE }
          },
          rows: [
            new TableRow({
              children: [
                new TableCell({
                  width: { size: 50, type: WidthType.PERCENTAGE },
                  borders: {
                    top: { style: BorderStyle.SINGLE, size: 4, color: "EDF0F4" },
                    bottom: { style: BorderStyle.NONE },
                    left: { style: BorderStyle.NONE },
                    right: { style: BorderStyle.NONE }
                  },
                  children: [
                    new Paragraph({
                      alignment: AlignmentType.LEFT,
                      children: [
                        new TextRun({
                          text: "Confidential - For Internal Use Only",
                          font: "Times New Roman",
                          size: 16,
                          color: "5B6B7F",
                          italics: true
                        })
                      ]
                    })
                  ]
                }),
                new TableCell({
                  width: { size: 50, type: WidthType.PERCENTAGE },
                  borders: {
                    top: { style: BorderStyle.SINGLE, size: 4, color: "EDF0F4" },
                    bottom: { style: BorderStyle.NONE },
                    left: { style: BorderStyle.NONE },
                    right: { style: BorderStyle.NONE }
                  },
                  children: [
                    new Paragraph({
                      alignment: AlignmentType.RIGHT,
                      children: [
                        new TextRun({
                          text: "Page ",
                          font: "Times New Roman",
                          size: 16,
                          color: "5B6B7F"
                        }),
                        new SimpleField("PAGE"),
                        new TextRun({
                          text: " of ",
                          font: "Times New Roman",
                          size: 16,
                          color: "5B6B7F"
                        }),
                        new SimpleField("NUMPAGES")
                      ]
                    })
                  ]
                })
              ]
            })
          ]
        })
      ]
    });

    // Build the Word document
    const doc = new Document({
      features: { updateFields: true },
      sections: [{
        properties: {
          page: {
            size: {
              width: 11906,
              height: 16838
            },
            margin: { top: 1440, right: 1080, bottom: 1440, left: 1080 }
          },
          titlePage: true
        },
        headers: {
          default: docHeader
        },
        footers: {
          default: docFooter
        },
        children
      }]
    });

    await fs.writeFile(outputPath, await Packer.toBuffer(doc));
  }

  private async buildQcDocxDocument(data: ProjectData, ctx: any, outputPath: string): Promise<void> {
    const blueBorder = { style: BorderStyle.SINGLE, size: 8, color: "2B579A" };
    const blueBorders = {
      top: blueBorder,
      bottom: blueBorder,
      left: blueBorder,
      right: blueBorder,
      insideHorizontal: blueBorder,
      insideVertical: blueBorder
    };
    const noneBorder = { style: BorderStyle.NONE };
    const noneBorders = {
      top: noneBorder,
      bottom: noneBorder,
      left: noneBorder,
      right: noneBorder,
      insideHorizontal: noneBorder,
      insideVertical: noneBorder
    };

    const logoInfo = getImageBufferAndType(ctx.logo_path || data.logo_path);

    // Header table with logo on right and lab address
    const headerTable = new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: noneBorders,
      rows: [
        new TableRow({
          children: [
            new TableCell({
              width: { size: 100, type: WidthType.PERCENTAGE },
              borders: noneBorders,
              children: [
                new Paragraph({
                  alignment: AlignmentType.RIGHT,
                  children: logoInfo ? [
                    new ImageRun({
                      data: logoInfo.buffer,
                      transformation: { width: 170, height: 38 }
                    })
                  ] : [
                    new TextRun({ text: "UNIGENOME", bold: true, size: 24, color: "E06D1B" })
                  ]
                }),
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  spacing: { before: 60, after: 100 },
                  children: [
                    new TextRun({ text: "Lab Facility: ", bold: true, size: 17 }),
                    new TextRun({ text: "2A,3A,3B PASL -House, Beside Sahjanand college, Opposite Kamdenu Complex, Panjarapole, Ambawadi, Ahmedabad-380015, Gujarat\nPh: +91-79-49006800 | WhatsApp: 6356005900 | Email: info@unigenome.in | Website: www.unigenome.in", size: 17 })
                  ]
                })
              ]
            })
          ]
        })
      ]
    });

    // Document Footer
    const docFooter = new Footer({
      children: [
        new Paragraph({
          children: [
            new TextRun({ text: "Confidential Restricted use only.", bold: true, color: "1B365D", size: 21 })
          ],
          alignment: AlignmentType.CENTER
        })
      ]
    });

    const children: (Paragraph | Table)[] = [];

    // Add Header
    children.push(headerTable);

    // Page 1: Title
    children.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 180, after: 140 },
        children: [
          new TextRun({
            text: "QC Report",
            bold: true,
            underline: {},
            color: "1B365D",
            size: 32
          })
        ]
      })
    );

    // Section 1: Project General Information
    children.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 140, after: 120 },
        children: [
          new TextRun({
            text: "Project General Information",
            bold: true,
            underline: {},
            color: "1B365D",
            size: 26
          })
        ]
      })
    );

    const projectInfoTable = new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: blueBorders,
      rows: [
        new TableRow({
          children: [
            new TableCell({
              shading: { fill: "1B365D" },
              children: [new Paragraph({ children: [new TextRun({ text: "NGS ID", bold: true, color: "FFFFFF", size: 21 })] })]
            }),
            new TableCell({
              children: [new Paragraph({ children: [new TextRun({ text: ctx.ngsId || "", bold: true, color: "1B365D", size: 21 })] })]
            }),
            new TableCell({
              shading: { fill: "1B365D" },
              children: [new Paragraph({ children: [new TextRun({ text: "Report Date", bold: true, color: "FFFFFF", size: 21 })] })]
            }),
            new TableCell({
              children: [new Paragraph({ children: [new TextRun({ text: ctx.reportDate || "", bold: true, color: "1B365D", size: 21 })] })]
            }),
            new TableCell({
              shading: { fill: "1B365D" },
              children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: "Total no. of samples", bold: true, color: "FFFFFF", size: 21 })] })]
            })
          ]
        }),
        new TableRow({
          children: [
            new TableCell({
              children: [new Paragraph({ children: [new TextRun({ text: "PI Name", bold: true, size: 21 })] })]
            }),
            new TableCell({
              children: [new Paragraph({ children: [new TextRun({ text: ctx.pi?.fullName || "", size: 21 })] })]
            }),
            new TableCell({
              children: [new Paragraph({ children: [new TextRun({ text: "Samples Type", bold: true, size: 21 })] })]
            }),
            new TableCell({
              children: [new Paragraph({ children: [new TextRun({ text: ctx.sampleType || "", size: 21 })] })]
            }),
            new TableCell({
              children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: String(ctx.totalSamples || ""), bold: true, size: 21 })] })]
            })
          ]
        }),
        new TableRow({
          children: [
            new TableCell({
              children: [new Paragraph({ children: [new TextRun({ text: "Project Title", bold: true, size: 21 })] })]
            }),
            new TableCell({
              columnSpan: 4,
              children: [new Paragraph({ children: [new TextRun({ text: ctx.projectTitle || "", size: 21 })] })]
            })
          ]
        })
      ]
    });
    children.push(projectInfoTable);

    // Section 2: QC Methods
    children.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 200, after: 120 },
        children: [
          new TextRun({
            text: "QC Methods",
            bold: true,
            underline: {},
            color: "1B365D",
            size: 26
          })
        ]
      })
    );

    // Helper for QC Method Box
    const createQcBox = (title: string, paragraphs: Paragraph[]): (Paragraph | Table)[] => {
      const boxElements: (Paragraph | Table)[] = [];
      boxElements.push(
        new Paragraph({
          spacing: { before: 140, after: 60 },
          children: [
            new TextRun({ text: title, bold: true, color: "1B365D", size: 24 })
          ]
        })
      );
      boxElements.push(
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          borders: blueBorders,
          rows: [
            new TableRow({
              children: [
                new TableCell({
                  margins: { top: 140, bottom: 140, left: 180, right: 180 },
                  children: paragraphs
                })
              ]
            })
          ]
        })
      );
      return boxElements;
    };

    // Extraction Box
    children.push(...createQcBox("Extraction method", [
      new Paragraph({
        bullet: { level: 0 },
        children: [new TextRun({ text: ctx.extractionMethodText || "", size: 22 })]
      })
    ]));

    // Sample Quantitation Box
    const quantPs = (ctx.quantBullets || []).map((b: string) => new Paragraph({
      bullet: { level: 0 },
      children: [new TextRun({ text: b, size: 22 })]
    }));
    children.push(...createQcBox("Sample Quantitation and Sample Integrity performed method", quantPs));

    // Conclusion of QC Results Box
    const conclusionPs = (ctx.conclusionBullets || []).map((b: string) => {
      const cleanB = b.replace(/<[^>]+>/g, '');
      const hasFail = b.includes('except sample no.') || b.includes('FAILED');
      return new Paragraph({
        bullet: { level: 0 },
        children: [
          new TextRun({
            text: cleanB,
            size: 22,
            color: hasFail ? "DC2626" : "000000",
            bold: hasFail
          })
        ]
      });
    });
    children.push(...createQcBox("Conclusion of QC Results", conclusionPs));

    // Note Box
    const isNoteFail = (ctx.noteText || '').includes('RE-SAMPLE') || (ctx.noteText || '').includes('Failed');
    children.push(...createQcBox("Note", [
      new Paragraph({
        alignment: AlignmentType.CENTER,
        children: [
          new TextRun({
            text: ctx.noteText || "N/A",
            bold: isNoteFail,
            color: isNoteFail ? "DC2626" : "000000",
            size: 22
          })
        ]
      })
    ]));

    // Page Break to Page 2
    children.push(new Paragraph({ children: [new PageBreak()] }));

    // Page 2: Header
    children.push(headerTable);

    // Page 2 Title: QC Result
    children.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 180, after: 120 },
        children: [
          new TextRun({
            text: "QC Result",
            bold: true,
            underline: {},
            color: "1B365D",
            size: 32
          })
        ]
      })
    );

    // Agarose Gel Electrophoresis Result
    children.push(
      new Paragraph({
        spacing: { before: 120, after: 80 },
        children: [
          new TextRun({
            text: "Agarose Gel Electrophoresis Result",
            bold: true,
            color: "1B365D",
            size: 24
          })
        ]
      })
    );

    // Gel Image if present
    const gelImgInfo = getImageBufferAndType(ctx.gelImage);
    if (gelImgInfo) {
      children.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          children: [
            new ImageRun({
              data: gelImgInfo.buffer,
              transformation: { width: 300, height: 190 }
            })
          ]
        })
      );
      children.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 120 },
          children: [
            new TextRun({ text: ctx.gelCaption || "Figure 01. QC on 1.0 % agarose gel", size: 20, italics: true })
          ]
        })
      );
    }

    // Lane table
    const laneHeaderRow = new TableRow({
      children: [
        new TableCell({
          shading: { fill: "1B365D" },
          children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: "Lane id", bold: true, color: "FFFFFF", size: 21 })] })]
        }),
        new TableCell({
          shading: { fill: "1B365D" },
          children: [new Paragraph({ children: [new TextRun({ text: "Sample name", bold: true, color: "FFFFFF", size: 21 })] })]
        })
      ]
    });

    const laneRowsList: TableRow[] = [laneHeaderRow];
    if (ctx.gelLadder) {
      laneRowsList.push(
        new TableRow({
          children: [
            new TableCell({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: "L", bold: true, size: 21 })] })] }),
            new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: ctx.gelLadder, size: 21 })] })] })
          ]
        })
      );
    }
    (ctx.samples || []).forEach((s: any) => {
      laneRowsList.push(
        new TableRow({
          children: [
            new TableCell({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: String(s.laneId || s.sn), size: 21 })] })] }),
            new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: s.sampleId, size: 21 })] })] })
          ]
        })
      );
    });

    children.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        borders: blueBorders,
        rows: laneRowsList
      })
    );

    // QC Results Summary Section
    children.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 200, after: 120 },
        children: [
          new TextRun({
            text: "QC Results Summary",
            bold: true,
            color: "1B365D",
            size: 26
          })
        ]
      })
    );

    // QC Summary Table
    const summaryHeaders = ["Sr no.", "Sample ID"];
    if (ctx.hasPoolId) summaryHeaders.push("Pool ID");
    summaryHeaders.push("Concentration (ng/µl)", "Volume (µl )", "Yield (µg)");
    if (ctx.showRemarksColumn) summaryHeaders.push("Remarks");

    const summaryHeaderRow = new TableRow({
      children: summaryHeaders.map(h => new TableCell({
        shading: { fill: "1B365D" },
        children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: h, bold: true, color: "FFFFFF", size: 21 })] })]
      }))
    });

    const summaryTableRows: TableRow[] = [summaryHeaderRow];
    (ctx.samples || []).forEach((s: any) => {
      const isFail = s.verdict === 'FAIL';
      const textColor = isFail ? "DC2626" : "000000";

      const cells = [
        new TableCell({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: String(s.sn), color: textColor, size: 21 })] })] }),
        new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: s.sampleId, bold: true, color: textColor, size: 21 })] })] })
      ];
      if (ctx.hasPoolId) {
        cells.push(new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: s.poolId || "-", color: textColor, size: 21 })] })] }));
      }
      cells.push(
        new TableCell({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: s.concentration !== null ? String(s.concentration) : "Too Low", color: textColor, size: 21 })] })] }),
        new TableCell({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: String(s.volume), color: textColor, size: 21 })] })] }),
        new TableCell({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: String(s.yieldUg), color: textColor, size: 21 })] })] })
      );
      if (ctx.showRemarksColumn) {
        cells.push(
          new TableCell({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: s.remarks || s.verdict || "QC PASS", bold: isFail, color: textColor, size: 21 })] })] })
        );
      }
      summaryTableRows.push(new TableRow({ children: cells }));
    });

    children.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        borders: blueBorders,
        rows: summaryTableRows
      })
    );

    // General Note
    children.push(
      new Paragraph({
        spacing: { before: 180, after: 120 },
        children: [
          new TextRun({ text: "General Note: ", bold: true, size: 21 }),
          new TextRun({ text: "“Please verify all sample IDs and inform us of any discrepancies before we proceed further. Any corrections or mismatches in the sample IDs may be addressed up to the QC stage. Once the samples have progressed beyond this stage, no changes will be accepted”", size: 21 })
        ]
      })
    );

    // End of Report Banner
    children.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 180, after: 180 },
        children: [
          new TextRun({ text: "-------------------END OF REPORT-------------------", bold: true, size: 21, color: "333333" })
        ]
      })
    );

    const doc = new Document({
      sections: [
        {
          properties: {
            page: {
              margin: { top: 1000, bottom: 1000, left: 1000, right: 1000 }
            }
          },
          headers: { default: new Header({ children: [] }) },
          footers: { default: docFooter },
          children
        }
      ]
    });

    await fs.writeFile(outputPath, await Packer.toBuffer(doc));
  }
}

// ==========================================
// Legacy comprehensive DOCX construction
// ==========================================

function buildLegacyComprehensiveDocxSections(
  data: ProjectData,
  children: any[],
  addImageIfExist: (imageSrc?: string, width?: number, height?: number) => boolean
): void {
  // Preserve the original report_comprehensive DOCX structure and content.
  const createHeading = createLegacyHeading;
  const createParagraph = createLegacyParagraph;
  const createStyledTable = createLegacyStyledTable;

  children.push(createHeading("1. Project Details", HeadingLevel.HEADING_1));
  children.push(createStyledTable(["Specification", "Detail"], [
    ["Project ID", data.project_id],
    ["Service Type", data.service_type || "Transcriptome Sequencing"],
    ["Sequencing Platform", data.platform || "Illumina Novaseq X Plus"],
    ["Read Length", data.read_length || "2 X 150 PE"],
    ["Data Throughput", data.data_throughput || "~06GB / Sample"],
    ["No. of Samples", String(data.sample_count)]
  ]));

  children.push(createHeading("2. Sample Details", HeadingLevel.HEADING_1));
  const qData = data.qubit_data as any;
  let qHeaders: string[] = [];
  let qRows: string[][] = [];
  if (qData?.headers && qData?.rows) {
    qHeaders = ["S.N.", ...qData.headers.map((header: unknown) => String(header))];
    qRows = qData.rows.map((row: any[], index: number) => [String(index + 1), ...row.map((cell) => String(cell ?? ''))]);
  } else if (Array.isArray(qData) && qData.length > 0) {
    qHeaders = ["S.N.", "Sample ID", "Conc. (ng/µL)", "Volume (µL)", "Yield (ng)", "Remarks"];
    qRows = qData.map((row: any, index: number) => [String(index + 1), row.sample_id || "", row.conc || "N/A", row.vol || "N/A", row.yield || "N/A", row.remarks || ""]);
  }
  if (qHeaders.length && qRows.length) children.push(createStyledTable(qHeaders, qRows));
  else children.push(createParagraph("No Qubit data available.", { italic: true }));

  children.push(createHeading("3. Reference Genome Summary", HeadingLevel.HEADING_1));
  children.push(createParagraph(`Reference Organism: ${data.reference_organism || 'N/A'}`));
  if (data.ref_stats) children.push(createStyledTable(["Metric", "Value"], [
    ["Total Scaffolds/Contigs", String(data.ref_stats.total_scaffolds || 'N/A')],
    ["Genome Length (bp)", String(data.ref_stats.genome_length || 'N/A')],
    ["Mean Scaffold Size (bp)", String(data.ref_stats.mean_scaffold_size || 'N/A')],
    ["Max Scaffold Size (bp)", String(data.ref_stats.max_scaffold_size || 'N/A')],
    ["Total Genes Annotated", String(data.total_genes || 'N/A')]
  ]));

  children.push(createHeading("4. Sequencing Quality Control", HeadingLevel.HEADING_1));
  children.push(createParagraph("Table showing Raw sequencing throughput and quality parameters:"));
  if (data.sequencing_stats?.length) children.push(createStyledTable(["Sample", "Raw Reads", "Clean Reads", "Data (GB)", "Q30 (%)", "GC (%)"], data.sequencing_stats.map((row: any) => [
    String(row.sample ?? ''), String(row.raw_reads ?? ''), String(row.clean_reads ?? ''), String(row.data_gb ?? ''), String(row.q30 ?? ''), String(row.gc_content ?? '')
  ])));

  children.push(createHeading("5. Mapping Statistics", HeadingLevel.HEADING_1));
  if (data.mapping_stats?.length) children.push(createStyledTable(["Sample", "Total Reads", "Mapped Reads", "Percent Mapped", "Unique Mapped", "Percent Unique"], data.mapping_stats.map((row: any) => [
    String(row.sample_name ?? ''), String(row.total_reads ?? ''), String(row.mapped_reads ?? ''), String(row.percent_mapped ?? ''), String(row.unique_reads ?? ''), String(row.percent_unique ?? '')
  ])));

  children.push(createHeading("6. Assembly Statistics", HeadingLevel.HEADING_1));
  if (data.assembly_stats?.length) children.push(createStyledTable(["Sample", "Transcripts Count", "Total bp", "Mean Size (bp)", "Max Size (bp)"], data.assembly_stats.map((row: any) => [
    String(row.sample ?? ''), String(row.num_transcripts ?? ''), String(row.total_bp ?? ''), String(row.mean_size ?? ''), String(row.max_size ?? '')
  ])));

  children.push(createHeading("7. Differential Expression Analysis (DGE)", HeadingLevel.HEADING_1));
  if (data.diff_expr_stats?.length) children.push(createStyledTable(["Comparison Group", "Total Genes", "Significant Up", "Significant Down", "Total Significant"], data.diff_expr_stats.map((row: any) => [
    String(row.comparison ?? ''), String(row.total_genes ?? ''), String(row.sig_up ?? ''), String(row.sig_down ?? ''), String(row.total_sig ?? '')
  ])));

  if (data.pca_plots?.length) {
    children.push(createHeading("Principal Component Analysis (PCA)", HeadingLevel.HEADING_2));
    data.pca_plots.forEach((plot) => {
      children.push(createParagraph(plot.title, { bold: true }));
      addImageIfExist(plot.src, 400, 300);
    });
  }

  children.push(createHeading("8. Functional Enrichment (Pathway & GO)", HeadingLevel.HEADING_1));
  children.push(createHeading("Top Significant KEGG Pathways", HeadingLevel.HEADING_2));
  if (data.pathway_stats?.length) children.push(createStyledTable(["Level 1 Category", "Pathway / Level 2", "Count"], data.pathway_stats.slice(0, 20).map((row: any) => [
    String(row.level1 ?? ''), String(row.level2 ?? ''), String(row.count ?? '0')
  ])));
  children.push(createHeading("GO Distribution Summary", HeadingLevel.HEADING_2));
  if (data.go_distribution?.length) children.push(createStyledTable(["Comparison", "Significant DGE", "Seq with GO", "BP Count", "CC Count", "MF Count"], data.go_distribution.map((row: any) => [
    String(row.combination ?? ''), String(row.sig_dge ?? '0'), String(row.sq_go ?? '0'), String(row.bp ?? '0'), String(row.cc ?? '0'), String(row.mf ?? '0')
  ])));

  children.push(createHeading("9. Data Deliverables Directory Tree", HeadingLevel.HEADING_1));
  if (data.deliverables_tree) children.push(new Paragraph({
    children: [new TextRun({ text: data.deliverables_tree, font: "Courier New", size: 16 })],
    spacing: { before: 120, after: 120 }
  }));
}

// ==========================================
// DOCX Styling and Construction Helpers
// ==========================================

function getImageBufferAndType(imageSrc: string): { buffer: Buffer; extension: string } | null {
  if (!imageSrc || typeof imageSrc !== 'string') return null;
  const trimmed = imageSrc.trim();

  if (trimmed.startsWith('data:')) {
    const dataMatch = trimmed.match(/^data:image\/([a-zA-Z0-9\+\-\.]+)(?:;[^,]+)*;base64,(.+)$/s);
    if (dataMatch) {
      let ext = dataMatch[1].toLowerCase();
      if (ext === 'jpeg') ext = 'jpg';
      if (ext.includes('svg')) ext = 'svg';
      const cleanBase64 = dataMatch[2].replace(/\s+/g, '');
      try {
        return {
          buffer: Buffer.from(cleanBase64, 'base64'),
          extension: ext
        };
      } catch {}
    }
  }

  // Handle file:// or local filesystem path
  let filePath = trimmed;
  if (filePath.startsWith('file:///')) {
    filePath = decodeURIComponent(filePath.replace('file:///', ''));
  } else if (filePath.startsWith('file://')) {
    filePath = decodeURIComponent(filePath.replace('file://', ''));
  }
  filePath = path.normalize(filePath);

  try {
    if (fs.existsSync(filePath)) {
      const ext = path.extname(filePath).toLowerCase().replace('.', '');
      return {
        buffer: fs.readFileSync(filePath),
        extension: ext === 'jpeg' ? 'jpg' : ext
      };
    }
  } catch {}

  return null;
}

function createLegacyHeading(text: string, level: any, headingNum?: string): Paragraph {
  const color = level === HeadingLevel.HEADING_1 ? "0F2547" : "2B6CB0";
  const size = level === HeadingLevel.HEADING_1 ? 32 : 24;
  const spacing = level === HeadingLevel.HEADING_1
    ? { before: 360, after: 180, line: 360 }
    : { before: 240, after: 120, line: 360 };
  const prefix = headingNum ? `${headingNum} ` : '';

  return new Paragraph({
    heading: level,
    spacing,
    keepNext: true,
    border: level === HeadingLevel.HEADING_1 ? {
      bottom: { style: BorderStyle.SINGLE, size: 8, color: "0F2547", space: 6 }
    } : undefined,
    children: [new TextRun({
      text: prefix + text,
      bold: true,
      font: "Times New Roman",
      size,
      color
    })]
  });
}

function createLegacyParagraph(text: string, options: { bold?: boolean; italic?: boolean; color?: string; spacingAfter?: number } = {}): Paragraph {
  return new Paragraph({
    spacing: { line: 360, after: options.spacingAfter ?? 120 },
    children: [new TextRun({
      text,
      bold: options.bold,
      italics: options.italic,
      color: options.color || "1C2430",
      font: "Times New Roman",
      size: 24
    })]
  });
}

function createLegacyStyledTable(headers: string[], rows: string[][]): Table {
  const tableRows: TableRow[] = [new TableRow({
    children: headers.map((header) => new TableCell({
      shading: { fill: "0F2547" },
      margins: { top: 140, bottom: 140, left: 180, right: 180 },
      borders: {
        top: { style: BorderStyle.SINGLE, size: 4, color: "CCCCCC" },
        bottom: { style: BorderStyle.SINGLE, size: 8, color: "0F2547" },
        left: { style: BorderStyle.SINGLE, size: 4, color: "CCCCCC" },
        right: { style: BorderStyle.SINGLE, size: 4, color: "CCCCCC" }
      },
      children: [new Paragraph({
        alignment: AlignmentType.LEFT,
        spacing: { line: 276, after: 60 },
        children: [new TextRun({ text: header, bold: true, color: "FFFFFF", font: "Times New Roman", size: 24 })]
      })]
    }))
  })];

  rows.forEach((row, rowIndex) => {
    tableRows.push(new TableRow({
      children: headers.map((_, cellIndex) => {
        const isFirstColumn = cellIndex === 0;
        return new TableCell({
          shading: { fill: rowIndex % 2 === 1 ? "FAFBFD" : "FFFFFF" },
          margins: { top: 120, bottom: 120, left: 180, right: 180 },
          borders: {
            top: { style: BorderStyle.SINGLE, size: 4, color: "CCCCCC" },
            bottom: { style: BorderStyle.SINGLE, size: 4, color: "CCCCCC" },
            left: { style: BorderStyle.SINGLE, size: 4, color: "CCCCCC" },
            right: { style: BorderStyle.SINGLE, size: 4, color: "CCCCCC" }
          },
          children: [new Paragraph({
            spacing: { line: 276, after: 60 },
            children: [new TextRun({
              text: row[cellIndex] !== undefined ? String(row[cellIndex]) : '',
              bold: isFirstColumn,
              font: "Times New Roman",
              size: 24,
              color: isFirstColumn ? "0F2547" : "1C2430"
            })]
          })]
        });
      })
    }));
  });

  return new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: tableRows });
}

function createEditorialHeading(text: string, level: any, headingNum?: string): Paragraph {
  const isPrimary = level === HeadingLevel.HEADING_1;
  const color = isPrimary ? "0F2547" : "2B6CB0";
  const size = isPrimary ? 24 : level === HeadingLevel.HEADING_2 ? 26 : 22;
  const spacing = isPrimary
    ? { before: 360, after: 180, line: 330 }
    : { before: 240, after: 120, line: 330 };
  const prefix = headingNum ? `${headingNum} ` : '';
  const headingText = prefix + text;

  return new Paragraph({
    heading: level,
    spacing,
    keepNext: true,
    border: isPrimary ? {
      bottom: {
        style: BorderStyle.SINGLE,
        size: 8,
        color: "0F2547",
        space: 6
      }
    } : undefined,
    children: [
      new TextRun({
        text: isPrimary ? headingText.toUpperCase() : headingText,
        bold: true,
        font: "Arial",
        size,
        color
      })
    ]
  });
}

function createCalloutBox(text: string, title?: string): Table {
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: {
      top: { style: BorderStyle.NONE },
      bottom: { style: BorderStyle.NONE },
      right: { style: BorderStyle.NONE },
      left: { style: BorderStyle.SINGLE, size: 24, color: "E06D1B" }
    },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            shading: { fill: "FDF1E7" },
            margins: { top: 180, bottom: 180, left: 240, right: 240 },
            children: [
              ...(title ? [new Paragraph({
                children: [new TextRun({ text: title, bold: true, color: "E06D1B", font: "Times New Roman", size: 20 })],
                spacing: { after: 120 }
              })] : []),
              new Paragraph({
                children: [new TextRun({ text, font: "Times New Roman", color: "1C2430", size: 20 })]
              })
            ]
          })
        ]
      })
    ]
  });
}

function createEditorialTable(headers: string[], rows: string[][]): Table {
  const tableRows: TableRow[] = [];
  const noVerticalBorders = {
    left: { style: BorderStyle.NONE },
    right: { style: BorderStyle.NONE }
  };

  tableRows.push(
    new TableRow({
      children: headers.map((header) => new TableCell({
        shading: { fill: "FFFFFF" },
        margins: { top: 120, bottom: 120, left: 120, right: 120 },
        borders: {
          ...noVerticalBorders,
          top: { style: BorderStyle.SINGLE, size: 8, color: "0F2547" },
          bottom: { style: BorderStyle.SINGLE, size: 6, color: "0F2547" }
        },
        children: [
          new Paragraph({
            spacing: { line: 240, after: 30 },
            children: [new TextRun({ text: header.toUpperCase(), bold: true, color: "0F2547", font: "Arial", size: 16 })]
          })
        ]
      }))
    })
  );

  rows.forEach((row, rowIndex) => {
    const cells: TableCell[] = [];
    for (let cellIndex = 0; cellIndex < headers.length; cellIndex++) {
      const cellText = row[cellIndex] !== undefined ? String(row[cellIndex]) : '';
      const isFirstCol = cellIndex === 0;
      const isLastRow = rowIndex === rows.length - 1;
      cells.push(
        new TableCell({
          shading: { fill: "FFFFFF" },
          margins: { top: 100, bottom: 100, left: 120, right: 120 },
          borders: {
            ...noVerticalBorders,
            bottom: { style: BorderStyle.SINGLE, size: isLastRow ? 8 : 2, color: isLastRow ? "0F2547" : "E9EEF4" }
          },
          children: [
            new Paragraph({
              spacing: { line: 240, after: 30 },
              children: [new TextRun({
                text: cellText,
                bold: isFirstCol,
                font: "Arial",
                size: 18,
                color: isFirstCol ? "0F2547" : "1C2430"
              })]
            })
          ]
        })
      );
    }
    tableRows.push(new TableRow({ children: cells }));
  });

  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: {
      top: { style: BorderStyle.SINGLE, size: 8, color: "0F2547" },
      bottom: { style: BorderStyle.SINGLE, size: 8, color: "0F2547" },
      ...noVerticalBorders
    },
    rows: tableRows
  });
}

function parseHtmlToDocxRuns(htmlText: string, defaultOptions: { bold?: boolean; italic?: boolean; color?: string } = {}): TextRun[] {
  const decoded = htmlText
    .replace(/&ldquo;/g, '“')
    .replace(/&rdquo;/g, '”')
    .replace(/&lsquo;/g, '‘')
    .replace(/&rsquo;/g, '’')
    .replace(/&quot;/g, '"')
    .replace(/&#34;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');

  const tagRegex = /(<\/?(?:strong|b|em|i|a)[^>]*>|<[^>]+>)/gi;
  const tokens = decoded.split(tagRegex);
  const runs: TextRun[] = [];

  let isBold = !!defaultOptions.bold;
  let isItalic = !!defaultOptions.italic;

  for (const token of tokens) {
    if (!token) continue;
    const lower = token.toLowerCase();
    if (lower === '<strong>' || lower === '<b>') {
      isBold = true;
    } else if (lower === '</strong>' || lower === '</b>') {
      isBold = !!defaultOptions.bold;
    } else if (lower === '<em>' || lower === '<i>') {
      isItalic = true;
    } else if (lower === '</em>' || lower === '</i>') {
      isItalic = !!defaultOptions.italic;
    } else if (lower.startsWith('<')) {
      continue;
    } else {
      runs.push(new TextRun({
        text: token,
        bold: isBold,
        italics: isItalic,
        color: defaultOptions.color || "1C2430",
        font: "Times New Roman",
        size: 22
      }));
    }
  }

  return runs.length > 0 ? runs : [new TextRun({ text: '', font: "Times New Roman", size: 22 })];
}

function createEditorialParagraph(text: string, options: { bold?: boolean; italic?: boolean; color?: string; spacingAfter?: number } = {}): Paragraph {
  const children = text.includes('<') || text.includes('&')
    ? parseHtmlToDocxRuns(text, options)
    : [
        new TextRun({
          text,
          bold: options.bold,
          italics: options.italic,
          color: options.color || "1C2430",
          font: "Times New Roman",
          size: 22
        })
      ];

  return new Paragraph({
    alignment: AlignmentType.JUSTIFIED,
    spacing: {
      line: 300,
      after: options.spacingAfter ?? 120
    },
    children
  });
}

// Preserve the existing helper API for interim and 16S DOCX branches.
function createHeading(text: string, level: any, headingNum?: string): Paragraph {
  return createLegacyHeading(text, level, headingNum);
}

function createParagraph(text: string, options: { bold?: boolean; italic?: boolean; color?: string; spacingAfter?: number } = {}): Paragraph {
  return createLegacyParagraph(text, options);
}

function createStyledTable(headers: string[], rows: string[][]): Table {
  return createLegacyStyledTable(headers, rows);
}

function createFigureCaption(text: string): Paragraph {
  return new Paragraph({
    alignment: AlignmentType.LEFT,
    spacing: { before: 60, after: 180 },
    children: [
      new TextRun({
        text,
        italics: true,
        font: "Arial",
        size: 18,
        color: "586A7F"
      })
    ]
  });
}

function createCodeBlock(text: string): Table {
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: {
      top: { style: BorderStyle.NONE },
      bottom: { style: BorderStyle.NONE },
      left: { style: BorderStyle.NONE },
      right: { style: BorderStyle.NONE }
    },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            shading: { fill: "0F1620" },
            margins: { top: 180, bottom: 180, left: 240, right: 240 },
            borders: {
              top: { style: BorderStyle.NONE },
              bottom: { style: BorderStyle.NONE },
              left: { style: BorderStyle.NONE },
              right: { style: BorderStyle.NONE }
            },
            children: [
              new Paragraph({
                children: [new TextRun({ text, font: "Courier New", size: 18, color: "D7E0EA" })]
              })
            ]
          })
        ]
      })
    ]
  });
}

function createComprehensiveToc(): (Paragraph | TableOfContents)[] {
  return [
    new Paragraph({
      spacing: { after: 180 },
      children: [new TextRun({ text: "Table of Contents", bold: true, font: "Times New Roman", size: 32, color: "0F2547" })]
    }),
    new TableOfContents("Table of Contents", {
      hyperlink: true,
      headingStyleRange: "1-3",
      hideTabAndPageNumbersInWebView: false
    })
  ];
}

function createEditorialCoverPage(data: ProjectData): (Paragraph | Table)[] {
  const elements: (Paragraph | Table)[] = [];
  const logoInfo = getImageBufferAndType(data.logo_path);
  const border = {
    top: { style: BorderStyle.NONE },
    bottom: { style: BorderStyle.NONE },
    left: { style: BorderStyle.NONE },
    right: { style: BorderStyle.NONE }
  };

  if (logoInfo) {
    elements.push(new Paragraph({
      alignment: AlignmentType.LEFT,
      children: [new ImageRun({ data: logoInfo.buffer, transformation: { width: 220, height: 62 } })],
      spacing: { after: 220 }
    }));
  }

  elements.push(new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: { ...border, bottom: { style: BorderStyle.SINGLE, size: 4, color: "D8E0EA" } },
    rows: [new TableRow({ children: [new TableCell({ borders: border, children: [new Paragraph({})] })] })]
  }));
  elements.push(new Paragraph({ spacing: { after: 220 } }));
  elements.push(new Paragraph({
    alignment: AlignmentType.LEFT,
    spacing: { after: 80 },
    children: [new TextRun({ text: "FINAL REPORT", bold: true, font: "Times New Roman", size: 42, color: "0F2547" })]
  }));
  elements.push(new Paragraph({
    alignment: AlignmentType.LEFT,
    spacing: { after: 80 },
    children: [new TextRun({ text: data.service_type || "Whole Transcriptome Sequencing & Analysis", font: "Times New Roman", size: 27, color: "1C2430" })]
  }));
  elements.push(new Paragraph({
    alignment: AlignmentType.LEFT,
    spacing: { after: 220 },
    children: [new TextRun({ text: `On ${data.platform || "Illumina Novaseq X Plus"} Platform`, font: "Arial", size: 18, color: "586A7F" })]
  }));
  elements.push(new Paragraph({
    alignment: AlignmentType.LEFT,
    spacing: { after: 780 },
    children: [new TextRun({ text: `Project ID: ${data.project_id}`, bold: true, font: "Arial", size: 20, color: "B84A00" })]
  }));

  elements.push(new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: { ...border, top: { style: BorderStyle.SINGLE, size: 4, color: "D8E0EA" } },
    rows: [new TableRow({ children: [new TableCell({ borders: border, children: [new Paragraph({ spacing: { before: 120 } })] })] })]
  }));
  elements.push(new Paragraph({ spacing: { before: 100, after: 80 }, children: [new TextRun({ text: "SUBMITTED TO:", bold: true, font: "Arial", size: 16, color: "586A7F" })] }));
  elements.push(new Paragraph({ spacing: { after: 40 }, children: [new TextRun({ text: data.submitted_to || data.client_name || "", bold: true, font: "Arial", size: 24, color: "B84A00" })] }));
  const editorialRawOrg = data.client_org || "";
  const editorialDisplayOrg = (!editorialRawOrg || /soil|rhizosphere|susceptible|variety/i.test(editorialRawOrg)) ? "INDIA" : editorialRawOrg;
  elements.push(new Paragraph({ spacing: { after: 500 }, children: [new TextRun({ text: editorialDisplayOrg, bold: true, font: "Arial", size: 18, color: "B84A00" })] }));
  elements.push(new Paragraph({ spacing: { after: 60 }, children: [new TextRun({ text: "SUBMITTED BY:", bold: true, font: "Arial", size: 16, color: "0F2547" })] }));
  elements.push(new Paragraph({ spacing: { after: 20 }, children: [new TextRun({ text: "Unigenome", bold: true, font: "Arial", size: 18, color: "0F2547" })] }));
  [
    "A life sciences division of Unipath Specialty Laboratory Ltd.",
    "3rd Floor, PASL House | Beside Sahjanand College | Panjara pol, Ambawadi,",
    "Ahmedabad – 380015 | Gujarat, India",
    "Tel :- +91-79-66197701",
    "genomics@unipath.in | www.unigenome.in"
  ].forEach((line) => elements.push(new Paragraph({ spacing: { after: 15 }, children: [new TextRun({ text: line, font: "Arial", size: 16, color: "586A7F" })] })));

  elements.push(new Paragraph({ spacing: { before: 360, after: 0 } }));
  elements.push(new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: { ...border, top: { style: BorderStyle.SINGLE, size: 10, color: "E06D1B" } },
    rows: [new TableRow({ children: [new TableCell({ borders: border, children: [new Paragraph({})] })] })]
  }));
  elements.push(new Paragraph({
    spacing: { before: 60 },
    children: [new TextRun({ text: `UNIGENOME | CONFIDENTIAL | ${data.project_id} | ${data.report_date}`, font: "Arial", size: 14, color: "586A7F" })]
  }));

  return elements;
}

function createCoverPage(data: ProjectData, templateName?: string): (Paragraph | Table)[] {
  if (templateName === 'report-comprehensive-refactored') {
    return createEditorialCoverPage(data);
  }
  const elements: (Paragraph | Table)[] = [];

  // ── Header row: [Unigenome logo] | [Project ID + Date] | [Unipath logo] ──
  const logoInfo = getImageBufferAndType(data.logo_path);
  const unipathInfo = getImageBufferAndType(data.unipath_logo_path || '');

  const projectDate = data.report_date || new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

  const headerCells: TableCell[] = [
    // Left: Unigenome logo
    new TableCell({
      width: { size: 30, type: WidthType.PERCENTAGE },
      borders: { top: { style: BorderStyle.NONE }, bottom: { style: BorderStyle.NONE }, left: { style: BorderStyle.NONE }, right: { style: BorderStyle.NONE } },
      children: logoInfo ? [
        new Paragraph({
          alignment: AlignmentType.LEFT,
          children: [new ImageRun({ data: logoInfo.buffer, transformation: { width: 140, height: 40 } })]
        })
      ] : [new Paragraph({})]
    }),
    // Center: Project ID + Date
    new TableCell({
      width: { size: 40, type: WidthType.PERCENTAGE },
      borders: { top: { style: BorderStyle.NONE }, bottom: { style: BorderStyle.NONE }, left: { style: BorderStyle.NONE }, right: { style: BorderStyle.NONE } },
      children: [
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 40 },
          children: [
            new TextRun({
              text: `Project ID: ${data.project_id || ''}`,
              bold: true,
              font: "Times New Roman",
              size: 20,
              color: "000000"
            })
          ]
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          children: [
            new TextRun({
              text: projectDate,
              bold: true,
              font: "Times New Roman",
              size: 20,
              color: "000000"
            })
          ]
        })
      ]
    }),
    // Right: Unipath logo
    new TableCell({
      width: { size: 30, type: WidthType.PERCENTAGE },
      borders: { top: { style: BorderStyle.NONE }, bottom: { style: BorderStyle.NONE }, left: { style: BorderStyle.NONE }, right: { style: BorderStyle.NONE } },
      children: unipathInfo ? [
        new Paragraph({
          alignment: AlignmentType.RIGHT,
          children: [new ImageRun({ data: unipathInfo.buffer, transformation: { width: 130, height: 40 } })]
        })
      ] : [new Paragraph({})]
    })
  ];

  elements.push(
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: { top: { style: BorderStyle.NONE }, bottom: { style: BorderStyle.NONE }, left: { style: BorderStyle.NONE }, right: { style: BorderStyle.NONE }, insideHorizontal: { style: BorderStyle.NONE }, insideVertical: { style: BorderStyle.NONE } },
      rows: [new TableRow({ children: headerCells })]
    })
  );

  // Thin horizontal line under header
  elements.push(
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: { top: { style: BorderStyle.NONE }, bottom: { style: BorderStyle.NONE }, left: { style: BorderStyle.NONE }, right: { style: BorderStyle.NONE }, insideHorizontal: { style: BorderStyle.NONE }, insideVertical: { style: BorderStyle.NONE } },
      rows: [new TableRow({ children: [new TableCell({ borders: { top: { style: BorderStyle.NONE }, bottom: { style: BorderStyle.SINGLE, size: 4, color: "CCCCCC" }, left: { style: BorderStyle.NONE }, right: { style: BorderStyle.NONE } }, children: [new Paragraph({ spacing: { after: 80 } })] })] })]
    })
  );

  elements.push(new Paragraph({ spacing: { after: 2400 } }));



  // Centered Title Block
  const reportTypeLabel = (templateName === 'report_interim' || templateName === 'report_interim_creative' || templateName === 'report_interim_paged') ? "Interim Report of" : "Final Report of";
  elements.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 120 },
      children: [
        new TextRun({
          text: reportTypeLabel,
          bold: true,
          font: "Times New Roman",
          size: 40, // 20pt
          color: "000000"
        })
      ]
    })
  );

  const serviceText = data.service_type || "Whole Transcriptome Sequencing & Analysis";
  let serviceLines = [serviceText];
  if (serviceText.includes(" & ")) {
    serviceLines = serviceText.split(" & ");
    serviceLines[1] = "& " + serviceLines[1];
  } else if (serviceText.includes(" and ")) {
    serviceLines = serviceText.split(" and ");
    serviceLines[1] = "& " + serviceLines[1];
  }

  serviceLines.forEach((line, idx) => {
    elements.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: (idx === serviceLines.length - 1) ? 120 : 60 },
        children: [
          new TextRun({
            text: line,
            bold: true,
            font: "Times New Roman",
            size: 52, // 26pt
            color: "000000"
          })
        ]
      })
    );
  });

  const platformText = data.platform || "Illumina Novaseq X Plus";
  const platformLine = platformText.toLowerCase().includes("platform") ? platformText : `On ${platformText} Platform`;
  elements.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 1600 },
      children: [
        new TextRun({
          text: platformLine,
          bold: true,
          font: "Times New Roman",
          size: 40, // 20pt
          color: "000000"
        })
      ]
    })
  );



  // Submitted to Block (Centered, Orange, stacked)
  elements.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 80 },
      children: [
        new TextRun({
          text: "Submitted to:",
          bold: true,
          font: "Times New Roman",
          size: 28, // 14pt
          color: "E06D1B"
        })
      ]
    })
  );

  const submittedToName = data.submitted_to || data.client_name || "Dr. Amit Gupta";
  elements.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 60 },
      children: [
        new TextRun({
          text: submittedToName,
          bold: true,
          font: "Times New Roman",
          size: 32, // 16pt
          color: "E06D1B"
        })
      ]
    })
  );

  const rawOrg = data.client_org || "Symbiont Life Sciences";
  const displayOrg = (!rawOrg || /soil|rhizosphere|susceptible|variety/i.test(rawOrg)) ? "INDIA" : rawOrg;
  elements.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 60 },
      children: [
        new TextRun({
          text: displayOrg,
          bold: true,
          font: "Times New Roman",
          size: 28, // 14pt
          color: "E06D1B"
        })
      ]
    })
  );

  const showCountry = displayOrg !== "INDIA" && (!data.client_org || data.client_org === "Symbiont Life Sciences");
  if (showCountry) {
    elements.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 1600 },
        children: [
          new TextRun({
            text: "India",
            bold: true,
            font: "Times New Roman",
            size: 28, // 14pt
            color: "E06D1B"
          })
        ]
      })
    );
  } else {
    elements.push(new Paragraph({ spacing: { after: 1600 } }));
  }

  // Submitted by Block (Centered, Blue, stacked)
  elements.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 80 },
      children: [
        new TextRun({
          text: "Submitted by:",
          font: "Times New Roman",
          size: 24, // 12pt
          color: "1F4E78"
        })
      ]
    })
  );

  elements.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 60 },
      children: [
        new TextRun({
          text: "Unigenome",
          bold: true,
          font: "Times New Roman",
          size: 28, // 14pt
          color: "1F4E78"
        })
      ]
    })
  );

  elements.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 40 },
      children: [
        new TextRun({
          text: "A life sciences division of Unipath Specialty Laboratory Ltd.",
          font: "Times New Roman",
          size: 22, // 11pt
          color: "1F4E78"
        })
      ]
    })
  );

  elements.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 20 },
      children: [
        new TextRun({
          text: "3rd Floor, PASL House | Beside Sahjanand College | Panjara pol, Ambawadi,",
          font: "Times New Roman",
          size: 20,
          color: "1F4E78"
        })
      ]
    })
  );

  elements.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 20 },
      children: [
        new TextRun({
          text: "Ahmedabad – 380015 | Gujarat, India Tel :- +91-79-66197701",
          font: "Times New Roman",
          size: 20,
          color: "1F4E78"
        })
      ]
    })
  );

  elements.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 2200 },
      children: [
        new TextRun({
          text: "genomics@unipath.in | www.unigenome.in",
          font: "Times New Roman",
          size: 20, // 10pt
          color: "1F4E78"
        })
      ]
    })
  );

  // Bottom horizontal divider (gray thin line)
  elements.push(
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: {
        top: { style: BorderStyle.NONE },
        bottom: { style: BorderStyle.SINGLE, size: 6, color: "D3D3D3" },
        left: { style: BorderStyle.NONE },
        right: { style: BorderStyle.NONE },
        insideHorizontal: { style: BorderStyle.NONE },
        insideVertical: { style: BorderStyle.NONE }
      },
      rows: [
        new TableRow({
          children: [
            new TableCell({
              children: [],
              borders: {
                top: { style: BorderStyle.NONE },
                bottom: { style: BorderStyle.SINGLE, size: 6, color: "D3D3D3" },
                left: { style: BorderStyle.NONE },
                right: { style: BorderStyle.NONE }
              }
            })
          ]
        })
      ]
    })
  );

  elements.push(new Paragraph({ spacing: { before: 120 } }));

  // Bottom footer block
  elements.push(
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: {
        top: { style: BorderStyle.NONE },
        bottom: { style: BorderStyle.NONE },
        left: { style: BorderStyle.NONE },
        right: { style: BorderStyle.NONE },
        insideHorizontal: { style: BorderStyle.NONE },
        insideVertical: { style: BorderStyle.NONE }
      },
      rows: [
        new TableRow({
          children: [
            new TableCell({
              width: { size: 90, type: WidthType.PERCENTAGE },
              borders: {
                top: { style: BorderStyle.NONE },
                bottom: { style: BorderStyle.NONE },
                left: { style: BorderStyle.NONE },
                right: { style: BorderStyle.NONE }
              },
              children: [
                new Paragraph({
                  alignment: AlignmentType.LEFT,
                  children: [
                    new TextRun({
                      text: "Unigenome | Confidential Restricted use only",
                      font: "Times New Roman",
                      size: 18,
                      color: "7F8C8D"
                    })
                  ]
                })
              ]
            }),
            new TableCell({
              width: { size: 10, type: WidthType.PERCENTAGE },
              borders: {
                top: { style: BorderStyle.NONE },
                bottom: { style: BorderStyle.NONE },
                left: { style: BorderStyle.NONE },
                right: { style: BorderStyle.NONE }
              },
              children: [
                new Paragraph({
                  alignment: AlignmentType.RIGHT,
                  children: [
                    new TextRun({
                      text: "1",
                      font: "Times New Roman",
                      size: 18,
                      color: "7F8C8D",
                      bold: true
                    })
                  ]
                })
              ]
            })
          ]
        })
      ]
    })
  );

  return elements;
}
