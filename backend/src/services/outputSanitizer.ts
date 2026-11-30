/**
 * 代码级输出护栏：清洗大模型生成结果中的 Markdown 围栏、寒暄套话，
 * 以及外露的方法论标签（如 S（背景）：、T（任务）：、A（行动）：、R（结果）：、Situation/Task/Action/Result），
 * 同时严格保护 Spring Boot / SQL / React / Redis / TS / SSR / API 等正常技术名词不受影响。
 */

const PREAMBLE_LINE_REGEX =
  /^(?:好的[，,。！!]?|(?:以下|下面|这)(?:是|为您)|修改后(?:的|如下)|润色后(?:的|如下)|优化后(?:的|如下)|根据您(?:的|提供的))[^\n]{0,36}[：:]\s*$/;

const INLINE_EN_STAR_ANNOTATION_REGEX =
  /[（(]\s*(?:Situation(?:\s*[/／、]\s*Task)?|Task|Action|Result)\s*[）)]/gi;

const INLINE_LETTER_STAR_ANNOTATION_REGEX =
  /[（(]\s*[STAR]\s*[—–\-:：/／]?\s*(?:背景|情境|情况|任务|目标|行动|措施|举措|结果|成果|收益)\s*[）)]/g;

const LEADING_FRAMEWORK_LABEL_PATTERNS: RegExp[] = [
  // 【背景】 / 【任务】 / 【行动】 / 【结果】 / 【情境】 / 【成果】 / 【措施】
  /^[【\[]\s*(?:背景|情境|情况|任务|目标|行动|措施|举措|结果|成果|收益|产出)\s*[】\]]\s*[：:.\-—–]?\s*/,
  // 【S（背景）】 / [A(行动)] / 【S】
  /^[【\[]\s*[STAR](?:\s*[（(][^）)]{1,16}[）)])?\s*[】\]]\s*[：:.\-—–]?\s*/,
  // 【Situation】 / 【Action】 / 【STAR法则】
  /^[【\[]\s*(?:Situation(?:\s*[/／]\s*Task)?|Tasks?|Actions?|Results?|STAR(?:法则|结构|模型)?)\s*[】\]]\s*[：:.\-—–]?\s*/i,
  // S（背景）： / T (Task): / A（行动） / R（结果）：
  /^[STARstar]\s*[（(]\s*(?:背景|情境|情况|任务|目标|行动|措施|举措|结果|成果|收益|产出|Situation|Task|Action|Result)[^）)]{0,12}[）)]\s*[：:.\-—–]?\s*/,
  // S - 背景： / R · 结果：
  /^[STAR]\s*[-—–·.]\s*(?:背景|情境|情况|任务|目标|行动|措施|举措|结果|成果|收益|产出)\s*[：:]\s*/,
  // 严格大写单字母标签前缀 S： / T: / A： / R:
  /^[STAR]\s*[：:]\s*/,
  // 英文/STAR前缀 Situation: / Task（任务）: / Action: / Result: / STAR法则：
  /^(?:Situation(?:\s*[/／]\s*Task)?|Tasks?|Actions?|Results?|STAR(?:法则|结构|模型|方法)?)(?:\s*[（(][^）)]{1,16}[）)])?\s*[：:]\s*/i,
];

function stripLineStarPrefix(rawLine: string): string {
  // 保留行首列表符号（"- "、"• "、"* "、"1. " 等），只清洗正文起始处的框架标签
  const listPrefixMatch = rawLine.match(/^(\s*(?:[-•*]|\d+[.、])\s+)(.*)$/);
  const listPrefix = listPrefixMatch ? listPrefixMatch[1] : '';
  let body = listPrefixMatch ? listPrefixMatch[2] : rawLine.trimStart();

  // 剥离成对加粗星号（预览区按纯文本渲染，避免直接露出 ** 符号）
  body = body.replace(/\*\*([^*]+)\*\*/g, '$1');
  body = body.replace(/：：/g, '：').replace(/::/g, ':');

  // 剥离开头外露的方法论前缀（支持连续组合如 "S：Action: xxx"）
  let changed = true;
  while (changed) {
    changed = false;
    for (const pattern of LEADING_FRAMEWORK_LABEL_PATTERNS) {
      const next = body.replace(pattern, '');
      if (next !== body) {
        body = next.trimStart();
        changed = true;
      }
    }
  }

  // 清除行内残留括号注解，如 "（Situation/Task）"、"（Action）"、"（Result）"
  body = body.replace(INLINE_EN_STAR_ANNOTATION_REGEX, '');
  body = body.replace(INLINE_LETTER_STAR_ANNOTATION_REGEX, '');
  body = body.replace(/\s+([，。；：、,.!;:])/g, '$1').trim();

  if (!body) return '';
  return `${listPrefix}${body}`;
}

export function sanitizeResumeBlockText(text: string): string {
  if (!text || typeof text !== 'string') return '';

  let cleaned = text.replace(/\r\n/g, '\n').trim();

  // 1. 剥离外层 markdown 代码块围栏
  const fencedMatch = cleaned.match(/^```(?:markdown|md|text|txt)?\s*\n([\s\S]*?)\n```$/i);
  if (fencedMatch && fencedMatch[1]) {
    cleaned = fencedMatch[1].trim();
  }

  const lines = cleaned.split('\n');

  // 2. 移除开头的 AI 客套前缀行（如 "好的，已为您修改如下："）
  while (lines.length > 1 && PREAMBLE_LINE_REGEX.test(lines[0].trim())) {
    lines.shift();
  }

  // 3. 逐行清洗外露的方法论标签并折叠多余空行
  const sanitizedLines: string[] = [];
  for (const line of lines) {
    if (!line.trim()) {
      if (sanitizedLines.length > 0 && sanitizedLines[sanitizedLines.length - 1] !== '') {
        sanitizedLines.push('');
      }
      continue;
    }
    const processed = stripLineStarPrefix(line);
    if (processed) {
      sanitizedLines.push(processed);
    }
  }

  return sanitizedLines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}
