import assert from 'assert';
import { parseRawResumeToBlocks } from '../../frontend/src/lib/resumeParser';
import { parseBlockContent } from '../../frontend/src/lib/resumeTemplates';

console.log('====================================================');
console.log('🧪 单元测试 3: 简历规整大模块收敛 & 多条目解析测试');
console.log('====================================================');

let passed = 0;
let total = 0;

function test(name: string, fn: () => void) {
  total++;
  try {
    fn();
    console.log(`  ✅ [PASS] ${name}`);
    passed++;
  } catch (err: any) {
    console.error(`  ❌ [FAIL] ${name}: ${err.message}`);
    process.exitCode = 1;
  }
}

test('包含多段工作、多个项目与多段教育的简历应规整为不超过 6 个大模块', () => {
  const sampleResume = [
    '林知行',
    '求职意向：前端开发工程师 | 工作年限：4年 | 邮箱：lin@example.com | 电话：13800138000',
    '',
    '个人优势',
    '- 4 年大型中后台与低代码平台前端架构经验，熟悉工程化与性能优化。',
    '- 主导过多套设计系统与高并发可视化大屏从 0 到 1 交付。',
    '',
    '专业技能',
    '【前端框架】精通 React 18、TypeScript、Vue3、Vite 构建链路',
    '【工程化】熟悉 Monorepo、Playwright E2E 测试与性能监控体系',
    '',
    '工作经历',
    '星云数科有限公司 | 高级前端工程师 | 2022.07 - 至今',
    '- 负责企业级低代码搭建平台核心渲染引擎与插件生态研发。',
    '- 优化打包分包策略与虚拟列表渲染，首屏 LCP 降低 46%。',
    '',
    '远航互动科技 | 前端工程师 | 2020.07 - 2022.06',
    '- 负责电商营销后台与活动搭建系统的前端开发及组件库维护。',
    '- 沉淀 30+ 通用业务组件，团队页面研发人效提升 35%。',
    '',
    '【项目经历 1】：智能知识库问答助手 (2024.03 - 2024.11)',
    '技术栈：React, TypeScript, SSE, TailwindCSS',
    '- 【流式交互】基于 SSE 实现 Markdown + 图表增量流式渲染，首字延迟控制在 300ms 内。',
    '- 【引用溯源】设计文档高亮定位与多轮上下文回溯能力，日活用户突破 1.2 万。',
    '',
    '【项目经历 2】：可视化大屏编排引擎 (2023.01 - 2024.02)',
    '技术栈：Canvas, WebGL, Vite, Zustand',
    '- 【画布性能】重构脏矩形重绘与图层索引，千级组件拖拽帧率稳定在 58fps。',
    '- 【模板复用】落地 20+ 行业模板，交付周期由 2 周缩短至 2 天。',
    '',
    '【项目经历 3】：微前端底座迁移工程 (2022.08 - 2022.12)',
    '技术栈：qiankun, Webpack 5, pnpm',
    '- 【架构解耦】拆分 8 个业务子应用独立发版，发布耗时减少 60%。',
    '',
    '教育背景',
    '浙江大学 | 软件工程 | 硕士 | 2018.09 - 2020.06',
    '- 研究方向：人机交互与前端可视化，获校级一等奖学金。',
    '',
    '四川大学 | 计算机科学与技术 | 本科 | 2014.09 - 2018.06',
    '- 主修数据结构、操作系统、计算机网络。',
  ].join('\n');

  const parsed = parseRawResumeToBlocks(sampleResume);
  assert.strictEqual(parsed.detectedTitle, '前端开发工程师', '应提取求职意向为简历抬头');

  // 核心断言：不要过度拆分成 9~10 个碎片卡片，应收敛为 6 个标准大模块
  assert(
    parsed.blocks.length <= 6,
    `期望模块总数 <= 6，实际得到 ${parsed.blocks.length}: ${parsed.blocks.map(b => b.title).join(', ')}`
  );

  const workBlocks = parsed.blocks.filter(b => b.type === 'work');
  const projectBlocks = parsed.blocks.filter(b => b.type === 'project');
  const eduBlocks = parsed.blocks.filter(b => b.type === 'education');

  assert.strictEqual(workBlocks.length, 1, '多段工作经历应聚合在 1 个「工作经历」大模块内');
  assert.strictEqual(projectBlocks.length, 1, '多个项目经历应聚合在 1 个「项目经历」大模块内');
  assert.strictEqual(eduBlocks.length, 1, '多段教育背景应聚合在 1 个「教育背景」大模块内');

  // 确认内容零丢失
  assert(workBlocks[0].refactored_text.includes('星云数科有限公司'), '第 1 段工作经历内容应保留');
  assert(workBlocks[0].refactored_text.includes('远航互动科技'), '第 2 段工作经历内容应保留');
  assert(projectBlocks[0].refactored_text.includes('智能知识库问答助手'), '项目 1 应保留');
  assert(projectBlocks[0].refactored_text.includes('可视化大屏编排引擎'), '项目 2 应保留');
  assert(projectBlocks[0].refactored_text.includes('微前端底座迁移工程'), '项目 3 应保留');
  assert(eduBlocks[0].refactored_text.includes('浙江大学'), '硕士学历应保留');
  assert(eduBlocks[0].refactored_text.includes('四川大学'), '本科学历应保留');

  // 验证 parseBlockContent 能将大模块内部准确拆解为多条目用于预览和可视化编辑
  const workParsed = parseBlockContent(workBlocks[0]);
  assert.strictEqual(workParsed.entries?.length, 2, '工作经历大模块应解析出 2 条独立工作条目');
  assert.strictEqual(workParsed.entries?.[0].headerMeta?.primary, '星云数科有限公司');
  assert.strictEqual(workParsed.entries?.[1].headerMeta?.primary, '远航互动科技');
  assert.strictEqual(workParsed.entries?.[0].bulletItems.length, 2);

  const projectParsed = parseBlockContent(projectBlocks[0]);
  assert.strictEqual(projectParsed.entries?.length, 3, '项目经历大模块应解析出 3 条独立项目条目');
  assert(
    projectParsed.entries?.[0].headerMeta?.primary.includes('智能知识库问答助手'),
    `项目 1 主标题异常: ${projectParsed.entries?.[0].headerMeta?.primary}`
  );
  assert.deepStrictEqual(projectParsed.entries?.[0].techStack, ['React', 'TypeScript', 'SSE', 'TailwindCSS']);
  assert(
    projectParsed.entries?.[1].headerMeta?.primary.includes('可视化大屏编排引擎'),
    `项目 2 主标题异常: ${projectParsed.entries?.[1].headerMeta?.primary}`
  );
  assert(
    projectParsed.entries?.[2].headerMeta?.primary.includes('微前端底座迁移工程'),
    `项目 3 主标题异常: ${projectParsed.entries?.[2].headerMeta?.primary}`
  );

  const eduParsed = parseBlockContent(eduBlocks[0]);
  assert.strictEqual(eduParsed.entries?.length, 2, '教育背景大模块应解析出 2 条独立教育条目');
  assert.strictEqual(eduParsed.entries?.[0].headerMeta?.primary, '浙江大学');
  assert.strictEqual(eduParsed.entries?.[1].headerMeta?.primary, '四川大学');
});

test('无 Markdown 标记、采用纯文本与空格分隔的传统简历也能正确聚合为大模块', () => {
  const plainResume = [
    '王小明',
    '男 | 27岁 | 5年工作经验 | 期望职位：测试开发工程师',
    '',
    '工作经历',
    '2022.03 - 至今  某头部互联网公司  资深测试开发',
    '1. 搭建接口自动化测试平台，覆盖核心交易链路 95% 场景。',
    '2. 主导全链路压测治理，大促期间零 P0 故障。',
    '',
    '2020.06 - 2022.02  某金融科技公司  测试工程师',
    '1. 负责核心清结算系统功能与回归测试。',
    '',
    '项目经历',
    '精准测试与覆盖率平台 | 核心开发 | 2023.04 - 2024.08',
    '技术栈：Java, JaCoCo, GitLab CI',
    '- 基于 AST 变更分析实现用例精准推荐，回归测试时长缩短 55%。',
    '',
    '全链路压测影子库治理 | 负责人 | 2022.05 - 2023.03',
    '- 解决压测流量染色与数据隔离难题，支撑 10 万 TPS 峰值校验。',
  ].join('\n');

  const parsed = parseRawResumeToBlocks(plainResume);
  const workBlocks = parsed.blocks.filter(b => b.type === 'work');
  const projectBlocks = parsed.blocks.filter(b => b.type === 'project');

  assert.strictEqual(workBlocks.length, 1, '纯文本多段工作应保持在单个「工作经历」模块中');
  assert.strictEqual(projectBlocks.length, 1, '纯文本多个项目应保持在单个「项目经历」模块中');

  const projectParsed = parseBlockContent(projectBlocks[0]);
  assert.strictEqual(projectParsed.entries?.length, 2, '纯文本项目大模块应解析出 2 条项目条目');
  assert.strictEqual(projectParsed.entries?.[0].headerMeta?.primary, '精准测试与覆盖率平台');
  assert.strictEqual(projectParsed.entries?.[1].headerMeta?.primary, '全链路压测影子库治理');
});

test('真实双栏 PDF 乱序个人信息、句中软换行、字段粘连与方括号日期项目抬头应完整修复', () => {
  const messyPdfText = [
    '专 业 技 能',
    '熟练掌握HTML、Css、JavaScript等基础知识，熟悉ES6、typeScript、tailwindcss。',
    '熟练掌握Vue.js框架(vue2/3)，熟悉vue生态体系(vuex、vue-router)，有封装组件和公用方',
    '法的经验。',
    '了解Node.js，NPM包管理工具，了解前端构建工具的使用(Webpack、Vite)。',
    '熟悉常用UI库(uview、ant-design-vue)。',
    '具备模块化编程思维，熟悉mvvm开发模式，具有良好的代码编写与重构能力，提升代码',
    '可维护性。',
    '平时有编写博客的习惯，博客地址：https://blog.csdn.net/qq_45625778',
    '核心技能',
    '蔡小民',
    '年龄: 24电话: 13388277558',
    '学历: 本科(CET4)邮箱: 1044003024@qq.com',
    '求职意向: 前端开发工程师',
    '智慧水务移动抄表APP[2023.02-2023.06]前端负责人',
    '负责水务巡检、离线抄表与数据同步模块研发，使用 uniapp + Vue3 实现多端发布。',
    '项 目 经 历 Projects',
    '企业级低代码大屏平台[2023.07-2024.08]核心前端',
    '负责可视化拖拽画布与 ECharts 组件库封装。',
  ].join('\n');

  const parsed = parseRawResumeToBlocks(messyPdfText);
  assert.strictEqual(parsed.detectedTitle, '前端开发工程师', '应从乱序个人信息中提取求职意向');

  // 1. 绝不能产生重复的「核心技能」模块
  const skillsBlocks = parsed.blocks.filter(b => b.type === 'skills');
  assert.strictEqual(skillsBlocks.length, 1, '绝不能出现重复的「核心技能」模块');

  // 2. 乱序个人信息必须被救援到首位「基本信息」模块，且粘连字段已拆分
  assert.strictEqual(parsed.blocks[0].title, '基本信息', '首块应为提取出的「基本信息」');
  assert(parsed.blocks[0].refactored_text.includes('蔡小民'), '基本信息应包含姓名');
  assert(parsed.blocks[0].refactored_text.includes('年龄：24'), '粘连的年龄字段应正确拆分');
  assert(parsed.blocks[0].refactored_text.includes('电话：13388277558'), '粘连的电话字段应正确拆分');
  assert(parsed.blocks[0].refactored_text.includes('学历：本科(CET4)'), '粘连的学历字段应正确拆分');
  assert(parsed.blocks[0].refactored_text.includes('邮箱：1044003024@qq.com'), '粘连的邮箱字段应正确拆分');

  // 3. PDF 句中软换行必须自动合并，不能把「公用方」「法的经验。」拆成两行
  const skillsText = skillsBlocks[0].refactored_text;
  assert(
    skillsText.includes('有封装组件和公用方法的经验。'),
    `PDF 软换行应自动合并，实际文本:\n${skillsText}`
  );
  assert(
    skillsText.includes('提升代码可维护性。'),
    `PDF 软换行「可维护性。」应自动合并，实际文本:\n${skillsText}`
  );
  assert(!skillsText.includes('蔡小民'), '个人信息绝不能混入核心技能模块');
  assert(!skillsText.includes('智慧水务移动抄表APP'), '项目经历绝不能混入核心技能模块');

  // 4. 方括号日期项目抬头应归入唯一「项目经历」大模块，并正确解析出项目名、角色、起止时间
  const projectBlocks = parsed.blocks.filter(b => b.type === 'project');
  assert.strictEqual(projectBlocks.length, 1, '多个项目应收敛在 1 个「项目经历」大模块中');
  const projectParsed = parseBlockContent(projectBlocks[0]);
  assert.strictEqual(projectParsed.entries?.length, 2, '应识别出 2 个项目条目');
  assert.strictEqual(projectParsed.entries?.[0].headerMeta?.primary, '智慧水务移动抄表APP');
  assert.strictEqual(projectParsed.entries?.[0].headerMeta?.secondary, '前端负责人');
  assert.strictEqual(projectParsed.entries?.[0].headerMeta?.date, '2023.02-2023.06');
  assert.strictEqual(projectParsed.entries?.[1].headerMeta?.primary, '企业级低代码大屏平台');
  assert.strictEqual(projectParsed.entries?.[1].headerMeta?.secondary, '核心前端');
  assert.strictEqual(projectParsed.entries?.[1].headerMeta?.date, '2023.07-2024.08');
});

test('分散在简历正中间的求职意向、紧跟 URL 的 Education、以及无空格工作/教育抬头应全部归位', () => {
  const realMultiColPdf = [
    '蔡小民',
    '年龄: 24电话: 13388277558',
    '学历: 本科(CET4)邮箱: 1044003024@qq.com',
    '专业技能',
    '熟练使用Echarts，有可视化大屏开发经验。',
    '具备模块化编程思维，熟悉mvvm开发模式，具有良好的代码编写与重构能力。',
    '平时有编写博客的习惯，博客地址：https://blog.csdn.net/qq_45625778 Education',
    '2023年毕业西华大学物联网工程专业',
    '主修课程：高等数学、程序设计、数据结构、计算机组成、计算机网络、操作系统、数据库系统等。',
    '校内荣誉：参与校内软件开发工作室，担任工作室小组组长主导老师指派的开发任务，并在项目周期内带领团队完成项目。',
    '09-2024.06中全通技术有限公司前端开发工程师',
    '负责公司PC端、移动端产品前端功能部分开发；',
    '优化前后端交互逻辑，提高用户操作流畅度，提升用户体验。',
    '求职意向: 前端开发工程师',
    '项目经历',
    '智慧水务移动抄表APP[2023.02-2023.06]前端负责人',
    '负责水务巡检、离线抄表模块研发。',
  ].join('\n');

  const parsed = parseRawResumeToBlocks(realMultiColPdf);
  assert.strictEqual(parsed.detectedTitle, '前端开发工程师');

  // 1. 「求职意向: 前端开发工程师」必须合并进顶部基本信息，绝不能残留在正文中间
  assert.strictEqual(parsed.blocks[0].title, '基本信息');
  assert(parsed.blocks[0].refactored_text.includes('求职意向：前端开发工程师'), '求职意向应合并到顶部基本信息');
  const nonProfileText = parsed.blocks.slice(1).map(b => b.refactored_text).join('\n');
  assert(!nonProfileText.includes('求职意向'), '正文大模块中绝不能残留「求职意向」');

  // 2. 博客 URL 不应再粘着 Education，且应拆分出独立的「教育背景」大模块
  const skillsBlk = parsed.blocks.find(b => b.type === 'skills');
  assert(skillsBlk && !skillsBlk.refactored_text.includes('Education'), '技能块末尾不应残留 Education');
  const eduBlk = parsed.blocks.find(b => b.type === 'education');
  assert(eduBlk, '应独立拆分出「教育背景」大模块');
  const eduParsed = parseBlockContent(eduBlk!);
  assert.strictEqual(eduParsed.entries?.[0].headerMeta?.primary, '西华大学');
  assert.strictEqual(eduParsed.entries?.[0].headerMeta?.secondary, '物联网工程专业');
  assert.strictEqual(eduParsed.entries?.[0].headerMeta?.date, '2023年毕业');

  // 3. 「09-2024.06中全通技术有限公司前端开发工程师」应独立拆分出「工作经历」大模块
  const workBlk = parsed.blocks.find(b => b.type === 'work');
  assert(workBlk, '应独立拆分出「工作经历」大模块');
  const workParsed = parseBlockContent(workBlk!);
  assert.strictEqual(workParsed.entries?.[0].headerMeta?.primary, '中全通技术有限公司');
  assert.strictEqual(workParsed.entries?.[0].headerMeta?.secondary, '前端开发工程师');
  assert.strictEqual(workParsed.entries?.[0].headerMeta?.date, '09-2024.06');

  // 4. 项目经历独立清晰
  const projBlk = parsed.blocks.find(b => b.type === 'project');
  assert(projBlk, '应独立保留「项目经历」大模块');
});

console.log(`\n🎉 规整收敛与多条目解析单元测试执行完毕：${passed} / ${total} 全部通过！\n`);
if (passed !== total) process.exit(1);
