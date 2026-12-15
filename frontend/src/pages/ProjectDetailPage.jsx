import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  Flag,
  CheckCircle2,
  GanttChartSquare,
  Plus,
} from 'lucide-react';
import dayjs from 'dayjs';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { StatusBadge, Avatar, Modal } from '../components/UI';

export default function ProjectDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { hasRole } = useAuth();
  const canManage = hasRole('super_admin', 'project_manager');

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [msModal, setMsModal] = useState(false);
  const [msForm, setMsForm] = useState({ title: '', description: '', dueDate: dayjs().add(14, 'day').format('YYYY-MM-DD') });

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.get(`/projects/${id}`);
      setData(res.data);
    } catch {
      navigate('/projects');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [id]);

  const handleCreateMilestone = async (e) => {
    e.preventDefault();
    await api.post(`/projects/${id}/milestones`, msForm);
    setMsModal(false);
    setMsForm({ title: '', description: '', dueDate: dayjs().add(14, 'day').format('YYYY-MM-DD') });
    load();
  };

  const handleApproveMilestone = async (msId) => {
    await api.patch(`/projects/milestones/${msId}/approve`);
    load();
  };

  if (loading || !data) return <div className="p-10 text-center text-sm text-slate-500">Loading project hub...</div>;

  const { project, tasks, milestones, deliverables } = data;

  return (
    <div className="space-y-6">
      <button
        onClick={() => navigate('/projects')}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-indigo-600"
      >
        <ArrowLeft className="w-4 h-4" /> Back to Projects
      </button>

      {/* Header Card */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-lg bg-indigo-50 text-indigo-700 text-xs font-bold">
                {project.code}
              </span>
              <span className="text-xs font-medium text-slate-500">{project.category}</span>
              <StatusBadge value={project.status} />
              <StatusBadge value={project.priority} />
            </div>
            <h1 className="text-2xl font-bold text-slate-900 mt-2">{project.name}</h1>
            <p className="text-sm text-slate-600 mt-1 max-w-3xl">{project.description}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => navigate(`/timeline?project=${project._id}`)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold"
            >
              <GanttChartSquare className="w-4 h-4" />
              Gantt & Delay Analysis
            </button>
            <button
              onClick={() => navigate('/kanban')}
              className="px-4 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Kanban View
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 mt-6 pt-5 border-t border-slate-100 text-xs">
          <div>
            <span className="text-slate-400 block">Client</span>
            <span className="font-semibold text-slate-900">{project.client?.companyName}</span>
          </div>
          <div>
            <span className="text-slate-400 block">Project Manager</span>
            <span className="font-semibold text-slate-900">{project.projectManager?.name}</span>
          </div>
          <div>
            <span className="text-slate-400 block">Baseline Target</span>
            <span className="font-semibold text-slate-900">
              {dayjs(project.baselineCompletionDate || project.expectedCompletionDate).format('MMM D, YYYY')}
            </span>
          </div>
          <div>
            <span className="text-slate-400 block">Current Completion</span>
            <span className="font-semibold text-indigo-700">
              {dayjs(project.expectedCompletionDate).format('MMM D, YYYY')}
            </span>
          </div>
          <div>
            <span className="text-slate-400 block">Completion</span>
            <span className="font-bold text-slate-900">{project.stats?.progressPercent}% ({project.stats?.completedTasks}/{project.stats?.totalTasks})</span>
          </div>
        </div>
      </div>

      {/* Milestones & Deliverables */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Flag className="w-4 h-4 text-indigo-600" /> Project Milestones
            </h3>
            {canManage && (
              <button
                onClick={() => setMsModal(true)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline"
              >
                <Plus className="w-3.5 h-3.5" /> Add Milestone
              </button>
            )}
          </div>
          <div className="space-y-3">
            {milestones.map((m) => (
              <div key={m._id} className="p-3.5 rounded-xl border border-slate-200 flex items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-bold text-slate-900">{m.title}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-2">
                    <Calendar className="w-3 h-3" /> Due {dayjs(m.dueDate).format('MMM D, YYYY')}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge value={m.status} />
                  {canManage && m.status !== 'Approved' && (
                    <button
                      onClick={() => handleApproveMilestone(m._id)}
                      className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-semibold hover:bg-emerald-700 flex items-center gap-1"
                    >
                      <CheckCircle2 className="w-3 h-3" /> Approve
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold text-slate-900">Deliverables & Version Status</h3>
            <button onClick={() => navigate('/reviews')} className="text-xs font-semibold text-indigo-600">
              Open Review Center →
            </button>
          </div>
          <div className="space-y-3">
            {deliverables.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">No deliverables uploaded yet.</p>
            ) : (
              deliverables.map((d) => (
                <div key={d._id} className="p-3.5 rounded-xl border border-slate-200 flex items-center justify-between">
                  <div>
                    <div className="text-xs font-bold text-slate-900">{d.title}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Version v{d.currentVersion} • By {d.uploadedBy?.name}
                    </div>
                  </div>
                  <StatusBadge value={d.status} />
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Project Task Table */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900">Project Task Schedule ({tasks.length})</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 uppercase text-[11px]">
              <tr>
                <th className="px-4 py-3">Code</th>
                <th className="px-4 py-3">Task</th>
                <th className="px-4 py-3">Assignee</th>
                <th className="px-4 py-3">Team</th>
                <th className="px-4 py-3">Priority</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Due Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {tasks.map((t) => (
                <tr key={t._id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-bold text-indigo-600">{t.taskCode}</td>
                  <td className="px-4 py-3 font-medium text-slate-900">{t.title}</td>
                  <td className="px-4 py-3">
                    {t.assignedTo ? (
                      <div className="flex items-center gap-2">
                        <Avatar name={t.assignedTo.name} color={t.assignedTo.avatarColor} size="xs" />
                        <span>{t.assignedTo.name}</span>
                      </div>
                    ) : (
                      'Unassigned'
                    )}
                  </td>
                  <td className="px-4 py-3 text-slate-600">{t.assignedTeam?.name || '-'}</td>
                  <td className="px-4 py-3"><StatusBadge value={t.priority} /></td>
                  <td className="px-4 py-3"><StatusBadge value={t.status} /></td>
                  <td className="px-4 py-3 text-slate-600">{dayjs(t.dueDate).format('MMM D, YYYY')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Modal open={msModal} onClose={() => setMsModal(false)} title="Add Project Milestone">
        <form onSubmit={handleCreateMilestone} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Milestone Title *</label>
            <input
              required
              value={msForm.title}
              onChange={(e) => setMsForm({ ...msForm, title: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Due Date *</label>
            <input
              type="date"
              required
              value={msForm.dueDate}
              onChange={(e) => setMsForm({ ...msForm, dueDate: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Description</label>
            <textarea
              rows={2}
              value={msForm.description}
              onChange={(e) => setMsForm({ ...msForm, description: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setMsModal(false)} className="px-4 py-2 rounded-xl border text-xs font-semibold">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold">
              Save Milestone
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
