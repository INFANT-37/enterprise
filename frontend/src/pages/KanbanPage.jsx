import React, { useEffect, useState } from 'react';
import { Calendar, AlertTriangle, Columns3 } from 'lucide-react';
import dayjs from 'dayjs';
import api from '../services/api';
import { Avatar, StatusBadge } from '../components/UI';

const COLUMNS = [
  { id: 'Backlog', accent: 'border-t-slate-400' },
  { id: 'To Do', accent: 'border-t-sky-500' },
  { id: 'In Progress', accent: 'border-t-indigo-600' },
  { id: 'Review', accent: 'border-t-purple-500' },
  { id: 'Changes Requested', accent: 'border-t-amber-500' },
  { id: 'Completed', accent: 'border-t-emerald-500' },
  { id: 'Blocked', accent: 'border-t-rose-500' },
];

export default function KanbanPage() {
  const [tasks, setTasks] = useState([]);
  const [projects, setProjects] = useState([]);
  const [teams, setTeams] = useState([]);
  const [filters, setFilters] = useState({ project: '', assignedTeam: '', priority: '' });
  const [draggedTaskId, setDraggedTaskId] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const [tRes, pRes, tmRes] = await Promise.all([
        api.get('/tasks', {
          params: {
            project: filters.project || undefined,
            assignedTeam: filters.assignedTeam || undefined,
            priority: filters.priority || undefined,
          },
        }),
        api.get('/projects'),
        api.get('/teams'),
      ]);
      setTasks(tRes.data.tasks || []);
      setProjects(pRes.data.projects || []);
      setTeams(tmRes.data.teams || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [filters]);

  const handleStatusMove = async (taskId, newStatus) => {
    // Optimistic UI update
    setTasks((prev) => prev.map((t) => (t._id === taskId ? { ...t, status: newStatus } : t)));
    try {
      await api.patch(`/tasks/${taskId}/status`, { status: newStatus });
    } catch {
      load();
    }
  };

  const onDropColumn = (e, colStatus) => {
    e.preventDefault();
    const taskId = e.dataTransfer.getData('text/plain') || draggedTaskId;
    if (taskId) {
      handleStatusMove(taskId, colStatus);
    }
    setDraggedTaskId(null);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <Columns3 className="w-6 h-6 text-indigo-600" /> Production Kanban Board
          </h1>
          <p className="text-sm text-slate-500">
            Drag and drop task cards across workflow stages — status updates sync automatically
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white p-3.5 rounded-2xl border border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <select
          value={filters.project}
          onChange={(e) => setFilters({ ...filters, project: e.target.value })}
          className="px-3 py-2 border border-slate-200 rounded-xl text-sm"
        >
          <option value="">All Projects</option>
          {projects.map((p) => (
            <option key={p._id} value={p._id}>{p.code} — {p.name}</option>
          ))}
        </select>
        <select
          value={filters.assignedTeam}
          onChange={(e) => setFilters({ ...filters, assignedTeam: e.target.value })}
          className="px-3 py-2 border border-slate-200 rounded-xl text-sm"
        >
          <option value="">All Teams</option>
          {teams.map((tm) => (
            <option key={tm._id} value={tm._id}>{tm.name}</option>
          ))}
        </select>
        <select
          value={filters.priority}
          onChange={(e) => setFilters({ ...filters, priority: e.target.value })}
          className="px-3 py-2 border border-slate-200 rounded-xl text-sm"
        >
          <option value="">All Priorities</option>
          {['Low', 'Medium', 'High', 'Critical'].map((p) => (
            <option key={p} value={p}>{p}</option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="h-96 bg-white rounded-2xl border border-slate-200 animate-pulse" />
      ) : (
        <div className="flex gap-4 overflow-x-auto pb-4">
          {COLUMNS.map((col) => {
            const colTasks = tasks.filter((t) => t.status === col.id);
            return (
              <div
                key={col.id}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => onDropColumn(e, col.id)}
                className={`w-72 shrink-0 bg-slate-100/80 rounded-2xl border border-slate-200 border-t-4 ${col.accent} flex flex-col max-h-[72vh]`}
              >
                <div className="px-4 py-3 flex items-center justify-between border-b border-slate-200/70 bg-white/60 rounded-t-xl">
                  <span className="text-xs font-bold text-slate-800">{col.id}</span>
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-200 text-slate-700">
                    {colTasks.length}
                  </span>
                </div>

                <div className="p-2.5 space-y-2.5 overflow-y-auto flex-1">
                  {colTasks.map((task) => {
                    const isOverdue =
                      task.status !== 'Completed' && dayjs(task.dueDate).isBefore(dayjs(), 'day');
                    return (
                      <div
                        key={task._id}
                        draggable
                        onDragStart={(e) => {
                          e.dataTransfer.setData('text/plain', task._id);
                          setDraggedTaskId(task._id);
                        }}
                        className={`bg-white p-3.5 rounded-xl border shadow-sm cursor-grab active:cursor-grabbing hover:border-indigo-300 transition-all ${
                          isOverdue ? 'border-rose-300 bg-rose-50/30' : 'border-slate-200'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-bold text-indigo-600">{task.taskCode}</span>
                          <StatusBadge value={task.priority} />
                        </div>
                        <h4 className="text-xs font-semibold text-slate-900 mt-1.5 leading-snug">
                          {task.title}
                        </h4>
                        <div className="text-[10px] text-slate-500 mt-1 truncate">
                          {task.project?.name}
                        </div>

                        <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between">
                          <div className="flex items-center gap-1.5 min-w-0">
                            {task.assignedTo ? (
                              <>
                                <Avatar
                                  name={task.assignedTo.name}
                                  color={task.assignedTo.avatarColor}
                                  size="xs"
                                />
                                <span className="text-[11px] text-slate-600 truncate max-w-[95px]">
                                  {task.assignedTo.name}
                                </span>
                              </>
                            ) : (
                              <span className="text-[11px] text-slate-400">Unassigned</span>
                            )}
                          </div>

                          <div
                            className={`flex items-center gap-1 text-[10px] font-medium ${
                              isOverdue ? 'text-rose-600 font-bold' : 'text-slate-500'
                            }`}
                          >
                            {isOverdue ? <AlertTriangle className="w-3 h-3" /> : <Calendar className="w-3 h-3" />}
                            {dayjs(task.dueDate).format('MMM D')}
                          </div>
                        </div>

                        {/* Quick keyboard/mobile status selector */}
                        <select
                          value={task.status}
                          onChange={(e) => handleStatusMove(task._id, e.target.value)}
                          className="mt-2 w-full text-[10px] px-2 py-1 rounded-lg bg-slate-50 border border-slate-200 text-slate-600"
                          aria-label={`Move ${task.taskCode}`}
                        >
                          {COLUMNS.map((c) => (
                            <option key={c.id} value={c.id}>Move to: {c.id}</option>
                          ))}
                        </select>
                      </div>
                    );
                  })}
                  {colTasks.length === 0 && (
                    <div className="py-8 text-center text-[11px] text-slate-400">Drop task here</div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
