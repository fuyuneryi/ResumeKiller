import { BlockType, ResumeBlock } from '../types';

const DATE_RANGE_REGEX =
  /(?:19|20)\d{2}(?:[./年]\d{1,2}月?|-(?!\d{3})\d{1,2}(?!\d))?\s*[-~至—–]\s*(?:(?:19|20)\d{2}(?:[./年]\d{1,2}月?|-(?!\d{3})\d{1,2}(?!\d))?|至今|现在)/;

const PARTIAL_DATE_RANGE_REGEX =
  /(?:(?:19|20)\d{2}[./年-])?\d{1,2}\s*[-~至—–]\s*(?:(?:19|20)\d{2}[./年-]\d{1,2}|至今|现在)/;

const TRAILING_GLUED_SECTION_REGEX =
  /^(.+?)\s+(Education|Work\s+Experience|Projects?|Project\s+Experience|Skills|Technical\s+Skills|Summary|Profile|教育背景|教育经历|工作经历|工作经验|项目经历|项目经验|专业技能|核心技能|个人优势)$/i;

const INLINE_PROFILE_LABEL_PATTERN =
  '(?:姓名|性别|年龄|出生年月|出生日期|电话|手机|手机号|联系方式|邮箱|Email|E-mail|微信|微信号|QQ|学历|毕业院校|毕业学校|求职意向|意向岗位|目标岗位|期望职位|工作年限|工作经验|经验|期望城市|意向城市|期望薪资|现居|现居地|籍贯|政治面貌|到岗时间)';

const PROFILE_LABEL_GLOBAL_REGEX = new RegExp(`${INLINE_PROFILE_LABEL_PATTERN}\\s*[：:]`, 'gi');
const SPLIT_GLUED_PROFILE_REGEX = new RegExp(
  `([^\\s|｜，,。；;、])\\s*(${INLINE_PROFILE_LABEL_PATTERN}\\s*[：:])`,
  'gi'
);
const PROFILE_LINE_FIELD_REGEX = new RegExp(`(?:^|[|｜\\s])${INLINE_PROFILE_LABEL_PATTERN}\\s*[：:]`, 'i');

const NEW_LINE_START_REGEX =
  /^(?:[-•·*●▪◆■▶►]|(?:\d+|[一二三四五六七八九十])[.、)）]|[（(]\d+[)）]|[①②③④⑤⑥⑦⑧⑨⑩]|【[^】]{1,12}】|#{1,6}\s)/;

const FIELD_LINE_START_REGEX = new RegExp(
  `^(?:${INLINE_PROFILE_LABEL_PATTERN}|技术栈|相关技术|核心技术|使用技术|项目描述|项目背景|项目介绍|项目职责|个人职责|工作描述|工作内容|主要职责|岗位职责|业绩成果|项目成果|责任描述|主修课程|校内荣誉|博客地址|个人博客|GitHub|Gitee)\\s*[：:]`,
  'i'
);

const SKILL_OPENER_REGEX =
  /^(?:熟练掌握|熟练使用|熟练运用|熟练|熟悉常用|熟悉|精通|了解|掌握|具备|擅长|拥有|能够|平时|良好|热爱|有扎实|有良好|对.{1,10}有|独立负责|主导|参与|负责)/;

const NON_NAME_LINE_REGEX =
  /(?:简历|履历|个人|技能|经历|经验|教育|背景|项目|工作|优势|总结|评价|大学|学院|中学|公司|科技|集团|有限|银行|医院|系统|平台|工程|经理|开发|设计|运营|测试|产品|实习|本科|硕士|博士|专业|技术|熟悉|熟练|掌握|负责|开发|维护|优化)/;

/**
 * 提供标准 5 大模块空白骨架，供用户在独立简历修改模式中一键开写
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
      id: 'block_work',
      type: 'work',
      title: '工作经历',
      original_text: '',
      refactored_text:
        '某某科技有限公司 | 核心岗位名称 | 2022.06 - 至今\n- 【核心职责】主导核心业务模块方案设计与日常迭代开发，保障线上高质量按期上线。\n- 【效能提升】沉淀通用方法或优化核心流程，显著提升团队协同与业务交付效率。\n- 【问题攻坚】排查并解决业务运行中的关键瓶颈或体验痛点，保障服务稳定。',
      change_rationale: '',
      status: 'accepted',
    },
    {
      id: 'block_project',
      type: 'project',
      title: '项目经历',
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
      /^(?:个人优势|个人总结|自我评价|个人评价|个人简介|个人概述|基本情况|基本信息|个人信息|个人资料|核心优势)$/i,
      /^(?:summary|profile|about\s*me|objective|personal\s*info)$/i,
    ],
  },
  {
    type: 'skills',
    defaultTitle: '核心技能',
    patterns: [
      /^(?:核心技能(?:与专业专长|与专长)?|专业技能(?:与专长)?|掌握技能|个人技能|技能清单|技能专长|技能特长|技术栈|专业能力)$/i,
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
  const stripped = line
    .replace(/^[▋▌▍▎▏■●◆▪★☆▶►#]+\s*/, '')
    .replace(/^(?:0?\d|[一二三四五六七八九十])[.、\s]+(?=(?:[\u4e00-\u9fa5]|summary|skills|work|project|education))/i, '')
    .replace(/^[【\[]([^】\]]+)[】\]]$/, '$1')
    .replace(/[：:]\s*$/, '')
    .trim();

  // 处理 PDF 中常见的中文标题字间空格（如「专 业 技 能」->「专业技能」）
  const compactZh = stripped.replace(/(?<=[\u4e00-\u9fa5])\s+(?=[\u4e00-\u9fa5])/g, '');
  // 去掉中文标题后紧跟的英文副标题（如「工作经历 Work Experience」->「工作经历」）
  const zhOnly = compactZh.replace(/^([\u4e00-\u9fa5]{2,12})\s*[\/|·\-—]?\s*[a-zA-Z\s&]{2,32}$/, '$1').trim();
  return zhOnly || compactZh;
}

function matchSectionRule(line: string): SectionRule | null {
  const candidate = normalizeHeadingCandidate(line);
  if (!candidate || candidate.length > 32) return null;
  for (const rule of SECTION_RULES) {
    if (rule.patterns.some(re => re.test(candidate))) {
      return rule;
    }
  }
  return null;
}

function splitGluedProfileFields(line: string): string {
  const matches = line.match(PROFILE_LABEL_GLOBAL_REGEX);
  if (!matches || matches.length < 2) {
    return line;
  }
  return line
    .replace(SPLIT_GLUED_PROFILE_REGEX, '$1 | $2')
    .replace(/\s*\|\s*/g, ' | ')
    .trim();
}

function shouldMergeSoftWrappedLine(prevLine: string, nextLine: string): boolean {
  const prev = prevLine.trim();
  const next = nextLine.trim();
  if (!prev || !next) return false;

  // 若上一行是被 PDF 拆断的起始年份（如「2022.」），且下一行以「09-2024.06」开头，拼回完整日期
  if (/^(?:19|20)\d{2}[./-]?$/.test(prev) && /^\d{1,2}\s*[-~至—–]\s*(?:(?:19|20)\d{2}|至今|现在)/.test(next)) {
    return true;
  }

  if (matchSectionRule(next) || matchNumberedCategoryEntry(next)) return false;
  if (NEW_LINE_START_REGEX.test(next)) return false;
  if (FIELD_LINE_START_REGEX.test(next)) return false;
  if (DATE_RANGE_REGEX.test(next) || PARTIAL_DATE_RANGE_REGEX.test(next)) return false;
  if (/[|｜]/.test(next)) return false;
  if (/^(?:https?:\/\/|www\.)/i.test(next)) return false;

  if (matchSectionRule(prev) || matchNumberedCategoryEntry(prev)) return false;
  if (/https?:\/\/\S+$/i.test(prev)) return false;
  if ((DATE_RANGE_REGEX.test(prev) || PARTIAL_DATE_RANGE_REGEX.test(prev)) && prev.length < 70) return false;
  if (/[|｜]/.test(prev) && prev.length < 80) return false;
  if (
    FIELD_LINE_START_REGEX.test(prev) &&
    /^(?:姓名|性别|年龄|电话|手机|邮箱|学历|求职意向|意向岗位|工作年限|期望城市|现居)/i.test(prev)
  ) {
    return false;
  }

  if (/[（(,，、]$/.test(prev)) {
    return true;
  }
  const openParens = (prev.match(/[（(]/g) || []).length;
  const closeParens = (prev.match(/[）)]/g) || []).length;
  if (openParens > closeParens && next.length <= 45) {
    return true;
  }

  if (/[。！？!?；;：:]$/.test(prev)) return false;
  if (SKILL_OPENER_REGEX.test(next)) return false;
  if (prev.length < 18) return false;

  if (
    next.length <= 16 &&
    !/[。！？!?；;，,、.]/.test(next) &&
    /(?:大学|学院|有限公司|科技|集团|公司|工程师|经理|总监|主管|负责人)$/.test(next)
  ) {
    return false;
  }

  return true;
}

function joinWrappedLines(prev: string, next: string): string {
  const p = prev.trimEnd();
  const n = next.trimStart();
  if (!p) return n;
  if (!n) return p;
  if (/[A-Za-z0-9]/.test(p[p.length - 1]) && /[A-Za-z0-9]/.test(n[0])) {
    return `${p} ${n}`;
  }
  return `${p}${n}`;
}

/**
 * 清洗 PDF/Word 复制粘贴或解析后的原始文本：
 * - 拆分双栏 PDF 同行粘连的个人信息字段（如「年龄: 24电话: 133...」）
 * - 合并 PDF 版心强制折行造成的中文句中断行（如「公用方\n法的经验。」）
 */
export function normalizeExtractedResumeText(rawText: string): string {
  if (!rawText) return '';
  const rawLines = rawText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/\u00a0/g, ' ')
    .split('\n');

  const mergedLines: string[] = [];
  for (const rawLine of rawLines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      if (mergedLines.length > 0 && mergedLines[mergedLines.length - 1] !== '') {
        mergedLines.push('');
      }
      continue;
    }

    const rawPieces: string[] = [];
    const trailingHeadingMatch = trimmed.match(TRAILING_GLUED_SECTION_REGEX);
    if (trailingHeadingMatch && trailingHeadingMatch[1].length >= 8) {
      rawPieces.push(trailingHeadingMatch[1].trim(), trailingHeadingMatch[2].trim());
    } else {
      rawPieces.push(trimmed);
    }

    for (const piece of rawPieces) {
      const line = splitGluedProfileFields(piece);
      if (mergedLines.length > 0 && mergedLines[mergedLines.length - 1] !== '') {
        const prev = mergedLines[mergedLines.length - 1];
        if (shouldMergeSoftWrappedLine(prev, line)) {
          mergedLines[mergedLines.length - 1] = joinWrappedLines(prev, line);
          continue;
        }
      }
      mergedLines.push(line);
    }
  }

  return mergedLines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

/**
 * 识别带编号与名称的合写大类子标题（如「【项目经历 1】：智能知识库问答助手 (2024.03 - 2024.11)」或「项目经历 2：xxx」），
 * 归并到对应大类模块（项目经历 / 工作经历），避免将每个项目/工作拆成碎片顶层模块。
 */
function matchNumberedCategoryEntry(
  line: string
): { type: 'project' | 'work'; defaultTitle: string; entryHeadingLine: string } | null {
  const cleaned = line.replace(/^#{1,6}\s*/, '').trim();
  const m = cleaned.match(
    /^[【\[]?\s*(项目经历|项目经验|重点项目|核心项目|代表项目|工作经历|工作经验|实习经历)\s*\d*\s*[】\]]?\s*[：:]\s*(.+)$/
  );
  if (!m) return null;
  const [, label, rest] = m;
  const trimmedRest = rest.trim();
  if (!trimmedRest) return null;
  const isWork = /工作|实习/.test(label);
  return {
    type: isWork ? 'work' : 'project',
    defaultTitle: isWork ? '工作经历' : '项目经历',
    entryHeadingLine: trimmedRest,
  };
}

function isStandaloneNameLine(line: string): boolean {
  const clean = line.replace(/^#{1,6}\s*/, '').trim();
  if (!clean || clean.length < 2 || clean.length > 10) return false;
  if (matchSectionRule(clean)) return false;
  if (/[0-9|｜：:，,。！？!?;；/\\()（）\[\]【】]/.test(clean)) return false;
  if (NON_NAME_LINE_REGEX.test(clean)) return false;
  return /^[\u4e00-\u9fa5]{2,4}$/.test(clean) || /^[A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,2}$/.test(clean);
}

function isProfileMetaLine(line: string): boolean {
  const clean = line.replace(/^#{1,6}\s*/, '').trim();
  if (!clean || clean.length > 90) return false;
  if (DATE_RANGE_REGEX.test(clean) || PARTIAL_DATE_RANGE_REGEX.test(clean)) return false;

  // 明确以个人信息字段名开头的短行（如「求职意向：前端开发工程师」「年龄：24 | 电话：133...」），
  // 绝不能因为岗位名称包含「开发」「设计」等字样而被误过滤
  if (
    new RegExp(`^${INLINE_PROFILE_LABEL_PATTERN}\\s*[：:]`, 'i').test(clean) &&
    !/[。；！？]/.test(clean)
  ) {
    return true;
  }

  if (/(?:负责|实现|熟练|熟悉|优化|重构|设计并|主导|参与|搭建|维护)/.test(clean)) return false;
  if (PROFILE_LINE_FIELD_REGEX.test(clean) && !/[。；！？]/.test(clean)) return true;
  if (/[|｜]/.test(clean)) {
    const parts = clean.split(/[|｜]/).map(p => p.trim()).filter(Boolean);
    const hasMetaToken = parts.some(
      p =>
        /^(?:男|女)$/.test(p) ||
        /^\d{2}岁$/.test(p) ||
        /^(?:大专|本科|硕士|博士|全日制本科)/.test(p) ||
        /\d+\s*年(?:工作)?经验/.test(p) ||
        /^1[3-9]\d{9}$/.test(p) ||
        /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/.test(p)
    );
    if (parts.length >= 2 && hasMetaToken) return true;
  }
  return false;
}

/**
 * 从乱序 PDF 文本流中全局聚合所有分散的个人信息簇/独立字段行（如姓名/年龄/电话/学历/邮箱在一处，
 * 而「求职意向: 前端开发工程师」被双栏 PDF 抽到了简历正中间的情况），
 * 统一合并去重后归入顶部唯一的「基本信息」块，绝不遗留在正文中间。
 */
function extractProfileClusterFromLines(lines: string[]): {
  profileText: string | null;
  remainingLines: string[];
} {
  const ranges: Array<{ start: number; end: number }> = [];

  let i = 0;
  while (i < lines.length) {
    if (!isProfileMetaLine(lines[i])) {
      i += 1;
      continue;
    }
    const start = i;
    let end = i;
    let fieldCount = 0;

    while (end < lines.length) {
      const cur = lines[end];
      if (!cur) {
        if (end + 1 < lines.length && isProfileMetaLine(lines[end + 1])) {
          end += 1;
          continue;
        }
        break;
      }
      if (isProfileMetaLine(cur)) {
        const matches = cur.match(PROFILE_LABEL_GLOBAL_REGEX);
        fieldCount += matches ? matches.length : cur.split(/[|｜]/).length;
        end += 1;
      } else {
        break;
      }
    }

    let clusterStart = start;
    if (start > 0 && isStandaloneNameLine(lines[start - 1])) {
      clusterStart = start - 1;
      fieldCount += 1;
    } else if (start > 1 && !lines[start - 1] && isStandaloneNameLine(lines[start - 2])) {
      clusterStart = start - 2;
      fieldCount += 1;
    }

    if (clusterStart > 0) {
      const prevRule = matchSectionRule(lines[clusterStart - 1]);
      if (prevRule && /^(?:基本信息|个人信息|个人资料|基本情况)$/.test(normalizeHeadingCandidate(lines[clusterStart - 1]))) {
        clusterStart -= 1;
      }
    }

    const clusterMetaLines = lines.slice(start, end).filter(Boolean);
    const hasHighConfidenceProfileField = clusterMetaLines.some(l =>
      /(?:求职意向|意向岗位|目标岗位|期望职位|电话|手机|手机号|邮箱|Email|E-mail|工作年限|期望城市|意向城市|1[3-9]\d{9}|@)/i.test(l)
    );

    if (fieldCount >= 2 || hasHighConfidenceProfileField) {
      ranges.push({ start: clusterStart, end });
    }

    i = Math.max(end, i + 1);
  }

  if (ranges.length === 0) {
    return { profileText: null, remainingLines: lines };
  }

  // 合并重叠区间并标记要从正文移除的行索引
  const removedIndices = new Set<number>();
  const collectedLines: string[] = [];
  for (const r of ranges) {
    for (let idx = r.start; idx < r.end; idx += 1) {
      if (!removedIndices.has(idx)) {
        removedIndices.add(idx);
        if (lines[idx]) collectedLines.push(lines[idx]);
      }
    }
  }

  let name = '';
  const orderedFields: Record<string, string> = {};
  const extraParts: string[] = [];
  const extraSet = new Set<string>();

  for (const rawLine of collectedLines) {
    const clean = rawLine.replace(/^#{1,6}\s*/, '').trim();
    const rule = matchSectionRule(clean);
    if (rule && /^(?:基本信息|个人信息|个人资料|基本情况)$/.test(normalizeHeadingCandidate(clean))) {
      continue;
    }
    if (!name && isStandaloneNameLine(clean)) {
      name = clean;
      continue;
    }
    const parts = clean.split(/[|｜]/).map(p => p.trim()).filter(Boolean);
    for (const part of parts) {
      const kv = part.match(/^([^：:]{1,8})[：:]\s*(.+)$/);
      if (kv) {
        const key = kv[1].trim();
        const val = kv[2].trim();
        if (/^(?:姓名|称呼)$/.test(key)) {
          if (!name) name = val;
        } else if (/^(?:求职意向|意向岗位|目标岗位|期望职位)$/.test(key)) {
          if (!orderedFields.jobTitle) orderedFields.jobTitle = `求职意向：${val}`;
        } else if (/^(?:工作年限|工作经验|经验)$/.test(key)) {
          if (!orderedFields.experience) orderedFields.experience = `工作年限：${val}`;
        } else if (/^(?:学历|最高学历)$/.test(key)) {
          if (!orderedFields.education) orderedFields.education = `学历：${val}`;
        } else if (/^(?:意向城市|期望城市|现居|现居地|城市)$/.test(key)) {
          if (!orderedFields.city) orderedFields.city = `意向城市：${val}`;
        } else if (/^(?:电话|手机|手机号|联系方式)$/.test(key)) {
          if (!orderedFields.phone) orderedFields.phone = `电话：${val}`;
        } else if (/^(?:邮箱|Email|E-mail)$/i.test(key)) {
          if (!orderedFields.email) orderedFields.email = `邮箱：${val}`;
        } else {
          const item = `${key}：${val}`;
          if (!extraSet.has(item)) {
            extraSet.add(item);
            extraParts.push(item);
          }
        }
      } else if (!extraSet.has(part)) {
        extraSet.add(part);
        extraParts.push(part);
      }
    }
  }

  const metaLine = [
    orderedFields.jobTitle,
    orderedFields.experience,
    orderedFields.education,
    orderedFields.city,
    orderedFields.phone,
    orderedFields.email,
    ...extraParts,
  ]
    .filter(Boolean)
    .join(' | ');

  const profileLines = [name, metaLine].filter(Boolean);
  if (profileLines.length === 0) {
    return { profileText: null, remainingLines: lines };
  }

  const remainingLines: string[] = [];
  for (let idx = 0; idx < lines.length; idx += 1) {
    if (removedIndices.has(idx)) {
      if (remainingLines.length > 0 && remainingLines[remainingLines.length - 1] !== '') {
        remainingLines.push('');
      }
    } else {
      remainingLines.push(lines[idx]);
    }
  }

  return {
    profileText: profileLines.join('\n'),
    remainingLines,
  };
}

/**
 * 当处于技能/简介/教育等大模块时，若遇到明显的「教育/工作/项目抬头行」
 * （如「2023年毕业西华大学物联网工程专业」「09-2024.06中全通技术有限公司前端开发工程师」「智慧水务移动抄表APP[2023.02-2023.06]前端负责人」），
 * 自动识别其真实归属大类，防止 PDF 缺省章节标题时将教育/工作/项目误塞进核心技能。
 */
function inferCategoryFromDateHeaderLine(
  line: string,
  currentType: BlockType | null
): { type: 'work' | 'project' | 'education'; defaultTitle: string } | null {
  const clean = line.replace(/^#{1,6}\s*/, '').trim();
  if (!clean || clean.length > 70) return null;
  if (NEW_LINE_START_REGEX.test(clean) && !/^[【\[]/.test(clean)) return null;
  if (/[。；！？]/.test(clean) && !/[|｜]/.test(clean)) return null;

  // 1. 毕业院校行（即使没有区间日期，如「2023年毕业西华大学物联网工程专业」）
  if (
    currentType !== 'education' &&
    /(?:大学|学院)/.test(clean) &&
    /(?:毕业|本科|硕士|博士|大专|专科|专业)/.test(clean) &&
    !/(?:有限公司|公司|负责|开发|实现|参与)/.test(clean)
  ) {
    return { type: 'education', defaultTitle: '教育背景' };
  }

  // 2. 工作经历行（兼容完整日期与 PDF 残缺起始年份如「09-2024.06中全通技术有限公司前端开发工程师」）
  if (
    (DATE_RANGE_REGEX.test(clean) || PARTIAL_DATE_RANGE_REGEX.test(clean)) &&
    /(?:有限公司|有限责任公司|股份有限公司|科技|集团|股份|网络公司|信息公司|传媒|咨询|银行|研究院)/.test(clean)
  ) {
    return { type: 'work', defaultTitle: '工作经历' };
  }

  // 3. 项目经历行（仅在当前非 work/project 时自动切换，避免误切工作内的项目描述）
  if (
    (!currentType || currentType === 'skills' || currentType === 'summary' || currentType === 'education' || currentType === 'other') &&
    DATE_RANGE_REGEX.test(clean)
  ) {
    if (/(?:大学|学院)/.test(clean) && /(?:本科|硕士|博士|大专|专科|专业)/.test(clean)) {
      return { type: 'education', defaultTitle: '教育背景' };
    }
    return { type: 'project', defaultTitle: '项目经历' };
  }

  return null;
}

function detectTitleFromText(rawText: string): string {
  const intentMatch = rawText.match(/(?:求职意向|意向岗位|目标岗位|期望职位)[：:]\s*([^\n|｜]+)/);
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
  if (/大学|学院|本科|硕士|博士|主修课程|毕业/.test(text) && !/项目描述|公司|APP|小程序|平台/.test(text)) {
    return { type: 'education', title: '教育背景' };
  }
  if (/项目描述|技术栈|相关技术|责任描述|前端负责人|后端负责人/.test(text)) {
    return { type: 'project', title: '项目经历' };
  }
  if (/熟练掌握|熟练使用|掌握技能|熟悉常用|核心技能|熟悉Vue|熟悉React|了解Node/i.test(text)) {
    return { type: 'skills', title: '核心技能' };
  }
  if (/公司|有限公司|集团|职责|工作/.test(text) && DATE_RANGE_REGEX.test(text)) {
    return { type: 'work', title: '工作经历' };
  }
  return { type: 'summary', title: '个人优势' };
}

/**
 * 纯前端零大模型开销：
 * 1. 先执行 PDF/Word 软断行合并与粘连字段拆分
 * 2. 精准提取乱序个人信息簇归入顶部唯一「基本信息」
 * 3. 按标准大模块规整用户简历（基本信息、个人优势、核心技能、工作经历、项目经历、教育背景），
 *    同一大模块内的多段工作/多段项目/多段教育统一归拢，绝不过度拆碎也不产生重复大模块。
 */
export function parseRawResumeToBlocks(rawText: string): {
  detectedTitle: string;
  blocks: ResumeBlock[];
} {
  const normalizedAll = normalizeExtractedResumeText(rawText);
  if (!normalizedAll) {
    return { detectedTitle: '个人简历', blocks: [] };
  }

  const detectedTitle = detectTitleFromText(normalizedAll);
  const initialLines = normalizedAll.split('\n');
  const { profileText, remainingLines } = extractProfileClusterFromLines(initialLines);

  interface RawSection {
    type: BlockType;
    title: string;
    lines: string[];
  }

  const sections: RawSection[] = [];
  let current: RawSection | null = null;

  const getOrSwitchMajorSection = (type: BlockType, defaultTitle: string): RawSection => {
    if (current && current.type === type) {
      if (current.lines.length > 0 && current.lines[current.lines.length - 1] !== '') {
        current.lines.push('');
      }
      return current;
    }
    if (type === 'work' || type === 'project' || type === 'education' || type === 'skills') {
      const existing = sections.find(s => s.type === type);
      if (existing) {
        if (existing.lines.length > 0 && existing.lines[existing.lines.length - 1] !== '') {
          existing.lines.push('');
        }
        current = existing;
        return existing;
      }
    }
    const created: RawSection = { type, title: defaultTitle, lines: [] };
    sections.push(created);
    current = created;
    return created;
  };

  for (const rawLine of remainingLines) {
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

    // 1. 优先识别纯章节大标题（如「工作经历」「项目经历」「核心技能」「教育背景」，兼容字间空格和英文副标题）
    const matchedRule = matchSectionRule(line);
    if (matchedRule) {
      // 始终走统一大模块归并逻辑，杜绝空章节覆盖导致产生重复的「核心技能」等模块
      getOrSwitchMajorSection(matchedRule.type, matchedRule.defaultTitle);
      continue;
    }

    // 2. 识别合写编号子项（如「【项目经历 1】：智能知识库问答助手 (2024.03 - 2024.11)」），归入对应大模块
    const numberedEntry = matchNumberedCategoryEntry(line);
    if (numberedEntry) {
      const sec = getOrSwitchMajorSection(numberedEntry.type, numberedEntry.defaultTitle);
      sec.lines.push(numberedEntry.entryHeadingLine);
      continue;
    }

    // 3. 当处于技能/简介/教育/未定大模块时，遇到明确的教育/工作/项目抬头行，自动切入对应经历大模块
    const inferred = inferCategoryFromDateHeaderLine(line, current ? current.type : null);
    if (inferred && (!current || current.type !== inferred.type)) {
      const sec = getOrSwitchMajorSection(inferred.type, inferred.defaultTitle);
      sec.lines.push(line.replace(/^#{1,6}\s*/, '').trim());
      continue;
    }

    // 4. 首段未归入任何章节之前的内容：先暂存为待定区块，后续根据内容语义自动归类（如技能或个人优势）
    if (!current) {
      current = {
        type: 'other',
        title: '__LEADING__',
        lines: [],
      };
      sections.push(current);
    }

    // 5. 在工作/项目大模块内遇到 ### 子条目头时，保留在当前大模块内，并用空行分隔条目
    if ((current.type === 'work' || current.type === 'project') && /^###\s+/.test(line)) {
      if (current.lines.length > 0 && current.lines[current.lines.length - 1] !== '') {
        current.lines.push('');
      }
      current.lines.push(line.replace(/^#{1,6}\s*/, '').trim());
      continue;
    }

    current.lines.push(line.replace(/^#{1,6}\s*/, '').trim());
  }

  // 构建最终去重收敛的大模块列表
  const blocks: ResumeBlock[] = [];
  const majorBlockIndex = new Map<BlockType, number>();

  if (profileText) {
    blocks.push({
      id: 'block_profile',
      type: 'summary',
      title: '基本信息',
      original_text: profileText,
      refactored_text: profileText,
      change_rationale: '',
      status: 'accepted',
    });
  }

  for (const sec of sections) {
    const content = sec.lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
    if (!content) continue;

    let finalType = sec.type;
    let finalTitle = sec.title;

    if (finalTitle === '__LEADING__') {
      const guessed = guessBlockTypeByContent(content);
      finalType = guessed.type;
      finalTitle = guessed.title;
    } else if (/^[a-zA-Z\s]+$/.test(finalTitle)) {
      const matched = SECTION_RULES.find(r => r.type === finalType);
      if (matched) finalTitle = matched.defaultTitle;
    }

    // 对同类型大模块做最终去重合并，绝不出现「01 核心技能」「02 核心技能」双份模块
    if (finalType === 'work' || finalType === 'project' || finalType === 'education' || finalType === 'skills') {
      const existingIdx = majorBlockIndex.get(finalType);
      if (existingIdx !== undefined) {
        const target = blocks[existingIdx];
        const sep = finalType === 'skills' ? '\n' : '\n\n';
        target.original_text = [target.original_text, content].filter(Boolean).join(sep);
        target.refactored_text = [target.refactored_text, content].filter(Boolean).join(sep);
        continue;
      }
      majorBlockIndex.set(finalType, blocks.length);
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

  return { detectedTitle, blocks };
}
