import { ProviderConfig, DiagnosisResult, ResumeBlock, ResumeSession } from '../types';

const API_BASE = '/api';

export interface ApiBaseResponse {
  success: boolean;
  message?: string;
  error_code?: string;
  error_type?: string;
}

export function isConfigValid(cfg?: ProviderConfig | null): { valid: boolean; message?: string } {
  if (!cfg) {
    return { valid: false, message: '请先在右上角「模型配置」中配置大模型' };
  }
  if (!cfg.apiKey || !cfg.apiKey.trim()) {
    return { valid: false, message: '请先在右上角「模型配置」中填写 API Key' };
  }
  if (cfg.baseUrl && !/^https?:\/\//i.test(cfg.baseUrl.trim())) {
    return { valid: false, message: 'Base URL 格式不正确，必须以 http:// 或 https:// 开头' };
  }
  return { valid: true };
}

async function safeFetchJson<T extends ApiBaseResponse>(
  input: RequestInfo,
  init?: RequestInit
): Promise<T> {
  try {
    const res = await fetch(input, init);
    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      const data = await res.json();
      return data;
    }
    const text = await res.text();
    return {
      success: false,
      message: `服务端响应异常 (${res.status}): ${text.slice(0, 120)}`,
      error_code: `HTTP_${res.status}`,
    } as T;
  } catch (err: any) {
    return {
      success: false,
      message: `网络请求失败: ${err.message || '请检查后端服务是否正常运行'}`,
      error_code: 'CLIENT_NETWORK_ERROR',
    } as T;
  }
}

export async function pingModel(
  provider_config: ProviderConfig
): Promise<{ success: boolean; latency_ms: number; message?: string; error_code?: string }> {
  return safeFetchJson(`${API_BASE}/system/ping`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ provider_config }),
  });
}

export async function fetchAvailableModels(provider_config: ProviderConfig): Promise<{
  success: boolean;
  models?: string[];
  total?: number;
  message?: string;
  error_code?: string;
}> {
  return safeFetchJson(`${API_BASE}/system/fetch-models`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ provider_config }),
  });
}

export async function parseResumeFile(file: File): Promise<{ success: boolean; text?: string; message?: string }> {
  const formData = new FormData();
  formData.append('file', file);
  return safeFetchJson(`${API_BASE}/resume/parse-file`, {
    method: 'POST',
    body: formData,
  });
}

export async function parseJdImage(
  file: File | Blob,
  provider_config: ProviderConfig
): Promise<{ success: boolean; text?: string; message?: string; error_code?: string }> {
  const formData = new FormData();
  formData.append('image', file);
  formData.append('provider_config', JSON.stringify(provider_config));
  return safeFetchJson(`${API_BASE}/resume/parse-jd-image`, {
    method: 'POST',
    body: formData,
  });
}

export async function analyzeResume(
  jd_text: string,
  resume_text: string,
  provider_config: ProviderConfig
): Promise<{ success: boolean; session_id?: string; target_title?: string; message?: string; error_code?: string } & Partial<DiagnosisResult>> {
  return safeFetchJson(`${API_BASE}/resume/analyze`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jd_text, resume_text, provider_config }),
  });
}

export async function refactorResume(
  session_id: string,
  jd_text: string,
  resume_text: string,
  provider_config: ProviderConfig
): Promise<{ success: boolean; session_id?: string; blocks?: ResumeBlock[]; message?: string; error_code?: string }> {
  return safeFetchJson(`${API_BASE}/resume/refactor`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ session_id, jd_text, resume_text, provider_config }),
  });
}

export interface RefineChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export async function refineBlock(
  session_id: string,
  block_id: string,
  block_type: string,
  block_title: string,
  current_text: string,
  instruction: string,
  provider_config: ProviderConfig,
  chat_history?: RefineChatMessage[]
): Promise<{ success: boolean; block_id?: string; refined_text?: string; message?: string; error_code?: string }> {
  return safeFetchJson(`${API_BASE}/resume/refine-block`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      session_id,
      block_id,
      block_type,
      block_title,
      current_text,
      instruction,
      chat_history,
      provider_config,
    }),
  });
}

export async function upsertSession(session: ResumeSession): Promise<{ success: boolean; message?: string }> {
  const res = await fetch(`${API_BASE}/sessions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(session),
  });
  return res.json();
}

export async function saveSessionFinalized(
  session_id: string,
  version_name: string,
  blocks: ResumeBlock[]
): Promise<{ success: boolean; message?: string }> {
  const res = await fetch(`${API_BASE}/sessions/${session_id}/save`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ version_name, blocks }),
  });
  return res.json();
}

export async function getSessions(onlySaved = false): Promise<{
  success: boolean;
  sessions?: Array<Pick<ResumeSession, 'id' | 'target_title' | 'created_at' | 'is_saved' | 'saved_at' | 'version_name'>>;
}> {
  const query = onlySaved ? '?only_saved=1' : '';
  const res = await fetch(`${API_BASE}/sessions${query}`);
  return res.json();
}

export async function getSessionDetail(id: string): Promise<{ success: boolean; session?: ResumeSession }> {
  const res = await fetch(`${API_BASE}/sessions/${id}`);
  return res.json();
}

export async function deleteSessionApi(id: string): Promise<{ success: boolean }> {
  const res = await fetch(`${API_BASE}/sessions/${id}`, { method: 'DELETE' });
  return res.json();
}

// 整体调整简历模块合并 (多模块批量融合与旧简历迭代提炼)
export async function mergeResumeBlocks(
  blocks: ResumeBlock[],
  options: {
    targetTitle?: string;
    instructions?: string;
    mergedTitle?: string;
    mergedType?: string;
    providerConfig: ProviderConfig;
  }
): Promise<{
  success: boolean;
  merged_block?: ResumeBlock;
  source_block_ids?: string[];
  message?: string;
  error_code?: string;
}> {
  const res = await fetch(`${API_BASE}/resume/merge-blocks`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      blocks,
      target_title: options.targetTitle,
      merge_instructions: options.instructions,
      merged_block_title: options.mergedTitle,
      merged_block_type: options.mergedType,
      provider_config: options.providerConfig,
    }),
  });
  return res.json();
}
