import { ResumeBlock } from '../types';

export type ResumeTemplateId = 'geek-markdown' | 'jakes-latex' | 'awesome-modern' | 'executive-minimal';

export interface ResumeTemplateMeta {
  id: ResumeTemplateId;
  name: string;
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
    category: 'tech',
    categoryLabel: '💻 技术岗推荐',
    sourceRepo: 'geek-resume / 代码随想录',
    badge: '大厂研发首选',
    description: '左侧代码色条 + 技能分类对齐 + 项目/时间两端对齐，高信息密度，完美适配 1~2 页研发简历',
  },
  {
    id: 'jakes-latex',
    name: "Jake's Resume 硅谷学术风",
    category: 'tech',
    categoryLabel: '💻 技术岗推荐',
    sourceRepo: "jakegut/resume (20k+ ⭐)",
    badge: 'ATS 满分经典',
    description: '纯黑白高对比度 LaTeX 经典单栏排版，1.5px 通栏黑底线，极致干练严谨',
  },
  {
    id: 'awesome-modern',
    name: 'Awesome-CV 现代产品精英风',
    category: 'non-tech',
    categoryLabel: '💼 非技术 / 产品运营',
    sourceRepo: 'posquit0/Awesome-CV (25k+ ⭐)',
    badge: 'PM / 运营首选',
    description: '群青蓝主题点缀 + 经历左导轨线 + ROI 重点高亮，适合产品经理、运营增长与设计岗',
  },
  {
    id: 'executive-minimal',
    name: '商务咨询顾问风',
    category: 'non-tech',
    categoryLabel: '💼 非技术 / 综合职能',
    sourceRepo: 'McKinsey / Consulting Style',
    badge: '职能 / 金融 / 管培',
    description: '端庄双线抬头 + 经典对称章节底线，行距舒展，适合金融、市场、人力与综合管理岗',
  },
];

export interface ParsedBlockStructure {
  headerMeta?: {
    primary: string;
    secondary?: string;
    date?: string;
  };
  techStack?: string[];
  skillItems?: Array<{ label?: string; text: string }>;
  bulletItems: Array<{ prefixTag?: string; text: string }>;
}

// 匹配日期区间，例如 2022.09 - 2024.06、2021.07-至今、2018-2022
const DATE_RANGE_REGEX =
  /((?:19|20)\d{2}(?:[./年]\d{1,2}月?|-(?!\d{3})\d{1,2}(?!\d))?(?:\s*[-~至—–]\s*(?:(?:19|20)\d{2}(?:[./年]\d{1,2}月?|-(?!\d{3})\d{1,2}(?!\d))?|至今|现在))?)/;

/**
 * 智能将任意模块文本拆解为结构化排版节点（彻底告别大段无格式纯文本）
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
    // 如果只有一整行但里面有多个【分类】或编号，先切开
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
      // 匹配 【分类】内容 或 分类：内容
      const bracketMatch = cleanLine.match(/^【([^】]+)】\s*(.*)$/);
      if (bracketMatch) {
        return { label: bracketMatch[1], text: bracketMatch[2] };
      }
      const colonMatch = cleanLine.match(/^([^：:]{2,8})[：:]\s*(.*)$/);
      if (colonMatch) {
        return { label: colonMatch[1], text: colonMatch[2] };
      }
      return { text: cleanLine };
    });
    return result;
  }

  // 3. 识别首行是否为「公司/项目 | 角色 | 时间」元数据行
  if (
    lines.length > 0 &&
    (block.type === 'work' ||
      block.type === 'project' ||
      block.type === 'education' ||
      block.title.includes('经历') ||
      block.title.includes('项目') ||
      block.title.includes('教育'))
  ) {
    const firstLine = lines[0].replace(/^#+\s*/, '');
    if (/[|｜]/.test(firstLine)) {
      const parts = firstLine.split(/[|｜]/).map(p => p.trim()).filter(Boolean);
      const dateIdx = parts.findIndex(p => DATE_RANGE_REGEX.test(p));
      if (dateIdx !== -1 && parts.length >= 2) {
        const dateStr = parts[dateIdx];
        const rest = parts.filter((_, idx) => idx !== dateIdx);
        result.headerMeta = {
          primary: rest[0] || block.title,
          secondary: rest.slice(1).join(' · '),
          date: dateStr,
        };
        lines = lines.slice(1);
      } else if (parts.length >= 2) {
        result.headerMeta = {
          primary: parts[0],
          secondary: parts.slice(1).join(' · '),
        };
        lines = lines.slice(1);
      }
    } else if (firstLine.length < 65 && DATE_RANGE_REGEX.test(firstLine)) {
      const dateMatch = firstLine.match(DATE_RANGE_REGEX);
      const dateStr = dateMatch ? dateMatch[1] : '';
      const withoutDate = firstLine
        .replace(DATE_RANGE_REGEX, '')
        .replace(/[\[\]【】()（）]/g, ' ')
        .trim();
      const subParts = withoutDate
        .split(/\s+/)
        .map(p => p.trim())
        .filter(p => p && !/^[·•\-—–|/｜]+$/.test(p));
      result.headerMeta = {
        primary: subParts[0] || withoutDate,
        secondary: subParts.slice(1).join(' · '),
        date: dateStr,
      };
      lines = lines.slice(1);
    } else if (
      firstLine.length < 65 &&
      /[·]/.test(firstLine) &&
      !/^(?:[-•*]|\d+[.、])/.test(firstLine)
    ) {
      const dotParts = firstLine.split(/[·]/).map(p => p.trim()).filter(Boolean);
      if (dotParts.length >= 2) {
        result.headerMeta = {
          primary: dotParts[0],
          secondary: dotParts.slice(1).join(' · '),
        };
        lines = lines.slice(1);
      }
    }
  }

  // 4. 识别是否有「技术栈 / 相关技术」行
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
  lines = remainingLines;

  // 5. 如果剩余内容只有 1 大段长文字（超过 110 字），智能按分号“；”或句号“。”拆分为清晰的要点列表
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

  // 6. 解析每一条要点（提取前缀标签如 【架构设计】）
  result.bulletItems = lines.map(line => {
    const cleanedBullet = line
      .replace(/^#{1,6}\s*/, '')
      .replace(/^[-•*]\s*/, '')
      .replace(/^\d+[.、]\s*/, '')
      .trim();

    const tagMatch = cleanedBullet.match(/^【([^】]+)】\s*(.*)$/);
    if (tagMatch) {
      return { prefixTag: tagMatch[1], text: tagMatch[2] };
    }
    const boldColonMatch = cleanedBullet.match(/^([^：:，,。]{2,8})[：:]\s*(.+)$/);
    if (boldColonMatch) {
      return { prefixTag: boldColonMatch[1], text: boldColonMatch[2] };
    }
    return { text: cleanedBullet };
  });

  return result;
}
