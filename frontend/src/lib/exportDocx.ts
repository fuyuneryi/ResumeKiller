import { Document, Paragraph, TextRun, HeadingLevel, Packer } from 'docx';
import { ResumeBlock } from '../types';

export async function exportToDocx(title: string, blocks: ResumeBlock[]): Promise<Blob> {
  const children: Paragraph[] = [];

  // 大标题
  children.push(
    new Paragraph({
      text: title || '个人求职简历',
      heading: HeadingLevel.TITLE,
      spacing: { after: 300 },
    })
  );

  for (const block of blocks) {
    const content =
      block.status === 'rejected'
        ? block.original_text
        : block.refactored_text || block.original_text;
    if (!content || !content.trim()) continue;

    // 模块小标题
    children.push(
      new Paragraph({
        text: `【${block.title}】`,
        heading: HeadingLevel.HEADING_2,
        spacing: { before: 240, after: 120 },
      })
    );

    // 内容行
    const lines = content.split('\n');
    for (const line of lines) {
      if (line.trim().length > 0) {
        children.push(
          new Paragraph({
            children: [
              new TextRun({
                text: line,
                size: 22, // 11pt
              }),
            ],
            spacing: { after: 100 },
          })
        );
      }
    }
  }

  const doc = new Document({
    sections: [
      {
        properties: {},
        children,
      },
    ],
  });

  return await Packer.toBlob(doc);
}
