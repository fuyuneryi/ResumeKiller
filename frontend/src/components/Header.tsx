import React from 'react';
import { Target, Settings, History, FileEdit, Compass } from 'lucide-react';

interface HeaderProps {
  appMode: 'match' | 'editor';
  onAppModeChange: (mode: 'match' | 'editor') => void;
  currentStep: number;
  maxReachedStep?: number;
  onStepChange?: (step: number) => void;
  onOpenSettings: () => void;
  onOpenHistory: () => void;
  hasKeyConfigured: boolean;
}

export const Header: React.FC<HeaderProps> = ({
  appMode,
  onAppModeChange,
  currentStep,
  maxReachedStep = 1,
  onStepChange,
  onOpenSettings,
  onOpenHistory,
  hasKeyConfigured,
}) => {
  const steps = [
    { num: 1, label: '内容录入' },
    { num: 2, label: '匹配分析' },
    { num: 3, label: '简历修改' },
  ];

  return (
    <header className="no-print sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200/90 shadow-2xs">
      <div className="w-full px-3 sm:px-6 lg:px-8 h-13 py-2 flex items-center justify-between gap-2">
        {/* Left: Brand + Primary Mode Switcher */}
        <div className="flex items-center gap-3 shrink-0">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-indigo-600 flex items-center justify-center text-white shadow-xs shadow-indigo-100 shrink-0">
              <Target className="w-4 h-4 text-white" />
            </div>
            <span className="font-bold text-sm text-slate-900 tracking-tight hidden sm:inline">
              ResumeKiller
            </span>
          </div>

          {/* 一级功能模块切换：岗位匹配 vs 独立简历修改 */}
          <div className="flex items-center bg-slate-100/90 p-0.5 rounded-xl border border-slate-200/70 gap-0.5 text-xs">
            <button
              type="button"
              onClick={() => onAppModeChange('match')}
              className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1 rounded-lg transition-all cursor-pointer whitespace-nowrap ${
                appMode === 'match'
                  ? 'bg-white text-indigo-700 font-bold shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60 font-medium'
              }`}
              title="对照目标岗位 JD 进行匹配分析与针对性修改"
            >
              <Compass className={`w-3.5 h-3.5 ${appMode === 'match' ? 'text-indigo-600' : 'text-slate-400'}`} />
              <span>岗位匹配</span>
            </button>

            <button
              type="button"
              onClick={() => onAppModeChange('editor')}
              className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1 rounded-lg transition-all cursor-pointer whitespace-nowrap ${
                appMode === 'editor'
                  ? 'bg-white text-indigo-700 font-bold shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60 font-medium'
              }`}
              title="无需岗位分析，直接分模块修改简历、切换排版与导出"
            >
              <FileEdit className={`w-3.5 h-3.5 ${appMode === 'editor' ? 'text-indigo-600' : 'text-slate-400'}`} />
              <span>简历修改</span>
            </button>
          </div>
        </div>

        {/* Center: Context Stepper or Mode Indicator */}
        {appMode === 'match' ? (
          <div className="hidden lg:flex items-center bg-slate-100/80 p-0.5 rounded-xl border border-slate-200/60 gap-0.5 text-xs">
            {steps.map((st) => {
              const isActive = currentStep === st.num;
              const isClickable = maxReachedStep >= st.num;

              return (
                <button
                  key={st.num}
                  type="button"
                  onClick={() => isClickable && onStepChange?.(st.num)}
                  disabled={!isClickable}
                  className={`flex items-center gap-1.5 px-3 py-1 rounded-lg transition-all whitespace-nowrap ${
                    isActive
                      ? 'bg-white text-indigo-700 font-bold shadow-2xs'
                      : isClickable
                      ? 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60 cursor-pointer font-medium'
                      : 'text-slate-400 cursor-not-allowed opacity-50'
                  }`}
                >
                  <span className={`text-[10px] font-mono px-1 py-0.2 rounded font-semibold ${
                    isActive ? 'bg-indigo-50 text-indigo-700' : 'text-slate-400'
                  }`}>
                    0{st.num}
                  </span>
                  <span>{st.label}</span>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="hidden lg:flex items-center gap-2 px-3.5 py-1 rounded-full bg-indigo-50/70 border border-indigo-100 text-[11px] font-medium text-indigo-700 whitespace-nowrap">
            <span className="w-1.5 h-1.5 rounded-full bg-indigo-500"></span>
            <span>独立简历编辑模式 · 无需岗位分析，实时排版与导出</span>
          </div>
        )}

        {/* Right utility actions */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={onOpenHistory}
            className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-slate-700 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors border border-slate-200 shadow-2xs whitespace-nowrap cursor-pointer"
            title="查看历史记录与已保存定稿"
          >
            <History className="w-3.5 h-3.5 text-slate-500" />
            <span className="hidden sm:inline">历史记录</span>
          </button>

          <button
            onClick={onOpenSettings}
            className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-semibold rounded-lg transition-all border shadow-2xs whitespace-nowrap cursor-pointer ${
              hasKeyConfigured
                ? 'bg-slate-50 text-slate-700 hover:bg-slate-100 border-slate-200'
                : 'bg-amber-500 hover:bg-amber-600 text-white border-amber-600 animate-pulse'
            }`}
          >
            <Settings className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{hasKeyConfigured ? '模型配置' : '配置 API Key'}</span>
            {!hasKeyConfigured && (
              <span className="w-1.5 h-1.5 rounded-full bg-white"></span>
            )}
          </button>
        </div>
      </div>
    </header>
  );
};
