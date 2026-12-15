import React, { useEffect, useState } from 'react';
import {
  CheckSquare,
  Plus,
  Search,
  AlertCircle,
  Link2,
  MessageSquare,
  Paperclip,
  Clock,
  Trash2,
  History,
  Download,
} from 'lucide-react';
import dayjs from 'dayjs';
import api, { downloadAuthenticatedFile } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { Avatar, Modal, StatusBadge, EmptyState } from '../components/UI';

const STATUSES = ['Backlog', 'To Do', 'In Progress', 'Review', 'Changes Requested', 'Completed', 'Blocked'];
const PRIORITIES = ['Low', 'Medium', 'High', 'Critical'];

export default function TasksPage() {
  const { hasRole } = useAuth();
  const canCreate = hasRole('super_admin', 'project_manager', 'team_lead');

  const [tasks, setTasks] = useState([]);
  const [projects, setProjects] = useState([]);
  const [teams, setTeams] = useState([]);
  const [users, setUsers] = useState([]);
  const [filters, setFilters] = useState({ search: '', project: '', status: '', priority: '', overdue: false });
  const [loading, setLoading] = useState(true);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({
    title: '',
    description: '',
    project: '',
    assignedTo: '',
    assignedTeam: '',
    priority: 'Medium',
    status: 'To Do',
    startDate: dayjs().format('YYYY-MM-DD'),
    dueDate: dayjs().add(5, 'day').format('YYYY-MM-DD'),
    estimatedHours: 8,
    actualHours: 0,
  });

  const [detailTask, setDetailTask] = useState(null);
  const [detailData, setDetailData] = useState(null);
  const [newDepId, setNewDepId] = useState('');
  const [depError, setDepError] = useState('');
  const [commentText, setCommentText] = useState('');

  const loadAll = async () => {
    setLoading(true);
    try {
      const params = {
        search: filters.search || undefined,
        project: filters.project || undefined,
        status: filters.status || undefined,
        priority: filters.priority || undefined,
        overdue: filters.overdue ? 'true' : undefined,
      };
      const [tRes, pRes, tmRes, uRes] = await Promise.all([
        api.get('/tasks', { params }),
        api.get('/projects'),
        api.get('/teams'),
        api.get('/users'),
      ]);
      setTasks(tRes.data.tasks || []);
      setProjects(pRes.data.projects || []);
      setTeams(tmRes.data.teams || []);
      setUsers((uRes.data.users || []).filter((u) => u.role !== 'client'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [filters]);

  const openDetail = async (taskId) => {
    const { data } = await api.get(`/tasks/${taskId}`);
    setDetailTask(data.task);
    setDetailData(data);
    setDepError('');
    setNewDepId('');
  };

  const openCreate = () => {
    setEditing(null);
    setForm({
      title: '',
      description: '',
      project: projects[0]?._id || '',
      assignedTo: users[0]?._id || '',
      assignedTeam: teams[0]?._id || '',
      priority: 'Medium',
      status: 'To Do',
      startDate: dayjs().format('YYYY-MM-DD'),
      dueDate: dayjs().add(5, 'day').format('YYYY-MM-DD'),
      estimatedHours: 8,
      actualHours: 0,
    });
    setFormOpen(true);
  };

  const openEdit = (t) => {
    setEditing(t);
    setForm({
      title: t.title,
      description: t.description || '',
      project: t.project?._id || t.project,
      assignedTo: t.assignedTo?._id || t.assignedTo || '',
      assignedTeam: t.assignedTeam?._id || t.assignedTeam || '',
      priority: t.priority,
      status: t.status,
      startDate: dayjs(t.startDate).format('YYYY-MM-DD'),
      dueDate: dayjs(t.dueDate).format('YYYY-MM-DD'),
      estimatedHours: t.estimatedHours || 8,
      actualHours: t.actualHours || 0,
    });
    setFormOpen(true);
  };

  const saveTask = async (e) => {
    e.preventDefault();
    if (editing) {
      await api.put(`/tasks/${editing._id}`, form);
    } else {
      await api.post('/tasks', form);
    }
    setFormOpen(false);
    loadAll();
    if (detailTask && editing && detailTask._id === editing._id) {
      openDetail(editing._id);
    }
  };

  const deleteTask = async (id) => {
    if (!window.confirm('Delete this task and its dependency links?')) return;
    await api.delete(`/tasks/${id}`);
    setDetailTask(null);
    loadAll();
  };

  const handleAddDependency = async () => {
    if (!newDepId || !detailTask) return;
    setDepError('');
    try {
      await api.post(`/tasks/${detailTask._id}/dependencies`, { dependsOnId: newDepId });
      await openDetail(detailTask._id);
      loadAll();
    } catch (err) {
      setDepError(err.response?.data?.message || 'Failed to add dependency.');
    }
  };

  const handleRemoveDependency = async (depId) => {
    await api.delete(`/tasks/${detailTask._id}/dependencies/${depId}`);
    await openDetail(detailTask._id);
    loadAll();
  };

  const handleAddComment = async (e) => {
    e.preventDefault();
    if (!commentText.trim()) return;
    await api.post(`/tasks/${detailTask._id}/comments`, { content: commentText });
    setCommentText('');
    openDetail(detailTask._id);
  };

  const handleAttachmentUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file || !detailTask) return;
    const fd = new FormData();
    fd.append('file', file);
    await api.post(`/tasks/${detailTask._id}/attachments`, fd);
    openDetail(detailTask._id);
  };

  const sameProjectTasks = detailTask
    ? tasks.filter(
        (t) =>
          String(t.project?._id || t.project) === String(detailTask.project?._id || detailTask.project) &&
          String(t._id) !== String(detailTask._id)
      )
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Task Management</h1>
          <p className="text-sm text-slate-500">
            Assign work, manage dependencies, log hours, and track overdue deliverables ({tasks.length} tasks)
          </p>
        </div>
        {canCreate && (
          <button
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-sm"
          >
            <Plus className="w-4 h-4" /> Create Task
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
        <div className="relative lg:col-span-2">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            value={filters.search}
            onChange={(e) => setFilters({ ...filters, search: e.target.value })}
            placeholder="Search task code or title..."
            className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-xl text-sm outline-none"
          />
        </div>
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
          value={filters.status}
          onChange={(e) => setFilters({ ...filters, status: e.target.value })}
          className="px-3 py-2 border border-slate-200 rounded-xl text-sm"
        >
          <option value="">All Statuses</option>
          {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <select
          value={filters.priority}
          onChange={(e) => setFilters({ ...filters, priority: e.target.value })}
          className="px-3 py-2 border border-slate-200 rounded-xl text-sm"
        >
          <option value="">All Priorities</option>
          {PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}
        </select>
        <button
          type="button"
          onClick={() => setFilters({ ...filters, overdue: !filters.overdue })}
          className={`px-3 py-2 rounded-xl text-xs font-semibold border transition-colors flex items-center justify-center gap-1.5 ${
            filters.overdue
              ? 'bg-rose-600 text-white border-rose-600'
              : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
          }`}
        >
          <AlertCircle className="w-3.5 h-3.5" /> Overdue Only
        </button>
      </div>

      {/* Tasks Table */}
      {loading ? (
        <div className="h-64 bg-white rounded-2xl border border-slate-200 animate-pulse" />
      ) : tasks.length === 0 ? (
        <EmptyState icon={CheckSquare} title="No tasks match current filters" description="Adjust filters or create a new task." />
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase text-[11px] border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3">Code</th>
                  <th className="px-4 py-3">Title & Project</th>
                  <th className="px-4 py-3">Assignee</th>
                  <th className="px-4 py-3">Priority</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Hours</th>
                  <th className="px-4 py-3">Dependencies</th>
                  <th className="px-4 py-3">Due Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {tasks.map((t) => {
                  const isOverdue = t.status !== 'Completed' && dayjs(t.dueDate).isBefore(dayjs(), 'day');
                  return (
                    <tr
                      key={t._id}
                      onClick={() => openDetail(t._id)}
                      className="hover:bg-indigo-50/40 cursor-pointer transition-colors"
                    >
                      <td className="px-4 py-3 font-bold text-indigo-600 whitespace-nowrap">{t.taskCode}</td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900">{t.title}</div>
                        <div className="text-[11px] text-slate-500">{t.project?.name}</div>
                      </td>
                      <td className="px-4 py-3">
                        {t.assignedTo ? (
                          <div className="flex items-center gap-2">
                            <Avatar name={t.assignedTo.name} color={t.assignedTo.avatarColor} size="xs" />
                            <span className="whitespace-nowrap">{t.assignedTo.name}</span>
                          </div>
                        ) : (
                          <span className="text-slate-400">Unassigned</span>
                        )}
                      </td>
                      <td className="px-4 py-3"><StatusBadge value={t.priority} /></td>
                      <td className="px-4 py-3"><StatusBadge value={t.status} /></td>
                      <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                        {t.actualHours || 0}h / {t.estimatedHours || 0}h
                      </td>
                      <td className="px-4 py-3">
                        {t.dependencies?.length > 0 ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[11px]">
                            <Link2 className="w-3 h-3" /> {t.dependencies.length}
                          </span>
                        ) : (
                          <span className="text-slate-300">-</span>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className={isOverdue ? 'text-rose-600 font-bold' : 'text-slate-600'}>
                          {dayjs(t.dueDate).format('MMM D, YYYY')}
                        </span>
                        {isOverdue && <span className="block text-[10px] text-rose-500 font-semibold">OVERDUE</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Task Create/Edit Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? `Edit ${editing.taskCode}` : 'Create Production Task'}
      >
        <form onSubmit={saveTask} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">Task Title *</label>
            <input
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Project *</label>
            <select
              required
              value={form.project}
              onChange={(e) => setForm({ ...form, project: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
            >
              {projects.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Assigned Team</label>
            <select
              value={form.assignedTeam}
              onChange={(e) => setForm({ ...form, assignedTeam: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
            >
              <option value="">None</option>
              {teams.map((tm) => <option key={tm._id} value={tm._id}>{tm.name}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Assigned Employee</label>
            <select
              value={form.assignedTo}
              onChange={(e) => setForm({ ...form, assignedTo: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
            >
              <option value="">Unassigned</option>
              {users.map((u) => <option key={u._id} value={u._id}>{u.name} ({u.designation})</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Priority</label>
            <select
              value={form.priority}
              onChange={(e) => setForm({ ...form, priority: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
            >
              {PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Status</label>
            <select
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
            >
              {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Est. Hours</label>
              <input
                type="number"
                min="0.5"
                step="0.5"
                value={form.estimatedHours}
                onChange={(e) => setForm({ ...form, estimatedHours: Number(e.target.value) })}
                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Actual Hours</label>
              <input
                type="number"
                min="0"
                step="0.5"
                value={form.actualHours}
                onChange={(e) => setForm({ ...form, actualHours: Number(e.target.value) })}
                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Start Date *</label>
            <input
              type="date"
              required
              value={form.startDate}
              onChange={(e) => setForm({ ...form, startDate: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Due Date *</label>
            <input
              type="date"
              required
              value={form.dueDate}
              onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">Description</label>
            <textarea
              rows={3}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
            />
          </div>
          <div className="sm:col-span-2 flex justify-end gap-2">
            <button type="button" onClick={() => setFormOpen(false)} className="px-4 py-2 rounded-xl border text-xs font-semibold">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold">
              {editing ? 'Update Task' : 'Create Task'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Task Details Drawer/Modal with Dependencies, Comments, Attachments, History */}
      <Modal
        open={Boolean(detailTask)}
        onClose={() => setDetailTask(null)}
        title={detailTask ? `${detailTask.taskCode} — ${detailTask.title}` : ''}
        subtitle={detailTask?.project?.name}
        maxWidth="max-w-3xl"
      >
        {detailTask && detailData && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <StatusBadge value={detailTask.status} />
                <StatusBadge value={detailTask.priority} />
                <span className="text-xs text-slate-500 flex items-center gap-1 ml-2">
                  <Clock className="w-3.5 h-3.5" />
                  {detailTask.actualHours || 0}h logged / {detailTask.estimatedHours || 0}h est.
                </span>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => openEdit(detailTask)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold hover:bg-slate-50"
                >
                  Edit & Log Time
                </button>
                {canCreate && (
                  <button
                    onClick={() => deleteTask(detailTask._id)}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold text-rose-600 hover:bg-rose-50 flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Delete
                  </button>
                )}
              </div>
            </div>

            <p className="text-sm text-slate-700">{detailTask.description || 'No description provided.'}</p>

            {/* Dependencies Section (with Cycle Detection) */}
            <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
              <h4 className="text-xs font-bold text-slate-900 flex items-center gap-1.5 mb-2">
                <Link2 className="w-4 h-4 text-indigo-600" /> Predecessor Dependencies (DAG Protected)
              </h4>
              {depError && (
                <div className="mb-2 p-2 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
                  {depError}
                </div>
              )}
              <div className="flex flex-wrap gap-2 mb-3">
                {detailData.dependencies.map((d) => (
                  <span
                    key={d._id}
                    className="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-xs"
                  >
                    <span className="font-bold text-indigo-600">{d.dependsOn?.taskCode}</span>
                    <span>{d.dependsOn?.title}</span>
                    {canCreate && (
                      <button
                        onClick={() => handleRemoveDependency(d._id)}
                        className="text-rose-500 hover:text-rose-700 font-bold"
                      >
                        ×
                      </button>
                    )}
                  </span>
                ))}
                {detailData.dependencies.length === 0 && (
                  <span className="text-xs text-slate-400">No upstream dependencies.</span>
                )}
              </div>
              {canCreate && (
                <div className="flex gap-2">
                  <select
                    value={newDepId}
                    onChange={(e) => setNewDepId(e.target.value)}
                    className="flex-1 px-3 py-1.5 border border-slate-300 rounded-lg text-xs bg-white"
                  >
                    <option value="">Select predecessor task...</option>
                    {sameProjectTasks.map((pt) => (
                      <option key={pt._id} value={pt._id}>
                        {pt.taskCode} — {pt.title}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={handleAddDependency}
                    className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold"
                  >
                    Link Dependency
                  </button>
                </div>
              )}
            </div>

            {/* Attachments */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <h4 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                  <Paperclip className="w-4 h-4 text-slate-500" /> Attachments ({detailTask.attachments?.length || 0})
                </h4>
                <label className="cursor-pointer text-xs font-semibold text-indigo-600 hover:underline">
                  + Upload File
                  <input type="file" className="hidden" onChange={handleAttachmentUpload} />
                </label>
              </div>
              <div className="space-y-1.5">
                {(detailTask.attachments || []).map((att, idx) => (
                  <div key={idx} className="flex items-center justify-between p-2 rounded-lg bg-slate-50 border text-xs">
                    <span className="font-medium text-slate-700">{att.fileName}</span>
                    <button
                      onClick={() => downloadAuthenticatedFile(att.fileUrl.replace('/api', ''), att.fileName)}
                      className="text-indigo-600 font-semibold flex items-center gap-1"
                    >
                      <Download className="w-3.5 h-3.5" /> Download
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Comments */}
            <div>
              <h4 className="text-xs font-bold text-slate-900 flex items-center gap-1.5 mb-2">
                <MessageSquare className="w-4 h-4 text-slate-500" /> Comments ({detailData.comments?.length || 0})
              </h4>
              <div className="space-y-2 max-h-40 overflow-y-auto mb-3">
                {detailData.comments.map((c) => (
                  <div key={c._id} className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 text-xs">
                    <div className="flex justify-between font-semibold text-slate-800">
                      <span>{c.author?.name}</span>
                      <span className="text-[10px] text-slate-400">{dayjs(c.createdAt).format('MMM D, HH:mm')}</span>
                    </div>
                    <p className="text-slate-600 mt-1">{c.content}</p>
                  </div>
                ))}
              </div>
              <form onSubmit={handleAddComment} className="flex gap-2">
                <input
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  placeholder="Write a comment or production note..."
                  className="flex-1 px-3 py-2 border border-slate-300 rounded-xl text-xs"
                />
                <button type="submit" className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold">
                  Post
                </button>
              </form>
            </div>

            {/* Task History */}
            <div>
              <h4 className="text-xs font-bold text-slate-900 flex items-center gap-1.5 mb-2">
                <History className="w-4 h-4 text-slate-500" /> Change History
              </h4>
              <div className="space-y-1 max-h-32 overflow-y-auto text-[11px] text-slate-500">
                {(detailTask.history || []).slice().reverse().map((h, i) => (
                  <div key={i} className="flex justify-between py-1 border-b border-slate-100">
                    <span>
                      <strong>{h.field}</strong>: {String(h.oldValue || 'none')} → <strong>{String(h.newValue)}</strong>
                    </span>
                    <span>{dayjs(h.changedAt).format('MMM D, HH:mm')}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
