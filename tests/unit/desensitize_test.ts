import assert from 'assert';
import { desensitizeResume, desensitizeResumeBlocks } from '../../frontend/src/lib/desensitize';
import { ResumeBlock } from '../../frontend/src/types';

console.log('====================================================');
console.log('🧪 单元测试 2: desensitize 隐私脱敏精准性与防误伤测试');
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

test('应精准脱敏姓名、手机号、邮箱、微信号与身份证号', () => {
  const raw = [
    '李雷',
    '求职意向：测试工程师 | 工作年限：3年半 | 学历：本科 | 电话：13800138000 | 邮箱：lilei@example.com | 微信：wx_lilei88',
    '身份证：110101199501011234',
  ].join('\n');

  const out = desensitizeResume(raw);
  assert(out.includes('[姓名脱敏]'), '应脱敏首行真实姓名');
  assert(!out.includes('李雷'), '不应残留真实姓名');
  assert(out.includes('[电话脱敏]') && !out.includes('13800138000'), '应脱敏手机号');
  assert(out.includes('[邮箱脱敏]') && !out.includes('lilei@example.com'), '应脱敏邮箱');
  assert(out.includes('[微信脱敏]') && !out.includes('wx_lilei88'), '应脱敏微信号');
  assert(out.includes('[身份证脱敏]') && !out.includes('110101199501011234'), '应脱敏身份证号');
});

test('绝不能将学校名称误脱敏为 [姓名脱敏]', () => {
  const schools = [
    '清华大学 | 软件工程 | 本科 | 2018 - 2022',
    '四川大学 | 计算机科学与技术 | 本科 | 2017 - 2021',
    '北京大学 | 金融学 | 硕士 | 2019 - 2022',
    '浙江大学 | 自动化 | 本科 | 2016 - 2020',
  ];

  for (const s of schools) {
    const outFull = desensitizeResume(s);
    const outNoHeader = desensitizeResume(s, { includeHeaderName: false });
    assert(!outFull.includes('[姓名脱敏]'), `全文脱敏误伤学校: ${s} -> ${outFull}`);
    assert(!outNoHeader.includes('[姓名脱敏]'), `非首块脱敏误伤学校: ${s} -> ${outNoHeader}`);
    assert.strictEqual(outFull, s, `学校信息应保持原样: ${s}`);
  }
});

test('绝不能将公司名称、技术名词或普通时间戳误脱敏', () => {
  const raw = [
    '字节跳动 | 测试开发 | 2022.07 - 至今',
    '- 负责微信 SDK 与微信 OpenID 鉴权链路自动化测试，排查订单号 173294812345689 异常。',
  ].join('\n');

  const out = desensitizeResume(raw, { includeHeaderName: false });
  assert(out.includes('字节跳动'), '公司名不应被误脱敏');
  assert(out.includes('微信 SDK'), '技术名词「微信 SDK」不应被误脱敏');
  assert(out.includes('173294812345689'), '非 11 位长数字不应被误脱敏为手机号');
});

test('desensitizeResumeBlocks 仅脱敏首块基本信息姓名，完整保留教育与工作块', () => {
  const blocks: ResumeBlock[] = [
    {
      id: 'b1',
      type: 'summary',
      title: '基本信息',
      original_text: '张三\n求职意向：测试岗位 | 工作年限：3年 | 电话：13912345678',
      refactored_text: '张三\n求职意向：测试岗位 | 工作年限：3年 | 电话：13912345678',
      change_rationale: '',
      status: 'accepted',
    },
    {
      id: 'b2',
      type: 'education',
      title: '教育背景',
      original_text: '四川大学 | 软件工程 | 本科 | 2018 - 2022',
      refactored_text: '四川大学 | 软件工程 | 本科 | 2018 - 2022',
      change_rationale: '',
      status: 'accepted',
    },
    {
      id: 'b3',
      type: 'work',
      title: '工作经历：字节跳动',
      original_text: '字节跳动 | 测试工程师 | 2022.07 - 至今\n- 负责核心质量保障',
      refactored_text: '字节跳动 | 测试工程师 | 2022.07 - 至今\n- 负责核心质量保障',
      change_rationale: '',
      status: 'accepted',
    },
  ];

  const out = desensitizeResumeBlocks(blocks);
  assert(out[0].refactored_text.includes('[姓名脱敏]'), '基本信息块姓名应脱敏');
  assert(out[0].refactored_text.includes('[电话脱敏]'), '基本信息块电话应脱敏');
  assert.strictEqual(out[1].refactored_text, '四川大学 | 软件工程 | 本科 | 2018 - 2022', '教育背景块学校名绝不能被脱敏');
  assert(out[2].refactored_text.includes('字节跳动'), '工作经历块公司名绝不能被脱敏');
});

console.log(`\n🎉 脱敏单元测试执行完毕：${passed} / ${total} 全部通过！\n`);
if (passed !== total) process.exit(1);
