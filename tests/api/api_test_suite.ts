import assert from 'assert';

const BASE_URL = 'http://localhost:3101';

console.log('====================================================');
console.log('🧪 API 集成自动化测试: 验证后端接口、容错与数据持久化');
console.log(`🌐 目标后端地址: ${BASE_URL}`);
console.log('====================================================\n');

let passedCount = 0;
let totalCount = 0;

async function runTestCase(desc: string, fn: () => Promise<void>) {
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
  // 1. 健康探针
  await runTestCase('1. GET /health 探针健康检查', async () => {
    const res = await fetch(`${BASE_URL}/health`);
    assert.strictEqual(res.status, 200, 'HTTP 状态码应为 200');
    const data = await res.json();
    assert.strictEqual(data.status, 'ok', 'status 字段应为 ok');
  });

  // 2. 模型配置缺失拦截
  await runTestCase('2. POST /api/system/ping 未配置 Key 时应立即拦截 (400)', async () => {
    const res = await fetch(`${BASE_URL}/api/system/ping`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ provider_config: { apiKey: '', baseUrl: 'https://api.openai.com/v1' } }),
    });
    assert.strictEqual(res.status, 400, '未填 Key 应返回 400');
    const data = await res.json();
    assert.strictEqual(data.success, false, 'success 应为 false');
    assert.strictEqual(data.error_code, 'API_KEY_MISSING', 'error_code 应为 API_KEY_MISSING');
  });

  // 3. Base URL 协议非法拦截
  await runTestCase('3. POST /api/system/ping Base URL 非法协议拦截 (400)', async () => {
    const res = await fetch(`${BASE_URL}/api/system/ping`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ provider_config: { apiKey: 'sk-test', baseUrl: 'ftp://bad-url' } }),
    });
    assert.strictEqual(res.status, 400, '非法 URL 协议应返回 400');
    const data = await res.json();
    assert.strictEqual(data.error_code, 'BASE_URL_INVALID', 'error_code 应为 BASE_URL_INVALID');
  });

  // 4. 网络不通百毫秒级快速返回 (防假死)
  await runTestCase('4. POST /api/system/ping 网络不通时应立即返回 (502, <1000ms)', async () => {
    const t0 = Date.now();
    const res = await fetch(`${BASE_URL}/api/system/ping`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ provider_config: { apiKey: 'sk-test', baseUrl: 'http://127.0.0.1:59999/v1', modelName: 'test' } }),
    });
    const cost = Date.now() - t0;
    assert(cost < 1000, `耗时应小于 1000ms（实际: ${cost}ms），确保快速失败防假死`);
    assert.strictEqual(res.status, 502, '连接失败应返回 502');
    const data = await res.json();
    assert.strictEqual(data.error_code, 'NETWORK_UNREACHABLE');
  });

  // 5. 文件解析服务
  await runTestCase('5. POST /api/resume/parse-file 上传纯文本/Markdown 文件解析', async () => {
    const boundary = '----WebKitFormBoundary' + Math.random().toString(36).substring(2);
    const fileContent = '张三 | 前端专家\n掌握 React, TypeScript, Vite';
    const body = 
      `--${boundary}\r\n` +
      `Content-Disposition: form-data; name="file"; filename="resume.txt"\r\n` +
      `Content-Type: text/plain\r\n\r\n` +
      `${fileContent}\r\n` +
      `--${boundary}--\r\n`;

    const res = await fetch(`${BASE_URL}/api/resume/parse-file`, {
      method: 'POST',
      headers: { 'Content-Type': `multipart/form-data; boundary=${boundary}` },
      body: Buffer.from(body),
    });
    assert.strictEqual(res.status, 200, '文件上传应解析成功');
    const data = await res.json();
    assert.strictEqual(data.success, true);
    assert(data.text.includes('张三'), '应包含简历文本');
  });

  // 6. 岗位体检诊断空配置拦截
  await runTestCase('6. POST /api/resume/analyze 未配置 Key 快速拦截 (400)', async () => {
    const res = await fetch(`${BASE_URL}/api/resume/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jd_text: '招聘前端工程师', resume_text: '掌握Vue和React', provider_config: null }),
    });
    assert.strictEqual(res.status, 400);
    const data = await res.json();
    assert.strictEqual(data.success, false);
    assert(data.error_code.includes('MODEL_CONFIG_MISSING') || data.error_code.includes('API_KEY_MISSING'));
  });

  // 7. 局部单段微调空配置拦截
  await runTestCase('7. POST /api/resume/refine-block 未配置 Key 快速拦截 (400)', async () => {
    const res = await fetch(`${BASE_URL}/api/resume/refine-block`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        block_id: 'b1',
        block_type: 'project',
        block_title: '项目经历',
        current_text: '负责系统重构',
        instruction: '精简语言',
        provider_config: { apiKey: '' },
      }),
    });
    assert.strictEqual(res.status, 400);
    const data = await res.json();
    assert.strictEqual(data.error_code, 'API_KEY_MISSING');
  });

  // 8. 数据库会话完整 CRUD 与定稿保存闭环
  let testSessionId = `test_${Date.now()}`;
  await runTestCase('8. 数据库会话完整 CRUD 与定稿保存持久化', async () => {
    // 8.1 创建测试会话
    const createRes = await fetch(`${BASE_URL}/api/sessions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: testSessionId,
        target_title: '自动化测试工程师',
        jd_content: '精通自动化测试与质量保障体系',
        raw_resume: '5年自动化测试经验，熟练使用 Playwright',
        diagnosis_json: JSON.stringify({ match_score: 95, critical_flaws: [] }),
      }),
    });
    assert.strictEqual(createRes.status, 200, '创建会话应返回 200');

    // 8.2 查询会话详情
    const detailRes = await fetch(`${BASE_URL}/api/sessions/${testSessionId}`);
    assert.strictEqual(detailRes.status, 200);
    const detailData = await detailRes.json();
    assert.strictEqual(detailData.success, true);
    assert.strictEqual(detailData.session.target_title, '自动化测试工程师');

    // 8.3 保存正式定稿版本
    const saveRes = await fetch(`${BASE_URL}/api/sessions/${testSessionId}/save`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        version_name: '自动化测试_V1定稿',
        blocks: [
          { id: 'b1', type: 'summary', title: '个人优势', original_text: '原稿', refactored_text: '修改版', change_rationale: '测试' },
        ],
      }),
    });
    assert.strictEqual(saveRes.status, 200);
    const saveData = await saveRes.json();
    assert.strictEqual(saveData.success, true);

    // 8.4 验证已保存定稿列表
    const savedListRes = await fetch(`${BASE_URL}/api/sessions?only_saved=1`);
    const savedListData = await savedListRes.json();
    assert.strictEqual(savedListData.success, true);
    const found = savedListData.sessions.find((s: any) => s.id === testSessionId);
    assert(found, '定稿列表中应包含刚保存的会话');
    assert.strictEqual(found.version_name, '自动化测试_V1定稿');

    // 8.5 清理测试会话
    const delRes = await fetch(`${BASE_URL}/api/sessions/${testSessionId}`, { method: 'DELETE' });
    assert.strictEqual(delRes.status, 200);
  });

  // 9. 多模块合并接口参数校验与防呆拦截
  await runTestCase('9. POST /api/resume/merge-blocks 参数校验与防呆拦截', async () => {
    // 9.1 少于 2 个模块拦截
    const resLess = await fetch(`${BASE_URL}/api/resume/merge-blocks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        blocks: [{ id: '1', title: '单模块' }],
        provider_config: { apiKey: 'test' },
      }),
    });
    assert.strictEqual(resLess.status, 400);
    const dataLess = await resLess.json();
    assert(dataLess.message.includes('至少选择 2 个'), '少于2个模块应提示拦截');

    // 9.2 未配置 Key 拦截
    const resNoKey = await fetch(`${BASE_URL}/api/resume/merge-blocks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        blocks: [
          { id: '1', title: '旧模块1', refactored_text: '负责微服务改造' },
          { id: '2', title: '旧模块2', refactored_text: '负责系统重构与分库分表' },
        ],
        provider_config: { apiKey: '' },
      }),
    });
    assert.strictEqual(resNoKey.status, 400);
    const dataNoKey = await resNoKey.json();
    assert.strictEqual(dataNoKey.error_code, 'API_KEY_MISSING');
  });

  console.log(`\n🎉 后端 API 自动化集成测试全部通过: ${passedCount} / ${totalCount}！\n`);
}

main().catch((e) => {
  console.error('\n❌ 测试执行失败:', e);
  process.exit(1);
});
