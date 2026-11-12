import React, { useState } from 'react';
import { X, FileDown, Printer, Copy, Check, Sparkles } from 'lucide-react';
import confetti from 'canvas-confetti';
import { ResumeBlock } from '../types';
import { exportToDocx } from '../lib/exportDocx';

interface ExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  targetTitle: string;
  blocks: ResumeBlock[];
}

export const ExportModal: React.FC<ExportModalProps> = ({
  isOpen,
  onClose,
  targetTitle,
  blocks,
}) => {
  const [copied, setCopied] = useState(false);
  const [exportingDocx, setExportingDocx] = useState(false);

  if (!isOpen) return null;

  // 生成最终生效的简历内容
  const effectiveBlocks = blocks.filter(b => b.status !== 'rejected');
  const markdownContent = effectiveBlocks
    .map(b => {
      const text = b.status === 'accepted' || b.status === 'modified' ? b.refactored_text : b.original_text;
      return `### ${b.title}\n\n${text}\n`;
    })
    .join('\n');

  // 一键复制 Markdown
  const handleCopyMarkdown = async () => {
    try {
      await navigator.clipboard.writeText(markdownContent);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error(err);
    }
  };

  // 导出 Word (.docx)
  const handleDownloadDocx = async () => {
    setExportingDocx(true);
    try {
      const blob = await exportToDocx(targetTitle, blocks);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${targetTitle || '靶向简历'}_STAR高分定制版.docx`;
      a.click();
      URL.revokeObjectURL(url);
      confetti({ particleCount: 80, spread: 60, origin: { y: 0.7 } });
    } catch (err) {
      console.error(err);
      alert('导出 Word 失败');
    } finally {
      setExportingDocx(false);
    }
  };

  // 打印 PDF (浏览器原生 A4 打印护栏)
  const handlePrintPdf = () => {
    confetti({ particleCount: 100, spread: 70, origin: { y: 0.6 } });
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in">
      <div className="bg-white rounded-2xl max-w-4xl w-full shadow-2xl border border-slate-100 overflow-hidden flex flex-col max-h-[90vh]">
        {/* 弹窗头部 */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-indigo-600" />
            <div>
              <h3 className="font-bold text-slate-900 text-base">靶向新简历交付中心</h3>
              <p className="text-xs text-slate-500">已针对【{targetTitle}】完成 STAR 量化重构</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-200 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 中间三种导出形态卡片 */}
        <div className="px-6 py-4 bg-indigo-50/50 border-b border-indigo-100 grid grid-cols-1 sm:grid-cols-3 gap-3">
          {/* 形态一：A4 PDF */}
          <button
            onClick={handlePrintPdf}
            className="p-3.5 rounded-xl bg-white border border-indigo-200 hover:border-indigo-500 hover:shadow-md transition-all text-left flex items-start gap-3 group"
          >
            <div className="p-2 rounded-lg bg-indigo-50 text-indigo-600 group-hover:bg-indigo-600 group-hover:text-white transition-colors">
              <Printer className="w-4 h-4" />
            </div>
            <div>
              <h4 className="text-xs font-bold text-slate-900">打印 A4 矢量 PDF</h4>
              <p className="text-[11px] text-slate-500 mt-0.5">防跨页拦截 · ATS 标准极简</p>
            </div>
          </button>

          {/* 形态二：Word (.docx) */}
          <button
            onClick={handleDownloadDocx}
            disabled={exportingDocx}
            className="p-3.5 rounded-xl bg-white border border-indigo-200 hover:border-indigo-500 hover:shadow-md transition-all text-left flex items-start gap-3 group disabled:opacity-50"
          >
            <div className="p-2 rounded-lg bg-emerald-50 text-emerald-600 group-hover:bg-emerald-600 group-hover:text-white transition-colors">
              <FileDown className="w-4 h-4" />
            </div>
            <div>
              <h4 className="text-xs font-bold text-slate-900">下载 Word (.docx)</h4>
              <p className="text-[11px] text-slate-500 mt-0.5">保留样式 · 本地自由微调</p>
            </div>
          </button>

          {/* 形态三：纯净 Markdown 复制 */}
          <button
            onClick={handleCopyMarkdown}
            className="p-3.5 rounded-xl bg-white border border-indigo-200 hover:border-indigo-500 hover:shadow-md transition-all text-left flex items-start gap-3 group"
          >
            <div className="p-2 rounded-lg bg-violet-50 text-violet-600 group-hover:bg-violet-600 group-hover:text-white transition-colors">
              {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
            </div>
            <div>
              <h4 className="text-xs font-bold text-slate-900">{copied ? '已复制到剪贴板！' : '复制纯净 Markdown'}</h4>
              <p className="text-[11px] text-slate-500 mt-0.5">适配 Boss直聘/脉脉等平台</p>
            </div>
          </button>
        </div>

        {/* 简历排版实际预览区 (支持滚动与原生打印) */}
        <div className="flex-1 overflow-y-auto p-6 bg-slate-100/70">
          <div className="max-w-[720px] mx-auto bg-white p-8 sm:p-12 shadow-sm rounded-xl border border-slate-200 resume-a4-page font-sans text-slate-900 leading-relaxed text-sm">
            <h1 className="text-2xl font-black text-center text-slate-900 tracking-tight pb-4 border-b-2 border-slate-900 mb-6">
              {targetTitle || '靶向定制个人简历'}
            </h1>

            <div className="space-y-6">
              {effectiveBlocks.map((block) => {
                const text = block.status === 'accepted' || block.status === 'modified'
                  ? block.refactored_text
                  : block.original_text;

                return (
                  <div key={block.id} className="avoid-break space-y-2">
                    <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider pb-1 border-b border-slate-300 flex items-center justify-between">
                      <span>{block.title}</span>
                    </h2>
                    <div className="text-xs sm:text-sm text-slate-700 leading-relaxed whitespace-pre-wrap pl-1">
                      {text}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* 底部 */}
        <div className="px-6 py-3 bg-white border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
          <span>💡 提示：点击“打印 A4 矢量 PDF”后，在系统打印弹窗将目标打印机选为“另存为 PDF”即可。</span>
          <button
            onClick={onClose}
            className="px-4 py-2 font-medium text-slate-600 hover:bg-slate-100 rounded-lg"
          >
            关闭
          </button>
        </div>
      </div>
    </div>
  );
};
