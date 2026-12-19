const fs = require('fs');
const Tesseract = require('tesseract.js');

const MIN_PDF_TEXT_LENGTH = 40;

async function extractPdfTextWithPdfJs(filePath) {
  const pdfjsLib = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const data = new Uint8Array(fs.readFileSync(filePath));
  const loadingTask = pdfjsLib.getDocument({ data, verbosity: 0 });
  const pdf = await loadingTask.promise;

  const pageTexts = [];
  for (let i = 1; i <= pdf.numPages; i += 1) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    const lines = content.items
      .map((item) => (item.hasEOL ? `${item.str}\n` : `${item.str} `))
      .join('');
    pageTexts.push(lines);
  }
  return pageTexts.join('\n').trim();
}

async function extractTextFromDocument(filePath, mimeType) {
  if (mimeType === 'application/pdf') {
    const text = await extractPdfTextWithPdfJs(filePath);

    if (text.length >= MIN_PDF_TEXT_LENGTH) {
      return {
        text,
        method: 'PDF_TEXT',
      };
    }

    return {
      text,
      method: 'PDF_TEXT',
      warning: 'PDF contains minimal embedded text; may be a scanned document.',
    };
  }

  if (mimeType === 'image/jpeg' || mimeType === 'image/jpg' || mimeType === 'image/png') {
    const result = await Tesseract.recognize(filePath, 'eng');
    const text = (result?.data?.text || '').trim();
    return {
      text,
      method: 'OCR',
    };
  }

  throw new Error(`Unsupported MIME type for text extraction: ${mimeType}`);
}

module.exports = {
  extractTextFromDocument,
};
