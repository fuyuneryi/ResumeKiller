import React, { useState } from 'react';
import { X, Merge, Sparkles, Layers, Loader2, Check, FileText } from 'lucide-react';
import { ResumeBlock, BlockType, ProviderConfig } from '../types';
import { mergeResumeBlocks } from '../lib/api';

interface MergeBlocksModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedBlocks: ResumeBlock[];
  targetTitle?: string;
  providerConfig: ProviderConfig;
  onConfirmMerge: (mergedBlock: ResumeBlock, sourceBlockIds: string[]) => void;
}

const BLOCK_TYPE_LABELS: Record<BlockType, string> = {
  summary: '个人优势',
  skills: '核心技能',
  work: '工作经历',
  project: '项目经历',
  education: '教育经历',
  other: '其他模块',
};

export const MergeBlocksModal: React.FC<MergeBlocksModalProps> = ({
  isOpen,
  onClose,
  selectedBlocks,
  targetTitle = '',
  providerConfig,
  onConfirmMerge,
}) => {
  const [mergedTitle, setMergedTitle] = useState<string>(() => {
    if (selectedBlocks.length === 0) return '综合模块 (合并)';
    const first = selectedBlocks[0];
    return selectedBlocks.every(b => b.type === first.type)
      ? `${first.title} (综合迭代)`
      : `${selectedBlocks.map(b => b.title).slice(0, 2).join(' + ')} (合并)`;
  });

  const [mergedType, setMergedType] = useState<BlockType>(() => {
    return selectedBlocks[0]?.type || 'project';
  });

  const [instructions, setInstructions] = useState<string>('');
  const [merging, setMerging] = useState(false);
  const [mergedResult, setMergedResult] = useState<ResumeBlock | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (!isOpen) return null;

  // 1. AI 智能融合提炼
  const handleAiMerge = async () => {
    setMerging(true);
    setErrorMessage(null);
    try {
      const res = await mergeResumeBlocks(selectedBlocks, {
        targetTitle,
        instructions: instructions.trim(),
        mergedTitle: mergedTitle.trim(),
        mergedType,
        providerConfig,
      });

      if (res.success && res.merged_block) {
        setMergedResult(res.merged_block);
      } else {
        setErrorMessage(res.message || '合并失败，请检查模型配置或网络连接');
      }
    } catch (err: any) {
      setErrorMessage(`请求异常: ${err.message || '网络连接超时'}`);
    } finally {
      setMerging(false);
    }
  };

  // 2. 直接快速拼接（不调用 AI）
  const handleDirectConcat = () => {
    const combinedOriginal = selectedBlocks
      .map(b => `【${b.title}】\n${b.original_text || b.refactored_text}`)
      .join('\n\n---\n\n');

    const combinedRefactored = selectedBlocks
      .map(b => `### ${b.title}\n${b.refactored_text || b.original_text}`)
      .join('\n\n');

    const concatBlock: ResumeBlock = {
      id: `merged_${Date.now()}`,
      type: mergedType,
      title: mergedTitle.trim() || '合并经历',
      original_text: combinedOriginal,
      refactored_text: combinedRefactored,
      change_rationale: `直接合并拼接了 ${selectedBlocks.length} 个模块：${selectedBlocks.map(b => b.title).join('、')}`,
      status: 'modified',
    };

    onConfirmMerge(concatBlock, selectedBlocks.map(b => b.id));
    onClose();
  };

  const handleApplyResult = () => {
    if (!mergedResult) return;
    onConfirmMerge(mergedResult, selectedBlocks.map(b => b.id));
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-in fade-in">
      <div className="bg-white rounded-2xl max-w-2xl w-full shadow-2xl border border-slate-100 overflow-hidden flex flex-col max-h-[90vh]">
        {/* 标题栏 */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50/60">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-indigo-50 text-indigo-600">
              <Merge className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-slate-800 text-base">整体调整：合并与迭代简历模块</h3>
              <p className="text-xs text-slate-500">
                将选中的 {selectedBlocks.length} 个模块深度去重、整合关键成果，迭代融合为一个精炼新模块
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 主体内容 */}
        <div className="p-6 space-y-4 overflow-y-auto flex-1">
          {/* 被选中的源模块列表 */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-2 flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-indigo-600" />
              <span>待合并的模块列表（共 {selectedBlocks.length} 个）</span>
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {selectedBlocks.map((b, idx) => (
                <div
                  key={b.id}
                  className="p-2.5 rounded-xl border border-slate-200 bg-slate-50/80 flex items-start justify-between gap-2 text-xs"
                >
                  <div className="flex-1 min-w-0">
                    <div className="font-bold text-slate-800 truncate">
                      {idx + 1}. {b.title}
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      类型：{BLOCK_TYPE_LABELS[b.type] || b.type} · 约 {(b.refactored_text || b.original_text || '').length} 字
                    </div>
                  </div>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-indigo-100/80 text-indigo-700 font-medium shrink-0">
                    待合并
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* 合并参数设置 */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                合并后的新模块标题 <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={mergedTitle}
                onChange={e => setMergedTitle(e.target.value)}
                placeholder="例如：核心业务架构研发与性能优化"
                className="w-full text-xs rounded-xl border border-slate-200 px-3 py-2 bg-white text-slate-800 focus:outline-none focus:border-indigo-600"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">模块类型</label>
              <select
                value={mergedType}
                onChange={e => setMergedType(e.target.value as BlockType)}
                className="w-full text-xs rounded-xl border border-slate-200 px-3 py-2 bg-white text-slate-800 focus:outline-none focus:border-indigo-600"
              >
                {Object.entries(BLOCK_TYPE_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* 用户专属合并与迭代偏好 */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center justify-between">
              <span>旧简历迭代与融合诉求（选填）</span>
              <span className="text-[11px] text-slate-400 font-normal">指导 AI 如何取舍与突出重点</span>
            </label>
            <textarea
              value={instructions}
              onChange={e => setInstructions(e.target.value)}
              placeholder="例如：保留这两段旧经历中关于高并发微服务和数据库分库分表的核心数据，去除早期的日常运维流水账，重点突出对新岗位的技术贡献..."
              rows={2}
              className="w-full text-xs rounded-xl border border-slate-200 p-2.5 bg-white text-slate-800 focus:outline-none focus:border-indigo-600 resize-none leading-relaxed"
            />
          </div>

          {/* 错误提示 */}
          {errorMessage && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 leading-relaxed">
              ⚠️ {errorMessage}
            </div>
          )}

          {/* AI 合并预览展示 */}
          {mergedResult && (
            <div className="p-4 bg-indigo-50/60 border border-indigo-200/80 rounded-xl space-y-2 animate-in fade-in">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-indigo-900 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                  已生成智能合并预览：【{mergedResult.title}】
                </span>
                <span className="text-[11px] text-indigo-600 font-medium">
                  {mergedResult.refactored_text.length} 字
                </span>
              </div>
              <p className="text-[11px] text-indigo-700 bg-white/70 p-2 rounded-lg border border-indigo-100">
                💡 <b>融合思路</b>：{mergedResult.change_rationale}
              </p>
              <div className="p-3 bg-white rounded-lg border border-slate-200 text-xs text-slate-800 whitespace-pre-wrap max-h-48 overflow-y-auto font-sans leading-relaxed">
                {mergedResult.refactored_text}
              </div>
            </div>
          )}
        </div>

        {/* 底部操作按钮 */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-6 py-3.5 bg-slate-50 border-t border-slate-100 shrink-0">
          <button
            type="button"
            onClick={handleDirectConcat}
            disabled={merging}
            className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-200/60 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer"
            title="无需模型提炼，直接将选中模块内容拼接合并"
          >
            <FileText className="w-3.5 h-3.5 text-slate-400" />
            <span>直接快速拼接</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={merging}
              className="px-3 py-1.5 text-xs font-medium text-slate-500 hover:text-slate-800 rounded-lg transition-colors"
            >
              取消
            </button>

            {mergedResult ? (
              <button
                type="button"
                onClick={handleApplyResult}
                className="px-4 py-1.5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg shadow-sm flex items-center gap-1.5 transition-all cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                <span>采纳并替换选中模块</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleAiMerge}
                disabled={merging}
                className="px-4 py-1.5 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-sm shadow-indigo-100 flex items-center gap-1.5 transition-all disabled:opacity-50 cursor-pointer"
              >
                {merging ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>AI 深度融合提炼中...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>开始智能合并提炼</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
