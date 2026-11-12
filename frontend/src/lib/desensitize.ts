/**
 * 隐私脱敏工具 (保护姓名、手机号、邮箱、微信、身份证等 PII 敏感信息)
 */
export function desensitizeResume(text: string): string {
  if (!text) return '';

  let result = text;

  // 1. 显式前缀的姓名脱敏 (例如：姓名：张晓波、姓名: 李明、求职者: 王大锤、Name: Jack 等)
  result = result.replace(
    /(姓名|候选人|求职者|Name)[\s:：]+([^\s\|｜/，,、\n]{2,10})/gi,
    (_match, p1) => `${p1}：[姓名脱敏]`
  );

  // 2. 简历首行开头的独立姓名识别 (例如首行直接写：张晓波 | 电话：... 或 李明 / 男 / 28岁)
  const lines = result.split('\n');
  if (lines.length > 0) {
    const firstNonEmptyIndex = lines.findIndex(l => l.trim().length > 0);
    if (firstNonEmptyIndex !== -1) {
      let firstLine = lines[firstNonEmptyIndex];
      // 若第一行以 2~4 个纯汉字开头且紧跟分割符（管道符、斜杠、逗号）
      firstLine = firstLine.replace(/^([一-龥]{2,4})(\s*[\|｜/，,])/g, '[姓名脱敏]$2');
      lines[firstNonEmptyIndex] = firstLine;
      result = lines.join('\n');
    }
  }

  // 3. 身份证号脱敏 (18位大陆居民身份证)
  result = result.replace(/\b[1-9]\d{5}(?:18|19|20)\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])\d{3}[\dXx]\b/g, '[身份证脱敏]');

  // 4. 手机号码脱敏 (中国大陆 11 位手机号)
  result = result.replace(/(?:(?:\+|00)86)?1[3-9]\d{9}/g, '[电话脱敏]');
  result = result.replace(/1[3-9]\d[\s-]?\d{4}[\s-]?\d{4}/g, '[电话脱敏]');

  // 5. 电子邮箱脱敏
  result = result.replace(/[a-zA-Z0-9_.+-]+@[a-zA-Z0-9-]+\.[a-zA-Z0-9-.]+/g, '[邮箱脱敏]');

  // 6. 微信号脱敏 (如 微信：wxid_xxx 或 微信: abc123456)
  result = result.replace(/(?:微信|WeChat|wechat)[\s:：]+([a-zA-Z0-9_-]{5,20})/gi, '微信: [微信脱敏]');

  return result;
}
