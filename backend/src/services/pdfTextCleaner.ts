/**
 * 清洗从 PDF / Word 中提取的简历纯文本：
 * 1. 拆分多栏 PDF 导致的同行粘连个人信息字段（如「年龄: 24电话: 13388277558」->「年龄：24 | 电话：13388277558」）
 * 2. 修复 PDF 版心折行造成的中文/英文句中软换行（如「有封装组件和公用方\n法的经验。」->「有封装组件和公用方法的经验。」）
 * 3. 保留真实的段落边界、章节标题、列表要点与日期抬头行，不做过度粘连
 */

const DATE_RANGE_REGEX =
  /(?:19|20)\d{2}(?:[./年]\d{1,2}月?|-(?!\d{3})\d{1,2}(?!\d))?\s*[-~至—–]\s*(?:(?:19|20)\d{2}(?:[./年]\d{1,2}月?|-(?!\d{3})\d{1,2}(?!\d))?|至今|现在)/;

const SECTION_HEADING_KEYWORDS =
  /^(?:(?:个人优势|个人总结|自我评价|个人评价|个人简介|个人概述|基本情况|基本信息|个人信息|个人资料|核心优势|核心技能(?:与专业专长|与专长)?|专业技能(?:与专长)?|掌握技能|个人技能|技能清单|技能专长|技能特长|技术栈|专业能力|工作经历|工作经验|实习经历|任职经历|职业经历|从业经历|项目经历|项目经验|重点项目|核心项目|代表项目|教育背景|教育经历|学历信息|学校经历|教育情况|荣誉奖项|获奖情况|证书与荣誉|个人作品|开源项目)(?:\s*[\/|·\-—]?\s*[a-zA-Z\s&]{2,30})?|summary|profile|about\s*me|objective|personal\s*info|skills|expertise|technical\s*skills|work\s*experience|experience|employment|projects|project\s*experience|education|awards|honors)$/i;

const INLINE_PROFILE_LABEL_PATTERN =
  '(?:姓名|性别|年龄|出生年月|出生日期|电话|手机|手机号|联系方式|邮箱|Email|E-mail|微信|微信号|QQ|学历|毕业院校|毕业学校|求职意向|意向岗位|目标岗位|期望职位|工作年限|工作经验|期望城市|意向城市|期望薪资|现居|现居地|籍贯|政治面貌|到岗时间)';

const PROFILE_LABEL_GLOBAL_REGEX = new RegExp(`${INLINE_PROFILE_LABEL_PATTERN}\\s*[：:]`, 'gi');
const SPLIT_GLUED_PROFILE_REGEX = new RegExp(
  `([^\\s|｜，,。；;、])\\s*(${INLINE_PROFILE_LABEL_PATTERN}\\s*[：:])`,
  'gi'
);

const NEW_LINE_START_REGEX =
  /^(?:[-•·*●▪◆■▶►]|(?:\d+|[一二三四五六七八九十])[.、)）]|[（(]\d+[)）]|[①②③④⑤⑥⑦⑧⑨⑩]|【[^】]{1,12}】|#{1,6}\s)/;

const FIELD_LINE_START_REGEX = new RegExp(
  `^(?:${INLINE_PROFILE_LABEL_PATTERN}|技术栈|相关技术|核心技术|使用技术|项目描述|项目背景|项目介绍|项目职责|个人职责|工作描述|工作内容|主要职责|岗位职责|业绩成果|项目成果|责任描述|主修课程|校内荣誉|博客地址|个人博客|GitHub|Gitee)\\s*[：:]`,
  'i'
);

const SKILL_OPENER_REGEX =
  /^(?:熟练掌握|熟练使用|熟练运用|熟练|熟悉常用|熟悉|精通|了解|掌握|具备|擅长|拥有|能够|平时|良好|热爱|有扎实|有良好|对.{1,10}有|独立负责|主导|参与|负责)/;

function isLikelySectionHeading(line: string): boolean {
  const stripped = line
    .replace(/^[▋▌▍▎▏■●◆▪★☆▶►#]+\s*/, '')
    .replace(/^(?:0?\d|[一二三四五六七八九十])[.、\s]+/, '')
    .replace(/[【\[]([^】\]]+)[】\]]/g, '$1')
    .replace(/[：:]\s*$/, '')
    .trim();
  if (!stripped || stripped.length > 40) return false;
  // 处理 PDF 中常见字间加空格的中文标题，如「专 业 技 能」「工 作 经 历」
  const compactZh = stripped.replace(/(?<=[\u4e00-\u9fa5])\s+(?=[\u4e00-\u9fa5])/g, '');
  return SECTION_HEADING_KEYWORDS.test(compactZh);
}

function splitGluedProfileFields(line: string): string {
  // 仅当同一行出现 2 个及以上个人信息标签时，切分被多栏 PDF 粘在一起的字段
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

  // 1. 下一行是明显的独立结构行，绝不合并
  if (isLikelySectionHeading(next)) return false;
  if (NEW_LINE_START_REGEX.test(next)) return false;
  if (FIELD_LINE_START_REGEX.test(next)) return false;
  if (DATE_RANGE_REGEX.test(next)) return false;
  if (/[|｜]/.test(next)) return false;
  if (/^(?:https?:\/\/|www\.)/i.test(next)) return false;

  // 2. 上一行是明显的独立标题/元数据/日期抬头/URL 结尾，绝不合并
  if (isLikelySectionHeading(prev)) return false;
  if (/https?:\/\/\S+$/i.test(prev)) return false;
  if (DATE_RANGE_REGEX.test(prev) && prev.length < 70) return false;
  if (/[|｜]/.test(prev) && prev.length < 80) return false;
  if (FIELD_LINE_START_REGEX.test(prev) && /^(?:姓名|性别|年龄|电话|手机|邮箱|学历|求职意向|意向岗位|工作年限|期望城市|现居)/i.test(prev)) {
    return false;
  }

  // 2.5 若上一行是被 PDF 拆断的起始年份（如「2022.」），且下一行以「09-2024.06」开头，直接拼回完整日期
  if (/^(?:19|20)\d{2}[./-]?$/.test(prev) && /^\d{1,2}\s*[-~至—–]\s*(?:(?:19|20)\d{2}|至今|现在)/.test(next)) {
    return true;
  }

  // 3. 若上一行以未闭合的括号或句中逗号/顿号结尾，大概率被强制折行，直接合并
  if (/[（(,，、]$/.test(prev)) {
    return true;
  }
  const openParens = (prev.match(/[（(]/g) || []).length;
  const closeParens = (prev.match(/[）)]/g) || []).length;
  if (openParens > closeParens && next.length <= 45) {
    return true;
  }

  // 4. 上一行已以明确句末标点结束，绝不合并
  if (/[。！？!?；;：:]$/.test(prev)) return false;

  // 5. 若下一行以典型新技能/新要点动词开头（如无句号的技能列表），不合并
  if (SKILL_OPENER_REGEX.test(next)) return false;

  // 6. 上一行太短（如人名「蔡小民」、岗位名、公司名），绝不合并
  if (prev.length < 18) return false;

  // 7. 典型 PDF 句中断行特征：上一行是一段较长正文（无句末标点），下一行是自然续写片段（如「法的经验。」「可维护性。」）
  // 排除下一行像新公司/学校/人名的短行（仅当下一行不含句末标点且极短且像实体名时）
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
  const lastChar = p[p.length - 1];
  const firstChar = n[0];
  // 英文单词/数字之间补一个空格，中文之间直接拼接
  if (/[A-Za-z0-9]/.test(lastChar) && /[A-Za-z0-9]/.test(firstChar)) {
    return `${p} ${n}`;
  }
  return `${p}${n}`;
}

export function cleanExtractedResumeText(rawText: string): string {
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

    const line = splitGluedProfileFields(trimmed);

    if (mergedLines.length > 0 && mergedLines[mergedLines.length - 1] !== '') {
      const prev = mergedLines[mergedLines.length - 1];
      if (shouldMergeSoftWrappedLine(prev, line)) {
        mergedLines[mergedLines.length - 1] = joinWrappedLines(prev, line);
        continue;
      }
    }

    mergedLines.push(line);
  }

  return mergedLines
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
