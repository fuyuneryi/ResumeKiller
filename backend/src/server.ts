import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import systemRouter from './routes/system';
import resumeRouter from './routes/resume';
import sessionsRouter from './routes/sessions';
import { getDb } from './db';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3101;

// 跨域支持 (允许来自前端 Vite/Next.js 开发端口的请求)
app.use(cors({
  origin: '*',
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// 初始化 SQLite
getDb();

// 注册路由
app.use('/api/system', systemRouter);
app.use('/api/resume', resumeRouter);
app.use('/api/sessions', sessionsRouter);

app.get('/health', (req, res) => {
  res.json({ status: 'ok', time: new Date().toISOString() });
});

app.listen(PORT, () => {
  console.log(`[ResumeKiller Backend] Server is running on http://localhost:${PORT}`);
});
