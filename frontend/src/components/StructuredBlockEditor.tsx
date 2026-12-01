import React, { useState, useEffect, useRef } from 'react';
import {
  Plus,
  Trash2,
  X,
  Tag,
  Sparkles,
  ArrowUp,
  ArrowDown,
  ChevronDown,
  ChevronUp,
  LayoutList,
  AlignLeft,
} from 'lucide-react';
import { ResumeBlock } from '../types';
import { parseBlockContent, ParsedExperienceEntry } from '../lib/resumeTemplates';

interface StructuredBlockEditorProps {
  block: ResumeBlock;
  value: string;
  onChange: (nextText: string) => void;
  compact?: boolean;
}

interface ProfileState {
  name: string;
  jobTitle: string;
  experienceYears: string;
  educationLevel: string;
  city: string;
  phone: string;
  email: string;
  extraItems: string[];
}

interface EducationEntry {
  school: string;
  major: string;
  degree: string;
  duration: string;
  notesText: string;
}

interface ExperienceEntry {
  primary: string;   // 公司名称 / 项目名称
  secondary: string; // 担任职位 / 担任角色
  duration: string;  // 起止时间
  techStack: string[];
  bodyText: string;  // 整段自然书写区（每行一条，无逐行拆框负担）
}

interface SkillCategoryItem {
  label: string;
  text: string;
}

type EditorKind = 'profile' | 'education' | 'work' | 'project' | 'skills' | 'plain';

function detectEditorKind(block: ResumeBlock, text: string): EditorKind {
  if (
    block.type === 'summary' &&
    /^(?:基本信息|基本信息与个人优势|个人基本信息|基本情况)$/.test(block.title.trim())
  ) {
    const trimmed = text.trim();
    if (
      !trimmed ||
      /[|｜]/.test(trimmed) ||
      /(?:求职意向|工作年限|工作经验|学历|意向城市|期望城市|现居|电话|手机|邮箱|姓名|年龄|性别)[：:]/.test(trimmed)
    ) {
      return 'profile';
    }
  }
  if (block.type === 'education' || block.title.includes('教育')) return 'education';
  if (block.type === 'skills' || block.title.includes('技能')) return 'skills';
  if (block.type === 'work' || block.title.includes('工作经历')) return 'work';
  if (block.type === 'project' || block.title.includes('项目')) return 'project';
  return 'plain';
}

// ==================== 解码与编码器（整段自然书写 + 零语法双向同步） ====================

/**
 * 将存储中的 `- 【核心职责】xxx` / `- xxx` 转为干净无语法的自然中文行（`核心职责：xxx` / `xxx`），
 * 避免向用户暴露 Markdown 符号或方括号，同时保留原有的小标题层次。
 */
function bulletsToNaturalText(items: Array<{ prefixTag?: string; text: string }>): string {
  return items
    .map(item => {
      const tag = (item.prefixTag || '').trim();
      const txt = (item.text || '').trim();
      if (!tag && !txt) return '';
      return tag ? `${tag}：${txt}` : txt;
    })
    .filter(Boolean)
    .join('\n');
}

function naturalTextToBulletLines(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map(line => line.trim())
    .filter(Boolean)
    .map(line => {
      const cleaned = line.replace(/^[-•*]\s*/, '').trim();
      return cleaned ? `- ${cleaned}` : '';
    })
    .filter(Boolean);
}

function decodeProfile(text: string): ProfileState {
  const state: ProfileState = {
    name: '',
    jobTitle: '',
    experienceYears: '',
    educationLevel: '',
    city: '',
    phone: '',
    email: '',
    extraItems: [],
  };

  const lines = text
    .split(/\r?\n/)
    .map(l => l.replace(/^#{1,6}\s*/, '').replace(/^\*+|\*+$/g, '').trim())
    .filter(Boolean);

  lines.forEach((line, idx) => {
    const hasMeta =
      /[|｜]/.test(line) ||
      /(?:求职意向|意向岗位|目标岗位|工作年限|工作经验|经验|学历|意向城市|期望城市|现居|电话|手机|邮箱|姓名|年龄|性别)[：:]/.test(
        line
      );

    if (idx === 0 && !hasMeta && line.length <= 24) {
      state.name = line;
      return;
    }

    const parts = line.split(/[|｜]/).map(p => p.trim()).filter(Boolean);
    parts.forEach(part => {
      const m = part.match(/^([^：:]{1,8})[：:]\s*(.*)$/);
      if (m) {
        const [, key, val] = m;
        const v = val.trim();
        if (/^(?:姓名|称呼)$/.test(key)) state.name = v;
        else if (/^(?:求职意向|意向岗位|目标岗位|期望职位)$/.test(key)) state.jobTitle = v;
        else if (/^(?:工作年限|工作经验|经验)$/.test(key)) state.experienceYears = v;
        else if (/^(?:学历|最高学历)$/.test(key)) state.educationLevel = v;
        else if (/^(?:意向城市|期望城市|现居|现居地|城市)$/.test(key)) state.city = v;
        else if (/^(?:电话|手机|手机号|联系方式)$/.test(key)) state.phone = v;
        else if (/^(?:邮箱|Email|E-mail)$/i.test(key)) state.email = v;
        else if (v) state.extraItems.push(`${key}：${v}`);
      } else if (!state.name && idx === 0 && part.length <= 12) {
        state.name = part;
      } else if (part) {
        state.extraItems.push(part);
      }
    });
  });

  return state;
}

function encodeProfile(s: ProfileState): string {
  const lines: string[] = [];
  if (s.name.trim()) lines.push(s.name.trim());
  const meta = [
    s.jobTitle.trim() ? `求职意向：${s.jobTitle.trim()}` : '',
    s.experienceYears.trim() ? `工作年限：${s.experienceYears.trim()}` : '',
    s.educationLevel.trim() ? `学历：${s.educationLevel.trim()}` : '',
    s.city.trim() ? `意向城市：${s.city.trim()}` : '',
    s.phone.trim() ? `电话：${s.phone.trim()}` : '',
    s.email.trim() ? `邮箱：${s.email.trim()}` : '',
    ...s.extraItems.map(x => x.trim()).filter(Boolean),
  ].filter(Boolean);
  if (meta.length > 0) lines.push(meta.join(' | '));
  return lines.join('\n');
}

function parsedEntryToEducation(entry: ParsedExperienceEntry): EducationEntry {
  let school = '';
  let major = '';
  let degree = '';
  const duration = entry.headerMeta?.date || '';

  if (entry.headerMeta) {
    school = entry.headerMeta.primary || '';
    const secParts = (entry.headerMeta.secondary || '')
      .split(/\s*[·|｜]\s*/)
      .map(s => s.trim())
      .filter(Boolean);

    secParts.forEach(p => {
      if (!degree && /^(?:大专|本科|全日制本科|硕士|硕士研究生|博士|博士研究生|高中|专科|MBA|EMBA)/i.test(p)) {
        degree = p;
      } else if (!major) {
        major = p;
      } else if (!degree) {
        degree = p;
      }
    });
  }

  return {
    school,
    major,
    degree,
    duration,
    notesText: bulletsToNaturalText(entry.bulletItems),
  };
}

function decodeEducationList(block: ResumeBlock, text: string): EducationEntry[] {
  const fakeBlock: ResumeBlock = { ...block, type: 'education', refactored_text: text };
  const parsed = parseBlockContent(fakeBlock, false);

  if (parsed.entries && parsed.entries.length > 0) {
    return parsed.entries.map(parsedEntryToEducation);
  }

  const firstLine = text.split(/\r?\n/).find(l => l.trim())?.trim() || '';
  if (firstLine && !/^[-•*]/.test(firstLine)) {
    const parts = firstLine.split(/[|｜]/).map(s => s.trim()).filter(Boolean);
    return [
      {
        school: parts[0] || '',
        major: parts[1] || '',
        degree: parts[2] || '',
        duration: parts[3] || '',
        notesText: '',
      },
    ];
  }

  return [{ school: '', major: '', degree: '', duration: '', notesText: '' }];
}

function encodeEducationList(list: EducationEntry[]): string {
  return list
    .map(s => {
      const lines: string[] = [];
      const headParts = [s.school.trim(), s.major.trim(), s.degree.trim(), s.duration.trim()].filter(Boolean);
      if (headParts.length > 0) {
        lines.push(headParts.join(' | '));
      }
      lines.push(...naturalTextToBulletLines(s.notesText));
      return lines.join('\n');
    })
    .filter(Boolean)
    .join('\n\n');
}

function parsedEntryToExperience(entry: ParsedExperienceEntry): ExperienceEntry {
  return {
    primary: entry.headerMeta?.primary || '',
    secondary: entry.headerMeta?.secondary || '',
    duration: entry.headerMeta?.date || '',
    techStack: entry.techStack || [],
    bodyText: bulletsToNaturalText(entry.bulletItems),
  };
}

function decodeExperienceList(block: ResumeBlock, text: string): ExperienceEntry[] {
  const fakeBlock: ResumeBlock = { ...block, refactored_text: text };
  const parsed = parseBlockContent(fakeBlock, false);

  if (parsed.entries && parsed.entries.length > 0) {
    return parsed.entries.map(parsedEntryToExperience);
  }

  return [
    {
      primary: '',
      secondary: '',
      duration: '',
      techStack: [],
      bodyText: '',
    },
  ];
}

function encodeExperienceList(list: ExperienceEntry[], isProject: boolean): string {
  return list
    .map(s => {
      const lines: string[] = [];
      const headParts = [s.primary.trim(), s.secondary.trim(), s.duration.trim()].filter(Boolean);
      if (headParts.length > 0) {
        lines.push(headParts.join(' | '));
      }
      if (isProject) {
        const techs = s.techStack.map(t => t.trim()).filter(Boolean);
        if (techs.length > 0) {
          lines.push(`技术栈：${techs.join(', ')}`);
        }
      }
      lines.push(...naturalTextToBulletLines(s.bodyText));
      return lines.join('\n');
    })
    .filter(Boolean)
    .join('\n\n');
}

function decodeSkillsToNaturalText(block: ResumeBlock, text: string): string {
  const fakeBlock: ResumeBlock = { ...block, type: 'skills', refactored_text: text };
  const parsed = parseBlockContent(fakeBlock, false);
  return (parsed.skillItems || [])
    .map(item => {
      const label = (item.label || '').trim();
      const txt = (item.text || '').trim();
      if (!label && !txt) return '';
      return label ? `${label}：${txt}` : txt;
    })
    .filter(Boolean)
    .join('\n');
}

function decodeSkillsToCategories(block: ResumeBlock, text: string): SkillCategoryItem[] {
  const fakeBlock: ResumeBlock = { ...block, type: 'skills', refactored_text: text };
  const parsed = parseBlockContent(fakeBlock, false);
  const items = (parsed.skillItems || []).map(item => ({
    label: item.label || '',
    text: item.text || '',
  }));
  return items.length > 0 ? items : [{ label: '', text: '' }];
}

function encodeSkillCategories(items: SkillCategoryItem[]): string {
  return items
    .map(item => {
      const label = item.label.trim();
      const txt = item.text.trim();
      if (!label && !txt) return '';
      return label ? `【${label}】${txt}` : txt;
    })
    .filter(Boolean)
    .join('\n');
}

function decodePlainToNaturalText(block: ResumeBlock, text: string): string {
  const fakeBlock: ResumeBlock = { ...block, refactored_text: text };
  const parsed = parseBlockContent(fakeBlock, false);
  if (parsed.bulletItems.length > 0) {
    return bulletsToNaturalText(parsed.bulletItems);
  }
  return text.trim();
}

function encodePlainNaturalText(text: string): string {
  const lines = text
    .split(/\r?\n/)
    .map(l => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return '';
  if (lines.length === 1) return lines[0].replace(/^[-•*]\s*/, '');
  return lines.map(l => `- ${l.replace(/^[-•*]\s*/, '')}`).join('\n');
}

function moveItem<T>(arr: T[], from: number, to: number): T[] {
  if (to < 0 || to >= arr.length || from === to) return arr;
  const next = [...arr];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}

function calcAutoRows(text: string, minRows: number, maxRows: number): number {
  const lines = text ? text.split('\n') : [''];
  let est = 0;
  for (const line of lines) {
    est += Math.max(1, Math.ceil((line.length || 1) / 36));
  }
  return Math.max(minRows, Math.min(maxRows, est + 1));
}

/**
 * 零语法、高可读性的结构化简历编辑器：
 * - 基本信息：2 列结构化字段
 * - 工作经历 / 项目经历 / 教育背景：单大模块内按「每段经历」分卡管理，每段内正文采用整段自然编辑区（绝不逐行拆框）
 * - 核心技能 / 个人优势 / 自定义模块：默认整段自然编辑区（一行一条，零 Markdown 符号），核心技能可选切为按分类卡片
 */
export const StructuredBlockEditor: React.FC<StructuredBlockEditorProps> = ({
  block,
  value,
  onChange,
  compact = false,
}) => {
  const kind = detectEditorKind(block, value);
  const lastEmittedRef = useRef<string | null>(null);
  const prevBlockIdRef = useRef<string>(block.id);
  const prevKindRef = useRef<EditorKind>(kind);

  const [profileState, setProfileState] = useState<ProfileState>(() => decodeProfile(value));
  const [eduList, setEduList] = useState<EducationEntry[]>(() => decodeEducationList(block, value));
  const [expList, setExpList] = useState<ExperienceEntry[]>(() => decodeExperienceList(block, value));
  const [skillsText, setSkillsText] = useState<string>(() => decodeSkillsToNaturalText(block, value));
  const [skillCategories, setSkillCategories] = useState<SkillCategoryItem[]>(() =>
    decodeSkillsToCategories(block, value)
  );
  const [skillCategoryMode, setSkillCategoryMode] = useState<boolean>(false);
  const [plainText, setPlainText] = useState<string>(() => decodePlainToNaturalText(block, value));
  const [techInputs, setTechInputs] = useState<Record<number, string>>({});
  const [collapsedEntries, setCollapsedEntries] = useState<Record<number, boolean>>({});

  useEffect(() => {
    const isSameBlockAndKind =
      prevBlockIdRef.current === block.id && prevKindRef.current === kind;

    if (isSameBlockAndKind && lastEmittedRef.current === value) {
      return;
    }

    prevBlockIdRef.current = block.id;
    prevKindRef.current = kind;
    lastEmittedRef.current = value;

    if (kind === 'profile') setProfileState(decodeProfile(value));
    else if (kind === 'education') setEduList(decodeEducationList(block, value));
    else if (kind === 'work' || kind === 'project') setExpList(decodeExperienceList(block, value));
    else if (kind === 'skills') {
      setSkillsText(decodeSkillsToNaturalText(block, value));
      setSkillCategories(decodeSkillsToCategories(block, value));
      setSkillCategoryMode(false);
    } else {
      setPlainText(decodePlainToNaturalText(block, value));
    }
    setTechInputs({});
    setCollapsedEntries({});
  }, [block.id, kind, value]);

  const emit = (nextText: string) => {
    lastEmittedRef.current = nextText;
    onChange(nextText);
  };

  // ---------- 1. 基本信息 ----------
  if (kind === 'profile') {
    const update = (patch: Partial<ProfileState>) => {
      const next = { ...profileState, ...patch };
      setProfileState(next);
      emit(encodeProfile(next));
    };

    return (
      <div className="space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">姓名 / 称呼</label>
            <input
              type="text"
              value={profileState.name}
              onChange={e => update({ name: e.target.value })}
              placeholder="如：张三"
              className="w-full text-xs px-3 py-2 rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-indigo-500 text-slate-800"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">求职意向 / 目标岗位</label>
            <input
              type="text"
              value={profileState.jobTitle}
              onChange={e => update({ jobTitle: e.target.value })}
              placeholder="如：Web 前端开发工程师"
              className="w-full text-xs px-3 py-2 rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-indigo-500 text-slate-800 font-medium"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">真实工作年限</label>
            <input
              type="text"
              value={profileState.experienceYears}
              onChange={e => update({ experienceYears: e.target.value })}
              placeholder="如：3年、2年半、应届毕业生"
              className="w-full text-xs px-3 py-2 rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-indigo-500 text-slate-800"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">最高学历</label>
            <input
              type="text"
              value={profileState.educationLevel}
              onChange={e => update({ educationLevel: e.target.value })}
              placeholder="如：本科 / 硕士"
              className="w-full text-xs px-3 py-2 rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-indigo-500 text-slate-800"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">意向城市</label>
            <input
              type="text"
              value={profileState.city}
              onChange={e => update({ city: e.target.value })}
              placeholder="如：成都 / 杭州 / 远程"
              className="w-full text-xs px-3 py-2 rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-indigo-500 text-slate-800"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">联系电话（选填）</label>
            <input
              type="text"
              value={profileState.phone}
              onChange={e => update({ phone: e.target.value })}
              placeholder="如：13800138000"
              className="w-full text-xs px-3 py-2 rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-indigo-500 text-slate-800"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">电子邮箱（选填）</label>
            <input
              type="text"
              value={profileState.email}
              onChange={e => update({ email: e.target.value })}
              placeholder="如：name@example.com"
              className="w-full text-xs px-3 py-2 rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-indigo-500 text-slate-800"
            />
          </div>
          {profileState.extraItems.length > 0 && (
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                其他补充信息（如年龄、性别、个人主页等，多项用空格或逗号分隔）
              </label>
              <input
                type="text"
                value={profileState.extraItems.join(' | ')}
                onChange={e =>
                  update({
                    extraItems: e.target.value
                      .split(/[|｜]/)
                      .map(x => x.trim())
                      .filter(Boolean),
                  })
                }
                className="w-full text-xs px-3 py-2 rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-indigo-500 text-slate-700"
              />
            </div>
          )}
        </div>
        <p className="text-[11px] text-slate-400">
          填写内容将自动融入右侧简历抬头展示，无需手动输入任何排版符号。
        </p>
      </div>
    );
  }

  // ---------- 2. 教育背景（支持多段学历 + 每段整段补充说明） ----------
  if (kind === 'education') {
    const updateList = (next: EducationEntry[]) => {
      const safe = next.length > 0 ? next : [{ school: '', major: '', degree: '', duration: '', notesText: '' }];
      setEduList(safe);
      emit(encodeEducationList(safe));
    };

    return (
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold text-slate-500">
            共 {eduList.length} 段教育背景，统一归拢展示在「教育背景」大模块内
          </span>
          <button
            type="button"
            onClick={() =>
              updateList([...eduList, { school: '', major: '', degree: '', duration: '', notesText: '' }])
            }
            className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-700 flex items-center gap-0.5 cursor-pointer"
          >
            <Plus className="w-3 h-3" />
            <span>添加一段教育</span>
          </button>
        </div>

        <div className="space-y-3">
          {eduList.map((edu, eIdx) => {
            const updateEntry = (patch: Partial<EducationEntry>) => {
              updateList(eduList.map((item, i) => (i === eIdx ? { ...item, ...patch } : item)));
            };

            return (
              <div
                key={eIdx}
                className={`${
                  eduList.length > 1 ? 'p-3 rounded-xl border border-slate-200/90 bg-slate-50/40' : ''
                } space-y-2.5`}
              >
                {eduList.length > 1 && (
                  <div className="flex items-center justify-between pb-1.5 border-b border-slate-200/70">
                    <span className="text-xs font-bold text-slate-700">
                      教育经历 {eIdx + 1}
                      {edu.school ? ` · ${edu.school}` : ''}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={eIdx === 0}
                        onClick={() => updateList(moveItem(eduList, eIdx, eIdx - 1))}
                        className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-30 cursor-pointer"
                        title="上移"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={eIdx === eduList.length - 1}
                        onClick={() => updateList(moveItem(eduList, eIdx, eIdx + 1))}
                        className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-30 cursor-pointer"
                        title="下移"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => updateList(eduList.filter((_, i) => i !== eIdx))}
                        className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                        title="删除此段教育"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">学校名称</label>
                    <input
                      type="text"
                      value={edu.school}
                      onChange={e => updateEntry({ school: e.target.value })}
                      placeholder="如：浙江工业大学"
                      className="w-full text-xs px-3 py-2 rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-indigo-500 font-medium text-slate-800"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">所学专业</label>
                    <input
                      type="text"
                      value={edu.major}
                      onChange={e => updateEntry({ major: e.target.value })}
                      placeholder="如：软件工程"
                      className="w-full text-xs px-3 py-2 rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-indigo-500 text-slate-800"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">学历层次</label>
                    <input
                      type="text"
                      value={edu.degree}
                      onChange={e => updateEntry({ degree: e.target.value })}
                      placeholder="如：本科 / 硕士"
                      className="w-full text-xs px-3 py-2 rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-indigo-500 text-slate-800"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">就读时间</label>
                    <input
                      type="text"
                      value={edu.duration}
                      onChange={e => updateEntry({ duration: e.target.value })}
                      placeholder="如：2018.09 - 2022.06"
                      className="w-full text-xs px-3 py-2 rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-indigo-500 text-slate-800"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                    主修课程、荣誉或校内经历（选填，换行分条）
                  </label>
                  <textarea
                    rows={calcAutoRows(edu.notesText, 2, 6)}
                    value={edu.notesText}
                    onChange={e => updateEntry({ notesText: e.target.value })}
                    placeholder="如：主修数据结构、操作系统、计算机网络；曾获校级一等奖学金..."
                    className="w-full text-xs p-2.5 rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-indigo-500 leading-relaxed resize-y text-slate-800 font-sans"
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // ---------- 3. 工作经历 / 项目经历（大模块内按经历分卡，每段内整段自然书写，绝不逐行拆框） ----------
  if (kind === 'work' || kind === 'project') {
    const isProject = kind === 'project';
    const itemNoun = isProject ? '项目' : '工作';

    const updateList = (next: ExperienceEntry[]) => {
      const safe =
        next.length > 0
          ? next
          : [{ primary: '', secondary: '', duration: '', techStack: [], bodyText: '' }];
      setExpList(safe);
      emit(encodeExperienceList(safe, isProject));
    };

    const toggleCollapse = (idx: number) => {
      setCollapsedEntries(prev => ({ ...prev, [idx]: !prev[idx] }));
    };

    return (
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold text-slate-500">
            共 {expList.length} {isProject ? '个项目' : '段工作'}，统一归拢展示在当前大模块内
          </span>
          <button
            type="button"
            onClick={() => {
              const nextIdx = expList.length;
              updateList([
                ...expList,
                { primary: '', secondary: '', duration: '', techStack: [], bodyText: '' },
              ]);
              setCollapsedEntries(prev => ({ ...prev, [nextIdx]: false }));
            }}
            className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-700 bg-indigo-50/80 hover:bg-indigo-100/80 px-2.5 py-1 rounded-lg flex items-center gap-1 cursor-pointer transition-colors"
          >
            <Plus className="w-3 h-3" />
            <span>新增{isProject ? '一个项目' : '一段工作'}</span>
          </button>
        </div>

        <div className="space-y-3">
          {expList.map((entry, eIdx) => {
            const isCollapsed = Boolean(collapsedEntries[eIdx]) && expList.length > 1;
            const currentTechInput = techInputs[eIdx] || '';

            const updateEntry = (patch: Partial<ExperienceEntry>) => {
              updateList(expList.map((item, i) => (i === eIdx ? { ...item, ...patch } : item)));
            };

            const addTechTags = (raw: string) => {
              const tags = raw
                .split(/[,，、;；]+/)
                .map(t => t.trim())
                .filter(Boolean);
              if (tags.length === 0) return;
              const merged = Array.from(new Set([...entry.techStack, ...tags]));
              updateEntry({ techStack: merged });
              setTechInputs(prev => ({ ...prev, [eIdx]: '' }));
            };

            return (
              <div
                key={eIdx}
                className={`${
                  expList.length > 1
                    ? 'p-3 rounded-xl border border-slate-200/90 bg-slate-50/40'
                    : ''
                } space-y-2.5`}
              >
                {expList.length > 1 && (
                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200/70">
                    <button
                      type="button"
                      onClick={() => toggleCollapse(eIdx)}
                      className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer group"
                    >
                      <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-700 shrink-0">
                        {itemNoun} {eIdx + 1}
                      </span>
                      <span className="text-xs font-bold text-slate-800 truncate group-hover:text-indigo-700">
                        {entry.primary || `未命名${itemNoun}`}
                      </span>
                      {entry.duration && (
                        <span className="text-[11px] font-mono text-slate-400 shrink-0 hidden sm:inline">
                          {entry.duration}
                        </span>
                      )}
                      {isCollapsed ? (
                        <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0 ml-auto" />
                      ) : (
                        <ChevronUp className="w-3.5 h-3.5 text-slate-400 shrink-0 ml-auto" />
                      )}
                    </button>

                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        disabled={eIdx === 0}
                        onClick={() => updateList(moveItem(expList, eIdx, eIdx - 1))}
                        className="p-1 text-slate-400 hover:text-slate-800 disabled:opacity-30 rounded cursor-pointer"
                        title="上移此项"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={eIdx === expList.length - 1}
                        onClick={() => updateList(moveItem(expList, eIdx, eIdx + 1))}
                        className="p-1 text-slate-400 hover:text-slate-800 disabled:opacity-30 rounded cursor-pointer"
                        title="下移此项"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => updateList(expList.filter((_, i) => i !== eIdx))}
                        className="p-1 text-slate-400 hover:text-rose-600 rounded cursor-pointer"
                        title="删除此项"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}

                {!isCollapsed && (
                  <>
                    <div className="space-y-2">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                          {isProject ? '项目名称' : '公司名称'}
                        </label>
                        <input
                          type="text"
                          value={entry.primary}
                          onChange={e => updateEntry({ primary: e.target.value })}
                          placeholder={isProject ? '如：智慧水务移动抄表APP' : '如：某某科技有限公司'}
                          className="w-full text-xs px-3 py-2 rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-indigo-500 font-medium text-slate-900"
                        />
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                            {isProject ? '担任角色' : '担任职位'}
                          </label>
                          <input
                            type="text"
                            value={entry.secondary}
                            onChange={e => updateEntry({ secondary: e.target.value })}
                            placeholder={isProject ? '如：前端负责人' : '如：高级前端开发工程师'}
                            className="w-full text-xs px-2.5 py-2 rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-indigo-500 text-slate-800"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-500 mb-1">起止时间</label>
                          <input
                            type="text"
                            value={entry.duration}
                            onChange={e => updateEntry({ duration: e.target.value })}
                            placeholder="如：2023.02 - 2023.06"
                            className="w-full text-xs px-2.5 py-2 rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-indigo-500 text-slate-800"
                          />
                        </div>
                      </div>
                    </div>

                    {isProject && (
                      <div className="space-y-1.5">
                        <label className="text-[11px] font-semibold text-slate-500 flex items-center gap-1">
                          <Tag className="w-3 h-3 text-indigo-500" />
                          <span>技术栈 / 核心工具（选填，输入后按回车添加）</span>
                        </label>
                        <div className="flex flex-wrap items-center gap-1.5 p-2 rounded-lg border border-slate-200 bg-white focus-within:border-indigo-500 transition-colors">
                          {entry.techStack.map((tech, idx) => (
                            <span
                              key={idx}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200/80 text-[11px] font-medium"
                            >
                              <span>{tech}</span>
                              <button
                                type="button"
                                onClick={() =>
                                  updateEntry({
                                    techStack: entry.techStack.filter((_, i) => i !== idx),
                                  })
                                }
                                className="text-indigo-400 hover:text-rose-600 cursor-pointer"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </span>
                          ))}
                          <input
                            type="text"
                            value={currentTechInput}
                            onChange={e => setTechInputs(prev => ({ ...prev, [eIdx]: e.target.value }))}
                            onKeyDown={e => {
                              if (e.key === 'Enter' || e.key === ',' || e.key === '，') {
                                e.preventDefault();
                                addTechTags(currentTechInput);
                              }
                            }}
                            onBlur={() => {
                              if (currentTechInput.trim()) addTechTags(currentTechInput);
                            }}
                            placeholder={
                              entry.techStack.length === 0
                                ? '输入技术或工具名后按回车，如 Vue3、TypeScript...'
                                : '继续添加...'
                            }
                            className="flex-1 min-w-[120px] text-xs bg-transparent outline-none py-0.5 text-slate-800 placeholder-slate-400"
                          />
                        </div>
                      </div>
                    )}

                    {/* 整段自然编辑区：一行一条，彻底告别逐行拆框的视觉割裂 */}
                    <div className="space-y-1">
                      <div className="flex items-center justify-between">
                        <label className="text-[11px] font-semibold text-slate-500">
                          {isProject ? '项目内容与量化成果' : '主要职责与工作业绩'}
                        </label>
                        <span className="text-[10px] text-slate-400">
                          换行即自动分条排版，支持「小标题：内容」自动加粗
                        </span>
                      </div>
                      <textarea
                        rows={calcAutoRows(entry.bodyText, compact ? 4 : 5, 14)}
                        value={entry.bodyText}
                        onChange={e => updateEntry({ bodyText: e.target.value })}
                        placeholder={
                          isProject
                            ? '每行写一条项目背景、核心方案或量化结果，直接自然书写即可，无需输入任何排版符号...'
                            : '每行写一条核心职责或量化业绩，直接自然书写即可，无需输入任何排版符号...'
                        }
                        className="w-full text-xs p-3 rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-indigo-500 leading-relaxed resize-y text-slate-800 font-sans"
                      />
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // ---------- 4. 核心技能（默认整段自然编辑，不逐行拆框；可选切为按分类编辑） ----------
  if (kind === 'skills') {
    const handleSwitchMode = (toCategory: boolean) => {
      if (toCategory) {
        setSkillCategories(decodeSkillsToCategories(block, skillsText));
      } else {
        setSkillsText(decodeSkillsToNaturalText(block, encodeSkillCategories(skillCategories)));
      }
      setSkillCategoryMode(toCategory);
    };

    const handleNaturalChange = (nextText: string) => {
      setSkillsText(nextText);
      emit(nextText);
    };

    const handleCategoriesChange = (nextItems: SkillCategoryItem[]) => {
      setSkillCategories(nextItems);
      emit(encodeSkillCategories(nextItems));
    };

    return (
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <label className="text-[11px] font-semibold text-slate-500 flex items-center gap-1">
            <Sparkles className="w-3 h-3 text-indigo-500" />
            <span>
              {skillCategoryMode
                ? '按技能分类填写，右侧自动加粗分类标题'
                : '每行一条技能（如需分类可直接写「前端框架：Vue / React」），右侧自动排版'}
            </span>
          </label>
          <button
            type="button"
            onClick={() => handleSwitchMode(!skillCategoryMode)}
            className="text-[11px] font-medium text-slate-600 hover:text-indigo-700 bg-slate-100 hover:bg-indigo-50 px-2 py-1 rounded-md flex items-center gap-1 cursor-pointer shrink-0 transition-colors"
            title={skillCategoryMode ? '切回整段文本自然编辑' : '需要为每条技能单独填分类标签时可切换'}
          >
            {skillCategoryMode ? (
              <>
                <AlignLeft className="w-3 h-3" />
                <span>整段编辑</span>
              </>
            ) : (
              <>
                <LayoutList className="w-3 h-3" />
                <span>按分类编辑</span>
              </>
            )}
          </button>
        </div>

        {!skillCategoryMode ? (
          <textarea
            rows={calcAutoRows(skillsText, compact ? 6 : 8, 16)}
            value={skillsText}
            onChange={e => handleNaturalChange(e.target.value)}
            placeholder="例如：&#10;熟练掌握 HTML、CSS、JavaScript、TypeScript 与 TailwindCSS。&#10;熟练掌握 Vue2/3 及生态（Vuex、Pinia、Vue Router），有通用组件封装经验。&#10;熟悉 Webpack、Vite 构建优化与 Git 协同流程。"
            className="w-full text-xs p-3.5 rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-indigo-500 leading-7 resize-y text-slate-800 font-sans"
          />
        ) : (
          <div className="space-y-2">
            {skillCategories.map((item, idx) => (
              <div
                key={idx}
                className="p-2 rounded-xl border border-slate-200/90 bg-slate-50/50 focus-within:bg-white focus-within:border-indigo-400 transition-colors flex flex-col sm:flex-row items-stretch sm:items-center gap-2"
              >
                <input
                  type="text"
                  value={item.label}
                  onChange={e => {
                    const nextItems = skillCategories.map((it, i) =>
                      i === idx ? { ...it, label: e.target.value } : it
                    );
                    handleCategoriesChange(nextItems);
                  }}
                  placeholder="分类名（选填）"
                  className="sm:w-28 shrink-0 text-xs px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-indigo-500 font-semibold text-slate-800"
                />
                <input
                  type="text"
                  value={item.text}
                  onChange={e => {
                    const nextItems = skillCategories.map((it, i) =>
                      i === idx ? { ...it, text: e.target.value } : it
                    );
                    handleCategoriesChange(nextItems);
                  }}
                  placeholder="具体掌握的技术栈、方法论或专业工具..."
                  className="flex-1 text-xs px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-indigo-500 text-slate-800 font-sans"
                />
                {skillCategories.length > 1 && (
                  <button
                    type="button"
                    onClick={() =>
                      handleCategoriesChange(skillCategories.filter((_, i) => i !== idx))
                    }
                    className="p-1 text-slate-400 hover:text-rose-600 rounded self-end sm:self-center transition-colors cursor-pointer"
                    title="删除此项"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
            <button
              type="button"
              onClick={() => handleCategoriesChange([...skillCategories, { label: '', text: '' }])}
              className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-700 flex items-center gap-0.5 cursor-pointer pt-1"
            >
              <Plus className="w-3 h-3" />
              <span>添加一条技能</span>
            </button>
          </div>
        )}
      </div>
    );
  }

  // ---------- 5. 个人优势 / 自定义模块（整段自然编辑区，一行一条，零拆框负担） ----------
  const handlePlainChange = (nextText: string) => {
    setPlainText(nextText);
    emit(encodePlainNaturalText(nextText));
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <label className="text-[11px] font-semibold text-slate-500 flex items-center gap-1">
          <Sparkles className="w-3 h-3 text-indigo-500" />
          <span>自然换行书写即可，系统自动为您套用右侧简历版式</span>
        </label>
        <span className="text-[10px] text-slate-400">支持「小标题：正文」自动加粗</span>
      </div>
      <textarea
        rows={calcAutoRows(plainText, compact ? 5 : 7, 16)}
        value={plainText}
        onChange={e => handlePlainChange(e.target.value)}
        placeholder="直接输入内容，每行一条要点，无需关心任何 Markdown 或排版符号..."
        className="w-full text-xs p-3.5 rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-indigo-500 leading-7 resize-y text-slate-800 font-sans"
      />
    </div>
  );
};
