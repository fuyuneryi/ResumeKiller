import OpenAI from 'openai';
import { ProviderConfig } from '../types';

export interface ConfigValidationResult {
  valid: boolean;
  message?: string;
  errorCode?: string;
  errorType?: 'config' | 'auth' | 'network' | 'quota' | 'timeout' | 'system';
}

/**
 * 严格校验模型配置
 */
export function validateProviderConfig(config?: ProviderConfig | null): ConfigValidationResult {
  if (!config) {
    return {
      valid: false,
      message: '请先在右上角「模型配置」中配置并保存大模型接口信息',
      errorCode: 'MODEL_CONFIG_MISSING',
      errorType: 'config',
    };
  }

  const apiKey = config.apiKey?.trim();
  if (!apiKey) {
    return {
      valid: false,
      message: '未检测到 API Key，请先在右上角「模型配置」中填写并保存您的 Key',
      errorCode: 'API_KEY_MISSING',
      errorType: 'config',
    };
  }

  const baseUrl = config.baseUrl?.trim();
  if (baseUrl && !/^https?:\/\//i.test(baseUrl)) {
    return {
      valid: false,
      message: 'Base URL (接口地址) 格式不正确，必须以 http:// 或 https:// 开头',
      errorCode: 'BASE_URL_INVALID',
      errorType: 'config',
    };
  }

  return { valid: true };
}

export interface ClientOptions {
  timeoutMs?: number;
  maxRetries?: number;
}

export function getLlmClient(
  config: ProviderConfig,
  options?: ClientOptions
): { client: OpenAI; model: string; baseURL: string } {
  let baseURL = config.baseUrl?.trim();
  let defaultModel = config.modelName?.trim();

  switch (config.provider) {
    case 'deepseek':
      baseURL = baseURL || 'https://api.deepseek.com';
      defaultModel = defaultModel || 'deepseek-chat';
      break;
    case 'qwen':
      baseURL = baseURL || 'https://dashscope.aliyuncs.com/compatible-mode/v1';
      defaultModel = defaultModel || 'qwen-plus';
      break;
    case 'kimi':
      baseURL = baseURL || 'https://api.moonshot.cn/v1';
      defaultModel = defaultModel || 'moonshot-v1-8k';
      break;
    case 'openai':
      baseURL = baseURL || 'https://api.openai.com/v1';
      defaultModel = defaultModel || 'gpt-4o-mini';
      break;
    case 'custom':
    default:
      baseURL = baseURL || 'https://api.openai.com/v1';
      defaultModel = defaultModel || 'gpt-4o-mini';
      break;
  }

  // 清洗 baseURL：去掉末尾多余斜杠
  if (baseURL) {
    baseURL = baseURL.replace(/\/+$/, '');
    // 智能容错：如果是自建网关（如 OneAPI / NewAPI / 本地反向代理）且未带 /v1，自动补齐 /v1
    if (!baseURL.endsWith('/v1')) {
      baseURL = `${baseURL}/v1`;
    }
  }

  const client = new OpenAI({
    apiKey: config.apiKey?.trim() || '',
    baseURL: baseURL,
    timeout: options?.timeoutMs ?? 45000, // 默认 45 秒快速超时，避免长假死
    maxRetries: options?.maxRetries ?? 0, // 默认不重试，失败立即返回状态
  });

  return { client, model: defaultModel, baseURL };
}

/**
 * 统一格式化大模型报错，为前端提供明确的错误原因与状态码
 */
export function formatLlmError(
  err: any,
  context?: { model?: string; baseUrl?: string }
): {
  statusCode: number;
  message: string;
  errorCode: string;
  errorType: 'auth' | 'network' | 'quota' | 'timeout' | 'model' | 'system';
} {
  const errMsg = String(err?.message || err || '');
  const status = Number(err?.status || err?.statusCode || 0);

  // 1. 认证鉴权失败 (401)
  if (
    status === 401 ||
    err?.name === 'AuthenticationError' ||
    errMsg.includes('401') ||
    errMsg.includes('Incorrect API key') ||
    errMsg.includes('Invalid API key')
  ) {
    return {
      statusCode: 401,
      message: 'API Key 无效、已失效或未授权 (401)，请检查「模型配置」中的 Key 是否准确。',
      errorCode: 'AUTH_FAILED',
      errorType: 'auth',
    };
  }

  // 2. 额度耗尽 / 频率限制 (429)
  if (status === 429 || err?.name === 'RateLimitError' || errMsg.includes('429')) {
    if (
      errMsg.toLowerCase().includes('quota') ||
      errMsg.toLowerCase().includes('insufficient') ||
      errMsg.includes('余额不足') ||
      errMsg.includes('额度不足')
    ) {
      return {
        statusCode: 429,
        message: '模型账户余额不足或额度已耗尽 (429)，请前往服务商充值或更换 API Key。',
        errorCode: 'QUOTA_EXHAUSTED',
        errorType: 'quota',
      };
    }
    return {
      statusCode: 429,
      message: '请求过于频繁，触发服务商并发或速率限制 (429)，请稍候片刻再试。',
      errorCode: 'RATE_LIMIT',
      errorType: 'quota',
    };
  }

  // 3. 模型不存在 / 端点不存在 (404)
  if (status === 404 || err?.name === 'NotFoundError' || errMsg.includes('404')) {
    if (context?.model && (errMsg.includes('model') || errMsg.includes('does not exist') || errMsg.includes('not found'))) {
      return {
        statusCode: 404,
        message: `模型「${context.model}」在该服务商不存在或不可用 (404)，请在设置中切换模型或点击【在线拉取模型】选择。`,
        errorCode: 'MODEL_NOT_FOUND',
        errorType: 'model',
      };
    }
    return {
      statusCode: 404,
      message: 'Base URL 接口地址无法找到对应端点 (404)，请检查是否缺少 /v1 路径后缀。',
      errorCode: 'ENDPOINT_NOT_FOUND',
      errorType: 'network',
    };
  }

  // 4. 超时 (APIConnectionTimeoutError / ETIMEDOUT)
  if (
    err?.name === 'APIConnectionTimeoutError' ||
    errMsg.includes('timeout') ||
    errMsg.includes('ETIMEDOUT') ||
    errMsg.includes('timed out')
  ) {
    return {
      statusCode: 504,
      message: '模型接口请求超时！服务商响应过慢或网络连接缓慢，请稍后重试或更换更快的模型。',
      errorCode: 'REQUEST_TIMEOUT',
      errorType: 'timeout',
    };
  }

  // 5. 网络不可达 / 连接被拒绝 (ECONNREFUSED / ENOTFOUND / APIConnectionError / Connection error)
  if (
    err?.name === 'APIConnectionError' ||
    errMsg.toLowerCase().includes('connection error') ||
    errMsg.includes('ECONNREFUSED') ||
    errMsg.includes('ENOTFOUND') ||
    errMsg.includes('Failed to fetch') ||
    errMsg.includes('fetch failed')
  ) {
    const target = context?.baseUrl ? ` (${context.baseUrl})` : '';
    return {
      statusCode: 502,
      message: `无法连接至模型接口服务器${target}，请检查 Base URL 是否正确、网络及代理是否通畅。`,
      errorCode: 'NETWORK_UNREACHABLE',
      errorType: 'network',
    };
  }

  // 6. 接口返回 HTML (常见于自建网关配错路径)
  if (errMsg.includes('<!doctype') || errMsg.includes('<html')) {
    return {
      statusCode: 502,
      message: '接口地址返回了 Web 控制台网页 (HTML) 而非 API 响应，请检查 Base URL 是否正确配置 /v1 路径。',
      errorCode: 'INVALID_API_RESPONSE',
      errorType: 'network',
    };
  }

  // 7. 通用未知错误
  return {
    statusCode: status >= 400 && status < 600 ? status : 500,
    message: `模型调用异常: ${errMsg || '未知错误'}`,
    errorCode: 'LLM_CALL_FAILED',
    errorType: 'system',
  };
}

export function safeExtractJson<T = any>(rawText: string): T {
  let cleaned = rawText.trim();

  // 1. 优先提取 markdown 代码块包裹的 JSON
  const jsonBlockRegex = /```(?:json)?\s*([\s\S]*?)\s*```/i;
  const match = cleaned.match(jsonBlockRegex);
  if (match && match[1]) {
    cleaned = match[1].trim();
  }

  // 2. 提取最外层 JSON 结构（花括号对象或中括号数组）
  const firstBrace = cleaned.indexOf('{');
  const firstBracket = cleaned.indexOf('[');

  if (firstBracket !== -1 && (firstBrace === -1 || firstBracket < firstBrace)) {
    const lastBracket = cleaned.lastIndexOf(']');
    if (lastBracket !== -1 && lastBracket > firstBracket) {
      cleaned = cleaned.slice(firstBracket, lastBracket + 1);
    }
  } else if (firstBrace !== -1) {
    const lastBrace = cleaned.lastIndexOf('}');
    if (lastBrace !== -1 && lastBrace > firstBrace) {
      cleaned = cleaned.slice(firstBrace, lastBrace + 1);
    }
  }

  // 3. 首次尝试标准 JSON 解析
  try {
    return JSON.parse(cleaned);
  } catch (err) {
    // 捕获到语法瑕疵，继续执行容错清洗
  }

  // 4. 清理常见的尾随逗号 (Trailing commas: e.g. [1, 2, ] 或 {"a": 1, })
  cleaned = cleaned.replace(/,\s*([\]}])/g, '$1');

  try {
    return JSON.parse(cleaned);
  } catch (err) {}

  // 5. 核心修复：处理大模型在字符串字面量中直接输出的非转义物理换行符与制表符
  let inString = false;
  let escaped = false;
  const fixedChars: string[] = [];

  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (ch === '"' && !escaped) {
      inString = !inString;
      fixedChars.push(ch);
    } else if (inString) {
      if (ch === '\n') {
        fixedChars.push('\\n');
      } else if (ch === '\r') {
        // 忽略回车符
      } else if (ch === '\t') {
        fixedChars.push('\\t');
      } else {
        fixedChars.push(ch);
      }
    } else {
      fixedChars.push(ch);
    }

    if (ch === '\\' && !escaped) {
      escaped = true;
    } else {
      escaped = false;
    }
  }

  cleaned = fixedChars.join('');
  cleaned = cleaned.replace(/,\s*([\]}])/g, '$1');

  try {
    return JSON.parse(cleaned);
  } catch (err) {}

  // 6. 截断修复：自动补全未闭合的括号与引号
  const stack: string[] = [];
  inString = false;
  escaped = false;

  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (ch === '"' && !escaped) {
      inString = !inString;
    } else if (!inString) {
      if (ch === '{') stack.push('}');
      else if (ch === '[') stack.push(']');
      else if (ch === '}' || ch === ']') {
        if (stack.length > 0 && stack[stack.length - 1] === ch) {
          stack.pop();
        }
      }
    }
    if (ch === '\\' && !escaped) {
      escaped = true;
    } else {
      escaped = false;
    }
  }

  let patched = cleaned;
  if (inString) patched += '"';
  while (stack.length > 0) {
    patched += stack.pop();
  }

  try {
    return JSON.parse(patched);
  } catch (finalErr: any) {
    console.error('[safeExtractJson Failed] Raw:', rawText);
    console.error('[safeExtractJson Failed] Cleaned:', cleaned);
    console.error('[safeExtractJson Failed] Error:', finalErr.message);
    throw new Error(`模型未返回合法的 JSON 格式。返回原文: ${rawText.slice(0, 300)}...`);
  }
}
