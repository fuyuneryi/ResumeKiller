import React, { useState, useEffect, useRef } from 'react';
import { Printer, FileDown, Copy, Check, Sparkles, FileText, Eye, Palette } from 'lucide-react';
import confetti from 'canvas-confetti';
import { ResumeBlock } from '../types';
import { exportToDocx } from '../lib/exportDocx';
import {
  RESUME_TEMPLATES,
  ResumeTemplateId,
  parseBlockContent,
} from '../lib/resumeTemplates';

interface ResumePreviewCardProps {
  targetTitle: string;
  rawResumeText: string;
  blocks: ResumeBlock[];
  viewMode: 'refactored' | 'original';
  setViewMode: (mode: 'refactored' | 'original') => void;
  activeBlockIndex?: number;
  onSelectBlockIndex?: (idx: number) => void;
}

export const ResumePreviewCard: React.FC<ResumePreviewCardProps> = ({
  targetTitle,
  rawResumeText,
  blocks,
  viewMode,
  setViewMode,
  activeBlockIndex,
  onSelectBlockIndex,
}) => {
  const [copied, setCopied] = useState(false);
  const [exportingDocx, setExportingDocx] = useState(false);
  const [highlightDiff, setHighlightDiff] = useState(true);
  const [templateId, setTemplateId] = useState<ResumeTemplateId>('geek-markdown');
  const [showTemplatePicker, setShowTemplatePicker] = useState(false);
  const blockRefs = useRef<Record<number, HTMLDivElement | null>>({});

  const hasBlocks = blocks && blocks.length > 0;
  const currentTemplate = RESUME_TEMPLATES.find(t => t.id === templateId) || RESUME_TEMPLATES[0];

  // 根据目标岗位名称智能自动推荐默认模板（技术岗 vs 非技术岗）
  useEffect(() => {
    if (!targetTitle) return;
    const isTech = /开发|工程|架构|算法|前端|后端|全栈|测试|运维|数据|C\+\+|Java|Python|Go/i.test(targetTitle);
    if (!isTech && templateId === 'geek-markdown') {
      setTemplateId('awesome-modern');
    }
  }, [targetTitle]);

  // 当左侧线性切换模块时，右侧 A4 画布自动平滑滚动定位到对应模块
  useEffect(() => {
    if (viewMode === 'refactored' && activeBlockIndex !== undefined && blockRefs.current[activeBlockIndex]) {
      blockRefs.current[activeBlockIndex]?.scrollIntoView({
        behavior: 'smooth',
        block: 'nearest',
      });
    }
  }, [activeBlockIndex, viewMode]);

  // 复制纯文本/Markdown
  const handleCopy = async () => {
    let content = '';
    if (viewMode === 'refactored' && hasBlocks) {
      content = blocks
        .map(b => {
          const text = b.status === 'rejected' ? b.original_text : b.refactored_text;
          return `### ${b.title}\n\n${text}`;
        })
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
    const statusBadge = (
      <div className="flex items-center gap-1.5 print-hide">
        {isActive && (
          <span className="text-[10px] font-bold text-indigo-700 bg-indigo-100/90 px-2 py-0.5 rounded-md">
            👈 当前审阅
          </span>
        )}
        {isRejected ? (
          <span className="text-[10px] text-slate-500 bg-slate-100 px-2 py-0.5 rounded">使用原稿</span>
        ) : (
          <span className="text-[10px] text-emerald-700 bg-emerald-50 font-semibold px-2 py-0.5 rounded border border-emerald-200/70">
            ✓ 已修改
          </span>
        )}
      </div>
    );

    switch (templateId) {
      case 'jakes-latex':
        return (
          <div className="flex items-center justify-between pb-1 border-b-[1.5px] border-slate-900 mb-2">
            <h2 className="text-xs sm:text-[13px] font-bold text-slate-950 uppercase tracking-widest">
              {block.title}
            </h2>
            {statusBadge}
          </div>
        );

      case 'awesome-modern':
        return (
          <div className="flex items-center justify-between pb-1.5 border-b border-indigo-100 mb-2.5">
            <h2 className="text-xs sm:text-[13px] font-extrabold text-slate-900 flex items-center gap-2">
              <span className="px-2 py-0.5 rounded bg-indigo-600 text-white text-[11px] font-bold tracking-wide">
                {block.title.slice(0, 4)}
              </span>
              {block.title.length > 4 && <span>{block.title.slice(4).replace(/^[：:·\s]+/, '')}</span>}
            </h2>
            {statusBadge}
          </div>
        );

      case 'executive-minimal':
        return (
          <div className="flex items-center justify-between pb-1.5 border-b-2 border-double border-slate-400 mb-2.5">
            <h2 className="text-xs sm:text-[13px] font-bold text-slate-800 tracking-wider">
              ◆ {block.title}
            </h2>
            {statusBadge}
          </div>
        );

      case 'geek-markdown':
      default:
        return (
          <div className="flex items-center justify-between pb-1.5 border-b border-slate-200 mb-2">
            <h2 className="text-xs sm:text-[13px] font-bold text-slate-900 flex items-center gap-2">
              <span className="w-1 h-4 bg-slate-900 rounded-xs"></span>
              <span>{block.title}</span>
            </h2>
            {statusBadge}
          </div>
        );
    }
  };

  // 智能渲染结构化 Block 内容
  const renderStructuredBlockBody = (block: ResumeBlock, isRejected: boolean) => {
    const parsed = parseBlockContent(block, isRejected);
    const isJakes = templateId === 'jakes-latex';
    const isAwesome = templateId === 'awesome-modern';

    return (
      <div className="space-y-2 text-xs sm:text-[13px] text-slate-800 leading-relaxed">
        {/* 1. 首行元数据头（公司/项目名 + 角色 + 时间右对齐） */}
        {parsed.headerMeta && (
          <div className="flex flex-wrap items-baseline justify-between gap-2 pt-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-bold text-slate-950 text-[13px] sm:text-sm">
                {parsed.headerMeta.primary}
              </span>
              {parsed.headerMeta.secondary && (
                <span
                  className={
                    isJakes
                      ? 'italic text-slate-700 font-medium text-xs'
                      : isAwesome
                      ? 'px-2 py-0.2 rounded bg-indigo-50 text-indigo-700 font-semibold text-[11px] border border-indigo-100'
                      : 'px-2 py-0.2 rounded bg-slate-100 text-slate-700 font-semibold text-[11px]'
                  }
                >
                  {parsed.headerMeta.secondary}
                </span>
              )}
            </div>
            {parsed.headerMeta.date && (
              <span
                className={`text-xs font-mono shrink-0 ${
                  isJakes ? 'italic text-slate-700' : 'text-slate-500 font-medium'
                }`}
              >
                {parsed.headerMeta.date}
              </span>
            )}
          </div>
        )}

        {/* 2. 技术栈胶囊行 */}
        {parsed.techStack && parsed.techStack.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 py-0.5">
            <span className="text-[11px] font-bold text-slate-500">技术栈：</span>
            {parsed.techStack.map((tech, tIdx) => (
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

        {/* 3. 技能分类对齐网格 */}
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

        {/* 4. 结构化要点列表 (Bullet Points) */}
        {parsed.bulletItems && parsed.bulletItems.length > 0 && (
          <ul
            className={`space-y-1.5 ${
              isAwesome && (block.type === 'project' || block.title.includes('项目'))
                ? 'border-l-2 border-indigo-100 pl-3 ml-0.5'
                : ''
            }`}
          >
            {parsed.bulletItems.map((bItem, bIdx) => (
              <li key={bIdx} className="flex items-start gap-2 leading-relaxed">
                {parsed.bulletItems.length > 1 && (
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
                    highlightDiff && !isRejected
                      ? 'decoration-emerald-400/50'
                      : ''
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
    <div className="flex flex-col h-full bg-slate-100/70 rounded-xl border border-slate-200/90 overflow-hidden shadow-2xs relative print:bg-white print:border-0 print:rounded-none print:shadow-none">
      {/* 顶部预览控制工具栏 */}
      <div className="no-print bg-white px-3.5 py-2 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2">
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
          {viewMode === 'refactored' && hasBlocks && (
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
        className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8 flex justify-center items-start print:block print:p-0"
        onClick={() => showTemplatePicker && setShowTemplatePicker(false)}
      >
        <div
          className={`bg-white w-full max-w-[760px] min-h-[1040px] shadow-[0_4px_30px_rgba(0,0,0,0.07)] rounded-xl border border-slate-200/80 p-7 sm:p-10 resume-a4-page transition-all my-1 ${
            templateId === 'jakes-latex' ? 'font-serif sm:font-sans' : 'font-sans'
          }`}
        >
          {/* 简历抬头 (根据不同模板呈现不同头部美学) */}
          {templateId === 'awesome-modern' ? (
            <div className="pb-4 border-b-2 border-indigo-600 mb-5 flex flex-col sm:flex-row sm:items-end justify-between gap-2">
              <div>
                <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
                  {targetTitle ? `${targetTitle}` : '个人求职简历'}
                </h1>
                <p className="text-xs text-indigo-600 font-semibold mt-1 print-hide">
                  {currentTemplate.name} · 1~2 页标准 A4 版式
                </p>
              </div>
              <div className="text-[11px] text-slate-400 print-hide">
                点击任意模块可在左侧联动精修
              </div>
            </div>
          ) : templateId === 'jakes-latex' ? (
            <div className="text-center pb-3 border-b border-slate-900 mb-5">
              <h1 className="text-xl sm:text-2xl font-bold text-slate-950 tracking-wide uppercase">
                {targetTitle ? `${targetTitle} · 个人简历` : '个人求职简历'}
              </h1>
              <div className="text-[11px] text-slate-500 mt-1 print-hide">
                Jake&apos;s Resume 经典单栏版式 · 支持 1~2 页 A4 · ATS 解析友好
              </div>
            </div>
          ) : (
            <div className="text-center pb-3.5 border-b-2 border-slate-900 mb-5">
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                {targetTitle ? `${targetTitle} · 个人简历` : '个人求职简历'}
              </h1>
              <div className="flex items-center justify-center gap-2.5 text-[11px] text-slate-500 mt-1.5 print-hide">
                <span className="bg-slate-100 border border-slate-200 px-2 py-0.5 rounded text-slate-700 font-semibold">
                  {currentTemplate.categoryLabel} · {currentTemplate.name}
                </span>
                <span>支持 1~2 页完整篇幅 · 点击模块可联动定位</span>
              </div>
            </div>
          )}

          {/* 渲染内容 */}
          {viewMode === 'refactored' && hasBlocks ? (
            <div className="space-y-4">
              {blocks.map((block, idx) => {
                const isRejected = block.status === 'rejected';
                const isActive = activeBlockIndex === idx;

                return (
                  <React.Fragment key={block.id}>
                    {/* 当模块数较多时，在第 4 个模块后显示柔和的“第 1 页 / 第 2 页”分页参考提示线 (打印时隐藏) */}
                    {idx === 4 && blocks.length >= 6 && (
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
                      onClick={() => onSelectBlockIndex?.(idx)}
                      className={`avoid-break transition-all cursor-pointer rounded-xl print:ring-0 print:bg-transparent print:p-0 print:mx-0 ${
                        isActive
                          ? 'ring-2 ring-indigo-500/80 bg-indigo-50/20 p-3 -mx-3'
                          : 'hover:bg-slate-50/80 p-1.5 -mx-1.5'
                      }`}
                    >
                      {renderSectionHeader(block, isActive, isRejected)}
                      {renderStructuredBlockBody(block, isRejected)}
                    </div>
                  </React.Fragment>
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
