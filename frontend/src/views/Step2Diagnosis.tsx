import React from 'react';
import { Lightbulb, ArrowRight, RotateCcw, ShieldAlert, Loader2, Sparkles } from 'lucide-react';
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
  const score = diagnosis.match_score || 60;

  const getScoreTheme = (s: number) => {
    if (s >= 85) return { text: 'text-emerald-600', bg: 'bg-emerald-50', border: 'border-emerald-200' };
    if (s >= 70) return { text: 'text-blue-600', bg: 'bg-blue-50', border: 'border-blue-200' };
    if (s >= 50) return { text: 'text-amber-600', bg: 'bg-amber-50', border: 'border-amber-200' };
    return { text: 'text-rose-600', bg: 'bg-rose-50', border: 'border-rose-200' };
  };

  const theme = getScoreTheme(score);

  return (
    <div className="space-y-4">
      {/* 契合度评分卡 */}
      <div className={`p-4 rounded-2xl ${theme.bg} ${theme.border} border shadow-sm flex items-center justify-between gap-4`}>
        <div>
          <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-white/80 text-slate-700 border">
              岗位：{targetTitle}
            </span>
            {diagnosis.matched_domain && (
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
                📚 已对标知识库：{diagnosis.matched_domain}
              </span>
            )}
            <span className="text-xs font-semibold text-slate-600">契合度诊断结果</span>
          </div>
          <p className="text-xs text-slate-700 leading-relaxed font-sans">
            <b>HR 毒舌第一印象：</b>“{diagnosis.hr_first_impression}”
          </p>
        </div>

        <div className="text-right shrink-0">
          <div className={`text-4xl font-black font-mono tracking-tight ${theme.text}`}>
            {score}
            <span className="text-xs font-bold text-slate-400">/100</span>
          </div>
          <span className="text-[11px] font-semibold text-slate-500">{diagnosis.match_level}</span>
        </div>
      </div>

      {/* 三大秒拒致命硬伤 */}
      <div className="bg-white p-4 rounded-2xl border border-rose-100 shadow-sm space-y-3">
        <div className="flex items-center gap-2 pb-2 border-b border-rose-100">
          <div className="w-6 h-6 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
            <ShieldAlert className="w-4 h-4" />
          </div>
          <div>
            <h3 className="font-bold text-xs text-slate-900">三大秒拒致命硬伤 (需彻底重构)</h3>
            <p className="text-[10px] text-rose-500">直击初筛被淘汰的直接导火索</p>
          </div>
        </div>

        <div className="space-y-2">
          {diagnosis.critical_flaws.map((flaw, idx) => (
            <div
              key={idx}
              className="p-2.5 rounded-xl bg-rose-50/50 border border-rose-100 text-xs text-slate-800 leading-relaxed flex items-start gap-2"
            >
              <span className="w-4 h-4 rounded-full bg-rose-200 text-rose-800 font-bold text-[10px] flex items-center justify-center shrink-0 mt-0.5">
                {idx + 1}
              </span>
              <div className="flex-1 font-sans">{flaw}</div>
            </div>
          ))}
        </div>
      </div>

      {/* 业务团队隐性考核痛点 */}
      <div className="bg-white p-4 rounded-2xl border border-amber-100 shadow-sm space-y-3">
        <div className="flex items-center gap-2 pb-2 border-b border-amber-100">
          <div className="w-6 h-6 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
            <Lightbulb className="w-4 h-4" />
          </div>
          <div>
            <h3 className="font-bold text-xs text-slate-900">业务团队隐性考核痛点 (提分潜规则)</h3>
            <p className="text-[10px] text-amber-600">JD 没明写但主管极度关注的考察维度</p>
          </div>
        </div>

        <div className="space-y-2">
          {diagnosis.hidden_expectations.map((exp, idx) => (
            <div
              key={idx}
              className="p-2.5 rounded-xl bg-amber-50/50 border border-amber-100 text-xs text-slate-800 leading-relaxed flex items-start gap-2"
            >
              <span className="w-4 h-4 rounded-full bg-amber-200 text-amber-800 font-bold text-[10px] flex items-center justify-center shrink-0 mt-0.5">
                ★
              </span>
              <div className="flex-1 font-sans">{exp}</div>
            </div>
          ))}
        </div>
      </div>

      {/* 底部操作条 */}
      <div className="flex items-center justify-between gap-3 pt-2">
        <button
          onClick={onBackToInput}
          disabled={loadingRefactor}
          className="px-3.5 py-2.5 rounded-xl text-xs font-semibold text-slate-600 hover:text-slate-800 hover:bg-slate-100 flex items-center gap-1.5 transition-colors"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>返回修改底稿</span>
        </button>

        <button
          onClick={onProceedToRefactor}
          disabled={loadingRefactor}
          className="flex-1 py-3 px-6 rounded-xl font-bold text-xs sm:text-sm text-white bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 shadow-md shadow-indigo-300/50 disabled:opacity-50 flex items-center justify-center gap-2 transition-all transform active:scale-[0.99]"
        >
          {loadingRefactor ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>STAR 量化结构化重构中...</span>
            </>
          ) : (
            <>
              <Sparkles className="w-4 h-4" />
              <span>一键对标重构新简历 (生成右侧 A4 画布)</span>
              <ArrowRight className="w-4 h-4" />
            </>
          )}
        </button>
      </div>
    </div>
  );
};
