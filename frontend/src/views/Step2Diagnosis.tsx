import React from 'react';
import { ArrowRight, RotateCcw, Loader2, Sparkles, AlertTriangle, Lightbulb } from 'lucide-react';
import { DiagnosisResult } from '../types';

interface Step2DiagnosisProps {
  targetTitle: string;
  diagnosis: DiagnosisResult;
  onProceedToRefactor: () => void;
  onBackToInput: () => void;
  loadingRefactor: boolean;
}

export const Step2Diagnosis: React.FC<Step2DiagnosisProps> = ({
  targetTitle,
  diagnosis,
  onProceedToRefactor,
  onBackToInput,
  loadingRefactor,
}) => {
  const score = diagnosis.match_score ?? 60;

  // 评分等级色彩风格
  const getScoreBadge = () => {
    if (score >= 80) {
      return {
        text: 'text-emerald-700',
        bg: 'bg-emerald-50 border-emerald-200',
        label: diagnosis.match_level || '高度契合',
      };
    }
    if (score >= 60) {
      return {
        text: 'text-indigo-700',
        bg: 'bg-indigo-50 border-indigo-200',
        label: diagnosis.match_level || '部分契合 / 需提分',
      };
    }
    return {
      text: 'text-rose-700',
      bg: 'bg-rose-50 border-rose-200',
      label: diagnosis.match_level || '契合度低 / 需重点攻坚',
    };
  };

  const badge = getScoreBadge();

  return (
    <div className="flex flex-col h-full w-full gap-4 overflow-y-auto pr-1">
      {/* 头部：契合度战报卡片 (通栏铺满) */}
      <div className="bg-white p-5 rounded-xl border border-slate-200/90 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-5 shrink-0">
        <div className="space-y-2.5 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold px-3 py-1 rounded-md bg-slate-100 text-slate-800 border border-slate-200">
              🎯 目标岗位：{targetTitle}
            </span>
            {diagnosis.matched_domain && (
              <span className="text-xs font-semibold px-3 py-1 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-100">
                知识库领域：{diagnosis.matched_domain}
              </span>
            )}
          </div>

          <div className="border-l-3 border-indigo-600 pl-3.5 py-0.5">
            <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-0.5">
              HR / 猎头第一眼直击洞察
            </div>
            <p className="text-sm font-medium text-slate-800 leading-relaxed">
              “{diagnosis.hr_first_impression}”
            </p>
          </div>
        </div>

        {/* 分数大罗盘 */}
        <div className="flex items-center gap-4 shrink-0 p-3.5 bg-slate-50/90 rounded-xl border border-slate-200/80">
          <div className="text-right">
            <div className="text-3xl font-extrabold font-mono tracking-tight text-slate-900 leading-none">
              {score}
              <span className="text-xs font-medium text-slate-400 ml-1">/100</span>
            </div>
            <div className="text-[11px] text-slate-500 mt-1">人岗匹配指数</div>
          </div>
          <div className={`px-3 py-2 rounded-lg border text-center font-bold text-xs ${badge.bg} ${badge.text}`}>
            {badge.label}
          </div>
        </div>
      </div>

      {/* 两列排布：硬伤 vs 隐性痛点 (充满中间区域) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 flex-1">
        {/* 左栏：三大致命秒拒硬伤 (红/橙高对比卡) */}
        <div className="bg-white p-5 rounded-xl border border-rose-100 shadow-2xs flex flex-col space-y-3.5">
          <div className="flex items-center justify-between pb-2.5 border-b border-rose-100 shrink-0">
            <div className="flex items-center gap-2">
              <div className="w-6 h-6 rounded-md bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-600">
                <AlertTriangle className="w-3.5 h-3.5" />
              </div>
              <h3 className="font-bold text-xs text-slate-900">三大秒拒硬伤 (初筛淘汰触发点)</h3>
            </div>
            <span className="text-[11px] font-semibold text-rose-600 bg-rose-50 px-2.5 py-0.5 rounded-full border border-rose-200/60">
              需重点重构
            </span>
          </div>

          <div className="space-y-2.5 flex-1 overflow-y-auto pr-1">
            {diagnosis.critical_flaws.map((flaw, idx) => (
              <div
                key={idx}
                className="p-3.5 rounded-lg bg-rose-50/30 border border-rose-100/80 hover:border-rose-200 transition-colors text-xs text-slate-800 leading-relaxed flex items-start gap-3"
              >
                <span className="font-mono text-xs font-extrabold text-rose-600 bg-rose-100/90 px-2 py-0.5 rounded shrink-0 mt-0.5">
                  0{idx + 1}
                </span>
                <div className="flex-1 font-medium">{flaw}</div>
              </div>
            ))}
          </div>
        </div>

        {/* 右栏：业务团队隐性痛点与考核潜台词 (蓝/靛高对比卡) */}
        <div className="bg-white p-5 rounded-xl border border-sky-100 shadow-2xs flex flex-col space-y-3.5">
          <div className="flex items-center justify-between pb-2.5 border-b border-sky-100 shrink-0">
            <div className="flex items-center gap-2">
              <div className="w-6 h-6 rounded-md bg-sky-50 border border-sky-200 flex items-center justify-center text-sky-600">
                <Lightbulb className="w-3.5 h-3.5" />
              </div>
              <h3 className="font-bold text-xs text-slate-900">业务团队隐性考核 (提分暗线)</h3>
            </div>
            <span className="text-[11px] font-semibold text-sky-700 bg-sky-50 px-2.5 py-0.5 rounded-full border border-sky-200/60">
              主管面试考点
            </span>
          </div>

          <div className="space-y-2.5 flex-1 overflow-y-auto pr-1">
            {diagnosis.hidden_expectations.map((exp, idx) => (
              <div
                key={idx}
                className="p-3.5 rounded-lg bg-sky-50/30 border border-sky-100/80 hover:border-sky-200 transition-colors text-xs text-slate-800 leading-relaxed flex items-start gap-3"
              >
                <span className="font-mono text-xs font-extrabold text-sky-600 bg-sky-100/90 px-2 py-0.5 rounded shrink-0 mt-0.5">
                  ★
                </span>
                <div className="flex-1 font-medium">{exp}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 底部操作条 (与卡片平齐) */}
      <div className="bg-white p-3.5 rounded-xl border border-slate-200/90 shadow-2xs flex items-center justify-between gap-4 shrink-0">
        <button
          onClick={onBackToInput}
          disabled={loadingRefactor}
          className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-100 flex items-center gap-1.5 transition-colors border border-slate-200"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>返回修改底稿</span>
        </button>

        <button
          onClick={onProceedToRefactor}
          disabled={loadingRefactor}
          className="py-2.5 px-7 rounded-xl font-bold text-xs sm:text-sm text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 flex items-center justify-center gap-2 transition-all shadow-sm shadow-indigo-100 active:scale-[0.99] cursor-pointer"
        >
          {loadingRefactor ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin text-white" />
              <span>STAR 框架智能重构中 (破除硬伤)...</span>
            </>
          ) : (
            <>
              <Sparkles className="w-4 h-4 text-indigo-100" />
              <span>进入双栏协同重构 (按 STAR 法则重写)</span>
              <ArrowRight className="w-4 h-4 text-indigo-100" />
            </>
          )}
        </button>
      </div>
    </div>
  );
};
