import React, { useState, useRef, useEffect } from 'react';
import {
  Upload,
  Shield,
  ClipboardList,
  FilePlus2,
  ArrowRight,
  ArrowLeft,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Save,
  BookmarkCheck,
  Loader2,
  RotateCcw,
  Sparkles,
  Send,
  Undo2,
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Download,
  Merge,
  CheckSquare,
  Square,
} from 'lucide-react';
import { BlockType, ProviderConfig, ResumeBlock } from '../types';
import { parseResumeFile, refineBlock, RefineChatMessage, isConfigValid } from '../lib/api';
import { desensitizeResume } from '../lib/desensitize';
import { createDefaultBlankBlocks, parseRawResumeToBlocks } from '../lib/resumeParser';
import { ResumeTemplateId } from '../lib/resumeTemplates';
import { ResumeFormModal, FormResumePayload } from '../components/ResumeFormModal';
import { MergeBlocksModal } from '../components/MergeBlocksModal';
import { StructuredBlockEditor } from '../components/StructuredBlockEditor';

interface RefineChatItem {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  previousText?: string;
}

interface DirectResumeEditorProps {
  sessionId: string;
  targetTitle: string;
  setTargetTitle: (title: string) => void;
  blocks: ResumeBlock[];
  setBlocks: React.Dispatch<React.SetStateAction<ResumeBlock[]>>;
  activeBlockIndex: number;
  setActiveBlockIndex: (idx: number) => void;
  providerConfig: ProviderConfig;
  onOpenSettings: () => void;
  isSaved: boolean;
  versionName: string;
  onSaveFinalized: (customName?: string) => Promise<void>;
  onMarkUnsaved: () => void;
  hasMatchResume: boolean;
  onImportFromMatch: () => void;
  onResetEditor: () => void;
  templateId?: ResumeTemplateId;
  onTemplateChange?: (id: ResumeTemplateId) => void;
  desensitizeEnabled?: boolean;
  onToggleDesensitize?: (enabled: boolean) => void;
}

const ADD_BLOCK_OPTIONS: Array<{ type: BlockType; label: string; defaultTitle: string; template: string }> = [
  {
    type: 'summary',
    label: '个人优势',
    defaultTitle: '个人优势',
    template: '',
  },
  {
    type: 'skills',
    label: '核心技能',
    defaultTitle: '核心技能',
    template: '',
  },
  {
    type: 'work',
    label: '工作经历',
    defaultTitle: '工作经历',
    template: '',
  },
  {
    type: 'project',
    label: '项目经历',
    defaultTitle: '项目经历',
    template: '',
  },
  {
    type: 'education',
    label: '教育背景',
    defaultTitle: '教育背景',
    template: '',
  },
  {
    type: 'other',
    label: '自定义模块',
    defaultTitle: '自定义标题',
    template: '',
  },
];

const GENERAL_POLISH_PROMPTS: Array<{ label: string; instruction: string }> = [
  {
    label: '精简字数更干练',
    instruction:
      '请精简冗余措辞、压缩篇幅，保留核心技术栈、关键动作与真实价值表达，语言更干练利落。',
  },
  {
    label: '强化成果与价值表达',
    instruction:
      '请基于原文事实进一步突出核心价值、交付结果与工程可靠性影响，禁止凭空编造虚假百分比或不存在的业务数据；如缺少精确数字可用业务范围或稳定性收益体现。',
  },
  {
    label: '专业化润色措辞',
    instruction:
      '请升级平淡动词与口语化表达，改用更地道专业的技术或职场简历措辞，完整保留原有真实细节。',
  },
  {
    label: '梳理背景与行动逻辑',
    instruction:
      '请按「业务场景/难点 -> 核心技术动作 -> 实际结果或价值」的自然脉络重组润色每条要点，使用具体技术/业务模块短标签或强动词开头；严禁在正文或标题中出现 S、T、A、R、S（背景）、Situation、Task、Action、Result 等方法论标签。',
  },
];

export const DirectResumeEditor: React.FC<DirectResumeEditorProps> = ({
  sessionId,
  targetTitle,
  setTargetTitle,
  blocks,
  setBlocks,
  activeBlockIndex,
  setActiveBlockIndex,
  providerConfig,
  onOpenSettings,
  isSaved,
  versionName,
  onSaveFinalized,
  onMarkUnsaved,
  hasMatchResume,
  onImportFromMatch,
  onResetEditor,
  templateId = 'geek-markdown',
  onTemplateChange,
  desensitizeEnabled: externalDesensitize,
  onToggleDesensitize,
}) => {
  // 起步导入状态
  const [pasteText, setPasteText] = useState<string>('');
  const [internalDesensitize, setInternalDesensitize] = useState<boolean>(true);
  const desensitizeEnabled = externalDesensitize ?? internalDesensitize;
  const setDesensitizeEnabled = (enabled: boolean) => {
    setInternalDesensitize(enabled);
    onToggleDesensitize?.(enabled);
  };
  const [uploading, setUploading] = useState<boolean>(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isFormModalOpen, setIsFormModalOpen] = useState<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // 编辑区状态
  const [showAddMenu, setShowAddMenu] = useState<boolean>(false);
  const [showSaveDialog, setShowSaveDialog] = useState<boolean>(false);
  const [saveTitleInput, setSaveTitleInput] = useState<string>(versionName || `${targetTitle || '个人简历'}_定稿`);
  const [savingLoading, setSavingLoading] = useState<boolean>(false);
  const [actionToast, setActionToast] = useState<string | null>(null);

  // 可选 AI 对话润色状态（默认折叠，不干扰纯手动修改）
  const [isAiOpen, setIsAiOpen] = useState<boolean>(false);
  const [aiInstruction, setAiInstruction] = useState<string>('');
  const [aiLoading, setAiLoading] = useState<boolean>(false);
  const [chatsByBlock, setChatsByBlock] = useState<Record<string, RefineChatItem[]>>({});
  const chatBottomRef = useRef<HTMLDivElement | null>(null);
  const moduleTitleInputRef = useRef<HTMLInputElement | null>(null);
  const navPillRefs = useRef<Record<number, HTMLButtonElement | null>>({});

  // 模块多选合并与迭代管理
  const [isMergeMode, setIsMergeMode] = useState<boolean>(false);
  const [selectedBlockIds, setSelectedBlockIds] = useState<string[]>([]);
  const [showMergeModal, setShowMergeModal] = useState<boolean>(false);

  useEffect(() => {
    if (blocks.length > 0 && activeBlockIndex >= blocks.length) {
      setActiveBlockIndex(Math.max(0, blocks.length - 1));
    }
  }, [blocks.length, activeBlockIndex, setActiveBlockIndex]);

  // 当前激活模块变化（新增/切换/历史载入）时，自动将对应导航胶囊平滑滚动到可视区内
  useEffect(() => {
    const pill = navPillRefs.current[activeBlockIndex];
    if (pill) {
      pill.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
    }
  }, [activeBlockIndex, blocks.length]);

  const triggerToast = (msg: string) => {
    setActionToast(msg);
    setTimeout(() => {
      setActionToast(prev => (prev === msg ? null : prev));
    }, 2400);
  };

  // 将原始文本解析并进入双栏编辑（底层始终保留真实原稿，右侧预览与导出随脱敏开关实时切换）
  const applyRawTextToEditor = (rawText: string) => {
    const { detectedTitle, blocks: parsedBlocks } = parseRawResumeToBlocks(rawText);
    if (parsedBlocks.length === 0) {
      alert('未能从内容中解析出有效段落，请检查文本后重试');
      return;
    }
    if (!targetTitle.trim() || targetTitle === '个人简历' || targetTitle === '个人求职简历' || detectedTitle !== '个人简历') {
      setTargetTitle(detectedTitle);
    }
    setBlocks(parsedBlocks);
    setActiveBlockIndex(0);
    setUploadError(null);
    onMarkUnsaved();
    triggerToast(`✓ 已智能拆分为 ${parsedBlocks.length} 个可编辑模块`);
  };

  // 1. 上传本地文件直接进编辑
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setUploadError(null);
    try {
      const res = await parseResumeFile(file);
      if (res.success && res.text) {
        applyRawTextToEditor(res.text);
      } else {
        setUploadError(res.message || '文件解析失败，请尝试复制粘贴文本');
      }
    } catch (err: any) {
      setUploadError(err.message || '解析服务异常');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  // 2. 零基础空白骨架开写
  const handleStartFromBlankTemplate = () => {
    const blankBlocks = createDefaultBlankBlocks();
    if (!targetTitle.trim()) {
      setTargetTitle('个人求职简历');
    }
    setBlocks(blankBlocks);
    setActiveBlockIndex(0);
    onMarkUnsaved();
  };

  // 3. 粘贴纯文本分块进入编辑
  const handleParsePasted = () => {
    if (pasteText.trim().length < 10) {
      alert('请先粘贴至少 10 个字的简历文本');
      return;
    }
    applyRawTextToEditor(pasteText);
  };

  // 4. 表单向导生成后直接带着所选风格与真实结构块进入编辑（支持实时无损切换脱敏）
  const handleFormApply = (generatedText: string, payload?: FormResumePayload) => {
    if (payload && payload.blocks.length > 0) {
      onTemplateChange?.(payload.templateId);
      setTargetTitle(payload.targetTitle || '个人求职简历');
      setBlocks(payload.blocks);
      setActiveBlockIndex(0);
      setUploadError(null);
      onMarkUnsaved();
      triggerToast(`✓ 已按所选风格生成 ${payload.blocks.length} 个结构化模块`);
      return;
    }
    applyRawTextToEditor(generatedText);
  };

  // 重新导入（清空当前模块返回起步页）
  const handleResetToImport = () => {
    if (!window.confirm('确定清空当前编辑器内容并返回导入界面吗？（未保存定稿的修改将丢失）')) {
      return;
    }
    onResetEditor();
    setChatsByBlock({});
    setShowSaveDialog(false);
    setIsAiOpen(false);
    setUploadError(null);
  };

  // 更新当前模块标题或内容
  const activeBlock = blocks[activeBlockIndex];
  const currentChats = activeBlock ? chatsByBlock[activeBlock.id] || [] : [];

  useEffect(() => {
    if (isAiOpen && currentChats.length > 0) {
      chatBottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [currentChats.length, isAiOpen]);

  const handleUpdateTitle = (newTitle: string) => {
    setBlocks(prev =>
      prev.map((b, idx) => (idx === activeBlockIndex ? { ...b, title: newTitle } : b))
    );
    onMarkUnsaved();
  };

  const handleUpdateContent = (newContent: string) => {
    setBlocks(prev =>
      prev.map((b, idx) =>
        idx === activeBlockIndex
          ? {
              ...b,
              refactored_text: newContent,
              status: 'modified',
            }
          : b
      )
    );
    onMarkUnsaved();
  };

  // 移动模块顺序
  const handleMoveBlock = (direction: -1 | 1) => {
    const targetIdx = activeBlockIndex + direction;
    if (targetIdx < 0 || targetIdx >= blocks.length) return;
    const next = [...blocks];
    const [moved] = next.splice(activeBlockIndex, 1);
    next.splice(targetIdx, 0, moved);
    setBlocks(next);
    setActiveBlockIndex(targetIdx);
    onMarkUnsaved();
  };

  // 删除当前模块
  const handleDeleteBlock = () => {
    if (!activeBlock) return;
    if (blocks.length <= 1) {
      if (!window.confirm('删除最后一个模块将返回起步导入页面，确定删除吗？')) return;
      onResetEditor();
      setChatsByBlock({});
      setShowSaveDialog(false);
      setIsAiOpen(false);
      setUploadError(null);
      return;
    }
    if (!window.confirm(`确定删除「${activeBlock.title}」模块吗？`)) return;
    const next = blocks.filter((_, idx) => idx !== activeBlockIndex);
    setBlocks(next);
    setActiveBlockIndex(Math.min(activeBlockIndex, next.length - 1));
    onMarkUnsaved();
  };

  // 新增模块
  const handleAddBlock = (opt: (typeof ADD_BLOCK_OPTIONS)[number]) => {
    const countOfType = blocks.filter(b => b.type === opt.type).length;
    const suffix = countOfType > 0 ? ` ${countOfType + 1}` : '';
    const newBlock: ResumeBlock = {
      id: `block_${Date.now()}_${opt.type}`,
      type: opt.type,
      title: `${opt.defaultTitle}${suffix}`,
      original_text: opt.template,
      refactored_text: opt.template,
      change_rationale: '',
      status: 'accepted',
    };
    const next = [...blocks, newBlock];
    setBlocks(next);
    setActiveBlockIndex(next.length - 1);
    setShowAddMenu(false);
    onMarkUnsaved();
    triggerToast(`✓ 已新增模块「${newBlock.title}」`);
    if (opt.type === 'other') {
      requestAnimationFrame(() => {
        moduleTitleInputRef.current?.focus();
        moduleTitleInputRef.current?.select();
      });
    }
  };

  // 切换模块勾选状态 (用于批量合并)
  const handleToggleSelectBlock = (id: string) => {
    setSelectedBlockIds(prev =>
      prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
    );
  };

  // 完成模块合并替换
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
    setActiveBlockIndex(insertAt);
    setSelectedBlockIds([]);
    setIsMergeMode(false);
    onMarkUnsaved();
    triggerToast(`✨ 已成功将 ${sourceBlockIds.length} 个模块合并为「${mergedBlock.title}」！`);
  };

  // 保存定稿
  const handleTriggerSave = async () => {
    setSavingLoading(true);
    try {
      await onSaveFinalized(saveTitleInput.trim() || `${targetTitle || '个人简历'}_定稿`);
      setShowSaveDialog(false);
    } finally {
      setSavingLoading(false);
    }
  };

  // 可选 AI 对话润色本段
  const handleExecuteAiPolish = async (
    block: ResumeBlock,
    overrideInstruction?: string,
    displayLabel?: string
  ) => {
    const finalInstruction = (overrideInstruction ?? aiInstruction).trim();
    if (!finalInstruction || aiLoading) return;
    const shownLabel = (displayLabel ?? finalInstruction).trim();

    const check = isConfigValid(providerConfig);
    if (!check.valid) {
      alert(`${check.message}，配置完成后方可发起 AI 润色（纯手动修改无需 Key）。`);
      onOpenSettings();
      return;
    }

    const currentText = block.refactored_text ?? block.original_text;
    const prevChats = chatsByBlock[block.id] || [];
    const apiHistory: RefineChatMessage[] = prevChats.map(c => ({
      role: c.role,
      content: c.content,
    }));

    const userMsg: RefineChatItem = {
      id: `eu_${Date.now()}`,
      role: 'user',
      content: shownLabel,
    };
    setChatsByBlock(prev => ({
      ...prev,
      [block.id]: [...(prev[block.id] || []), userMsg],
    }));
    if (!overrideInstruction) setAiInstruction('');
    setAiLoading(true);

    try {
      const isProfileHeader =
        activeBlockIndex === 0 &&
        block.type === 'summary' &&
        /^(?:基本信息|基本信息与个人优势|个人基本信息|基本情况)$/.test(block.title.trim());
      const payloadText = desensitizeEnabled
        ? desensitizeResume(currentText, { includeHeaderName: isProfileHeader })
        : currentText;

      const res = await refineBlock(
        sessionId || 'direct_editor',
        block.id,
        block.type,
        block.title,
        payloadText,
        finalInstruction,
        providerConfig,
        apiHistory
      );

      if (res.success && res.refined_text) {
        const assistantMsg: RefineChatItem = {
          id: `ea_${Date.now()}`,
          role: 'assistant',
          content: `✨ 已按「${shownLabel}」完成润色，并同步更新至编辑框与右侧预览。`,
          previousText: currentText,
        };
        setChatsByBlock(prev => ({
          ...prev,
          [block.id]: [...(prev[block.id] || []), assistantMsg],
        }));
        setBlocks(prev =>
          prev.map(b =>
            b.id === block.id
              ? { ...b, refactored_text: res.refined_text!, status: 'modified' }
              : b
          )
        );
        onMarkUnsaved();
      } else {
        setChatsByBlock(prev => ({
          ...prev,
          [block.id]: [
            ...(prev[block.id] || []),
            { id: `ee_${Date.now()}`, role: 'assistant', content: `润色失败：${res.message || '请重试'}` },
          ],
        }));
        if (
          res.error_code === 'AUTH_FAILED' ||
          res.error_code === 'API_KEY_MISSING' ||
          res.error_code === 'BASE_URL_INVALID' ||
          res.error_code === 'MODEL_NOT_FOUND'
        ) {
          setTimeout(() => onOpenSettings(), 600);
        }
      }
    } catch (err: any) {
      setChatsByBlock(prev => ({
        ...prev,
        [block.id]: [
          ...(prev[block.id] || []),
          { id: `ee_${Date.now()}`, role: 'assistant', content: `请求异常：${err.message || '网络错误'}` },
        ],
      }));
    } finally {
      setAiLoading(false);
    }
  };

  const handleRevertAiPolish = (blockId: string, assistantMsgId: string, previousText: string) => {
    if (aiLoading) return;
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
    setChatsByBlock(prev => {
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
    onMarkUnsaved();
    triggerToast('↩ 已撤回本次 AI 润色，恢复润色前文本');
  };

  // ============ 视图 A：未加载模块时的极速导入/新建界面 ============
  if (blocks.length === 0) {
    return (
      <div className="flex flex-col h-full w-full gap-3.5 overflow-y-auto pr-1">
        {/* 头部说明 */}
        <div className="bg-slate-50/90 p-3.5 rounded-xl border border-slate-200/90 space-y-1 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-slate-900">导入或新建简历</h2>
            <label className="flex items-center gap-1.5 text-[11px] text-slate-600 bg-white px-2.5 py-1 rounded-lg border border-slate-200 cursor-pointer">
              <Shield className={`w-3.5 h-3.5 ${desensitizeEnabled ? 'text-indigo-600' : 'text-slate-400'}`} />
              <span>实时隐私脱敏</span>
              <input
                type="checkbox"
                checked={desensitizeEnabled}
                onChange={e => setDesensitizeEnabled(e.target.checked)}
                className="w-3.5 h-3.5 rounded text-indigo-600"
              />
            </label>
          </div>
          <p className="text-xs text-slate-500">
            无需岗位 JD、无需分析等待，直接上传或填写即可分模块修改排版并导出 PDF / Word。
          </p>
        </div>

        {/* 若在「岗位匹配」中已有简历内容，提示快捷导入 */}
        {hasMatchResume && (
          <div className="p-3 rounded-xl bg-indigo-50/70 border border-indigo-200 flex items-center justify-between gap-2 shrink-0">
            <span className="text-xs font-medium text-indigo-900">
              检测到「岗位匹配」中已有简历内容
            </span>
            <button
              type="button"
              onClick={onImportFromMatch}
              className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 shrink-0 cursor-pointer shadow-2xs"
            >
              <Download className="w-3.5 h-3.5" />
              <span>导入当前简历</span>
            </button>
          </div>
        )}

        {/* 三大卡片入口 */}
        <input
          type="file"
          ref={fileInputRef}
          onChange={handleFileUpload}
          accept=".pdf,.docx,.doc,.txt,.md"
          className="hidden"
        />

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 shrink-0">
          {/* 1. 上传本地文件 */}
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
            className="p-3.5 rounded-xl border border-slate-200 bg-white hover:bg-indigo-50/40 hover:border-indigo-300 text-left flex flex-col justify-between gap-2 transition-all cursor-pointer shadow-2xs group"
          >
            <div className="w-8 h-8 rounded-lg bg-indigo-50 group-hover:bg-indigo-100 flex items-center justify-center text-indigo-600">
              {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
            </div>
            <div>
              <div className="text-xs font-bold text-slate-900">上传简历文件</div>
              <div className="text-[11px] text-slate-400 mt-0.5">.pdf / .docx / .txt</div>
            </div>
          </button>

          {/* 2. 零基础表单向导 */}
          <button
            type="button"
            onClick={() => setIsFormModalOpen(true)}
            className="p-3.5 rounded-xl border border-slate-200 bg-white hover:bg-indigo-50/40 hover:border-indigo-300 text-left flex flex-col justify-between gap-2 transition-all cursor-pointer shadow-2xs group"
          >
            <div className="w-8 h-8 rounded-lg bg-indigo-50 group-hover:bg-indigo-100 flex items-center justify-center text-indigo-600">
              <ClipboardList className="w-4 h-4" />
            </div>
            <div>
              <div className="text-xs font-bold text-slate-900">基础表单向导</div>
              <div className="text-[11px] text-slate-400 mt-0.5">填表快速生成结构</div>
            </div>
          </button>

          {/* 3. 从标准空白模板起步 */}
          <button
            type="button"
            onClick={handleStartFromBlankTemplate}
            className="p-3.5 rounded-xl border border-indigo-200 bg-indigo-50/40 hover:bg-indigo-100/60 hover:border-indigo-400 text-left flex flex-col justify-between gap-2 transition-all cursor-pointer shadow-2xs group"
          >
            <div className="w-8 h-8 rounded-lg bg-indigo-100 flex items-center justify-center text-indigo-700">
              <FilePlus2 className="w-4 h-4" />
            </div>
            <div>
              <div className="text-xs font-bold text-indigo-950">标准空白骨架</div>
              <div className="text-[11px] text-indigo-600 font-medium mt-0.5">5 模块骨架直接开写</div>
            </div>
          </button>
        </div>

        {uploadError && (
          <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center gap-2 shrink-0">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{uploadError}</span>
          </div>
        )}

        {/* 4. 直接粘贴纯文本分块 */}
        <div className="flex-1 min-h-[220px] flex flex-col bg-white rounded-xl border border-slate-200/90 overflow-hidden shadow-2xs">
          <div className="px-3.5 py-2 bg-slate-50/80 border-b border-slate-100 flex items-center justify-between shrink-0">
            <span className="text-xs font-bold text-slate-800">或直接粘贴现有简历纯文本</span>
            <span className="text-[11px] text-slate-400 font-mono">{pasteText.length} 字</span>
          </div>
          <textarea
            value={pasteText}
            onChange={e => setPasteText(e.target.value)}
            placeholder="在此粘贴您的简历纯文本（含个人优势、技能、工作/项目经历、教育背景等），点击下方按钮即刻智能拆分为可编辑模块..."
            className="flex-1 w-full p-3.5 text-xs sm:text-[13px] resize-none border-none outline-none focus:ring-0 leading-relaxed text-slate-800 placeholder-slate-400"
          />
          <div className="p-3 bg-slate-50 border-t border-slate-100 flex justify-end shrink-0">
            <button
              type="button"
              onClick={handleParsePasted}
              disabled={pasteText.trim().length < 10}
              className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
            >
              <span>解析并进入分模块编辑</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <ResumeFormModal
          isOpen={isFormModalOpen}
          onClose={() => setIsFormModalOpen(false)}
          onApplyResumeText={handleFormApply}
          templateId={templateId}
          onTemplateChange={onTemplateChange}
          desensitizeEnabled={desensitizeEnabled}
          onToggleDesensitize={setDesensitizeEnabled}
        />
      </div>
    );
  }

  // ============ 视图 B：已加载模块的双栏所见即所得编辑器 ============
  return (
    <div className="flex flex-col h-full w-full gap-2.5 overflow-hidden">
      {/* 1. 顶部简历标题 & 保存定稿栏 */}
      <div className="bg-slate-50/90 p-3 rounded-xl border border-slate-200/90 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 flex-1 min-w-[180px]">
          <span className="text-[11px] font-bold text-slate-500 shrink-0">简历抬头</span>
          <input
            type="text"
            value={targetTitle}
            onChange={e => {
              setTargetTitle(e.target.value);
              onMarkUnsaved();
            }}
            placeholder="如：张三 · 前端开发工程师"
            className="flex-1 min-w-[120px] text-xs font-bold text-slate-900 bg-white px-2.5 py-1 rounded-lg border border-slate-200 focus:outline-none focus:border-indigo-500"
          />
          {isSaved ? (
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md shrink-0">
              <BookmarkCheck className="w-3 h-3 text-emerald-600" />
              已定稿
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-md shrink-0">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse"></span>
              未保存
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              setSaveTitleInput(versionName || `${targetTitle || '个人简历'}_定稿`);
              setShowSaveDialog(true);
            }}
            disabled={savingLoading}
            className="px-2.5 py-1 text-xs font-bold rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white flex items-center gap-1 shadow-2xs transition-colors cursor-pointer"
          >
            {savingLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            <span>{isSaved ? '更新定稿' : '保存定稿'}</span>
          </button>

          <button
            type="button"
            onClick={handleResetToImport}
            className="px-2.5 py-1 text-xs font-medium rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 flex items-center gap-1 transition-colors cursor-pointer"
            title="清空当前模块并返回重新导入"
          >
            <RotateCcw className="w-3 h-3" />
            <span>重新导入</span>
          </button>
        </div>
      </div>

      {/* 轻提示 Toast */}
      {actionToast && (
        <div className="px-3.5 py-1.5 bg-indigo-600 text-white text-xs font-medium rounded-xl shadow-sm flex items-center justify-between animate-in fade-in shrink-0">
          <span>{actionToast}</span>
          <button onClick={() => setActionToast(null)} className="text-indigo-200 hover:text-white text-[11px] ml-2">
            关闭
          </button>
        </div>
      )}

      {/* 保存定稿弹窗栏 */}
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
              placeholder="请输入定稿名称（如：我的个人简历_定稿）"
              className="flex-1 text-xs px-3 py-1.5 rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-indigo-600 text-slate-800"
            />
            <button
              onClick={handleTriggerSave}
              disabled={savingLoading}
              className="px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-sm shrink-0 cursor-pointer"
            >
              {savingLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              <span>确认保存</span>
            </button>
          </div>
        </div>
      )}

      {/* 2. 分模块导航条 + 合并/新增模块入口 */}
      <div className="flex items-start gap-2 shrink-0 relative">
        <div className="flex-1 min-w-0 flex items-center gap-1.5 overflow-x-auto pb-1.5 pr-2 border-r border-slate-100">
          {blocks.map((b, idx) => {
            const isCurrent = idx === activeBlockIndex;
            const isSelected = selectedBlockIds.includes(b.id);
            const indexLabel = String(idx + 1).padStart(2, '0');
            return (
              <button
                key={b.id}
                ref={el => {
                  navPillRefs.current[idx] = el;
                }}
                type="button"
                onClick={() => {
                  if (isMergeMode) {
                    handleToggleSelectBlock(b.id);
                  } else {
                    setActiveBlockIndex(idx);
                  }
                }}
                className={`h-8 px-2.5 rounded-lg text-xs whitespace-nowrap flex items-center gap-1.5 border transition-all shrink-0 cursor-pointer ${
                  isMergeMode
                    ? isSelected
                      ? 'bg-indigo-600 text-white border-indigo-600 font-bold shadow-xs'
                      : 'bg-indigo-50/60 text-indigo-900 border-indigo-200 hover:bg-indigo-100 font-medium'
                    : isCurrent
                    ? 'bg-indigo-600 text-white border-indigo-600 font-bold shadow-xs'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50 font-medium'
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
                      isCurrent ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {indexLabel}
                  </span>
                )}
                <span>{b.title}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {/* 合并模块入口 */}
          {blocks.length >= 2 && (
            isMergeMode ? (
              <div className="flex items-center gap-1">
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
                className="h-8 px-2.5 rounded-lg text-xs font-semibold bg-white hover:bg-slate-50 text-indigo-600 border border-indigo-200 flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shadow-2xs"
                title="选择多个模块合并为一个综合模块（针对旧简历向新简历迭代）"
              >
                <Merge className="w-3.5 h-3.5 text-indigo-600" />
                <span>合并模块</span>
              </button>
            )
          )}

          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => setShowAddMenu(!showAddMenu)}
              className="h-8 px-2.5 rounded-lg text-xs font-semibold bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>新增模块</span>
            </button>

            {showAddMenu && (
              <div className="absolute right-0 top-full mt-1 w-44 bg-white rounded-xl shadow-xl border border-slate-200 p-1.5 z-40 space-y-0.5 animate-in fade-in">
                {ADD_BLOCK_OPTIONS.map(opt => (
                  <button
                    key={opt.type}
                    type="button"
                    onClick={() => handleAddBlock(opt)}
                    className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-700 hover:bg-indigo-50 hover:text-indigo-700 transition-colors flex items-center justify-between cursor-pointer"
                  >
                    <span>{opt.label}</span>
                    <Plus className="w-3 h-3 text-slate-400" />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 3. 单模块专注编辑卡 */}
      {activeBlock && (
        <div
          className="flex-1 min-h-0 flex flex-col bg-white rounded-xl border border-slate-200/90 shadow-2xs overflow-hidden"
          onClick={() => showAddMenu && setShowAddMenu(false)}
        >
          {/* 模块头部：标题编辑 + 排序 + 删除 */}
          <div className="px-3.5 py-2.5 bg-slate-50/80 border-b border-slate-100 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 flex-1 min-w-0">
              <span className="px-2 py-0.5 text-[11px] font-mono font-bold bg-indigo-600 text-white rounded-md shrink-0">
                {String(activeBlockIndex + 1).padStart(2, '0')} / {String(blocks.length).padStart(2, '0')}
              </span>
              <input
                ref={moduleTitleInputRef}
                type="text"
                value={activeBlock.title}
                onChange={e => handleUpdateTitle(e.target.value)}
                placeholder="输入模块标题..."
                className="flex-1 min-w-0 text-xs sm:text-sm font-bold text-slate-900 bg-transparent hover:bg-white focus:bg-white px-2 py-0.5 rounded border border-transparent hover:border-slate-200 focus:border-indigo-500 focus:outline-none transition-colors"
              />
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => handleMoveBlock(-1)}
                disabled={activeBlockIndex === 0}
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
                title="上移模块"
              >
                <ArrowUp className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => handleMoveBlock(1)}
                disabled={activeBlockIndex === blocks.length - 1}
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
                title="下移模块"
              >
                <ArrowDown className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleDeleteBlock}
                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                title="删除此模块"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* 零语法结构化正文编辑 + 可选 AI 润色折叠面板 */}
          <div className="flex-1 min-h-0 overflow-y-auto p-3.5 space-y-3 flex flex-col">
            <div className="flex-1">
              <StructuredBlockEditor
                block={activeBlock}
                value={activeBlock.refactored_text}
                onChange={handleUpdateContent}
              />
            </div>

            {/* 可选：✨ AI 对话润色折叠面板 */}
            <div className="rounded-xl border border-indigo-200/80 bg-indigo-50/40 overflow-hidden shrink-0">
              <button
                type="button"
                onClick={() => setIsAiOpen(!isAiOpen)}
                className="w-full px-3.5 py-2 flex items-center justify-between text-xs font-bold text-indigo-900 hover:bg-indigo-100/50 transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                  <span>AI 对话润色本段（可选）</span>
                </span>
                <span className="flex items-center gap-1 text-[11px] font-medium text-indigo-600">
                  <span>{isAiOpen ? '收起' : '展开使用 AI 辅助润色'}</span>
                  {isAiOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                </span>
              </button>

              {isAiOpen && (
                <div className="px-3.5 pb-3 pt-1.5 space-y-2 border-t border-indigo-100 animate-in fade-in">
                  {currentChats.length > 0 && (
                    <>
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-semibold text-indigo-800">对话记录</span>
                        <button
                          type="button"
                          disabled={aiLoading}
                          onClick={() =>
                            setChatsByBlock(prev => ({
                              ...prev,
                              [activeBlock.id]: [],
                            }))
                          }
                          className="text-slate-400 hover:text-slate-600 transition-colors cursor-pointer disabled:opacity-40"
                        >
                          清空对话
                        </button>
                      </div>

                      <div className="max-h-28 overflow-y-auto space-y-1.5 pr-1">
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
                                  disabled={aiLoading}
                                  onClick={() =>
                                    handleRevertAiPolish(activeBlock.id, msg.id, msg.previousText!)
                                  }
                                  className="px-1.5 py-0.5 rounded bg-slate-100 hover:bg-amber-100 text-slate-600 hover:text-amber-800 text-[10px] font-semibold flex items-center gap-0.5 shrink-0 cursor-pointer disabled:opacity-40"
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
                    </>
                  )}

                  <div className="flex flex-wrap gap-1.5">
                    {GENERAL_POLISH_PROMPTS.map(prompt => (
                      <button
                        key={prompt.label}
                        type="button"
                        disabled={aiLoading}
                        onClick={() => handleExecuteAiPolish(activeBlock, prompt.instruction, prompt.label)}
                        className="px-2.5 py-1 rounded-lg bg-white hover:bg-indigo-100/70 text-indigo-700 border border-indigo-200/80 text-[11px] font-medium transition-colors cursor-pointer disabled:opacity-50"
                      >
                        + {prompt.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-end gap-2">
                    <div className="flex-1 relative">
                      <textarea
                        rows={2}
                        value={aiInstruction}
                        onChange={e => setAiInstruction(e.target.value)}
                        onKeyDown={e => {
                          if (e.key === 'Enter' && !e.shiftKey) {
                            e.preventDefault();
                            handleExecuteAiPolish(activeBlock);
                          }
                        }}
                        placeholder="告诉 AI 如何润色本段（Enter 发送），例如：'表达更凝练专业'..."
                        className="w-full text-xs px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:border-indigo-600 bg-white text-slate-800 resize-none leading-relaxed"
                        disabled={aiLoading}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => handleExecuteAiPolish(activeBlock)}
                      disabled={aiLoading || !aiInstruction.trim()}
                      className="px-3.5 py-2 h-9 rounded-lg text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 flex items-center gap-1.5 shrink-0 shadow-sm cursor-pointer"
                    >
                      {aiLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                      <span>发送润色</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* 底部模块切换栏 */}
          <div className="px-3.5 py-2.5 bg-slate-50 border-t border-slate-200/80 flex items-center justify-between gap-2 shrink-0">
            <button
              type="button"
              onClick={() => activeBlockIndex > 0 && setActiveBlockIndex(activeBlockIndex - 1)}
              disabled={activeBlockIndex === 0}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-200/60 disabled:opacity-35 disabled:cursor-not-allowed flex items-center gap-1 transition-colors border border-slate-200 bg-white cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>上一模块</span>
            </button>

            <span className="text-[11px] text-slate-400 hidden sm:inline">
              实时同步至右侧预览 · 右侧可拖拽调序
            </span>

            <button
              type="button"
              onClick={() => activeBlockIndex < blocks.length - 1 && setActiveBlockIndex(activeBlockIndex + 1)}
              disabled={activeBlockIndex >= blocks.length - 1}
              className="px-3 py-1.5 rounded-lg text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-35 disabled:cursor-not-allowed flex items-center gap-1 transition-all shadow-2xs cursor-pointer"
            >
              <span>下一模块</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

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
