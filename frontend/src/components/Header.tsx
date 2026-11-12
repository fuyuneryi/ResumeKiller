import React from 'react';
import { Target, Settings, History } from 'lucide-react';

interface HeaderProps {
  currentStep: number;
  onOpenSettings: () => void;
  onOpenHistory: () => void;
  hasKeyConfigured: boolean;
}

export const Header: React.FC<HeaderProps> = ({
  currentStep,
  onOpenSettings,
  onOpenHistory,
  hasKeyConfigured,
}) => {
  return (
    <header className="no-print sticky top-0 z-40 bg-white/80 backdrop-blur-md border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        {/* Logo 区域 */}
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-indigo-600 to-violet-500 flex items-center justify-center text-white shadow-md shadow-indigo-100">
            <Target className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-bold text-lg text-slate-900 tracking-tight">ResumeKiller</span>
              <span className="text-[11px] font-semibold bg-indigo-50 text-indigo-600 px-2 py-0.5 rounded-full border border-indigo-100">
                靶向狙击器
              </span>
            </div>
            <p className="text-xs text-slate-500 hidden sm:block">针对目标岗位 JD · 诊断秒拒硬伤 · 结构化 STAR 靶向重构</p>
          </div>
        </div>

        {/* 步骤条 */}
        <div className="hidden md:flex items-center gap-2 text-sm">
          <div className={`flex items-center gap-1.5 px-3 py-1 rounded-full font-medium transition-colors ${
            currentStep === 1 ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-500 bg-slate-100'
          }`}>
            <span className="w-5 h-5 rounded-full bg-black/10 flex items-center justify-center text-xs">1</span>
            意向录入
          </div>
          <span className="text-slate-300">/</span>
          <div className={`flex items-center gap-1.5 px-3 py-1 rounded-full font-medium transition-colors ${
            currentStep === 2 ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-500 bg-slate-100'
          }`}>
            <span className="w-5 h-5 rounded-full bg-black/10 flex items-center justify-center text-xs">2</span>
            靶向体检
          </div>
          <span className="text-slate-300">/</span>
          <div className={`flex items-center gap-1.5 px-3 py-1 rounded-full font-medium transition-colors ${
            currentStep === 3 ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-500 bg-slate-100'
          }`}>
            <span className="w-5 h-5 rounded-full bg-black/10 flex items-center justify-center text-xs">3</span>
            双栏协同重构
          </div>
        </div>

        {/* 右侧操作区 */}
        <div className="flex items-center gap-2">
          <button
            onClick={onOpenHistory}
            className="flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-all"
            title="历史生成会话"
          >
            <History className="w-4 h-4" />
            <span className="hidden sm:inline">历史记录</span>
          </button>

          <button
            onClick={onOpenSettings}
            className={`flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium rounded-lg transition-all ${
              hasKeyConfigured
                ? 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                : 'bg-amber-50 text-amber-700 border border-amber-200 hover:bg-amber-100 animate-pulse'
            }`}
          >
            <Settings className="w-4 h-4" />
            <span className="hidden sm:inline">{hasKeyConfigured ? '模型配置' : '请先配置 Key'}</span>
            {!hasKeyConfigured && (
              <span className="w-2 h-2 rounded-full bg-amber-500"></span>
            )}
          </button>
        </div>
      </div>
    </header>
  );
};
