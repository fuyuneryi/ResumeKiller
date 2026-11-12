import { Router, Request, Response } from 'express';
import { getLlmClient } from '../services/llm';
import { PROMPTS } from '../services/prompts';
import { ProviderConfig } from '../types';

const router = Router();

router.post('/ping', async (req: Request, res: Response) => {
  const startTime = Date.now();
  try {
    const config: ProviderConfig = req.body.provider_config;
    if (!config || !config.apiKey) {
      return res.status(400).json({ success: false, message: '请提供有效的 API Key' });
    }

    const { client, model } = getLlmClient(config);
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
        errorMsg = '接口地址返回了 Web 管理控制台网页(HTML)，说明 Base URL 缺少 /v1 路径！系统已自动为您补全 /v1，请重试';
      }
      return res.status(500).json({
        success: false,
        latency_ms: latencyMs,
        message: `${errorMsg} (原始响应: ${respStr.slice(0, 150)}...)`,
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
    return res.status(500).json({
      success: false,
      latency_ms: latencyMs,
      message: err.message || '模型连接失败，请检查配置',
    });
  }
});

export default router;
