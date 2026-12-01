import React, { useState, useMemo, useEffect } from 'react';
import {
  X,
  Sparkles,
  Plus,
  Trash2,
  CheckCircle2,
  User,
  Briefcase,
  GraduationCap,
  Code2,
  FolderGit2,
  Palette,
  Eye,
  FileEdit,
  RotateCcw,
  Award,
  ArrowRight,
  Shield,
  ShieldOff,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { ResumeBlock } from '../types';
import { RESUME_TEMPLATES, ResumeTemplateId } from '../lib/resumeTemplates';
import { desensitizeResumeBlocks } from '../lib/desensitize';
import { StyledResumeSheet } from './StyledResumeSheet';

export interface FormResumePayload {
  text: string;
  blocks: ResumeBlock[];
  templateId: ResumeTemplateId;
  targetTitle: string;
}

interface ResumeFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  onApplyResumeText: (text: string, payload?: FormResumePayload) => void;
  onApplyAndEdit?: (text: string, payload: FormResumePayload) => void;
  templateId?: ResumeTemplateId;
  onTemplateChange?: (id: ResumeTemplateId) => void;
  desensitizeEnabled?: boolean;
  onToggleDesensitize?: (enabled: boolean) => void;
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
  duration: string;
  techStack: string;
  description: string;
}

interface FormDraftState {
  name: string;
  jobTitle: string;
  experienceYears: string;
  educationLevel: string;
  city: string;
  phone: string;
  email: string;
  summary: string;
  skills: string;
  workList: WorkExp[];
  projectList: ProjectExp[];
  school: string;
  major: string;
  eduDuration: string;
}

const EMPTY_DRAFT: FormDraftState = {
  name: '',
  jobTitle: '',
  experienceYears: '',
  educationLevel: '',
  city: '',
  phone: '',
  email: '',
  summary: '',
  skills: '',
  workList: [{ company: '', role: '', duration: '', description: '' }],
  projectList: [{ name: '', role: '', duration: '', techStack: '', description: '' }],
  school: '',
  major: '',
  eduDuration: '',
};

const QUICK_EXPERIENCE_TAGS = ['应届毕业生', '1年', '2年', '3年', '5年'];
const QUICK_EDUCATION_TAGS = ['大专', '本科', '硕士', '博士'];

// 会话内保留上次填写的草稿，方便二次打开继续修改而无需重敲
let cachedDraft: FormDraftState | null = null;

export function clearFormDraftCache(): void {
  cachedDraft = null;
}

function buildResumeOutputs(draft: FormDraftState): {
  cleanText: string;
  blocks: ResumeBlock[];
  targetTitle: string;
} {
  const blocks: ResumeBlock[] = [];
  const textSections: string[] = [];

  const trimmedName = draft.name.trim();
  const trimmedJob = draft.jobTitle.trim();
  const trimmedExp = draft.experienceYears.trim();
  const trimmedEdu = draft.educationLevel.trim();
  const trimmedCity = draft.city.trim();
  const trimmedPhone = draft.phone.trim();
  const trimmedEmail = draft.email.trim();

  const metaParts = [
    trimmedJob ? `求职意向：${trimmedJob}` : '',
    trimmedExp ? `工作年限：${trimmedExp}` : '',
    trimmedEdu ? `学历：${trimmedEdu}` : '',
    trimmedCity ? `意向城市：${trimmedCity}` : '',
    trimmedPhone ? `电话：${trimmedPhone}` : '',
    trimmedEmail ? `邮箱：${trimmedEmail}` : '',
  ].filter(Boolean);

  if (trimmedName || metaParts.length > 0) {
    const headerLines: string[] = [];
    if (trimmedName) headerLines.push(trimmedName);
    if (metaParts.length > 0) headerLines.push(metaParts.join(' | '));
    const headerContent = headerLines.join('\n');

    textSections.push(headerContent);
    blocks.push({
      id: 'form_block_profile',
      type: 'summary',
      title: '基本信息',
      original_text: headerContent,
      refactored_text: headerContent,
      change_rationale: '',
      status: 'accepted',
    });
  }

  if (draft.summary.trim()) {
    const content = draft.summary.trim();
    textSections.push(`个人优势\n${content}`);
    blocks.push({
      id: 'form_block_summary',
      type: 'summary',
      title: '个人优势',
      original_text: content,
      refactored_text: content,
      change_rationale: '',
      status: 'accepted',
    });
  }

  if (draft.skills.trim()) {
    const content = draft.skills.trim();
    textSections.push(`核心技能\n${content}`);
    blocks.push({
      id: 'form_block_skills',
      type: 'skills',
      title: '核心技能',
      original_text: content,
      refactored_text: content,
      change_rationale: '',
      status: 'accepted',
    });
  }

  const validWorks = draft.workList.filter(
    w => w.company.trim() || w.role.trim() || w.description.trim()
  );
  if (validWorks.length > 0) {
    const workEntries: string[] = [];
    validWorks.forEach(w => {
      const headParts = [w.company.trim(), w.role.trim(), w.duration.trim()].filter(Boolean);
      const headLine = headParts.join(' | ');
      const itemLines: string[] = [];
      if (headLine) itemLines.push(headLine);
      if (w.description.trim()) itemLines.push(w.description.trim());
      const content = itemLines.join('\n').trim();
      if (content) workEntries.push(content);
    });
    if (workEntries.length > 0) {
      const combinedWork = workEntries.join('\n\n');
      textSections.push(`工作经历\n${combinedWork}`);
      blocks.push({
        id: 'form_block_work',
        type: 'work',
        title: '工作经历',
        original_text: combinedWork,
        refactored_text: combinedWork,
        change_rationale: '',
        status: 'accepted',
      });
    }
  }

  const validProjects = draft.projectList.filter(
    p => p.name.trim() || p.role.trim() || p.techStack.trim() || p.description.trim()
  );
  if (validProjects.length > 0) {
    const projEntries: string[] = [];
    validProjects.forEach(p => {
      const headParts = [p.name.trim(), p.role.trim(), p.duration.trim()].filter(Boolean);
      const headLine = headParts.join(' | ');
      const itemLines: string[] = [];
      if (headLine) itemLines.push(headLine);
      if (p.techStack.trim()) itemLines.push(`技术栈：${p.techStack.trim()}`);
      if (p.description.trim()) itemLines.push(p.description.trim());
      const content = itemLines.join('\n').trim();
      if (content) projEntries.push(content);
    });
    if (projEntries.length > 0) {
      const combinedProjects = projEntries.join('\n\n');
      textSections.push(`项目经历\n${combinedProjects}`);
      blocks.push({
        id: 'form_block_project',
        type: 'project',
        title: '项目经历',
        original_text: combinedProjects,
        refactored_text: combinedProjects,
        change_rationale: '',
        status: 'accepted',
      });
    }
  }

  const eduParts = [
    draft.school.trim(),
    draft.major.trim(),
    trimmedEdu,
    draft.eduDuration.trim(),
  ].filter(Boolean);
  if (draft.school.trim() || draft.major.trim()) {
    const eduLine = eduParts.join(' | ');
    textSections.push(`教育背景\n${eduLine}`);
    blocks.push({
      id: 'form_block_education',
      type: 'education',
      title: '教育背景',
      original_text: eduLine,
      refactored_text: eduLine,
      change_rationale: '',
      status: 'accepted',
    });
  }

  const targetTitle = trimmedJob || trimmedName || '个人求职简历';

  return {
    cleanText: textSections.join('\n\n').trim(),
    blocks,
    targetTitle,
  };
}

export const ResumeFormModal: React.FC<ResumeFormModalProps> = ({
  isOpen,
  onClose,
  onApplyResumeText,
  onApplyAndEdit,
  templateId: externalTemplateId = 'geek-markdown',
  onTemplateChange,
  desensitizeEnabled = false,
  onToggleDesensitize,
}) => {
  const [draft, setDraft] = useState<FormDraftState>(() => cachedDraft || EMPTY_DRAFT);
  const [localTemplateId, setLocalTemplateId] = useState<ResumeTemplateId>(externalTemplateId);
  const [mobileTab, setMobileTab] = useState<'form' | 'preview'>('form');

  useEffect(() => {
    if (isOpen) {
      setLocalTemplateId(externalTemplateId);
      setDraft(cachedDraft || EMPTY_DRAFT);
    }
  }, [isOpen, externalTemplateId]);

  const updateDraft = (updater: (prev: FormDraftState) => FormDraftState) => {
    setDraft(prev => {
      const next = updater(prev);
      cachedDraft = next;
      return next;
    });
  };

  const handleSelectTemplate = (id: ResumeTemplateId) => {
    setLocalTemplateId(id);
    onTemplateChange?.(id);
  };

  const previewData = useMemo(() => buildResumeOutputs(draft), [draft]);
  const previewDisplayBlocks = useMemo(
    () => (desensitizeEnabled ? desensitizeResumeBlocks(previewData.blocks) : previewData.blocks),
    [previewData.blocks, desensitizeEnabled]
  );

  if (!isOpen) return null;

  // 快捷填入参考样例（真实自然信息，无招聘区间）
  const handleFillSample = () => {
    const sample: FormDraftState = {
      name: '张明',
      jobTitle: 'Web 前端开发工程师',
      experienceYears: '3年',
      educationLevel: '本科',
      city: '杭州',
      phone: '13800138000',
      email: 'zhangming@example.com',
      summary:
        '3年全栈偏前端实战经验，主导过中大型 B 端运营中台与多端 H5 架构落地，注重代码规范与工程化提效。',
      skills:
        '前端核心：熟练掌握 Vue3、React、TypeScript、Vite、Pinia 全家桶开发\n工程与性能：熟悉前端构建优化、组件库沉淀与首屏性能调优\n协同交付：熟练使用 Git 多分支协作与 CI/CD 自动化发布流程',
      workList: [
        {
          company: '某互联网科技有限公司',
          role: '前端核心开发',
          duration: '2022.07 - 至今',
          description:
            '1. 负责公司核心商业化运营平台及商家中台的前端架构设计与核心迭代；\n2. 主导通用表单与表格组件库沉淀，团队日常业务需求交付效率提升 30%；\n3. 推动老旧项目由 Vue2 平滑升级至 Vue3 + TypeScript，核心页面首屏耗时下降 42%。',
        },
        {
          company: '某数字创新软件工作室',
          role: '前端开发工程师',
          duration: '2021.07 - 2022.06',
          description:
            '1. 负责多端 H5 营销活动页与小程序页面的高保真还原及接口联调；\n2. 排查并解决跨端浏览器兼容性问题，保障重点活动零故障平稳运行。',
        },
      ],
      projectList: [
        {
          name: '企业级智能协同工单管理系统',
          role: '前端负责人',
          duration: '2023.03 - 2024.08',
          techStack: 'Vue3, TypeScript, Vite, Pinia, TailwindCSS',
          description:
            '面向千人团队的内部工单流转平台，独立设计动态表单引擎、可视化审批流编排与大文件分片断点续传，日均处理工单 1.2 万+。',
        },
      ],
      school: '浙江工业大学',
      major: '软件工程',
      eduDuration: '2017.09 - 2021.06',
    };
    cachedDraft = sample;
    setDraft(sample);
  };

  const handleClearDraft = () => {
    cachedDraft = EMPTY_DRAFT;
    setDraft(EMPTY_DRAFT);
  };

  const handleAddWork = () => {
    updateDraft(prev => ({
      ...prev,
      workList: [...prev.workList, { company: '', role: '', duration: '', description: '' }],
    }));
  };

  const handleRemoveWork = (index: number) => {
    updateDraft(prev => ({
      ...prev,
      workList: prev.workList.filter((_, idx) => idx !== index),
    }));
  };

  const handleUpdateWork = (index: number, field: keyof WorkExp, val: string) => {
    updateDraft(prev => {
      const updated = prev.workList.map((item, idx) =>
        idx === index ? { ...item, [field]: val } : item
      );
      return { ...prev, workList: updated };
    });
  };

  const handleAddProject = () => {
    updateDraft(prev => ({
      ...prev,
      projectList: [
        ...prev.projectList,
        { name: '', role: '', duration: '', techStack: '', description: '' },
      ],
    }));
  };

  const handleRemoveProject = (index: number) => {
    updateDraft(prev => ({
      ...prev,
      projectList: prev.projectList.filter((_, idx) => idx !== index),
    }));
  };

  const handleUpdateProject = (index: number, field: keyof ProjectExp, val: string) => {
    updateDraft(prev => {
      const updated = prev.projectList.map((item, idx) =>
        idx === index ? { ...item, [field]: val } : item
      );
      return { ...prev, projectList: updated };
    });
  };

  const buildValidatedPayload = (): FormResumePayload | null => {
    const { cleanText, blocks, targetTitle } = previewData;

    if (!cleanText || cleanText.length < 12) {
      alert('请至少填写姓名、目标岗位或一段简单的技能/经历信息，以便生成有效简历');
      return null;
    }

    onTemplateChange?.(localTemplateId);
    return {
      text: cleanText,
      blocks,
      templateId: localTemplateId,
      targetTitle,
    };
  };

  const handleGenerate = () => {
    const payload = buildValidatedPayload();
    if (!payload) return;

    onApplyResumeText(payload.text, payload);
    confetti({ particleCount: 50, spread: 60, origin: { y: 0.6 } });
    onClose();
  };

  const handleGenerateAndEdit = () => {
    const payload = buildValidatedPayload();
    if (!payload) return;

    if (onApplyAndEdit) {
      onApplyAndEdit(payload.text, payload);
    } else {
      onApplyResumeText(payload.text, payload);
    }
    confetti({ particleCount: 50, spread: 60, origin: { y: 0.6 } });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/50 backdrop-blur-sm animate-in fade-in">
      <div className="bg-white rounded-2xl max-w-6xl w-full shadow-2xl border border-slate-200 overflow-hidden flex flex-col h-[92vh]">
        {/* 顶部标题栏 */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-b border-slate-100 bg-slate-50/70 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600 shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-sm sm:text-base">
                简历基础表单向导 · 所见即所得
              </h3>
              <p className="text-[11px] text-slate-500">
                自由填写您的真实背景，右侧实时融入所选简历模板风格排版（纯中文无 Markdown 符号）
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleClearDraft}
              className="px-2.5 py-1 text-xs font-medium text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-lg border border-slate-200 flex items-center gap-1 transition-colors cursor-pointer"
              title="清空已填表单内容"
            >
              <RotateCcw className="w-3 h-3" />
              <span>清空重填</span>
            </button>
            <button
              type="button"
              onClick={handleFillSample}
              className="px-2.5 py-1 text-xs font-semibold text-indigo-600 bg-indigo-50 hover:bg-indigo-100/80 rounded-lg border border-indigo-200/80 flex items-center gap-1 transition-colors cursor-pointer"
              title="一键载入参考样例，快速体验排版效果"
            >
              <span>🪄 填入参考示例</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* 小屏模式切换条 */}
        <div className="lg:hidden flex items-center justify-center gap-2 px-4 py-2 bg-white border-b border-slate-100 shrink-0">
          <button
            type="button"
            onClick={() => setMobileTab('form')}
            className={`flex-1 py-1.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors ${
              mobileTab === 'form'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'bg-slate-100 text-slate-600'
            }`}
          >
            <FileEdit className="w-3.5 h-3.5" />
            <span>填写信息</span>
          </button>
          <button
            type="button"
            onClick={() => setMobileTab('preview')}
            className={`flex-1 py-1.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors ${
              mobileTab === 'preview'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'bg-slate-100 text-slate-600'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>实时风格预览</span>
          </button>
        </div>

        {/* 主体左右双栏：左侧填表，右侧实时风格预览 */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
          {/* 左栏：真实信息填写区 (6 列) */}
          <div
            className={`lg:col-span-6 p-5 overflow-y-auto space-y-5 text-slate-800 text-xs border-r border-slate-100 ${
              mobileTab === 'form' ? 'block' : 'hidden lg:block'
            }`}
          >
            {/* 1. 基本信息 */}
            <div className="space-y-3">
              <div className="flex items-center justify-between pb-1 border-b border-slate-100">
                <div className="flex items-center gap-1.5 font-bold text-sm text-slate-900">
                  <User className="w-4 h-4 text-indigo-600" />
                  <span>基本信息</span>
                </div>
                <span className="text-[11px] text-slate-400">按真实情况填写，留空项不会出现在简历中</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    姓名 / 称呼
                  </label>
                  <input
                    type="text"
                    value={draft.name}
                    onChange={e => updateDraft(p => ({ ...p, name: e.target.value }))}
                    placeholder="请输入您的真实姓名，如：张三"
                    className="w-full text-xs px-3 py-2 rounded-lg border border-slate-200 focus:outline-none focus:border-indigo-600"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    求职意向 / 目标岗位 <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={draft.jobTitle}
                    onChange={e => updateDraft(p => ({ ...p, jobTitle: e.target.value }))}
                    placeholder="如：测试工程师 / 前端开发 / 产品经理"
                    className="w-full text-xs px-3 py-2 rounded-lg border border-slate-200 focus:outline-none focus:border-indigo-600 font-medium text-slate-900"
                  />
                </div>

                {/* 工作年限：自由输入真实年限 + 可选快捷填词 */}
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    真实工作年限
                  </label>
                  <input
                    type="text"
                    value={draft.experienceYears}
                    onChange={e => updateDraft(p => ({ ...p, experienceYears: e.target.value }))}
                    placeholder="如：3年、2年半、应届毕业生"
                    className="w-full text-xs px-3 py-2 rounded-lg border border-slate-200 focus:outline-none focus:border-indigo-600"
                  />
                  <div className="flex flex-wrap items-center gap-1 mt-1.5">
                    {QUICK_EXPERIENCE_TAGS.map(tag => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => updateDraft(p => ({ ...p, experienceYears: tag }))}
                        className={`px-1.5 py-0.5 rounded text-[10px] border transition-colors cursor-pointer ${
                          draft.experienceYears === tag
                            ? 'bg-indigo-50 border-indigo-300 text-indigo-700 font-semibold'
                            : 'bg-slate-50 border-slate-200 text-slate-500 hover:bg-slate-100'
                        }`}
                      >
                        {tag}
                      </button>
                    ))}
                  </div>
                </div>

                {/* 最高学历：自由输入 + 快捷填词 */}
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    最高学历
                  </label>
                  <input
                    type="text"
                    value={draft.educationLevel}
                    onChange={e => updateDraft(p => ({ ...p, educationLevel: e.target.value }))}
                    placeholder="如：本科 / 硕士 / 全日制本科"
                    className="w-full text-xs px-3 py-2 rounded-lg border border-slate-200 focus:outline-none focus:border-indigo-600"
                  />
                  <div className="flex flex-wrap items-center gap-1 mt-1.5">
                    {QUICK_EDUCATION_TAGS.map(tag => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => updateDraft(p => ({ ...p, educationLevel: tag }))}
                        className={`px-1.5 py-0.5 rounded text-[10px] border transition-colors cursor-pointer ${
                          draft.educationLevel === tag
                            ? 'bg-indigo-50 border-indigo-300 text-indigo-700 font-semibold'
                            : 'bg-slate-50 border-slate-200 text-slate-500 hover:bg-slate-100'
                        }`}
                      >
                        {tag}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    意向城市
                  </label>
                  <input
                    type="text"
                    value={draft.city}
                    onChange={e => updateDraft(p => ({ ...p, city: e.target.value }))}
                    placeholder="如：成都 / 上海 / 远程"
                    className="w-full text-xs px-3 py-2 rounded-lg border border-slate-200 focus:outline-none focus:border-indigo-600"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      电话（选填）
                    </label>
                    <input
                      type="text"
                      value={draft.phone}
                      onChange={e => updateDraft(p => ({ ...p, phone: e.target.value }))}
                      placeholder="138..."
                      className="w-full text-xs px-2.5 py-2 rounded-lg border border-slate-200 focus:outline-none focus:border-indigo-600"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      邮箱（选填）
                    </label>
                    <input
                      type="text"
                      value={draft.email}
                      onChange={e => updateDraft(p => ({ ...p, email: e.target.value }))}
                      placeholder="name@..."
                      className="w-full text-xs px-2.5 py-2 rounded-lg border border-slate-200 focus:outline-none focus:border-indigo-600"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* 2. 个人优势（选填） */}
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 font-bold text-sm text-slate-900 pb-1 border-b border-slate-100">
                <Award className="w-4 h-4 text-indigo-600" />
                <span>个人优势 / 简介（选填）</span>
              </div>
              <textarea
                rows={2}
                value={draft.summary}
                onChange={e => updateDraft(p => ({ ...p, summary: e.target.value }))}
                placeholder="用 1~2 句话概括您的核心经验与个人亮点..."
                className="w-full text-xs p-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-indigo-600 resize-none font-sans leading-relaxed"
              />
            </div>

            {/* 3. 专业技能 */}
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 font-bold text-sm text-slate-900 pb-1 border-b border-slate-100">
                <Code2 className="w-4 h-4 text-indigo-600" />
                <span>核心技能与擅长工具</span>
              </div>
              <textarea
                rows={3}
                value={draft.skills}
                onChange={e => updateDraft(p => ({ ...p, skills: e.target.value }))}
                placeholder="每行一条列出您掌握的技能、框架或工具，系统将自动为您分类对齐排版..."
                className="w-full text-xs p-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-indigo-600 resize-none font-sans leading-relaxed"
              />
            </div>

            {/* 4. 工作 / 实习经历 */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between pb-1 border-b border-slate-100">
                <div className="flex items-center gap-1.5 font-bold text-sm text-slate-900">
                  <Briefcase className="w-4 h-4 text-indigo-600" />
                  <span>工作 / 实习经历</span>
                </div>
                <button
                  type="button"
                  onClick={handleAddWork}
                  className="text-xs text-indigo-600 hover:text-indigo-700 font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>增加一段经历</span>
                </button>
              </div>

              <div className="space-y-2.5">
                {draft.workList.map((work, idx) => (
                  <div
                    key={idx}
                    className="p-3 bg-slate-50/70 border border-slate-200/80 rounded-xl space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-xs text-slate-700">经历 0{idx + 1}</span>
                      {draft.workList.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveWork(idx)}
                          className="text-slate-400 hover:text-rose-600 p-1 cursor-pointer"
                          title="删除该段经历"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <input
                        type="text"
                        value={work.company}
                        onChange={e => handleUpdateWork(idx, 'company', e.target.value)}
                        placeholder="公司名称"
                        className="text-xs px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-indigo-600"
                      />
                      <input
                        type="text"
                        value={work.role}
                        onChange={e => handleUpdateWork(idx, 'role', e.target.value)}
                        placeholder="担任职位"
                        className="text-xs px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-indigo-600"
                      />
                      <input
                        type="text"
                        value={work.duration}
                        onChange={e => handleUpdateWork(idx, 'duration', e.target.value)}
                        placeholder="起止时间，如 2022.07 - 至今"
                        className="text-xs px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-indigo-600"
                      />
                    </div>

                    <textarea
                      rows={2}
                      value={work.description}
                      onChange={e => handleUpdateWork(idx, 'description', e.target.value)}
                      placeholder="简述主要职责与代表成果（每条换行填写）..."
                      className="w-full text-xs p-2.5 rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-indigo-600 resize-none font-sans"
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* 5. 重点项目经历 */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between pb-1 border-b border-slate-100">
                <div className="flex items-center gap-1.5 font-bold text-sm text-slate-900">
                  <FolderGit2 className="w-4 h-4 text-indigo-600" />
                  <span>项目经历（选填）</span>
                </div>
                <button
                  type="button"
                  onClick={handleAddProject}
                  className="text-xs text-indigo-600 hover:text-indigo-700 font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>增加一个项目</span>
                </button>
              </div>

              <div className="space-y-2.5">
                {draft.projectList.map((proj, idx) => (
                  <div
                    key={idx}
                    className="p-3 bg-slate-50/70 border border-slate-200/80 rounded-xl space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-xs text-slate-700">项目 0{idx + 1}</span>
                      {draft.projectList.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveProject(idx)}
                          className="text-slate-400 hover:text-rose-600 p-1 cursor-pointer"
                          title="删除该项目"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <input
                        type="text"
                        value={proj.name}
                        onChange={e => handleUpdateProject(idx, 'name', e.target.value)}
                        placeholder="项目名称"
                        className="text-xs px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-indigo-600"
                      />
                      <input
                        type="text"
                        value={proj.role}
                        onChange={e => handleUpdateProject(idx, 'role', e.target.value)}
                        placeholder="担任角色"
                        className="text-xs px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-indigo-600"
                      />
                      <input
                        type="text"
                        value={proj.duration}
                        onChange={e => handleUpdateProject(idx, 'duration', e.target.value)}
                        placeholder="项目时间（选填）"
                        className="text-xs px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-indigo-600"
                      />
                    </div>

                    <input
                      type="text"
                      value={proj.techStack}
                      onChange={e => handleUpdateProject(idx, 'techStack', e.target.value)}
                      placeholder="涉及技术栈 / 工具（选填，逗号分隔，如：Python, Pytest, Jenkins）"
                      className="w-full text-xs px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-indigo-600"
                    />

                    <textarea
                      rows={2}
                      value={proj.description}
                      onChange={e => handleUpdateProject(idx, 'description', e.target.value)}
                      placeholder="简述项目背景、负责模块与产出成果..."
                      className="w-full text-xs p-2.5 rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-indigo-600 resize-none font-sans"
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* 6. 教育背景 */}
            <div className="space-y-2.5">
              <div className="flex items-center gap-1.5 font-bold text-sm text-slate-900 pb-1 border-b border-slate-100">
                <GraduationCap className="w-4 h-4 text-indigo-600" />
                <span>教育背景</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  value={draft.school}
                  onChange={e => updateDraft(p => ({ ...p, school: e.target.value }))}
                  placeholder="学校名称"
                  className="text-xs px-2.5 py-2 rounded-lg border border-slate-200 focus:outline-none focus:border-indigo-600"
                />
                <input
                  type="text"
                  value={draft.major}
                  onChange={e => updateDraft(p => ({ ...p, major: e.target.value }))}
                  placeholder="专业名称"
                  className="text-xs px-2.5 py-2 rounded-lg border border-slate-200 focus:outline-none focus:border-indigo-600"
                />
                <input
                  type="text"
                  value={draft.eduDuration}
                  onChange={e => updateDraft(p => ({ ...p, eduDuration: e.target.value }))}
                  placeholder="就读时间，如 2018 - 2022"
                  className="text-xs px-2.5 py-2 rounded-lg border border-slate-200 focus:outline-none focus:border-indigo-600"
                />
              </div>
            </div>
          </div>

          {/* 右栏：实时融入简历风格预览区 (6 列) */}
          <div
            className={`lg:col-span-6 flex flex-col bg-slate-100/80 overflow-hidden ${
              mobileTab === 'preview' ? 'flex' : 'hidden lg:flex'
            }`}
          >
            {/* 风格选择器工具条 */}
            <div className="px-4 py-2.5 bg-white border-b border-slate-200/80 shrink-0 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <Palette className="w-3.5 h-3.5 text-indigo-600" />
                  <span>选择简历排版风格（将同步应用到全流程）</span>
                </span>
                {onToggleDesensitize ? (
                  <button
                    type="button"
                    data-testid="modal-desensitize-toggle"
                    onClick={() => onToggleDesensitize(!desensitizeEnabled)}
                    className={`px-2 py-0.5 rounded-md text-[11px] font-semibold border flex items-center gap-1 transition-colors cursor-pointer shrink-0 ${
                      desensitizeEnabled
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100/80'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    }`}
                    title="实时切换预览脱敏状态"
                  >
                    {desensitizeEnabled ? (
                      <Shield className="w-3 h-3 text-emerald-600" />
                    ) : (
                      <ShieldOff className="w-3 h-3 text-slate-400" />
                    )}
                    <span>{desensitizeEnabled ? '脱敏预览中' : '显示真实信息'}</span>
                  </button>
                ) : (
                  <span className="text-[11px] text-slate-400">实时渲染</span>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {RESUME_TEMPLATES.map(tpl => {
                  const active = localTemplateId === tpl.id;
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => handleSelectTemplate(tpl.id)}
                      className={`px-2 py-1.5 rounded-lg text-left border transition-all cursor-pointer ${
                        active
                          ? 'border-indigo-600 bg-indigo-50 text-indigo-800 shadow-2xs'
                          : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                      }`}
                    >
                      <div className="text-[11px] font-bold truncate" title={tpl.name}>
                        {tpl.shortName}
                      </div>
                      <div className="text-[10px] text-slate-400 truncate mt-0.5">{tpl.badge}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 真实简历样式画布 */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-5">
              <StyledResumeSheet
                blocks={previewDisplayBlocks}
                templateId={localTemplateId}
                targetTitle={previewData.targetTitle}
                compact={true}
              />
            </div>
          </div>
        </div>

        {/* 底部操作条 */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 bg-slate-50 border-t border-slate-100 shrink-0">
          <div className="text-[11px] text-slate-500 hidden md:block">
            填写完成后可直接进入「简历修改」分模块精修与导出，也可仅填入底稿配合岗位 JD 匹配
          </div>

          <div className="flex items-center gap-2 ml-auto flex-wrap justify-end">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800 rounded-lg hover:bg-slate-200/60 transition-colors cursor-pointer"
            >
              取消
            </button>
            {onApplyAndEdit ? (
              <>
                <button
                  type="button"
                  onClick={handleGenerate}
                  className="px-4 py-2 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-xl flex items-center gap-1.5 transition-all cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>仅填入底稿</span>
                </button>
                <button
                  type="button"
                  onClick={handleGenerateAndEdit}
                  className="px-5 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-sm shadow-indigo-100 flex items-center gap-1.5 transition-all cursor-pointer"
                >
                  <span>完成并进入简历修改</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={handleGenerate}
                className="px-5 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-sm shadow-indigo-100 flex items-center gap-1.5 transition-all cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>完成并进入简历修改</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
