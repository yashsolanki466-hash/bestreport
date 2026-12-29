const fs = require('fs');
let content = fs.readFileSync('templates/files/sections/11-dge.ejs', 'utf-8');

const regex = /<\!-- Interactive Charts moved to Standalone DGE Explorer -->[\s\S]*?<!-- Tab switching script -->/;
const replacement = `<% if (dge_figures.length > 0) { 
  const fig = dge_figures[0];
%>
    <div style="margin-top: 24px; display: flex; flex-direction: column; gap: 32px;">
        <!-- Comparison 1 Heatmap -->
        <% if (fig.heatmap_png_src) { %>
            <div style="border: 1px solid #e8ecf2; border-radius: 6px; overflow: hidden; background: #fff; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05);">
                <div style="padding: 10px 16px; background: #f8f9fa; border-bottom: 1px solid #e8ecf2; font-weight: 600; font-size: 13px; color: #334155;">
                    Expression Heatmap - <%= fig.comparison %>
                </div>
                <div style="padding: 20px; text-align: center;">
                    <img src="<%= fig.heatmap_png_src %>" alt="Heatmap" style="max-width: 100%; height: auto;" />
                </div>
            </div>
        <% } %>

        <!-- Comparison 1 Volcano Plot -->
        <div style="border: 1px solid #e8ecf2; border-radius: 6px; overflow: hidden; background: #fff; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05);">
            <div style="padding: 10px 16px; background: #f8f9fa; border-bottom: 1px solid #e8ecf2; font-weight: 600; font-size: 13px; color: #334155;">
                Volcano Plot - <%= fig.comparison %>
            </div>
            <div style="padding: 20px; position: relative;">
                <canvas id="comp1-volcano" style="width: 100%; height: 400px;"></canvas>
            </div>
        </div>

        <!-- Comparison 1 MA Plot -->
        <div style="border: 1px solid #e8ecf2; border-radius: 6px; overflow: hidden; background: #fff; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05);">
            <div style="padding: 10px 16px; background: #f8f9fa; border-bottom: 1px solid #e8ecf2; font-weight: 600; font-size: 13px; color: #334155;">
                MA Plot - <%= fig.comparison %>
            </div>
            <div style="padding: 20px; position: relative;">
                <canvas id="comp1-ma" style="width: 100%; height: 400px;"></canvas>
            </div>
        </div>
        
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
                var up = data.upregulated || [];
                var down = data.downregulated || [];
                var ns = data.nonsignificant || [];
                
                function buildVol(pts, c) { return pts.map(function(p){return {x: p.log2FoldChange, y: -Math.log10(p.pvalue), gene: p.gene_name || p.gene_id, backgroundColor: c}}); }
                function buildMa(pts, c) { return pts.map(function(p){return {x: p.baseMean, y: p.log2FoldChange, gene: p.gene_name || p.gene_id, backgroundColor: c}}); }
                
                var vUp = buildVol(up, '#e07862'), vDown = buildVol(down, '#6fa0dd'), vNs = buildVol(ns, '#aab0b8');
                var mUp = buildMa(up, '#e07862'), mDown = buildMa(down, '#6fa0dd'), mNs = buildMa(ns, '#aab0b8');
                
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
                                        return ctx.raw.gene + ' (' + ctx.parsed.x.toFixed(2) + ', ' + ctx.parsed.y.toFixed(2) + ')';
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

                new Chart(document.getElementById('comp1-volcano').getContext('2d'), {
                    type: 'scatter',
                    data: { datasets: [
                        { label:'Up', data:vUp, backgroundColor:'#e07862'},
                        { label:'Down', data:vDown, backgroundColor:'#6fa0dd'},
                        { label:'NS', data:vNs, backgroundColor:'#aab0b8'}
                    ]},
                    options: opts('linear', 'log2(Fold Change)', '-log10(p-value)')
                });
                
                new Chart(document.getElementById('comp1-ma').getContext('2d'), {
                    type: 'scatter',
                    data: { datasets: [
                        { label:'Up', data:mUp, backgroundColor:'#e07862'},
                        { label:'Down', data:mDown, backgroundColor:'#6fa0dd'},
                        { label:'NS', data:mNs, backgroundColor:'#aab0b8'}
                    ]},
                    options: opts('logarithmic', 'Mean Expression (baseMean)', 'log2(Fold Change)')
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
    </div>
<% } %>

<!-- Tab switching script -->`;

content = content.replace(regex, replacement);
fs.writeFileSync('templates/files/sections/11-dge.ejs', content);
console.log("Success");
