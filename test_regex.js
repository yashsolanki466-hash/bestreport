const html = `<div class="tapestation-card">
    <img src="data:image/png;base64,test" alt="TapeStation PMC-1"
        style="max-width: 100%; max-height: 500px; object-fit: contain;" />
    <span>Figure 4.1.1: PMC-1</span>
</div>`;
const cardRegex = /<div class="tapestation-card">([\s\S]*?)<\/div>/gi;
let cardMatch;
const tapestation_images = [];
while ((cardMatch = cardRegex.exec(html)) !== null) {
  const cardHtml = cardMatch[1];
  const imgSrcMatch = cardHtml.match(/src="([^"]+)"/i);
  console.log("src match:", imgSrcMatch ? imgSrcMatch[1] : "null");
}
