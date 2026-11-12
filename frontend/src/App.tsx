import { useState } from 'react';
import confetti from 'canvas-confetti';
import { Header } from './components/Header';
import { SettingsModal } from './components/SettingsModal';
import { HistoryModal } from './components/HistoryModal';
import { ExportModal } from './components/ExportModal';
import { ResumePreviewCard } from './components/ResumePreviewCard';
import { Step1Input } from './views/Step1Input';
import { Step2Diagnosis } from './views/Step2Diagnosis';
import { Step3Refactor } from './views/Step3Refactor';
import { DEMO_PRESETS } from './lib/presets';
import { desensitizeResume } from './lib/desensitize';
import { analyzeResume, refactorResume, saveSessionFinalized } from './lib/api';
import { ProviderConfig, DiagnosisResult, ResumeBlock, ResumeSession } from './types';

const LOCAL_STORAGE_KEY_CONFIG = 'resume_killer_provider_config';

export function App() {
  const [currentStep, setCurrentStep] = useState<number>(1);
  const [maxReachedStep, setMaxReachedStep] = useState<number>(1);

  // BYOK 配置
  const [providerConfig, setProviderConfig] = useState<ProviderConfig>(() => {
    try {
      const saved = localStorage.getItem(LOCAL_STORAGE_KEY_CONFIG);
      if (saved) return JSON.parse(saved);
    } catch (e) {}
    return {
      provider: 'custom',
      apiKey: '',
      baseUrl: 'http://llm-api.gs.lan/v1',
      modelName: 'glm-5.3-flash',
    };
  });

  // 弹窗
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState<boolean>(false);
  const [isExportOpen, setIsExportOpen] = useState<boolean>(false);

  // 核心业务数据 (默认载入第 1 个 Demo)
  const defaultDemo = DEMO_PRESETS[0];
  const [jdText, setJdText] = useState<string>(defaultDemo.jd_text);
  const [resumeText, setResumeText] = useState<string>(desensitizeResume(defaultDemo.resume_text));
  const [targetTitle, setTargetTitle] = useState<string>(defaultDemo.target_title);

  // 诊断与重构状态
  const [sessionId, setSessionId] = useState<string>('');
  const [diagnosis, setDiagnosis] = useState<DiagnosisResult | null>(null);
  const [blocks, setBlocks] = useState<ResumeBlock[]>([]);
  const [isSaved, setIsSaved] = useState<boolean>(false);
  const [versionName, setVersionName] = useState<string>('');

  // 右侧 A4 预览卡片的视图模式：'refactored' (重构版) 或 'original' (原稿版)
  const [previewMode, setPreviewMode] = useState<'refactored' | 'original'>('original');

  // 小屏幕模式下的 Tab 切换：'workflow' (工作流) 或 'preview' (预览)
  const [mobileTab, setMobileTab] = useState<'workflow' | 'preview'>('workflow');

  // 加载态
  const [loadingDiagnosis, setLoadingDiagnosis] = useState<boolean>(false);
  const [loadingRefactor, setLoadingRefactor] = useState<boolean>(false);

  const handleSaveConfig = (newConfig: ProviderConfig) => {
    setProviderConfig(newConfig);
    try {
      localStorage.setItem(LOCAL_STORAGE_KEY_CONFIG, JSON.stringify(newConfig));
    } catch (e) {}
  };

  // 保存定稿
  const handleSaveFinalized = async (customName?: string) => {
    if (!sessionId) {
      alert('当前暂无可保存的会话');
      return;
    }
    const finalName = customName || versionName || `${targetTitle}_定稿`;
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
        setBlocks(JSON.parse(session.blocks_json));
        setPreviewMode('refactored');
        setCurrentStep(3);
        setMaxReachedStep(3);
        return;
      } catch (e) {}
    }
    setCurrentStep(2);
  };

  const hasKeyConfigured = Boolean(providerConfig.apiKey && providerConfig.apiKey.trim().length > 0);

  return (
    <div className="min-h-screen bg-slate-100/70 flex flex-col font-sans">
      <Header
        currentStep={currentStep}
        onOpenSettings={() => setIsSettingsOpen(true)}
        onOpenHistory={() => setIsHistoryOpen(true)}
        hasKeyConfigured={hasKeyConfigured}
      />

      {/* 移动端/小屏顶栏切换 */}
      <div className="lg:hidden bg-white border-b border-slate-200 px-4 py-2 flex items-center justify-around text-xs font-bold no-print">
        <button
          onClick={() => setMobileTab('workflow')}
          className={`py-1.5 px-4 rounded-lg transition-colors ${
            mobileTab === 'workflow' ? 'bg-indigo-600 text-white' : 'text-slate-600'
          }`}
        >
          🛠️ 工作流操作
        </button>
        <button
          onClick={() => setMobileTab('preview')}
          className={`py-1.5 px-4 rounded-lg transition-colors ${
            mobileTab === 'preview' ? 'bg-indigo-600 text-white' : 'text-slate-600'
          }`}
        >
          📄 简历排版预览
        </button>
      </div>

      {/* 主体分屏工作台 */}
      <main className="flex-1 max-w-[1600px] w-full mx-auto p-3 sm:p-5 lg:p-6 grid grid-cols-1 lg:grid-cols-12 gap-5 h-[calc(100vh-4.5rem)]">
        {/* 左侧：步骤控制台 (5 列) */}
        <section className={`lg:col-span-5 flex flex-col h-full bg-slate-50/80 rounded-2xl border border-slate-200/80 p-4 overflow-hidden shadow-sm no-print sidebar-workflow ${
          mobileTab === 'workflow' ? 'flex' : 'hidden lg:flex'
        }`}>
          {/* 顶部长驻步骤导航切换器 */}
          <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-200 shrink-0">
            <div className="flex items-center gap-1.5 w-full">
              <button
                onClick={() => setCurrentStep(1)}
                className={`flex-1 py-1.5 px-2 rounded-xl text-xs font-bold transition-all text-center ${
                  currentStep === 1
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-200'
                }`}
              >
                1. 意向录入
              </button>

              <button
                onClick={() => maxReachedStep >= 2 && setCurrentStep(2)}
                disabled={maxReachedStep < 2}
                className={`flex-1 py-1.5 px-2 rounded-xl text-xs font-bold transition-all text-center ${
                  currentStep === 2
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : maxReachedStep >= 2
                    ? 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-200'
                    : 'bg-slate-100 text-slate-400 opacity-60 cursor-not-allowed'
                }`}
              >
                2. 靶向体检
              </button>

              <button
                onClick={() => maxReachedStep >= 3 && setCurrentStep(3)}
                disabled={maxReachedStep < 3}
                className={`flex-1 py-1.5 px-2 rounded-xl text-xs font-bold transition-all text-center ${
                  currentStep === 3
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : maxReachedStep >= 3
                    ? 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-200'
                    : 'bg-slate-100 text-slate-400 opacity-60 cursor-not-allowed'
                }`}
              >
                3. 协同精修
              </button>
            </div>
          </div>

          {/* 步骤工作视图 */}
          <div className="flex-1 overflow-y-auto pr-1">
            {currentStep === 1 && (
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
            )}

            {currentStep === 2 && diagnosis && (
              <Step2Diagnosis
                targetTitle={targetTitle}
                diagnosis={diagnosis}
                onProceedToRefactor={handleProceedToRefactor}
                onBackToInput={() => setCurrentStep(1)}
                loadingRefactor={loadingRefactor}
              />
            )}

            {currentStep === 3 && (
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
              />
            )}
          </div>
        </section>

        {/* 右侧：常驻真实 A4 简历画布 (7 列) */}
        <section className={`lg:col-span-7 h-full flex flex-col ${
          mobileTab === 'preview' ? 'flex' : 'hidden lg:flex'
        }`}>
          <ResumePreviewCard
            targetTitle={targetTitle}
            rawResumeText={resumeText}
            blocks={blocks}
            viewMode={previewMode}
            setViewMode={setPreviewMode}
          />
        </section>
      </main>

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
