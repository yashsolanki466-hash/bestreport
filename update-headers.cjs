const fs = require('fs');

// 1. Update 11-dge.ejs
let dgeFile = fs.readFileSync('templates/files/sections/11-dge.ejs', 'utf-8');
const searchHeader = '<h3>5.<%= dgeSecNum %>. Differential expression analysis</h3>';
const replaceHeader = `<% if (typeof isLncRNA !== 'undefined' && isLncRNA) { %>
                            <h3>5.<%= dgeSecNum %>. Differential Expression Analysis of lncRNA Transcripts</h3>
                        <% } else { %>
                            <h3>5.<%= dgeSecNum %>. Differential expression analysis</h3>
                        <% } %>`;

if (dgeFile.includes(searchHeader)) {
    dgeFile = dgeFile.replace(searchHeader, replaceHeader);
    fs.writeFileSync('templates/files/sections/11-dge.ejs', dgeFile);
    console.log('Updated 11-dge.ejs');
}

// 2. Update report_comprehensive.ejs
let compFile = fs.readFileSync('templates/report_comprehensive.ejs', 'utf-8');

// The header
if (compFile.includes(searchHeader)) {
    compFile = compFile.replace(searchHeader, replaceHeader);
}

// The Left TOC
const tocSearch1 = '<a href="#section-10" class="toc-level-2">5.<%= dgeSecNum %>. Differential expression analysis</a>';
const tocReplace1 = `<% if (typeof isLncRNA !== 'undefined' && isLncRNA) { %>
                            <a href="#section-10" class="toc-level-2">5.<%= dgeSecNum %>. Differential Expression Analysis of lncRNA Transcripts</a>
                        <% } else { %>
                            <a href="#section-10" class="toc-level-2">5.<%= dgeSecNum %>. Differential expression analysis</a>
                        <% } %>`;
if (compFile.includes(tocSearch1)) {
    compFile = compFile.replace(tocSearch1, tocReplace1);
} else {
    // try with multiline whitespace
    const tocSearch1Multiline = `<a href="#section-10" class="toc-level-2">5.<%= dgeSecNum %>. Differential expression analysis</a>`;
    const tocReplace1Multiline = `<% if (typeof isLncRNA !== 'undefined' && isLncRNA) { %>
                            <a href="#section-10" class="toc-level-2">5.<%= dgeSecNum %>. Differential Expression Analysis of lncRNA Transcripts</a>
                        <% } else { %>
                            <a href="#section-10" class="toc-level-2">5.<%= dgeSecNum %>. Differential expression analysis</a>
                        <% } %>`;
    if (compFile.includes(tocSearch1Multiline)) {
        compFile = compFile.replace(tocSearch1Multiline, tocReplace1Multiline);
    }
}

// The Printable TOC
const tocSearch2 = '<span class="title">5.<%= dgeSecNum %>. Differential expression analysis</span>';
const tocReplace2 = `<% if (typeof isLncRNA !== 'undefined' && isLncRNA) { %>
                          <span class="title">5.<%= dgeSecNum %>. Differential Expression Analysis of lncRNA Transcripts</span>
                        <% } else { %>
                          <span class="title">5.<%= dgeSecNum %>. Differential expression analysis</span>
                        <% } %>`;
if (compFile.includes(tocSearch2)) {
    compFile = compFile.replace(tocSearch2, tocReplace2);
}

fs.writeFileSync('templates/report_comprehensive.ejs', compFile);
console.log('Updated report_comprehensive.ejs');
