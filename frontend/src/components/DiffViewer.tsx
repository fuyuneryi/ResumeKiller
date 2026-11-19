import React, { useMemo } from 'react';
import DiffMatchPatch from 'diff-match-patch';

interface DiffViewerProps {
  originalText: string;
  refactoredText: string;
  showDiffHighlight?: boolean;
}

function normalizeReadableText(raw: string): string {
  if (!raw) return '';
  let text = raw.trim();

  // 若包含多个【分类】但没有换行，自动在【】前插入换行
  if (!text.includes('\n') && (text.match(/【[^】]+】/g)?.length || 0) >= 2) {
    text = text.replace(/(?<!^)\s*(?=【[^】]+】)/g, '\n');
  }

  // 若是超过 120 字的单段长文且含分号，自动按分号分行展示
  if (!text.includes('\n') && text.length > 120 && text.includes('；')) {
    text = text
      .split('；')
      .map(s => s.trim())
      .filter(Boolean)
      .map(s => `• ${s}${s.endsWith('。') ? '' : '；'}`)
      .join('\n');
  }

  return text;
}

export const DiffViewer: React.FC<DiffViewerProps> = ({
  originalText,
  refactoredText,
  showDiffHighlight = true,
}) => {
  const formattedRefactored = useMemo(() => normalizeReadableText(refactoredText), [refactoredText]);

  const diffSpans = useMemo(() => {
    if (!showDiffHighlight || !originalText || !formattedRefactored) {
      return [<span key="plain">{formattedRefactored}</span>];
    }

    try {
      const dmp = new DiffMatchPatch();
      const diffs = dmp.diff_main(originalText, formattedRefactored);
      dmp.diff_cleanupSemantic(diffs);

      return diffs.map(([op, text], index) => {
        if (op === 0) {
          return <span key={index}>{text}</span>;
        } else if (op === 1) {
          return (
            <mark
              key={index}
              className="bg-emerald-50/90 text-emerald-950 px-0.5 py-0.5 font-medium border-b border-emerald-400/70 rounded-xs"
              title="AI 修改强化内容"
            >
              {text}
            </mark>
          );
        } else {
          return null;
        }
      });
    } catch (e) {
      return [<span key="plain">{formattedRefactored}</span>];
    }
  }, [originalText, formattedRefactored, showDiffHighlight]);

  return (
    <div className="whitespace-pre-wrap leading-7 text-xs sm:text-[13px] text-slate-800 font-sans">
      {diffSpans}
    </div>
  );
};
