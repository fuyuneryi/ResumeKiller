import React, { useState, useEffect } from 'react';
import { X, CheckCircle2, AlertCircle, Loader2, Key, Link as LinkIcon, Cpu, RefreshCw, Edit3, ListFilter, Eye, EyeOff, Trash2, ShieldCheck } from 'lucide-react';
import { ModelProvider, ProviderConfig } from '../types';
import { pingModel, fetchAvailableModels } from '../lib/api';
import { clearStoredConfig } from '../lib/storage';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  config: ProviderConfig;
  onSave: (config: ProviderConfig) => void;
}

const PROVIDER_OPTIONS: {
  label: string;
  value: ModelProvider;
  defaultBaseUrl: string;
  defaultModel: string;
  commonModels: string[];
  hint: string;
}[] = [
  {
    label: 'DeepSeek (首选推荐 · 高性价比)',
    value: 'deepseek',
    defaultBaseUrl: 'https://api.deepseek.com/v1',
    defaultModel: 'deepseek-chat',
    commonModels: ['deepseek-chat', 'deepseek-reasoner'],
    hint: '支持 DeepSeek-V3 / R1，性价比极高，中文语义理解顶尖',
  },
  {
    label: '阿里百炼千问 (Qwen)',
    value: 'qwen',
    defaultBaseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    defaultModel: 'qwen-plus',
    commonModels: [
      'qwen-plus',
      'qwen-max',
      'qwen-turbo',
      'qwen-long',
      'qwen2.5-72b-instruct',
      'qwen2.5-32b-instruct',
      'qwen2.5-14b-instruct',
    ],
    hint: '通义千问 Plus / Max，国内直连低延迟',
  },
  {
    label: 'Kimi (月之暗面 Moonshot)',
    value: 'kimi',
    defaultBaseUrl: 'https://api.moonshot.cn/v1',
    defaultModel: 'moonshot-v1-8k',
    commonModels: ['moonshot-v1-8k', 'moonshot-v1-32k', 'moonshot-v1-128k'],
    hint: '擅长长文本分析与精准语义提炼',
  },
  {
    label: 'OpenAI (ChatGPT)',
    value: 'openai',
    defaultBaseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o-mini',
    commonModels: [
      'gpt-4o-mini',
      'gpt-4o',
      'chatgpt-4o-latest',
      'gpt-4-turbo',
      'o1-mini',
      'o1-preview',
    ],
    hint: '官方或海外中转服务，支持 GPT-4o / GPT-4o-mini',
  },
  {
    label: '自定义兼容端点 (Custom)',
    value: 'custom',
    defaultBaseUrl: '',
    defaultModel: '',
    commonModels: [],
    hint: '任何遵循 OpenAI ChatCompletions 标准格式的本地或第三方中转接口',
  },
];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  config,
  onSave,
}) => {
  const [currentConfig, setCurrentConfig] = useState<ProviderConfig>(config);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null);

  // 动态模型拉取状态
  const [fetchingModels, setFetchingModels] = useState(false);
  const [fetchedModels, setFetchedModels] = useState<string[]>([]);
  const [fetchStatus, setFetchStatus] = useState<{ success: boolean; message: string } | null>(null);
  const [isManualInput, setIsManualInput] = useState(false);
  const [showApiKey, setShowApiKey] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setCurrentConfig(config);
      setTestResult(null);
      setFetchStatus(null);
      setFetchedModels([]);
      setIsManualInput(false);
    }
  }, [isOpen, config]);

  if (!isOpen) return null;

  const currentProviderInfo = PROVIDER_OPTIONS.find(p => p.value === currentConfig.provider);

  // 获取当前可用的候选模型（优先使用动态从 URL+Key 查出来的，兜底使用该 Provider 的常用模型）
  const candidateModels = fetchedModels.length > 0
    ? fetchedModels
    : (currentProviderInfo?.commonModels || []);

  const handleProviderChange = (provider: ModelProvider) => {
    const selected = PROVIDER_OPTIONS.find(p => p.value === provider);
    setCurrentConfig({
      ...currentConfig,
      provider,
      baseUrl: selected?.defaultBaseUrl || '',
      modelName: selected?.defaultModel || '',
    });
    setFetchedModels([]);
    setFetchStatus(null);
    setTestResult(null);
    setIsManualInput(false);
  };

  // 基础校验计算
  const isBaseUrlConfigured = Boolean(currentConfig.baseUrl && currentConfig.baseUrl.trim().length > 0);
  const isBaseUrlFormatValid = Boolean(currentConfig.baseUrl && /^https?:\/\//i.test(currentConfig.baseUrl.trim()));
  const isApiKeyConfigured = Boolean(currentConfig.apiKey && currentConfig.apiKey.trim().length > 0);
  const isConfigReadyForFetch = isBaseUrlFormatValid && isApiKeyConfigured;

  const getFetchButtonTooltip = () => {
    if (fetchingModels) return '正在查询可用模型...';
    if (!isBaseUrlConfigured && !isApiKeyConfigured) return '请先配置 Base URL 与 API Key 后再在线拉取模型';
    if (!isBaseUrlConfigured) return '请先填写 Base URL (接口地址)';
    if (!isBaseUrlFormatValid) return 'Base URL 格式不正确，必须以 http:// 或 https:// 开头';
    if (!isApiKeyConfigured) return '请先填写 API Key';
    return '根据填写的 Base URL 和 API Key 在线查询所有可用的模型列表';
  };

  // 根据当前填写的 URL 和 Key 动态拉取模型列表
  const handleFetchModels = async () => {
    const rawUrl = currentConfig.baseUrl?.trim() || '';
    const rawKey = currentConfig.apiKey?.trim() || '';

    // 1. 优先校验 Base URL 是否配置
    if (!rawUrl) {
      setFetchStatus({
        success: false,
        message: '请先填写 Base URL (接口地址)，再在线拉取模型列表',
      });
      return;
    }

    // 2. 校验 Base URL 格式必须以 http:// 或 https:// 开头
    if (!/^https?:\/\//i.test(rawUrl)) {
      setFetchStatus({
        success: false,
        message: 'Base URL 格式不正确，必须以 http:// 或 https:// 开头 (例如: https://api.openai.com/v1)',
      });
      return;
    }

    // 3. 校验 API Key 是否配置
    if (!rawKey) {
      setFetchStatus({
        success: false,
        message: '请先填写有效的 API Key，再在线拉取模型列表',
      });
      return;
    }

    // 规范化 Base URL
    let cleanedUrl = rawUrl.replace(/\/+$/, '');
    if (!cleanedUrl.endsWith('/v1')) {
      cleanedUrl = `${cleanedUrl}/v1`;
    }
    const finalConfig = { ...currentConfig, baseUrl: cleanedUrl, apiKey: rawKey };
    setCurrentConfig(finalConfig);

    setFetchingModels(true);
    setFetchStatus(null);
    setTestResult(null);

    try {
      const res = await fetchAvailableModels(finalConfig);
      if (res.success && res.models && res.models.length > 0) {
        setFetchedModels(res.models);
        setFetchStatus({ success: true, message: `成功在线匹配到 ${res.models.length} 个可用模型！` });
        setIsManualInput(false);

        // 如果当前已填写的模型不在返回的列表中，则自动帮用户选择推荐列表中的第 1 个
        if (!res.models.includes(currentConfig.modelName || '')) {
          setCurrentConfig({ ...finalConfig, modelName: res.models[0] });
        }
      } else {
        setFetchStatus({
          success: false,
          message: res.message || '该端点未返回模型列表，您可直接在下方列表中选择常用模型或手动输入',
        });
      }
    } catch (err: any) {
      setFetchStatus({
        success: false,
        message: err.message || '网络请求异常，无法拉取模型列表',
      });
    } finally {
      setFetchingModels(false);
    }
  };

  // 测试连通性
  const handleTestConnection = async () => {
    const rawUrl = currentConfig.baseUrl?.trim() || '';
    const rawKey = currentConfig.apiKey?.trim() || '';

    if (!rawUrl) {
      setTestResult({ success: false, message: '请先填写 Base URL (接口地址)' });
      return;
    }
    if (!/^https?:\/\//i.test(rawUrl)) {
      setTestResult({ success: false, message: 'Base URL 格式不正确，必须以 http:// 或 https:// 开头' });
      return;
    }
    if (!rawKey) {
      setTestResult({ success: false, message: '请先填写 API Key' });
      return;
    }

    let cleanedUrl = rawUrl.replace(/\/+$/, '');
    if (!cleanedUrl.endsWith('/v1')) {
      cleanedUrl = `${cleanedUrl}/v1`;
    }
    const finalConfig = { ...currentConfig, baseUrl: cleanedUrl, apiKey: rawKey };
    setCurrentConfig(finalConfig);

    setTesting(true);
    setTestResult(null);
    setFetchStatus(null);
    try {
      const res = await pingModel(finalConfig);
      if (res.success) {
        setTestResult({ success: true, message: `连接成功！响应延迟: ${res.latency_ms}ms` });
      } else {
        setTestResult({ success: false, message: res.message || '连接失败，请检查配置' });
      }
    } catch (err: any) {
      setTestResult({ success: false, message: err.message || '网络请求错误' });
    } finally {
      setTesting(false);
    }
  };

  const handleSave = () => {
    onSave(currentConfig);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-in fade-in">
      <div className="bg-white rounded-2xl max-w-lg w-full shadow-2xl border border-slate-100 overflow-hidden flex flex-col">
        {/* 标题 */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <Key className="w-5 h-5 text-indigo-600" />
            <h3 className="font-bold text-slate-800 text-base">模型供应商与 BYOK 配置</h3>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 内容 */}
        <div className="p-6 space-y-4 overflow-y-auto max-h-[calc(85vh-120px)]">
          <div className="text-xs text-slate-600 bg-emerald-50/70 p-3 rounded-xl border border-emerald-200/70 flex items-start gap-2.5 leading-relaxed">
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold text-emerald-950">硬件级加密与持久化安全保障：</span>
              您的 API Key 将采用浏览器原生 <b>Web Crypto (AES-GCM-256)</b> 离线高强度加密持久化存储，下次启动应用时<b>自动静默恢复，无需重复配置</b>。服务端仅在发起请求时内存透传，绝不上云落盘。
            </div>
          </div>

          {/* Provider 选择 */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">选择模型提供商</label>
            <select
              value={currentConfig.provider}
              onChange={(e) => handleProviderChange(e.target.value as ModelProvider)}
              className="w-full text-sm rounded-xl border-slate-200 border px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 text-slate-800"
            >
              {PROVIDER_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            {currentProviderInfo && (
              <p className="text-xs text-indigo-600 mt-1">{currentProviderInfo.hint}</p>
            )}
          </div>

          {/* API Key */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              API Key <span className="text-rose-500">*</span>
            </label>
            <div className="relative flex items-center">
              <input
                type={showApiKey ? 'text' : 'password'}
                placeholder="sk-..."
                value={currentConfig.apiKey}
                onChange={(e) => {
                  setCurrentConfig({ ...currentConfig, apiKey: e.target.value.trim() });
                  setTestResult(null);
                  setFetchStatus(null);
                }}
                className="w-full text-sm rounded-xl border-slate-200 border px-3 py-2 pr-10 focus:outline-none focus:ring-2 focus:ring-indigo-500 font-mono text-slate-800"
              />
              <button
                type="button"
                onClick={() => setShowApiKey(!showApiKey)}
                className="absolute right-2.5 text-slate-400 hover:text-slate-600 p-1 rounded-md transition-colors cursor-pointer"
                title={showApiKey ? '隐藏明文' : '显示明文'}
              >
                {showApiKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Base URL (选填) */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5 flex items-center justify-between">
              <span className="flex items-center gap-1">
                <LinkIcon className="w-3.5 h-3.5" />
                Base URL (接口地址)
              </span>
              <span className="text-[11px] text-amber-600 font-normal">需包含 /v1 后缀</span>
            </label>
            <input
              type="text"
              placeholder={currentProviderInfo?.defaultBaseUrl || 'https://api.openai.com/v1'}
              value={currentConfig.baseUrl || ''}
              onChange={(e) => {
                setCurrentConfig({ ...currentConfig, baseUrl: e.target.value.trim() });
                setTestResult(null);
                setFetchStatus(null);
              }}
              onBlur={() => {
                if (currentConfig.baseUrl) {
                  let url = currentConfig.baseUrl.trim().replace(/\/+$/, '');
                  if (!url.endsWith('/v1')) {
                    url = `${url}/v1`;
                  }
                  setCurrentConfig({ ...currentConfig, baseUrl: url });
                }
              }}
              className="w-full text-sm rounded-xl border-slate-200 border px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500 font-mono text-xs text-slate-800"
            />
            <p className="text-[11px] text-slate-400 mt-1">例如中转网关 / 硅基流动 / OneAPI：<code>https://your-gateway.example.com/v1</code></p>
          </div>

          {/* Model Name 核心升级：根据 URL 与 Key 动态拉取下拉选择 */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-700 flex items-center gap-1">
                <Cpu className="w-3.5 h-3.5 text-indigo-600" />
                <span>Model Name (模型名称)</span>
              </label>

              <div className="flex items-center gap-2">
                {/* 切换手动输入与下拉模式 */}
                {candidateModels.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setIsManualInput(!isManualInput)}
                    className="text-[11px] text-slate-500 hover:text-indigo-600 flex items-center gap-1 transition-colors"
                    title="在下拉点选与手动输入之间切换"
                  >
                    {isManualInput ? (
                      <>
                        <ListFilter className="w-3 h-3 text-indigo-600" />
                        <span>切换下拉选择</span>
                      </>
                    ) : (
                      <>
                        <Edit3 className="w-3 h-3" />
                        <span>手动自由输入</span>
                      </>
                    )}
                  </button>
                )}

                {/* 动态在线获取模型列表按钮 */}
                <button
                  type="button"
                  onClick={handleFetchModels}
                  disabled={fetchingModels}
                  className={`px-2 py-0.5 text-[11px] font-semibold rounded-md border flex items-center gap-1 transition-all ${
                    isConfigReadyForFetch
                      ? 'text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border-indigo-200/80 cursor-pointer shadow-2xs'
                      : 'text-slate-400 bg-slate-100/80 border-slate-200 hover:bg-slate-100 hover:text-slate-600 cursor-pointer'
                  } ${fetchingModels ? 'opacity-60 cursor-not-allowed' : ''}`}
                  title={getFetchButtonTooltip()}
                >
                  <RefreshCw className={`w-3 h-3 ${fetchingModels ? 'animate-spin' : ''}`} />
                  <span>{fetchingModels ? '查询中...' : '在线拉取模型'}</span>
                </button>
              </div>
            </div>

            {/* 模型输入/选择控件 */}
            {!isManualInput && candidateModels.length > 0 ? (
              /* 下拉匹配选择框 */
              <div className="relative">
                <select
                  value={currentConfig.modelName || ''}
                  onChange={(e) => {
                    setCurrentConfig({ ...currentConfig, modelName: e.target.value.trim() });
                    setTestResult(null);
                  }}
                  className="w-full text-xs font-mono rounded-xl border-slate-200 border px-3 py-2.5 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 text-slate-800"
                >
                  {/* 如果用户填写的模型不在候选列表里，保留作为首项 */}
                  {currentConfig.modelName && !candidateModels.includes(currentConfig.modelName) && (
                    <option value={currentConfig.modelName}>
                      {currentConfig.modelName} (当前自定义指定)
                    </option>
                  )}
                  {candidateModels.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              /* 手动自由输入框 (带 datalist 智能补全候选) */
              <div>
                <input
                  type="text"
                  list="model-candidates"
                  placeholder={currentProviderInfo?.defaultModel || 'deepseek-chat'}
                  value={currentConfig.modelName || ''}
                  onChange={(e) => {
                    setCurrentConfig({ ...currentConfig, modelName: e.target.value.trim() });
                    setTestResult(null);
                  }}
                  className="w-full text-sm rounded-xl border-slate-200 border px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500 font-mono text-xs text-slate-800"
                />
                <datalist id="model-candidates">
                  {candidateModels.map((m) => (
                    <option key={m} value={m} />
                  ))}
                </datalist>
              </div>
            )}

            {/* 拉取反馈提示 */}
            {fetchStatus && (
              <p className={`text-[11px] mt-1 flex items-center gap-1 ${
                fetchStatus.success ? 'text-emerald-600' : 'text-amber-600'
              }`}>
                {fetchStatus.success ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertCircle className="w-3.5 h-3.5" />}
                <span>{fetchStatus.message}</span>
              </p>
            )}
          </div>

          {/* 测试连通性结果反馈 */}
          {testResult && (
            <div
              className={`p-3 rounded-xl text-xs flex items-center gap-2 ${
                testResult.success
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : 'bg-rose-50 text-rose-700 border border-rose-200'
              }`}
            >
              {testResult.success ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
              )}
              <span>{testResult.message}</span>
            </div>
          )}
        </div>

        {/* 底部按钮栏 */}
        <div className="flex items-center justify-between px-6 py-3.5 bg-slate-50 border-t border-slate-100 shrink-0">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleTestConnection}
              disabled={testing}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg border flex items-center gap-1.5 shadow-2xs transition-all ${
                isConfigReadyForFetch
                  ? 'text-slate-700 bg-white border-slate-200 hover:bg-slate-100 cursor-pointer'
                  : 'text-slate-400 bg-slate-100/70 border-slate-200 hover:bg-slate-100 cursor-pointer'
              } ${testing ? 'opacity-50 cursor-not-allowed' : ''}`}
              title={isConfigReadyForFetch ? '测试当前 Base URL 与 API Key 连通性' : '请先配置 Base URL 与 API Key'}
            >
              {testing && <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-600" />}
              测试连通性
            </button>

            {currentConfig.apiKey && (
              <button
                type="button"
                onClick={() => {
                  if (confirm('确定清除浏览器本地加密存储的 API Key 与配置吗？')) {
                    clearStoredConfig();
                    setCurrentConfig(prev => ({ ...prev, apiKey: '' }));
                    setTestResult(null);
                    setFetchStatus(null);
                  }
                }}
                className="px-2.5 py-1.5 text-xs text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors flex items-center gap-1 cursor-pointer"
                title="清空浏览器中已保存的加密模型配置"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">清除缓存</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 text-xs font-medium text-slate-500 hover:text-slate-800 rounded-lg transition-colors"
            >
              取消
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="px-4 py-1.5 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-sm shadow-indigo-100 transition-all cursor-pointer"
            >
              保存配置
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
