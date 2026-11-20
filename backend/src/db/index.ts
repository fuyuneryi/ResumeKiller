import { createClient, Client } from '@libsql/client';
import path from 'path';
import fs from 'fs';
import { ResumeSession } from '../types';

let clientInstance: Client | null = null;

export function getDb(): Client {
  if (!clientInstance) {
    const dataDir = path.join(process.cwd(), 'data');
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }
    const dbPath = path.join(dataDir, 'resume_killer.db');

    clientInstance = createClient({
      url: `file:${dbPath.replace(/\\/g, '/')}`,
    });

    initDb(clientInstance);
  }
  return clientInstance;
}

function initDb(client: Client) {
  client.execute(`
    CREATE TABLE IF NOT EXISTS resume_sessions (
      id TEXT PRIMARY KEY,
      target_title TEXT NOT NULL,
      jd_content TEXT NOT NULL,
      raw_resume TEXT NOT NULL,
      diagnosis_json TEXT NOT NULL,
      blocks_json TEXT,
      final_markdown TEXT,
      is_saved INTEGER DEFAULT 0,
      saved_at DATETIME,
      version_name TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `).catch(err => {
    console.error('Failed to init SQLite table:', err);
  });

  // 兼容已存在的库表结构
  client.execute(`ALTER TABLE resume_sessions ADD COLUMN is_saved INTEGER DEFAULT 0;`).catch(() => {});
  client.execute(`ALTER TABLE resume_sessions ADD COLUMN saved_at DATETIME;`).catch(() => {});
  client.execute(`ALTER TABLE resume_sessions ADD COLUMN version_name TEXT;`).catch(() => {});
}

export async function saveSession(session: ResumeSession): Promise<void> {
  const db = getDb();
  await db.execute({
    sql: `
      INSERT INTO resume_sessions (id, target_title, jd_content, raw_resume, diagnosis_json, blocks_json, final_markdown, is_saved, saved_at, version_name, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
      ON CONFLICT(id) DO UPDATE SET
        target_title = excluded.target_title,
        jd_content = excluded.jd_content,
        raw_resume = excluded.raw_resume,
        diagnosis_json = excluded.diagnosis_json,
        blocks_json = excluded.blocks_json,
        final_markdown = excluded.final_markdown,
        is_saved = COALESCE(excluded.is_saved, resume_sessions.is_saved),
        saved_at = COALESCE(excluded.saved_at, resume_sessions.saved_at),
        version_name = COALESCE(excluded.version_name, resume_sessions.version_name),
        updated_at = CURRENT_TIMESTAMP;
    `,
    args: [
      session.id,
      session.target_title,
      session.jd_content,
      session.raw_resume,
      session.diagnosis_json,
      session.blocks_json || null,
      session.final_markdown || null,
      session.is_saved === undefined ? null : session.is_saved ? 1 : 0,
      session.saved_at || null,
      session.version_name || null,
    ],
  });
}

export async function markSessionAsSaved(id: string, versionName?: string, blocksJson?: string): Promise<void> {
  const db = getDb();
  await db.execute({
    sql: `
      UPDATE resume_sessions
      SET is_saved = 1,
          saved_at = CURRENT_TIMESTAMP,
          version_name = COALESCE(?, version_name, target_title),
          blocks_json = COALESCE(?, blocks_json),
          updated_at = CURRENT_TIMESTAMP
      WHERE id = ?;
    `,
    args: [versionName || null, blocksJson || null, id],
  });
}

export async function getSessionById(id: string): Promise<ResumeSession | null> {
  const db = getDb();
  const result = await db.execute({
    sql: 'SELECT * FROM resume_sessions WHERE id = ? LIMIT 1;',
    args: [id],
  });
  if (result.rows.length === 0) return null;
  const row = result.rows[0];
  return {
    id: String(row.id),
    target_title: String(row.target_title),
    jd_content: String(row.jd_content),
    raw_resume: String(row.raw_resume),
    diagnosis_json: String(row.diagnosis_json),
    blocks_json: row.blocks_json ? String(row.blocks_json) : undefined,
    final_markdown: row.final_markdown ? String(row.final_markdown) : undefined,
    is_saved: Boolean(row.is_saved),
    saved_at: row.saved_at ? String(row.saved_at) : undefined,
    version_name: row.version_name ? String(row.version_name) : undefined,
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  };
}

export async function getRecentSessions(
  limit = 50,
  onlySaved = false
): Promise<Array<Pick<ResumeSession, 'id' | 'target_title' | 'created_at' | 'is_saved' | 'saved_at' | 'version_name'>>> {
  const db = getDb();
  const sql = onlySaved
    ? 'SELECT id, target_title, created_at, is_saved, saved_at, version_name FROM resume_sessions WHERE is_saved = 1 ORDER BY saved_at DESC, updated_at DESC LIMIT ?;'
    : 'SELECT id, target_title, created_at, is_saved, saved_at, version_name FROM resume_sessions ORDER BY is_saved DESC, updated_at DESC LIMIT ?;';

  const result = await db.execute({
    sql,
    args: [limit],
  });
  return result.rows.map(row => ({
    id: String(row.id),
    target_title: String(row.target_title),
    created_at: String(row.created_at),
    is_saved: Boolean(row.is_saved),
    saved_at: row.saved_at ? String(row.saved_at) : undefined,
    version_name: row.version_name ? String(row.version_name) : undefined,
  }));
}

export async function deleteSession(id: string): Promise<void> {
  const db = getDb();
  await db.execute({
    sql: 'DELETE FROM resume_sessions WHERE id = ?;',
    args: [id],
  });
}
