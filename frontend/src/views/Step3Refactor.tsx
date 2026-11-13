import React, { useState } from 'react';
import { Check, RotateCcw, Edit3, Send, Loader2, CheckCheck, Eye, BookmarkCheck, Save } from 'lucide-react';
import { ResumeBlock, ProviderConfig } from '../types';
import { DiffViewer } from '../components/DiffViewer';
import { refineBlock } from '../lib/api';

interface Step3RefactorProps {
  sessionId: string;
  targetTitle: string;
  blocks: ResumeBlock[];
  setBlocks: React.Dispatch<React.SetStateAction<ResumeBlock[]>>;
  providerConfig: ProviderConfig;
  onBackToDiagnosis: () => void;
  isSaved?: boolean;
  versionName?: string;
  onSaveFinalized?: (customName?: string) => Promise<void>;
  onMarkUnsaved?: () => void;
}

export const Step3Refactor: React.FC<Step3RefactorProps> = ({
  sessionId,
  targetTitle,
  blocks,
  setBlocks,
  providerConfig,
  onBackToDiagnosis,
  isSaved = false,
  versionName = '',
  onSaveFinalized,
  onMarkUnsaved,
}) => {
  const [showHighlight, setShowHighlight] = useState<boolean>(true);
  const [refiningBlockId, setRefiningBlockId] = useState<string | null>(null);
  const [instruction, setInstruction] = useState<string>('');
  const [refiningLoading, setRefiningLoading] = useState<boolean>(false);
  const [savingLoading, setSavingLoading] = useState<boolean>(false);
  const [showSaveDialog, setShowSaveDialog] = useState<boolean>(false);
  const [saveTitleInput, setSaveTitleInput] = useState<string>(versionName || `${targetTitle || '靶向简历'}_定稿`);

  const handleAccept = (id: string) => {
    setBlocks(prev => prev.map(b => b.id === id ? { ...b, status: 'accepted' } : b));
    onMarkUnsaved?.();
  };

  const handleReject = (id: string) => {
    setBlocks(prev => prev.map(b => b.id === id ? { ...b, status: 'rejected' } : b));
    onMarkUnsaved?.();
  };

  const handleAcceptAll = () => {
    setBlocks(prev => prev.map(b => ({ ...b, status: 'accepted' })));
    onMarkUnsaved?.();
  };

  const handleRejectAll = () => {
    setBlocks(prev => prev.map(b => ({ ...b, status: 'rejected' })));
    onMarkUnsaved?.();
  };

  const handleTriggerSave = async () => {
    if (!onSaveFinalized) return;
    setSavingLoading(true);
    try {
      await onSaveFinalized(saveTitleInput.trim() || `${targetTitle}_定稿`);
      setShowSaveDialog(false);
    } finally {
      setSavingLoading(false);
    }
  };

  const handleExecuteRefine = async (block: ResumeBlock) => {
    if (!instruction.trim()) return;
    setRefiningLoading(true);
    try {
      const currentText = block.status === 'rejected' ? block.original_text : block.refactored_text;
      const res = await refineBlock(
        sessionId,
        block.id,
        block.type,
        block.title,
        currentText,
        instruction,
        providerConfig
      );
      if (res.success && res.refined_text) {
        setBlocks(prev => prev.map(b => {
          if (b.id === block.id) {
            return {
              ...b,
              refactored_text: res.refined_text!,
              change_rationale: `局部微调指令: "${instruction}"`,
              status: 'modified',
            };
          }
          return b;
        }));
        onMarkUnsaved?.();
        setRefiningBlockId(null);
        setInstruction('');
      } else {
        alert(res.message || '微调失败，请重试');
      }
    } catch (err: any) {
      alert(err.message || '网络请求错误');
    } finally {
      setRefiningLoading(false);
    }
  };

  return (
    <div className="flex flex-col h-full w-full gap-3 overflow-hidden">
      {/* 顶部控制栏 (shrink-0 固定高度) */}
      <div className="bg-slate-50/80 p-3 rounded-xl border border-slate-200/90 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2">
          <div className="text-xs font-bold text-slate-900">
            <span>模块 ({blocks.length}) · {targetTitle}</span>
          </div>

          {/* 保存状态徽章 */}
          {isSaved ? (
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md">
              <BookmarkCheck className="w-3.5 h-3.5 text-emerald-600" />
              已保存定稿
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-md">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse"></span>
              草稿未保存
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {/* 保存定稿主按钮 */}
          <button
            onClick={() => {
              setSaveTitleInput(versionName || `${targetTitle || '靶向简历'}_定稿`);
              setShowSaveDialog(true);
            }}
            disabled={savingLoading || blocks.length === 0}
            className={`px-3 py-1.5 text-xs font-bold rounded-lg border flex items-center gap-1.5 transition-all shadow-2xs ${
              isSaved
                ? 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200'
                : 'bg-indigo-600 text-white border-indigo-600 hover:bg-indigo-700 shadow-indigo-100'
            }`}
            title="将当前满意的简历单独保存为正式定稿"
          >
            {savingLoading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Save className="w-3.5 h-3.5" />
            )}
            <span>{isSaved ? '重新定稿' : '保存定稿'}</span>
          </button>

          <button
            onClick={() => setShowHighlight(!showHighlight)}
            className={`px-2 py-1.5 text-xs font-medium rounded-lg border flex items-center gap-1 transition-colors ${
              showHighlight ? 'bg-indigo-50 text-indigo-700 border-indigo-200' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
            }`}
            title="开关重构差异高亮标注"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>{showHighlight ? '高亮开' : '高亮关'}</span>
          </button>

          <button
            onClick={handleAcceptAll}
            className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 flex items-center gap-1 transition-colors"
          >
            <CheckCheck className="w-3.5 h-3.5 text-emerald-600" />
            <span>全采纳</span>
          </button>

          <button
            onClick={handleRejectAll}
            className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 flex items-center gap-1 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5 text-slate-500" />
            <span>全还原</span>
          </button>
        </div>
      </div>

      {/* 保存为定稿弹出确认层 */}
      {showSaveDialog && (
        <div className="p-3 bg-indigo-50/70 border border-indigo-200 rounded-xl space-y-2 animate-in fade-in shrink-0">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-900">💾 保存当前简历为正式定稿</span>
            <button
              onClick={() => setShowSaveDialog(false)}
              className="text-slate-400 hover:text-slate-600 text-xs font-medium"
            >
              取消
            </button>
          </div>
          <p className="text-[11px] text-slate-600">
            保存后将在历史记录中标记为「🌟 已保存定稿」，并在打印与导出时优先以定稿状态交付。
          </p>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={saveTitleInput}
              onChange={(e) => setSaveTitleInput(e.target.value)}
              placeholder="请输入定稿名称（如：前端开发_金融方向_定稿）"
              className="flex-1 text-xs px-3 py-1.5 rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-indigo-600 text-slate-800"
            />
            <button
              onClick={handleTriggerSave}
              disabled={savingLoading}
              className="px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-sm shrink-0"
            >
              {savingLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              <span>确认保存</span>
            </button>
          </div>
        </div>
      )}

      {/* Block 列表 (单滚动条，平滑滚动，间距匀称) */}
      {blocks.length === 0 ? (
        <div className="bg-slate-50/50 p-8 rounded-xl border border-dashed border-slate-300 text-center space-y-3 flex-1 flex flex-col items-center justify-center">
          <p className="text-sm font-bold text-slate-800">暂无重构模块数据</p>
          <p className="text-xs text-slate-500 leading-relaxed max-w-md mx-auto">
            请点击下方按钮返回第二步重新触发「一键对标重构新简历」。
          </p>
          <button
            onClick={onBackToDiagnosis}
            className="px-4 py-2 bg-indigo-600 text-white rounded-xl text-xs font-bold hover:bg-indigo-700 transition-colors shadow-sm"
          >
            ← 返回体检诊断报告并重新重构
          </button>
        </div>
      ) : (
        <div className="flex-1 min-h-0 overflow-y-auto pr-1 space-y-3">
          {blocks.map((block) => {
            const isAccepted = block.status === 'accepted' || block.status === 'modified';
            const isRejected = block.status === 'rejected';
            const isRefining = refiningBlockId === block.id;

            return (
              <div
                key={block.id}
                className={`bg-white rounded-xl border transition-all overflow-hidden ${
                  isAccepted ? 'border-slate-300 shadow-2xs' : 'border-slate-200/90'
                }`}
              >
                {/* 头部 */}
                <div className="px-3.5 py-2 bg-slate-50/70 border-b border-slate-100 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className={`w-2 h-2 rounded-full ${isAccepted ? 'bg-indigo-600' : 'bg-slate-300'}`}></span>
                    <span className="font-bold text-xs text-slate-900">{block.title}</span>
                  </div>

                  <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-lg p-0.5 shadow-2xs">
                    <button
                      onClick={() => handleAccept(block.id)}
                      className={`px-2 py-0.5 text-[11px] font-semibold rounded-md flex items-center gap-1 transition-colors ${
                        isAccepted ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      <Check className="w-3 h-3" />
                      <span>采纳</span>
                    </button>
                    <button
                      onClick={() => handleReject(block.id)}
                      className={`px-2 py-0.5 text-[11px] font-semibold rounded-md flex items-center gap-1 transition-colors ${
                        isRejected ? 'bg-slate-800 text-white' : 'text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>还原</span>
                    </button>
                    <button
                      onClick={() => {
                        setRefiningBlockId(isRefining ? null : block.id);
                        setInstruction('');
                      }}
                      className={`px-2 py-0.5 text-[11px] font-semibold rounded-md flex items-center gap-1 transition-colors ${
                        isRefining ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <Edit3 className="w-3 h-3" />
                      <span>微调</span>
                    </button>
                  </div>
                </div>

                {/* 内容对比 */}
                <div className="p-3.5 space-y-2">
                  <div className="text-xs text-slate-600 bg-slate-50/80 p-2.5 rounded-lg border border-slate-100 leading-relaxed">
                    <span className="font-bold text-slate-800">💡 优化理由：</span>
                    {block.change_rationale}
                  </div>

                  <div className="p-3 rounded-lg bg-slate-50/40 border border-slate-200/70 text-xs">
                    <div className="text-[11px] font-bold text-slate-400 mb-1 flex items-center justify-between">
                      <span>重构稿 (STAR 量化)：</span>
                      <span className={isAccepted ? 'text-indigo-600 font-semibold' : 'text-slate-400'}>
                        {isAccepted ? '✓ 当前已采纳' : isRejected ? '✗ 当前已还原' : '待处理'}
                      </span>
                    </div>
                    <DiffViewer
                      originalText={block.original_text}
                      refactoredText={block.refactored_text}
                      showDiffHighlight={showHighlight}
                    />
                  </div>
                </div>

                {/* 局部微调展开框 */}
                {isRefining && (
                  <div className="p-2.5 bg-indigo-50/50 border-t border-indigo-100 flex items-center gap-2 animate-in fade-in">
                    <input
                      type="text"
                      value={instruction}
                      onChange={(e) => setInstruction(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleExecuteRefine(block);
                      }}
                      placeholder="输入具体修改指令，如：'加上高并发量化指标'..."
                      className="flex-1 text-xs px-3 py-1.5 rounded-lg border border-slate-300 focus:outline-none focus:border-indigo-600 bg-white text-slate-800"
                      disabled={refiningLoading}
                    />
                    <button
                      onClick={() => handleExecuteRefine(block)}
                      disabled={refiningLoading || !instruction.trim()}
                      className="px-3 py-1.5 rounded-lg text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 flex items-center gap-1.5 shrink-0 shadow-sm"
                    >
                      {refiningLoading ? <Loader2 className="w-3 h-3 animate-spin" /> : <Send className="w-3 h-3" />}
                      <span>执行微调</span>
                    </button>
                    <button
                      onClick={() => setRefiningBlockId(null)}
                      disabled={refiningLoading}
                      className="px-2 py-1.5 text-xs font-medium text-slate-500 hover:text-slate-800"
                    >
                      取消
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* 底部返回操作 (固定高度 shrink-0) */}
      <button
        onClick={onBackToDiagnosis}
        className="w-full py-2 text-xs font-semibold text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition-colors border border-slate-200 shrink-0"
      >
        ← 返回体检诊断报告
      </button>
    </div>
  );
};
