import mammoth from 'mammoth';
import { PDFDocument } from 'pdf-lib';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import { countWords } from '../shared/platform.ts';
import type { DocumentChunk } from '../shared/platform.ts';
import { generateWithFallback } from './geminiClient.ts';

const MAX_UPLOAD_BYTES = 12 * 1024 * 1024; // 12 MB

const ALLOWED_EXTENSIONS = new Set([
  '.pdf',
  '.docx',
  '.txt',
  '.md',
  '.markdown',
  '.csv',
  '.json',
  '.html',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
]);

export interface ExtractedDocumentPayload {
  text: string;
  pageCount: number;
  wordCount: number;
  charCount: number;
  detectedLanguage: string;
  ocrApplied: boolean;
  fileType: string;
  chunks: DocumentChunk[];
}

function getExtension(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot >= 0 ? name.slice(dot).toLowerCase() : '';
}

/**
 * Normalizes line endings, strips invisible control characters, collapses
 * excessive spaces/blank lines, and removes consecutive duplicate paragraphs
 * to speed up LLM processing and eliminate repetition.
 */
export function cleanSourceText(raw: string): string {
  const normalized = raw
    .replace(/\r\n?/g, '\n')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/[\t ]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  if (!normalized) return '';

  const paragraphs = normalized.split('\n\n');
  const deduped: string[] = [];
  let prevKey = '';
  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (key === prevKey) continue;
    deduped.push(trimmed);
    prevKey = key;
  }
  return deduped.join('\n\n');
}

export function detectLanguageHeuristic(text: string): string {
  const sample = text.slice(0, 3000);
  if (/[\u0900-\u097F]/.test(sample)) return 'Hindi';
  if (/[\u3040-\u30FF]/.test(sample)) return 'Japanese';
  if (/[\u4E00-\u9FFF]/.test(sample)) return 'Mandarin Chinese';
  if (/[\uAC00-\uD7AF]/.test(sample)) return 'Korean';
  if (/[\u0600-\u06FF]/.test(sample)) return 'Arabic';

  const lower = ` ${sample.toLowerCase()} `;
  const score = (words: string[]) =>
    words.reduce((acc, w) => acc + (lower.includes(` ${w} `) ? 1 : 0), 0);

  const candidates: Array<{ lang: string; hits: number }> = [
    { lang: 'Spanish', hits: score(['el', 'la', 'los', 'las', 'que', 'para', 'con', 'una', 'por']) },
    { lang: 'French', hits: score(['le', 'la', 'les', 'des', 'que', 'dans', 'pour', 'une', 'avec']) },
    { lang: 'German', hits: score(['der', 'die', 'das', 'und', 'ist', 'für', 'mit', 'nicht', 'eine']) },
    { lang: 'Portuguese', hits: score(['não', 'para', 'com', 'uma', 'que', 'dos', 'das', 'como']) },
    { lang: 'English', hits: score(['the', 'and', 'for', 'that', 'with', 'this', 'from', 'are']) },
  ];

  candidates.sort((a, b) => b.hits - a.hits);
  return candidates[0].hits > 0 ? candidates[0].lang : 'English';
}

export function chunkDocumentText(
  text: string,
  targetChunkChars = 1400,
  overlapChars = 180
): DocumentChunk[] {
  const normalized = text.replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];

  // Respect explicit [Page N] markers when present
  const pageRegex = /\[Page\s+(\d+)\]/gi;
  const pageMarkers: Array<{ index: number; page: string }> = [];
  let match: RegExpExecArray | null;
  while ((match = pageRegex.exec(normalized)) !== null) {
    pageMarkers.push({ index: match.index, page: `Page ${match[1]}` });
  }

  const getPageForOffset = (offset: number, chunkIndex: number): string => {
    if (pageMarkers.length === 0) {
      return `Section ${chunkIndex + 1}`;
    }
    let label = pageMarkers[0].page;
    for (const marker of pageMarkers) {
      if (marker.index <= offset) {
        label = marker.page;
      } else {
        break;
      }
    }
    return label;
  };

  const chunks: DocumentChunk[] = [];
  let cursor = 0;
  let chunkIdx = 0;

  while (cursor < normalized.length && chunkIdx < 160) {
    let end = Math.min(cursor + targetChunkChars, normalized.length);
    if (end < normalized.length) {
      const paragraphBreak = normalized.lastIndexOf('\n\n', end);
      const sentenceBreak = normalized.lastIndexOf('. ', end);
      if (paragraphBreak > cursor + targetChunkChars * 0.55) {
        end = paragraphBreak + 2;
      } else if (sentenceBreak > cursor + targetChunkChars * 0.6) {
        end = sentenceBreak + 2;
      }
    }

    const slice = normalized.slice(cursor, end).trim();
    if (slice.length > 0) {
      chunks.push({
        index: chunkIdx,
        pageLabel: getPageForOffset(cursor, chunkIdx),
        text: slice,
      });
      chunkIdx += 1;
    }

    if (end >= normalized.length) break;
    cursor = Math.max(end - overlapChars, cursor + 200);
  }

  return chunks;
}

export class DocumentValidationError extends Error {
  readonly statusCode = 400;
  constructor(message: string) {
    super(message);
    this.name = 'DocumentValidationError';
  }
}

function hasPdfMagicHeader(buffer: Buffer): boolean {
  const head = buffer.subarray(0, Math.min(1024, buffer.byteLength)).toString('latin1');
  return head.includes('%PDF-');
}

function hasZipMagicHeader(buffer: Buffer): boolean {
  return buffer.byteLength >= 4 && buffer[0] === 0x50 && buffer[1] === 0x4b;
}

function hasValidImageMagicHeader(buffer: Buffer, ext: string): boolean {
  if (buffer.byteLength < 12) return false;
  if (ext === '.png') {
    return (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    );
  }
  if (ext === '.jpg' || ext === '.jpeg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (ext === '.webp') {
    return (
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  return false;
}

export async function extractDocumentContent(params: {
  fileName: string;
  mimeType: string;
  dataBase64: string;
  ai: GoogleGenAI | (() => GoogleGenAI);
}): Promise<ExtractedDocumentPayload> {
  const resolveAi = () => (typeof params.ai === 'function' ? params.ai() : params.ai);
  const ext = getExtension(params.fileName);
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    throw new DocumentValidationError(
      `Unsupported file extension "${ext || 'unknown'}". Supported formats: PDF, DOCX, TXT, MD, CSV, JSON, HTML, PNG, JPG, WEBP.`
    );
  }

  const buffer = Buffer.from(params.dataBase64, 'base64');
  if (buffer.byteLength === 0) {
    throw new DocumentValidationError('Uploaded file is empty.');
  }
  if (buffer.byteLength > MAX_UPLOAD_BYTES) {
    throw new DocumentValidationError('File exceeds the 12 MB upload limit.');
  }

  // 1. Word DOCX extraction using mammoth
  if (
    ext === '.docx' ||
    params.mimeType ===
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    if (!hasZipMagicHeader(buffer)) {
      throw new DocumentValidationError(
        'The uploaded DOCX file appears corrupted or is not a valid Word document.'
      );
    }
    let text = '';
    try {
      const result = await mammoth.extractRawText({ buffer });
      text = result.value.trim();
    } catch {
      throw new DocumentValidationError(
        'Could not parse this DOCX file. Please verify the file is not corrupted or password-protected.'
      );
    }
    if (!text) {
      throw new DocumentValidationError('Could not extract readable text from this DOCX file.');
    }
    const wordCount = countWords(text);
    return {
      text,
      pageCount: Math.max(1, Math.ceil(wordCount / 450)),
      wordCount,
      charCount: text.length,
      detectedLanguage: detectLanguageHeuristic(text),
      ocrApplied: false,
      fileType: 'DOCX',
      chunks: chunkDocumentText(text),
    };
  }

  // 2. PDF extraction (supports both digital and scanned PDFs via Gemini multimodal OCR)
  if (ext === '.pdf' || params.mimeType === 'application/pdf') {
    if (!hasPdfMagicHeader(buffer)) {
      throw new DocumentValidationError(
        'The uploaded file is not a valid PDF document (missing PDF header).'
      );
    }
    let pageCount = 1;
    try {
      const pdfDoc = await PDFDocument.load(buffer, { ignoreEncryption: true });
      pageCount = Math.max(1, pdfDoc.getPageCount());
    } catch {
      throw new DocumentValidationError(
        'The uploaded PDF appears corrupted or unreadable. Please upload a valid PDF file.'
      );
    }

    const { response: ocrResponse } = await generateWithFallback(resolveAi(), {
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: 'application/pdf',
              data: params.dataBase64,
            },
          },
          {
            text: 'Extract all readable text from every page of this PDF faithfully (applying OCR to any scanned pages or figures with text). Prefix each page with `[Page N]` on its own line. Preserve headings, tables, numbers, and names accurately. Return ONLY the extracted document text without commentary.',
          },
        ],
      },
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });

    const text = ocrResponse.text?.trim() ?? '';
    if (!text) {
      throw new DocumentValidationError(
        'No readable text could be extracted from this PDF. Verify the document is not blank or corrupted.'
      );
    }

    const wordCount = countWords(text);
    return {
      text,
      pageCount,
      wordCount,
      charCount: text.length,
      detectedLanguage: detectLanguageHeuristic(text),
      ocrApplied: true,
      fileType: 'PDF',
      chunks: chunkDocumentText(text),
    };
  }

  // 3. Scanned Image OCR (.png, .jpg, .jpeg, .webp)
  if (ext === '.png' || ext === '.jpg' || ext === '.jpeg' || ext === '.webp') {
    if (!hasValidImageMagicHeader(buffer, ext)) {
      throw new DocumentValidationError(
        `The uploaded ${ext.toUpperCase()} image appears corrupted or does not match its file format.`
      );
    }
    const mime =
      ext === '.png'
        ? 'image/png'
        : ext === '.webp'
          ? 'image/webp'
          : 'image/jpeg';
    const { response: ocrResponse } = await generateWithFallback(resolveAi(), {
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: mime,
              data: params.dataBase64,
            },
          },
          {
            text: 'Perform accurate OCR on this scanned document image. Extract all text, headings, numbers, dates, and structured lines faithfully. Return ONLY the extracted text without commentary.',
          },
        ],
      },
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });

    const text = ocrResponse.text?.trim() ?? '';
    if (!text) {
      throw new DocumentValidationError('OCR could not detect readable text in this image.');
    }

    const wordCount = countWords(text);
    return {
      text,
      pageCount: 1,
      wordCount,
      charCount: text.length,
      detectedLanguage: detectLanguageHeuristic(text),
      ocrApplied: true,
      fileType: 'IMAGE (OCR)',
      chunks: chunkDocumentText(text),
    };
  }

  // 4. Plain text / Markdown / CSV / JSON / HTML
  let text = buffer.toString('utf8').trim();
  if (ext === '.html') {
    text = text
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }
  if (!text) {
    throw new DocumentValidationError('The uploaded text file is empty.');
  }

  const wordCount = countWords(text);
  return {
    text,
    pageCount: Math.max(1, Math.ceil(wordCount / 450)),
    wordCount,
    charCount: text.length,
    detectedLanguage: detectLanguageHeuristic(text),
    ocrApplied: false,
    fileType: ext.replace('.', '').toUpperCase() || 'TXT',
    chunks: chunkDocumentText(text),
  };
}
