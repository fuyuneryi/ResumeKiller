import React, { useState } from 'react';
import { Printer, FileDown, Copy, Check, Sparkles, FileText, Eye } from 'lucide-react';
import confetti from 'canvas-confetti';
import { ResumeBlock } from '../types';
import { exportToDocx } from '../lib/exportDocx';

interface ResumePreviewCardProps {
  targetTitle: string;
  rawResumeText: string;
  blocks: ResumeBlock[];
  viewMode: 'refactored' | 'original';
  setViewMode: (mode: 'refactored' | 'original') => void;
}

export const ResumePreviewCard: React.FC<ResumePreviewCardProps> = ({
  targetTitle,
  rawResumeText,
  blocks,
  viewMode,
  setViewMode,
}) => {
  const [copied, setCopied] = useState(false);
  const [exportingDocx, setExportingDocx] = useState(false);
  const [highlightDiff, setHighlightDiff] = useState(true);

  const hasBlocks = blocks && blocks.length > 0;

  // 复制纯文本/Markdown
  const handleCopy = async () => {
    let content = '';
    if (viewMode === 'refactored' && hasBlocks) {
      content = blocks
        .filter(b => b.status !== 'rejected')
        .map(b => `### ${b.title}\n\n${b.refactored_text}`)
        .join('\n\n');
    } else {
      content = rawResumeText;
    }

    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (e) {
      console.error(e);
    }
  };

  // 导出 Word
  const handleDownloadDocx = async () => {
    setExportingDocx(true);
    try {
      const blob = await exportToDocx(targetTitle, blocks);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${targetTitle || '靶向简历'}_STAR定制版.docx`;
      a.click();
      URL.revokeObjectURL(url);
      confetti({ particleCount: 60, spread: 50, origin: { y: 0.6 } });
    } catch (err) {
      console.error(err);
      alert('导出 Word 失败');
    } finally {
      setExportingDocx(false);
    }
  };

  // 打印 PDF
  const handlePrint = () => {
    confetti({ particleCount: 80, spread: 60, origin: { y: 0.6 } });
    window.print();
  };

  return (
    <div className="flex flex-col h-full bg-slate-100/70 rounded-xl border border-slate-200/90 overflow-hidden shadow-2xs">
      {/* 顶部预览控制工具栏 (固定 h-12 高度，各工具按钮间距舒适) */}
      <div className="no-print bg-white px-4 h-12 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg text-xs">
          <button
            onClick={() => setViewMode('refactored')}
            disabled={!hasBlocks}
            className={`px-3 py-1 rounded-md transition-all flex items-center gap-1.5 ${
              viewMode === 'refactored' && hasBlocks
                ? 'bg-white text-indigo-700 shadow-2xs font-bold'
                : 'text-slate-500 hover:text-slate-800 disabled:opacity-30 disabled:cursor-not-allowed'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
            <span>AI 定制版 {hasBlocks ? '(已就绪)' : '(待重构)'}</span>
          </button>
          <button
            onClick={() => setViewMode('original')}
            className={`px-3 py-1 rounded-md transition-all flex items-center gap-1.5 ${
              viewMode === 'original' || !hasBlocks
                ? 'bg-white text-slate-900 shadow-2xs font-bold'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <FileText className="w-3.5 h-3.5 text-slate-400" />
            <span>原始底稿</span>
          </button>
        </div>

        {/* 快捷交付动作按钮 */}
        <div className="flex items-center gap-1.5">
          {viewMode === 'refactored' && hasBlocks && (
            <button
              onClick={() => setHighlightDiff(!highlightDiff)}
              className={`p-1.5 rounded-lg text-xs font-medium border flex items-center gap-1 transition-colors ${
                highlightDiff ? 'bg-indigo-50 text-indigo-700 border-indigo-200' : 'bg-white text-slate-600 border-slate-200'
              }`}
              title="切换强化点标记"
            >
              <Eye className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">{highlightDiff ? '高亮开' : '高亮关'}</span>
            </button>
          )}

          <button
            onClick={handleCopy}
            className="px-2.5 py-1.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-2xs"
            title="复制到剪贴板，可直接粘贴到招聘软件"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5 text-slate-500" />}
            <span className="hidden sm:inline">{copied ? '已复制' : '复制文本'}</span>
          </button>

          <button
            onClick={handleDownloadDocx}
            disabled={exportingDocx || !hasBlocks}
            className="px-2.5 py-1.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-40 shadow-2xs"
            title="导出标准可编辑 Word 文档"
          >
            <FileDown className="w-3.5 h-3.5 text-indigo-600" />
            <span className="hidden sm:inline">导出 Word</span>
          </button>

          <button
            onClick={handlePrint}
            className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-sm shadow-indigo-100 transition-all active:scale-95 cursor-pointer"
            title="打印 A4 无截断矢量 PDF"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>打印 PDF</span>
          </button>
        </div>
      </div>

      {/* 真实 A4 简历画布区 (留白呼吸感，高级柔和投影) */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8 flex justify-center items-start">
        <div className="bg-white w-full max-w-[720px] min-h-[920px] shadow-[0_4px_30px_rgba(0,0,0,0.06)] rounded-xl border border-slate-200/80 p-8 sm:p-12 resume-a4-page transition-all my-2">
          {/* 简历抬头 */}
          <div className="text-center pb-4 border-b-2 border-slate-900 mb-6">
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
              {targetTitle ? `${targetTitle} · 个人简历` : '个人求职简历'}
            </h1>
            <div className="flex items-center justify-center gap-3 text-xs text-slate-500 mt-2 print-hide">
              <span className="bg-indigo-50 border border-indigo-100 px-2.5 py-0.5 rounded-full text-indigo-700 font-semibold">
                {viewMode === 'refactored' && hasBlocks ? '🎯 针对目标岗位深度重构版' : '📋 原始底稿排版预览'}
              </span>
              <span>A4 标准排版 · ATS 友好解析</span>
            </div>
          </div>

          {/* 渲染内容 */}
          {viewMode === 'refactored' && hasBlocks ? (
            /* 结构化 Block 模式 */
            <div className="space-y-6">
              {blocks.map((block) => {
                const isRejected = block.status === 'rejected';
                const text = isRejected ? block.original_text : block.refactored_text;

                return (
                  <div key={block.id} className="avoid-break space-y-2">
                    <div className="flex items-center justify-between pb-1.5 border-b border-slate-200">
                      <h2 className="text-xs sm:text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
                        <span className="w-1.5 h-3.5 bg-indigo-600 rounded-full"></span>
                        {block.title}
                      </h2>
                      {isRejected ? (
                        <span className="text-[10px] text-slate-500 bg-slate-100 px-2 py-0.5 rounded print-hide">
                          使用原稿
                        </span>
                      ) : (
                        <span className="text-[10px] text-indigo-700 bg-indigo-50 font-semibold px-2 py-0.5 rounded border border-indigo-100 print-hide">
                          STAR 重构
                        </span>
                      )}
                    </div>
                    <div className={`text-xs sm:text-sm text-slate-800 leading-relaxed whitespace-pre-wrap ${
                      highlightDiff && !isRejected ? 'prose-emerald' : ''
                    }`}>
                      {text}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            /* 原始纯文本解析展示 */
            <div className="space-y-4">
              {rawResumeText ? (
                <div className="text-xs sm:text-sm text-slate-800 leading-relaxed whitespace-pre-wrap font-sans">
                  {rawResumeText}
                </div>
              ) : (
                <div className="py-24 text-center text-slate-400">
                  <p className="text-sm font-bold text-slate-500">暂无简历内容</p>
                  <p className="text-xs mt-1">请在左侧输入或载入预设开始体验</p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
