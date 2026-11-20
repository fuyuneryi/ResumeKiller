import fs from 'fs';
import path from 'path';

export interface DomainKnowledge {
  category: string;
  name: string;
  keywords: string[];
  power_verbs: string[];
  forbidden_verbs: string[];
  metric_templates: string[];
  hidden_pain_points: string[];
  golden_star_examples: Array<{ scenario: string; text: string }>;
}

let loadedKnowledge: DomainKnowledge[] = [];

function loadAllKnowledge(): DomainKnowledge[] {
  if (loadedKnowledge.length > 0) return loadedKnowledge;

  const knowledgeDir = path.join(process.cwd(), 'src', 'knowledge');
  if (!fs.existsSync(knowledgeDir)) return [];

  const files = fs.readdirSync(knowledgeDir);
  for (const file of files) {
    if (file.endsWith('.json')) {
      try {
        const content = fs.readFileSync(path.join(knowledgeDir, file), 'utf-8');
        const data: DomainKnowledge = JSON.parse(content);
        loadedKnowledge.push(data);
      } catch (err) {
        console.error(`Failed to load knowledge file ${file}:`, err);
      }
    }
  }
  return loadedKnowledge;
}

/**
 * 根据 JD 文本智能匹配最吻合的行业领域知识库
 */
export function matchDomainKnowledge(jdText: string): DomainKnowledge | null {
  const all = loadAllKnowledge();
  if (all.length === 0) return null;

  const lowerJd = jdText.toLowerCase();

  let bestMatch: DomainKnowledge | null = null;
  let maxScore = 0;

  for (const item of all) {
    let score = 0;
    for (const kw of item.keywords) {
      if (lowerJd.includes(kw.toLowerCase())) {
        score++;
      }
    }
    if (score > maxScore) {
      maxScore = score;
      bestMatch = item;
    }
  }

  // 至少匹配到 2 个关键词才视为有效领域对标
  return maxScore >= 2 ? bestMatch : all[0];
}

/**
 * 组装注入到 Prompt 中的领域专家先验上下文 (Few-shot & Jargon In-Context Learning)
 */
export function buildKnowledgePromptSection(knowledge: DomainKnowledge | null): string {
  if (!knowledge) return '';

  const verbs = knowledge.power_verbs.join('、');
  const metrics = knowledge.metric_templates.map(m => `- ${m}`).join('\n');
  const painPoints = knowledge.hidden_pain_points.map(p => `- ${p}`).join('\n');
  const examples = knowledge.golden_star_examples
    .map((ex, idx) => `【范式案例 ${idx + 1}：${ex.scenario}】\n"${ex.text}"`)
    .join('\n\n');

  return `
【行业领域专家先验知识库 · 对标领域：${knowledge.name}】
1. 工业级推荐高穿透动词矩阵 (必须优先使用，彻底剔除负责/参与等弱词)：
   ${verbs}
2. 该领域标准度量与量化产出范式 (必须将改写后的经历对齐以下合理指标维度)：
${metrics}
3. 业务团队当下最核心隐性痛点与考核暗线：
${painPoints}
4. 行业标杆高分简历经历范例 (严禁原样抄袭，请吸收其“问题场景-技术/业务举措-可感知成果”的隐性叙事节奏与专业表达质感，输出中严禁露出任何 STAR/框架字样)：
${examples}
`.trim();
}
