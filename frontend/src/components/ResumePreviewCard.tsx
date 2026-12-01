import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Printer, FileDown, Copy, Check, Sparkles, FileText, Eye, Palette, GripVertical, Shield, ShieldOff } from 'lucide-react';
import confetti from 'canvas-confetti';
import { ResumeBlock } from '../types';
import { exportToDocx } from '../lib/exportDocx';
import { desensitizeResume, desensitizeResumeBlocks } from '../lib/desensitize';
import {
  RESUME_TEMPLATES,
  ResumeTemplateId,
  parseBlockContent,
} from '../lib/resumeTemplates';
import { extractProfileHeaderFromBlocks } from './StyledResumeSheet';

interface ResumePreviewCardProps {
  targetTitle: string;
  rawResumeText: string;
  blocks: ResumeBlock[];
  viewMode: 'refactored' | 'original';
  setViewMode: (mode: 'refactored' | 'original') => void;
  activeBlockIndex?: number;
  onSelectBlockIndex?: (idx: number) => void;
  editorMode?: boolean;
  onReorderBlocks?: (fromIndex: number, toIndex: number) => void;
  templateId?: ResumeTemplateId;
  onTemplateChange?: (id: ResumeTemplateId) => void;
  desensitizeEnabled?: boolean;
  onToggleDesensitize?: (enabled: boolean) => void;
}

export const ResumePreviewCard: React.FC<ResumePreviewCardProps> = ({
  targetTitle,
  rawResumeText,
  blocks,
  viewMode,
  setViewMode,
  activeBlockIndex,
  onSelectBlockIndex,
  editorMode = false,
  onReorderBlocks,
  templateId: controlledTemplateId,
  onTemplateChange,
  desensitizeEnabled = false,
  onToggleDesensitize,
}) => {
  const [copied, setCopied] = useState(false);
  const [exportingDocx, setExportingDocx] = useState(false);
  const [highlightDiff, setHighlightDiff] = useState(true);
  const [internalTemplateId, setInternalTemplateId] = useState<ResumeTemplateId>('geek-markdown');
  const templateId = controlledTemplateId ?? internalTemplateId;
  const setTemplateId = (id: ResumeTemplateId) => {
    setInternalTemplateId(id);
    onTemplateChange?.(id);
  };
  const [showTemplatePicker, setShowTemplatePicker] = useState(false);
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dropTarget, setDropTarget] = useState<{ index: number; position: 'before' | 'after' } | null>(null);
  const [dragPointer, setDragPointer] = useState<{ x: number; y: number } | null>(null);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const blockRefs = useRef<Record<number, HTMLDivElement | null>>({});
  const blocksRef = useRef<ResumeBlock[]>(blocks);
  blocksRef.current = blocks;
  const onReorderBlocksRef = useRef(onReorderBlocks);
  onReorderBlocksRef.current = onReorderBlocks;

  const pendingDragRef = useRef<{
    index: number;
    startX: number;
    startY: number;
    clientX: number;
    clientY: number;
  } | null>(null);
  const activeDragRef = useRef<{ index: number; clientX: number; clientY: number } | null>(null);
  const dropTargetRef = useRef<{ index: number; position: 'before' | 'after' } | null>(null);
  const suppressClickRef = useRef<boolean>(false);
  const rafIdRef = useRef<number | null>(null);
  const prevBodyStyleRef = useRef<{ userSelect: string; cursor: string } | null>(null);
  const cleanupGlobalListenersRef = useRef<(() => void) | null>(null);

  const displayBlocks = useMemo(
    () => (desensitizeEnabled ? desensitizeResumeBlocks(blocks) : blocks),
    [blocks, desensitizeEnabled]
  );
  const displayRawText = useMemo(
    () => (desensitizeEnabled ? desensitizeResume(rawResumeText) : rawResumeText),
    [rawResumeText, desensitizeEnabled]
  );

  const hasBlocks = displayBlocks && displayBlocks.length > 0;
  const showStructuredView = (viewMode === 'refactored' || editorMode) && hasBlocks;
  const profileHeader = showStructuredView
    ? extractProfileHeaderFromBlocks(displayBlocks, targetTitle)
    : { displayName: targetTitle || '个人求职简历', metaItems: [], consumedFirstBlock: false };
  const canReorder = Boolean(onReorderBlocks && showStructuredView && displayBlocks.length > 1);
  const canReorderRef = useRef<boolean>(canReorder);
  canReorderRef.current = canReorder;
  const currentTemplate = RESUME_TEMPLATES.find(t => t.id === templateId) || RESUME_TEMPLATES[0];

  const computeTargetIndex = (
    fromIdx: number | null,
    targetIdx: number,
    position: 'before' | 'after'
  ): number | null => {
    if (fromIdx === null) return null;
    const insertSlot = position === 'before' ? targetIdx : targetIdx + 1;
    if (insertSlot === fromIdx || insertSlot === fromIdx + 1) return null;
    return insertSlot > fromIdx ? insertSlot - 1 : insertSlot;
  };

  const computeDropTargetFromY = (
    clientY: number
  ): { index: number; position: 'before' | 'after' } | null => {
    const len = blocksRef.current.length;
    if (len === 0) return null;

    const firstRect = blockRefs.current[0]?.getBoundingClientRect();
    if (firstRect && clientY < firstRect.top) {
      return { index: 0, position: 'before' };
    }

    for (let i = 0; i < len; i += 1) {
      const el = blockRefs.current[i];
      if (!el) continue;
      const rect = el.getBoundingClientRect();
      if (clientY <= rect.bottom) {
        const midpoint = rect.top + rect.height / 2;
        return { index: i, position: clientY < midpoint ? 'before' : 'after' };
      }
      const nextEl = blockRefs.current[i + 1];
      if (nextEl) {
        const nextRect = nextEl.getBoundingClientRect();
        if (clientY < nextRect.top) {
          return { index: i, position: 'after' };
        }
      }
    }

    return { index: len - 1, position: 'after' };
  };

  const updateDropTarget = (clientY: number) => {
    const nextTarget = computeDropTargetFromY(clientY);
    const prev = dropTargetRef.current;
    if (
      (prev === null && nextTarget === null) ||
      (prev && nextTarget && prev.index === nextTarget.index && prev.position === nextTarget.position)
    ) {
      return;
    }
    dropTargetRef.current = nextTarget;
    setDropTarget(nextTarget);
  };

  const stopAutoScrollLoop = () => {
    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
  };

  const startAutoScrollLoop = () => {
    if (rafIdRef.current !== null) return;
    const EDGE_ZONE = 84;
    const MIN_SCROLL_SPEED = 3;
    const MAX_SCROLL_SPEED = 16;

    const step = () => {
      const drag = activeDragRef.current;
      const container = scrollContainerRef.current;
      if (!drag || !container) {
        rafIdRef.current = null;
        return;
      }

      const rect = container.getBoundingClientRect();
      const pointerY = drag.clientY;
      let scrollDelta = 0;

      if (pointerY < rect.top + EDGE_ZONE && container.scrollTop > 0) {
        const ratio = Math.min(1, Math.max(0, (rect.top + EDGE_ZONE - pointerY) / EDGE_ZONE));
        scrollDelta = -(MIN_SCROLL_SPEED + (MAX_SCROLL_SPEED - MIN_SCROLL_SPEED) * ratio * ratio);
      } else if (
        pointerY > rect.bottom - EDGE_ZONE &&
        container.scrollTop + container.clientHeight < container.scrollHeight - 1
      ) {
        const ratio = Math.min(1, Math.max(0, (pointerY - (rect.bottom - EDGE_ZONE)) / EDGE_ZONE));
        scrollDelta = MIN_SCROLL_SPEED + (MAX_SCROLL_SPEED - MIN_SCROLL_SPEED) * ratio * ratio;
      }

      if (scrollDelta !== 0) {
        const beforeTop = container.scrollTop;
        container.scrollTop = beforeTop + scrollDelta;
        if (container.scrollTop !== beforeTop) {
          updateDropTarget(drag.clientY);
        }
      }

      rafIdRef.current = requestAnimationFrame(step);
    };

    rafIdRef.current = requestAnimationFrame(step);
  };

  useEffect(() => {
    return () => {
      cleanupGlobalListenersRef.current?.();
    };
  }, []);

  const handleBlockPointerDown = (e: React.PointerEvent<HTMLDivElement>, idx: number) => {
    if (!canReorderRef.current) return;
    if (e.button !== 0) return;
    const targetEl = e.target as HTMLElement | null;
    if (targetEl?.closest('button, a, input, textarea, select')) return;

    cleanupGlobalListenersRef.current?.();

    const DRAG_ACTIVATION_THRESHOLD = 6;
    pendingDragRef.current = {
      index: idx,
      startX: e.clientX,
      startY: e.clientY,
      clientX: e.clientX,
      clientY: e.clientY,
    };

    const activateDrag = (clientX: number, clientY: number) => {
      const pending = pendingDragRef.current;
      if (!pending || activeDragRef.current) return;
      pendingDragRef.current = null;
      activeDragRef.current = { index: pending.index, clientX, clientY };
      suppressClickRef.current = true;
      window.getSelection()?.removeAllRanges();
      prevBodyStyleRef.current = {
        userSelect: document.body.style.userSelect,
        cursor: document.body.style.cursor,
      };
      document.body.style.userSelect = 'none';
      document.body.style.cursor = 'grabbing';
      setDraggedIndex(pending.index);
      setDragPointer({ x: clientX, y: clientY });
      updateDropTarget(clientY);
      startAutoScrollLoop();
    };

    const handleGlobalPointerMove = (ev: PointerEvent) => {
      if (pendingDragRef.current) {
        pendingDragRef.current.clientX = ev.clientX;
        pendingDragRef.current.clientY = ev.clientY;
        const dx = ev.clientX - pendingDragRef.current.startX;
        const dy = ev.clientY - pendingDragRef.current.startY;
        if (Math.hypot(dx, dy) >= DRAG_ACTIVATION_THRESHOLD) {
          activateDrag(ev.clientX, ev.clientY);
        }
        return;
      }

      if (activeDragRef.current) {
        activeDragRef.current.clientX = ev.clientX;
        activeDragRef.current.clientY = ev.clientY;
        setDragPointer({ x: ev.clientX, y: ev.clientY });
        updateDropTarget(ev.clientY);
      }
    };

    const handleGlobalWheel = (ev: WheelEvent) => {
      if (pendingDragRef.current && !activeDragRef.current) {
        activateDrag(
          ev.clientX || pendingDragRef.current.clientX,
          ev.clientY || pendingDragRef.current.clientY
        );
      }
      if (!activeDragRef.current) return;

      ev.preventDefault();
      const container = scrollContainerRef.current;
      if (!container) return;

      let dy = ev.deltaY;
      if (ev.deltaMode === 1) {
        dy *= 32;
      } else if (ev.deltaMode === 2) {
        dy *= container.clientHeight;
      }
      if (dy !== 0) {
        container.scrollTop += dy;
      }
      if (ev.clientY) {
        activeDragRef.current.clientX = ev.clientX;
        activeDragRef.current.clientY = ev.clientY;
        setDragPointer({ x: ev.clientX, y: ev.clientY });
      }
      updateDropTarget(activeDragRef.current.clientY);
    };

    const cleanup = () => {
      const wasActive = Boolean(activeDragRef.current);
      stopAutoScrollLoop();
      window.removeEventListener('pointermove', handleGlobalPointerMove);
      window.removeEventListener('pointerup', handleGlobalPointerUp);
      window.removeEventListener('pointercancel', handleGlobalCancel);
      window.removeEventListener('wheel', handleGlobalWheel);
      window.removeEventListener('keydown', handleGlobalKeyDown);
      if (cleanupGlobalListenersRef.current === cleanup) {
        cleanupGlobalListenersRef.current = null;
      }
      pendingDragRef.current = null;
      activeDragRef.current = null;
      dropTargetRef.current = null;
      setDraggedIndex(null);
      setDropTarget(null);
      setDragPointer(null);
      if (prevBodyStyleRef.current) {
        document.body.style.userSelect = prevBodyStyleRef.current.userSelect;
        document.body.style.cursor = prevBodyStyleRef.current.cursor;
        prevBodyStyleRef.current = null;
      }
      if (wasActive) {
        setTimeout(() => {
          suppressClickRef.current = false;
        }, 0);
      } else {
        suppressClickRef.current = false;
      }
    };

    const handleGlobalPointerUp = (ev: PointerEvent) => {
      const active = activeDragRef.current;
      const finalDrop = active ? computeDropTargetFromY(ev.clientY) || dropTargetRef.current : null;
      cleanup();
      if (active && finalDrop) {
        const finalToIdx = computeTargetIndex(active.index, finalDrop.index, finalDrop.position);
        if (finalToIdx !== null && finalToIdx !== active.index) {
          onReorderBlocksRef.current?.(active.index, finalToIdx);
        }
      }
    };

    const handleGlobalCancel = () => {
      cleanup();
    };

    const handleGlobalKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        cleanup();
      }
    };

    cleanupGlobalListenersRef.current = cleanup;
    window.addEventListener('pointermove', handleGlobalPointerMove);
    window.addEventListener('pointerup', handleGlobalPointerUp);
    window.addEventListener('pointercancel', handleGlobalCancel);
    window.addEventListener('wheel', handleGlobalWheel, { passive: false });
    window.addEventListener('keydown', handleGlobalKeyDown);
  };

  // 当左侧线性切换模块时，右侧 A4 画布自动平滑滚动定位到对应模块
  useEffect(() => {
    if (activeDragRef.current) return;
    if (showStructuredView && activeBlockIndex !== undefined && blockRefs.current[activeBlockIndex]) {
      blockRefs.current[activeBlockIndex]?.scrollIntoView({
        behavior: 'smooth',
        block: 'nearest',
      });
    }
  }, [activeBlockIndex, showStructuredView]);

  // 复制纯文本/Markdown（实时遵循脱敏开关状态）
  const handleCopy = async () => {
    let content = '';
    if (showStructuredView) {
      content = displayBlocks
        .map(b => {
          const text = b.status === 'rejected' ? b.original_text : b.refactored_text;
          return `${b.title}\n${text}`;
        })
        .join('\n\n');
    } else {
      content = displayRawText;
    }

    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (e) {
      console.error(e);
    }
  };

  // 导出 Word（实时遵循脱敏开关状态）
  const handleDownloadDocx = async () => {
    setExportingDocx(true);
    try {
      const blob = await exportToDocx(targetTitle, displayBlocks);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${targetTitle || '个人简历'}_修改版.docx`;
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
    window.print();
  };

  // 根據所選 GitHub 模板風格返回章節標題樣式
  const renderSectionHeader = (block: ResumeBlock, isActive: boolean, isRejected: boolean) => {
    const dragHandle = canReorder ? (
      <span
        className="print-hide drag-handle touch-none inline-flex items-center text-slate-300 group-hover:text-indigo-500 transition-colors cursor-grab active:cursor-grabbing shrink-0"
        title="按住上下拖动调整模块顺序（支持滚轮或边缘自动滚动）"
      >
        <GripVertical className="w-3.5 h-3.5" />
      </span>
    ) : null;

    const statusBadge = (
      <div className="flex items-center gap-1.5 print-hide">
        {isActive && (
          <span className="text-[10px] font-bold text-indigo-700 bg-indigo-100/90 px-2 py-0.5 rounded-md">
            {editorMode ? '👈 当前编辑中' : '👈 当前审阅'}
          </span>
        )}
        {!editorMode && (
          isRejected ? (
            <span className="text-[10px] text-slate-500 bg-slate-100 px-2 py-0.5 rounded">使用原稿</span>
          ) : (
            <span className="text-[10px] text-emerald-700 bg-emerald-50 font-semibold px-2 py-0.5 rounded border border-emerald-200/70">
              ✓ 已修改
            </span>
          )
        )}
      </div>
    );

    switch (templateId) {
      case 'jakes-latex':
        return (
          <div className="flex items-center justify-between pb-1 border-b-[1.5px] border-slate-900 mb-2">
            <h2 className="text-xs sm:text-[13px] font-bold text-slate-950 uppercase tracking-widest flex items-center gap-1.5">
              {dragHandle}
              <span>{block.title}</span>
            </h2>
            {statusBadge}
          </div>
        );

      case 'awesome-modern': {
        // 仅在包含显式分隔符（： / : / ·）时拆分前缀胶囊，避免机械截断带括号/编号的标题
        const delimMatch = block.title.match(/^([^：:·]{2,6})[：:·]\s*(.+)$/);
        const badgeText = delimMatch ? delimMatch[1] : block.title;
        const restText = delimMatch ? delimMatch[2] : '';
        return (
          <div className="flex items-center justify-between pb-1.5 border-b border-indigo-100 mb-2.5">
            <h2 className="text-xs sm:text-[13px] font-extrabold text-slate-900 flex items-center gap-2">
              {dragHandle}
              <span className="px-2 py-0.5 rounded bg-indigo-600 text-white text-[11px] font-bold tracking-wide">
                {badgeText}
              </span>
              {restText && <span>{restText}</span>}
            </h2>
            {statusBadge}
          </div>
        );
      }

      case 'executive-minimal':
        return (
          <div className="flex items-center justify-between pb-1.5 border-b-2 border-double border-slate-400 mb-2.5">
            <h2 className="text-xs sm:text-[13px] font-bold text-slate-800 tracking-wider flex items-center gap-1.5">
              {dragHandle}
              <span>◆ {block.title}</span>
            </h2>
            {statusBadge}
          </div>
        );

      case 'geek-markdown':
      default:
        return (
          <div className="flex items-center justify-between pb-1.5 border-b border-slate-200 mb-2">
            <h2 className="text-xs sm:text-[13px] font-bold text-slate-900 flex items-center gap-2">
              {dragHandle}
              <span className="w-1 h-4 bg-slate-900 rounded-xs"></span>
              <span>{block.title}</span>
            </h2>
            {statusBadge}
          </div>
        );
    }
  };

  // 智能渲染结构化 Block 内容（支持单条目及大模块内多条目经历）
  const renderStructuredBlockBody = (block: ResumeBlock, isRejected: boolean) => {
    const parsed = parseBlockContent(block, isRejected);
    const isJakes = templateId === 'jakes-latex';
    const isAwesome = templateId === 'awesome-modern';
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
            entryIdx > 0 ? 'pt-3 mt-1 border-t border-slate-100/90' : ''
          }`}
        >
          {showHeaderRow && entry.headerMeta && (
            <div className="flex flex-wrap items-baseline justify-between gap-2 pt-0.5">
              <div className="flex flex-wrap items-center gap-2">
                {!isPrimaryDuplicatedInTitle && (
                  <span className="font-bold text-slate-950 text-[13px] sm:text-sm">
                    {entry.headerMeta.primary}
                  </span>
                )}
                {entry.headerMeta.secondary && (
                  <span
                    className={
                      isJakes
                        ? 'italic text-slate-700 font-medium text-xs'
                        : isAwesome
                        ? 'px-2 py-0.2 rounded bg-indigo-50 text-indigo-700 font-semibold text-[11px] border border-indigo-100'
                        : 'px-2 py-0.2 rounded bg-slate-100 text-slate-700 font-semibold text-[11px]'
                    }
                  >
                    {entry.headerMeta.secondary}
                  </span>
                )}
              </div>
              {entry.headerMeta.date && (
                <span
                  className={`text-xs font-mono shrink-0 ${
                    isJakes ? 'italic text-slate-700' : 'text-slate-500 font-medium'
                  }`}
                >
                  {entry.headerMeta.date}
                </span>
              )}
            </div>
          )}

          {entry.techStack && entry.techStack.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 py-0.5">
              <span className="text-[11px] font-bold text-slate-500">技术栈：</span>
              {entry.techStack.map((tech, tIdx) => (
                <span
                  key={tIdx}
                  className={
                    isJakes
                      ? 'text-[11px] font-mono text-slate-800 underline decoration-slate-300'
                      : 'px-1.5 py-0.2 text-[11px] font-mono font-medium bg-slate-100 text-slate-700 rounded border border-slate-200/80'
                  }
                >
                  {tech}
                </span>
              ))}
            </div>
          )}

          {entry.bulletItems && entry.bulletItems.length > 0 && (
            <ul
              className={`space-y-1.5 ${
                isAwesome && (block.type === 'project' || block.title.includes('项目'))
                  ? 'border-l-2 border-indigo-100 pl-3 ml-0.5'
                  : ''
              }`}
            >
              {entry.bulletItems.map((bItem, bIdx) => (
                <li key={bIdx} className="flex items-start gap-2 leading-relaxed">
                  {entry.bulletItems.length > 1 && (
                    <span
                      className={`select-none mt-1 text-[10px] ${
                        isAwesome ? 'text-indigo-500' : 'text-slate-500'
                      }`}
                    >
                      ●
                    </span>
                  )}
                  <div
                    className={`flex-1 ${
                      highlightDiff && !isRejected ? 'decoration-emerald-400/50' : ''
                    }`}
                  >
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
      <div className="space-y-2 text-xs sm:text-[13px] text-slate-800 leading-relaxed">
        {/* 1. 技能分类对齐网格 */}
        {parsed.skillItems && parsed.skillItems.length > 0 && (
          <div className="space-y-1.5">
            {parsed.skillItems.map((item, sIdx) => (
              <div key={sIdx} className="flex items-start gap-2 leading-relaxed">
                <span className="text-slate-400 select-none mt-0.5">•</span>
                <div className="flex-1">
                  {item.label && (
                    <span
                      className={`font-bold mr-1.5 ${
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

        {/* 2. 多条目大模块（工作经历 / 项目经历 / 教育背景） */}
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

  return (
    <div className="flex flex-col h-full bg-slate-100/70 rounded-xl border border-slate-200/90 overflow-hidden shadow-2xs relative print:bg-white print:border-0 print:rounded-none print:shadow-none">
      {/* 顶部预览控制工具栏 */}
      <div className="no-print bg-white px-3.5 py-2 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2">
          {!editorMode && (
            <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg text-xs">
              <button
                onClick={() => setViewMode('refactored')}
                disabled={!hasBlocks}
                className={`px-2.5 py-1 rounded-md transition-all flex items-center gap-1 ${
                  viewMode === 'refactored' && hasBlocks
                    ? 'bg-white text-indigo-700 shadow-2xs font-bold'
                    : 'text-slate-500 hover:text-slate-800 disabled:opacity-30 disabled:cursor-not-allowed'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                <span>修改后预览</span>
              </button>
              <button
                onClick={() => setViewMode('original')}
                className={`px-2.5 py-1 rounded-md transition-all flex items-center gap-1 ${
                  viewMode === 'original' || !hasBlocks
                    ? 'bg-white text-slate-900 shadow-2xs font-bold'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <FileText className="w-3.5 h-3.5 text-slate-400" />
                <span>原始底稿</span>
              </button>
            </div>
          )}

          {/* 简历模板风格切换按钮 (GitHub 技术岗 & 非技术岗模板库) */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowTemplatePicker(!showTemplatePicker)}
              className="px-2.5 py-1 rounded-lg text-xs font-semibold border border-indigo-200 bg-indigo-50/70 hover:bg-indigo-100/80 text-indigo-700 flex items-center gap-1.5 transition-colors cursor-pointer"
              title="切换技术岗/非技术岗简历排版风格"
            >
              <Palette className="w-3.5 h-3.5 text-indigo-600" />
              <span>模板：{currentTemplate.name}</span>
            </button>

            {showTemplatePicker && (
              <div className="absolute left-0 top-full mt-1.5 w-80 bg-white rounded-xl shadow-xl border border-slate-200 p-2.5 z-50 space-y-2 animate-in fade-in">
                <div className="flex items-center justify-between px-1 pb-1 border-b border-slate-100">
                  <span className="text-xs font-bold text-slate-800">选择简历排版模板 (支持 1~2 页 A4)</span>
                  <button
                    onClick={() => setShowTemplatePicker(false)}
                    className="text-[11px] text-slate-400 hover:text-slate-600"
                  >
                    关闭
                  </button>
                </div>

                {/* 技术岗分类 */}
                <div className="space-y-1">
                  <div className="text-[10px] font-bold text-slate-400 px-1">💻 技术研发岗 (GitHub 高星开源风格)</div>
                  {RESUME_TEMPLATES.filter(t => t.category === 'tech').map(tpl => (
                    <button
                      key={tpl.id}
                      onClick={() => {
                        setTemplateId(tpl.id);
                        setShowTemplatePicker(false);
                      }}
                      className={`w-full text-left p-2 rounded-lg border transition-all ${
                        templateId === tpl.id
                          ? 'border-indigo-600 bg-indigo-50/70'
                          : 'border-slate-100 hover:border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-900">{tpl.name}</span>
                        <span className="text-[10px] px-1.5 py-0.2 rounded bg-indigo-100 text-indigo-700 font-semibold">
                          {tpl.badge}
                        </span>
                      </div>
                      <div className="text-[10px] text-slate-400 font-mono mt-0.5">灵感：{tpl.sourceRepo}</div>
                      <div className="text-[11px] text-slate-600 mt-0.5 leading-snug">{tpl.description}</div>
                    </button>
                  ))}
                </div>

                {/* 非技术岗分类 */}
                <div className="space-y-1 pt-1 border-t border-slate-100">
                  <div className="text-[10px] font-bold text-slate-400 px-1">💼 非技术 / 产品 / 运营 / 综合职能岗</div>
                  {RESUME_TEMPLATES.filter(t => t.category === 'non-tech').map(tpl => (
                    <button
                      key={tpl.id}
                      onClick={() => {
                        setTemplateId(tpl.id);
                        setShowTemplatePicker(false);
                      }}
                      className={`w-full text-left p-2 rounded-lg border transition-all ${
                        templateId === tpl.id
                          ? 'border-indigo-600 bg-indigo-50/70'
                          : 'border-slate-100 hover:border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-900">{tpl.name}</span>
                        <span className="text-[10px] px-1.5 py-0.2 rounded bg-emerald-100 text-emerald-800 font-semibold">
                          {tpl.badge}
                        </span>
                      </div>
                      <div className="text-[10px] text-slate-400 font-mono mt-0.5">灵感：{tpl.sourceRepo}</div>
                      <div className="text-[11px] text-slate-600 mt-0.5 leading-snug">{tpl.description}</div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* 快捷交付动作按钮 */}
        <div className="flex items-center gap-1.5">
          {onToggleDesensitize && (
            <button
              type="button"
              data-testid="preview-desensitize-toggle"
              onClick={() => onToggleDesensitize(!desensitizeEnabled)}
              className={`px-2 py-1.5 rounded-lg text-xs font-semibold border flex items-center gap-1 transition-colors shadow-2xs cursor-pointer ${
                desensitizeEnabled
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100/70'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
              }`}
              title={
                desensitizeEnabled
                  ? '已开启隐私脱敏（点击切换为真实信息用于导出投递）'
                  : '当前为真实原文（点击实时遮罩隐私信息）'
              }
            >
              {desensitizeEnabled ? (
                <Shield className="w-3.5 h-3.5 text-emerald-600" />
              ) : (
                <ShieldOff className="w-3.5 h-3.5 text-slate-400" />
              )}
              <span className="hidden xl:inline">{desensitizeEnabled ? '已脱敏' : '原文'}</span>
            </button>
          )}

          {!editorMode && viewMode === 'refactored' && hasBlocks && (
            <button
              onClick={() => setHighlightDiff(!highlightDiff)}
              className={`p-1.5 rounded-lg text-xs font-medium border flex items-center gap-1 transition-colors ${
                highlightDiff ? 'bg-indigo-50 text-indigo-700 border-indigo-200' : 'bg-white text-slate-600 border-slate-200'
              }`}
              title="切换强化点标记"
            >
              <Eye className="w-3.5 h-3.5" />
            </button>
          )}

          <button
            onClick={handleCopy}
            className="px-2.5 py-1.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-lg text-xs font-semibold flex items-center gap-1 transition-colors shadow-2xs"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5 text-slate-500" />}
            <span className="hidden sm:inline">{copied ? '已复制' : '复制'}</span>
          </button>

          <button
            onClick={handleDownloadDocx}
            disabled={exportingDocx || !hasBlocks}
            className="px-2.5 py-1.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-lg text-xs font-semibold flex items-center gap-1 transition-colors disabled:opacity-40 shadow-2xs"
          >
            <FileDown className="w-3.5 h-3.5 text-indigo-600" />
            <span className="hidden sm:inline">Word</span>
          </button>

          <button
            onClick={handlePrint}
            className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-sm shadow-indigo-100 transition-all active:scale-95 cursor-pointer shrink-0 whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>打印 PDF</span>
          </button>
        </div>
      </div>

      {/* 真实 A4 简历画布区 (支持 1~2 页自适应，整洁排版) */}
      <div
        ref={scrollContainerRef}
        data-preview-scroll-container="true"
        className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8 flex justify-center items-start print:block print:p-0"
        onScroll={() => {
          if (activeDragRef.current) {
            updateDropTarget(activeDragRef.current.clientY);
          }
        }}
        onClick={() => showTemplatePicker && setShowTemplatePicker(false)}
      >
        <div
          className={`bg-white w-full max-w-[760px] min-h-[1040px] shadow-[0_4px_30px_rgba(0,0,0,0.07)] rounded-xl border border-slate-200/80 p-7 sm:p-10 resume-a4-page transition-all my-1 ${
            templateId === 'jakes-latex' ? 'font-serif sm:font-sans' : 'font-sans'
          }`}
        >
          {/* 简历抬头 (根据不同模板呈现不同头部美学，并自然融合首块基本信息) */}
          {templateId === 'awesome-modern' ? (
            <div
              onClick={() => profileHeader.consumedFirstBlock && onSelectBlockIndex?.(0)}
              className={`pb-4 border-b-2 border-indigo-600 mb-5 flex flex-col sm:flex-row sm:items-end justify-between gap-2 transition-all rounded-lg ${
                profileHeader.consumedFirstBlock
                  ? activeBlockIndex === 0
                    ? 'ring-2 ring-indigo-500/80 bg-indigo-50/20 p-3 -mx-3 cursor-pointer print:ring-0 print:bg-transparent print:p-0 print:mx-0'
                    : 'hover:bg-slate-50/80 p-1.5 -mx-1.5 cursor-pointer print:p-0 print:mx-0'
                  : ''
              }`}
            >
              <div>
                <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
                  {profileHeader.consumedFirstBlock
                    ? profileHeader.displayName
                    : targetTitle
                    ? `${targetTitle}`
                    : '个人求职简历'}
                </h1>
                {profileHeader.consumedFirstBlock && profileHeader.metaItems.length > 0 && (
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 mt-1.5">
                    {profileHeader.metaItems.map((item, idx) => (
                      <span key={idx} className="inline-flex items-center gap-1.5">
                        <span className="w-1 h-1 rounded-full bg-indigo-400 shrink-0"></span>
                        <span>{item}</span>
                      </span>
                    ))}
                  </div>
                )}
              </div>
              <div className="text-[11px] text-slate-400 print-hide shrink-0">
                点击模块联动精修 · 拖动可调序
              </div>
            </div>
          ) : templateId === 'jakes-latex' ? (
            <div
              onClick={() => profileHeader.consumedFirstBlock && onSelectBlockIndex?.(0)}
              className={`text-center pb-3 border-b border-slate-900 mb-5 transition-all rounded-lg ${
                profileHeader.consumedFirstBlock
                  ? activeBlockIndex === 0
                    ? 'ring-2 ring-indigo-500/80 bg-indigo-50/20 p-3 -mx-3 cursor-pointer print:ring-0 print:bg-transparent print:p-0 print:mx-0'
                    : 'hover:bg-slate-50/80 p-1.5 -mx-1.5 cursor-pointer print:p-0 print:mx-0'
                  : ''
              }`}
            >
              <h1 className="text-xl sm:text-2xl font-bold text-slate-950 tracking-wide uppercase">
                {profileHeader.consumedFirstBlock
                  ? profileHeader.displayName
                  : targetTitle
                  ? targetTitle.includes('简历')
                    ? targetTitle
                    : `${targetTitle} · 个人简历`
                  : '个人求职简历'}
              </h1>
              {profileHeader.consumedFirstBlock && profileHeader.metaItems.length > 0 && (
                <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs text-slate-700 mt-1.5">
                  {profileHeader.metaItems.map((item, idx) => (
                    <span key={idx} className="inline-flex items-center gap-1.5">
                      <span className="w-1 h-1 rounded-full bg-slate-400 shrink-0"></span>
                      <span>{item}</span>
                    </span>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div
              onClick={() => profileHeader.consumedFirstBlock && onSelectBlockIndex?.(0)}
              className={`text-center pb-3.5 ${
                templateId === 'executive-minimal' ? 'border-b-2 border-double border-slate-400' : 'border-b-2 border-slate-900'
              } mb-5 transition-all rounded-lg ${
                profileHeader.consumedFirstBlock
                  ? activeBlockIndex === 0
                    ? 'ring-2 ring-indigo-500/80 bg-indigo-50/20 p-3 -mx-3 cursor-pointer print:ring-0 print:bg-transparent print:p-0 print:mx-0'
                    : 'hover:bg-slate-50/80 p-1.5 -mx-1.5 cursor-pointer print:p-0 print:mx-0'
                  : ''
              }`}
            >
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                {profileHeader.consumedFirstBlock
                  ? profileHeader.displayName
                  : targetTitle
                  ? targetTitle.includes('简历')
                    ? targetTitle
                    : `${targetTitle} · 个人简历`
                  : '个人求职简历'}
              </h1>
              {profileHeader.consumedFirstBlock && profileHeader.metaItems.length > 0 && (
                <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs text-slate-600 mt-1.5">
                  {profileHeader.metaItems.map((item, idx) => (
                    <span key={idx} className="inline-flex items-center gap-1.5">
                      <span className="w-1 h-1 rounded-full bg-slate-300 shrink-0"></span>
                      <span>{item}</span>
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 渲染内容 */}
          {showStructuredView ? (
            <div className="space-y-4">
              {displayBlocks.map((block, idx) => {
                if (profileHeader.consumedFirstBlock && idx === 0) {
                  return null;
                }
                const isRejected = !editorMode && block.status === 'rejected';
                const isActive = activeBlockIndex === idx;
                const effectiveTargetIdx =
                  dropTarget && dropTarget.index === idx
                    ? computeTargetIndex(draggedIndex, idx, dropTarget.position)
                    : null;
                const showTopIndicator = effectiveTargetIdx !== null && dropTarget?.position === 'before';
                const showBottomIndicator = effectiveTargetIdx !== null && dropTarget?.position === 'after';

                return (
                  <React.Fragment key={block.id}>
                    {/* 当模块数较多时，在第 4 个模块后显示柔和的“第 1 页 / 第 2 页”分页参考提示线 (打印时隐藏) */}
                    {idx === 4 && displayBlocks.length >= 6 && (
                      <div className="print-hide py-2 flex items-center gap-3 text-[11px] text-slate-400 select-none">
                        <div className="flex-1 border-t border-dashed border-slate-300"></div>
                        <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-500 font-mono">
                          📄 第 1 页结束 / 以下为第 2 页内容 (最大支持 2 页 A4)
                        </span>
                        <div className="flex-1 border-t border-dashed border-slate-300"></div>
                      </div>
                    )}

                    <div
                      ref={el => {
                        blockRefs.current[idx] = el;
                      }}
                      data-block-index={idx}
                      data-block-id={block.id}
                      data-reorderable={canReorder ? 'true' : 'false'}
                      onPointerDown={e => handleBlockPointerDown(e, idx)}
                      onClick={() => {
                        if (suppressClickRef.current) {
                          suppressClickRef.current = false;
                          return;
                        }
                        onSelectBlockIndex?.(idx);
                      }}
                      className={`group relative avoid-break transition-all rounded-xl print:ring-0 print:bg-transparent print:p-0 print:mx-0 print:border-0 ${
                        canReorder ? 'cursor-grab active:cursor-grabbing select-none sm:select-auto' : 'cursor-pointer'
                      } ${
                        draggedIndex === idx
                          ? 'opacity-40 scale-[0.99] border border-dashed border-indigo-400 p-3 -mx-3'
                          : isActive
                          ? 'ring-2 ring-indigo-500/80 bg-indigo-50/20 p-3 -mx-3'
                          : 'hover:bg-slate-50/80 p-1.5 -mx-1.5'
                      }`}
                    >
                      {showTopIndicator && (
                        <div className="print-hide pointer-events-none absolute -top-2.5 left-0 right-0 z-20 flex items-center gap-1.5">
                          <span className="w-2 h-2 rounded-full bg-indigo-600 shrink-0"></span>
                          <div className="flex-1 h-0.5 bg-indigo-600 rounded-full"></div>
                          <span className="px-1.5 py-0.2 rounded bg-indigo-600 text-white text-[10px] font-bold shadow-xs">
                            放到此处
                          </span>
                        </div>
                      )}
                      {renderSectionHeader(block, isActive, isRejected)}
                      {renderStructuredBlockBody(block, isRejected)}
                      {showBottomIndicator && (
                        <div className="print-hide pointer-events-none absolute -bottom-2.5 left-0 right-0 z-20 flex items-center gap-1.5">
                          <span className="w-2 h-2 rounded-full bg-indigo-600 shrink-0"></span>
                          <div className="flex-1 h-0.5 bg-indigo-600 rounded-full"></div>
                          <span className="px-1.5 py-0.2 rounded bg-indigo-600 text-white text-[10px] font-bold shadow-xs">
                            放到此处
                          </span>
                        </div>
                      )}
                    </div>
                  </React.Fragment>
                );
              })}
            </div>
          ) : (
            /* 原始纯文本解析展示 */
            <div className="space-y-4">
              {displayRawText ? (
                <div className="text-xs sm:text-sm text-slate-800 leading-relaxed whitespace-pre-wrap font-sans">
                  {displayRawText}
                </div>
              ) : (
                <div className="py-24 text-center text-slate-400">
                  <p className="text-sm font-bold text-slate-500">暂无简历内容</p>
                  <p className="text-xs mt-1">
                    {editorMode
                      ? '请在左侧选择上传简历、填写表单或从标准空白模板起步'
                      : '请在左侧输入或载入预设开始体验'}
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* 拖拽时的轻量化浮动跟随胶囊（打印时自动隐藏） */}
      {draggedIndex !== null && dragPointer !== null && blocks[draggedIndex] && (
        <div
          data-drag-floating-pill="true"
          className="fixed z-50 pointer-events-none print-hide px-3 py-1.5 rounded-xl bg-slate-900/90 text-white shadow-xl border border-indigo-400/50 backdrop-blur-xs flex items-center gap-2 max-w-[260px]"
          style={{
            left: Math.min(
              dragPointer.x + 14,
              typeof window !== 'undefined' ? window.innerWidth - 270 : dragPointer.x + 14
            ),
            top: Math.max(12, dragPointer.y - 18),
          }}
        >
          <GripVertical className="w-3.5 h-3.5 text-indigo-300 shrink-0" />
          <div className="min-w-0">
            <div className="text-xs font-bold truncate">正在拖动：{blocks[draggedIndex].title}</div>
            <div className="text-[10px] text-indigo-200 truncate">滚轮或拖至上下边缘可滚动</div>
          </div>
        </div>
      )}
    </div>
  );
};
