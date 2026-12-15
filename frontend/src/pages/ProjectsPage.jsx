import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FolderKanban,
  Plus,
  Search,
  Calendar,
  DollarSign,
  Edit2,
  Trash2,
  Eye,
} from 'lucide-react';
import dayjs from 'dayjs';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { Modal, StatusBadge, Avatar, EmptyState } from '../components/UI';

const CATEGORIES = [
  '3D Modelling',
  'Animation',
  'Video Production',
  'Game Development',
  'UI/UX Design',
  'Software Development',
  'Immersive Technology',
];
const STATUSES = ['Planning', 'Active', 'On Hold', 'In Review', 'Completed', 'Cancelled'];
const PRIORITIES = ['Low', 'Medium', 'High', 'Critical'];

export default function ProjectsPage() {
  const { hasRole } = useAuth();
  const navigate = useNavigate();
  const canManage = hasRole('super_admin', 'project_manager');

  const [projects, setProjects] = useState([]);
  const [clients, setClients] = useState([]);
  const [teams, setTeams] = useState([]);
  const [managers, setManagers] = useState([]);
  const [filters, setFilters] = useState({ search: '', status: '', category: '' });
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [error, setError] = useState('');

  const [form, setForm] = useState({
    name: '',
    description: '',
    client: '',
    category: '3D Modelling',
    startDate: dayjs().format('YYYY-MM-DD'),
    expectedCompletionDate: dayjs().add(30, 'day').format('YYYY-MM-DD'),
    budget: 50000,
    projectManager: '',
    assignedTeams: [],
    priority: 'Medium',
    status: 'Planning',
  });

  const loadData = async () => {
    setLoading(true);
    try {
      const [pRes, cRes, tRes, uRes] = await Promise.all([
        api.get('/projects', { params: filters }),
        api.get('/clients'),
        api.get('/teams'),
        api.get('/users'),
      ]);
      setProjects(pRes.data.projects || []);
      setClients(cRes.data.clients || []);
      setTeams(tRes.data.teams || []);
      setManagers(
        (uRes.data.users || []).filter((u) => ['super_admin', 'project_manager'].includes(u.role))
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [filters]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      name: '',
      description: '',
      client: clients[0]?._id || '',
      category: '3D Modelling',
      startDate: dayjs().format('YYYY-MM-DD'),
      expectedCompletionDate: dayjs().add(30, 'day').format('YYYY-MM-DD'),
      budget: 75000,
      projectManager: managers[0]?._id || '',
      assignedTeams: [],
      priority: 'Medium',
      status: 'Active',
    });
    setError('');
    setModalOpen(true);
  };

  const openEdit = (p) => {
    setEditing(p);
    setForm({
      name: p.name,
      description: p.description || '',
      client: p.client?._id || p.client || '',
      category: p.category,
      startDate: dayjs(p.startDate).format('YYYY-MM-DD'),
      expectedCompletionDate: dayjs(p.expectedCompletionDate).format('YYYY-MM-DD'),
      budget: p.budget || 0,
      projectManager: p.projectManager?._id || p.projectManager || '',
      assignedTeams: (p.assignedTeams || []).map((t) => t._id || t),
      priority: p.priority,
      status: p.status,
    });
    setError('');
    setModalOpen(true);
  };

  const toggleTeam = (teamId) => {
    setForm((prev) => ({
      ...prev,
      assignedTeams: prev.assignedTeams.includes(teamId)
        ? prev.assignedTeams.filter((id) => id !== teamId)
        : [...prev.assignedTeams, teamId],
    }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setError('');
    try {
      if (editing) {
        await api.put(`/projects/${editing._id}`, form);
      } else {
        await api.post('/projects', form);
      }
      setModalOpen(false);
      loadData();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save project.');
    }
  };

  const handleDelete = async (p) => {
    if (!window.confirm(`Delete project "${p.name}" and all its tasks/deliverables?`)) return;
    try {
      await api.delete(`/projects/${p._id}`);
      loadData();
    } catch (err) {
      alert(err.response?.data?.message || 'Could not delete project.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Production Projects</h1>
          <p className="text-sm text-slate-500">
            Track full lifecycle deliverables, teams, milestones, and budgets
          </p>
        </div>
        {canManage && (
          <button
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-sm"
          >
            <Plus className="w-4 h-4" />
            New Project
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 grid grid-cols-1 sm:grid-cols-4 gap-3">
        <div className="relative sm:col-span-2">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            value={filters.search}
            onChange={(e) => setFilters({ ...filters, search: e.target.value })}
            placeholder="Search projects by name, code, or description..."
            className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>
        <select
          value={filters.category}
          onChange={(e) => setFilters({ ...filters, category: e.target.value })}
          className="px-3 py-2 border border-slate-200 rounded-xl text-sm"
        >
          <option value="">All Categories</option>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
        <select
          value={filters.status}
          onChange={(e) => setFilters({ ...filters, status: e.target.value })}
          className="px-3 py-2 border border-slate-200 rounded-xl text-sm"
        >
          <option value="">All Statuses</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 animate-pulse">
          {[1, 2].map((i) => <div key={i} className="h-60 bg-white rounded-2xl border border-slate-200" />)}
        </div>
      ) : projects.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title="No matching projects"
          description="Try clearing filters or create a new production project."
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {projects.map((p) => (
            <div key={p._id} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm hover:border-indigo-300 transition-all flex flex-col justify-between">
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-indigo-50 text-indigo-700">
                        {p.code}
                      </span>
                      <span className="text-xs font-medium text-slate-500">{p.category}</span>
                    </div>
                    <h3
                      onClick={() => navigate(`/projects/${p._id}`)}
                      className="text-lg font-bold text-slate-900 mt-1.5 hover:text-indigo-600 cursor-pointer"
                    >
                      {p.name}
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Client: <span className="font-semibold text-slate-700">{p.client?.companyName}</span>
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-1.5">
                    <StatusBadge value={p.status} />
                    <StatusBadge value={p.priority} />
                  </div>
                </div>

                {p.description && (
                  <p className="text-xs text-slate-600 mt-3 line-clamp-2">{p.description}</p>
                )}

                {/* Progress Bar */}
                <div className="mt-4">
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-medium text-slate-600">
                      Progress ({p.stats?.completedTasks || 0}/{p.stats?.totalTasks || 0} tasks)
                    </span>
                    <span className="font-bold text-slate-900">{p.stats?.progressPercent || 0}%</span>
                  </div>
                  <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-indigo-600 rounded-full transition-all"
                      style={{ width: `${p.stats?.progressPercent || 0}%` }}
                    />
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-3 gap-2 text-xs text-slate-600 bg-slate-50 p-3 rounded-xl">
                  <div className="flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-slate-400" />
                    <span>Due {dayjs(p.expectedCompletionDate).format('MMM D, YY')}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <DollarSign className="w-3.5 h-3.5 text-slate-400" />
                    <span>${Number(p.budget || 0).toLocaleString()}</span>
                  </div>
                  <div className="flex items-center gap-1.5 truncate">
                    <Avatar name={p.projectManager?.name} color={p.projectManager?.avatarColor} size="xs" />
                    <span className="truncate">{p.projectManager?.name}</span>
                  </div>
                </div>

                {p.assignedTeams?.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {p.assignedTeams.map((t) => (
                      <span
                        key={t._id}
                        className="text-[11px] px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 font-medium"
                      >
                        {t.name}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
                <button
                  onClick={() => navigate(`/projects/${p._id}`)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 hover:text-indigo-700"
                >
                  <Eye className="w-3.5 h-3.5" /> Open Project Hub
                </button>
                {canManage && (
                  <div className="flex gap-2">
                    <button
                      onClick={() => openEdit(p)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-100"
                    >
                      <Edit2 className="w-3.5 h-3.5" /> Edit
                    </button>
                    <button
                      onClick={() => handleDelete(p)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium text-rose-600 hover:bg-rose-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Delete
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Project' : 'Create Production Project'}
        subtitle="Define scope, dates, budget, and allocated studio teams"
      >
        {error && <div className="mb-3 p-3 bg-rose-50 text-rose-700 rounded-xl text-xs">{error}</div>}
        <form onSubmit={handleSave} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">Project Name *</label>
            <input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Client *</label>
            <select
              required
              value={form.client}
              onChange={(e) => setForm({ ...form, client: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
            >
              <option value="">Select Client</option>
              {clients.map((c) => (
                <option key={c._id} value={c._id}>{c.companyName}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Category *</label>
            <select
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
            >
              {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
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
            <label className="block text-xs font-semibold text-slate-700 mb-1">Expected Completion *</label>
            <input
              type="date"
              required
              value={form.expectedCompletionDate}
              onChange={(e) => setForm({ ...form, expectedCompletionDate: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Project Manager</label>
            <select
              value={form.projectManager}
              onChange={(e) => setForm({ ...form, projectManager: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
            >
              {managers.map((m) => <option key={m._id} value={m._id}>{m.name}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Budget (USD)</label>
            <input
              type="number"
              min="0"
              value={form.budget}
              onChange={(e) => setForm({ ...form, budget: Number(e.target.value) })}
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
            />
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
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">Assign Teams</label>
            <div className="flex flex-wrap gap-2">
              {teams.map((t) => {
                const selected = form.assignedTeams.includes(t._id);
                return (
                  <button
                    key={t._id}
                    type="button"
                    onClick={() => toggleTeam(t._id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors ${
                      selected
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {t.name}
                  </button>
                );
              })}
            </div>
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
          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700"
            >
              {editing ? 'Save Changes' : 'Create Project'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
