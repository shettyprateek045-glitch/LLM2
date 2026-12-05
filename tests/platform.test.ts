import assert from 'node:assert/strict';
import { after, describe, test } from 'node:test';
import { Document, Packer, Paragraph } from 'docx';
import { jsPDF } from 'jspdf';
import { PDFDocument } from 'pdf-lib';
import type { GoogleGenAI } from '@google/genai';
import {
  buildAdvancedSummaryPrompt,
  computeSummaryStats,
  countWords,
  DEFAULT_SUMMARY_CONFIG,
  summaryRecordToMarkdown,
  summaryRecordToPlainText,
} from '../src/shared/platform.ts';
import type { SummaryRecord } from '../src/shared/platform.ts';
import { analyzeWordFrequencies } from '../src/lib/wordFrequency.ts';
import {
  chunkDocumentText,
  detectLanguageHeuristic,
  DocumentValidationError,
  extractDocumentContent,
} from '../src/server/docProcessor.ts';
import {
  appendChatMessages,
  changeUserPassword,
  clearChatHistory,
  confirmPasswordReset,
  deleteUserAccount,
  getDocumentById,
  listChatHistory,
  listDocuments,
  listSummaries,
  listTemplates,
  loginUser,
  registerUser,
  requestPasswordReset,
  resolveUserFromToken,
  revokeSession,
  saveDocument,
  saveSummary,
  saveTemplate,
  verifyUserEmail,
} from '../src/server/store.ts';

const createdUserIds: string[] = [];

after(() => {
  for (const id of createdUserIds) {
    try {
      deleteUserAccount(id);
    } catch {
      // ignore cleanup errors
    }
  }
});

describe('Shared Summarization & Formatting Engine', () => {
  test('countWords handles punctuation, whitespace, and empty strings', () => {
    assert.equal(countWords(''), 0);
    assert.equal(countWords('   \n\t  '), 0);
    assert.equal(countWords('IntelliSummarize AI processes multi-page PDFs quickly.'), 6);
  });

  test('buildAdvancedSummaryPrompt includes length, style, tone, audience, language, and constraints', () => {
    const { systemInstruction, userPromptTemplate } = buildAdvancedSummaryPrompt({
      ...DEFAULT_SUMMARY_CONFIG,
      length: 'detailed',
      style: 'academic',
      tone: 'academic',
      audience: 'researchers',
      outputLanguage: 'Spanish',
      priorityTopics: 'sample size, p-values',
      excludedTopics: 'author bios',
      customInstructions: 'Cite tables verbatim',
    });

    assert.ok(systemInstruction.includes('Detailed'));
    assert.ok(systemInstruction.includes('Academic'));
    assert.ok(systemInstruction.includes('Spanish'));
    assert.ok(systemInstruction.includes('sample size, p-values'));
    assert.ok(systemInstruction.includes('author bios'));
    assert.ok(systemInstruction.includes('Cite tables verbatim'));
    assert.ok(userPromptTemplate.includes('{{DOCUMENT_TEXT}}'));
  });

  test('computeSummaryStats and Markdown/PlainText renderers produce valid structured output', () => {
    const sampleSummary: SummaryRecord['summary'] = {
      title: 'Solar Grid Reliability Analysis',
      tldr: 'Battery storage reduced peak outages by 42% across 14 regional substations.',
      overview:
        'A multi-year evaluation of utility-scale lithium iron phosphate storage demonstrated substantial stability gains during extreme heat events.',
      sections: [
        {
          heading: 'Key Findings',
          points: [
            'Outage duration fell from 4.8 hours to 2.7 hours.',
            'Substation reserve margins rose by 19%.',
          ],
        },
      ],
      conclusions: ['Grid-scale storage is cost-effective at current pack prices.'],
      recommendations: ['Deploy 4-hour storage buffers at high-load feeders by Q4 2027.'],
      keyMetrics: [{ label: 'Outage Reduction', value: '42%' }],
      sourceExcerpts: [
        {
          claim: 'Peak outages fell 42%',
          excerpt: 'Across 14 substations, peak summer outages dropped 42% year-over-year.',
          reference: 'Page 3',
        },
      ],
      detectedLanguage: 'English',
      outputLanguage: 'English',
      pipelineMode: 'direct',
      chunkCount: 1,
      extractedKeyPointCount: 4,
    };

    const stats = computeSummaryStats(sampleSummary, 850);
    assert.equal(stats.sourceWords, 850);
    assert.ok(stats.summaryWords > 25);
    assert.ok(stats.reductionPercent > 70);
    assert.equal(stats.keyPointsCount, 4);

    const record: SummaryRecord = {
      id: 'sum_unit_test',
      ownerId: 'unit-test',
      documentName: 'grid-report.pdf',
      sourceText: 'Source body text',
      config: DEFAULT_SUMMARY_CONFIG,
      summary: sampleSummary,
      stats,
      promptUsed: {
        model: 'gemini-4-hydrogen',
        systemInstruction: 'sys',
        userPrompt: 'usr',
        pipelineNote: 'note',
      },
      durationMs: 1200,
      createdAt: new Date().toISOString(),
    };

    const md = summaryRecordToMarkdown(record);
    assert.ok(md.includes('# Solar Grid Reliability Analysis'));
    assert.ok(md.includes('## Key Findings'));
    assert.ok(md.includes('## Verified Source Excerpts'));

    const txt = summaryRecordToPlainText(record);
    assert.ok(txt.includes('SOLAR GRID RELIABILITY ANALYSIS'));
    assert.ok(txt.includes('EXECUTIVE TAKEAWAY:'));
  });

  test('analyzeWordFrequencies filters stopwords and ranks frequent domain terms', () => {
    const text =
      'Neural networks transform document intelligence. Document summarization with neural retrieval improves document accuracy and citation verification.';
    const analysis = analyzeWordFrequencies(text, 20);
    assert.ok(analysis.terms.length > 0);
    assert.equal(analysis.terms[0].text, 'document');
    assert.equal(analysis.terms[0].count, 3);
  });
});

describe('Document Processing, Chunking & File Validation', () => {
  const dummyAi = {} as unknown as GoogleGenAI;

  test('detectLanguageHeuristic identifies English, Spanish, French, German, Hindi, and Japanese', () => {
    assert.equal(
      detectLanguageHeuristic('The quick research report with this analysis and findings for readers.'),
      'English'
    );
    assert.equal(
      detectLanguageHeuristic('El informe presenta las conclusiones para una estrategia con datos.'),
      'Spanish'
    );
    assert.equal(
      detectLanguageHeuristic('Le rapport analyse les données dans une étude pour les chercheurs.'),
      'French'
    );
    assert.equal(
      detectLanguageHeuristic('Der Bericht zeigt die Ergebnisse und eine Analyse für das System.'),
      'German'
    );
    assert.equal(
      detectLanguageHeuristic('यह दस्तावेज़ कृत्रिम बुद्धिमत्ता का विश्लेषण करता है।'),
      'Hindi'
    );
    assert.equal(
      detectLanguageHeuristic('この文書は人工知能の要約システムについて説明します。'),
      'Japanese'
    );
  });

  test('chunkDocumentText preserves [Page N] markers across overlapping chunks', () => {
    const page1 = `[Page 1]\n${'Alpha paragraph content about renewable energy grids. '.repeat(30)}`;
    const page2 = `[Page 2]\n${'Beta section describing storage economics and reliability. '.repeat(30)}`;
    const chunks = chunkDocumentText(`${page1}\n\n${page2}`, 900, 120);
    assert.ok(chunks.length >= 3);
    assert.equal(chunks[0].pageLabel, 'Page 1');
    assert.equal(chunks[chunks.length - 1].pageLabel, 'Page 2');
  });

  test('extractDocumentContent processes valid TXT and DOCX files accurately', async () => {
    const txtPayload = Buffer.from(
      'Quarterly AI benchmark summary showing 99.4% extraction precision across 400 test files.',
      'utf8'
    ).toString('base64');
    const txtRes = await extractDocumentContent({
      fileName: 'benchmark.txt',
      mimeType: 'text/plain',
      dataBase64: txtPayload,
      ai: dummyAi,
    });
    assert.equal(txtRes.fileType, 'TXT');
    assert.equal(txtRes.wordCount, 12);
    assert.equal(txtRes.ocrApplied, false);

    const docx = new Document({
      sections: [
        {
          children: [
            new Paragraph({
              text: 'IntelliSummarize DOCX extraction verification with 18.5% energy savings.',
            }),
          ],
        },
      ],
    });
    const docxBuffer = await Packer.toBuffer(docx);
    const docxRes = await extractDocumentContent({
      fileName: 'verification.docx',
      mimeType:
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      dataBase64: docxBuffer.toString('base64'),
      ai: dummyAi,
    });
    assert.equal(docxRes.fileType, 'DOCX');
    assert.ok(docxRes.text.includes('18.5% energy savings'));
    assert.ok(docxRes.chunks.length > 0);
  });

  test('extractDocumentContent rejects unsupported, empty, corrupted PDF, corrupted DOCX, and spoofed PNG with 400 DocumentValidationError', async () => {
    await assert.rejects(
      extractDocumentContent({
        fileName: 'malware.exe',
        mimeType: 'application/octet-stream',
        dataBase64: Buffer.from('MZ90').toString('base64'),
        ai: dummyAi,
      }),
      DocumentValidationError
    );

    await assert.rejects(
      extractDocumentContent({
        fileName: 'empty.txt',
        mimeType: 'text/plain',
        dataBase64: '',
        ai: dummyAi,
      }),
      DocumentValidationError
    );

    await assert.rejects(
      extractDocumentContent({
        fileName: 'corrupted.pdf',
        mimeType: 'application/pdf',
        dataBase64: Buffer.from('NOT_A_REAL_PDF_FILE').toString('base64'),
        ai: dummyAi,
      }),
      DocumentValidationError
    );

    await assert.rejects(
      extractDocumentContent({
        fileName: 'broken-structure.pdf',
        mimeType: 'application/pdf',
        dataBase64: Buffer.from('%PDF-1.7\nGARBAGE_TRUNCATED_BYTES').toString('base64'),
        ai: dummyAi,
      }),
      DocumentValidationError
    );

    await assert.rejects(
      extractDocumentContent({
        fileName: 'corrupted.docx',
        mimeType:
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        dataBase64: Buffer.from('NOT_A_ZIP_OR_DOCX').toString('base64'),
        ai: dummyAi,
      }),
      DocumentValidationError
    );

    await assert.rejects(
      extractDocumentContent({
        fileName: 'fake.png',
        mimeType: 'image/png',
        dataBase64: Buffer.from('NOT_A_PNG_HEADER_BYTES_123456').toString('base64'),
        ai: dummyAi,
      }),
      DocumentValidationError
    );
  });
});

describe('Authentication, Brute-Force Lockout & Multi-Tenant Data Isolation', () => {
  test('full auth lifecycle, lockout after 5 wrong codes, token revocation, and strict user data isolation', () => {
    const suffix = `${Date.now()}_${Math.floor(Math.random() * 10000)}`;
    const emailA = `qa_user_a_${suffix}@example.com`;
    const emailB = `qa_user_b_${suffix}@example.com`;

    const regA = registerUser('QA Alice', emailA, 'StrongPass123!');
    createdUserIds.push(regA.user.id);
    assert.equal(regA.user.email, emailA);
    assert.match(regA.verificationCode, /^\d{6}$/);

    // Duplicate email rejected
    assert.throws(() => registerUser('Dup Alice', emailA, 'StrongPass123!'));

    // Wrong password rejected
    assert.throws(() => loginUser(emailA, 'WrongPass999!'));

    // Email verification succeeds with valid code
    const verifiedA = verifyUserEmail(regA.user.id, regA.verificationCode);
    assert.equal(verifiedA.emailVerified, true);

    // Password reset lockout after 5 invalid attempts
    const resetReq = requestPasswordReset(emailA);
    assert.ok(resetReq.resetCode);
    assert.match(resetReq.resetCode, /^\d{6}$/);
    for (let i = 0; i < 4; i += 1) {
      assert.throws(
        () => confirmPasswordReset(emailA, '000000', 'NewStrong123!'),
        /Invalid or expired reset code/
      );
    }
    assert.throws(
      () => confirmPasswordReset(emailA, '000000', 'NewStrong123!'),
      /Too many failed reset attempts/
    );
    // Even the previously issued code is now invalidated after lockout
    assert.throws(() => confirmPasswordReset(emailA, resetReq.resetCode!, 'NewStrong123!'));

    // Fresh reset succeeds and invalidates old session token
    const freshReset = requestPasswordReset(emailA);
    confirmPasswordReset(emailA, freshReset.resetCode!, 'ResetPass456!');
    assert.equal(resolveUserFromToken(regA.token), null);

    const loginA = loginUser(emailA, 'ResetPass456!');
    assert.equal(resolveUserFromToken(loginA.token)?.id, regA.user.id);

    // Change password
    changeUserPassword(regA.user.id, 'ResetPass456!', 'FinalPass789!');
    assert.throws(() => loginUser(emailA, 'ResetPass456!'));
    const loginA2 = loginUser(emailA, 'FinalPass789!');

    // Register User B and verify complete tenant isolation
    const regB = registerUser('QA Bob', emailB, 'BobStrong123!');
    createdUserIds.push(regB.user.id);

    const now = new Date().toISOString();
    saveDocument({
      id: `doc_priv_${suffix}`,
      ownerId: regA.user.id,
      name: 'Alice Confidential.txt',
      fileType: 'TXT',
      sizeBytes: 64,
      pageCount: 1,
      wordCount: 10,
      charCount: 64,
      detectedLanguage: 'English',
      ocrApplied: false,
      text: 'Confidential budget memo for Alice only.',
      chunks: [{ index: 0, pageLabel: 'Section 1', text: 'Confidential budget memo for Alice only.' }],
      createdAt: now,
      updatedAt: now,
    });

    appendChatMessages(regA.user.id, [
      {
        id: `msg_u_${suffix}`,
        role: 'user',
        content: 'Private Alice question',
        createdAt: now,
      },
    ]);

    saveTemplate({
      id: `tpl_priv_${suffix}`,
      ownerId: regA.user.id,
      name: 'Alice Secret Template',
      description: 'Private',
      config: DEFAULT_SUMMARY_CONFIG,
      createdAt: now,
    });

    saveSummary({
      id: `sum_priv_${suffix}`,
      ownerId: regA.user.id,
      documentName: 'Alice Confidential.txt',
      sourceText: 'Confidential',
      config: DEFAULT_SUMMARY_CONFIG,
      summary: {
        title: 'Alice Summary',
        tldr: 'Private',
        overview: 'Private overview',
        sections: [],
        conclusions: [],
        recommendations: [],
        keyMetrics: [],
        sourceExcerpts: [],
        detectedLanguage: 'English',
        outputLanguage: 'English',
        pipelineMode: 'direct',
        chunkCount: 1,
        extractedKeyPointCount: 0,
      },
      stats: {
        sourceWords: 100,
        summaryWords: 20,
        sourceReadMinutes: 1,
        summaryReadMinutes: 1,
        timeSavedMinutes: 0,
        reductionPercent: 80,
        keyPointsCount: 0,
      },
      promptUsed: {
        model: 'gemini-4-hydrogen',
        systemInstruction: 'sys',
        userPrompt: 'usr',
        pipelineNote: 'note',
      },
      durationMs: 500,
      createdAt: now,
    });

    // User B cannot see ANY of User A's documents, summaries, templates, or chat history
    assert.equal(getDocumentById(regB.user.id, `doc_priv_${suffix}`), null);
    assert.equal(
      listDocuments(regB.user.id).some((d) => d.id === `doc_priv_${suffix}`),
      false
    );
    assert.equal(
      listSummaries(regB.user.id).some((s) => s.id === `sum_priv_${suffix}`),
      false
    );
    assert.equal(
      listTemplates(regB.user.id).some((t) => t.id === `tpl_priv_${suffix}`),
      false
    );
    assert.equal(listChatHistory(regB.user.id).length, 0);

    // User A sees their own chat history and can clear it
    assert.equal(listChatHistory(regA.user.id).length, 1);
    clearChatHistory(regA.user.id);
    assert.equal(listChatHistory(regA.user.id).length, 0);

    // Logout revokes token immediately
    revokeSession(loginA2.token);
    assert.equal(resolveUserFromToken(loginA2.token), null);
  });
});

describe('PDF & DOCX Binary Export Engines', () => {
  test('jsPDF and pdf-lib produce valid PDF bytes, and docx Packer produces valid DOCX zip bytes', async () => {
    const pdf = new jsPDF({ unit: 'pt', format: 'a4' });
    pdf.text('IntelliSummarize AI Export Verification', 48, 60);
    const pdfArrayBuf = pdf.output('arraybuffer');
    const pdfBuf = Buffer.from(pdfArrayBuf);
    assert.equal(pdfBuf.subarray(0, 5).toString('latin1'), '%PDF-');
    const parsedPdf = await PDFDocument.load(pdfBuf);
    assert.equal(parsedPdf.getPageCount(), 1);

    const docx = new Document({
      sections: [{ children: [new Paragraph({ text: 'Exported DOCX Report' })] }],
    });
    const docxBuf = await Packer.toBuffer(docx);
    assert.equal(docxBuf[0], 0x50); // 'P'
    assert.equal(docxBuf[1], 0x4b); // 'K'
  });
});
