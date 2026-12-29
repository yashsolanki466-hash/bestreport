const fs = require('fs');

let content = fs.readFileSync('templates/files/sections/11-dge.ejs', 'utf-8');

// The section starts at line 198: <% if (dge_figures && dge_figures.length > 0) { %>
// And ends at <!-- Tab switching script --> around line 326.

const regex = /<\% if \(dge_figures && dge_figures\.length > 0\) \{ \%>[\s\S]*?<\!-- Tab switching script -->/;

const replacement = `<% if (dge_figures && dge_figures.length > 0) { 
    const fig = dge_figures[0];
%>
    <!-- MA Plot Section -->
    <h4 id="section-5-8-1">5.<%= dgeSecNum %>.1. MA Plot for differentially expressed genes</h4>
    <p><%= static_snippets.dge?.ma_plot_text || '' %></p>
    
    <div style="margin-top: 16px; margin-bottom: 32px; border: 1px solid #e8ecf2; border-radius: 6px; overflow: hidden; background: #fff; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05);">
        <div style="padding: 10px 16px; background: #f8f9fa; border-bottom: 1px solid #e8ecf2; font-weight: 600; font-size: 13px; color: #334155; display: flex; justify-content: space-between; align-items: center;">
            <span>MA Plot - <%= fig.comparison %></span>
            <button onclick="document.getElementById('ma-wrapper').requestFullscreen()" style="background: none; border: 1px solid #cbd5e1; border-radius: 4px; padding: 4px 8px; cursor: pointer; font-size: 11px;">Fullscreen View</button>
        </div>
        <div id="ma-wrapper" style="padding: 20px; position: relative; background: #fff;">
            <canvas id="comp1-ma" style="width: 100%; height: 400px;"></canvas>
        </div>
    </div>

    <!-- Volcano Plot Section -->
    <h4 id="section-5-8-2">5.<%= dgeSecNum %>.2. Volcano plot for differentially expressed genes</h4>
    <p><%= static_snippets.dge?.volcano_plot_text || '' %></p>
    
    <div style="margin-top: 16px; margin-bottom: 32px; border: 1px solid #e8ecf2; border-radius: 6px; overflow: hidden; background: #fff; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05);">
        <div style="padding: 10px 16px; background: #f8f9fa; border-bottom: 1px solid #e8ecf2; font-weight: 600; font-size: 13px; color: #334155; display: flex; justify-content: space-between; align-items: center;">
            <span>Volcano Plot - <%= fig.comparison %></span>
            <button onclick="document.getElementById('volcano-wrapper').requestFullscreen()" style="background: none; border: 1px solid #cbd5e1; border-radius: 4px; padding: 4px 8px; cursor: pointer; font-size: 11px;">Fullscreen View</button>
        </div>
        <div id="volcano-wrapper" style="padding: 20px; position: relative; background: #fff;">
            <canvas id="comp1-volcano" style="width: 100%; height: 400px;"></canvas>
        </div>
    </div>

    <!-- Heatmap Section -->
    <h4 id="section-5-8-3">5.<%= dgeSecNum %>.3. Expression Heatmap for differentially expressed genes</h4>
    <p>The expression heatmap visualizes the normalized expression levels of significant differentially expressed genes across samples.</p>
    
    <% if (fig.heatmap_png_src) { %>
        <div style="margin-top: 16px; margin-bottom: 32px; border: 1px solid #e8ecf2; border-radius: 6px; overflow: hidden; background: #fff; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05);">
            <div style="padding: 10px 16px; background: #f8f9fa; border-bottom: 1px solid #e8ecf2; font-weight: 600; font-size: 13px; color: #334155; display: flex; justify-content: space-between; align-items: center;">
                <span>Expression Heatmap - <%= fig.comparison %></span>
                <button onclick="document.getElementById('heatmap-wrapper').requestFullscreen()" style="background: none; border: 1px solid #cbd5e1; border-radius: 4px; padding: 4px 8px; cursor: pointer; font-size: 11px;">Fullscreen View</button>
            </div>
            <div id="heatmap-wrapper" style="padding: 20px; text-align: center; background: #fff;">
                <img src="<%= fig.heatmap_png_src %>" alt="Heatmap" style="max-width: 100%; height: auto; max-height: 85vh; object-fit: contain;" />
            </div>
        </div>
    <% } %>

    <% if (fig.plot_data_json) { %>
    <script type="application/json" id="plotdata-comp1"><%- fig.plot_data_json %></script>
    <% } else { %>
    <script type="application/json" id="plotdata-comp1">{}</script>
    <% } %>
    
    <script>
    document.addEventListener('DOMContentLoaded', function() {
        if (typeof Chart === 'undefined') {
            console.error("Chart.js is not loaded.");
            return;
        }
        try {
            var rawData = document.getElementById('plotdata-comp1').textContent;
            var data = JSON.parse(rawData);
            
            // Assuming data has .ma and .volcano properties
            var mUp = data.ma?.up || [];
            var mDown = data.ma?.down || [];
            var mNs = data.ma?.ns || [];
            
            var vUp = data.volcano?.up || [];
            var vDown = data.volcano?.down || [];
            var vNs = data.volcano?.ns || [];
            
            var opts = function(xType, xLabel, yLabel) {
                return {
                    responsive: true,
                    maintainAspectRatio: false,
                    animation: false,
                    plugins: {
                        legend: { display: false },
                        tooltip: {
                            callbacks: {
                                label: function(ctx) {
                                    return (ctx.raw.gene || ctx.raw.gene_id) + ' (' + ctx.parsed.x.toFixed(2) + ', ' + ctx.parsed.y.toFixed(2) + ')';
                                }
                            }
                        }
                    },
                    scales: {
                        x: { type: xType, title: { display: true, text: xLabel, font:{weight:'bold'} } },
                        y: { title: { display: true, text: yLabel, font:{weight:'bold'} } }
                    },
                    elements: {
                        point: { radius: 2.5, hoverRadius: 5 }
                    }
                };
            };

            new Chart(document.getElementById('comp1-ma').getContext('2d'), {
                type: 'scatter',
                data: { datasets: [
                    { label:'Up', data:mUp, backgroundColor:'#e07862'},
                    { label:'Down', data:mDown, backgroundColor:'#6fa0dd'},
                    { label:'NS', data:mNs, backgroundColor:'#aab0b8'}
                ]},
                options: opts('logarithmic', 'Mean Expression (baseMean)', 'log2(Fold Change)')
            });
            
            new Chart(document.getElementById('comp1-volcano').getContext('2d'), {
                type: 'scatter',
                data: { datasets: [
                    { label:'Up', data:vUp, backgroundColor:'#e07862'},
                    { label:'Down', data:vDown, backgroundColor:'#6fa0dd'},
                    { label:'NS', data:vNs, backgroundColor:'#aab0b8'}
                ]},
                options: opts('linear', 'log2(Fold Change)', '-log10(p-value)')
            });
            
        } catch (e) {
            console.error("Error rendering comparison 1 charts", e);
        }
    });
    </script>

    <div style="margin-top: 16px; padding: 16px 20px; border: 1px solid #e2e8f0; border-radius: 6px; background: #f8fafc; font-size: 13.5px; color: #475569; display: flex; align-items: center; justify-content: space-between;">
        <div>
            <strong>Interactive DGE Explorer:</strong> Explore the full dataset across all comparisons with zoomable, dynamic plots.
        </div>
        <a href="05_differential_expression_analysis/interactive_dge.html" target="_blank" style="display: inline-block; padding: 8px 16px; background: var(--color-primary); color: #fff; text-decoration: none; border-radius: 4px; font-weight: 600;">Open Explorer</a>
    </div>
<% } %>

<!-- Tab switching script -->`;

content = content.replace(regex, replacement);
fs.writeFileSync('templates/files/sections/11-dge.ejs', content);
console.log("Success replacing 11-dge.ejs");
