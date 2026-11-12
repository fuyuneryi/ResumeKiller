import React, { useState, useRef } from 'react';
import { Upload, Shield, Sparkles, AlertCircle, Loader2, Target, ArrowRight, Camera, Check } from 'lucide-react';
import { DEMO_PRESETS } from '../lib/presets';
import { desensitizeResume } from '../lib/desensitize';
import { parseResumeFile, parseJdImage } from '../lib/api';
import { ProviderConfig } from '../types';

interface Step1InputProps {
  jdText: string;
  setJdText: (text: string) => void;
  resumeText: string;
  setResumeText: (text: string) => void;
  onStartDiagnosis: () => void;
  loading: boolean;
  providerConfig: ProviderConfig;
  onOpenSettings: () => void;
}

export const Step1Input: React.FC<Step1InputProps> = ({
  jdText,
  setJdText,
  resumeText,
  setResumeText,
  onStartDiagnosis,
  loading,
  providerConfig,
  onOpenSettings,
}) => {
  const [activeDemo, setActiveDemo] = useState<string>('ai_pm');
  const [desensitizeEnabled, setDesensitizeEnabled] = useState<boolean>(true);

  // 简历文件上传状态
  const [uploadingResume, setUploadingResume] = useState<boolean>(false);
  const [resumeUploadError, setResumeUploadError] = useState<string | null>(null);
  const resumeFileInputRef = useRef<HTMLInputElement>(null);

  // 截图提取 JD 状态
  const [parsingImage, setParsingImage] = useState<boolean>(false);
  const [imageError, setImageError] = useState<string | null>(null);
  const [imageSuccessHint, setImageSuccessHint] = useState<string | null>(null);
  const imageFileInputRef = useRef<HTMLInputElement>(null);

  // 一键载入预设
  const handleLoadPreset = (key: string) => {
    const preset = DEMO_PRESETS.find(p => p.key === key);
    if (!preset) return;
    setActiveDemo(key);
    setJdText(preset.jd_text);
    const finalResume = desensitizeEnabled ? desensitizeResume(preset.resume_text) : preset.resume_text;
    setResumeText(finalResume);
    setResumeUploadError(null);
    setImageError(null);
  };

  // 处理截图图片解析 (核心函数：支持文件选择与直接 Ctrl+V 粘贴)
  const processJdImageFile = async (file: File | Blob) => {
    if (!providerConfig.apiKey) {
      alert('请先配置并验证模型 API Key');
      onOpenSettings();
      return;
    }

    setParsingImage(true);
    setImageError(null);
    setImageSuccessHint(null);

    try {
      const res = await parseJdImage(file, providerConfig);
      if (res.success && res.text) {
        setJdText(res.text);
        setActiveDemo('');
        setImageSuccessHint('截图识别成功，已提取岗位需求！');
        setTimeout(() => setImageSuccessHint(null), 3000);
      } else {
        setImageError(res.message || '截图识别失败');
      }
    } catch (err: any) {
      setImageError(err.message || '请求超时或网络异常');
    } finally {
      setParsingImage(false);
      if (imageFileInputRef.current) imageFileInputRef.current.value = '';
    }
  };

  // 监听 JD 文本框 Ctrl+V 粘贴图片事件
  const handleJdPaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;

    for (let i = 0; i < items.length; i++) {
      if (items[i].type.indexOf('image') !== -1) {
        const file = items[i].getAsFile();
        if (file) {
          e.preventDefault(); // 阻止默认的不可见粘贴
          processJdImageFile(file);
          return;
        }
      }
    }
  };

  // 点击选择图片上传
  const handleImageFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      processJdImageFile(file);
    }
  };

  // 处理简历文件解析
  const handleResumeFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadingResume(true);
    setResumeUploadError(null);
    try {
      const res = await parseResumeFile(file);
      if (res.success && res.text) {
        let text = res.text;
        if (desensitizeEnabled) {
          text = desensitizeResume(text);
        }
        setResumeText(text);
        setActiveDemo('');
      } else {
        setResumeUploadError(res.message || '文件解析失败，请尝试直接复制粘贴');
      }
    } catch (err: any) {
      setResumeUploadError(err.message || '解析服务异常');
    } finally {
      setUploadingResume(false);
      if (resumeFileInputRef.current) resumeFileInputRef.current.value = '';
    }
  };

  const handleToggleDesensitize = (enabled: boolean) => {
    setDesensitizeEnabled(enabled);
    if (enabled && resumeText) {
      setResumeText(desensitizeResume(resumeText));
    }
  };

  const isReady = jdText.trim().length > 10 && resumeText.trim().length > 10;

  return (
    <div className="space-y-4">
      {/* 预设 Demo 胶囊选择器 */}
      <div className="bg-white p-3.5 rounded-2xl border border-slate-200/80 shadow-sm">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
            <Sparkles className="w-3.5 h-3.5 text-amber-500" />
            <span>极速体验预设 Demo</span>
          </div>
          <span className="text-[11px] text-slate-400">点击即刻在右侧预览</span>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {DEMO_PRESETS.map((preset) => (
            <button
              key={preset.key}
              onClick={() => handleLoadPreset(preset.key)}
              className={`p-2 rounded-xl text-left border transition-all ${
                activeDemo === preset.key
                  ? 'border-indigo-500 bg-indigo-50/60 ring-1 ring-indigo-500 text-indigo-900'
                  : 'border-slate-200 hover:border-slate-300 bg-slate-50 text-slate-700'
              }`}
            >
              <div className="text-[10px] font-semibold text-indigo-600 truncate">{preset.tag}</div>
              <div className="text-xs font-bold truncate mt-0.5">{preset.target_title}</div>
            </button>
          ))}
        </div>
      </div>

      {/* 目标岗位 JD 录入 (带截图直接读取与 Ctrl+V 粘贴) */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-sm relative">
        <div className="flex items-center justify-between mb-2">
          <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-indigo-600"></span>
            目标岗位 JD (招聘需求)
          </label>

          <div className="flex items-center gap-2">
            {/* 隐藏的图片输入框 */}
            <input
              type="file"
              ref={imageFileInputRef}
              onChange={handleImageFileChange}
              accept="image/*"
              className="hidden"
            />

            {/* 截图提取按钮 */}
            <button
              type="button"
              onClick={() => imageFileInputRef.current?.click()}
              disabled={parsingImage}
              className="px-2 py-1 text-[11px] font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-lg flex items-center gap-1 transition-colors disabled:opacity-50"
              title="支持选择图片文件，或直接在框内 Ctrl+V 粘贴截图"
            >
              <Camera className="w-3.5 h-3.5 text-indigo-600" />
              <span>{parsingImage ? '识别中...' : '截图识别 / 粘贴'}</span>
            </button>

            <span className="text-[11px] text-slate-400 font-mono">{jdText.length} 字</span>
          </div>
        </div>

        {/* 提示文案 */}
        <p className="text-[11px] text-slate-400 mb-2">
          💡 支持直接在此文本框内 <b>Ctrl + V 粘贴招聘截图</b>，AI 将自动提取职位要求
        </p>

        {/* 截图识别状态横幅 */}
        {parsingImage && (
          <div className="p-3 mb-2 rounded-xl bg-indigo-50/80 border border-indigo-200 text-xs text-indigo-700 flex items-center gap-2 animate-pulse">
            <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
            <span>AI 视觉正在提取图片中的岗位名称、职责与任职要求...</span>
          </div>
        )}

        {imageSuccessHint && (
          <div className="p-2 mb-2 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-700 flex items-center gap-1.5">
            <Check className="w-4 h-4 text-emerald-600" />
            <span>{imageSuccessHint}</span>
          </div>
        )}

        {imageError && (
          <div className="p-2.5 mb-2 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-start gap-1.5">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <div className="flex-1">{imageError}</div>
          </div>
        )}

        <textarea
          rows={5}
          value={jdText}
          onChange={(e) => {
            setJdText(e.target.value);
            setActiveDemo('');
          }}
          onPaste={handleJdPaste}
          placeholder="可直接 Ctrl + V 粘贴微信/网页岗位截图，或粘贴 JD 招聘文字描述..."
          className="w-full text-xs sm:text-sm p-3 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 leading-relaxed resize-none bg-slate-50/50 focus:bg-white transition-colors"
        />
      </div>

      {/* 原始简历底稿录入 */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-sm">
        <div className="flex items-center justify-between mb-2">
          <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-600"></span>
            个人原始简历底稿
          </label>
          <div className="flex items-center gap-2">
            <label className="flex items-center gap-1 text-[11px] text-slate-600 bg-slate-100 hover:bg-slate-200 px-2 py-0.5 rounded cursor-pointer">
              <Shield className={`w-3 h-3 ${desensitizeEnabled ? 'text-emerald-600' : 'text-slate-400'}`} />
              <span>隐私脱敏</span>
              <input
                type="checkbox"
                checked={desensitizeEnabled}
                onChange={(e) => handleToggleDesensitize(e.target.checked)}
                className="w-3 h-3 rounded"
              />
            </label>
            <span className="text-[11px] text-slate-400 font-mono">{resumeText.length} 字</span>
          </div>
        </div>

        {/* 上传解析栏 */}
        <div className="mb-2">
          <input
            type="file"
            ref={resumeFileInputRef}
            onChange={handleResumeFileUpload}
            accept=".pdf,.docx,.doc,.txt,.md"
            className="hidden"
          />
          <button
            onClick={() => resumeFileInputRef.current?.click()}
            disabled={uploadingResume}
            className="w-full py-1.5 px-3 border border-dashed border-slate-300 hover:border-indigo-400 hover:bg-indigo-50/40 rounded-xl text-xs text-slate-600 flex items-center justify-center gap-1.5 transition-all"
          >
            {uploadingResume ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-600" />
                <span>正在提取并脱敏文件内容...</span>
              </>
            ) : (
              <>
                <Upload className="w-3.5 h-3.5 text-slate-400" />
                <span>上传本地简历 (.pdf / .docx) 自动填入</span>
              </>
            )}
          </button>
          {resumeUploadError && (
            <p className="text-[11px] text-rose-500 mt-1 flex items-center gap-1">
              <AlertCircle className="w-3 h-3" />
              {resumeUploadError}
            </p>
          )}
        </div>

        <textarea
          rows={6}
          value={resumeText}
          onChange={(e) => {
            setResumeText(e.target.value);
            setActiveDemo('');
          }}
          placeholder="粘贴您的现有简历，右侧画布将实时呈现排版效果..."
          className="w-full text-xs sm:text-sm p-3 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 leading-relaxed resize-none bg-slate-50/50 focus:bg-white transition-colors"
        />
      </div>

      {/* 主触发诊断大按钮 */}
      <button
        onClick={onStartDiagnosis}
        disabled={!isReady || loading}
        className="w-full py-3.5 px-6 rounded-xl font-bold text-sm text-white bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 shadow-md shadow-indigo-300/50 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 transition-all transform active:scale-[0.99]"
      >
        {loading ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>深度体检诊断中，请稍候...</span>
          </>
        ) : (
          <>
            <Target className="w-4 h-4" />
            <span>开始靶向体检诊断 (找准 3 个秒拒硬伤)</span>
            <ArrowRight className="w-4 h-4" />
          </>
        )}
      </button>
    </div>
  );
};
