import assert from 'assert';
import { sanitizeResumeBlockText } from '../../backend/src/services/outputSanitizer';

console.log('====================================================');
console.log('🧪 单元测试 1: outputSanitizer 护栏与关键词保护测试');
console.log('====================================================');

let passedCount = 0;
let totalCount = 0;

function runTest(desc: string, fn: () => void) {
  totalCount++;
  try {
    fn();
    console.log(`  ✅ [PASS] ${desc}`);
    passedCount++;
  } catch (err: any) {
    console.error(`  ❌ [FAIL] ${desc}: ${err.message}`);
    throw err;
  }
}

// 1. 消除英文大写 S/T/A/R 机械标签
runTest('应彻底清除行首 - S: / - T: / - A: / - R: 标签', () => {
  const input = `- S (背景): 负责高并发下单平台重构\n- T: 降低系统 RT 至 50ms\n- A (行动): 采用分布式缓存与异步化削峰\n- R (结果): 吞吐量提升 300%`;
  const result = sanitizeResumeBlockText(input);
  assert(!result.includes('- S'), '不应包含 - S');
  assert(!result.includes('- T'), '不应包含 - T');
  assert(!result.includes('- A'), '不应包含 - A');
  assert(!result.includes('- R'), '不应包含 - R');
  assert(result.includes('负责高并发下单平台重构'), '正文应完整保留');
  assert(result.includes('吞吐量提升 300%'), '正文应完整保留');
});

// 2. 消除中文方括号【背景】【任务】【行动】【结果】
runTest('应彻底清除【背景】/【行动】/【结果】等中文标签', () => {
  const input = `【背景】针对海外社媒用户留存低难点\n【行动】主导构建矩阵式自动化投放工具\n【结果】30天留存率提升18%`;
  const result = sanitizeResumeBlockText(input);
  assert(!result.includes('【背景】'), '不应包含【背景】');
  assert(!result.includes('【行动】'), '不应包含【行动】');
  assert(!result.includes('【结果】'), '不应包含【结果】');
  assert(result.includes('针对海外社媒用户留存低难点'), '保留正文内容');
});

// 3. 严格保护真实专业名词与技术栈（防误伤）
runTest('严格保护包含 STAR 字母的真实技术名词（RESTful, Rust, StarRocks 等）', () => {
  const input = `- 设计并实现基于 RESTful 规范的微服务网关，对接 Rust 编写的高性能计算内核。\n- 采用 StarRocks 作为实时数仓引擎，统一多维报表分析。\n- 主导实施 Star Schema 星型模型建模，优化底层数据流。`;
  const result = sanitizeResumeBlockText(input);
  assert(result.includes('RESTful'), '必须保留 RESTful');
  assert(result.includes('Rust'), '必须保留 Rust');
  assert(result.includes('StarRocks'), '必须保留 StarRocks');
  assert(result.includes('Star Schema'), '必须保留 Star Schema');
});

// 4. 清理双冒号或连续重复标点
runTest('清除双冒号或多余的残留前缀冒号', () => {
  const input = `项目描述：：针对核心资产安全管理\n责任描述: 1. 负责前端大屏架构`;
  const result = sanitizeResumeBlockText(input);
  assert(!result.includes('：：'), '不应包含双中文冒号');
  assert(result.includes('项目描述：'), '应保留规范的单冒号');
});

console.log(`\n🎉 单元测试执行完毕：${passedCount} / ${totalCount} 全部通过！\n`);
