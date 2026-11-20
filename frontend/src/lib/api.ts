import { ProviderConfig, DiagnosisResult, ResumeBlock, ResumeSession } from '../types';

const API_BASE = '/api';

export async function pingModel(provider_config: ProviderConfig): Promise<{ success: boolean; latency_ms: number; message?: string }> {
  const res = await fetch(`${API_BASE}/system/ping`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ provider_config }),
  });
  return res.json();
}

export async function fetchAvailableModels(provider_config: ProviderConfig): Promise<{
  success: boolean;
  models?: string[];
  total?: number;
  message?: string;
}> {
  const res = await fetch(`${API_BASE}/system/fetch-models`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ provider_config }),
  });
  return res.json();
}

export async function parseResumeFile(file: File): Promise<{ success: boolean; text?: string; message?: string }> {
  const formData = new FormData();
  formData.append('file', file);
  const res = await fetch(`${API_BASE}/resume/parse-file`, {
    method: 'POST',
    body: formData,
  });
  return res.json();
}

export async function parseJdImage(file: File | Blob, provider_config: ProviderConfig): Promise<{ success: boolean; text?: string; message?: string }> {
  const formData = new FormData();
  formData.append('image', file);
  formData.append('provider_config', JSON.stringify(provider_config));
  const res = await fetch(`${API_BASE}/resume/parse-jd-image`, {
    method: 'POST',
    body: formData,
  });
  return res.json();
}

export async function analyzeResume(
  jd_text: string,
  resume_text: string,
  provider_config: ProviderConfig
): Promise<{ success: boolean; session_id?: string; target_title?: string; message?: string } & Partial<DiagnosisResult>> {
  const res = await fetch(`${API_BASE}/resume/analyze`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jd_text, resume_text, provider_config }),
  });
  return res.json();
}

export async function refactorResume(
  session_id: string,
  jd_text: string,
  resume_text: string,
  provider_config: ProviderConfig
): Promise<{ success: boolean; session_id?: string; blocks?: ResumeBlock[]; message?: string }> {
  const res = await fetch(`${API_BASE}/resume/refactor`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ session_id, jd_text, resume_text, provider_config }),
  });
  return res.json();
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
): Promise<{ success: boolean; block_id?: string; refined_text?: string; message?: string }> {
  const res = await fetch(`${API_BASE}/resume/refine-block`, {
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
  return res.json();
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
