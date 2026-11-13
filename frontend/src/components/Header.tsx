import React from 'react';
import { Target, Settings, History } from 'lucide-react';

interface HeaderProps {
  currentStep: number;
  maxReachedStep?: number;
  onStepChange?: (step: number) => void;
  onOpenSettings: () => void;
  onOpenHistory: () => void;
  hasKeyConfigured: boolean;
}

export const Header: React.FC<HeaderProps> = ({
  currentStep,
  maxReachedStep = 1,
  onStepChange,
  onOpenSettings,
  onOpenHistory,
  hasKeyConfigured,
}) => {
  const steps = [
    { num: 1, label: '意向录入' },
    { num: 2, label: '靶向体检' },
    { num: 3, label: '双栏协同重构' },
  ];

  return (
    <header className="no-print sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200/90 shadow-2xs">
      <div className="w-full px-4 sm:px-6 lg:px-8 h-13 py-2 flex items-center justify-between">
        {/* Brand */}
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-lg bg-indigo-600 flex items-center justify-center text-white shadow-xs shadow-indigo-100">
            <Target className="w-4 h-4 text-white" />
          </div>
          <div className="flex items-center gap-2">
            <span className="font-bold text-sm text-slate-900 tracking-tight">ResumeKiller</span>
            <span className="text-[10px] font-semibold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-full border border-indigo-200/80">
              靶向狙击器
            </span>
          </div>
        </div>

        {/* Step Stepper Navigation in Header */}
        <div className="hidden md:flex items-center bg-slate-100/80 p-0.5 rounded-xl border border-slate-200/60 gap-0.5 text-xs">
          {steps.map((st) => {
            const isActive = currentStep === st.num;
            const isClickable = maxReachedStep >= st.num;

            return (
              <button
                key={st.num}
                type="button"
                onClick={() => isClickable && onStepChange?.(st.num)}
                disabled={!isClickable}
                className={`flex items-center gap-1.5 px-3 py-1 rounded-lg transition-all ${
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

        {/* Right utility actions */}
        <div className="flex items-center gap-2">
          <button
            onClick={onOpenHistory}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors border border-slate-200 shadow-2xs"
            title="查看历史记录与已保存定稿"
          >
            <History className="w-3.5 h-3.5 text-slate-500" />
            <span>历史记录</span>
          </button>

          <button
            onClick={onOpenSettings}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-all border shadow-2xs ${
              hasKeyConfigured
                ? 'bg-slate-50 text-slate-700 hover:bg-slate-100 border-slate-200'
                : 'bg-amber-500 hover:bg-amber-600 text-white border-amber-600 animate-pulse'
            }`}
          >
            <Settings className="w-3.5 h-3.5" />
            <span>{hasKeyConfigured ? '模型配置' : '配置 API Key'}</span>
            {!hasKeyConfigured && (
              <span className="w-1.5 h-1.5 rounded-full bg-white"></span>
            )}
          </button>
        </div>
      </div>
    </header>
  );
};
