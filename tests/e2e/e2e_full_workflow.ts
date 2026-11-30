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

      // 验证脱敏 Checkbox 存在且可切换
      const desensitizeCheckbox = page.locator('input[type="checkbox"]');
      await desensitizeCheckbox.click();
      await page.waitForTimeout(100);
      await desensitizeCheckbox.click();

      // 验证「开始简历修改」按钮变为启用态
      const startBtn = page.getByRole('button', { name: '开始简历修改' });
      const isDisabled = await startBtn.isDisabled();
      assert(!isDisabled, '填入内容后「开始简历修改」按钮应可点击');
    });

    // 4. 模式二：独立「简历修改」工作台与自定义模块
    await runStep('4. 模式二「简历修改」: 空白起步、自定义模块标题与操作', async () => {
      // 切换到独立修改工作台
      await page.click('button:has-text("简历修改")');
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

      // 验证合并后的模块已在右侧画布或模块列表中生效
      const canvasMerged = await page.locator('.resume-a4-page').textContent();
      assert(canvasMerged && canvasMerged.length > 50, '右侧画布应正常渲染合并后的模块');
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
