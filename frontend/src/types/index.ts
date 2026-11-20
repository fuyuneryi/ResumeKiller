export type ModelProvider = 'deepseek' | 'qwen' | 'openai' | 'kimi' | 'custom';

export interface ProviderConfig {
  provider: ModelProvider;
  apiKey: string;
  baseUrl?: string;
  modelName?: string;
}

export interface DiagnosisResult {
  match_score: number;
  match_level: string;
  hr_first_impression: string;
  critical_flaws: string[];
  hidden_expectations: string[];
  matched_domain?: string;
}

export type BlockType = 'summary' | 'skills' | 'work' | 'project' | 'education' | 'other';

export interface ResumeBlock {
  id: string;
  type: BlockType;
  title: string;
  original_text: string;
  refactored_text: string;
  change_rationale: string;
  status?: 'accepted' | 'rejected' | 'modified';
}

export interface ResumeSession {
  id: string;
  target_title: string;
  jd_content: string;
  raw_resume: string;
  diagnosis_json: string;
  blocks_json?: string;
  final_markdown?: string;
  is_saved?: boolean | number;
  saved_at?: string;
  version_name?: string;
  created_at?: string;
  updated_at?: string;
}

export interface DemoPreset {
  key: string;
  name: string;
  tag: string;
  target_title: string;
  jd_text: string;
  resume_text: string;
}
