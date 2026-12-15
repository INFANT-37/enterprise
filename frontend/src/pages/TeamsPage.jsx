import React, { useEffect, useState } from 'react';
import { Users, Plus, AlertTriangle, Edit2, UserPlus, CheckCircle2 } from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { Avatar, Modal, StatusBadge } from '../components/UI';

export default function TeamsPage() {
  const { hasRole } = useAuth();
  const canManage = hasRole('super_admin', 'project_manager', 'team_lead');

  const [teams, setTeams] = useState([]);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);

  const [teamModal, setTeamModal] = useState(false);
  const [editingTeam, setEditingTeam] = useState(null);
  const [teamForm, setTeamForm] = useState({ name: '', department: '', description: '', lead: '', members: [] });

  const [empModal, setEmpModal] = useState(false);
  const [empForm, setEmpForm] = useState({
    name: '',
    email: '',
    department: '3D & Animation',
    designation: '3D Artist',
    skills: '',
    role: 'team_member',
    availability: 'Available',
    weeklyCapacityHours: 40,
  });
  const [error, setError] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const [tRes, uRes] = await Promise.all([api.get('/teams'), api.get('/users')]);
      setTeams(tRes.data.teams || []);
      setUsers((uRes.data.users || []).filter((u) => u.role !== 'client'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const openCreateTeam = () => {
    setEditingTeam(null);
    setTeamForm({ name: '', department: '3D & Animation', description: '', lead: '', members: [] });
    setError('');
    setTeamModal(true);
  };

  const openEditTeam = (team) => {
    setEditingTeam(team);
    setTeamForm({
      name: team.name,
      department: team.department,
      description: team.description || '',
      lead: team.lead?._id || '',
      members: (team.members || []).map((m) => m._id),
    });
    setError('');
    setTeamModal(true);
  };

  const toggleMember = (uid) => {
    setTeamForm((prev) => ({
      ...prev,
      members: prev.members.includes(uid)
        ? prev.members.filter((id) => id !== uid)
        : [...prev.members, uid],
    }));
  };

  const saveTeam = async (e) => {
    e.preventDefault();
    setError('');
    try {
      if (editingTeam) {
        await api.put(`/teams/${editingTeam._id}`, teamForm);
      } else {
        await api.post('/teams', teamForm);
      }
      setTeamModal(false);
      load();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed saving team.');
    }
  };

  const saveEmployee = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await api.post('/users', empForm);
      setEmpModal(false);
      setEmpForm({
        name: '',
        email: '',
        department: '3D & Animation',
        designation: '3D Artist',
        skills: '',
        role: 'team_member',
        availability: 'Available',
        weeklyCapacityHours: 40,
      });
      load();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed adding employee.');
    }
  };

  const overloadedUsers = users.filter((u) => u.isOverloaded);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Teams & Resource Workload</h1>
          <p className="text-sm text-slate-500">
            Organize creative & technical squads, track capacity utilization, and spot bottlenecks
          </p>
        </div>
        {canManage && (
          <div className="flex flex-wrap gap-2">
            {hasRole('super_admin', 'project_manager') && (
              <button
                onClick={() => {
                  setError('');
                  setEmpModal(true);
                }}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold"
              >
                <UserPlus className="w-4 h-4" /> Add Employee
              </button>
            )}
            <button
              onClick={openCreateTeam}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold"
            >
              <Plus className="w-4 h-4" /> Create Team
            </button>
          </div>
        )}
      </div>

      {/* Overloaded Alert Banner */}
      {overloadedUsers.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <h4 className="text-xs font-bold text-amber-900">
              Workload Alert: {overloadedUsers.length} Team Member(s) Overloaded (&ge;90% capacity or &ge;8 active tasks)
            </h4>
            <div className="flex flex-wrap gap-2 mt-2">
              {overloadedUsers.map((u) => (
                <span
                  key={u._id}
                  className="text-[11px] px-2.5 py-1 rounded-full bg-white border border-amber-300 text-amber-900 font-semibold"
                >
                  {u.name} — {u.utilizationPercent}% ({u.activeTaskCount} tasks / {u.activeEstimatedHours}h)
                </span>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Teams Cards */}
      {loading ? (
        <div className="h-48 bg-white rounded-2xl border border-slate-200 animate-pulse" />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {teams.map((team) => (
            <div key={team._id} className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between shadow-sm">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-indigo-600">
                      {team.department}
                    </span>
                    <h3 className="text-base font-bold text-slate-900 mt-0.5">{team.name}</h3>
                  </div>
                  {canManage && (
                    <button
                      onClick={() => openEditTeam(team)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-slate-100"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
                <p className="text-xs text-slate-500 mt-1">{team.description}</p>

                {team.lead && (
                  <div className="mt-4 p-2.5 rounded-xl bg-indigo-50/70 border border-indigo-100 flex items-center gap-2.5">
                    <Avatar name={team.lead.name} color={team.lead.avatarColor} size="xs" />
                    <div className="min-w-0">
                      <div className="text-[10px] font-bold uppercase text-indigo-600">Team Lead</div>
                      <div className="text-xs font-semibold text-slate-900 truncate">{team.lead.name}</div>
                    </div>
                  </div>
                )}

                <div className="mt-4 space-y-2.5">
                  <div className="text-xs font-semibold text-slate-700 flex justify-between">
                    <span>Members ({team.members?.length || 0})</span>
                    <span>{team.activeTaskCount} active tasks</span>
                  </div>
                  {(team.members || []).map((m) => (
                    <div key={m._id} className="p-2.5 rounded-xl border border-slate-100 bg-slate-50">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <Avatar name={m.name} color={m.avatarColor} size="xs" />
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-slate-900 truncate">{m.name}</div>
                            <div className="text-[10px] text-slate-500 truncate">{m.designation}</div>
                          </div>
                        </div>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            m.isOverloaded
                              ? 'bg-rose-100 text-rose-700'
                              : m.utilizationPercent >= 70
                              ? 'bg-amber-100 text-amber-700'
                              : 'bg-emerald-100 text-emerald-700'
                          }`}
                        >
                          {m.utilizationPercent}%
                        </span>
                      </div>
                      <div className="w-full h-1.5 bg-slate-200 rounded-full mt-2 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            m.isOverloaded ? 'bg-rose-500' : m.utilizationPercent >= 70 ? 'bg-amber-500' : 'bg-emerald-500'
                          }`}
                          style={{ width: `${Math.min(100, m.utilizationPercent)}%` }}
                        />
                      </div>
                      <div className="flex justify-between text-[10px] text-slate-400 mt-1">
                        <span>{m.activeTaskCount} active tasks</span>
                        <span>{m.estimatedHours}h / {m.weeklyCapacityHours || 40}h</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Employee Directory & Individual Workload Matrix */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Users className="w-4 h-4 text-indigo-600" /> Employee Capacity & Task Allocation Matrix
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 uppercase text-[11px]">
              <tr>
                <th className="px-4 py-3">Employee</th>
                <th className="px-4 py-3">Department & Skills</th>
                <th className="px-4 py-3">Availability</th>
                <th className="px-4 py-3">Projects</th>
                <th className="px-4 py-3">Active Tasks</th>
                <th className="px-4 py-3">Workload</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((u) => (
                <tr key={u._id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2.5">
                      <Avatar name={u.name} color={u.avatarColor} size="sm" />
                      <div>
                        <div className="font-semibold text-slate-900">{u.name}</div>
                        <div className="text-[11px] text-slate-500">{u.designation}</div>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-medium text-slate-800">{u.department}</div>
                    <div className="flex flex-wrap gap-1 mt-1">
                      {(u.skills || []).slice(0, 3).map((s) => (
                        <span key={s} className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px]">
                          {s}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge value={u.availability || 'Available'} />
                  </td>
                  <td className="px-4 py-3 text-slate-600">
                    {(u.assignedProjects || []).map((p) => p.code).join(', ') || '-'}
                  </td>
                  <td className="px-4 py-3 font-semibold text-slate-900">{u.activeTaskCount || 0}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <div className="w-24 h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            u.isOverloaded ? 'bg-rose-500' : 'bg-indigo-600'
                          }`}
                          style={{ width: `${Math.min(100, u.utilizationPercent || 0)}%` }}
                        />
                      </div>
                      <span className={`font-bold ${u.isOverloaded ? 'text-rose-600' : 'text-slate-700'}`}>
                        {u.utilizationPercent || 0}%
                      </span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create/Edit Team Modal */}
      <Modal open={teamModal} onClose={() => setTeamModal(false)} title={editingTeam ? 'Edit Team' : 'Create Team'}>
        {error && <div className="mb-3 p-3 bg-rose-50 text-rose-700 rounded-xl text-xs">{error}</div>}
        <form onSubmit={saveTeam} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Team Name *</label>
              <input
                required
                value={teamForm.name}
                onChange={(e) => setTeamForm({ ...teamForm, name: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Department *</label>
              <input
                required
                value={teamForm.department}
                onChange={(e) => setTeamForm({ ...teamForm, department: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Team Lead</label>
            <select
              value={teamForm.lead}
              onChange={(e) => setTeamForm({ ...teamForm, lead: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
            >
              <option value="">Select Team Lead</option>
              {users.map((u) => (
                <option key={u._id} value={u._id}>{u.name} ({u.designation})</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Assign Members</label>
            <div className="max-h-40 overflow-y-auto border border-slate-200 rounded-xl p-2 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {users.map((u) => {
                const selected = teamForm.members.includes(u._id);
                return (
                  <button
                    key={u._id}
                    type="button"
                    onClick={() => toggleMember(u._id)}
                    className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs text-left ${
                      selected ? 'bg-indigo-50 text-indigo-800 border border-indigo-200' : 'hover:bg-slate-50'
                    }`}
                  >
                    <span className="truncate">{u.name}</span>
                    {selected && <CheckCircle2 className="w-3.5 h-3.5 text-indigo-600 shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Description</label>
            <textarea
              rows={2}
              value={teamForm.description}
              onChange={(e) => setTeamForm({ ...teamForm, description: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setTeamModal(false)} className="px-4 py-2 rounded-xl border text-xs font-semibold">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold">
              Save Team
            </button>
          </div>
        </form>
      </Modal>

      {/* Add Employee Modal */}
      <Modal open={empModal} onClose={() => setEmpModal(false)} title="Add Studio Employee">
        {error && <div className="mb-3 p-3 bg-rose-50 text-rose-700 rounded-xl text-xs">{error}</div>}
        <form onSubmit={saveEmployee} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name *</label>
            <input
              required
              value={empForm.name}
              onChange={(e) => setEmpForm({ ...empForm, name: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Email *</label>
            <input
              type="email"
              required
              value={empForm.email}
              onChange={(e) => setEmpForm({ ...empForm, email: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Department</label>
            <input
              value={empForm.department}
              onChange={(e) => setEmpForm({ ...empForm, department: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Designation</label>
            <input
              value={empForm.designation}
              onChange={(e) => setEmpForm({ ...empForm, designation: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Role</label>
            <select
              value={empForm.role}
              onChange={(e) => setEmpForm({ ...empForm, role: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
            >
              <option value="team_member">Developer / Designer / Artist</option>
              <option value="team_lead">Team Lead</option>
              <option value="project_manager">Project Manager</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Weekly Capacity (hrs)</label>
            <input
              type="number"
              value={empForm.weeklyCapacityHours}
              onChange={(e) => setEmpForm({ ...empForm, weeklyCapacityHours: Number(e.target.value) })}
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">Skills (comma separated)</label>
            <input
              value={empForm.skills}
              onChange={(e) => setEmpForm({ ...empForm, skills: e.target.value })}
              placeholder="Blender, ZBrush, React, Shaders"
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
            />
          </div>
          <div className="sm:col-span-2 flex justify-end gap-2">
            <button type="button" onClick={() => setEmpModal(false)} className="px-4 py-2 rounded-xl border text-xs font-semibold">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold">
              Add Employee
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
