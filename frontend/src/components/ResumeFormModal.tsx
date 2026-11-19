import React, { useState } from 'react';
import { X, Sparkles, Plus, Trash2, CheckCircle2, User, Briefcase, GraduationCap, Code2, FolderGit2 } from 'lucide-react';
import confetti from 'canvas-confetti';

interface ResumeFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  onApplyResumeText: (text: string) => void;
}

interface WorkExp {
  company: string;
  role: string;
  duration: string;
  description: string;
}

interface ProjectExp {
  name: string;
  role: string;
  description: string;
}

export const ResumeFormModal: React.FC<ResumeFormModalProps> = ({
  isOpen,
  onClose,
  onApplyResumeText,
}) => {
  // 基本信息
  const [name, setName] = useState('求职者');
  const [jobTitle, setJobTitle] = useState('');
  const [experienceYears, setExperienceYears] = useState('3年');
  const [educationLevel, setEducationLevel] = useState('本科');
  const [city, setCity] = useState('全国 / 远程');

  // 专业技能
  const [skills, setSkills] = useState('');

  // 工作经历列表
  const [workList, setWorkList] = useState<WorkExp[]>([
    { company: '', role: '', duration: '', description: '' },
  ]);

  // 项目经历列表
  const [projectList, setProjectList] = useState<ProjectExp[]>([
    { name: '', role: '', description: '' },
  ]);

  // 教育背景
  const [school, setSchool] = useState('');
  const [major, setMajor] = useState('');
  const [eduDuration, setEduDuration] = useState('');

  if (!isOpen) return null;

  // 快捷填入参考样例
  const handleFillSample = () => {
    setName('张先生 (化名)');
    setJobTitle('Web前端开发工程师');
    setExperienceYears('3年经验');
    setEducationLevel('本科');
    setCity('杭州 / 远程');
    setSkills('1. 熟练掌握 Vue3、TypeScript、Vite、Pinia 全家桶开发；\n2. 具备中大型 B 端后台管理系统及移动端 H5 架构设计能力；\n3. 熟悉 HTTP/HTTPS 网络协议、前端性能优化与工程化构建；\n4. 熟练使用 Git 进行多分支协同开发，具备良好的代码规范意识。');

    setWorkList([
      {
        company: '某知名互联网科技公司',
        role: '前端核心开发',
        duration: '2022.07 - 2024.10',
        description: '1. 负责公司核心商业化运营平台及商家中台的前端业务开发；\n2. 主导通用表单与表格组件库沉淀，提高团队日常业务交付效率 30%；\n3. 参与老旧项目 Vue2 向 Vue3 + TS 的技术栈渐进式平滑迁移。',
      },
      {
        company: '某数字创新软件工作室',
        role: '初级前端工程师',
        duration: '2021.07 - 2022.06',
        description: '1. 协助完成客户定制化多端 H5 营销活动页与小程序的切图和联调；\n2. 修复日常测试提出的兼容性 Bug，维护线上系统的稳定运行。',
      },
    ]);

    setProjectList([
      {
        name: '企业级智能协同工单管理系统',
        role: '前端核心负责人',
        description: '面向千人团队的内部工单流转平台，采用 Vue3 + TypeScript + Ant Design Vue 架构，实现了复杂动态表单配置、审批流可视化引擎与大文件分片断点续传。',
      },
    ]);

    setSchool('浙江工业大学');
    setMajor('软件工程');
    setEduDuration('2017 - 2021');
  };

  // 添加工作经历
  const handleAddWork = () => {
    setWorkList([...workList, { company: '', role: '', duration: '', description: '' }]);
  };

  // 删除工作经历
  const handleRemoveWork = (index: number) => {
    setWorkList(workList.filter((_, idx) => idx !== index));
  };

  // 更新工作经历
  const handleUpdateWork = (index: number, field: keyof WorkExp, val: string) => {
    const updated = [...workList];
    updated[index][field] = val;
    setWorkList(updated);
  };

  // 添加项目
  const handleAddProject = () => {
    setProjectList([...projectList, { name: '', role: '', description: '' }]);
  };

  // 删除项目
  const handleRemoveProject = (index: number) => {
    setProjectList(projectList.filter((_, idx) => idx !== index));
  };

  // 更新项目
  const handleUpdateProject = (index: number, field: keyof ProjectExp, val: string) => {
    const updated = [...projectList];
    updated[index][field] = val;
    setProjectList(updated);
  };

  // 生成标准化 Markdown 简历
  const handleGenerate = () => {
    const lines: string[] = [];

    // 抬头
    lines.push(`# ${name || '个人求职简历'}`);
    const metaParts = [
      jobTitle ? `求职意向：${jobTitle}` : '',
      experienceYears ? `经验：${experienceYears}` : '',
      educationLevel ? `学历：${educationLevel}` : '',
      city ? `期望城市：${city}` : '',
    ].filter(Boolean);
    if (metaParts.length > 0) {
      lines.push(metaParts.join(' | '));
      lines.push('');
    }

    // 技能专长
    if (skills.trim()) {
      lines.push('## 核心技能与专业专长');
      lines.push(skills.trim());
      lines.push('');
    }

    // 工作经历
    const validWorks = workList.filter(w => w.company.trim() || w.role.trim());
    if (validWorks.length > 0) {
      lines.push('## 工作经历');
      validWorks.forEach(w => {
        lines.push(`### ${w.company || '公司'} · ${w.role || '职位'} ${w.duration ? `(${w.duration})` : ''}`);
        if (w.description.trim()) {
          lines.push(w.description.trim());
        }
        lines.push('');
      });
    }

    // 项目经历
    const validProjects = projectList.filter(p => p.name.trim() || p.description.trim());
    if (validProjects.length > 0) {
      lines.push('## 项目经历');
      validProjects.forEach(p => {
        lines.push(`### ${p.name || '核心项目'} ${p.role ? `· ${p.role}` : ''}`);
        if (p.description.trim()) {
          lines.push(p.description.trim());
        }
        lines.push('');
      });
    }

    // 教育背景
    if (school.trim()) {
      lines.push('## 教育背景');
      lines.push(`### ${school} · ${major || '专业'} · ${educationLevel || '学历'} ${eduDuration ? `(${eduDuration})` : ''}`);
      lines.push('');
    }

    const finalMarkdown = lines.join('\n').trim();

    if (!finalMarkdown || finalMarkdown.length < 20) {
      alert('请至少填写职位名称、简单的工作经历或技能，以便生成有效底稿');
      return;
    }

    onApplyResumeText(finalMarkdown);
    confetti({ particleCount: 50, spread: 60, origin: { y: 0.6 } });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/50 backdrop-blur-sm animate-in fade-in">
      <div className="bg-white rounded-2xl max-w-3xl w-full shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh]">
        {/* 标题栏 */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50/50 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-sm sm:text-base">零基础简历极速向导</h3>
              <p className="text-[11px] text-slate-500">仅需简单填入关键背景，自动生成标准化底稿并交由 AI 深度重构</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleFillSample}
              className="px-2.5 py-1 text-xs font-semibold text-indigo-600 bg-indigo-50 hover:bg-indigo-100/80 rounded-lg border border-indigo-200/80 flex items-center gap-1 transition-colors"
              title="一键载入样例数据，省去打字烦恼"
            >
              <span>🪄 填入参考示例</span>
            </button>
            <button
              onClick={onClose}
              className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* 表单内容区 */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1 text-slate-800 text-xs">
          {/* 1. 基本信息 */}
          <div className="space-y-3">
            <div className="flex items-center gap-1.5 font-bold text-sm text-slate-900 pb-1 border-b border-slate-100">
              <User className="w-4 h-4 text-indigo-600" />
              <span>基本信息</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">姓名 / 称呼</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="如：张同学"
                  className="w-full text-xs px-3 py-2 rounded-lg border border-slate-200 focus:outline-none focus:border-indigo-600"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  目标求职岗位 <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={jobTitle}
                  onChange={(e) => setJobTitle(e.target.value)}
                  placeholder="如：前端开发工程师 / 产品经理"
                  className="w-full text-xs px-3 py-2 rounded-lg border border-slate-200 focus:outline-none focus:border-indigo-600 font-medium text-slate-900"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">工作年限</label>
                <select
                  value={experienceYears}
                  onChange={(e) => setExperienceYears(e.target.value)}
                  className="w-full text-xs px-3 py-2 rounded-lg border border-slate-200 focus:outline-none focus:border-indigo-600 bg-white"
                >
                  <option value="应届毕业生">应届毕业生 / 在校生</option>
                  <option value="1年以内">1年以内</option>
                  <option value="1-3年">1-3年</option>
                  <option value="3-5年">3-5年</option>
                  <option value="5-10年">5-10年</option>
                  <option value="10年以上">10年以上</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">最高学历</label>
                <select
                  value={educationLevel}
                  onChange={(e) => setEducationLevel(e.target.value)}
                  className="w-full text-xs px-3 py-2 rounded-lg border border-slate-200 focus:outline-none focus:border-indigo-600 bg-white"
                >
                  <option value="本科">本科</option>
                  <option value="大专">大专</option>
                  <option value="硕士研究生">硕士研究生</option>
                  <option value="博士研究生">博士研究生</option>
                  <option value="高中及其他">高中及其他</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">意向工作地点</label>
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="如：北京 / 上海 / 远程"
                  className="w-full text-xs px-3 py-2 rounded-lg border border-slate-200 focus:outline-none focus:border-indigo-600"
                />
              </div>
            </div>
          </div>

          {/* 2. 核心技能与掌握工具 */}
          <div className="space-y-3">
            <div className="flex items-center gap-1.5 font-bold text-sm text-slate-900 pb-1 border-b border-slate-100">
              <Code2 className="w-4 h-4 text-indigo-600" />
              <span>专业技能与擅长工具</span>
            </div>

            <div>
              <textarea
                rows={3}
                value={skills}
                onChange={(e) => setSkills(e.target.value)}
                placeholder="简要列举您掌握的专业技能、框架、软件或工具（支持按条换行填写，后续 AI 会结合目标岗位进行深度润色强化）..."
                className="w-full text-xs p-3 rounded-xl border border-slate-200 focus:outline-none focus:border-indigo-600 resize-none font-sans leading-relaxed"
              />
            </div>
          </div>

          {/* 3. 工作经历 (支持动态添加) */}
          <div className="space-y-3">
            <div className="flex items-center justify-between pb-1 border-b border-slate-100">
              <div className="flex items-center gap-1.5 font-bold text-sm text-slate-900">
                <Briefcase className="w-4 h-4 text-indigo-600" />
                <span>工作 / 实习经历</span>
              </div>
              <button
                type="button"
                onClick={handleAddWork}
                className="text-xs text-indigo-600 hover:text-indigo-700 font-semibold flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>增加一段经历</span>
              </button>
            </div>

            <div className="space-y-3">
              {workList.map((work, idx) => (
                <div key={idx} className="p-3.5 bg-slate-50/70 border border-slate-200/80 rounded-xl space-y-2.5 relative group">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-xs text-slate-700">经历 0{idx + 1}</span>
                    {workList.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveWork(idx)}
                        className="text-slate-400 hover:text-rose-600 p-1"
                        title="删除该段经历"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <input
                      type="text"
                      value={work.company}
                      onChange={(e) => handleUpdateWork(idx, 'company', e.target.value)}
                      placeholder="公司名称 (如：某某科技公司)"
                      className="text-xs px-3 py-1.5 rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-indigo-600"
                    />
                    <input
                      type="text"
                      value={work.role}
                      onChange={(e) => handleUpdateWork(idx, 'role', e.target.value)}
                      placeholder="职位名称 (如：前端开发)"
                      className="text-xs px-3 py-1.5 rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-indigo-600"
                    />
                    <input
                      type="text"
                      value={work.duration}
                      onChange={(e) => handleUpdateWork(idx, 'duration', e.target.value)}
                      placeholder="起止时间 (如：2023.06 - 至今)"
                      className="text-xs px-3 py-1.5 rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-indigo-600"
                    />
                  </div>

                  <textarea
                    rows={2}
                    value={work.description}
                    onChange={(e) => handleUpdateWork(idx, 'description', e.target.value)}
                    placeholder="简述您在工作中的主要职责、负责的业务或所做的事情（简单写 1-3 句即可，后续 STAR 重构会自动量化强化）..."
                    className="w-full text-xs p-2.5 rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-indigo-600 resize-none font-sans"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* 4. 项目经历 */}
          <div className="space-y-3">
            <div className="flex items-center justify-between pb-1 border-b border-slate-100">
              <div className="flex items-center gap-1.5 font-bold text-sm text-slate-900">
                <FolderGit2 className="w-4 h-4 text-indigo-600" />
                <span>重点项目经历 (可选)</span>
              </div>
              <button
                type="button"
                onClick={handleAddProject}
                className="text-xs text-indigo-600 hover:text-indigo-700 font-semibold flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>增加一个项目</span>
              </button>
            </div>

            <div className="space-y-3">
              {projectList.map((proj, idx) => (
                <div key={idx} className="p-3.5 bg-slate-50/70 border border-slate-200/80 rounded-xl space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-xs text-slate-700">项目 0{idx + 1}</span>
                    {projectList.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveProject(idx)}
                        className="text-slate-400 hover:text-rose-600 p-1"
                        title="删除该项目"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input
                      type="text"
                      value={proj.name}
                      onChange={(e) => handleUpdateProject(idx, 'name', e.target.value)}
                      placeholder="项目名称 (如：企业工单管理平台)"
                      className="text-xs px-3 py-1.5 rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-indigo-600"
                    />
                    <input
                      type="text"
                      value={proj.role}
                      onChange={(e) => handleUpdateProject(idx, 'role', e.target.value)}
                      placeholder="担任角色 (如：核心前端开发 / 独立负责)"
                      className="text-xs px-3 py-1.5 rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-indigo-600"
                    />
                  </div>

                  <textarea
                    rows={2}
                    value={proj.description}
                    onChange={(e) => handleUpdateProject(idx, 'description', e.target.value)}
                    placeholder="简要描述项目背景、您负责的模块及主要技术亮点..."
                    className="w-full text-xs p-2.5 rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-indigo-600 resize-none font-sans"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* 5. 教育背景 */}
          <div className="space-y-3">
            <div className="flex items-center gap-1.5 font-bold text-sm text-slate-900 pb-1 border-b border-slate-100">
              <GraduationCap className="w-4 h-4 text-indigo-600" />
              <span>教育背景</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                type="text"
                value={school}
                onChange={(e) => setSchool(e.target.value)}
                placeholder="学校名称 (如：浙江工业大学)"
                className="text-xs px-3 py-2 rounded-lg border border-slate-200 focus:outline-none focus:border-indigo-600"
              />
              <input
                type="text"
                value={major}
                onChange={(e) => setMajor(e.target.value)}
                placeholder="专业名称 (如：软件工程)"
                className="text-xs px-3 py-2 rounded-lg border border-slate-200 focus:outline-none focus:border-indigo-600"
              />
              <input
                type="text"
                value={eduDuration}
                onChange={(e) => setEduDuration(e.target.value)}
                placeholder="毕业年份 / 就读时间 (如：2019 - 2023)"
                className="text-xs px-3 py-2 rounded-lg border border-slate-200 focus:outline-none focus:border-indigo-600"
              />
            </div>
          </div>
        </div>

        {/* 底部操作条 */}
        <div className="flex items-center justify-between px-6 py-4 bg-slate-50 border-t border-slate-100 shrink-0">
          <div className="text-[11px] text-slate-500">
            生成后可在底稿编辑框中随时微调，再点击「开始靶向体检」
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800 rounded-lg hover:bg-slate-200/60 transition-colors"
            >
              取消
            </button>
            <button
              type="button"
              onClick={handleGenerate}
              className="px-5 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-sm shadow-indigo-100 flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>生成简历底稿并填入</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
