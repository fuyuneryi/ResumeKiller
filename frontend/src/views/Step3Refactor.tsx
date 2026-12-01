import React, { useState, useEffect, useRef } from 'react';
import {
  Check,
  RotateCcw,
  Edit3,
  Send,
  Loader2,
  CheckCheck,
  Eye,
  BookmarkCheck,
  Save,
  ArrowLeft,
  ArrowRight,
  Sparkles,
  FileText,
  Undo2,
  MessageSquare,
  Merge,
  CheckSquare,
  Square,
} from 'lucide-react';
import { ResumeBlock, ProviderConfig } from '../types';
import { DiffViewer } from '../components/DiffViewer';
import { refineBlock, RefineChatMessage, isConfigValid } from '../lib/api';
import { desensitizeResume } from '../lib/desensitize';
import { MergeBlocksModal } from '../components/MergeBlocksModal';
import { StructuredBlockEditor } from '../components/StructuredBlockEditor';

interface RefineChatItem {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  previousText?: string;
}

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
  activeBlockIndex?: number;
  setActiveBlockIndex?: (idx: number) => void;
  onOpenSettings?: () => void;
  desensitizeEnabled?: boolean;
}

const QUICK_REFINE_PROMPTS: Array<{ label: string; instruction: string }> = [
  {
    label: '精简字数更干练',
    instruction:
      '请精简冗余措辞、压缩篇幅，保留核心技术栈、关键动作与真实价值表达，语言更干练利落。',
  },
  {
    label: '强化成果与价值表达',
    instruction:
      '请结合目标岗位重难点，基于原文事实进一步突出可感知的业务价值、技术成果或稳定性提升，严禁凭空捏造不存在的百分比数据。',
  },
  {
    label: '强化 JD 核心关键词',
    instruction:
      '在不虚构经历的前提下，自然融入目标岗位 JD 看重的技术术语与工程规范关键词，提升岗位匹配度。',
  },
  {
    label: '梳理背景与行动逻辑',
    instruction:
      '请按「业务场景/难点 -> 核心技术动作 -> 实际结果或价值」的自然脉络重组润色每条要点，使用具体技术/业务模块短标签或强动词开头；严禁在正文或标题中出现 S、T、A、R、S（背景）、Situation、Task、Action、Result 等方法论标签。',
  },
];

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
  activeBlockIndex: externalIndex,
  setActiveBlockIndex: setExternalIndex,
  onOpenSettings,
  desensitizeEnabled = false,
}) => {
  const [internalIndex, setInternalIndex] = useState<number>(0);
  const currentIndex = externalIndex !== undefined ? externalIndex : internalIndex;
  const setCurrentIndex = (idx: number) => {
    if (setExternalIndex) {
      setExternalIndex(idx);
    } else {
      setInternalIndex(idx);
    }
  };

  const [showHighlight, setShowHighlight] = useState<boolean>(true);
  const [showOriginalCompare, setShowOriginalCompare] = useState<boolean>(false);
  const [isRefining, setIsRefining] = useState<boolean>(false);
  const [showDiffInEdit, setShowDiffInEdit] = useState<boolean>(false);
  const [instruction, setInstruction] = useState<string>('');
  const [refiningLoading, setRefiningLoading] = useState<boolean>(false);
  const [savingLoading, setSavingLoading] = useState<boolean>(false);
  const [showSaveDialog, setShowSaveDialog] = useState<boolean>(false);
  const [saveTitleInput, setSaveTitleInput] = useState<string>(versionName || `${targetTitle || '个人简历'}_定稿`);
  const [allCompletedBanner, setAllCompletedBanner] = useState<boolean>(false);
  const [actionToast, setActionToast] = useState<string | null>(null);

  // 按 block.id 保存“进入微调前的文本快照”以及多轮 AI 微调对话记录
  const [preEditSnapshots, setPreEditSnapshots] = useState<Record<string, string>>({});
  const [refineChatsByBlock, setRefineChatsByBlock] = useState<Record<string, RefineChatItem[]>>({});
  const chatBottomRef = useRef<HTMLDivElement | null>(null);

  // 模块多选合并与迭代管理
  const [isMergeMode, setIsMergeMode] = useState<boolean>(false);
  const [selectedBlockIds, setSelectedBlockIds] = useState<string[]>([]);
  const [showMergeModal, setShowMergeModal] = useState<boolean>(false);

  const handleToggleSelectBlock = (id: string) => {
    setSelectedBlockIds(prev =>
      prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
    );
  };

  const handleConfirmMerge = (mergedBlock: ResumeBlock, sourceBlockIds: string[]) => {
    const firstIndex = blocks.findIndex(b => sourceBlockIds.includes(b.id));
    const insertAt = firstIndex >= 0 ? firstIndex : 0;

    const remaining = blocks.filter(b => !sourceBlockIds.includes(b.id));
    const nextBlocks = [
      ...remaining.slice(0, insertAt),
      mergedBlock,
      ...remaining.slice(insertAt),
    ];

    setBlocks(nextBlocks);
    setCurrentIndex(insertAt);
    setSelectedBlockIds([]);
    setIsMergeMode(false);
    onMarkUnsaved?.();
    triggerToast(`✨ 已成功将 ${sourceBlockIds.length} 个模块合并为「${mergedBlock.title}」！`);
  };

  // 当 blocks 列表变化时，确保索引合法
  useEffect(() => {
    if (blocks.length > 0 && currentIndex >= blocks.length) {
      setCurrentIndex(0);
    }
  }, [blocks.length]);

  const triggerToast = (msg: string) => {
    setActionToast(msg);
    setTimeout(() => {
      setActionToast(prev => (prev === msg ? null : prev));
    }, 2400);
  };

  const activeBlock = blocks[currentIndex];
  const acceptedCount = blocks.filter(b => b.status === 'accepted' || b.status === 'modified').length;

  // 当前模块实际生效的文本（若当前处于原稿态，以原稿文本作为编辑起点）
  const activeEffectiveText = activeBlock
    ? activeBlock.status === 'rejected'
      ? activeBlock.original_text
      : activeBlock.refactored_text
    : '';

  const currentChats = activeBlock ? refineChatsByBlock[activeBlock.id] || [] : [];

  useEffect(() => {
    if (isRefining && currentChats.length > 0) {
      chatBottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [currentChats.length, isRefining]);

  // 切换开启/完成局部微调模式
  const handleToggleRefining = () => {
    if (!activeBlock) return;
    if (!isRefining) {
      setPreEditSnapshots(prev => {
        if (prev[activeBlock.id] !== undefined) return prev;
        return { ...prev, [activeBlock.id]: activeEffectiveText };
      });
      setShowDiffInEdit(false);
      setIsRefining(true);
    } else {
      setIsRefining(false);
      setShowDiffInEdit(false);
    }
  };

  // 手动编辑文本框内容，立即实时同步至 blocks 与右侧 A4 画布
  const handleManualTextChange = (newValue: string) => {
    if (!activeBlock) return;
    setBlocks(prev =>
      prev.map((b, idx) =>
        idx === currentIndex
          ? {
              ...b,
              refactored_text: newValue,
              status: 'modified',
            }
          : b
      )
    );
    onMarkUnsaved?.();
  };

  // 一键恢复到进入微调前的初始文本
  const handleRestorePreEdit = () => {
    if (!activeBlock) return;
    const snapshot = preEditSnapshots[activeBlock.id];
    if (snapshot === undefined) return;
    setBlocks(prev =>
      prev.map((b, idx) =>
        idx === currentIndex
          ? {
              ...b,
              refactored_text: snapshot,
              status: 'accepted',
            }
          : b
      )
    );
    onMarkUnsaved?.();
    triggerToast(`↺ 已恢复「${activeBlock.title}」至微调前内容`);
  };

  // 撤回某次 AI 对话修改（同步恢复文本并回滚对应轮次对话）
  const handleRevertAiChange = (blockId: string, assistantMsgId: string, previousText: string) => {
    if (refiningLoading) return;
    setBlocks(prev =>
      prev.map(b =>
        b.id === blockId
          ? {
              ...b,
              refactored_text: previousText,
              status: previousText === b.original_text ? 'accepted' : 'modified',
            }
          : b
      )
    );
    setRefineChatsByBlock(prev => {
      const list = prev[blockId] || [];
      const targetIdx = list.findIndex(m => m.id === assistantMsgId);
      if (targetIdx === -1) return prev;
      const cutIdx =
        targetIdx > 0 && list[targetIdx - 1]?.role === 'user' ? targetIdx - 1 : targetIdx;
      return {
        ...prev,
        [blockId]: list.slice(0, cutIdx),
      };
    });
    onMarkUnsaved?.();
    triggerToast('↩ 已撤回该次 AI 改写，恢复修改前文本');
  };

  // 采纳当前模块并自动进入下一模块（核心线性推进动作）
  const handleAcceptAndNext = () => {
    if (!activeBlock) return;

    setBlocks(prev =>
      prev.map((b, idx) =>
        idx === currentIndex
          ? { ...b, status: b.status === 'modified' ? 'modified' : 'accepted' }
          : b
      )
    );
    onMarkUnsaved?.();

    if (currentIndex < blocks.length - 1) {
      const nextBlock = blocks[currentIndex + 1];
      triggerToast(`已采纳「${activeBlock.title}」，进入下一模块：${nextBlock.title}`);
      setCurrentIndex(currentIndex + 1);
      setIsRefining(false);
      setShowDiffInEdit(false);
      setInstruction('');
    } else {
      triggerToast(`🎉 已完成全部 ${blocks.length} 个模块的审阅！`);
      setAllCompletedBanner(true);
      setIsRefining(false);
      setShowDiffInEdit(false);
    }
  };

  // 保留原稿并进入下一模块
  const handleRejectAndNext = () => {
    if (!activeBlock) return;

    setBlocks(prev =>
      prev.map((b, idx) => (idx === currentIndex ? { ...b, status: 'rejected' } : b))
    );
    onMarkUnsaved?.();

    if (currentIndex < blocks.length - 1) {
      const nextBlock = blocks[currentIndex + 1];
      triggerToast(`「${activeBlock.title}」已保留原稿，进入：${nextBlock.title}`);
      setCurrentIndex(currentIndex + 1);
      setIsRefining(false);
      setShowDiffInEdit(false);
      setInstruction('');
    } else {
      triggerToast(`「${activeBlock.title}」已切换为原稿，全部模块审阅完成！`);
      setAllCompletedBanner(true);
      setIsRefining(false);
      setShowDiffInEdit(false);
    }
  };

  // 仅切换当前模块状态（不自动跳转）
  const handleToggleCurrentStatus = (status: 'accepted' | 'rejected') => {
    if (!activeBlock) return;
    setBlocks(prev =>
      prev.map((b, idx) => (idx === currentIndex ? { ...b, status } : b))
    );
    onMarkUnsaved?.();
    triggerToast(
      status === 'accepted'
        ? `✓ 已采纳「${activeBlock.title}」的修改建议`
        : `↺「${activeBlock.title}」已还原为原始底稿`
    );
  };

  const handleAcceptAll = () => {
    setBlocks(prev => prev.map(b => ({ ...b, status: 'accepted' })));
    onMarkUnsaved?.();
    triggerToast(`✓ 已一键采纳全部 ${blocks.length} 个模块的修改建议`);
  };

  const handleRejectAll = () => {
    setBlocks(prev => prev.map(b => ({ ...b, status: 'rejected' })));
    onMarkUnsaved?.();
    triggerToast(`↺ 已将全部 ${blocks.length} 个模块还原为原始底稿`);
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

  // 执行 AI 对话微调：基于上方手动编辑区当前最新文本 + 本模块多轮对话上下文
  const handleExecuteRefine = async (
    block: ResumeBlock,
    overrideInstruction?: string,
    displayLabel?: string
  ) => {
    const finalInstruction = (overrideInstruction ?? instruction).trim();
    if (!finalInstruction || refiningLoading) return;
    const shownLabel = (displayLabel ?? finalInstruction).trim();

    const check = isConfigValid(providerConfig);
    if (!check.valid) {
      alert(`${check.message}，配置完成后方可发起 AI 对话改造。`);
      onOpenSettings?.();
      return;
    }

    const currentText = block.status === 'rejected' ? block.original_text : block.refactored_text;
    const prevChats = refineChatsByBlock[block.id] || [];
    const apiHistory: RefineChatMessage[] = prevChats.map(c => ({
      role: c.role,
      content: c.content,
    }));

    // 确保保存微调前快照
    setPreEditSnapshots(prev => {
      if (prev[block.id] !== undefined) return prev;
      return { ...prev, [block.id]: currentText };
    });

    const userMsgItem: RefineChatItem = {
      id: `u_${Date.now()}`,
      role: 'user',
      content: shownLabel,
    };

    setRefineChatsByBlock(prev => ({
      ...prev,
      [block.id]: [...(prev[block.id] || []), userMsgItem],
    }));

    if (!overrideInstruction) {
      setInstruction('');
    }
    setRefiningLoading(true);

    try {
      const isProfileHeader =
        currentIndex === 0 &&
        block.type === 'summary' &&
        /^(?:基本信息|基本信息与个人优势|个人基本信息|基本情况)$/.test(block.title.trim());
      const payloadText = desensitizeEnabled
        ? desensitizeResume(currentText, { includeHeaderName: isProfileHeader })
        : currentText;

      const res = await refineBlock(
        sessionId,
        block.id,
        block.type,
        block.title,
        payloadText,
        finalInstruction,
        providerConfig,
        apiHistory
      );

      if (res.success && res.refined_text) {
        const assistantMsgItem: RefineChatItem = {
          id: `a_${Date.now()}`,
          role: 'assistant',
          content: `已按「${shownLabel}」完成改造，并同步至上方编辑框与右侧预览。`,
          previousText: currentText,
        };

        setRefineChatsByBlock(prev => ({
          ...prev,
          [block.id]: [...(prev[block.id] || []), assistantMsgItem],
        }));

        setBlocks(prev =>
          prev.map(b => {
            if (b.id === block.id) {
              return {
                ...b,
                refactored_text: res.refined_text!,
                change_rationale: `AI 对话微调: "${shownLabel}"`,
                status: 'modified',
              };
            }
            return b;
          })
        );
        onMarkUnsaved?.();
        setShowDiffInEdit(false);
        triggerToast(`✨「${block.title}」已完成 AI 改造，可继续手动微调或发下一轮对话`);
      } else {
        const errMsgItem: RefineChatItem = {
          id: `e_${Date.now()}`,
          role: 'assistant',
          content: `改造失败：${res.message || '请检查模型配置或重试'}`,
        };
        setRefineChatsByBlock(prev => ({
          ...prev,
          [block.id]: [...(prev[block.id] || []), errMsgItem],
        }));
        if (
          res.error_code === 'AUTH_FAILED' ||
          res.error_code === 'API_KEY_MISSING' ||
          res.error_code === 'BASE_URL_INVALID' ||
          res.error_code === 'MODEL_NOT_FOUND'
        ) {
          setTimeout(() => onOpenSettings?.(), 500);
        }
      }
    } catch (err: any) {
      const errMsgItem: RefineChatItem = {
        id: `e_${Date.now()}`,
        role: 'assistant',
        content: `请求异常：${err.message || '网络错误'}`,
      };
      setRefineChatsByBlock(prev => ({
        ...prev,
        [block.id]: [...(prev[block.id] || []), errMsgItem],
      }));
    } finally {
      setRefiningLoading(false);
    }
  };

  return (
    <div className="flex flex-col h-full w-full gap-3 overflow-hidden">
      {/* 1. 顶部全局工具栏 */}
      <div className="bg-slate-50/90 p-3 rounded-xl border border-slate-200/90 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold text-slate-900">
            分模块精修 ({blocks.length > 0 ? `${currentIndex + 1}/${blocks.length}` : '0'})
          </span>
          <span className="text-[11px] text-slate-500 hidden sm:inline">
            · 已采纳 {acceptedCount}/{blocks.length}
          </span>

          {/* 保存状态徽章 */}
          {isSaved ? (
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md">
              <BookmarkCheck className="w-3 h-3 text-emerald-600" />
              已保存定稿
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-md">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse"></span>
              草稿未保存
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            onClick={() => {
              setSaveTitleInput(versionName || `${targetTitle || '个人简历'}_定稿`);
              setShowSaveDialog(true);
            }}
            disabled={savingLoading || blocks.length === 0}
            className={`px-2.5 py-1 text-xs font-bold rounded-lg border flex items-center gap-1 transition-all shadow-2xs ${
              isSaved
                ? 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200'
                : 'bg-indigo-600 text-white border-indigo-600 hover:bg-indigo-700 shadow-indigo-100'
            }`}
          >
            {savingLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            <span>{isSaved ? '重新定稿' : '保存定稿'}</span>
          </button>

          <button
            onClick={() => setShowHighlight(!showHighlight)}
            className={`px-2 py-1 text-xs font-medium rounded-lg border flex items-center gap-1 transition-colors ${
              showHighlight
                ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
            }`}
            title="开关修改差异高亮"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>{showHighlight ? '高亮开' : '高亮关'}</span>
          </button>

          <button
            onClick={handleAcceptAll}
            className="px-2 py-1 text-xs font-medium rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 flex items-center gap-1 transition-colors"
            title="一键采纳所有模块的修改建议"
          >
            <CheckCheck className="w-3.5 h-3.5 text-emerald-600" />
            <span>全采纳</span>
          </button>

          <button
            onClick={handleRejectAll}
            className="px-2 py-1 text-xs font-medium rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 flex items-center gap-1 transition-colors"
            title="一键将所有模块还原为原稿"
          >
            <RotateCcw className="w-3.5 h-3.5 text-slate-500" />
            <span>全还原</span>
          </button>
        </div>
      </div>

      {/* 实时操作反馈轻提示 Toast */}
      {actionToast && (
        <div className="px-3.5 py-2 bg-indigo-600 text-white text-xs font-medium rounded-xl shadow-sm flex items-center justify-between animate-in fade-in shrink-0">
          <span>{actionToast}</span>
          <button onClick={() => setActionToast(null)} className="text-indigo-200 hover:text-white text-[11px] ml-2">
            关闭
          </button>
        </div>
      )}

      {/* 保存定稿弹窗 */}
      {showSaveDialog && (
        <div className="p-3 bg-indigo-50/70 border border-indigo-200 rounded-xl space-y-2 animate-in fade-in shrink-0">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-900">💾 保存当前简历为正式定稿</span>
            <button onClick={() => setShowSaveDialog(false)} className="text-slate-400 hover:text-slate-600 text-xs">
              取消
            </button>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={saveTitleInput}
              onChange={e => setSaveTitleInput(e.target.value)}
              placeholder="请输入定稿名称（如：前端开发_定稿）"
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

      {/* 2. 分模块线性步骤导航条 (Stepper Pills) + 合并模块入口 */}
      {blocks.length > 0 && (
        <div className="flex items-center justify-between gap-2 overflow-x-auto pb-1 shrink-0">
          <div className="flex items-center gap-1.5 overflow-x-auto flex-1 min-w-0">
            {blocks.map((b, idx) => {
              const isCurrent = idx === currentIndex;
              const isAcc = b.status === 'accepted' || b.status === 'modified';
              const isRej = b.status === 'rejected';
              const isSelected = selectedBlockIds.includes(b.id);

              return (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => {
                    if (isMergeMode) {
                      handleToggleSelectBlock(b.id);
                    } else {
                      setCurrentIndex(idx);
                      setIsRefining(false);
                      setShowDiffInEdit(false);
                      setAllCompletedBanner(false);
                    }
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs whitespace-nowrap flex items-center gap-1.5 border transition-all shrink-0 cursor-pointer ${
                    isMergeMode
                      ? isSelected
                        ? 'bg-indigo-600 text-white border-indigo-600 font-bold shadow-xs'
                        : 'bg-indigo-50/60 text-indigo-900 border-indigo-200 hover:bg-indigo-100 font-medium'
                      : isCurrent
                      ? 'bg-indigo-600 text-white border-indigo-600 font-bold shadow-xs'
                      : isAcc
                      ? 'bg-emerald-50/70 text-emerald-800 border-emerald-200 hover:bg-emerald-100/70 font-medium'
                      : isRej
                      ? 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200/70'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {isMergeMode ? (
                    isSelected ? (
                      <CheckSquare className="w-3.5 h-3.5 text-white" />
                    ) : (
                      <Square className="w-3.5 h-3.5 text-indigo-400" />
                    )
                  ) : (
                    <span
                      className={`text-[10px] font-mono px-1 rounded ${
                        isCurrent
                          ? 'bg-white/20 text-white'
                          : isAcc
                          ? 'bg-emerald-200/70 text-emerald-900'
                          : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      0{idx + 1}
                    </span>
                  )}
                  <span>{b.title}</span>
                  {!isMergeMode && isAcc && !isCurrent && <Check className="w-3 h-3 text-emerald-600 shrink-0" />}
                  {!isMergeMode && isRej && !isCurrent && <RotateCcw className="w-3 h-3 text-slate-400 shrink-0" />}
                </button>
              );
            })}
          </div>

          {/* 模块合并操作入口 */}
          {blocks.length >= 2 && (
            isMergeMode ? (
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    if (selectedBlockIds.length < 2) {
                      alert('请至少勾选 2 个需要合并的模块！');
                      return;
                    }
                    setShowMergeModal(true);
                  }}
                  className={`h-8 px-2.5 rounded-lg text-xs font-bold flex items-center gap-1 transition-all cursor-pointer whitespace-nowrap ${
                    selectedBlockIds.length >= 2
                      ? 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs animate-pulse'
                      : 'bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed'
                  }`}
                  title={selectedBlockIds.length >= 2 ? '开始合并选中的模块' : '请勾选至少 2 个模块'}
                >
                  <Merge className="w-3.5 h-3.5" />
                  <span>合并选中 ({selectedBlockIds.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsMergeMode(false);
                    setSelectedBlockIds([]);
                  }}
                  className="h-8 px-2 rounded-lg text-xs text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors"
                >
                  退出
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setIsMergeMode(true);
                  setSelectedBlockIds([]);
                  triggerToast('💡 已开启模块多选模式，请点击勾选 2 个或多个模块进行合并');
                }}
                className="h-8 px-2.5 rounded-lg text-xs font-semibold bg-white hover:bg-slate-50 text-indigo-600 border border-indigo-200 flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shadow-2xs shrink-0"
                title="选择多个模块合并为一个综合模块（针对旧经历向新岗位迭代）"
              >
                <Merge className="w-3.5 h-3.5 text-indigo-600" />
                <span>合并模块</span>
              </button>
            )
          )}
        </div>
      )}

      {/* 全部审阅完成横幅 */}
      {allCompletedBanner && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center justify-between gap-3 animate-in fade-in shrink-0">
          <div className="space-y-0.5">
            <div className="text-xs font-bold text-emerald-900">
              🎉 全部 {blocks.length} 个简历模块已逐一审阅完毕！
            </div>
            <div className="text-[11px] text-emerald-700">
              您可点击上方「保存定稿」归档，或直接在右侧预览画布导出 Word / 打印 PDF。
            </div>
          </div>
          <button
            onClick={() => setAllCompletedBanner(false)}
            className="text-xs font-semibold text-emerald-700 hover:text-emerald-900 shrink-0"
          >
            知道啦
          </button>
        </div>
      )}

      {/* 3. 核心：单模块聚焦审阅工作卡 (Single Module Focus Card) */}
      {blocks.length === 0 || !activeBlock ? (
        <div className="bg-slate-50/50 p-8 rounded-xl border border-dashed border-slate-300 text-center space-y-3 flex-1 flex flex-col items-center justify-center">
          <p className="text-sm font-bold text-slate-800">暂无修改建议模块数据</p>
          <p className="text-xs text-slate-500 leading-relaxed max-w-md mx-auto">
            请点击下方按钮返回上一步重新生成简历修改方案。
          </p>
          <button
            onClick={onBackToDiagnosis}
            className="px-4 py-2 bg-indigo-600 text-white rounded-xl text-xs font-bold hover:bg-indigo-700 transition-colors shadow-sm"
          >
            ← 返回匹配分析报告
          </button>
        </div>
      ) : (
        <div className="flex-1 min-h-0 flex flex-col bg-white rounded-xl border border-slate-200/90 shadow-2xs overflow-hidden">
          {/* 当前模块卡片头部 */}
          <div className="px-4 py-2.5 bg-slate-50/80 border-b border-slate-100 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <span className="px-2 py-0.5 text-[11px] font-mono font-bold bg-indigo-600 text-white rounded-md shrink-0">
                模块 0{currentIndex + 1} / 0{blocks.length}
              </span>
              <h3 className="font-bold text-sm text-slate-900 truncate">{activeBlock.title}</h3>
              {activeBlock.status === 'rejected' ? (
                <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-slate-200/80 text-slate-700 shrink-0">
                  当前使用：原始底稿
                </span>
              ) : activeBlock.status === 'modified' ? (
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 shrink-0">
                  ✏️ 已手动/对话微调
                </span>
              ) : (
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0">
                  ✓ 当前使用：修改建议稿
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setShowOriginalCompare(!showOriginalCompare)}
                className={`px-2.5 py-1 text-xs font-medium rounded-lg border flex items-center gap-1 transition-colors cursor-pointer ${
                  showOriginalCompare
                    ? 'bg-slate-800 text-white border-slate-800'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <FileText className="w-3 h-3" />
                <span>{showOriginalCompare ? '收起原稿' : '对照原稿'}</span>
              </button>

              <button
                type="button"
                onClick={handleToggleRefining}
                className={`px-2.5 py-1 text-xs font-semibold rounded-lg border flex items-center gap-1 transition-colors cursor-pointer ${
                  isRefining
                    ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                    : 'bg-white text-indigo-700 border-indigo-200 hover:bg-indigo-50'
                }`}
              >
                {isRefining ? <Check className="w-3 h-3" /> : <Edit3 className="w-3 h-3" />}
                <span>{isRefining ? '完成微调' : '局部微调'}</span>
              </button>
            </div>
          </div>

          {/* 当前模块正文单滚动区 */}
          <div className="flex-1 min-h-0 overflow-y-auto p-3.5 space-y-2.5">
            {/* 修改说明 */}
            <div className="text-xs text-slate-700 bg-indigo-50/50 p-2.5 rounded-xl border border-indigo-100 leading-relaxed">
              <span className="font-bold text-indigo-950">💡 修改说明：</span>
              {activeBlock.change_rationale}
            </div>

            {/* 原稿折叠对照区 */}
            {showOriginalCompare && (
              <div className="p-3 rounded-xl bg-slate-100/80 border border-slate-200/80 text-xs space-y-1.5 animate-in fade-in">
                <div className="text-[11px] font-bold text-slate-500 flex items-center justify-between">
                  <span>📋 原始简历对应段落：</span>
                  {activeBlock.status !== 'rejected' && (
                    <button
                      onClick={() => handleToggleCurrentStatus('rejected')}
                      className="text-indigo-600 hover:underline font-semibold"
                    >
                      切换使用此原稿
                    </button>
                  )}
                </div>
                <div className="text-slate-600 leading-relaxed whitespace-pre-wrap font-sans">
                  {activeBlock.original_text || '（原简历无直接对应段落，此模块为根据整体经历提炼补充）'}
                </div>
              </div>
            )}

            {/* A. 正文展示 / 同步手动编辑区 */}
            <div
              className={`p-3.5 rounded-xl border text-xs space-y-2 transition-colors ${
                isRefining && !showDiffInEdit
                  ? 'bg-white border-indigo-300 shadow-2xs'
                  : 'bg-slate-50/40 border-slate-200/90'
              }`}
            >
              <div className="text-[11px] font-bold text-slate-500 flex flex-wrap items-center justify-between gap-2">
                {isRefining && !showDiffInEdit ? (
                  <span className="flex items-center gap-1.5 text-indigo-700">
                    <Edit3 className="w-3.5 h-3.5 text-indigo-600" />
                    <span>✏️ 手动编辑实时同步至右侧预览</span>
                  </span>
                ) : (
                  <span className="flex items-center gap-1 text-slate-700">
                    <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                    <span>{isRefining ? '✨ 当前修改高亮预览：' : '修改建议稿：'}</span>
                  </span>
                )}

                <div className="flex items-center gap-2">
                  {isRefining && (
                    <>
                      <button
                        type="button"
                        onClick={() => setShowDiffInEdit(!showDiffInEdit)}
                        className="px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold transition-colors cursor-pointer"
                      >
                        {showDiffInEdit ? '继续编辑' : '查看高亮'}
                      </button>

                      {preEditSnapshots[activeBlock.id] !== undefined &&
                        preEditSnapshots[activeBlock.id] !== activeEffectiveText && (
                          <button
                            type="button"
                            onClick={handleRestorePreEdit}
                            className="px-2 py-0.5 rounded bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 font-semibold transition-colors cursor-pointer"
                          >
                            恢复微调前
                          </button>
                        )}
                    </>
                  )}

                  {!isRefining && activeBlock.status === 'rejected' && (
                    <button
                      onClick={() => handleToggleCurrentStatus('accepted')}
                      className="text-indigo-600 hover:underline font-semibold cursor-pointer"
                    >
                      切换采纳此修改稿
                    </button>
                  )}
                </div>
              </div>

              {isRefining && !showDiffInEdit ? (
                <StructuredBlockEditor
                  block={activeBlock}
                  value={activeEffectiveText}
                  onChange={handleManualTextChange}
                  compact={true}
                />
              ) : (
                <div className="text-xs sm:text-sm leading-relaxed">
                  <DiffViewer
                    originalText={activeBlock.original_text}
                    refactoredText={activeBlock.refactored_text}
                    showDiffHighlight={showHighlight}
                  />
                </div>
              )}
            </div>

            {/* B. 局部微调 AI 对话改造区（与上方手动编辑框实时双向联动） */}
            {isRefining && (
              <div className="p-3 bg-indigo-50/50 border border-indigo-200/90 rounded-xl space-y-2.5 animate-in fade-in">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-[11px] font-bold text-indigo-950 flex items-center gap-1.5">
                    <MessageSquare className="w-3.5 h-3.5 text-indigo-600" />
                    <span>AI 对话持续改造（基于上方编辑框最新内容）</span>
                  </div>
                  {currentChats.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setRefineChatsByBlock(prev => ({
                          ...prev,
                          [activeBlock.id]: [],
                        }))
                      }
                      className="text-[11px] text-slate-400 hover:text-slate-600"
                    >
                      清空对话
                    </button>
                  )}
                </div>

                {/* 对话历史流 */}
                {currentChats.length > 0 && (
                  <div className="max-h-32 overflow-y-auto space-y-2 pr-1">
                    {currentChats.map(msg => (
                      <div
                        key={msg.id}
                        className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                      >
                        <div
                          className={`max-w-[92%] px-3 py-1.5 rounded-xl text-[11px] leading-relaxed flex items-center gap-2 ${
                            msg.role === 'user'
                              ? 'bg-indigo-600 text-white font-medium'
                              : 'bg-white border border-indigo-100 text-slate-700 shadow-2xs'
                          }`}
                        >
                          <span className="flex-1">{msg.content}</span>
                          {msg.role === 'assistant' && msg.previousText !== undefined && (
                            <button
                              type="button"
                              disabled={refiningLoading}
                              onClick={() =>
                                handleRevertAiChange(activeBlock.id, msg.id, msg.previousText!)
                              }
                              className="px-1.5 py-0.5 rounded bg-slate-100 hover:bg-amber-100 text-slate-600 hover:text-amber-800 text-[10px] font-semibold flex items-center gap-0.5 shrink-0 cursor-pointer disabled:opacity-40"
                              title="撤回此轮 AI 修改，恢复上一版文本"
                            >
                              <Undo2 className="w-2.5 h-2.5" />
                              <span>撤回本次</span>
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                    <div ref={chatBottomRef} />
                  </div>
                )}

                {/* 4个一键快捷指令胶囊（随时保持可见，支持连续一键微调） */}
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_REFINE_PROMPTS.map(prompt => (
                    <button
                      key={prompt.label}
                      type="button"
                      disabled={refiningLoading}
                      onClick={() => handleExecuteRefine(activeBlock, prompt.instruction, prompt.label)}
                      className="px-2.5 py-1 rounded-lg bg-white hover:bg-indigo-100/70 text-indigo-700 border border-indigo-200/80 text-[11px] font-medium transition-colors cursor-pointer disabled:opacity-50"
                    >
                      + {prompt.label}
                    </button>
                  ))}
                </div>

                {/* 对话指令输入栏 */}
                <div className="flex items-end gap-2">
                  <textarea
                    rows={2}
                    value={instruction}
                    onChange={e => setInstruction(e.target.value)}
                    onKeyDown={e => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        handleExecuteRefine(activeBlock);
                      }
                    }}
                    placeholder="输入改造指令（Enter 发送，Shift+Enter 换行），例如：'把第一点改写得更有架构感，突出性能优化指标'..."
                    className="flex-1 text-xs px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:border-indigo-600 bg-white text-slate-800 resize-none leading-relaxed"
                    disabled={refiningLoading}
                  />
                  <button
                    type="button"
                    onClick={() => handleExecuteRefine(activeBlock)}
                    disabled={refiningLoading || !instruction.trim()}
                    className="px-3.5 py-2 h-9 rounded-lg text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 flex items-center gap-1.5 shrink-0 shadow-sm cursor-pointer"
                  >
                    {refiningLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                    <span>发送改造</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* 当前模块底部：线性推进动作条 */}
          <div className="px-4 py-3 bg-slate-50 border-t border-slate-200/80 flex items-center justify-between gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                if (currentIndex > 0) {
                  setCurrentIndex(currentIndex - 1);
                  setIsRefining(false);
                  setShowDiffInEdit(false);
                }
              }}
              disabled={currentIndex === 0}
              className="px-3 py-2 rounded-lg text-xs font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-200/60 disabled:opacity-35 disabled:cursor-not-allowed flex items-center gap-1 transition-colors border border-slate-200 bg-white"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>上一模块</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleRejectAndNext}
                className="px-3 py-2 rounded-lg text-xs font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-200/70 border border-slate-200 bg-white flex items-center gap-1 transition-colors cursor-pointer"
                title="此模块不使用修改稿，保留原简历内容并进入下一模块"
              >
                <RotateCcw className="w-3.5 h-3.5 text-slate-500" />
                <span>保留原稿{currentIndex < blocks.length - 1 ? '并下一步' : ''}</span>
              </button>

              <button
                type="button"
                onClick={handleAcceptAndNext}
                className="px-4 py-2 rounded-lg text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 shadow-sm shadow-indigo-100 flex items-center gap-1.5 transition-all active:scale-95 cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                <span>
                  {currentIndex < blocks.length - 1
                    ? `采纳并下一模块 (${currentIndex + 2}/${blocks.length})`
                    : '采纳并完成全部审阅'}
                </span>
                {currentIndex < blocks.length - 1 && <ArrowRight className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 底部返回匹配分析 */}
      <button
        onClick={onBackToDiagnosis}
        className="w-full py-1.5 text-xs font-semibold text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition-colors border border-slate-200 shrink-0"
      >
        ← 返回匹配分析报告
      </button>

      {/* 模块合并与迭代提炼弹窗 */}
      <MergeBlocksModal
        isOpen={showMergeModal}
        onClose={() => setShowMergeModal(false)}
        selectedBlocks={blocks.filter(b => selectedBlockIds.includes(b.id))}
        targetTitle={targetTitle}
        providerConfig={providerConfig}
        desensitizeEnabled={desensitizeEnabled}
        onConfirmMerge={handleConfirmMerge}
      />
    </div>
  );
};
