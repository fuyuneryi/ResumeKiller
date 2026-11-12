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
    <div className="space-y-4">
      {/* 顶部控制栏 */}
      <div className="bg-white p-3 rounded-2xl border border-slate-200/80 shadow-sm flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="text-xs font-bold text-slate-800">
            <span>模块列表 ({blocks.length}) · 对标【{targetTitle}】</span>
          </div>

          {/* 保存状态徽章 */}
          {isSaved ? (
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
              <BookmarkCheck className="w-3 h-3 text-emerald-600" />
              已保存定稿
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full">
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
            className={`px-2.5 py-1 text-xs font-bold rounded-lg border flex items-center gap-1 transition-all shadow-sm ${
              isSaved
                ? 'bg-emerald-50 text-emerald-700 border-emerald-300 hover:bg-emerald-100'
                : 'bg-indigo-600 text-white border-indigo-600 hover:bg-indigo-700'
            }`}
            title="将当前满意的简历单独保存为正式定稿"
          >
            {savingLoading ? (
              <Loader2 className="w-3 h-3 animate-spin" />
            ) : isSaved ? (
              <BookmarkCheck className="w-3 h-3 text-emerald-600" />
            ) : (
              <Save className="w-3 h-3" />
            )}
            <span>{isSaved ? '已定稿(可另存)' : '保存为定稿'}</span>
          </button>

          <button
            onClick={() => setShowHighlight(!showHighlight)}
            className={`p-1.5 text-xs font-semibold rounded-lg border flex items-center gap-1 transition-colors ${
              showHighlight ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-slate-50 text-slate-600 border-slate-200'
            }`}
            title="开关淡绿高亮标注"
          >
            <Eye className="w-3 h-3" />
            <span className="hidden sm:inline">{showHighlight ? '高亮开' : '高亮关'}</span>
          </button>

          <button
            onClick={handleAcceptAll}
            className="px-2 py-1 text-xs font-semibold rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 flex items-center gap-1 transition-colors"
          >
            <CheckCheck className="w-3 h-3" />
            <span>全采纳</span>
          </button>

          <button
            onClick={handleRejectAll}
            className="px-2 py-1 text-xs font-semibold rounded-lg border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 flex items-center gap-1 transition-colors"
          >
            <RotateCcw className="w-3 h-3" />
            <span>全还原</span>
          </button>
        </div>
      </div>

      {/* 保存为定稿弹出确认层 */}
      {showSaveDialog && (
        <div className="p-3 bg-indigo-50/90 border border-indigo-200 rounded-xl space-y-2 animate-in fade-in">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-indigo-900">💾 保存当前简历为正式定稿</span>
            <button
              onClick={() => setShowSaveDialog(false)}
              className="text-slate-400 hover:text-slate-600 text-xs"
            >
              取消
            </button>
          </div>
          <p className="text-[11px] text-slate-600">
            保存后将在历史记录中标记为「🌟 已保存定稿」，并在打印与导出时优先以定稿状态交付。
          </p>
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              value={saveTitleInput}
              onChange={(e) => setSaveTitleInput(e.target.value)}
              placeholder="请输入定稿名称（如：前端开发_金融方向_定稿）"
              className="flex-1 text-xs px-2.5 py-1.5 rounded-lg border border-indigo-200 bg-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
            <button
              onClick={handleTriggerSave}
              disabled={savingLoading}
              className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold flex items-center gap-1 shadow-sm shrink-0"
            >
              {savingLoading ? <Loader2 className="w-3 h-3 animate-spin" /> : <Save className="w-3 h-3" />}
              <span>确认保存</span>
            </button>
          </div>
        </div>
      )}

      {/* Block 列表 */}
      {blocks.length === 0 ? (
        <div className="bg-white p-6 rounded-2xl border border-dashed border-slate-300 text-center space-y-3 shadow-sm">
          <p className="text-sm font-bold text-slate-800">暂无重构模块数据</p>
          <p className="text-xs text-slate-500 leading-relaxed">
            当前会话尚未成功生成对标模块，请点击下方按钮返回第二步重新触发「一键对标重构新简历」。
          </p>
          <button
            onClick={onBackToDiagnosis}
            className="px-4 py-2 bg-indigo-600 text-white rounded-xl text-xs font-bold hover:bg-indigo-700 transition-colors shadow-sm"
          >
            ← 返回体检诊断报告并重新重构
          </button>
        </div>
      ) : (
        <div className="space-y-3 max-h-[calc(100vh-250px)] overflow-y-auto pr-1">
          {blocks.map((block) => {
          const isAccepted = block.status === 'accepted' || block.status === 'modified';
          const isRejected = block.status === 'rejected';
          const isRefining = refiningBlockId === block.id;

          return (
            <div
              key={block.id}
              className={`bg-white rounded-xl border transition-all overflow-hidden ${
                isAccepted ? 'border-indigo-200 shadow-sm' : 'border-slate-200 opacity-90'
              }`}
            >
              {/* 头部 */}
              <div className="px-3.5 py-2 bg-slate-50 border-b border-slate-200/60 flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <span className={`w-2 h-2 rounded-full ${isAccepted ? 'bg-emerald-500' : 'bg-slate-400'}`}></span>
                  <span className="font-bold text-xs text-slate-800">{block.title}</span>
                </div>

                <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-lg p-0.5">
                  <button
                    onClick={() => handleAccept(block.id)}
                    className={`px-2 py-0.5 text-[11px] font-semibold rounded flex items-center gap-0.5 transition-colors ${
                      isAccepted ? 'bg-emerald-600 text-white' : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <Check className="w-3 h-3" />
                    <span>采纳</span>
                  </button>
                  <button
                    onClick={() => handleReject(block.id)}
                    className={`px-2 py-0.5 text-[11px] font-semibold rounded flex items-center gap-0.5 transition-colors ${
                      isRejected ? 'bg-slate-700 text-white' : 'text-slate-600 hover:bg-slate-100'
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
                    className={`px-2 py-0.5 text-[11px] font-semibold rounded flex items-center gap-0.5 transition-colors ${
                      isRefining ? 'bg-indigo-600 text-white' : 'text-indigo-600 hover:bg-indigo-50'
                    }`}
                  >
                    <Edit3 className="w-3 h-3" />
                    <span>微调</span>
                  </button>
                </div>
              </div>

              {/* 内容对比 */}
              <div className="p-3 space-y-2">
                <div className="text-[11px] text-slate-500">
                  💡 <b>对标优化点：</b>{block.change_rationale}
                </div>

                <div className="p-2.5 rounded-lg bg-indigo-50/20 border border-indigo-100/60 text-xs">
                  <div className="text-[10px] font-bold text-indigo-700 mb-1">重构稿 (STAR 量化)：</div>
                  <DiffViewer
                    originalText={block.original_text}
                    refactoredText={block.refactored_text}
                    showDiffHighlight={showHighlight}
                  />
                </div>
              </div>

              {/* 局部微调展开框 */}
              {isRefining && (
                <div className="p-2.5 bg-indigo-50/60 border-t border-indigo-100 flex items-center gap-1.5 animate-in fade-in">
                  <input
                    type="text"
                    value={instruction}
                    onChange={(e) => setInstruction(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleExecuteRefine(block);
                    }}
                    placeholder="输入修改要求，如：'加上高并发量化指标'..."
                    className="flex-1 text-xs px-2.5 py-1.5 rounded-lg border border-indigo-200 focus:outline-none focus:ring-1 focus:ring-indigo-500 bg-white"
                    disabled={refiningLoading}
                  />
                  <button
                    onClick={() => handleExecuteRefine(block)}
                    disabled={refiningLoading || !instruction.trim()}
                    className="px-3 py-1.5 rounded-lg text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 flex items-center gap-1 shrink-0"
                  >
                    {refiningLoading ? <Loader2 className="w-3 h-3 animate-spin" /> : <Send className="w-3 h-3" />}
                    <span>提交</span>
                  </button>
                  <button
                    onClick={() => setRefiningBlockId(null)}
                    disabled={refiningLoading}
                    className="px-2 py-1.5 text-xs text-slate-500 hover:text-slate-700"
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

      <button
        onClick={onBackToDiagnosis}
        className="w-full py-2 text-xs font-semibold text-slate-600 hover:text-slate-800 hover:bg-slate-100 rounded-xl transition-colors"
      >
        ← 返回体检诊断报告
      </button>
    </div>
  );
};
