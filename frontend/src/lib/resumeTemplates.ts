import { ResumeBlock } from '../types';

export type ResumeTemplateId = 'geek-markdown' | 'jakes-latex' | 'awesome-modern' | 'executive-minimal';

export interface ResumeTemplateMeta {
  id: ResumeTemplateId;
  name: string;
  shortName: string;
  category: 'tech' | 'non-tech';
  categoryLabel: string;
  sourceRepo: string;
  badge: string;
  description: string;
}

export const RESUME_TEMPLATES: ResumeTemplateMeta[] = [
  {
    id: 'geek-markdown',
    name: 'GitHub 极客程序员风',
    shortName: '极客程序员',
    category: 'tech',
    categoryLabel: '💻 技术岗推荐',
    sourceRepo: 'geek-resume / 代码随想录',
    badge: '大厂研发首选',
    description: '左侧代码色条 + 技能分类对齐 + 项目/时间两端对齐，高信息密度，完美适配 1~2 页研发简历',
  },
  {
    id: 'jakes-latex',
    name: "Jake's Resume 硅谷学术风",
    shortName: '硅谷学术风',
    category: 'tech',
    categoryLabel: '💻 技术岗推荐',
    sourceRepo: "jakegut/resume (20k+ ⭐)",
    badge: 'ATS 满分经典',
    description: '纯黑白高对比度 LaTeX 经典单栏排版，1.5px 通栏黑底线，极致干练严谨',
  },
  {
    id: 'awesome-modern',
    name: 'Awesome-CV 现代产品精英风',
    shortName: '现代产品风',
    category: 'non-tech',
    categoryLabel: '💼 非技术 / 产品运营',
    sourceRepo: 'posquit0/Awesome-CV (25k+ ⭐)',
    badge: 'PM / 运营首选',
    description: '群青蓝主题点缀 + 经历左导轨线 + ROI 重点高亮，适合产品经理、运营增长与设计岗',
  },
  {
    id: 'executive-minimal',
    name: '商务咨询顾问风',
    shortName: '商务顾问风',
    category: 'non-tech',
    categoryLabel: '💼 非技术 / 综合职能',
    sourceRepo: 'McKinsey / Consulting Style',
    badge: '职能 / 金融 / 管培',
    description: '端庄双线抬头 + 经典对称章节底线，行距舒展，适合金融、市场、人力与综合管理岗',
  },
];

export interface ParsedHeaderMeta {
  primary: string;
  secondary?: string;
  date?: string;
}

export interface ParsedExperienceEntry {
  headerMeta?: ParsedHeaderMeta;
  techStack?: string[];
  bulletItems: Array<{ prefixTag?: string; text: string }>;
}

export interface ParsedBlockStructure {
  headerMeta?: ParsedHeaderMeta;
  techStack?: string[];
  skillItems?: Array<{ label?: string; text: string }>;
  bulletItems: Array<{ prefixTag?: string; text: string }>;
  /** 当 work / project / education 大模块内包含多段经历时，按条目清晰归组 */
  entries?: ParsedExperienceEntry[];
}

// 匹配日期区间，例如 2022.09 - 2024.06、2021.07-至今、2018-2022、2023年毕业、或 PDF 截断起年的 09-2024.06
const DATE_RANGE_REGEX =
  /((?:(?:19|20)\d{2}(?:[./年]\d{1,2}月?|-(?!\d{3})\d{1,2}(?!\d)|年毕业|年入学)?|\b\d{2}(?=\s*[-~至—–]\s*(?:(?:19|20)\d{2}|至今|现在)))(?:\s*[-~至—–]\s*(?:(?:19|20)\d{2}(?:[./年]\d{1,2}月?|-(?!\d{3})\d{1,2}(?!\d))?|至今|现在))?)/;

const NON_HEADER_PREFIX_REGEX =
  /^(?:[-•*]|\d+[.、]|(?:技术栈|相关技术|核心技术|使用技术|项目描述|项目背景|个人职责|工作描述|工作内容|主要职责|岗位职责|业绩成果|责任描述|主修课程|校内荣誉)[：:])/;

/**
 * 尝试将单行识别为「公司/项目/学校 | 角色/专业 | 时间」元数据头行
 */
function tryParseEntryHeaderLine(rawLine: string, fallbackTitle: string): ParsedHeaderMeta | null {
  const line = rawLine.replace(/^#+\s*/, '').trim();
  if (!line || line.length > 85) return null;
  if (NON_HEADER_PREFIX_REGEX.test(line)) return null;
  // 排除完整叙述句子（包含句号/分号/感叹号且不含管道符）
  if (/[。；！？]/.test(line) && !/[|｜]/.test(line)) return null;

  // 清理前置的【项目经历 1】：等装饰前缀
  const cleanedLine = line
    .replace(/^[【\[](?:项目经历|项目经验|工作经历|重点项目|核心项目)\s*\d*[】\]]\s*[：:]?\s*/i, '')
    .trim();
  const target = cleanedLine || line;

  if (/[|｜]/.test(target)) {
    const parts = target.split(/[|｜]/).map(p => p.trim()).filter(Boolean);
    const dateIdx = parts.findIndex(p => DATE_RANGE_REGEX.test(p));
    if (dateIdx !== -1 && parts.length >= 2) {
      const dateStr = parts[dateIdx];
      const rest = parts.filter((_, idx) => idx !== dateIdx);
      return {
        primary: rest[0] || fallbackTitle,
        secondary: rest.slice(1).join(' · ') || undefined,
        date: dateStr,
      };
    }
    if (parts.length >= 2) {
      return {
        primary: parts[0],
        secondary: parts.slice(1).join(' · ') || undefined,
      };
    }
  }

  if (target.length < 75 && DATE_RANGE_REGEX.test(target)) {
    const dateMatch = target.match(DATE_RANGE_REGEX);
    const dateStr = dateMatch ? dateMatch[1] : '';
    const bracketedDateRegex = new RegExp(
      `[\\[\\]【】()（）]?\\s*${DATE_RANGE_REGEX.source}\\s*[\\[\\]【】()（）]?`
    );
    const splitByDate = target
      .replace(bracketedDateRegex, ' | ')
      .split(/[|｜]/)
      .map(p => p.replace(/^[\s·•\-—–/]+|[\s·•\-—–/]+$/g, '').trim())
      .filter(Boolean);

    if (splitByDate.length >= 2) {
      return {
        primary: splitByDate[0] || fallbackTitle,
        secondary: splitByDate.slice(1).join(' · ') || undefined,
        date: dateStr,
      };
    }

    const singlePart = splitByDate[0] || '';
    const subParts = singlePart
      .split(/\s+/)
      .map(p => p.trim())
      .filter(p => p && !/^[·•\-—–|/｜]+$/.test(p));

    if (subParts.length === 1) {
      const compact = subParts[0];
      // 拆分紧贴无空格的「公司名+职位」，如「中全通技术有限公司前端开发工程师」
      const companyRoleMatch = compact.match(
        /^(.+?(?:有限责任公司|股份有限公司|科技有限公司|技术有限公司|网络有限公司|信息有限公司|有限公司|集团|研究院|工作室))(.{2,20})$/
      );
      if (companyRoleMatch) {
        return {
          primary: companyRoleMatch[1].trim(),
          secondary: companyRoleMatch[2].trim(),
          date: dateStr,
        };
      }
      // 拆分紧贴无空格的「学校名+专业/学历」，如「西华大学物联网工程专业」
      const schoolMajorMatch = compact.match(/^(.+?(?:大学|学院))(.{2,24})$/);
      if (schoolMajorMatch) {
        return {
          primary: schoolMajorMatch[1].trim(),
          secondary: schoolMajorMatch[2].replace(/^(?:毕业|毕业于)/, '').trim() || undefined,
          date: dateStr,
        };
      }
    }

    return {
      primary: subParts[0] || singlePart || fallbackTitle,
      secondary: subParts.slice(1).join(' · ') || undefined,
      date: dateStr,
    };
  }

  if (target.length < 65 && /[·]/.test(target)) {
    const dotParts = target.split(/[·]/).map(p => p.trim()).filter(Boolean);
    if (dotParts.length >= 2) {
      return {
        primary: dotParts[0],
        secondary: dotParts.slice(1).join(' · ') || undefined,
      };
    }
  }

  return null;
}

function parseLinesToBullets(rawLines: string[]): Array<{ prefixTag?: string; text: string }> {
  let lines = [...rawLines];
  if (lines.length === 1 && lines[0].length > 110) {
    const singlePara = lines[0];
    if (singlePara.includes('；')) {
      lines = singlePara
        .split(/；/)
        .map(s => s.trim())
        .filter(Boolean)
        .map(s => (s.endsWith('。') ? s : `${s}。`));
    } else {
      const sentences = singlePara
        .split(/(?<=。)/)
        .map(s => s.trim())
        .filter(Boolean);
      if (sentences.length >= 2) {
        lines = sentences;
      }
    }
  }

  return lines.map(line => {
    const cleanedBullet = line
      .replace(/^#{1,6}\s*/, '')
      .replace(/^[-•*]\s*/, '')
      .replace(/^\d+[.、]\s*/, '')
      .trim();

    const tagMatch = cleanedBullet.match(/^【([^】]+)】\s*(.*)$/);
    if (tagMatch) {
      return { prefixTag: tagMatch[1], text: tagMatch[2] };
    }
    const boldColonMatch = cleanedBullet.match(/^([^：:，,。]{2,8})[：:](?!\/\/)\s*(.+)$/);
    if (boldColonMatch && !/^(?:https?|ftp)$/i.test(boldColonMatch[1].trim())) {
      return { prefixTag: boldColonMatch[1], text: boldColonMatch[2] };
    }
    return { text: cleanedBullet };
  });
}

/**
 * 智能将任意模块文本拆解为结构化排版节点（彻底告别大段无格式纯文本，支持大模块内多段经历归组）
 */
export function parseBlockContent(block: ResumeBlock, useOriginal = false): ParsedBlockStructure {
  const raw = (useOriginal ? block.original_text : block.refactored_text) || '';
  const cleaned = raw.trim();
  if (!cleaned) {
    return { bulletItems: [] };
  }

  // 1. 按换行初步切分
  let lines = cleaned
    .split(/\r?\n/)
    .map(l => l.trim())
    .filter(Boolean);

  const result: ParsedBlockStructure = {
    bulletItems: [],
  };

  // 2. 如果是技能模块 (type === 'skills' 或标题含“技能”)
  if (block.type === 'skills' || block.title.includes('技能')) {
    if (lines.length <= 2 && cleaned.includes('【')) {
      lines = cleaned
        .split(/(?=【[^】]+】)/)
        .map(s => s.trim())
        .filter(Boolean);
    } else if (lines.length === 1 && /\d+\./.test(cleaned)) {
      lines = cleaned
        .split(/(?=\d+\.)/)
        .map(s => s.trim())
        .filter(Boolean);
    }

    result.skillItems = lines.map(line => {
      const cleanLine = line.replace(/^[-•*]\s*/, '').replace(/^\d+[.、]\s*/, '');
      const bracketMatch = cleanLine.match(/^【([^】]+)】\s*(.*)$/);
      if (bracketMatch) {
        return { label: bracketMatch[1], text: bracketMatch[2] };
      }
      const colonMatch = cleanLine.match(/^([^：:，,。]{2,8})[：:](?!\/\/)\s*(.*)$/);
      if (colonMatch && !/^(?:https?|ftp)$/i.test(colonMatch[1].trim())) {
        return { label: colonMatch[1], text: colonMatch[2] };
      }
      return { text: cleanLine };
    });
    return result;
  }

  // 3. 工作经历 / 项目经历 / 教育背景：支持同一个大模块内包含多段子经历（避免把大模块拆碎）
  const isMultiEntryType =
    block.type === 'work' ||
    block.type === 'project' ||
    block.type === 'education' ||
    block.title.includes('经历') ||
    block.title.includes('项目') ||
    block.title.includes('教育');

  if (isMultiEntryType) {
    interface RawEntryBucket {
      headerMeta?: ParsedHeaderMeta;
      techStack: string[];
      bodyLines: string[];
    }

    const buckets: RawEntryBucket[] = [];
    let currentBucket: RawEntryBucket | null = null;

    for (const line of lines) {
      const maybeHeader = tryParseEntryHeaderLine(line, block.title);
      if (maybeHeader) {
        currentBucket = {
          headerMeta: maybeHeader,
          techStack: [],
          bodyLines: [],
        };
        buckets.push(currentBucket);
        continue;
      }

      if (!currentBucket) {
        currentBucket = {
          techStack: [],
          bodyLines: [],
        };
        buckets.push(currentBucket);
      }

      const cleanLine = line.replace(/^[-•*]\s*/, '');
      const techMatch = cleanLine.match(/^(?:技术栈|相关技术|核心技术|使用技术)[：:]\s*(.+)$/i);
      if (techMatch) {
        const parsedTechs = techMatch[1]
          .split(/[,，、/|+]+/)
          .map(t => t.trim())
          .filter(Boolean);
        currentBucket.techStack = Array.from(new Set([...currentBucket.techStack, ...parsedTechs]));
      } else {
        currentBucket.bodyLines.push(line);
      }
    }

    const entries: ParsedExperienceEntry[] = buckets.map(bucket => ({
      headerMeta: bucket.headerMeta,
      techStack: bucket.techStack.length > 0 ? bucket.techStack : undefined,
      bulletItems: parseLinesToBullets(bucket.bodyLines),
    }));

    result.entries = entries;
    if (entries.length > 0) {
      result.headerMeta = entries[0].headerMeta;
      result.techStack = entries[0].techStack;
      result.bulletItems = entries[0].bulletItems;
    }
    return result;
  }

  // 4. 其他模块（个人优势 / 自定义模块）：提取技术栈（如有）与要点列表
  const remainingLines: string[] = [];
  for (const line of lines) {
    const cleanLine = line.replace(/^[-•*]\s*/, '');
    const techMatch = cleanLine.match(/^(?:技术栈|相关技术|核心技术|使用技术)[：:]\s*(.+)$/i);
    if (techMatch) {
      const parsedTechs = techMatch[1]
        .split(/[,，、/|+]+/)
        .map(t => t.trim())
        .filter(Boolean);
      result.techStack = Array.from(new Set([...(result.techStack || []), ...parsedTechs]));
    } else {
      remainingLines.push(line);
    }
  }
  result.bulletItems = parseLinesToBullets(remainingLines);

  return result;
}
