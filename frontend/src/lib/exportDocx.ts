import { Document, Paragraph, TextRun, HeadingLevel, Packer, AlignmentType, BorderStyle } from 'docx';
import { ResumeBlock } from '../types';
import { parseBlockContent } from './resumeTemplates';
import { extractProfileHeaderFromBlocks } from '../components/StyledResumeSheet';

export async function exportToDocx(title: string, blocks: ResumeBlock[]): Promise<Blob> {
  const children: Paragraph[] = [];
  const profile = extractProfileHeaderFromBlocks(blocks, title || '个人求职简历');
  const bodyBlocks = profile.consumedFirstBlock ? blocks.slice(1) : blocks;

  // 1. 简历大抬头（自然融合姓名与个人元数据，绝不出现【基本信息】原始框）
  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: profile.metaItems.length > 0 ? 100 : 240 },
      children: [
        new TextRun({
          text: profile.displayName,
          bold: true,
          size: 36, // 18pt
          color: '0F172A',
        }),
      ],
    })
  );

  if (profile.metaItems.length > 0) {
    children.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 240 },
        border: {
          bottom: { style: BorderStyle.SINGLE, size: 6, color: '1E293B', space: 8 },
        },
        children: [
          new TextRun({
            text: profile.metaItems.join('   ·   '),
            size: 20, // 10pt
            color: '475569',
          }),
        ],
      })
    );
  }

  // 2. 结构化渲染各正文模块（零 | / - / 【】 等内部语法符号）
  for (const block of bodyBlocks) {
    const useOriginal = block.status === 'rejected';
    const rawContent = useOriginal ? block.original_text : block.refactored_text || block.original_text;
    if (!rawContent || !rawContent.trim()) continue;

    const parsed = parseBlockContent(block, useOriginal);

    // 章节标题（带简洁下划线）
    children.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_2,
        spacing: { before: 220, after: 100 },
        border: {
          bottom: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1', space: 4 },
        },
        children: [
          new TextRun({
            text: block.title,
            bold: true,
            size: 26, // 13pt
            color: '0F172A',
          }),
        ],
      })
    );

    // 技能分类条目
    if (parsed.skillItems && parsed.skillItems.length > 0) {
      for (const item of parsed.skillItems) {
        const runs: TextRun[] = [
          new TextRun({ text: '•  ', size: 21, color: '64748B' }),
        ];
        if (item.label) {
          runs.push(
            new TextRun({
              text: `${item.label}：`,
              bold: true,
              size: 21,
              color: '0F172A',
            })
          );
        }
        runs.push(
          new TextRun({
            text: item.text,
            size: 21,
            color: '1E293B',
          })
        );
        children.push(
          new Paragraph({
            spacing: { after: 70 },
            children: runs,
          })
        );
      }
      continue;
    }

    // 支持单条目与大模块多条目经历
    const entriesToRender =
      parsed.entries && parsed.entries.length > 0
        ? parsed.entries
        : [
            {
              headerMeta: parsed.headerMeta,
              techStack: parsed.techStack,
              bulletItems: parsed.bulletItems,
            },
          ];

    entriesToRender.forEach((entry, entryIdx) => {
      if (entry.headerMeta) {
        const headerRuns: TextRun[] = [
          new TextRun({
            text: entry.headerMeta.primary,
            bold: true,
            size: 22, // 11pt
            color: '0F172A',
          }),
        ];
        if (entry.headerMeta.secondary) {
          headerRuns.push(
            new TextRun({
              text: `   ${entry.headerMeta.secondary}`,
              size: 21,
              color: '334155',
            })
          );
        }
        if (entry.headerMeta.date) {
          headerRuns.push(
            new TextRun({
              text: `     (${entry.headerMeta.date})`,
              size: 20,
              color: '64748B',
            })
          );
        }
        children.push(
          new Paragraph({
            spacing: { before: entryIdx > 0 ? 140 : 40, after: 80 },
            children: headerRuns,
          })
        );
      }

      if (entry.techStack && entry.techStack.length > 0) {
        children.push(
          new Paragraph({
            spacing: { after: 80 },
            children: [
              new TextRun({
                text: '技术栈：',
                bold: true,
                size: 20,
                color: '475569',
              }),
              new TextRun({
                text: entry.techStack.join(' · '),
                size: 20,
                color: '334155',
              }),
            ],
          })
        );
      }

      if (entry.bulletItems && entry.bulletItems.length > 0) {
        const showBullet = entry.bulletItems.length > 1;
        for (const bItem of entry.bulletItems) {
          const runs: TextRun[] = [];
          if (showBullet) {
            runs.push(new TextRun({ text: '•  ', size: 21, color: '64748B' }));
          }
          if (bItem.prefixTag) {
            runs.push(
              new TextRun({
                text: `${bItem.prefixTag}：`,
                bold: true,
                size: 21,
                color: '0F172A',
              })
            );
          }
          runs.push(
            new TextRun({
              text: bItem.text,
              size: 21,
              color: '1E293B',
            })
          );
          children.push(
            new Paragraph({
              spacing: { after: 70 },
              children: runs,
            })
          );
        }
      }
    });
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
