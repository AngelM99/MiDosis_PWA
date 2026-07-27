const fs = require('fs');
const path = require('path');

async function main() {
  const pdfjsLib = require('./node_modules/pdfjs-dist/legacy/build/pdf.js');
  pdfjsLib.GlobalWorkerOptions.workerSrc = false;
  
  const data = new Uint8Array(fs.readFileSync('Documentacion.pdf'));
  
  const loadingTask = pdfjsLib.getDocument({ data });
  const pdfDocument = await loadingTask.promise;
  
  console.log('Pages:', pdfDocument.numPages);
  
  let fullText = '';
  
  for (let pageNum = 1; pageNum <= pdfDocument.numPages; pageNum++) {
    const page = await pdfDocument.getPage(pageNum);
    const textContent = await page.getTextContent();
    const pageText = textContent.items.map(item => item.str).join(' ');
    fullText += `\n=== PAGE ${pageNum} ===\n${pageText}\n`;
    console.log(`Page ${pageNum}: ${pageText.substring(0, 100)}`);
  }
  
  fs.writeFileSync('doc_text.txt', fullText);
  console.log('\nDONE - wrote doc_text.txt, total length:', fullText.length);
}

main().catch(err => console.error('Error:', err.message, err.stack));
