import React, { useEffect, useState } from 'react';
import { Activity } from 'lucide-react';
import dayjs from 'dayjs';
import api from '../services/api';
import { Avatar } from '../components/UI';

export default function ActivityLogsPage() {
  const [logs, setLogs] = useState([]);
  const [projects, setProjects] = useState([]);
  const [projectId, setProjectId] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/projects').then((res) => setProjects(res.data.projects || []));
  }, []);

  useEffect(() => {
    setLoading(true);
    api
      .get('/system/activity', { params: { projectId: projectId || undefined, limit: 150 } })
      .then((res) => setLogs(res.data.logs || []))
      .finally(() => setLoading(false));
  }, [projectId]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <Activity className="w-6 h-6 text-indigo-600" /> Audit & Activity Logs
          </h1>
          <p className="text-sm text-slate-500">
            Chronological record of project, task, deliverable, review, and schedule changes
          </p>
        </div>
        <select
          value={projectId}
          onChange={(e) => setProjectId(e.target.value)}
          className="px-4 py-2 bg-white border border-slate-300 rounded-xl text-sm"
        >
          <option value="">All Projects & System Events</option>
          {projects.map((p) => (
            <option key={p._id} value={p._id}>{p.code} — {p.name}</option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="h-64 bg-white rounded-2xl border border-slate-200 animate-pulse" />
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100">
          {logs.map((log) => (
            <div key={log._id} className="p-4 flex items-start justify-between gap-4">
              <div className="flex items-start gap-3">
                <Avatar name={log.actor?.name} color={log.actor?.avatarColor} size="sm" />
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold text-slate-900">{log.actor?.name}</span>
                    <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-bold">
                      {log.action}
                    </span>
                    {log.project && (
                      <span className="text-[11px] font-semibold text-indigo-600">
                        {log.project.code}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-700 mt-1">{log.details}</p>
                </div>
              </div>
              <span className="text-[11px] text-slate-400 whitespace-nowrap">
                {dayjs(log.createdAt).format('MMM D, YYYY HH:mm')}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
