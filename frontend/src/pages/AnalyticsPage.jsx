import React, { useEffect, useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  LineChart,
  Line,
  Legend,
} from 'recharts';
import { BarChart3, Filter } from 'lucide-react';
import api from '../services/api';

const COLORS = ['#6366f1', '#0ea5e9', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#64748b'];

export default function AnalyticsPage() {
  const [data, setData] = useState(null);
  const [filters, setFilters] = useState({
    startDate: '',
    endDate: '',
    projectId: '',
    department: '',
    teamId: '',
    projectStatus: '',
  });
  const [loading, setLoading] = useState(true);

  const loadAnalytics = async () => {
    setLoading(true);
    try {
      const params = {};
      Object.entries(filters).forEach(([k, v]) => {
        if (v) params[k] = v;
      });
      const res = await api.get('/analytics/dashboard', { params });
      setData(res.data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAnalytics();
  }, [filters]);

  if (loading && !data) {
    return <div className="h-96 bg-white rounded-2xl border border-slate-200 animate-pulse" />;
  }

  const { kpis, charts, filtersMeta } = data;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
          <BarChart3 className="w-6 h-6 text-indigo-600" /> Production Analytics & Intelligence
        </h1>
        <p className="text-sm text-slate-500">
          Real-time MongoDB aggregations across projects, tasks, team capacity, and deadline variance
        </p>
      </div>

      {/* Filters Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 space-y-3">
        <div className="flex items-center gap-2 text-xs font-bold text-slate-700">
          <Filter className="w-4 h-4 text-indigo-600" /> Filter Live Analytics
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
          <input
            type="date"
            value={filters.startDate}
            onChange={(e) => setFilters({ ...filters, startDate: e.target.value })}
            className="px-3 py-2 border border-slate-200 rounded-xl"
            title="Start Date"
          />
          <input
            type="date"
            value={filters.endDate}
            onChange={(e) => setFilters({ ...filters, endDate: e.target.value })}
            className="px-3 py-2 border border-slate-200 rounded-xl"
            title="End Date"
          />
          <select
            value={filters.projectId}
            onChange={(e) => setFilters({ ...filters, projectId: e.target.value })}
            className="px-3 py-2 border border-slate-200 rounded-xl"
          >
            <option value="">All Projects</option>
            {filtersMeta.projects.map((p) => (
              <option key={p._id} value={p._id}>{p.code} — {p.name}</option>
            ))}
          </select>
          <select
            value={filters.department}
            onChange={(e) => setFilters({ ...filters, department: e.target.value })}
            className="px-3 py-2 border border-slate-200 rounded-xl"
          >
            <option value="">All Departments</option>
            {filtersMeta.departments.map((d) => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>
          <select
            value={filters.teamId}
            onChange={(e) => setFilters({ ...filters, teamId: e.target.value })}
            className="px-3 py-2 border border-slate-200 rounded-xl"
          >
            <option value="">All Teams</option>
            {filtersMeta.teams.map((t) => (
              <option key={t._id} value={t._id}>{t.name}</option>
            ))}
          </select>
          <select
            value={filters.projectStatus}
            onChange={(e) => setFilters({ ...filters, projectStatus: e.target.value })}
            className="px-3 py-2 border border-slate-200 rounded-xl"
          >
            <option value="">All Project Statuses</option>
            {['Planning', 'Active', 'On Hold', 'In Review', 'Completed', 'Cancelled'].map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
        {[
          { k: 'Projects', v: kpis.totalProjects },
          { k: 'Active', v: kpis.activeProjects },
          { k: 'Completed Proj', v: kpis.completedProjects },
          { k: 'Total Tasks', v: kpis.totalTasks },
          { k: 'Done Tasks', v: kpis.completedTasks },
          { k: 'Overdue', v: kpis.overdueTasks, red: true },
          { k: 'Pending Reviews', v: kpis.pendingReviews },
          { k: 'Staff', v: kpis.teamMembers },
        ].map((item) => (
          <div key={item.k} className="bg-white p-3.5 rounded-xl border border-slate-200">
            <div className="text-[11px] text-slate-500 font-medium">{item.k}</div>
            <div className={`text-xl font-extrabold mt-1 ${item.red ? 'text-rose-600' : 'text-slate-900'}`}>
              {item.v}
            </div>
          </div>
        ))}
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* 1. Project Completion % */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200">
          <h3 className="text-sm font-bold text-slate-900 mb-3">Project Completion Percentage</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.projectCompletion}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="code" tick={{ fontSize: 12 }} />
                <YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 12 }} />
                <Tooltip />
                <Bar dataKey="completionPercent" name="Completion %" fill="#6366f1" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 2. Tasks by Status */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200">
          <h3 className="text-sm font-bold text-slate-900 mb-3">Tasks by Workflow Status</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.tasksByStatus}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="status" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip />
                <Bar dataKey="count" name="Tasks" fill="#0ea5e9" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 3. Tasks by Priority */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200">
          <h3 className="text-sm font-bold text-slate-900 mb-3">Tasks by Priority</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={charts.tasksByPriority} dataKey="count" nameKey="priority" cx="50%" cy="50%" outerRadius={85} label>
                  {charts.tasksByPriority.map((_, idx) => (
                    <Cell key={idx} fill={COLORS[idx % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 4. Monthly Project & Task Completion */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200">
          <h3 className="text-sm font-bold text-slate-900 mb-3">Monthly Completion & Delivery Trend</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={charts.monthlyCompletion}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip />
                <Legend />
                <Line type="monotone" dataKey="scheduledTasks" name="Scheduled Tasks" stroke="#94a3b8" strokeWidth={2} />
                <Line type="monotone" dataKey="completedTasks" name="Completed Tasks" stroke="#10b981" strokeWidth={2.5} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 5. Team Workload Distribution */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200">
          <h3 className="text-sm font-bold text-slate-900 mb-3">Team Workload Distribution (Hours & Tasks)</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.teamWorkload}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip />
                <Legend />
                <Bar dataKey="activeTasks" name="Active Tasks" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                <Bar dataKey="completedTasks" name="Completed Tasks" fill="#10b981" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 6. Project Deadline Performance */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200">
          <h3 className="text-sm font-bold text-slate-900 mb-3">Project Deadline On-Track Rate (%)</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.deadlinePerformance}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                <YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 12 }} />
                <Tooltip />
                <Bar dataKey="onTrackPercent" name="On-Track Tasks %" fill="#8b5cf6" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* 7. Employee Task Performance Table */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h3 className="text-sm font-bold text-slate-900">Employee Task Performance & Utilization</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 uppercase text-[11px]">
              <tr>
                <th className="px-4 py-3">Employee</th>
                <th className="px-4 py-3">Department</th>
                <th className="px-4 py-3">Completed</th>
                <th className="px-4 py-3">Active</th>
                <th className="px-4 py-3">Overdue</th>
                <th className="px-4 py-3">On-Time Rate</th>
                <th className="px-4 py-3">Utilization</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {charts.employeePerformance.map((emp) => (
                <tr key={emp.userId} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-semibold text-slate-900">{emp.name}</td>
                  <td className="px-4 py-3 text-slate-600">{emp.department}</td>
                  <td className="px-4 py-3 font-bold text-emerald-600">{emp.completedTasks}</td>
                  <td className="px-4 py-3">{emp.activeTasks}</td>
                  <td className="px-4 py-3 font-bold text-rose-600">{emp.overdueTasks}</td>
                  <td className="px-4 py-3 font-semibold">{emp.onTimeRate}%</td>
                  <td className="px-4 py-3">
                    <span
                      className={`px-2 py-0.5 rounded-full font-bold ${
                        emp.isOverloaded
                          ? 'bg-rose-100 text-rose-700'
                          : 'bg-indigo-50 text-indigo-700'
                      }`}
                    >
                      {emp.utilizationPercent}% ({emp.activeHours}h/{emp.capacityHours}h)
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
