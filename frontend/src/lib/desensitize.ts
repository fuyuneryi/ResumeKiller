import { ResumeBlock } from '../types';

export interface DesensitizeOptions {
  /**
   * 是否允许识别并脱敏首行独立姓名（仅应对整份简历全文或「基本信息」块开启，
   * 对教育背景、工作经历、项目经历等单独模块必须关闭，避免将学校名/公司名误判为姓名）。
   */
  includeHeaderName?: boolean;
}

// 明确不属于人名的常见机构、学历、模块、岗位、城市后缀或关键词
const NON_PERSON_KEYWORD_REGEX =
  /(?:大学|学院|学校|中学|高中|小学|研究院|研究所|实验室|公司|有限|集团|科技|工作室|网络|信息|软件|技术|电子|互联|数据|智能|云|中心|银行|医院|政府|部门|平台|系统|项目|工程|开发|测试|产品|运营|设计|管理|架构|顾问|经理|总监|专员|实习|简历|经历|背景|技能|优势|评价|简介|总结|概述|意向|经验|年限|学历|本科|硕士|博士|大专|专业|课程|荣誉|证书|北京|上海|广州|深圳|杭州|成都|南京|武汉|西安|重庆|苏州|天津|远程|全国)/;

// 典型的个人信息元数据特征（用于辅助确认首行是否为“姓名 + 元数据”格式）
const PROFILE_META_HINT_REGEX =
  /(?:求职意向|意向岗位|目标岗位|工作年限|工作经验|经验|学历|意向城市|期望城市|电话|手机|邮箱|微信|男|女|\d{2}岁|本科|硕士|博士|大专|应届|1[3-9]\d{9}|@)/;

/**
 * 判断一个短中文词是否像真实中文姓名（2~4 个纯汉字且不含学校/公司/职位/模块名关键词）
 */
function looksLikeChineseName(candidate: string): boolean {
  const trimmed = candidate.trim();
  if (!/^[\u4e00-\u9fa5]{2,4}$/.test(trimmed)) return false;
  if (NON_PERSON_KEYWORD_REGEX.test(trimmed)) return false;
  return true;
}

/**
 * 隐私脱敏工具 (保护姓名、手机号、邮箱、微信、身份证等 PII 敏感信息)
 * 严格避免误伤学校名称、公司名称、项目名称及普通技术名词。
 */
export function desensitizeResume(
  text: string,
  options: DesensitizeOptions = { includeHeaderName: true }
): string {
  if (!text) return '';

  const { includeHeaderName = true } = options;
  let result = text;

  // 1. 显式带冒号前缀的姓名脱敏 (例如：姓名：张晓波、候选人: 李明、Name: Jack)
  result = result.replace(
    /(姓名|候选人|求职者|Name)\s*[:：]\s*([^\s|｜/，,、\n]{1,16})/gi,
    (match, label, value) => {
      if (value.includes('脱敏')) return match;
      return `${label}：[姓名脱敏]`;
    }
  );

  // 2. 简历首行姓名识别（仅在整篇简历或基本信息块开启）
  if (includeHeaderName) {
    const lines = result.split('\n');
    const firstNonEmptyIndex = lines.findIndex(l => l.trim().length > 0);
    if (firstNonEmptyIndex !== -1) {
      const firstLine = lines[firstNonEmptyIndex];
      const trimmedFirst = firstLine.trim();

      // 情况 A：首行形如 "张三 | 男 | 28岁 | 138..." 或 "李四 / 求职意向：前端"
      const inlineMatch = trimmedFirst.match(/^([\u4e00-\u9fa5]{2,4})(\s*[|｜/]\s*)(.+)$/);
      if (inlineMatch) {
        const [, maybeName, sep, rest] = inlineMatch;
        if (looksLikeChineseName(maybeName) && PROFILE_META_HINT_REGEX.test(rest)) {
          lines[firstNonEmptyIndex] = `[姓名脱敏]${sep}${rest}`;
        }
      } else {
        // 情况 B：首行本身是单独一行姓名（如 "张三" 或 "# 张三"），且紧随的下一非空行包含个人元数据
        const pureHeadingName = trimmedFirst.replace(/^#\s+/, '').trim();
        const nextNonEmpty = lines
          .slice(firstNonEmptyIndex + 1, firstNonEmptyIndex + 4)
          .find(l => l.trim().length > 0);

        if (
          looksLikeChineseName(pureHeadingName) &&
          nextNonEmpty &&
          PROFILE_META_HINT_REGEX.test(nextNonEmpty)
        ) {
          const prefixMatch = trimmedFirst.match(/^(#\s+)?/);
          const prefix = prefixMatch?.[1] || '';
          lines[firstNonEmptyIndex] = `${prefix}[姓名脱敏]`;
        }
      }
      result = lines.join('\n');
    }
  }

  // 3. 身份证号脱敏 (18位大陆居民身份证，严格非数字边界)
  result = result.replace(
    /(?<!\d)[1-9]\d{5}(?:18|19|20)\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])\d{3}[\dXx](?!\d)/g,
    '[身份证脱敏]'
  );

  // 4. 手机号码脱敏 (中国大陆 11 位手机号，严格非数字边界，兼容 138-1234-5678 / 138 1234 5678)
  result = result.replace(
    /(?<!\d)(?:(?:\+|00)86[-\s]?)?1[3-9]\d(?:[-\s]?\d{4}){2}(?!\d)/g,
    '[电话脱敏]'
  );

  // 5. 电子邮箱脱敏
  result = result.replace(
    /[a-zA-Z0-9_.+-]+@[a-zA-Z0-9-]+\.[a-zA-Z0-9-.]+/g,
    '[邮箱脱敏]'
  );

  // 6. 微信号脱敏 (必须显式带冒号，避免误伤「微信 SDK / 微信 Pay」等技术词)
  result = result.replace(
    /(微信|微信号|WeChat|wechat)\s*[:：]\s*([a-zA-Z0-9_-]{4,24})/gi,
    (match, label, value) => {
      if (value.includes('脱敏')) return match;
      return `${label}：[微信脱敏]`;
    }
  );

  return result;
}

/**
 * 按模块语义精准脱敏：仅在「基本信息」首块识别独立姓名，
 * 教育背景、工作经历、项目经历、核心技能等块绝不误伤学校名或公司名。
 */
export function desensitizeResumeBlocks(blocks: ResumeBlock[]): ResumeBlock[] {
  return blocks.map((block, idx) => {
    const isProfileHeader =
      idx === 0 &&
      block.type === 'summary' &&
      /^(?:基本信息|基本信息与个人优势|个人基本信息|基本情况)$/.test(block.title.trim());

    const opts: DesensitizeOptions = { includeHeaderName: isProfileHeader };
    return {
      ...block,
      original_text: desensitizeResume(block.original_text, opts),
      refactored_text: desensitizeResume(block.refactored_text, opts),
    };
  });
}
