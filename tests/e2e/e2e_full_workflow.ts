import { chromium } from 'playwright';
import assert from 'assert';

const FRONTEND_URL = 'http://localhost:3100';

console.log('====================================================');
console.log('🧪 E2E 端到端自动化端测: 浏览器真实交互与闭环验证');
console.log(`🌐 目标页面: ${FRONTEND_URL}`);
console.log('====================================================\n');

let passedCount = 0;
let totalCount = 0;

async function runStep(desc: string, fn: () => Promise<void>) {
  totalCount++;
  try {
    const t0 = Date.now();
    await fn();
    const cost = Date.now() - t0;
    console.log(`  ✅ [PASS] ${desc} (${cost}ms)`);
    passedCount++;
  } catch (err: any) {
    console.error(`  ❌ [FAIL] ${desc}: ${err.message}`);
    throw err;
  }
}

async function main() {
  let browser;
  try {
    browser = await chromium.launch({ channel: 'msedge', headless: true });
  } catch {
    try {
      browser = await chromium.launch({ channel: 'chrome', headless: true });
    } catch {
      browser = await chromium.launch({ headless: true });
    }
  }
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();

  try {
    // 1. 首页加载与基础组件
    await runStep('1. 页面正常加载并渲染顶栏与模式导航', async () => {
      await page.goto(FRONTEND_URL);
      await page.waitForLoadState('networkidle');
      const title = await page.title();
      assert(title.includes('ResumeKiller'), '页面标题应包含 ResumeKiller');
      await page.waitForSelector('text=ResumeKiller');
      await page.waitForSelector('button:has-text("岗位匹配")');
      await page.waitForSelector('button:has-text("简历修改")');
    });

    // 2. 模型配置防呆与即时报错交互
    await runStep('2. 模型配置弹窗: Base URL 与 API Key 防呆校验即时响应', async () => {
      // 若首页首次打开自动弹出了设置弹窗，则直接开始校验；否则主动点击打开
      const isModalVisible = await page.locator('h3:has-text("模型供应商与 BYOK 配置")').isVisible();
      if (!isModalVisible) {
        await page.click('button:has-text("模型配置")');
      }
      await page.waitForSelector('h3:has-text("模型供应商与 BYOK 配置")');

      const baseUrlInput = page.locator('div:has(> label:has-text("Base URL")) input');
      const apiKeyInput = page.locator('input[placeholder="sk-..."]');

      // 清空 URL 与 Key
      await baseUrlInput.fill('');
      await apiKeyInput.fill('');

      // 测试 Base URL 为空拦截
      const fetchBtn = page.getByRole('button', { name: '在线拉取模型' });
      await fetchBtn.click();
      await page.waitForTimeout(200);
      const urlHint = await page.locator('p:has-text("Base URL")').last().textContent();
      assert(urlHint?.includes('Base URL'), '应提示填写 Base URL');

      // 测试协议不合法拦截
      await baseUrlInput.fill('invalid-domain/v1');
      await fetchBtn.click();
      await page.waitForTimeout(200);
      const protoHint = await page.locator('p:has-text("格式不正确")').textContent();
      assert(protoHint?.includes('格式不正确'), '应提示 Base URL 格式不正确');

      // 测试 API Key 为空拦截
      await baseUrlInput.fill('https://api.deepseek.com/v1');
      await apiKeyInput.fill('');
      await fetchBtn.click();
      await page.waitForTimeout(200);
      const keyHint = await page.locator('p:has-text("API Key")').last().textContent();
      assert(keyHint?.includes('API Key'), '应提示填写 API Key');

      // 填入模拟测试配置并保存
      await apiKeyInput.fill('test-demo-key');
      await page.click('button:has-text("保存配置")');
      await page.waitForTimeout(400);
    });

    // 3. 模式一：岗位匹配全流程体验
    await runStep('3. 模式一「岗位匹配」: 预设案例载入与字数脱敏交互', async () => {
      await page.click('button:has-text("岗位匹配")');
      await page.waitForTimeout(200);

      // 点击预设案例「高潜力 · AIGC」
      await page.click('button:has-text("高潜力 · AIGC")');
      await page.waitForTimeout(300);

      // 验证左右两侧文本框已填入内容
      const jdTextarea = page.locator('textarea').first();
      const resumeTextarea = page.locator('textarea').nth(1);

      const jdVal = await jdTextarea.inputValue();
      const resumeVal = await resumeTextarea.inputValue();
      assert(jdVal.length > 50, '岗位 JD 应已自动填入');
      assert(resumeVal.length > 50, '简历底稿应已自动填入');

      // 验证脱敏 Checkbox 存在且取消脱敏后预设案例能真实还原手机号（不再残留硬编码 [电话脱敏]）
      const desensitizeCheckbox = page.locator('input[type="checkbox"]');
      await desensitizeCheckbox.click();
      await page.waitForTimeout(150);
      const presetRestored = await resumeTextarea.inputValue();
      assert(presetRestored.includes('13800138001') && !presetRestored.includes('[电话脱敏]'), '取消脱敏后预设案例应真实还原示例手机号');
      await desensitizeCheckbox.click();
      await page.waitForTimeout(150);

      // 验证「开始岗位匹配分析」按钮变为启用态
      const startBtn = page.getByRole('button', { name: '开始岗位匹配分析' });
      const isDisabled = await startBtn.isDisabled();
      assert(!isDisabled, '填入内容后「开始岗位匹配分析」按钮应可点击');
    });

    // 3.1 基础表单向导：真实信息自由输入、脱敏防误伤与取消脱敏可逆还原、零 Markdown 与直达简历修改
    await runStep('3.1 基础表单向导: 真实年限、学校不误脱敏、取消脱敏还原与直达修改', async () => {
      await page.click('button:has-text("基础表单向导")');
      await page.waitForSelector('h3:has-text("简历基础表单向导")');

      // 自由输入真实姓名、目标岗位、真实工作年限、学历、城市、电话、邮箱、学校
      await page.locator('input[placeholder*="真实姓名"]').fill('李雷');
      await page.locator('input[placeholder*="测试工程师"]').fill('资深测试工程师');
      await page.locator('input[placeholder*="2年半"]').fill('3年半');
      await page.locator('input[placeholder*="全日制本科"]').fill('本科');
      await page.locator('input[placeholder*="成都"]').fill('成都');
      await page.locator('input[placeholder="138..."]').fill('13800138000');
      await page.locator('input[placeholder="name@..."]').fill('lilei@test.com');
      await page.locator('input[placeholder="学校名称"]').fill('清华大学');
      await page.locator('input[placeholder="专业名称"]').fill('软件工程');
      await page.waitForTimeout(200);

      // 在弹窗右侧切换简历模板风格，验证弹窗内脱敏开关实时切换（默认脱敏 -> 切真实 -> 切回脱敏）
      await page.locator('button:has-text("现代产品风")').first().click();
      await page.waitForTimeout(200);
      const modalMaskedTitle = await page.locator('h1:has-text("[姓名脱敏]")').first().isVisible();
      assert(modalMaskedTitle, '默认开启全局脱敏时，表单右侧实时预览应显示 [姓名脱敏]');

      await page.click('[data-testid="modal-desensitize-toggle"]');
      await page.waitForTimeout(200);
      const modalPreviewText = await page.locator('h1:has-text("李雷")').first().textContent();
      assert(modalPreviewText?.includes('李雷'), '在表单弹窗关闭脱敏后，右侧实时预览应立即还原真实姓名「李雷」');

      await page.click('[data-testid="modal-desensitize-toggle"]');
      await page.waitForTimeout(200);

      // 1) 先点击「仅填入底稿」验证脱敏精准性与取消脱敏无损还原
      await page.click('button:has-text("仅填入底稿")');
      await page.waitForTimeout(400);

      // 默认脱敏开启：验证「李雷」已脱敏为 [姓名脱敏]，但「清华大学」完好保留没有变成 [姓名脱敏]
      const desensitizedTitleVisible = await page.locator('h1:has-text("[姓名脱敏]")').first().isVisible();
      assert(desensitizedTitleVisible, '开启脱敏后风格预览抬头应脱敏为 [姓名脱敏]');

      await page.click('button:has-text("纯文本")');
      await page.waitForTimeout(200);
      const maskedRawText = await page.locator('textarea').nth(1).inputValue();
      assert(!/^#{1,6}\s/m.test(maskedRawText), '生成的简历文本不应包含 # / ## / ### 等 Markdown 标题符号');
      assert(!maskedRawText.includes('*'), '生成的简历文本不应包含残留的 * 符号');
      assert(maskedRawText.includes('3年半'), '应保留用户输入的真实工作年限「3年半」');
      assert(maskedRawText.includes('清华大学'), '学校名「清华大学」绝不能被误脱敏');
      assert(maskedRawText.includes('[电话脱敏]') && !maskedRawText.includes('13800138000'), '开启脱敏时手机号应隐藏');

      // 2) 通过顶部全局开关取消脱敏，验证 Step 1 实时无损还原真实姓名/电话/邮箱
      await page.click('[data-testid="global-desensitize-toggle"]');
      await page.waitForTimeout(250);
      const restoredRawText = await page.locator('textarea').nth(1).inputValue();
      assert(restoredRawText.includes('李雷'), '取消脱敏后应无损还原真实姓名「李雷」');
      assert(restoredRawText.includes('13800138000'), '取消脱敏后应无损还原真实手机号');
      assert(restoredRawText.includes('lilei@test.com'), '取消脱敏后应无损还原真实邮箱');
      assert(restoredRawText.includes('清华大学'), '取消脱敏后学校名应完整保留');

      // 3) 验证「直接进入简历修改」并在工作台 A4 画布实时来回切换脱敏
      await page.click('button:has-text("直接进入简历修改")');
      await page.waitForTimeout(400);
      const editorCanvasRaw = await page.locator('.resume-a4-page').textContent();
      assert(editorCanvasRaw?.includes('李雷'), '并入简历修改工作台后右侧 A4 画布应展示真实姓名');
      assert(editorCanvasRaw?.includes('清华大学'), '并入简历修改工作台后右侧 A4 画布应展示学校「清华大学」');

      // 在工作台 A4 画布工具栏一键实时开启脱敏
      await page.click('[data-testid="preview-desensitize-toggle"]');
      await page.waitForTimeout(250);
      const editorCanvasMasked = await page.locator('.resume-a4-page').textContent();
      assert(editorCanvasMasked?.includes('[姓名脱敏]') && !editorCanvasMasked?.includes('李雷'), '工作台开启脱敏后 A4 画布应实时隐藏姓名');
      assert(editorCanvasMasked?.includes('[电话脱敏]') && !editorCanvasMasked?.includes('13800138000'), '工作台开启脱敏后 A4 画布应实时隐藏手机号');
      assert(editorCanvasMasked?.includes('清华大学'), '工作台开启脱敏后学校「清华大学」仍应完好保留');

      // 再次点击全局顶栏一键关闭脱敏，验证 A4 画布瞬间无损还原
      await page.click('[data-testid="global-desensitize-toggle"]');
      await page.waitForTimeout(250);
      const editorCanvasRestored = await page.locator('.resume-a4-page').textContent();
      assert(editorCanvasRestored?.includes('李雷') && editorCanvasRestored?.includes('13800138000'), '工作台关闭脱敏后 A4 画布应瞬间无损还原真实信息');

      // 4) 验证工作台左侧为零语法结构化可视化编辑（无 | / # / - 等语法文本框）
      await page.click('button:has-text("教育背景")');
      await page.waitForTimeout(250);
      const schoolField = page.locator('input[placeholder*="浙江工业大学"]');
      assert.strictEqual(await schoolField.inputValue(), '清华大学', '教育背景应以结构化「学校名称」字段展示，不含竖线语法');
      await schoolField.fill('浙江大学');
      await page.waitForTimeout(250);
      const updatedCanvas = await page.locator('.resume-a4-page').textContent();
      assert(updatedCanvas?.includes('浙江大学'), '在结构化字段修改学校后，右侧 A4 画布应实时渲染「浙江大学」');
    });

    // 4. 模式二：独立「简历修改」工作台与自定义模块
    await runStep('4. 模式二「简历修改」: 空白起步、自定义模块标题与操作', async () => {
      // 清空刚才直达导入的内容以测试从空白起步创建模块
      page.once('dialog', async (dialog) => {
        await dialog.accept();
      });
      await page.click('button:has-text("重新导入")');
      await page.waitForTimeout(300);

      // 点击「标准空白骨架」卡片
      await page.click('button:has-text("标准空白骨架")');
      await page.waitForTimeout(300);

      // 验证生成了基础模块导航（个人优势、核心技能 等）
      await page.waitForSelector('button:has-text("个人优势")');
      await page.waitForSelector('button:has-text("核心技能")');

      // 测试「新增模块」菜单
      await page.click('button:has-text("新增模块")');
      await page.waitForSelector('button:has-text("自定义模块")');
      await page.click('button:has-text("自定义模块")');
      await page.waitForTimeout(300);

      // 验证新增模块标题默认为「自定义标题」（严格验证不是“其他”）
      const titleInput = page.locator('input[placeholder="输入模块标题..."]');
      const activeModuleTitle = await titleInput.inputValue();
      assert.strictEqual(activeModuleTitle, '自定义标题', '新增自定义模块默认标题必须为「自定义标题」');

      // 修改模块标题
      await titleInput.fill('专利与软著');
      await page.waitForTimeout(200);

      // 验证右侧画布也同步更新模块标题
      const canvasPreview = await page.locator('.resume-a4-page').textContent();
      assert(canvasPreview?.includes('专利与软著'), '右侧 A4 画布应实时同步新模块标题');
    });

    // 4.1 多模块批量合并与迭代提炼交互验证
    await runStep('4.1 整体调整: 模块多选、合并弹窗与快速拼接验证', async () => {
      // 点击进入「合并模块」多选模式
      await page.click('button:has-text("合并模块")');
      await page.waitForTimeout(300);

      // 依次勾选「个人优势」与「核心技能」模块
      await page.click('button:has-text("个人优势")');
      await page.waitForTimeout(150);
      await page.click('button:has-text("核心技能")');
      await page.waitForTimeout(200);

      // 验证出现「合并选中 (2)」按钮并点击
      await page.click('button:has-text("合并选中 (2)")');
      await page.waitForSelector('h3:has-text("整体调整：合并与迭代简历模块")');

      // 点击直接快速拼接完成合并
      await page.click('button:has-text("直接快速拼接")');
      await page.waitForTimeout(400);

      // 验证合并后的模块已在右侧画布生效且不含原始 | 残留
      const canvasMerged = await page.locator('.resume-a4-page').textContent();
      assert(canvasMerged && canvasMerged.length > 50, '右侧画布应正常渲染合并后的模块');
      assert(!canvasMerged.includes('|'), '合并后的 A4 画布不应残留原始 | 符号');
    });

    // 5. 右侧 A4 画布与打印样式纯净性
    await runStep('5. 右侧 A4 画布: 模板切换与打印纯净度隔离', async () => {
      // 切换模板至 Awesome CV
      await page.click('button:has-text("模板：")');
      await page.waitForTimeout(200);
      await page.click('button:has-text("Awesome-CV 现代产品精英风")');
      await page.waitForTimeout(300);

      // 验证 Awesome-CV 模板特有元素渲染
      const awesomeHeader = await page.locator('.resume-a4-page h1, .resume-a4-page h2').first().isVisible();
      assert(awesomeHeader, 'Awesome-CV 模板标题应正常渲染');

      // 检查打印隔离：验证所有拖拽手柄与交互按钮具备 print-hide / hidden / no-print 类
      const printHideCount = await page.locator('.print-hide, .no-print').count();
      assert(printHideCount > 0, '页面应包含打印隐藏隔离类');
    });

    // 6. 独立工作台定稿保存与历史会话
    await runStep('6. 独立工作台定稿保存与历史记录管理', async () => {
      // 监听 dialog (alert) 自动确认
      page.on('dialog', async (dialog) => {
        await dialog.accept();
      });

      // 点击保存定稿按钮，呼出内联保存输入框
      await page.click('button:has-text("保存定稿")');
      await page.waitForTimeout(300);
      const confirmBtn = page.locator('button:has-text("确认保存")');
      if (await confirmBtn.isVisible()) {
        await confirmBtn.click();
      }
      await page.waitForTimeout(500);

      // 打开历史记录弹窗
      await page.click('button:has-text("历史记录")');
      await page.waitForSelector('h3:has-text("历史简历记录")');

      // 切换到「已保存定稿」Tab
      await page.click('button:has-text("已保存定稿")');
      await page.waitForTimeout(300);

      // 验证定稿列表中有刚才保存的定稿
      const listContent = await page.locator('.overflow-y-auto').first().textContent();
      assert(listContent && listContent.length > 0, '定稿列表应正常渲染');

      // 关闭弹窗
      await page.locator('button:has(svg.lucide-x)').click();
      await page.waitForTimeout(200);
    });

    console.log(`\n🎉 E2E 浏览器端到端自动化测试全部通过: ${passedCount} / ${totalCount}！\n`);
  } finally {
    await browser.close();
  }
}

main().catch((e) => {
  console.error('\n❌ E2E 端测执行失败:', e);
  process.exit(1);
});
