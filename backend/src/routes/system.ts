import { Router, Request, Response } from 'express';
import { getLlmClient, validateProviderConfig, formatLlmError } from '../services/llm';
import { PROMPTS } from '../services/prompts';
import { ProviderConfig } from '../types';

const router = Router();

router.post('/ping', async (req: Request, res: Response) => {
  const startTime = Date.now();
  let llmCtx = { model: '', baseUrl: '' };
  try {
    const config: ProviderConfig = req.body.provider_config;
    const validation = validateProviderConfig(config);
    if (!validation.valid) {
      return res.status(400).json({
        success: false,
        latency_ms: Date.now() - startTime,
        message: validation.message,
        error_code: validation.errorCode,
        error_type: validation.errorType,
      });
    }

    const { client, model, baseURL } = getLlmClient(config, { timeoutMs: 10000 });
    llmCtx = { model, baseUrl: baseURL };
    const { system, user, recommendedConfig } = PROMPTS.systemPing;

    let response: any;
    try {
      // 首次尝试：标准 system + user 消息
      response = await client.chat.completions.create({
        model: model,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
        temperature: recommendedConfig.temperature,
        max_tokens: recommendedConfig.max_tokens,
      });
    } catch (apiErr: any) {
      console.warn('[Ping] 首次调用失败，尝试纯 User 消息降级兼容:', apiErr.message);
      // 降级尝试：很多国产开源模型/网关不支持单独 system 消息或对参数较严苛
      response = await client.chat.completions.create({
        model: model,
        messages: [
          { role: 'user', content: 'Ping' },
        ],
        temperature: 0.1,
        max_tokens: 30,
      });
    }

    const latencyMs = Date.now() - startTime;
    const reply = response?.choices?.[0]?.message?.content || response?.choices?.[0]?.text || 'PONG';

    if (!response?.choices || response.choices.length === 0) {
      const respStr = typeof response === 'string' ? response : JSON.stringify(response);
      let errorMsg = `模型端未返回有效的 choices 节点`;
      if (respStr.includes('<!doctype') || respStr.includes('<html')) {
        errorMsg = '接口地址返回了 Web 管理控制台网页(HTML)，说明 Base URL 缺少 /v1 路径！请检查配置';
      }
      return res.status(502).json({
        success: false,
        latency_ms: latencyMs,
        message: `${errorMsg} (原始响应: ${respStr.slice(0, 150)}...)`,
        error_code: 'INVALID_API_RESPONSE',
      });
    }

    return res.json({
      success: true,
      latency_ms: latencyMs,
      model_used: model,
      reply: String(reply).trim(),
    });
  } catch (err: any) {
    const latencyMs = Date.now() - startTime;
    console.error('[Ping Error]:', err);
    const formatted = formatLlmError(err, llmCtx);
    return res.status(formatted.statusCode).json({
      success: false,
      latency_ms: latencyMs,
      message: formatted.message,
      error_code: formatted.errorCode,
      error_type: formatted.errorType,
    });
  }
});

// 动态根据 URL 和 Key 获取支持的模型列表
router.post('/fetch-models', async (req: Request, res: Response) => {
  let llmCtx = { model: '', baseUrl: '' };
  try {
    const config: ProviderConfig = req.body.provider_config;
    const validation = validateProviderConfig(config);
    if (!validation.valid) {
      return res.status(400).json({
        success: false,
        message: validation.message,
        error_code: validation.errorCode,
        error_type: validation.errorType,
      });
    }

    const { client, baseURL } = getLlmClient(config, { timeoutMs: 15000 });
    llmCtx = { model: 'models.list', baseUrl: baseURL };

    // 调用 OpenAI 兼容标准的 models.list()
    const response = await client.models.list();
    const rawList: string[] = [];

    if (response && Array.isArray((response as any).data)) {
      for (const item of (response as any).data) {
        if (item && item.id) {
          rawList.push(String(item.id).trim());
        }
      }
    }

    // 过滤掉非 LLM 对话模型（如 embedding、whisper、tts 等），优先展示可用于简历分析的聊天模型
    const isExcluded = (id: string) => {
      const lower = id.toLowerCase();
      return (
        lower.includes('embedding') ||
        lower.includes('rerank') ||
        lower.includes('whisper') ||
        lower.includes('tts') ||
        lower.includes('audio') ||
        lower.includes('dall-e') ||
        lower.includes('moderation') ||
        lower.includes('realtime')
      );
    };

    const chatModels = rawList.filter(id => !isExcluded(id));
    const otherModels = rawList.filter(id => isExcluded(id));
    const sortedModels = [...chatModels, ...otherModels];

    if (sortedModels.length === 0) {
      return res.json({
        success: false,
        message: '接口未返回任何可用模型，您可在下方手动输入模型名称',
        models: [],
      });
    }

    return res.json({
      success: true,
      models: sortedModels,
      total: sortedModels.length,
    });
  } catch (err: any) {
    console.warn('[Fetch Models Error]:', err.message);
    const formatted = formatLlmError(err, llmCtx);
    return res.status(formatted.statusCode).json({
      success: false,
      message: `获取模型列表失败: ${formatted.message}`,
      error_code: formatted.errorCode,
      error_type: formatted.errorType,
      models: [],
    });
  }
});

export default router;
