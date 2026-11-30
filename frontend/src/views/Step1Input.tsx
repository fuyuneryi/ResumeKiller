import React, { useState, useRef } from 'react';
import { Upload, Shield, Sparkles, AlertCircle, Loader2, Target, ArrowRight, Camera, Check, FilePlus2, Eraser, ClipboardList } from 'lucide-react';
import { DEMO_PRESETS } from '../lib/presets';
import { desensitizeResume } from '../lib/desensitize';
import { parseResumeFile, parseJdImage, isConfigValid } from '../lib/api';
import { ProviderConfig } from '../types';
import { ResumeFormModal } from '../components/ResumeFormModal';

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
  const [activeDemo, setActiveDemo] = useState<string>('blank');
  const [desensitizeEnabled, setDesensitizeEnabled] = useState<boolean>(true);

  // 基础简历填表向导弹窗
  const [isFormModalOpen, setIsFormModalOpen] = useState<boolean>(false);

  // 简历文件上传状态
  const [uploadingResume, setUploadingResume] = useState<boolean>(false);
  const [resumeUploadError, setResumeUploadError] = useState<string | null>(null);
  const resumeFileInputRef = useRef<HTMLInputElement>(null);

  // 截图提取 JD 状态
  const [parsingImage, setParsingImage] = useState<boolean>(false);
  const [imageError, setImageError] = useState<string | null>(null);
  const [imageSuccessHint, setImageSuccessHint] = useState<string | null>(null);
  const imageFileInputRef = useRef<HTMLInputElement>(null);

  // 一键切换至空白全新模式
  const handleClearToBlank = () => {
    setActiveDemo('blank');
    setJdText('');
    setResumeText('');
    setResumeUploadError(null);
    setImageError(null);
    setImageSuccessHint(null);
  };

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

  // 处理截图图片解析 (支持文件选择与直接 Ctrl+V 粘贴)
  const processJdImageFile = async (file: File | Blob) => {
    const check = isConfigValid(providerConfig);
    if (!check.valid) {
      alert(`${check.message}，配置完成后方可使用图片提取岗位需求。`);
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
        if (
          res.error_code === 'AUTH_FAILED' ||
          res.error_code === 'API_KEY_MISSING' ||
          res.error_code === 'BASE_URL_INVALID'
        ) {
          onOpenSettings();
        }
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
          e.preventDefault();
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

  // 应用表单向导生成的简历文本
  const handleApplyFormResume = (generatedText: string) => {
    const finalResume = desensitizeEnabled ? desensitizeResume(generatedText) : generatedText;
    setResumeText(finalResume);
    setActiveDemo('');
    setResumeUploadError(null);
  };

  const isReady = jdText.trim().length > 10 && resumeText.trim().length > 10;
  const isBlankActive = activeDemo === 'blank' || (!activeDemo && !jdText && !resumeText);

  return (
    <div className="flex flex-col h-full w-full gap-3.5 overflow-hidden">
      {/* 预设 Demo 与空白起步胶囊选择器 (通栏全宽铺满) */}
      <div className="bg-white px-5 py-2.5 rounded-xl border border-slate-200/90 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-2.5 shrink-0 w-full">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-lg bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600 shrink-0">
            <Sparkles className="w-4 h-4" />
          </div>
          <div>
            <div className="text-xs font-bold text-slate-900">录入模式与模板体验</div>
            <div className="text-[11px] text-slate-500">可一键空白全新起步，或载入行业预设案例体验</div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* 空白全新起步入口按钮 */}
          <button
            type="button"
            onClick={handleClearToBlank}
            className={`px-3 py-1.5 rounded-lg text-xs transition-all flex items-center gap-1.5 border font-semibold ${
              isBlankActive
                ? 'border-indigo-600 bg-indigo-600 text-white shadow-xs shadow-indigo-100'
                : 'border-slate-200 hover:border-slate-300 bg-white hover:bg-slate-50 text-slate-700'
            }`}
            title="清空当前内容，创建全新空白简历与 JD"
          >
            <FilePlus2 className={`w-3.5 h-3.5 ${isBlankActive ? 'text-white' : 'text-indigo-600'}`} />
            <span>➕ 空白全新起步</span>
          </button>

          <span className="text-slate-200 hidden sm:inline">|</span>

          {/* 预设案例模板列表 */}
          {DEMO_PRESETS.map((preset) => (
            <button
              key={preset.key}
              onClick={() => handleLoadPreset(preset.key)}
              className={`px-3 py-1.5 rounded-lg text-xs transition-all flex items-center gap-1.5 border ${
                activeDemo === preset.key
                  ? 'border-indigo-600 bg-indigo-50/90 text-indigo-700 font-semibold shadow-2xs'
                  : 'border-slate-200 hover:border-slate-300 bg-slate-50/60 hover:bg-slate-100/80 text-slate-700'
              }`}
            >
              <span className={`text-[10px] px-1 py-0.2 rounded font-medium ${
                activeDemo === preset.key ? 'bg-indigo-200/60 text-indigo-800' : 'bg-slate-200/70 text-slate-600'
              }`}>
                {preset.tag}
              </span>
              <span>{preset.target_title}</span>
            </button>
          ))}
        </div>
      </div>

      {/* 主体并排双栏输入区 (左右对称一体化卡片，无嵌套边框) */}
      <div className="flex-1 min-h-0 w-full grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* 左栏：目标岗位 JD 录入 */}
        <div className="bg-white rounded-xl border border-slate-200/90 shadow-2xs flex flex-col h-full min-h-0 overflow-hidden transition-all focus-within:border-indigo-500 focus-within:ring-2 focus-within:ring-indigo-100/70">
          {/* Header (固定 h-11 高度，左右完全水平平齐) */}
          <div className="h-11 px-4 bg-slate-50/70 border-b border-slate-100 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-indigo-600"></span>
              <span className="text-xs font-bold text-slate-900 tracking-tight">目标岗位 JD (招聘需求)</span>
            </div>

            <div className="flex items-center gap-2">
              {jdText.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setJdText('');
                    setActiveDemo('');
                  }}
                  className="px-2 py-0.5 text-[11px] font-medium text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded flex items-center gap-1 transition-colors"
                  title="清空当前 JD"
                >
                  <Eraser className="w-3 h-3" />
                  <span>清空</span>
                </button>
              )}

              <input
                type="file"
                ref={imageFileInputRef}
                onChange={handleImageFileChange}
                accept="image/*"
                className="hidden"
              />

              <button
                type="button"
                onClick={() => imageFileInputRef.current?.click()}
                disabled={parsingImage}
                className="px-2.5 py-1 text-xs font-medium text-slate-700 hover:text-slate-900 bg-white hover:bg-slate-100 rounded-md flex items-center gap-1.5 transition-colors disabled:opacity-50 border border-slate-200 shadow-2xs"
                title="选择图片文件，或直接在框内 Ctrl+V 粘贴岗位截图"
              >
                <Camera className="w-3.5 h-3.5 text-indigo-600" />
                <span>{parsingImage ? '识别中...' : '截图识别 / 粘贴'}</span>
              </button>

              <span className="text-xs text-slate-400 font-mono px-1">{jdText.length} 字</span>
            </div>
          </div>

          {/* 状态通知条 */}
          {parsingImage && (
            <div className="px-4 py-2 bg-indigo-50 border-b border-indigo-100 text-xs text-indigo-800 flex items-center gap-2 animate-pulse shrink-0">
              <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
              <span>AI 视觉正在提取图片中的岗位要求与招聘要点...</span>
            </div>
          )}

          {imageSuccessHint && (
            <div className="px-4 py-2 bg-emerald-50 border-b border-emerald-200 text-xs text-emerald-800 flex items-center gap-2 shrink-0">
              <Check className="w-4 h-4 text-emerald-600" />
              <span>{imageSuccessHint}</span>
            </div>
          )}

          {imageError && (
            <div className="px-4 py-2 bg-rose-50 border-b border-rose-200 text-xs text-rose-700 flex items-start gap-2 shrink-0">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <div className="flex-1">{imageError}</div>
            </div>
          )}

          {/* 编辑区 (无嵌套边框，贴合卡片) */}
          <div className="flex-1 min-h-0 relative w-full h-full">
            <textarea
              value={jdText}
              onChange={(e) => {
                setJdText(e.target.value);
                setActiveDemo('');
              }}
              onPaste={handleJdPaste}
              placeholder="在此粘贴目标岗位的 JD 描述（职责要求、任职资格），或直接在这里使用 Ctrl + V 粘贴岗位截图..."
              className="w-full h-full p-4 text-sm leading-relaxed resize-none border-none outline-none focus:ring-0 bg-transparent text-slate-800 placeholder-slate-400 font-sans"
            />
          </div>
        </div>

        {/* 右栏：个人原始简历底稿录入 */}
        <div className="bg-white rounded-xl border border-slate-200/90 shadow-2xs flex flex-col h-full min-h-0 overflow-hidden transition-all focus-within:border-indigo-500 focus-within:ring-2 focus-within:ring-indigo-100/70">
          {/* Header (固定 h-11 高度，与左侧完全平齐) */}
          <div className="h-11 px-4 bg-slate-50/70 border-b border-slate-100 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-slate-400"></span>
              <span className="text-xs font-bold text-slate-900 tracking-tight">个人原始简历底稿</span>
            </div>

            <div className="flex items-center gap-2">
              {resumeText.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setResumeText('');
                    setActiveDemo('');
                  }}
                  className="px-2 py-0.5 text-[11px] font-medium text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded flex items-center gap-1 transition-colors"
                  title="清空当前简历"
                >
                  <Eraser className="w-3 h-3" />
                  <span>清空</span>
                </button>
              )}

              {/* 零基础填表向导按钮 */}
              <button
                type="button"
                onClick={() => setIsFormModalOpen(true)}
                className="px-2.5 py-1 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100/90 rounded-md flex items-center gap-1.5 transition-colors border border-indigo-200/80 shadow-2xs"
                title="没有现成简历？使用基础表单向导快速填写生成底稿"
              >
                <ClipboardList className="w-3.5 h-3.5 text-indigo-600" />
                <span>基础表单向导</span>
              </button>

              {/* 上传文件按钮 */}
              <input
                type="file"
                ref={resumeFileInputRef}
                onChange={handleResumeFileUpload}
                accept=".pdf,.docx,.doc,.txt,.md"
                className="hidden"
              />
              <button
                type="button"
                onClick={() => resumeFileInputRef.current?.click()}
                disabled={uploadingResume}
                className="px-2.5 py-1 text-xs font-medium text-slate-700 hover:text-slate-900 bg-white hover:bg-slate-100 rounded-md flex items-center gap-1.5 transition-colors disabled:opacity-50 border border-slate-200 shadow-2xs"
                title="支持上传 .pdf / .docx / .doc / .txt 文件自动提取填入"
              >
                {uploadingResume ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-600" />
                ) : (
                  <Upload className="w-3.5 h-3.5 text-indigo-600" />
                )}
                <span>{uploadingResume ? '解析中...' : '上传简历'}</span>
              </button>

              <label className="flex items-center gap-1 text-xs text-slate-700 bg-white hover:bg-slate-100 px-2 py-1 rounded-md cursor-pointer transition-colors border border-slate-200 shadow-2xs">
                <Shield className={`w-3.5 h-3.5 ${desensitizeEnabled ? 'text-indigo-600' : 'text-slate-400'}`} />
                <span className="font-medium">隐私脱敏</span>
                <input
                  type="checkbox"
                  checked={desensitizeEnabled}
                  onChange={(e) => handleToggleDesensitize(e.target.checked)}
                  className="w-3.5 h-3.5 rounded text-indigo-600 focus:ring-indigo-500 ml-0.5"
                />
              </label>

              <span className="text-xs text-slate-400 font-mono px-1">{resumeText.length} 字</span>
            </div>
          </div>

          {/* 状态通知条 */}
          {resumeUploadError && (
            <div className="px-4 py-2 bg-rose-50 border-b border-rose-200 text-xs text-rose-700 flex items-center gap-2 shrink-0">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{resumeUploadError}</span>
            </div>
          )}

          {/* 编辑区 (无嵌套边框，贴合卡片) */}
          <div className="flex-1 min-h-0 relative w-full h-full">
            <textarea
              value={resumeText}
              onChange={(e) => {
                setResumeText(e.target.value);
                setActiveDemo('');
              }}
              placeholder="在此粘贴您的现有简历纯文本，或点击右上角「上传简历」/「基础表单向导」生成..."
              className="w-full h-full p-4 text-sm leading-relaxed resize-none border-none outline-none focus:ring-0 bg-transparent text-slate-800 placeholder-slate-400 font-sans"
            />

            {/* 当无内容时的双卡片向导引导 */}
            {!resumeText && (
              <div className="absolute inset-0 m-auto w-full max-w-md h-fit p-4 flex flex-col items-center justify-center select-none pointer-events-auto">
                <div className="text-center mb-3">
                  <div className="text-xs font-bold text-slate-700 mb-0.5">如何准备您的个人底稿？</div>
                  <div className="text-[11px] text-slate-400">支持上传已有文件，或使用基础表单向导 1 分钟快速生成</div>
                </div>

                <div className="grid grid-cols-2 gap-3 w-full">
                  {/* 方式 A：上传已有文件 */}
                  <div
                    onClick={() => resumeFileInputRef.current?.click()}
                    className="p-4 rounded-xl border border-dashed border-slate-200 bg-white/70 hover:bg-indigo-50/40 hover:border-indigo-300 text-slate-600 hover:text-indigo-600 cursor-pointer transition-all flex flex-col items-center text-center group shadow-2xs"
                  >
                    <div className="w-9 h-9 rounded-lg bg-slate-100 group-hover:bg-indigo-100 flex items-center justify-center mb-2 text-slate-600 group-hover:text-indigo-600 transition-colors">
                      <Upload className="w-4.5 h-4.5" />
                    </div>
                    <span className="text-xs font-bold text-slate-800 group-hover:text-indigo-700">已有简历文件</span>
                    <span className="text-[10px] text-slate-400 mt-0.5">点击上传 .pdf / .docx</span>
                  </div>

                  {/* 方式 B：零基础填写表单向导 */}
                  <div
                    onClick={() => setIsFormModalOpen(true)}
                    className="p-4 rounded-xl border border-indigo-200 bg-indigo-50/50 hover:bg-indigo-100/60 hover:border-indigo-400 text-indigo-700 cursor-pointer transition-all flex flex-col items-center text-center group shadow-2xs"
                  >
                    <div className="w-9 h-9 rounded-lg bg-indigo-100 group-hover:bg-indigo-200 flex items-center justify-center mb-2 text-indigo-700 transition-colors">
                      <ClipboardList className="w-4.5 h-4.5" />
                    </div>
                    <span className="text-xs font-bold text-indigo-950">没有现成简历？</span>
                    <span className="text-[10px] text-indigo-600 font-medium mt-0.5">填写基础表单快速生成</span>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 底部居中触发大按钮 */}
      <div className="shrink-0 pt-0.5 pb-1 flex flex-col items-center justify-center">
        <button
          onClick={onStartDiagnosis}
          disabled={!isReady || loading}
          className="w-full sm:w-auto min-w-[320px] h-11 px-8 rounded-xl font-bold text-sm text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-2.5 transition-all shadow-md shadow-indigo-200/60 active:scale-[0.99] cursor-pointer"
        >
          {loading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin text-white" />
              <span>正在分析简历，请稍候...</span>
            </>
          ) : (
            <>
              <Target className="w-4 h-4 text-indigo-100" />
              <span>开始简历修改</span>
              <ArrowRight className="w-4 h-4 text-indigo-100" />
            </>
          )}
        </button>
        <p className="text-[11px] text-slate-400 mt-1">
          {!isReady ? '请先在左右两侧分别填入目标 JD 和个人简历文本（各大于 10 字）' : '结合目标岗位要求，分析匹配情况并提供修改方案'}
        </p>
      </div>

      {/* 基础简历填表向导弹窗 */}
      <ResumeFormModal
        isOpen={isFormModalOpen}
        onClose={() => setIsFormModalOpen(false)}
        onApplyResumeText={handleApplyFormResume}
      />
    </div>
  );
};
