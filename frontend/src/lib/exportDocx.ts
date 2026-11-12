import { Document, Paragraph, TextRun, HeadingLevel, Packer } from 'docx';
import { ResumeBlock } from '../types';

export async function exportToDocx(title: string, blocks: ResumeBlock[]): Promise<Blob> {
  const children: Paragraph[] = [];

  // 大标题
  children.push(
    new Paragraph({
      text: title || '靶向定制个人简历',
      heading: HeadingLevel.TITLE,
      spacing: { after: 300 },
    })
  );

  for (const block of blocks) {
    if (block.status === 'rejected') continue;
    const content = block.status === 'accepted' || block.status === 'modified'
      ? block.refactored_text
      : block.original_text;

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
