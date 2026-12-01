import { Router, Request, Response } from 'express';
import multer from 'multer';
import pdfParse from 'pdf-parse';
import mammoth from 'mammoth';
import { randomUUID } from 'crypto';
import { getLlmClient, safeExtractJson, validateProviderConfig, formatLlmError } from '../services/llm';
import { PROMPTS } from '../services/prompts';
import { sanitizeResumeBlockText } from '../services/outputSanitizer';
import { cleanExtractedResumeText } from '../services/pdfTextCleaner';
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

    const cleanedText =
      fileName.endsWith('.pdf') || fileName.endsWith('.docx') || fileName.endsWith('.doc')
        ? cleanExtractedResumeText(extractedText)
        : extractedText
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

    const validation = validateProviderConfig(config);
    if (!validation.valid) {
      return res.status(400).json({
        success: false,
        message: validation.message,
        error_code: validation.errorCode,
        error_type: validation.errorType,
      });
    }

    const { client, model, baseURL } = getLlmClient(config, { timeoutMs: 35000 });
    const llmCtx = { model, baseUrl: baseURL };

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
      msg = `当前模型可能不支持图片视觉识别。建议：1. 在右上角「模型配置」中更换为支持 Vision 的模型（如 glm-4v / gpt-4o 等）；2. 或使用微信/系统自带截图提取文字直接粘贴。`;
    }
    const formatted = formatLlmError(err);
    return res.status(formatted.statusCode).json({
      success: false,
      message: msg.includes('不支持图片') ? msg : formatted.message,
      error_code: formatted.errorCode,
      error_type: formatted.errorType,
    });
  }
});

// 2. 靶向体检与硬伤预警诊断 (Step 2)
router.post('/analyze', async (req: Request, res: Response) => {
  let llmCtx = { model: '', baseUrl: '' };
  try {
    const { jd_text, resume_text, provider_config } = req.body;
    if (!jd_text || !resume_text) {
      return res.status(400).json({ success: false, message: '请提供完整的目标岗位 JD 和简历文本' });
    }

    const config: ProviderConfig = provider_config;
    const validation = validateProviderConfig(config);
    if (!validation.valid) {
      return res.status(400).json({
        success: false,
        message: validation.message,
        error_code: validation.errorCode,
        error_type: validation.errorType,
      });
    }

    const { client, model, baseURL } = getLlmClient(config, { timeoutMs: 45000 });
    llmCtx = { model, baseUrl: baseURL };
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
    console.error('[Analyze LLM Error]:', err);
    const formatted = formatLlmError(err, llmCtx);
    return res.status(formatted.statusCode).json({
      success: false,
      message: `靶向体检失败: ${formatted.message}`,
      error_code: formatted.errorCode,
      error_type: formatted.errorType,
    });
  }
});

// 3. 结构化 Block 靶向重构 (Step 3)
router.post('/refactor', async (req: Request, res: Response) => {
  let llmCtx = { model: '', baseUrl: '' };
  try {
    const { session_id, jd_text, resume_text, provider_config } = req.body;
    const config: ProviderConfig = provider_config;
    const validation = validateProviderConfig(config);
    if (!validation.valid) {
      return res.status(400).json({
        success: false,
        message: validation.message,
        error_code: validation.errorCode,
        error_type: validation.errorType,
      });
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

    const { client, model, baseURL } = getLlmClient(config, { timeoutMs: 50000 });
    llmCtx = { model, baseUrl: baseURL };
    const { system, userTemplate, recommendedConfig } = PROMPTS.refactorBlocks;

    // 匹配开源领域知识库
    const domainKnowledge = matchDomainKnowledge(targetJd);
    const knowledgeSection = buildKnowledgePromptSection(domainKnowledge);
    const userMessage = userTemplate(targetJd, targetResume);
    const enrichedUserMessage = knowledgeSection ? `${knowledgeSection}\n\n${userMessage}` : userMessage;

    let completion: any;
    try {
      completion = await client.chat.completions.create({
        model: model,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: enrichedUserMessage },
        ],
        temperature: recommendedConfig.temperature,
        max_tokens: recommendedConfig.max_tokens,
      });
    } catch (tokenErr: any) {
      console.warn('[Refactor] 8192 tokens 调用受限，自动降级至 4096 重试:', tokenErr.message);
      completion = await client.chat.completions.create({
        model: model,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: enrichedUserMessage },
        ],
        temperature: recommendedConfig.temperature,
        max_tokens: 4096,
      });
    }

    if (!completion?.choices || completion.choices.length === 0) {
      throw new Error(`模型未返回有效生成内容，原始响应: ${JSON.stringify(completion)}`);
    }

    let rawResponse = completion.choices[0]?.message?.content || '{}';
    console.log('[Refactor LLM Raw Response Length]:', rawResponse.length, 'finish_reason:', completion.choices[0]?.finish_reason);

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
        max_tokens: 6000,
      });
      rawResponse = retryCompletion?.choices?.[0]?.message?.content || '{}';
      console.log('[Refactor Retry LLM Raw Response Length]:', rawResponse.length);
    }

    const extractBlocksFromParsed = (parsed: any): any[] => {
      if (Array.isArray(parsed)) return parsed;
      if (parsed && typeof parsed === 'object') {
        if (Array.isArray(parsed.blocks)) return parsed.blocks;
        if (Array.isArray(parsed.resume_blocks)) return parsed.resume_blocks;
        if (Array.isArray(parsed.modules)) return parsed.modules;
        if (Array.isArray(parsed.sections)) return parsed.sections;
        if (parsed.data && Array.isArray(parsed.data.blocks)) return parsed.data.blocks;
        if (parsed.data && Array.isArray(parsed.data)) return parsed.data;
        if (parsed.result && Array.isArray(parsed.result)) return parsed.result;
      }
      return [];
    };

    const parsedData = safeExtractJson<any>(rawResponse);
    let candidateList: any[] = extractBlocksFromParsed(parsedData);

    // 核心防截断接力机制：若首次生成触发了 length 截断或漏掉了原简历中的项目经历，自动接力补全全部项目经历与教育背景
    const finishReason = completion.choices[0]?.finish_reason;
    const hasProjectBlocks = candidateList.some(
      (b: any) => b.type === 'project' || String(b.title || '').includes('项目')
    );
    const resumeHasProjects = /项目|project/i.test(targetResume);

    if ((finishReason === 'length' || !hasProjectBlocks) && resumeHasProjects) {
      console.log('[Refactor Continuation] 检测到输出截断或缺少项目经历模块，启动第 2 阶段自动补全全部项目经历...');
      try {
        const projPrompt = PROMPTS.refactorProjectsFallback;
        const projUserMsg = projPrompt.userTemplate(targetJd, targetResume);
        let projCompletion: any;
        try {
          projCompletion = await client.chat.completions.create({
            model: model,
            messages: [
              { role: 'system', content: projPrompt.system },
              { role: 'user', content: projUserMsg },
            ],
            temperature: projPrompt.recommendedConfig.temperature,
            max_tokens: projPrompt.recommendedConfig.max_tokens,
          });
        } catch (e) {
          projCompletion = await client.chat.completions.create({
            model: model,
            messages: [
              { role: 'system', content: projPrompt.system },
              { role: 'user', content: projUserMsg },
            ],
            temperature: 0.3,
            max_tokens: 4096,
          });
        }

        const projRaw = projCompletion?.choices?.[0]?.message?.content || '{}';
        console.log('[Refactor Continuation Raw Length]:', projRaw.length);
        const projParsed = safeExtractJson<any>(projRaw);
        const projBlocks = extractBlocksFromParsed(projParsed);

        if (projBlocks.length > 0) {
          // 过滤掉已存在的同名模块，将补全的所有项目经历与教育背景追加进去
          const existingTitles = new Set(candidateList.map((b: any) => String(b.title || '').trim()));
          for (const pb of projBlocks) {
            const pTitle = String(pb.title || '').trim();
            if (!existingTitles.has(pTitle)) {
              candidateList.push(pb);
              existingTitles.add(pTitle);
            }
          }
          console.log('[Refactor Continuation Success] 合并后总模块数:', candidateList.length);
        }
      } catch (contErr: any) {
        console.warn('[Refactor Continuation Warning] 补全项目经历阶段异常:', contErr.message);
      }
    }

    if (!candidateList || candidateList.length === 0) {
      console.error('[Refactor Extract Error] Failed to find blocks in parsed data:', JSON.stringify(parsedData));
      console.error('[Refactor Raw Response Preview]:', rawResponse.slice(0, 500));
      throw new Error(`模型返回了非预期结构，未能识别到重构模块列表。模型响应前 200 字：${rawResponse.slice(0, 200)}`);
    }

    const rawBlocks: ResumeBlock[] = candidateList.map((b, index) => ({
      id: b.id || `block_${index + 1}`,
      type: b.type || 'other',
      title: b.title || `模块 ${index + 1}`,
      original_text: b.original_text || '',
      refactored_text: sanitizeResumeBlockText(b.refactored_text || ''),
      change_rationale: sanitizeResumeBlockText(b.change_rationale || '对标目标岗位强化表达'),
      status: 'accepted',
    }));

    // 将同大类的 work / project / education 归拢为清晰大模块（100% 保留每段经历内容，避免把大模块拆碎造成视觉负担）
    const MAJOR_TITLES: Record<string, string> = {
      work: '工作经历',
      project: '项目经历',
      education: '教育背景',
    };
    const ensureEntryHeading = (title: string, text: string): string => {
      const trimmedText = (text || '').trim();
      const subtitle = (title || '')
        .replace(/^[【\[]?(?:工作经历|工作经验|实习经历|项目经历|项目经验|重点项目|核心项目|教育背景|教育经历)\s*\d*[】\]]?\s*[：:·\-—]?\s*/i, '')
        .trim();
      if (!subtitle || subtitle.length < 2) return trimmedText;
      if (!trimmedText) return subtitle;
      const firstLine = trimmedText.split('\n')[0] || '';
      const coreKeyword = subtitle.split(/[|｜(（]/)[0].trim();
      if (coreKeyword && firstLine.includes(coreKeyword)) {
        return trimmedText;
      }
      return `${subtitle}\n${trimmedText}`;
    };

    const blocks: ResumeBlock[] = [];
    const majorIndexMap = new Map<string, number>();

    for (const blk of rawBlocks) {
      let normalizedType = blk.type;
      if (normalizedType !== 'work' && /^(?:工作经历|工作经验|实习经历|任职经历)/.test(blk.title || '')) {
        normalizedType = 'work';
      } else if (normalizedType !== 'education' && /^(?:教育背景|教育经历)/.test(blk.title || '')) {
        normalizedType = 'education';
      }

      if (normalizedType === 'work' || normalizedType === 'project' || normalizedType === 'education') {
        const entryRefactored = ensureEntryHeading(blk.title, blk.refactored_text);
        const entryOriginal = ensureEntryHeading(blk.title, blk.original_text);
        const existingIdx = majorIndexMap.get(normalizedType);
        if (existingIdx !== undefined) {
          const target = blocks[existingIdx];
          target.original_text = [target.original_text, entryOriginal].filter(Boolean).join('\n\n');
          target.refactored_text = [target.refactored_text, entryRefactored].filter(Boolean).join('\n\n');
          if (blk.change_rationale && !target.change_rationale.includes(blk.change_rationale)) {
            target.change_rationale = `${target.change_rationale}；${blk.change_rationale}`.slice(0, 140);
          }
          continue;
        }
        majorIndexMap.set(normalizedType, blocks.length);
        blocks.push({
          ...blk,
          type: normalizedType,
          title: MAJOR_TITLES[normalizedType] || blk.title,
          original_text: entryOriginal,
          refactored_text: entryRefactored,
        });
      } else {
        blocks.push(blk);
      }
    }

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
    console.error('[Refactor LLM Error]:', err);
    const formatted = formatLlmError(err, llmCtx);
    return res.status(formatted.statusCode).json({
      success: false,
      message: `简历结构化重构失败: ${formatted.message}`,
      error_code: formatted.errorCode,
      error_type: formatted.errorType,
    });
  }
});

// 4. 局部单个 Block 微调 (Step 3 Human-in-the-loop，支持多轮对话与大 Token 防截断)
router.post('/refine-block', async (req: Request, res: Response) => {
  let llmCtx = { model: '', baseUrl: '' };
  try {
    const {
      block_id,
      block_type,
      block_title,
      current_text,
      instruction,
      chat_history,
      provider_config,
    } = req.body;
    if (!current_text || !instruction) {
      return res.status(400).json({ success: false, message: '请提供待微调文本及具体修改指令' });
    }

    const config: ProviderConfig = provider_config;
    const validation = validateProviderConfig(config);
    if (!validation.valid) {
      return res.status(400).json({
        success: false,
        message: validation.message,
        error_code: validation.errorCode,
        error_type: validation.errorType,
      });
    }

    const { client, model, baseURL } = getLlmClient(config, { timeoutMs: 30000 });
    llmCtx = { model, baseUrl: baseURL };
    const { system, userTemplate, recommendedConfig } = PROMPTS.refineSingleBlock;

    const userMessage = userTemplate(
      block_type || 'project',
      block_title || '经历段落',
      current_text,
      instruction
    );

    const messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
      { role: 'system', content: system },
    ];

    if (Array.isArray(chat_history) && chat_history.length > 0) {
      const validHistory = chat_history
        .filter(
          (item: any) =>
            item &&
            (item.role === 'user' || item.role === 'assistant') &&
            typeof item.content === 'string' &&
            item.content.trim().length > 0
        )
        .slice(-6);

      for (const msg of validHistory) {
        messages.push({
          role: msg.role,
          content: msg.content.trim().slice(0, 600),
        });
      }
    }

    messages.push({ role: 'user', content: userMessage });

    let completion: any;
    try {
      completion = await client.chat.completions.create({
        model: model,
        messages,
        temperature: recommendedConfig.temperature,
        max_tokens: recommendedConfig.max_tokens,
      });
    } catch (tokenErr: any) {
      console.warn('[RefineBlock] 高 max_tokens 或多轮历史调用受限，自动降级至 2048 单轮重试:', tokenErr.message);
      completion = await client.chat.completions.create({
        model: model,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: userMessage },
        ],
        temperature: recommendedConfig.temperature,
        max_tokens: 2048,
      });
    }

    if (!completion?.choices || completion.choices.length === 0) {
      throw new Error(`模型未返回有效生成内容，原始响应: ${JSON.stringify(completion)}`);
    }

    const rawRefinedText = completion.choices[0]?.message?.content?.trim() || current_text;
    const sanitized = sanitizeResumeBlockText(rawRefinedText);
    const refinedText = sanitized || current_text;

    return res.json({
      success: true,
      block_id,
      refined_text: refinedText,
    });
  } catch (err: any) {
    console.error('[RefineBlock LLM Error]:', err);
    const formatted = formatLlmError(err, llmCtx);
    return res.status(formatted.statusCode).json({
      success: false,
      message: `局部微调失败: ${formatted.message}`,
      error_code: formatted.errorCode,
      error_type: formatted.errorType,
    });
  }
});

// 5. 整体调整简历模块合并 (多模块批量融合与旧简历迭代提炼)
router.post('/merge-blocks', async (req: Request, res: Response) => {
  let llmCtx = { model: '', baseUrl: '' };
  try {
    const {
      blocks,
      target_title = '',
      merge_instructions = '',
      merged_block_title = '',
      merged_block_type,
      provider_config,
    } = req.body;

    if (!Array.isArray(blocks) || blocks.length < 2) {
      return res.status(400).json({
        success: false,
        message: '请至少选择 2 个简历模块进行合并',
      });
    }

    const validation = validateProviderConfig(provider_config);
    if (!validation.valid) {
      return res.status(400).json({
        success: false,
        message: validation.message,
        error_code: validation.errorCode,
        error_type: validation.errorType,
      });
    }

    const { client, model, baseURL } = getLlmClient(provider_config, { timeoutMs: 40000 });
    llmCtx = { model, baseUrl: baseURL };

    // 格式化待合并模块文本
    const sourceBlocksText = blocks.map((b: ResumeBlock, idx: number) => {
      const content = (b.refactored_text || b.original_text || '').trim();
      return `### 待合并模块 ${idx + 1}：【${b.title}】 (类型: ${b.type})\n${content}`;
    }).join('\n\n---\n\n');

    const systemPrompt = `你是一位顶级求职咨询顾问与专家级简历架构师，擅长将求职者零散、重叠或旧版本的经历融合成代表性强、逻辑缜密、量化突出的高含金量简历模块。
你的核心任务是：
1. 【去粗取精与去重】：彻底剔除冗长的日常琐事流水账，剔除两段经历中重复或过时的非核心描述；
2. 【业绩成果深度融合】：将多个模块的量化业务价值、系统性能指标、组织影响力融为一体，使之看起来是一段更具规模与深度的综合项目或工作经历；
3. 【STAR 自然叙事护栏】：严格遵守行业优秀简历规范，使用【动词 + 技术栈 + 业务动作 + 量化成果】的自然 Bullet Points 叙述，严禁输出任何形式的【背景】、【行动】、【结果】或 - S:、- T:、- A:、- R: 骨架标签；
4. 【技术栈提取】：归纳提炼这两段经历涉及的核心技术栈列表；
5. 【纯 JSON 输出】：必须且只能返回纯 JSON，不要包含任何 markdown 代码块外部的说明文字。格式如下：
{
  "title": "合并后的精炼标题（如：分布式高并发架构研发与治理）",
  "refactored_text": "合并后的精简排版正文（包含 3~5 条高含金量 bullet points，支持技术栈胶囊）",
  "change_rationale": "合并与提炼逻辑简要说明（不超过 80 字）",
  "tech_stack": ["技术栈1", "技术栈2"]
}`;

    const userPrompt = `【目标求职方向】：${target_title || '通用高端岗位'}
${merge_instructions ? `【用户专属合并诉求】：${merge_instructions}\n` : ''}
${merged_block_title ? `【用户建议新标题】：${merged_block_title}\n` : ''}
【待合并的原始模块集合】：
${sourceBlocksText}

请按照要求将以上 ${blocks.length} 个模块深度提炼融合成 1 个高质量模块，直接输出纯 JSON：`;

    let completion;
    try {
      completion = await client.chat.completions.create({
        model: model,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        temperature: 0.3,
        response_format: { type: 'json_object' },
      });
    } catch (e: any) {
      completion = await client.chat.completions.create({
        model: model,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        temperature: 0.3,
      });
    }

    const rawJson = completion?.choices?.[0]?.message?.content || '{}';
    const parsed = safeExtractJson(rawJson) || {};

    const fallbackTitle = merged_block_title?.trim() || `${blocks[0]?.title || '综合模块'} (合并提炼)`;
    const finalTitle = parsed.title?.trim() || fallbackTitle;
    const finalType = merged_block_type || blocks[0]?.type || 'project';

    let rawMergedText = parsed.refactored_text || '';
    if (!rawMergedText) {
      // 降级拼接
      rawMergedText = blocks.map((b: ResumeBlock) => b.refactored_text || b.original_text).join('\n\n');
    }

    const sanitizedMergedText = sanitizeResumeBlockText(rawMergedText);

    const mergedBlock: ResumeBlock = {
      id: randomUUID(),
      type: finalType,
      title: finalTitle,
      original_text: blocks.map((b: ResumeBlock) => `【${b.title}】\n${b.original_text || b.refactored_text}`).join('\n\n'),
      refactored_text: sanitizedMergedText,
      change_rationale: parsed.change_rationale || `已将「${blocks.map((b: ResumeBlock) => b.title).join('、')}」深度合并提炼，去重并强化了核心量化成果。`,
      status: 'modified',
    };

    return res.json({
      success: true,
      merged_block: mergedBlock,
      source_block_ids: blocks.map((b: ResumeBlock) => b.id),
    });
  } catch (err: any) {
    console.error('[MergeBlocks LLM Error]:', err);
    const formatted = formatLlmError(err, llmCtx);
    return res.status(formatted.statusCode).json({
      success: false,
      message: `模块智能合并失败: ${formatted.message}`,
      error_code: formatted.errorCode,
      error_type: formatted.errorType,
    });
  }
});

export default router;
