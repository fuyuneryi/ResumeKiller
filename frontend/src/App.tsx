import { useState, useEffect } from 'react';
import confetti from 'canvas-confetti';
import { Header } from './components/Header';
import { SettingsModal } from './components/SettingsModal';
import { HistoryModal } from './components/HistoryModal';
import { ExportModal } from './components/ExportModal';
import { clearFormDraftCache } from './components/ResumeFormModal';
import { Step1Input } from './views/Step1Input';
import { Step2Diagnosis } from './views/Step2Diagnosis';
import { Step3Refactor } from './views/Step3Refactor';
import { DirectResumeEditor } from './views/DirectResumeEditor';
import { ResumePreviewCard } from './components/ResumePreviewCard';
import { ProviderConfig, DiagnosisResult, ResumeBlock, ResumeSession } from './types';
import { getStoredConfig, saveStoredConfig, getStoredConfigAsync } from './lib/storage';
import { parseRawResumeToBlocks } from './lib/resumeParser';
import { desensitizeResume } from './lib/desensitize';
import { ResumeTemplateId } from './lib/resumeTemplates';
import { analyzeResume, refactorResume, saveSessionFinalized, upsertSession, isConfigValid } from './lib/api';

const TEMPLATE_STORAGE_KEY = 'resume_killer_template_id';

function getStoredTemplateId(): ResumeTemplateId {
  try {
    const saved = localStorage.getItem(TEMPLATE_STORAGE_KEY);
    if (
      saved === 'geek-markdown' ||
      saved === 'jakes-latex' ||
      saved === 'awesome-modern' ||
      saved === 'executive-minimal'
    ) {
      return saved;
    }
  } catch {}
  return 'geek-markdown';
}

function reorderBlocks(list: ResumeBlock[], fromIndex: number, toIndex: number): ResumeBlock[] {
  if (
    fromIndex === toIndex ||
    fromIndex < 0 ||
    fromIndex >= list.length ||
    toIndex < 0 ||
    toIndex >= list.length
  ) {
    return list;
  }
  const next = [...list];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

export function App() {
  // 全局配置与状态
  const [providerConfig, setProviderConfig] = useState<ProviderConfig>(getStoredConfig());
  const [selectedTemplateId, setSelectedTemplateId] = useState<ResumeTemplateId>(getStoredTemplateId);
  // 全局实时隐私脱敏开关（非破坏性：底层永远保留真实原文，任何页面可随时实时切换）
  const [desensitizeEnabled, setDesensitizeEnabled] = useState<boolean>(true);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [isExportOpen, setIsExportOpen] = useState(false);

  const handleChangeTemplateId = (id: ResumeTemplateId) => {
    setSelectedTemplateId(id);
    try {
      localStorage.setItem(TEMPLATE_STORAGE_KEY, id);
    } catch {}
  };

  // 一级模式切换：岗位匹配 (match) vs 独立简历修改 (editor)
  const [appMode, setAppMode] = useState<'match' | 'editor'>('match');

  // ===== 模式一：岗位匹配流程状态 =====
  const [currentStep, setCurrentStep] = useState<number>(1);
  const [maxReachedStep, setMaxReachedStep] = useState<number>(1);

  const [sessionId, setSessionId] = useState<string>('');
  const [targetTitle, setTargetTitle] = useState<string>('');
  const [jdText, setJdText] = useState<string>('');
  const [resumeText, setResumeText] = useState<string>('');
  const [diagnosis, setDiagnosis] = useState<DiagnosisResult | null>(null);
  const [blocks, setBlocks] = useState<ResumeBlock[]>([]);
  const [activeBlockIndex, setActiveBlockIndex] = useState<number>(0);

  const [isSaved, setIsSaved] = useState<boolean>(false);
  const [versionName, setVersionName] = useState<string>('');
  const [previewMode, setPreviewMode] = useState<'refactored' | 'original'>('original');

  // ===== 模式二：独立简历修改模块专属状态 =====
  const [editorSessionId, setEditorSessionId] = useState<string>('');
  const [editorTitle, setEditorTitle] = useState<string>('');
  const [editorBlocks, setEditorBlocks] = useState<ResumeBlock[]>([]);
  const [editorActiveIndex, setEditorActiveIndex] = useState<number>(0);
  const [editorIsSaved, setEditorIsSaved] = useState<boolean>(false);
  const [editorVersionName, setEditorVersionName] = useState<string>('');

  // 移动端分屏切换 (协同/编辑双栏视图时)
  const [mobileTab, setMobileTab] = useState<'workflow' | 'preview'>('workflow');

  // Loading 状态与全局非阻塞轻提示 Toast
  const [loadingDiagnosis, setLoadingDiagnosis] = useState(false);
  const [loadingRefactor, setLoadingRefactor] = useState(false);
  const [globalToast, setGlobalToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const showGlobalToast = (message: string, type: 'success' | 'error' = 'success') => {
    setGlobalToast({ type, message });
    setTimeout(() => {
      setGlobalToast(prev => (prev?.message === message ? null : prev));
    }, 3600);
  };

  // 初始化高强度解密并判定是否需要弹窗
  useEffect(() => {
    let active = true;
    getStoredConfigAsync().then((secureCfg) => {
      if (!active) return;
      if (secureCfg && secureCfg.apiKey) {
        setProviderConfig(secureCfg);
      } else {
        setIsSettingsOpen(true);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const handleSaveConfig = (cfg: ProviderConfig) => {
    setProviderConfig(cfg);
    saveStoredConfig(cfg);
    setIsSettingsOpen(false);
  };

  // 保存定稿（模式一：岗位匹配）
  const handleSaveFinalized = async (customName?: string) => {
    if (!sessionId) {
      alert('当前会话尚未初始化，无法保存定稿');
      return;
    }
    const finalName = customName?.trim() || versionName || `${targetTitle || '个人简历'}_定稿`;
    try {
      const res = await saveSessionFinalized(sessionId, finalName, blocks);
      if (res.success) {
        setIsSaved(true);
        setVersionName(finalName);
        confetti({ particleCount: 60, spread: 50, origin: { y: 0.6 } });
        showGlobalToast(`已保存正式定稿「${finalName}」，可在右上角「历史记录」随时查看与导出`, 'success');
      } else {
        showGlobalToast(res.message || '保存失败', 'error');
      }
    } catch (err: any) {
      showGlobalToast(err.message || '网络请求错误', 'error');
    }
  };

  // 保存定稿（模式二：独立简历修改）
  const handleSaveEditorFinalized = async (customName?: string) => {
    if (editorBlocks.length === 0) {
      showGlobalToast('暂无有效简历模块，无法保存', 'error');
      return;
    }

    const activeId =
      editorSessionId ||
      (typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `editor_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);

    const finalTitle = editorTitle.trim() || '个人简历';
    const finalName = customName?.trim() || editorVersionName || `${finalTitle}_定稿`;
    const combinedRaw = editorBlocks
      .map(b => `${b.title}\n${b.refactored_text || b.original_text}`)
      .join('\n\n');

    try {
      const upsertRes = await upsertSession({
        id: activeId,
        target_title: finalTitle,
        jd_content: '',
        raw_resume: combinedRaw,
        diagnosis_json: '{}',
        blocks_json: JSON.stringify(editorBlocks),
      });
      if (!upsertRes.success) {
        showGlobalToast(upsertRes.message || '保存会话失败', 'error');
        return;
      }

      setEditorSessionId(activeId);

      const saveRes = await saveSessionFinalized(activeId, finalName, editorBlocks);
      if (saveRes.success) {
        setEditorIsSaved(true);
        setEditorVersionName(finalName);
        confetti({ particleCount: 60, spread: 50, origin: { y: 0.6 } });
        showGlobalToast(`已保存正式定稿「${finalName}」，可在右上角「历史记录」随时查看与导出`, 'success');
      } else {
        showGlobalToast(saveRes.message || '标记定稿失败', 'error');
      }
    } catch (err: any) {
      showGlobalToast(err.message || '网络请求错误', 'error');
    }
  };

  // 重置独立编辑器回起步页
  const handleResetEditor = () => {
    setEditorBlocks([]);
    setEditorActiveIndex(0);
    setEditorSessionId('');
    setEditorTitle('');
    setEditorIsSaved(false);
    setEditorVersionName('');
  };

  // 右侧画布拖拽重排回调（模式一 / 模式二）
  const handleReorderMatchBlocks = (fromIndex: number, toIndex: number) => {
    setBlocks(prev => reorderBlocks(prev, fromIndex, toIndex));
    setActiveBlockIndex(toIndex);
    setIsSaved(false);
  };

  const handleReorderEditorBlocks = (fromIndex: number, toIndex: number) => {
    setEditorBlocks(prev => reorderBlocks(prev, fromIndex, toIndex));
    setEditorActiveIndex(toIndex);
    setEditorIsSaved(false);
  };

  // 从「岗位匹配」Step 1 或基础表单向导直接并入「简历修改」步骤
  const handleProceedToDirectEditor = (options?: {
    blocks?: ResumeBlock[];
    targetTitle?: string;
    rawText?: string;
    templateId?: ResumeTemplateId;
  }) => {
    if (options?.templateId) {
      handleChangeTemplateId(options.templateId);
    }

    if (options?.blocks && options.blocks.length > 0) {
      setEditorSessionId('');
      setEditorVersionName('');
      setEditorBlocks(options.blocks);
      setEditorTitle(options.targetTitle || targetTitle || '个人求职简历');
      setEditorActiveIndex(0);
      setEditorIsSaved(false);
      setAppMode('editor');
      return;
    }

    const sourceText = (options?.rawText ?? resumeText).trim();
    if (!sourceText) {
      alert('请先填写或导入简历内容');
      return;
    }
    const { detectedTitle, blocks: parsed } = parseRawResumeToBlocks(sourceText);
    if (parsed.length === 0) {
      alert('未能从内容中解析出有效段落，请检查简历文本后重试');
      return;
    }
    setEditorSessionId('');
    setEditorVersionName('');
    setEditorBlocks(parsed);
    setEditorTitle(options?.targetTitle || detectedTitle || targetTitle || '个人求职简历');
    setEditorActiveIndex(0);
    setEditorIsSaved(false);
    setAppMode('editor');
  };

  // 从「岗位匹配」导入当前简历到独立修改模式
  const handleImportFromMatch = () => {
    if (blocks.length > 0) {
      const cloned = blocks.map(b => ({
        ...b,
        refactored_text: b.status === 'rejected' ? b.original_text : b.refactored_text,
        status: 'accepted' as const,
      }));
      setEditorSessionId('');
      setEditorVersionName('');
      setEditorBlocks(cloned);
      setEditorTitle(targetTitle || '个人简历');
      setEditorActiveIndex(0);
      setEditorIsSaved(false);
      return;
    }
    if (resumeText.trim()) {
      const { detectedTitle, blocks: parsed } = parseRawResumeToBlocks(resumeText);
      if (parsed.length > 0) {
        setEditorSessionId('');
        setEditorVersionName('');
        setEditorBlocks(parsed);
        setEditorTitle(targetTitle || detectedTitle);
        setEditorActiveIndex(0);
        setEditorIsSaved(false);
      }
    }
  };

  // 开始匹配分析
  const handleStartDiagnosis = async () => {
    const check = isConfigValid(providerConfig);
    if (!check.valid) {
      alert(`${check.message}，配置完成后方可发起智能诊断。`);
      setIsSettingsOpen(true);
      return;
    }

    setLoadingDiagnosis(true);
    setIsSaved(false);
    setVersionName('');
    try {
      const payloadResume = desensitizeEnabled ? desensitizeResume(resumeText) : resumeText;
      const res = await analyzeResume(jdText, payloadResume, providerConfig);
      if (res.success && res.match_score !== undefined) {
        setSessionId(res.session_id || '');
        setTargetTitle(res.target_title || '目标岗位');
        setDiagnosis({
          match_score: res.match_score,
          match_level: res.match_level || '需重点攻坚',
          hr_first_impression: res.hr_first_impression || '',
          critical_flaws: res.critical_flaws || [],
          hidden_expectations: res.hidden_expectations || [],
          matched_domain: (res as any).matched_domain,
        });
        setBlocks([]);
        setActiveBlockIndex(0);
        setPreviewMode('original');
        setCurrentStep(2);
        setMaxReachedStep(2);
      } else {
        const msg = res.message || '匹配分析失败，请检查配置或重试';
        alert(msg);
        if (
          res.error_code === 'AUTH_FAILED' ||
          res.error_code === 'API_KEY_MISSING' ||
          res.error_code === 'BASE_URL_INVALID' ||
          res.error_code === 'MODEL_NOT_FOUND'
        ) {
          setIsSettingsOpen(true);
        }
      }
    } catch (err: any) {
      alert(err.message || '网络请求错误');
    } finally {
      setLoadingDiagnosis(false);
    }
  };

  // 进入修改方案生成
  const handleProceedToRefactor = async () => {
    const check = isConfigValid(providerConfig);
    if (!check.valid) {
      alert(`${check.message}，配置完成后方可生成重构方案。`);
      setIsSettingsOpen(true);
      return;
    }

    setLoadingRefactor(true);
    setIsSaved(false);
    setVersionName('');
    try {
      const payloadResume = desensitizeEnabled ? desensitizeResume(resumeText) : resumeText;
      const res = await refactorResume(sessionId, jdText, payloadResume, providerConfig);
      if (res.success && res.blocks && res.blocks.length > 0) {
        setBlocks(res.blocks);
        setActiveBlockIndex(0);
        setPreviewMode('refactored');
        setCurrentStep(3);
        setMaxReachedStep(prev => Math.max(prev, 3));
      } else {
        const msg = res.message || '生成修改方案失败，请重试';
        alert(msg);
        if (
          res.error_code === 'AUTH_FAILED' ||
          res.error_code === 'API_KEY_MISSING' ||
          res.error_code === 'BASE_URL_INVALID' ||
          res.error_code === 'MODEL_NOT_FOUND'
        ) {
          setIsSettingsOpen(true);
        }
      }
    } catch (err: any) {
      alert(err.message || '网络请求错误');
    } finally {
      setLoadingRefactor(false);
    }
  };

  // 载入历史记录（智能识别岗位匹配会话 vs 独立简历修改会话）
  const handleSelectHistorySession = (session: ResumeSession) => {
    clearFormDraftCache();
    const isDirectEditorSession = (!session.jd_content || !session.jd_content.trim()) && Boolean(session.blocks_json);

    if (isDirectEditorSession && session.blocks_json) {
      try {
        const parsedBlocks = JSON.parse(session.blocks_json);
        if (Array.isArray(parsedBlocks) && parsedBlocks.length > 0) {
          setAppMode('editor');
          setEditorSessionId(session.id);
          setEditorTitle(session.target_title || '个人简历');
          setEditorBlocks(parsedBlocks);
          setEditorActiveIndex(0);
          setEditorIsSaved(Boolean(session.is_saved));
          setEditorVersionName(session.version_name || session.target_title || '');
          return;
        }
      } catch (e) {}
    }

    setAppMode('match');
    setSessionId(session.id);
    setTargetTitle(session.target_title);
    setJdText(session.jd_content);
    setResumeText(session.raw_resume);
    setIsSaved(Boolean(session.is_saved));
    setVersionName(session.version_name || session.target_title || '');
    if (session.diagnosis_json) {
      try {
        setDiagnosis(JSON.parse(session.diagnosis_json));
        setMaxReachedStep(prev => Math.max(prev, 2));
      } catch (e) {}
    }
    if (session.blocks_json) {
      try {
        const parsedBlocks = JSON.parse(session.blocks_json);
        if (Array.isArray(parsedBlocks) && parsedBlocks.length > 0) {
          setBlocks(parsedBlocks);
          setActiveBlockIndex(0);
          setPreviewMode('refactored');
          setCurrentStep(3);
          setMaxReachedStep(3);
          return;
        }
      } catch (e) {}
    }
    setCurrentStep(2);
  };

  const hasKeyConfigured = Boolean(providerConfig.apiKey && providerConfig.apiKey.trim().length > 0);
  const hasMatchResume = blocks.length > 0 || resumeText.trim().length > 10;

  return (
    <div className="h-screen flex flex-col bg-slate-50/70 font-sans text-slate-900 antialiased selection:bg-indigo-100 selection:text-indigo-900 overflow-hidden print:h-auto print:overflow-visible">
      {/* 顶部主导航栏 (全宽通栏铺满) */}
      <Header
        appMode={appMode}
        onAppModeChange={setAppMode}
        currentStep={currentStep}
        maxReachedStep={maxReachedStep}
        onStepChange={(st) => setCurrentStep(st)}
        onOpenSettings={() => setIsSettingsOpen(true)}
        onOpenHistory={() => setIsHistoryOpen(true)}
        hasKeyConfigured={hasKeyConfigured}
        desensitizeEnabled={desensitizeEnabled}
        onToggleDesensitize={setDesensitizeEnabled}
      />

      {/* ==================== 模式一：岗位匹配流程 ==================== */}
      {appMode === 'match' && (
        <>
          {/* 步骤 1：内容录入 */}
          {currentStep === 1 && (
            <main className="flex-1 w-full px-4 sm:px-6 lg:px-8 py-3.5 h-[calc(100vh-3.75rem)] flex flex-col overflow-hidden animate-in fade-in duration-200">
              <Step1Input
                jdText={jdText}
                setJdText={setJdText}
                resumeText={resumeText}
                setResumeText={setResumeText}
                onStartDiagnosis={handleStartDiagnosis}
                onProceedToDirectEditor={handleProceedToDirectEditor}
                loading={loadingDiagnosis}
                providerConfig={providerConfig}
                onOpenSettings={() => setIsSettingsOpen(true)}
                templateId={selectedTemplateId}
                onTemplateChange={handleChangeTemplateId}
                desensitizeEnabled={desensitizeEnabled}
                onToggleDesensitize={setDesensitizeEnabled}
              />
            </main>
          )}

          {/* 步骤 2：匹配分析 */}
          {currentStep === 2 && diagnosis && (
            <main className="flex-1 w-full px-4 sm:px-6 lg:px-8 py-5 h-[calc(100vh-3.75rem)] overflow-y-auto animate-in fade-in duration-200">
              <Step2Diagnosis
                targetTitle={targetTitle}
                diagnosis={diagnosis}
                onProceedToRefactor={handleProceedToRefactor}
                onBackToInput={() => setCurrentStep(1)}
                loadingRefactor={loadingRefactor}
              />
            </main>
          )}

          {/* 步骤 3：分模块协同修改 */}
          {currentStep === 3 && (
            <div className="flex-1 flex flex-col h-[calc(100vh-3.75rem)] overflow-hidden animate-in fade-in duration-200 print:h-auto print:overflow-visible">
              {/* 移动端/小屏顶栏切换 */}
              <div className="lg:hidden bg-white border-b border-slate-200 px-4 py-2 flex items-center justify-around text-xs font-bold no-print shrink-0">
                <button
                  onClick={() => setMobileTab('workflow')}
                  className={`py-1.5 px-4 rounded-lg transition-colors ${
                    mobileTab === 'workflow' ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  工作流操作 ({blocks.length} 模块)
                </button>
                <button
                  onClick={() => setMobileTab('preview')}
                  className={`py-1.5 px-4 rounded-lg transition-colors ${
                    mobileTab === 'preview' ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  A4 简历排版预览
                </button>
              </div>

              <main className="flex-1 w-full px-3 sm:px-5 lg:px-6 py-3 grid grid-cols-1 lg:grid-cols-12 gap-4 h-full overflow-hidden">
                {/* 左侧：步骤控制台 (5 列) */}
                <section className={`lg:col-span-5 flex flex-col h-full bg-white rounded-2xl border border-slate-200/90 p-4 overflow-hidden shadow-sm no-print sidebar-workflow ${
                  mobileTab === 'workflow' ? 'flex' : 'hidden lg:flex'
                }`}>
                  <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
                    <Step3Refactor
                      sessionId={sessionId}
                      targetTitle={targetTitle}
                      blocks={blocks}
                      setBlocks={setBlocks}
                      providerConfig={providerConfig}
                      onBackToDiagnosis={() => setCurrentStep(2)}
                      isSaved={isSaved}
                      versionName={versionName}
                      onSaveFinalized={handleSaveFinalized}
                      onMarkUnsaved={() => setIsSaved(false)}
                      activeBlockIndex={activeBlockIndex}
                      setActiveBlockIndex={setActiveBlockIndex}
                      onOpenSettings={() => setIsSettingsOpen(true)}
                      desensitizeEnabled={desensitizeEnabled}
                    />
                  </div>
                </section>

                {/* 右侧：常驻真实 A4 简历画布 (7 列) */}
                <section className={`lg:col-span-7 h-full flex flex-col overflow-hidden print-canvas-section print:block ${
                  mobileTab === 'preview' ? 'flex' : 'hidden lg:flex'
                }`}>
                  <ResumePreviewCard
                    targetTitle={targetTitle}
                    rawResumeText={resumeText}
                    blocks={blocks}
                    viewMode={previewMode}
                    setViewMode={setPreviewMode}
                    activeBlockIndex={activeBlockIndex}
                    onSelectBlockIndex={setActiveBlockIndex}
                    onReorderBlocks={handleReorderMatchBlocks}
                    templateId={selectedTemplateId}
                    onTemplateChange={handleChangeTemplateId}
                    desensitizeEnabled={desensitizeEnabled}
                    onToggleDesensitize={setDesensitizeEnabled}
                  />
                </section>
              </main>
            </div>
          )}
        </>
      )}

      {/* ==================== 模式二：独立「简历修改」工作台 ==================== */}
      {appMode === 'editor' && (
        <div className="flex-1 flex flex-col h-[calc(100vh-3.75rem)] overflow-hidden animate-in fade-in duration-200 print:h-auto print:overflow-visible">
          {/* 移动端/小屏顶栏切换 */}
          <div className="lg:hidden bg-white border-b border-slate-200 px-4 py-2 flex items-center justify-around text-xs font-bold no-print shrink-0">
            <button
              onClick={() => setMobileTab('workflow')}
              className={`py-1.5 px-4 rounded-lg transition-colors ${
                mobileTab === 'workflow' ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              分模块编辑 ({editorBlocks.length} 模块)
            </button>
            <button
              onClick={() => setMobileTab('preview')}
              className={`py-1.5 px-4 rounded-lg transition-colors ${
                mobileTab === 'preview' ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              A4 简历排版预览
            </button>
          </div>

          <main className="flex-1 w-full px-3 sm:px-5 lg:px-6 py-3 grid grid-cols-1 lg:grid-cols-12 gap-4 h-full overflow-hidden">
            {/* 左侧：独立简历模块编辑器 (5 列) */}
            <section className={`lg:col-span-5 flex flex-col h-full bg-white rounded-2xl border border-slate-200/90 p-4 overflow-hidden shadow-sm no-print sidebar-workflow ${
              mobileTab === 'workflow' ? 'flex' : 'hidden lg:flex'
            }`}>
              <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
                <DirectResumeEditor
                  sessionId={editorSessionId}
                  targetTitle={editorTitle}
                  setTargetTitle={setEditorTitle}
                  blocks={editorBlocks}
                  setBlocks={setEditorBlocks}
                  activeBlockIndex={editorActiveIndex}
                  setActiveBlockIndex={setEditorActiveIndex}
                  providerConfig={providerConfig}
                  onOpenSettings={() => setIsSettingsOpen(true)}
                  isSaved={editorIsSaved}
                  versionName={editorVersionName}
                  onSaveFinalized={handleSaveEditorFinalized}
                  onMarkUnsaved={() => setEditorIsSaved(false)}
                  hasMatchResume={hasMatchResume}
                  onImportFromMatch={handleImportFromMatch}
                  onResetEditor={handleResetEditor}
                  templateId={selectedTemplateId}
                  onTemplateChange={handleChangeTemplateId}
                  desensitizeEnabled={desensitizeEnabled}
                  onToggleDesensitize={setDesensitizeEnabled}
                />
              </div>
            </section>

            {/* 右侧：实时 A4 排版画布 (7 列，支持 4 套模板与纯净导出打印) */}
            <section className={`lg:col-span-7 h-full flex flex-col overflow-hidden print-canvas-section print:block ${
              mobileTab === 'preview' ? 'flex' : 'hidden lg:flex'
            }`}>
              <ResumePreviewCard
                editorMode={true}
                targetTitle={editorTitle}
                rawResumeText=""
                blocks={editorBlocks}
                viewMode="refactored"
                setViewMode={() => {}}
                activeBlockIndex={editorActiveIndex}
                onSelectBlockIndex={setEditorActiveIndex}
                onReorderBlocks={handleReorderEditorBlocks}
                templateId={selectedTemplateId}
                onTemplateChange={handleChangeTemplateId}
                desensitizeEnabled={desensitizeEnabled}
                onToggleDesensitize={setDesensitizeEnabled}
              />
            </section>
          </main>
        </div>
      )}

      {/* 全局非阻塞轻提示 Toast */}
      {globalToast && (
        <div
          className={`no-print fixed top-16 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl shadow-lg border text-xs font-semibold flex items-center gap-2.5 animate-in fade-in ${
            globalToast.type === 'success'
              ? 'bg-emerald-600 text-white border-emerald-500'
              : 'bg-rose-600 text-white border-rose-500'
          }`}
        >
          <span>{globalToast.type === 'success' ? '🌟' : '⚠️'}</span>
          <span>{globalToast.message}</span>
          <button
            type="button"
            onClick={() => setGlobalToast(null)}
            className="text-white/80 hover:text-white text-[11px] ml-1 cursor-pointer"
          >
            关闭
          </button>
        </div>
      )}

      {/* 弹窗集合 */}
      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        config={providerConfig}
        onSave={handleSaveConfig}
      />

      <HistoryModal
        isOpen={isHistoryOpen}
        onClose={() => setIsHistoryOpen(false)}
        onSelectSession={handleSelectHistorySession}
      />

      <ExportModal
        isOpen={isExportOpen}
        onClose={() => setIsExportOpen(false)}
        targetTitle={appMode === 'editor' ? editorTitle : targetTitle}
        blocks={appMode === 'editor' ? editorBlocks : blocks}
      />
    </div>
  );
}

export default App;
