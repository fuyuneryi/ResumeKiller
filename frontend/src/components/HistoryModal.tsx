import React, { useEffect, useState } from 'react';
import { X, Clock, Trash2, ArrowRight, Loader2, BookmarkCheck, FileText, AlertCircle, RefreshCw } from 'lucide-react';
import { getSessions, deleteSessionApi, getSessionDetail } from '../lib/api';
import { ResumeSession } from '../types';

interface HistoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectSession: (session: ResumeSession) => void;
}

export const HistoryModal: React.FC<HistoryModalProps> = ({
  isOpen,
  onClose,
  onSelectSession,
}) => {
  const [sessions, setSessions] = useState<Array<Pick<ResumeSession, 'id' | 'target_title' | 'created_at' | 'is_saved' | 'saved_at' | 'version_name'>>>([]);
  const [filterTab, setFilterTab] = useState<'saved' | 'all'>('saved');
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadingId, setLoadingId] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      loadList();
    }
  }, [isOpen]);

  const loadList = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await getSessions(false);
      if (res.success && res.sessions) {
        setSessions(res.sessions);
        // 如果没有已保存的，自动切到全部；如果有已保存的，默认留在 saved
        const hasSaved = res.sessions.some(s => Boolean(s.is_saved));
        if (!hasSaved) {
          setFilterTab('all');
        }
      } else {
        setLoadError('无法获取历史记录，请检查本地后端服务是否正常运行');
      }
    } catch (err: any) {
      console.error(err);
      setLoadError(err?.message || '网络连接失败，无法读取历史记录');
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    if (!confirm('确定要删除此条历史会话吗？')) return;
    await deleteSessionApi(id);
    setSessions(sessions.filter(s => s.id !== id));
  };

  const handlePick = async (id: string) => {
    setLoadingId(id);
    try {
      const res = await getSessionDetail(id);
      if (res.success && res.session) {
        onSelectSession(res.session);
        onClose();
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingId(null);
    }
  };

  if (!isOpen) return null;

  const displayedSessions = filterTab === 'saved'
    ? sessions.filter(s => Boolean(s.is_saved))
    : sessions;

  const savedCount = sessions.filter(s => Boolean(s.is_saved)).length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-in fade-in">
      <div className="bg-white rounded-2xl max-w-lg w-full shadow-2xl border border-slate-100 overflow-hidden flex flex-col max-h-[80vh]">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <Clock className="w-5 h-5 text-indigo-600" />
            <h3 className="font-bold text-slate-800 text-base">历史简历记录</h3>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 筛选选项卡 */}
        <div className="px-6 pt-3 pb-1 border-b border-slate-100 flex items-center gap-2">
          <button
            onClick={() => setFilterTab('saved')}
            className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-colors flex items-center gap-1.5 ${
              filterTab === 'saved'
                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 shadow-sm'
                : 'text-slate-500 hover:text-slate-700 hover:bg-slate-50'
            }`}
          >
            <BookmarkCheck className="w-3.5 h-3.5 text-emerald-600" />
            <span>🌟 已保存定稿 ({savedCount})</span>
          </button>
          <button
            onClick={() => setFilterTab('all')}
            className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-colors flex items-center gap-1.5 ${
              filterTab === 'all'
                ? 'bg-indigo-50 text-indigo-700 border border-indigo-200 shadow-sm'
                : 'text-slate-500 hover:text-slate-700 hover:bg-slate-50'
            }`}
          >
            <FileText className="w-3.5 h-3.5 text-indigo-600" />
            <span>全部记录 ({sessions.length})</span>
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-3 flex-1">
          {loading ? (
            <div className="py-12 flex flex-col items-center justify-center text-slate-400">
              <Loader2 className="w-6 h-6 animate-spin mb-2" />
              <p className="text-xs">加载历史记录中...</p>
            </div>
          ) : loadError ? (
            <div className="py-10 px-4 flex flex-col items-center justify-center text-center space-y-3">
              <div className="w-10 h-10 rounded-full bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-600">
                <AlertCircle className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <p className="text-xs font-bold text-slate-800">历史记录加载失败</p>
                <p className="text-xs text-rose-600">{loadError}</p>
              </div>
              <button
                type="button"
                onClick={loadList}
                className="px-3.5 py-1.5 rounded-lg text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>重新加载</span>
              </button>
            </div>
          ) : displayedSessions.length === 0 ? (
            <div className="py-12 text-center text-slate-400 text-sm">
              {filterTab === 'saved'
                ? '暂无已保存的定稿简历。请在协同精修界面点击「保存为定稿」！'
                : '暂无历史记录，开始创建您的第一份靶向简历吧！'}
            </div>
          ) : (
            displayedSessions.map((item) => (
              <div
                key={item.id}
                onClick={() => handlePick(item.id)}
                className={`group p-4 rounded-xl border transition-all flex items-center justify-between cursor-pointer ${
                  item.is_saved
                    ? 'border-emerald-200/80 bg-emerald-50/20 hover:border-emerald-300 hover:bg-emerald-50/40'
                    : 'border-slate-200 hover:border-indigo-300 hover:bg-indigo-50/30'
                }`}
              >
                <div>
                  <div className="flex items-center gap-2">
                    <h4 className="text-sm font-semibold text-slate-800 group-hover:text-indigo-600 transition-colors">
                      {item.version_name || item.target_title}
                    </h4>
                    {item.is_saved ? (
                      <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100/80 px-2 py-0.5 rounded-full">
                        已定稿
                      </span>
                    ) : (
                      <span className="text-[10px] font-medium text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
                        草稿
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-400 mt-1">
                    {item.is_saved && item.saved_at
                      ? `定稿于：${new Date(item.saved_at).toLocaleString()}`
                      : `创建于：${item.created_at ? new Date(item.created_at).toLocaleString() : ''}`}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={(e) => handleDelete(e, item.id)}
                    className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-white"
                    title="删除"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                  {loadingId === item.id ? (
                    <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
                  ) : (
                    <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-indigo-600 group-hover:translate-x-0.5 transition-transform" />
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
