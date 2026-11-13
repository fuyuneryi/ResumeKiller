import React, { useMemo } from 'react';
import DiffMatchPatch from 'diff-match-patch';

interface DiffViewerProps {
  originalText: string;
  refactoredText: string;
  showDiffHighlight?: boolean;
}

export const DiffViewer: React.FC<DiffViewerProps> = ({
  originalText,
  refactoredText,
  showDiffHighlight = true,
}) => {
  const diffSpans = useMemo(() => {
    if (!showDiffHighlight || !originalText || !refactoredText) {
      return [<span key="plain">{refactoredText}</span>];
    }

    try {
      const dmp = new DiffMatchPatch();
      const diffs = dmp.diff_main(originalText, refactoredText);
      dmp.diff_cleanupSemantic(diffs);

      return diffs.map(([op, text], index) => {
        if (op === 0) {
          // 相同内容
          return <span key={index}>{text}</span>;
        } else if (op === 1) {
          // AI 强化新增/改写内容 (以淡绿背景高亮)
          return (
            <mark
              key={index}
              className="bg-emerald-50 text-emerald-950 px-0.5 py-0.5 font-medium border-b border-emerald-400/80 rounded-sm"
              title="AI 靶向强化内容"
            >
              {text}
            </mark>
          );
        } else {
          // 原文被删除部分，在重构稿中不显示，保持视图整洁
          return null;
        }
      });
    } catch (e) {
      return [<span key="plain">{refactoredText}</span>];
    }
  }, [originalText, refactoredText, showDiffHighlight]);

  return (
    <div className="whitespace-pre-wrap leading-relaxed text-sm text-slate-800 font-sans">
      {diffSpans}
    </div>
  );
};
