import { useState, useEffect } from 'react';
import confetti from 'canvas-confetti';
import { Header } from './components/Header';
import { SettingsModal } from './components/SettingsModal';
import { HistoryModal } from './components/HistoryModal';
import { ExportModal } from './components/ExportModal';
import { Step1Input } from './views/Step1Input';
import { Step2Diagnosis } from './views/Step2Diagnosis';
import { Step3Refactor } from './views/Step3Refactor';
import { ResumePreviewCard } from './components/ResumePreviewCard';
import { ProviderConfig, DiagnosisResult, ResumeBlock, ResumeSession } from './types';
import { getStoredConfig, saveStoredConfig } from './lib/storage';
import { analyzeResume, refactorResume, saveSessionFinalized } from './lib/api';

export function App() {
  // 全局配置与状态
  const [providerConfig, setProviderConfig] = useState<ProviderConfig>(getStoredConfig());
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [isExportOpen, setIsExportOpen] = useState(false);

  // 流程三部曲控制
  const [currentStep, setCurrentStep] = useState<number>(1);
  const [maxReachedStep, setMaxReachedStep] = useState<number>(1);

  // 核心会话与数据
  const [sessionId, setSessionId] = useState<string>('');
  const [targetTitle, setTargetTitle] = useState<string>('');
  const [jdText, setJdText] = useState<string>('');
  const [resumeText, setResumeText] = useState<string>('');
  const [diagnosis, setDiagnosis] = useState<DiagnosisResult | null>(null);
  const [blocks, setBlocks] = useState<ResumeBlock[]>([]);
  const [activeBlockIndex, setActiveBlockIndex] = useState<number>(0);

  // 保存与定稿状态
  const [isSaved, setIsSaved] = useState<boolean>(false);
  const [versionName, setVersionName] = useState<string>('');

  // 预览模式
  const [previewMode, setPreviewMode] = useState<'refactored' | 'original'>('original');

  // 移动端分屏切换 (步骤 3 时)
  const [mobileTab, setMobileTab] = useState<'workflow' | 'preview'>('workflow');

  // Loading 状态
  const [loadingDiagnosis, setLoadingDiagnosis] = useState(false);
  const [loadingRefactor, setLoadingRefactor] = useState(false);

  // 自动弹出设置
  useEffect(() => {
    if (!providerConfig.apiKey) {
      setIsSettingsOpen(true);
    }
  }, [providerConfig.apiKey]);

  const handleSaveConfig = (cfg: ProviderConfig) => {
    setProviderConfig(cfg);
    saveStoredConfig(cfg);
    setIsSettingsOpen(false);
  };

  // 保存定稿
  const handleSaveFinalized = async (customName?: string) => {
    if (!sessionId) {
      alert('当前会话尚未初始化，无法保存定稿');
      return;
    }
    const finalName = customName?.trim() || versionName || `${targetTitle || '靶向简历'}_定稿`;
    try {
      const res = await saveSessionFinalized(sessionId, finalName, blocks);
      if (res.success) {
        setIsSaved(true);
        setVersionName(finalName);
        confetti({ particleCount: 60, spread: 50, origin: { y: 0.6 } });
        alert(`🌟 已成功单独保存为正式定稿：「${finalName}」！\n您可以在右上角「历史记录 - 🌟 已保存定稿」中随时查看与导出。`);
      } else {
        alert(res.message || '保存失败');
      }
    } catch (err: any) {
      alert(err.message || '网络请求错误');
    }
  };

  // 开始体检
  const handleStartDiagnosis = async () => {
    if (!providerConfig.apiKey) {
      setIsSettingsOpen(true);
      return;
    }
    setLoadingDiagnosis(true);
    setIsSaved(false);
    setVersionName('');
    try {
      const res = await analyzeResume(jdText, resumeText, providerConfig);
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
        setCurrentStep(2);
        setMaxReachedStep(prev => Math.max(prev, 2));
      } else {
        alert(res.message || '体检诊断失败，请检查配置或重试');
      }
    } catch (err: any) {
      alert(err.message || '网络请求错误');
    } finally {
      setLoadingDiagnosis(false);
    }
  };

  // 开始重构
  const handleProceedToRefactor = async () => {
    if (!providerConfig.apiKey) {
      setIsSettingsOpen(true);
      return;
    }
    setLoadingRefactor(true);
    setIsSaved(false);
    setVersionName('');
    try {
      const res = await refactorResume(sessionId, jdText, resumeText, providerConfig);
      if (res.success && res.blocks && res.blocks.length > 0) {
        setBlocks(res.blocks);
        setActiveBlockIndex(0);
        setPreviewMode('refactored'); // 自动切到重构预览
        setCurrentStep(3);
        setMaxReachedStep(prev => Math.max(prev, 3));
      } else {
        alert(res.message || '重构生成失败（未生成有效模块），请重试');
      }
    } catch (err: any) {
      alert(err.message || '网络请求错误');
    } finally {
      setLoadingRefactor(false);
    }
  };

  // 载入历史记录
  const handleSelectHistorySession = (session: ResumeSession) => {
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

  return (
    <div className="h-screen flex flex-col bg-slate-50/70 font-sans text-slate-900 antialiased selection:bg-indigo-100 selection:text-indigo-900 overflow-hidden print:h-auto print:overflow-visible">
      {/* 顶部主导航栏 (全宽通栏铺满) */}
      <Header
        currentStep={currentStep}
        maxReachedStep={maxReachedStep}
        onStepChange={(st) => setCurrentStep(st)}
        onOpenSettings={() => setIsSettingsOpen(true)}
        onOpenHistory={() => setIsHistoryOpen(true)}
        hasKeyConfigured={hasKeyConfigured}
      />

      {/* 步骤 1：意向录入 (全屏铺满双栏，高度自适应，零多余空白) */}
      {currentStep === 1 && (
        <main className="flex-1 w-full px-4 sm:px-6 lg:px-8 py-3.5 h-[calc(100vh-3.75rem)] flex flex-col overflow-hidden animate-in fade-in duration-200">
          <Step1Input
            jdText={jdText}
            setJdText={setJdText}
            resumeText={resumeText}
            setResumeText={setResumeText}
            onStartDiagnosis={handleStartDiagnosis}
            loading={loadingDiagnosis}
            providerConfig={providerConfig}
            onOpenSettings={() => setIsSettingsOpen(true)}
          />
        </main>
      )}

      {/* 步骤 2：靶向体检 (全屏通栏战报，视野开阔) */}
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

      {/* 步骤 3：双栏协同重构 (全屏铺满黄金协同分屏) */}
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
              />
            </section>
          </main>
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
        targetTitle={targetTitle}
        blocks={blocks}
      />
    </div>
  );
}

export default App;
