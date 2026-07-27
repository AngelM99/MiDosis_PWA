import { readFileSync, writeFileSync } from 'fs';
import pdfParse from 'pdf-parse/lib/pdf-parse.js';

const buf = readFileSync('Documentacion.pdf');
pdfParse(buf).then(data => {
  writeFileSync('doc_text.txt', data.text);
  console.log('Pages:', data.numpages);
  console.log('Text length:', data.text.length);
  console.log('--- FIRST 5000 chars ---');
  console.log(data.text.substring(0, 5000));
}).catch(err => {
  console.error('Error:', err.message);
  // Try alternative
  import('pdf-parse').then(m => {
    const fn = m.default || m;
    return fn(buf);
  }).then(data => {
    writeFileSync('doc_text.txt', data.text);
    console.log('Success via alternative!');
  }).catch(e2 => console.error('Alt error:', e2.message));
});
