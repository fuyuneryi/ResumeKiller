import OpenAI from 'openai';
import { ProviderConfig } from '../types';

export function getLlmClient(config: ProviderConfig): { client: OpenAI; model: string } {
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
  });

  return { client, model: defaultModel };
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
