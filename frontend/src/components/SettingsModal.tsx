import React, { useState } from 'react';
import { X, CheckCircle2, AlertCircle, Loader2, Key, Link as LinkIcon, Cpu } from 'lucide-react';
import { ModelProvider, ProviderConfig } from '../types';
import { pingModel } from '../lib/api';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  config: ProviderConfig;
  onSave: (config: ProviderConfig) => void;
}

const PROVIDER_OPTIONS: { label: string; value: ModelProvider; defaultBaseUrl: string; defaultModel: string; hint: string }[] = [
  {
    label: 'DeepSeek (首选推荐 · 高性价比)',
    value: 'deepseek',
    defaultBaseUrl: 'https://api.deepseek.com',
    defaultModel: 'deepseek-chat',
    hint: '支持 DeepSeek-V3 / R1，性价比极高，中文语义理解顶尖',
  },
  {
    label: '阿里百炼千问 (Qwen)',
    value: 'qwen',
    defaultBaseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    defaultModel: 'qwen-plus',
    hint: '通义千问 Plus / Max，国内直连低延迟',
  },
  {
    label: 'Kimi (月之暗面 Moonshot)',
    value: 'kimi',
    defaultBaseUrl: 'https://api.moonshot.cn/v1',
    defaultModel: 'moonshot-v1-8k',
    hint: '擅长长文本分析与精准语义提炼',
  },
  {
    label: 'OpenAI (ChatGPT)',
    value: 'openai',
    defaultBaseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o-mini',
    hint: '官方或海外中转服务，支持 GPT-4o / GPT-4o-mini',
  },
  {
    label: '自定义兼容端点 (Custom)',
    value: 'custom',
    defaultBaseUrl: '',
    defaultModel: '',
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

  if (!isOpen) return null;

  const handleProviderChange = (provider: ModelProvider) => {
    const selected = PROVIDER_OPTIONS.find(p => p.value === provider);
    setCurrentConfig({
      ...currentConfig,
      provider,
      baseUrl: selected?.defaultBaseUrl || '',
      modelName: selected?.defaultModel || '',
    });
    setTestResult(null);
  };

  const handleTestConnection = async () => {
    if (!currentConfig.apiKey) {
      setTestResult({ success: false, message: '请先填写 API Key' });
      return;
    }

    // 自动清洗与规范化 Base URL，兼容自建网关
    let cleanedUrl = currentConfig.baseUrl?.trim() || '';
    if (cleanedUrl) {
      cleanedUrl = cleanedUrl.replace(/\/+$/, '');
      if (!cleanedUrl.endsWith('/v1')) {
        cleanedUrl = `${cleanedUrl}/v1`;
      }
    }
    const finalConfig = { ...currentConfig, baseUrl: cleanedUrl };
    setCurrentConfig(finalConfig);

    setTesting(true);
    setTestResult(null);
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

  const currentProviderInfo = PROVIDER_OPTIONS.find(p => p.value === currentConfig.provider);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-in fade-in">
      <div className="bg-white rounded-2xl max-w-lg w-full shadow-2xl border border-slate-100 overflow-hidden">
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
        <div className="p-6 space-y-4">
          <p className="text-xs text-slate-500 bg-slate-50 p-3 rounded-xl border border-slate-200/60 leading-relaxed">
            🛡️ <b>隐私安全说明</b>：您的 API Key 将直接加密保存在本地浏览器的 LocalStorage 中，服务端仅在发起请求时内存透传，绝不上云落盘。
          </p>

          {/* Provider 选择 */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">选择模型提供商</label>
            <select
              value={currentConfig.provider}
              onChange={(e) => handleProviderChange(e.target.value as ModelProvider)}
              className="w-full text-sm rounded-xl border-slate-200 border px-3 py-2.5 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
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
            <input
              type="password"
              placeholder="sk-..."
              value={currentConfig.apiKey}
              onChange={(e) => {
                setCurrentConfig({ ...currentConfig, apiKey: e.target.value.trim() });
                setTestResult(null);
              }}
              className="w-full text-sm rounded-xl border-slate-200 border px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-indigo-500 font-mono"
            />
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
              placeholder={currentProviderInfo?.defaultBaseUrl || 'http://your-gateway/v1'}
              value={currentConfig.baseUrl || ''}
              onChange={(e) => {
                setCurrentConfig({ ...currentConfig, baseUrl: e.target.value.trim() });
                setTestResult(null);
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
              className="w-full text-sm rounded-xl border-slate-200 border px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-indigo-500 font-mono text-xs"
            />
            <p className="text-[11px] text-slate-400 mt-1">例如 OneAPI / NewAPI 网关：<code>http://llm-api.gs.lan/v1</code></p>
          </div>

          {/* Model Name (选填) */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5 flex items-center gap-1">
              <Cpu className="w-3.5 h-3.5" />
              Model Name (指定模型名称)
            </label>
            <input
              type="text"
              placeholder={currentProviderInfo?.defaultModel || 'deepseek-chat'}
              value={currentConfig.modelName || ''}
              onChange={(e) => {
                setCurrentConfig({ ...currentConfig, modelName: e.target.value.trim() });
                setTestResult(null);
              }}
              className="w-full text-sm rounded-xl border-slate-200 border px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-indigo-500 font-mono text-xs"
            />
          </div>

          {/* 测试结果提示 */}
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

        {/* 底部按钮 */}
        <div className="flex items-center justify-between px-6 py-4 bg-slate-50 border-t border-slate-100">
          <button
            type="button"
            onClick={handleTestConnection}
            disabled={testing || !currentConfig.apiKey}
            className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-100 disabled:opacity-50 flex items-center gap-1.5 shadow-sm"
          >
            {testing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            测试连通性
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-800 rounded-xl"
            >
              取消
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="px-5 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-md shadow-indigo-200"
            >
              保存配置
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
