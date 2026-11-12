import { Router, Request, Response } from 'express';
import { getRecentSessions, getSessionById, saveSession, deleteSession, markSessionAsSaved } from '../db';
import { ResumeSession } from '../types';

const router = Router();

router.get('/', async (req: Request, res: Response) => {
  try {
    const onlySaved = req.query.only_saved === '1' || req.query.only_saved === 'true';
    const list = await getRecentSessions(50, onlySaved);
    return res.json({ success: true, sessions: list });
  } catch (err: any) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

router.post('/:id/save', async (req: Request, res: Response) => {
  try {
    const { version_name, blocks } = req.body;
    const blocksJson = blocks ? JSON.stringify(blocks) : undefined;
    await markSessionAsSaved(req.params.id, version_name, blocksJson);
    return res.json({ success: true, message: '简历已成功保存为定稿' });
  } catch (err: any) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

router.post('/', async (req: Request, res: Response) => {
  try {
    const body: ResumeSession = req.body;
    if (!body.id || !body.target_title) {
      return res.status(400).json({ success: false, message: '无效的会话数据' });
    }
    await saveSession(body);
    return res.json({ success: true });
  } catch (err: any) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

router.get('/:id', async (req: Request, res: Response) => {
  try {
    const session = await getSessionById(req.params.id);
    if (!session) {
      return res.status(404).json({ success: false, message: '会话不存在' });
    }
    return res.json({ success: true, session });
  } catch (err: any) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

router.delete('/:id', async (req: Request, res: Response) => {
  try {
    await deleteSession(req.params.id);
    return res.json({ success: true });
  } catch (err: any) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

export default router;
