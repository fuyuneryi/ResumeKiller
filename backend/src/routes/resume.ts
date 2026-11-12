import { Router, Request, Response } from 'express';
import multer from 'multer';
import pdfParse from 'pdf-parse';
import mammoth from 'mammoth';
import { randomUUID } from 'crypto';
import { getLlmClient, safeExtractJson } from '../services/llm';
import { PROMPTS } from '../services/prompts';
import { getSessionById, saveSession } from '../db';
import { DiagnosisResult, ProviderConfig, ResumeBlock } from '../types';
import { matchDomainKnowledge, buildKnowledgePromptSection } from '../services/knowledgeMatcher';

const router = Router();
const upload = multer({ storage: multer.memoryStorage() });

// 1. 上传解析简历文件 (PDF / DOCX)
router.post('/parse-file', upload.single('file'), async (req: Request, res: Response) => {
  try {
    const file = req.file;
    if (!file) {
      return res.status(400).json({ success: false, message: '请选择要上传的文件' });
    }

    const fileName = file.originalname.toLowerCase();
    let extractedText = '';

    if (fileName.endsWith('.pdf')) {
      const pdfData = await pdfParse(file.buffer);
      extractedText = pdfData.text || '';
    } else if (fileName.endsWith('.docx') || fileName.endsWith('.doc')) {
      const result = await mammoth.extractRawText({ buffer: file.buffer });
      extractedText = result.value || '';
    } else if (fileName.endsWith('.txt') || fileName.endsWith('.md')) {
      extractedText = file.buffer.toString('utf-8');
    } else {
      return res.status(400).json({ success: false, message: '仅支持 .pdf, .docx, .txt 或 .md 文件' });
    }

    const cleanedText = extractedText
      .replace(/\r\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();

    return res.json({
      success: true,
      file_name: file.originalname,
      text: cleanedText,
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, message: `文件解析失败: ${err.message}` });
  }
});

// 1.1 上传或粘贴截图提取岗位 JD (多模态 Vision 智能识别)
router.post('/parse-jd-image', upload.single('image'), async (req: Request, res: Response) => {
  try {
    const file = req.file;
    if (!file) {
      return res.status(400).json({ success: false, message: '请选择或粘贴要识别的 JD 截图' });
    }

    let config: ProviderConfig;
    try {
      config = req.body.provider_config ? JSON.parse(req.body.provider_config) : null;
    } catch (e) {
      config = req.body.provider_config;
    }

    if (!config || !config.apiKey) {
      return res.status(400).json({ success: false, message: '请先在右上角配置并验证模型 API Key' });
    }

    const { client, model } = getLlmClient(config);

    const mimeType = file.mimetype || 'image/png';
    const base64Image = `data:${mimeType};base64,${file.buffer.toString('base64')}`;

    const completion = await client.chat.completions.create({
      model: model,
      messages: [
        {
          role: 'user',
          content: [
            {
              type: 'text',
              text: '你是一名专业的招聘文本提取助手。请仔细识别并提取这张招聘岗位截图中的所有核心信息：包含【岗位名称】、【薪资范围】、【岗位职责】、【任职要求】等。直接输出提取并排版整洁的纯文本，严禁包含任何前缀闲聊或解释。',
            },
            {
              type: 'image_url',
              image_url: {
                url: base64Image,
              },
            },
          ],
        },
      ],
      max_tokens: 2000,
      temperature: 0.1,
    });

    const extractedText = completion?.choices?.[0]?.message?.content?.trim() || '';

    if (!extractedText) {
      return res.status(500).json({ success: false, message: '未能从截图中识别出有效文本，请确认图片清晰度' });
    }

    return res.json({
      success: true,
      text: extractedText,
    });
  } catch (err: any) {
    console.error('[Parse JD Image Error]:', err);
    let msg = err.message || '截图识别失败';
    if (msg.includes('support') || msg.includes('vision') || msg.includes('image') || msg.includes('400')) {
      msg = `当前模型可能不支持图片视觉识别。您可以：1. 在设置中更换为支持 Vision 的模型（如 glm-4v / gpt-4o 等）；2. 或使用微信/电脑截图软件自带的【提取文字】直接粘贴。`;
    }
    return res.status(500).json({ success: false, message: msg });
  }
});

// 2. 靶向体检与硬伤预警诊断 (Step 2)
router.post('/analyze', async (req: Request, res: Response) => {
  try {
    const { jd_text, resume_text, provider_config } = req.body;
    if (!jd_text || !resume_text) {
      return res.status(400).json({ success: false, message: '请提供完整的目标岗位 JD 和简历文本' });
    }

    const config: ProviderConfig = provider_config;
    if (!config || !config.apiKey) {
      return res.status(400).json({ success: false, message: '请配置模型 API Key' });
    }

    const { client, model } = getLlmClient(config);
    const { system, userTemplate, recommendedConfig } = PROMPTS.analyzeAndDiagnose;

    // 匹配开源领域知识库
    const domainKnowledge = matchDomainKnowledge(jd_text);
    const knowledgeSection = buildKnowledgePromptSection(domainKnowledge);
    const userMessage = userTemplate(jd_text, resume_text);
    const enrichedUserMessage = knowledgeSection ? `${knowledgeSection}\n\n${userMessage}` : userMessage;

    const completion = await client.chat.completions.create({
      model: model,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: enrichedUserMessage },
      ],
      temperature: recommendedConfig.temperature,
      max_tokens: recommendedConfig.max_tokens,
    });

    if (!completion?.choices || completion.choices.length === 0) {
      throw new Error(`模型未返回有效生成内容，原始响应: ${JSON.stringify(completion)}`);
    }

    const rawResponse = completion.choices[0]?.message?.content || '{}';
    console.log('[Analyze LLM Response Received Length]:', rawResponse.length);
    const parsedData = safeExtractJson<DiagnosisResult & { target_title?: string }>(rawResponse);

    const sessionId = randomUUID();
    const targetTitle = parsedData.target_title || '目标岗位';

    const diagnosisResult: DiagnosisResult = {
      match_score: typeof parsedData.match_score === 'number' ? parsedData.match_score : 60,
      match_level: parsedData.match_level || '需重点对标优化',
      hr_first_impression: parsedData.hr_first_impression || '经历与岗位存在一定契合度，但在关键量化指标和痛点上仍有差距。',
      critical_flaws: Array.isArray(parsedData.critical_flaws) ? parsedData.critical_flaws.slice(0, 3) : [],
      hidden_expectations: Array.isArray(parsedData.hidden_expectations) ? parsedData.hidden_expectations.slice(0, 2) : [],
    };

    await saveSession({
      id: sessionId,
      target_title: targetTitle,
      jd_content: jd_text,
      raw_resume: resume_text,
      diagnosis_json: JSON.stringify(diagnosisResult),
    });

    return res.json({
      success: true,
      session_id: sessionId,
      target_title: targetTitle,
      matched_domain: domainKnowledge?.name || '通用高薪职场',
      ...diagnosisResult,
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, message: `靶向体检失败: ${err.message}` });
  }
});

// 3. 结构化 Block 靶向重构 (Step 3)
router.post('/refactor', async (req: Request, res: Response) => {
  try {
    const { session_id, jd_text, resume_text, provider_config } = req.body;
    const config: ProviderConfig = provider_config;
    if (!config || !config.apiKey) {
      return res.status(400).json({ success: false, message: '请配置模型 API Key' });
    }

    let targetJd = jd_text;
    let targetResume = resume_text;
    let existingSession = null;

    if (session_id) {
      existingSession = await getSessionById(session_id);
      if (existingSession) {
        targetJd = targetJd || existingSession.jd_content;
        targetResume = targetResume || existingSession.raw_resume;
      }
    }

    if (!targetJd || !targetResume) {
      return res.status(400).json({ success: false, message: '无法获取有效的 JD 或简历文本' });
    }

    const { client, model } = getLlmClient(config);
    const { system, userTemplate, recommendedConfig } = PROMPTS.refactorBlocks;

    // 匹配开源领域知识库
    const domainKnowledge = matchDomainKnowledge(targetJd);
    const knowledgeSection = buildKnowledgePromptSection(domainKnowledge);
    const userMessage = userTemplate(targetJd, targetResume);
    const enrichedUserMessage = knowledgeSection ? `${knowledgeSection}\n\n${userMessage}` : userMessage;

    const completion = await client.chat.completions.create({
      model: model,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: enrichedUserMessage },
      ],
      temperature: recommendedConfig.temperature,
      max_tokens: recommendedConfig.max_tokens,
    });

    if (!completion?.choices || completion.choices.length === 0) {
      throw new Error(`模型未返回有效生成内容，原始响应: ${JSON.stringify(completion)}`);
    }

    console.log('[Refactor LLM Full Choice 0]:', JSON.stringify(completion.choices[0]));
    let rawResponse = completion.choices[0]?.message?.content || '{}';
    console.log('[Refactor LLM Raw Response Length]:', rawResponse.length);

    // 智能降级重试：若模型返回了空内容 "{}" 或异常简短，尝试将 system 融入 user 单条消息重发
    if (rawResponse.trim() === '{}' || rawResponse.trim().length < 10) {
      console.warn('[Refactor Warning] 模型首次返回空对象 {}，尝试纯 User 消息降级重试...');
      const fallbackPrompt = `${system}\n\n${enrichedUserMessage}`;
      const retryCompletion = await client.chat.completions.create({
        model: model,
        messages: [
          { role: 'user', content: fallbackPrompt },
        ],
        temperature: 0.2,
        max_tokens: 3500,
      });
      rawResponse = retryCompletion?.choices?.[0]?.message?.content || '{}';
      console.log('[Refactor Retry LLM Raw Response Length]:', rawResponse.length);
    }

    const parsedData = safeExtractJson<any>(rawResponse);

    // 智能提取 blocks 数组（多层级容错与多字段兼容）
    let candidateList: any[] = [];
    if (Array.isArray(parsedData)) {
      candidateList = parsedData;
    } else if (parsedData && typeof parsedData === 'object') {
      if (Array.isArray(parsedData.blocks)) {
        candidateList = parsedData.blocks;
      } else if (Array.isArray(parsedData.resume_blocks)) {
        candidateList = parsedData.resume_blocks;
      } else if (Array.isArray(parsedData.modules)) {
        candidateList = parsedData.modules;
      } else if (Array.isArray(parsedData.sections)) {
        candidateList = parsedData.sections;
      } else if (parsedData.data && Array.isArray(parsedData.data.blocks)) {
        candidateList = parsedData.data.blocks;
      } else if (parsedData.data && Array.isArray(parsedData.data)) {
        candidateList = parsedData.data;
      } else if (parsedData.result && Array.isArray(parsedData.result)) {
        candidateList = parsedData.result;
      }
    }

    if (!candidateList || candidateList.length === 0) {
      console.error('[Refactor Extract Error] Failed to find blocks in parsed data:', JSON.stringify(parsedData));
      console.error('[Refactor Raw Response Preview]:', rawResponse.slice(0, 500));
      throw new Error(`模型返回了非预期结构，未能识别到重构模块列表。模型响应前 200 字：${rawResponse.slice(0, 200)}`);
    }

    const blocks: ResumeBlock[] = candidateList.map((b, index) => ({
      id: b.id || `block_${index + 1}`,
      type: b.type || 'other',
      title: b.title || `模块 ${index + 1}`,
      original_text: b.original_text || '',
      refactored_text: b.refactored_text || '',
      change_rationale: b.change_rationale || '对标目标岗位强化表达',
      status: 'accepted',
    }));

    if (existingSession) {
      existingSession.blocks_json = JSON.stringify(blocks);
      await saveSession(existingSession);
    }

    return res.json({
      success: true,
      session_id: session_id || existingSession?.id,
      blocks,
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, message: `简历结构化重构失败: ${err.message}` });
  }
});

// 4. 局部单个 Block 微调 (Step 3 Human-in-the-loop)
router.post('/refine-block', async (req: Request, res: Response) => {
  try {
    const { block_id, block_type, block_title, current_text, instruction, provider_config } = req.body;
    if (!current_text || !instruction) {
      return res.status(400).json({ success: false, message: '请提供待微调文本及具体修改指令' });
    }

    const config: ProviderConfig = provider_config;
    if (!config || !config.apiKey) {
      return res.status(400).json({ success: false, message: '请配置模型 API Key' });
    }

    const { client, model } = getLlmClient(config);
    const { system, userTemplate, recommendedConfig } = PROMPTS.refineSingleBlock;

    const userMessage = userTemplate(
      block_type || 'project',
      block_title || '经历段落',
      current_text,
      instruction
    );

    const completion = await client.chat.completions.create({
      model: model,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: userMessage },
      ],
      temperature: recommendedConfig.temperature,
      max_tokens: recommendedConfig.max_tokens,
    });

    if (!completion?.choices || completion.choices.length === 0) {
      throw new Error(`模型未返回有效生成内容，原始响应: ${JSON.stringify(completion)}`);
    }

    const refinedText = completion.choices[0]?.message?.content?.trim() || current_text;

    return res.json({
      success: true,
      block_id,
      refined_text: refinedText,
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, message: `局部微调失败: ${err.message}` });
  }
});

export default router;
