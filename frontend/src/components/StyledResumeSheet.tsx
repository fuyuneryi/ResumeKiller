import React from 'react';
import { ResumeBlock } from '../types';
import {
  RESUME_TEMPLATES,
  ResumeTemplateId,
  parseBlockContent,
} from '../lib/resumeTemplates';

export interface ExtractedProfileHeader {
  displayName: string;
  metaItems: string[];
  consumedFirstBlock: boolean;
}

/**
 * 智能从首块「基本信息」中提取简历抬头姓名与元数据（求职意向、工作年限、学历、城市、联系方式），
 * 使其自然融入简历模板抬头，而不是生硬地作为一个普通正文章节块显示。
 */
export function extractProfileHeaderFromBlocks(
  blocks: ResumeBlock[],
  fallbackTitle: string
): ExtractedProfileHeader {
  const defaultTitle = fallbackTitle?.trim() || '个人求职简历';
  if (!blocks || blocks.length === 0) {
    return { displayName: defaultTitle, metaItems: [], consumedFirstBlock: false };
  }

  const first = blocks[0];
  const isProfileBlock =
    first.type === 'summary' &&
    /^(?:基本信息|基本信息与个人优势|个人基本信息|基本情况)$/.test(first.title.trim());

  if (!isProfileBlock) {
    return { displayName: defaultTitle, metaItems: [], consumedFirstBlock: false };
  }

  const text = (first.refactored_text || first.original_text || '').trim();
  const lines = text
    .split(/\r?\n/)
    .map(l => l.replace(/^#{1,6}\s*/, '').replace(/^\*+|\*+$/g, '').trim())
    .filter(Boolean);

  if (lines.length === 0 || lines.length > 3) {
    return { displayName: defaultTitle, metaItems: [], consumedFirstBlock: false };
  }

  // 检查是否包含典型的元数据特征行（含 | 分隔或 求职意向/经验/学历/城市/电话/邮箱/年龄/性别）
  const hasMetaLine = lines.some(
    l =>
      /[|｜]/.test(l) ||
      /(?:求职意向|意向岗位|工作年限|工作经验|经验|学历|期望城市|意向城市|城市|电话|手机|邮箱|微信|年龄|性别)[：:]/.test(l)
  );

  if (!hasMetaLine) {
    return { displayName: defaultTitle, metaItems: [], consumedFirstBlock: false };
  }

  let displayName = defaultTitle;
  const metaItems: string[] = [];

  lines.forEach((line, idx) => {
    const looksLikeMeta =
      /[|｜]/.test(line) ||
      /(?:求职意向|意向岗位|工作年限|工作经验|经验|学历|期望城市|意向城市|城市|电话|手机|邮箱|微信|年龄|性别)[：:]/.test(line);

    if (idx === 0 && !looksLikeMeta && line.length <= 24) {
      displayName = line;
    } else {
      const parts = line
        .split(/[|｜]/)
        .map(p => p.trim())
        .filter(Boolean);
      metaItems.push(...parts);
    }
  });

  // 如果未识别出独立姓名行但 fallbackTitle 存在，保持 fallbackTitle
  if (!displayName) {
    displayName = defaultTitle;
  }

  return {
    displayName,
    metaItems,
    consumedFirstBlock: true,
  };
}

interface StyledResumeSheetProps {
  blocks: ResumeBlock[];
  templateId: ResumeTemplateId;
  targetTitle?: string;
  compact?: boolean;
  emptyHint?: string;
}

/**
 * 纯展示型「融入简历风格」A4 排版画布：
 * 供「基础表单向导实时预览」与「Step1 简历底稿风格预览」复用，与右侧 A4 预览保持 100% 风格一致。
 */
export const StyledResumeSheet: React.FC<StyledResumeSheetProps> = ({
  blocks,
  templateId,
  targetTitle = '',
  compact = false,
  emptyHint = '填写左侧信息后，这里将实时呈现对应风格的简历排版效果',
}) => {
  const currentTemplate = RESUME_TEMPLATES.find(t => t.id === templateId) || RESUME_TEMPLATES[0];
  const isJakes = templateId === 'jakes-latex';
  const isAwesome = templateId === 'awesome-modern';

  const profile = extractProfileHeaderFromBlocks(blocks, targetTitle);
  const bodyBlocks = profile.consumedFirstBlock ? blocks.slice(1) : blocks;

  const renderSectionHeader = (block: ResumeBlock) => {
    switch (templateId) {
      case 'jakes-latex':
        return (
          <div className="flex items-center justify-between pb-1 border-b-[1.5px] border-slate-900 mb-2">
            <h2 className="text-xs font-bold text-slate-950 uppercase tracking-widest">
              {block.title}
            </h2>
          </div>
        );

      case 'awesome-modern': {
        const delimMatch = block.title.match(/^([^：:·]{2,6})[：:·]\s*(.+)$/);
        const badgeText = delimMatch ? delimMatch[1] : block.title;
        const restText = delimMatch ? delimMatch[2] : '';
        return (
          <div className="flex items-center justify-between pb-1.5 border-b border-indigo-100 mb-2">
            <h2 className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
              <span className="px-2 py-0.5 rounded bg-indigo-600 text-white text-[10px] font-bold tracking-wide">
                {badgeText}
              </span>
              {restText && <span>{restText}</span>}
            </h2>
          </div>
        );
      }

      case 'executive-minimal':
        return (
          <div className="flex items-center justify-between pb-1 border-b-2 border-double border-slate-400 mb-2">
            <h2 className="text-xs font-bold text-slate-800 tracking-wider">
              ◆ {block.title}
            </h2>
          </div>
        );

      case 'geek-markdown':
      default:
        return (
          <div className="flex items-center justify-between pb-1 border-b border-slate-200 mb-2">
            <h2 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
              <span className="w-1 h-3.5 bg-slate-900 rounded-xs"></span>
              <span>{block.title}</span>
            </h2>
          </div>
        );
    }
  };

  const renderBlockBody = (block: ResumeBlock) => {
    const parsed = parseBlockContent(block, false);
    const normalizedTitleTail = block.title.replace(/^[^：:]+[：:]\s*/, '').trim();

    const renderSingleEntry = (
      entry: {
        headerMeta?: { primary: string; secondary?: string; date?: string };
        techStack?: string[];
        bulletItems: Array<{ prefixTag?: string; text: string }>;
      },
      entryIdx: number,
      totalEntries: number
    ) => {
      const isPrimaryDuplicatedInTitle = Boolean(
        totalEntries === 1 &&
          entry.headerMeta?.primary &&
          normalizedTitleTail &&
          normalizedTitleTail !== block.title.trim() &&
          normalizedTitleTail === entry.headerMeta.primary.trim()
      );
      const showHeaderRow = Boolean(
        entry.headerMeta &&
          (!isPrimaryDuplicatedInTitle || entry.headerMeta.secondary || entry.headerMeta.date)
      );

      return (
        <div
          key={entryIdx}
          className={`space-y-1.5 ${
            entryIdx > 0 ? 'pt-2.5 mt-1 border-t border-slate-100/90' : ''
          }`}
        >
          {showHeaderRow && entry.headerMeta && (
            <div className="flex flex-wrap items-baseline justify-between gap-2 pt-0.5">
              <div className="flex flex-wrap items-center gap-1.5">
                {!isPrimaryDuplicatedInTitle && (
                  <span className="font-bold text-slate-950 text-xs">
                    {entry.headerMeta.primary}
                  </span>
                )}
                {entry.headerMeta.secondary && (
                  <span
                    className={
                      isJakes
                        ? 'italic text-slate-700 font-medium text-[11px]'
                        : isAwesome
                        ? 'px-1.5 py-0.2 rounded bg-indigo-50 text-indigo-700 font-semibold text-[10px] border border-indigo-100'
                        : 'px-1.5 py-0.2 rounded bg-slate-100 text-slate-700 font-semibold text-[10px]'
                    }
                  >
                    {entry.headerMeta.secondary}
                  </span>
                )}
              </div>
              {entry.headerMeta.date && (
                <span
                  className={`text-[11px] font-mono shrink-0 ${
                    isJakes ? 'italic text-slate-700' : 'text-slate-500 font-medium'
                  }`}
                >
                  {entry.headerMeta.date}
                </span>
              )}
            </div>
          )}

          {entry.techStack && entry.techStack.length > 0 && (
            <div className="flex flex-wrap items-center gap-1 py-0.5">
              <span className="text-[10px] font-bold text-slate-500">技术栈：</span>
              {entry.techStack.map((tech, idx) => (
                <span
                  key={idx}
                  className={
                    isJakes
                      ? 'text-[10px] font-mono text-slate-800 underline decoration-slate-300'
                      : 'px-1.5 py-0.2 text-[10px] font-mono font-medium bg-slate-100 text-slate-700 rounded border border-slate-200/80'
                  }
                >
                  {tech}
                </span>
              ))}
            </div>
          )}

          {entry.bulletItems && entry.bulletItems.length > 0 && (
            <ul
              className={`space-y-1 ${
                isAwesome && (block.type === 'project' || block.title.includes('项目'))
                  ? 'border-l-2 border-indigo-100 pl-2.5 ml-0.5'
                  : ''
              }`}
            >
              {entry.bulletItems.map((bItem, idx) => (
                <li key={idx} className="flex items-start gap-1.5 leading-relaxed">
                  {entry.bulletItems.length > 1 && (
                    <span
                      className={`select-none mt-1 text-[9px] ${
                        isAwesome ? 'text-indigo-500' : 'text-slate-500'
                      }`}
                    >
                      ●
                    </span>
                  )}
                  <div className="flex-1">
                    {bItem.prefixTag && (
                      <span className="font-bold text-slate-900 mr-1">
                        {isJakes ? `${bItem.prefixTag}：` : `【${bItem.prefixTag}】`}
                      </span>
                    )}
                    <span className="text-slate-800">{bItem.text}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      );
    };

    return (
      <div className={`space-y-1.5 ${compact ? 'text-[11px]' : 'text-xs'} text-slate-800 leading-relaxed`}>
        {parsed.skillItems && parsed.skillItems.length > 0 && (
          <div className="space-y-1">
            {parsed.skillItems.map((item, idx) => (
              <div key={idx} className="flex items-start gap-1.5 leading-relaxed">
                <span className="text-slate-400 select-none">•</span>
                <div className="flex-1">
                  {item.label && (
                    <span
                      className={`font-bold mr-1 ${
                        isAwesome ? 'text-indigo-900' : 'text-slate-900'
                      }`}
                    >
                      {isJakes ? `${item.label}:` : `【${item.label}】`}
                    </span>
                  )}
                  <span className="text-slate-700">{item.text}</span>
                </div>
              </div>
            ))}
          </div>
        )}

        {parsed.entries && parsed.entries.length > 0
          ? parsed.entries.map((entry, idx) => renderSingleEntry(entry, idx, parsed.entries!.length))
          : !parsed.skillItems &&
            renderSingleEntry(
              {
                headerMeta: parsed.headerMeta,
                techStack: parsed.techStack,
                bulletItems: parsed.bulletItems,
              },
              0,
              1
            )}
      </div>
    );
  };

  if (blocks.length === 0) {
    return (
      <div className="bg-white rounded-xl border border-dashed border-slate-200 p-8 text-center text-xs text-slate-400 flex flex-col items-center justify-center min-h-[260px]">
        <div className="font-semibold text-slate-500 mb-1">{currentTemplate.name}</div>
        <div>{emptyHint}</div>
      </div>
    );
  }

  return (
    <div
      className={`bg-white w-full rounded-xl border border-slate-200/90 shadow-sm transition-all ${
        compact ? 'p-5' : 'p-6 sm:p-8'
      } ${isJakes ? 'font-serif sm:font-sans' : 'font-sans'}`}
    >
      {/* 抬头区（根据 4 套模板差异化排版，自然融合姓名与个人元数据，折行无孤立分隔符） */}
      {isAwesome ? (
        <div className="pb-3.5 border-b-2 border-indigo-600 mb-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h1 className={`${compact ? 'text-lg' : 'text-xl'} font-extrabold text-slate-900 tracking-tight`}>
              {profile.displayName}
            </h1>
          </div>
          {profile.metaItems.length > 0 && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1.5 text-[11px] text-slate-600">
              {profile.metaItems.map((item, idx) => (
                <span key={idx} className="inline-flex items-center gap-1.5">
                  <span className="w-1 h-1 rounded-full bg-indigo-400 shrink-0"></span>
                  <span>{item}</span>
                </span>
              ))}
            </div>
          )}
        </div>
      ) : isJakes ? (
        <div className="text-center pb-3 border-b border-slate-900 mb-4">
          <h1 className={`${compact ? 'text-lg' : 'text-xl'} font-bold text-slate-950 tracking-wide`}>
            {profile.displayName}
          </h1>
          {profile.metaItems.length > 0 && (
            <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 mt-1.5 text-[11px] text-slate-700">
              {profile.metaItems.map((item, idx) => (
                <span key={idx} className="inline-flex items-center gap-1.5">
                  <span className="w-1 h-1 rounded-full bg-slate-400 shrink-0"></span>
                  <span>{item}</span>
                </span>
              ))}
            </div>
          )}
        </div>
      ) : templateId === 'executive-minimal' ? (
        <div className="text-center pb-3 border-b-2 border-double border-slate-400 mb-4">
          <h1 className={`${compact ? 'text-lg' : 'text-xl'} font-bold text-slate-900 tracking-wider`}>
            {profile.displayName}
          </h1>
          {profile.metaItems.length > 0 && (
            <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 mt-1.5 text-[11px] text-slate-600">
              {profile.metaItems.map((item, idx) => (
                <span key={idx} className="inline-flex items-center gap-1.5">
                  <span className="w-1 h-1 rounded-full bg-slate-400 shrink-0"></span>
                  <span>{item}</span>
                </span>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="text-center pb-3 border-b-2 border-slate-900 mb-4">
          <h1 className={`${compact ? 'text-lg' : 'text-xl'} font-bold text-slate-900 tracking-tight`}>
            {profile.displayName}
          </h1>
          {profile.metaItems.length > 0 && (
            <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 mt-1.5 text-[11px] text-slate-600">
              {profile.metaItems.map((item, idx) => (
                <span key={idx} className="inline-flex items-center gap-1.5">
                  <span className="w-1 h-1 rounded-full bg-slate-300 shrink-0"></span>
                  <span>{item}</span>
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 正文章节列表 */}
      <div className={compact ? 'space-y-3.5' : 'space-y-4'}>
        {bodyBlocks.map(block => (
          <div key={block.id}>
            {renderSectionHeader(block)}
            {renderBlockBody(block)}
          </div>
        ))}
      </div>
    </div>
  );
};
