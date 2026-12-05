import { Document, HeadingLevel, Packer, Paragraph, TextRun } from 'docx';
import { jsPDF } from 'jspdf';
import {
  summaryRecordToMarkdown,
  summaryRecordToPlainText,
} from '../shared/platform.ts';
import type { SummaryRecord } from '../shared/platform.ts';

function slugify(input: string): string {
  return (
    input
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 56) || 'intellisummarize-export'
  );
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportSummaryMarkdown(record: SummaryRecord): void {
  const md = summaryRecordToMarkdown(record);
  triggerBlobDownload(
    new Blob([md], { type: 'text/markdown;charset=utf-8' }),
    `${slugify(record.summary.title)}.md`
  );
}

export function exportSummaryTxt(record: SummaryRecord): void {
  const txt = summaryRecordToPlainText(record);
  triggerBlobDownload(
    new Blob([txt], { type: 'text/plain;charset=utf-8' }),
    `${slugify(record.summary.title)}.txt`
  );
}

export function exportSummaryPdf(record: SummaryRecord): void {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const marginX = 48;
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const maxWidth = pageWidth - marginX * 2;
  let y = 54;

  const ensureSpace = (neededHeight: number) => {
    if (y + neededHeight > pageHeight - 54) {
      doc.addPage();
      y = 54;
    }
  };

  const addWrapped = (
    text: string,
    fontSize: number,
    style: 'normal' | 'bold' | 'italic' = 'normal',
    color: [number, number, number] = [30, 41, 59],
    indent = 0,
    gapAfter = 8
  ) => {
    doc.setFont('helvetica', style);
    doc.setFontSize(fontSize);
    doc.setTextColor(color[0], color[1], color[2]);
    const lines = doc.splitTextToSize(text, maxWidth - indent) as string[];
    const lineHeight = fontSize * 1.45;
    for (const line of lines) {
      ensureSpace(lineHeight);
      doc.text(line, marginX + indent, y);
      y += lineHeight;
    }
    y += gapAfter;
  };

  addWrapped(record.summary.title, 18, 'bold', [15, 23, 42], 0, 4);
  addWrapped(
    `Source: ${record.documentName}  |  ${record.stats.sourceWords.toLocaleString()} -> ${record.stats.summaryWords.toLocaleString()} words (${record.stats.reductionPercent}% shorter)  |  ${record.summary.outputLanguage}`,
    9.5,
    'normal',
    [100, 116, 139],
    0,
    14
  );

  if (record.summary.tldr) {
    addWrapped('Executive Takeaway', 11, 'bold', [29, 78, 216], 0, 4);
    addWrapped(record.summary.tldr, 10.5, 'normal', [15, 23, 42], 0, 14);
  }

  addWrapped('Overview', 12, 'bold', [15, 23, 42], 0, 4);
  for (const para of record.summary.overview.split(/\n\s*\n/).filter(Boolean)) {
    addWrapped(para, 10.5, 'normal', [51, 65, 85], 0, 8);
  }

  for (const section of record.summary.sections) {
    y += 4;
    addWrapped(section.heading, 12, 'bold', [15, 23, 42], 0, 4);
    for (const point of section.points) {
      addWrapped(`•  ${point}`, 10, 'normal', [51, 65, 85], 8, 4);
    }
  }

  if (record.summary.conclusions.length > 0) {
    y += 4;
    addWrapped('Main Conclusions', 12, 'bold', [15, 23, 42], 0, 4);
    for (const item of record.summary.conclusions) {
      addWrapped(`•  ${item}`, 10, 'normal', [51, 65, 85], 8, 4);
    }
  }

  if (record.summary.recommendations.length > 0) {
    y += 4;
    addWrapped('Recommendations', 12, 'bold', [15, 23, 42], 0, 4);
    for (const item of record.summary.recommendations) {
      addWrapped(`•  ${item}`, 10, 'normal', [51, 65, 85], 8, 4);
    }
  }

  if (record.summary.keyMetrics.length > 0) {
    y += 4;
    addWrapped('Key Figures & Benchmarks', 12, 'bold', [15, 23, 42], 0, 4);
    for (const metric of record.summary.keyMetrics) {
      addWrapped(`${metric.label}: ${metric.value}`, 10, 'normal', [51, 65, 85], 8, 4);
    }
  }

  if (record.summary.sourceExcerpts.length > 0) {
    y += 4;
    addWrapped('Verified Source Excerpts', 12, 'bold', [15, 23, 42], 0, 4);
    for (const ex of record.summary.sourceExcerpts) {
      addWrapped(
        `${ex.claim} (${ex.reference}): "${ex.excerpt}"`,
        9.5,
        'italic',
        [71, 85, 105],
        8,
        5
      );
    }
  }

  doc.save(`${slugify(record.summary.title)}.pdf`);
}

export async function exportSummaryDocx(record: SummaryRecord): Promise<void> {
  const children: Paragraph[] = [
    new Paragraph({
      text: record.summary.title,
      heading: HeadingLevel.TITLE,
      spacing: { after: 120 },
    }),
    new Paragraph({
      children: [
        new TextRun({
          text: `Source: ${record.documentName} | ${record.stats.sourceWords.toLocaleString()} -> ${record.stats.summaryWords.toLocaleString()} words (${record.stats.reductionPercent}% shorter) | Language: ${record.summary.outputLanguage}`,
          color: '64748B',
          size: 19,
        }),
      ],
      spacing: { after: 240 },
    }),
  ];

  if (record.summary.tldr) {
    children.push(
      new Paragraph({
        text: 'Executive Takeaway',
        heading: HeadingLevel.HEADING_2,
        spacing: { before: 120, after: 80 },
      }),
      new Paragraph({
        children: [new TextRun({ text: record.summary.tldr, bold: true })],
        spacing: { after: 200 },
      })
    );
  }

  children.push(
    new Paragraph({
      text: 'Overview',
      heading: HeadingLevel.HEADING_2,
      spacing: { before: 120, after: 80 },
    })
  );

  for (const para of record.summary.overview.split(/\n\s*\n/).filter(Boolean)) {
    children.push(new Paragraph({ text: para, spacing: { after: 140 } }));
  }

  for (const section of record.summary.sections) {
    children.push(
      new Paragraph({
        text: section.heading,
        heading: HeadingLevel.HEADING_2,
        spacing: { before: 200, after: 80 },
      })
    );
    for (const pt of section.points) {
      children.push(
        new Paragraph({
          text: pt,
          bullet: { level: 0 },
          spacing: { after: 80 },
        })
      );
    }
  }

  if (record.summary.conclusions.length > 0) {
    children.push(
      new Paragraph({
        text: 'Main Conclusions',
        heading: HeadingLevel.HEADING_2,
        spacing: { before: 200, after: 80 },
      })
    );
    for (const item of record.summary.conclusions) {
      children.push(new Paragraph({ text: item, bullet: { level: 0 }, spacing: { after: 80 } }));
    }
  }

  if (record.summary.recommendations.length > 0) {
    children.push(
      new Paragraph({
        text: 'Recommendations',
        heading: HeadingLevel.HEADING_2,
        spacing: { before: 200, after: 80 },
      })
    );
    for (const item of record.summary.recommendations) {
      children.push(new Paragraph({ text: item, bullet: { level: 0 }, spacing: { after: 80 } }));
    }
  }

  if (record.summary.keyMetrics.length > 0) {
    children.push(
      new Paragraph({
        text: 'Key Figures & Benchmarks',
        heading: HeadingLevel.HEADING_2,
        spacing: { before: 200, after: 80 },
      })
    );
    for (const m of record.summary.keyMetrics) {
      children.push(
        new Paragraph({
          children: [
            new TextRun({ text: `${m.label}: `, bold: true }),
            new TextRun({ text: m.value }),
          ],
          bullet: { level: 0 },
          spacing: { after: 60 },
        })
      );
    }
  }

  const doc = new Document({ sections: [{ children }] });
  const blob = await Packer.toBlob(doc);
  triggerBlobDownload(blob, `${slugify(record.summary.title)}.docx`);
}

export function exportGenericText(
  title: string,
  body: string,
  format: 'md' | 'txt' | 'pdf'
): void {
  if (format === 'md') {
    triggerBlobDownload(
      new Blob([`# ${title}\n\n${body}`], { type: 'text/markdown;charset=utf-8' }),
      `${slugify(title)}.md`
    );
    return;
  }
  if (format === 'txt') {
    triggerBlobDownload(
      new Blob([`${title}\n\n${body}`], { type: 'text/plain;charset=utf-8' }),
      `${slugify(title)}.txt`
    );
    return;
  }
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const marginX = 48;
  const maxWidth = doc.internal.pageSize.getWidth() - marginX * 2;
  const pageHeight = doc.internal.pageSize.getHeight();
  let y = 54;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text(title, marginX, y);
  y += 28;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10.5);
  const lines = doc.splitTextToSize(body, maxWidth) as string[];
  for (const line of lines) {
    if (y > pageHeight - 54) {
      doc.addPage();
      y = 54;
    }
    doc.text(line, marginX, y);
    y += 15;
  }
  doc.save(`${slugify(title)}.pdf`);
}

export async function exportGenericDocx(title: string, body: string): Promise<void> {
  const paragraphs = body
    .split(/\n+/)
    .filter((line) => line.trim().length > 0)
    .map((line) => new Paragraph({ text: line.trim(), spacing: { after: 120 } }));

  const doc = new Document({
    sections: [
      {
        children: [
          new Paragraph({
            text: title,
            heading: HeadingLevel.TITLE,
            spacing: { after: 180 },
          }),
          ...paragraphs,
        ],
      },
    ],
  });
  const blob = await Packer.toBlob(doc);
  triggerBlobDownload(blob, `${slugify(title)}.docx`);
}
