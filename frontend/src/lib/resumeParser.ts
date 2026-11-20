import { BlockType, ResumeBlock } from '../types';

const DATE_RANGE_REGEX =
  /(?:19|20)\d{2}(?:[./年]\d{1,2}月?|-(?!\d{3})\d{1,2}(?!\d))?\s*[-~至—–]\s*(?:(?:19|20)\d{2}(?:[./年]\d{1,2}月?|-(?!\d{3})\d{1,2}(?!\d))?|至今|现在)/;

/**
 * 提供标准 5 模块空白骨架，供用户在独立简历修改模式中一键开写
 */
export function createDefaultBlankBlocks(): ResumeBlock[] {
  return [
    {
      id: 'block_summary',
      type: 'summary',
      title: '个人优势',
      original_text: '',
      refactored_text:
        '- 从业经验：X 年相关领域实战经验，主导过多个核心项目从 0 到 1 交付落地。\n- 核心专长：擅长跨团队协同与业务难点攻坚，注重流程规范与质量稳定性。\n- 个人特质：自驱力强，有良好的文档沉淀与结果复盘习惯。',
      change_rationale: '',
      status: 'accepted',
    },
    {
      id: 'block_skills',
      type: 'skills',
      title: '核心技能',
      original_text: '',
      refactored_text:
        '【核心能力】熟练掌握岗位核心技术栈 / 业务方法论与常用分析工具\n【工程与协作】熟悉团队协作流程、版本管理及项目排期交付规范\n【加分项】具备相关跨端开发 / 数据分析 / 自动化提效实践经验',
      change_rationale: '',
      status: 'accepted',
    },
    {
      id: 'block_work_1',
      type: 'work',
      title: '工作经历',
      original_text: '',
      refactored_text:
        '某某科技有限公司 | 核心岗位名称 | 2022.06 - 至今\n- 【核心职责】主导核心业务模块方案设计与日常迭代开发，保障线上高质量按期上线。\n- 【效能提升】沉淀通用方法或优化核心流程，显著提升团队协同与业务交付效率。\n- 【问题攻坚】排查并解决业务运行中的关键瓶颈或体验痛点，保障服务稳定。',
      change_rationale: '',
      status: 'accepted',
    },
    {
      id: 'block_proj_1',
      type: 'project',
      title: '项目经历 1',
      original_text: '',
      refactored_text:
        '核心项目名称 | 担任角色 | 2023.03 - 2024.06\n技术栈：填写核心技术或工具（非技术岗可删除此行）\n- 【项目背景】简述业务场景与核心痛点。\n- 【关键动作】描述你独立设计、主导或协同落地的关键方案。\n- 【产出成果】补充可感知的结果收益（如效率提升 XX%、核心指标增长 XX%）。',
      change_rationale: '',
      status: 'accepted',
    },
    {
      id: 'block_education',
      type: 'education',
      title: '教育背景',
      original_text: '',
      refactored_text:
        '某某大学 | 所学专业 | 本科 | 2018.09 - 2022.06\n- 主修课程与荣誉：列出核心专业课程、奖学金或校内实践经历。',
      change_rationale: '',
      status: 'accepted',
    },
  ];
}

interface SectionRule {
  type: BlockType;
  defaultTitle: string;
  patterns: RegExp[];
}

const SECTION_RULES: SectionRule[] = [
  {
    type: 'summary',
    defaultTitle: '个人优势',
    patterns: [
      /^(?:个人优势|个人总结|自我评价|个人简介|个人概述|基本情况|基本信息|核心优势)$/i,
      /^(?:summary|profile|about\s*me|objective)$/i,
    ],
  },
  {
    type: 'skills',
    defaultTitle: '核心技能',
    patterns: [
      /^(?:核心技能(?:与专业专长|与专长)?|专业技能(?:与专长)?|掌握技能|个人技能|技能清单|技能专长|技术栈|专业能力)$/i,
      /^(?:skills|expertise|technical\s*skills)$/i,
    ],
  },
  {
    type: 'work',
    defaultTitle: '工作经历',
    patterns: [
      /^(?:工作经历|工作经验|实习经历|任职经历|职业经历|从业经历)$/i,
      /^(?:work\s*experience|experience|employment)$/i,
    ],
  },
  {
    type: 'project',
    defaultTitle: '项目经历',
    patterns: [
      /^(?:项目经历|项目经验|重点项目|核心项目|代表项目)$/i,
      /^(?:projects|project\s*experience|projectexperience)$/i,
    ],
  },
  {
    type: 'education',
    defaultTitle: '教育背景',
    patterns: [
      /^(?:教育背景|教育经历|学历信息|学校经历|教育情况)$/i,
      /^(?:education)$/i,
    ],
  },
];

const DECORATIVE_LINE_REGEX = /^(?:personal\s*resume|resume|cv|curriculum\s*vitae|个人求职简历|个人简历)$/i;

function normalizeHeadingCandidate(line: string): string {
  return line
    .replace(/^#{1,6}\s*/, '')
    .replace(/^[【\[]([^】\]]+)[】\]]$/, '$1')
    .replace(/[：:]\s*$/, '')
    .trim();
}

function matchSectionRule(line: string): SectionRule | null {
  const candidate = normalizeHeadingCandidate(line);
  if (!candidate || candidate.length > 30) return null;
  for (const rule of SECTION_RULES) {
    if (rule.patterns.some(re => re.test(candidate))) {
      return rule;
    }
  }
  return null;
}

function isWorkSubHeading(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed || trimmed.length > 75) return false;
  if (/^(?:[-•*]|\d+[.、])/.test(trimmed)) return false;
  if (/^(?:工作描述|工作内容|主要职责|岗位职责|业绩成果|项目描述|主修课程)[：:]/.test(trimmed)) return false;
  if (/^###\s+/.test(trimmed)) return true;
  return (
    DATE_RANGE_REGEX.test(trimmed) &&
    (/(?:公司|工作室|集团|科技|网|中心|研究院)/.test(trimmed) || /[|｜·]/.test(trimmed))
  );
}

function extractWorkDisplayTitle(headingLine: string, fallbackIndex: number): string {
  const noHeading = headingLine.replace(/^#{1,6}\s*/, '').trim();
  const companyPart = noHeading
    .split(/[|｜·]/)[0]
    .replace(/[\[【(（].*?[\]】)）]/g, ' ')
    .replace(DATE_RANGE_REGEX, ' ')
    .trim();
  return companyPart ? `工作经历：${companyPart}` : `工作经历 ${fallbackIndex}`;
}

function isProjectSubHeading(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed || trimmed.length > 70) return false;
  if (/^(?:[-•*]|\d+[.、])/.test(trimmed)) return false;
  if (/^(?:项目描述|相关技术|责任描述|技术栈|主修课程|校内荣誉)[：:]/.test(trimmed)) return false;
  if (/(?:公司|大学|学院|毕业|本科|硕士|博士)/.test(trimmed)) return false;
  if (/^###\s+/.test(trimmed)) return true;
  return DATE_RANGE_REGEX.test(trimmed);
}

function cleanProjectLabel(text: string): string {
  return text
    .replace(/[\[【(（]\s*(?:项目经历|项目经验|重点项目|核心项目|代表项目|项目)\s*\d*\s*[\]】)）]/gi, ' ')
    .replace(/[\[【(（].*?[\]】)）]/g, ' ')
    .replace(DATE_RANGE_REGEX, ' ')
    .trim()
    .replace(/^(?:项目经历|项目经验|重点项目|核心项目|代表项目|项目)\s*\d*\s*/i, '')
    .replace(/^[：:·\-—\s]+/, '')
    .replace(/[|｜·\-—:：\s]+$/, '')
    .trim();
}

function extractProjectDisplayTitle(headingLine: string, fallbackIndex: number): string {
  const noHeading = headingLine.replace(/^#{1,6}\s*/, '').trim();

  if (/[|｜]/.test(noHeading)) {
    const pipeParts = noHeading.split(/[|｜]/).map(s => s.trim()).filter(Boolean);
    const namePart = pipeParts.find(p => p.replace(DATE_RANGE_REGEX, '').trim().length > 0);
    if (namePart) {
      const cleanedPipe = cleanProjectLabel(namePart);
      if (cleanedPipe) return `项目经历：${cleanedPipe}`;
    }
  }

  const bracketWithYearIdx = noHeading.search(/[\[【(（]\s*(?:19|20)\d{2}/);
  const dateIdx = noHeading.search(DATE_RANGE_REGEX);
  const cutIdx =
    bracketWithYearIdx > 0 && dateIdx > 0
      ? Math.min(bracketWithYearIdx, dateIdx)
      : bracketWithYearIdx > 0
      ? bracketWithYearIdx
      : dateIdx > 0
      ? dateIdx
      : -1;

  if (cutIdx > 0) {
    const beforeDate = cleanProjectLabel(noHeading.slice(0, cutIdx));
    if (beforeDate) return `项目经历：${beforeDate}`;
  }

  const withoutMeta = cleanProjectLabel(noHeading);
  const firstSegment = withoutMeta.split(/\s*[·|｜]\s*/)[0]?.split(/\s+/)[0] || '';
  const cleaned = firstSegment
    .replace(/(?:前端负责人|后端负责人|项目负责人|核心后端|核心前端|骨干开发|核心开发|独立开发|高级开发|开发工程师|负责人|开发者)$/, '')
    .trim();
  return cleaned ? `项目经历：${cleaned}` : `项目经历 ${fallbackIndex}`;
}

function detectTitleFromText(rawText: string): string {
  const intentMatch = rawText.match(/(?:求职意向|意向岗位|目标岗位)[：:]\s*([^\n|｜]+)/);
  if (intentMatch && intentMatch[1]) {
    return intentMatch[1].trim();
  }

  const lines = rawText
    .split(/\r?\n/)
    .map(l => l.trim())
    .filter(Boolean);
  for (const line of lines.slice(0, 5)) {
    if (DECORATIVE_LINE_REGEX.test(line)) continue;
    const mdH1 = line.match(/^#\s+(.+)$/);
    if (mdH1 && mdH1[1]) {
      const candidate = mdH1[1].replace(/[·|｜].*$/, '').trim();
      if (candidate && candidate.length <= 24) return candidate;
    }
  }
  return '个人简历';
}

function guessBlockTypeByContent(text: string): { type: BlockType; title: string } {
  if (/大学|学院|本科|硕士|博士|主修课程|毕业/.test(text) && !/项目描述|公司/.test(text)) {
    return { type: 'education', title: '教育背景' };
  }
  if (/项目描述|技术栈|相关技术|责任描述/.test(text)) {
    const firstLine = text.split(/\r?\n/)[0] || '';
    return { type: 'project', title: extractProjectDisplayTitle(firstLine, 1) };
  }
  if (/熟练掌握|掌握技能|熟悉|核心技能/.test(text)) {
    return { type: 'skills', title: '核心技能' };
  }
  if (/公司|有限公司|集团|职责|工作/.test(text) && DATE_RANGE_REGEX.test(text)) {
    return { type: 'work', title: '工作经历' };
  }
  return { type: 'other', title: '个人经历' };
}

/**
 * 纯前端零大模型开销：将任意纯文本 / Markdown / 解析的 PDF 文本拆分为结构化简历模块数组
 */
export function parseRawResumeToBlocks(rawText: string): {
  detectedTitle: string;
  blocks: ResumeBlock[];
} {
  const trimmedAll = rawText.trim();
  if (!trimmedAll) {
    return { detectedTitle: '个人简历', blocks: [] };
  }

  const detectedTitle = detectTitleFromText(trimmedAll);
  const rawLines = trimmedAll.split(/\r?\n/);

  interface RawSection {
    type: BlockType;
    title: string;
    lines: string[];
  }

  const sections: RawSection[] = [];
  let current: RawSection | null = null;

  for (const rawLine of rawLines) {
    const line = rawLine.trim();
    if (!line) {
      if (current && current.lines.length > 0 && current.lines[current.lines.length - 1] !== '') {
        current.lines.push('');
      }
      continue;
    }

    if (DECORATIVE_LINE_REGEX.test(line)) {
      continue;
    }

    const matchedRule = matchSectionRule(line);
    if (matchedRule) {
      // 如果上一个 section 还没有任何内容行，直接用新规则替换（常见于双语连续标题如 Education / 教育背景）
      if (current && current.lines.every(l => !l.trim())) {
        current.type = matchedRule.type;
        current.title = normalizeHeadingCandidate(line) || matchedRule.defaultTitle;
      } else {
        current = {
          type: matchedRule.type,
          title: normalizeHeadingCandidate(line) || matchedRule.defaultTitle,
          lines: [],
        };
        sections.push(current);
      }
      continue;
    }

    // 处理未归入章节之前的独立子项目头或基础段落
    if (!current) {
      current = {
        type: 'summary',
        title: '基本信息与个人优势',
        lines: [],
      };
      sections.push(current);
    }

    // 在工作经历章节内遇到 ### 子工作或独立公司时间行时自动拆分为独立工作模块
    if (current.type === 'work' && current.lines.some(l => l.trim().length > 0) && isWorkSubHeading(line)) {
      current = {
        type: 'work',
        title: extractWorkDisplayTitle(line, sections.filter(s => s.type === 'work').length + 1),
        lines: [line.replace(/^#{1,6}\s*/, '').trim()],
      };
      sections.push(current);
      continue;
    }

    // 在项目章节内遇到 ### 子项目或带时间区间的项目标题时自动拆分独立项目卡片
    if (current.type === 'project' && current.lines.some(l => l.trim().length > 0) && isProjectSubHeading(line)) {
      current = {
        type: 'project',
        title: extractProjectDisplayTitle(line, sections.filter(s => s.type === 'project').length + 1),
        lines: [line.replace(/^#{1,6}\s*/, '').trim()],
      };
      sections.push(current);
      continue;
    }

    // 针对未明确标明「项目经历」总标题但先出现「项目名[时间]角色 + 项目描述:」的情况（排除教育背景内部行）
    if (current.type !== 'project' && current.type !== 'work' && current.type !== 'education' && isProjectSubHeading(line)) {
      current = {
        type: 'project',
        title: extractProjectDisplayTitle(line, sections.filter(s => s.type === 'project').length + 1),
        lines: [line.replace(/^#{1,6}\s*/, '').trim()],
      };
      sections.push(current);
      continue;
    }

    current.lines.push(line.replace(/^#{1,6}\s*/, '').trim());
  }

  // 过滤空章节并规范化命名
  const blocks: ResumeBlock[] = [];
  let projectCounter = 0;
  let workCounter = 0;
  const totalWorkSections = sections.filter(s => s.type === 'work' && s.lines.some(l => l.trim().length > 0)).length;
  const hasExplicitSummary = sections.some((s, i) => i > 0 && s.type === 'summary' && s.lines.some(l => l.trim().length > 0));

  for (let secIdx = 0; secIdx < sections.length; secIdx += 1) {
    const sec = sections[secIdx];
    const content = sec.lines.join('\n').trim();
    if (!content) continue;

    let finalType = sec.type;
    let finalTitle = sec.title;

    // 首段无章节头文本块：若后文已有显式「个人优势」模块，则纯求职意向单行直接跳过，否则简化命名为「基本信息」
    if (secIdx === 0 && sec.title === '基本信息与个人优势' && hasExplicitSummary) {
      const nonEmptyLines = content.split('\n').map(l => l.trim()).filter(Boolean);
      if (nonEmptyLines.length === 1 && /^(?:求职意向|意向岗位|目标岗位)[：:]/.test(nonEmptyLines[0])) {
        continue;
      }
      finalTitle = '基本信息';
    }

    // 单个项目块如果只有概括性名称 "项目经历"/"项目经验"，尽量从首行提取项目名
    if (finalType === 'project') {
      projectCounter += 1;
      if (/^(?:项目经历|项目经验|重点项目|核心项目|projects?|project\s*experience)$/i.test(finalTitle)) {
        const firstNonEmpty = content.split(/\r?\n/).find(Boolean) || '';
        finalTitle = isProjectSubHeading(firstNonEmpty)
          ? extractProjectDisplayTitle(firstNonEmpty, projectCounter)
          : `项目经历 ${projectCounter}`;
      }
    } else if (finalType === 'work') {
      workCounter += 1;
      if (totalWorkSections > 1 && /^(?:工作经历|工作经验|实习经历)$/.test(finalTitle)) {
        const firstNonEmpty = content.split(/\r?\n/).find(Boolean) || '';
        finalTitle = isWorkSubHeading(firstNonEmpty)
          ? extractWorkDisplayTitle(firstNonEmpty, workCounter)
          : `工作经历 ${workCounter}`;
      }
    } else if (/^[a-zA-Z\s]+$/.test(finalTitle)) {
      // 将纯英文章节标题映射为清晰中文标题
      const matched = SECTION_RULES.find(r => r.type === finalType);
      if (matched) finalTitle = matched.defaultTitle;
    }

    blocks.push({
      id: `block_${blocks.length + 1}_${finalType}`,
      type: finalType,
      title: finalTitle,
      original_text: content,
      refactored_text: content,
      change_rationale: '',
      status: 'accepted',
    });
  }

  // 兜底：若整份简历没有任何章节标题且只被合并进 1 块以上空行段落，按双换行拆成多块
  if (blocks.length === 0) {
    const paragraphs = trimmedAll
      .split(/\n\s*\n/)
      .map(p => p.trim())
      .filter(Boolean);

    paragraphs.forEach((para, idx) => {
      const guessed = idx === 0 && para.length < 180
        ? { type: 'summary' as BlockType, title: '个人优势' }
        : guessBlockTypeByContent(para);
      blocks.push({
        id: `block_fallback_${idx + 1}`,
        type: guessed.type,
        title: guessed.title === '个人经历' && paragraphs.length > 1 ? `简历模块 ${idx + 1}` : guessed.title,
        original_text: para,
        refactored_text: para,
        change_rationale: '',
        status: 'accepted',
      });
    });
  }

  return { detectedTitle, blocks };
}
