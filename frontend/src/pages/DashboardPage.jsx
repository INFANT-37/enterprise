import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FolderKanban,
  CheckCircle2,
  AlertTriangle,
  Clock,
  ClipboardCheck,
  Users,
  Activity,
  ArrowUpRight,
  Zap,
} from 'lucide-react';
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
} from 'recharts';
import dayjs from 'dayjs';
import api from '../services/api';
import { useAuth, ROLE_LABELS } from '../context/AuthContext';
import { StatusBadge, Avatar } from '../components/UI';

const PIE_COLORS = ['#64748b', '#0ea5e9', '#6366f1', '#a855f7', '#f59e0b', '#10b981', '#ef4444'];

export default function DashboardPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [analytics, setAnalytics] = useState(null);
  const [myTasks, setMyTasks] = useState([]);
  const [pendingReviews, setPendingReviews] = useState([]);
  const [recentActivity, setRecentActivity] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        const [anRes, tasksRes, revRes, actRes] = await Promise.all([
          api.get('/analytics/dashboard'),
          api.get('/tasks'),
          api.get('/reviews?decision=Pending'),
          api.get('/system/activity?limit=8'),
        ]);
        setAnalytics(anRes.data);
        const allTasks = tasksRes.data.tasks || [];
        const personal =
          user?.role === 'team_member'
            ? allTasks.filter((t) => String(t.assignedTo?._id || t.assignedTo) === String(user._id))
            : allTasks;
        setMyTasks(personal.slice(0, 7));
        setPendingReviews((revRes.data.reviews || []).slice(0, 5));
        setRecentActivity(actRes.data.logs || []);
      } catch (err) {
        console.error('Failed loading dashboard', err);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [user]);

  if (loading || !analytics) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 animate-pulse">
        {[...Array(8)].map((_, i) => (
          <div key={i} className="h-28 bg-white rounded-2xl border border-slate-200" />
        ))}
      </div>
    );
  }

  const { kpis, charts } = analytics;

  const kpiCards = [
    { label: 'Total Projects', value: kpis.totalProjects, icon: FolderKanban, color: 'text-indigo-600 bg-indigo-50', to: '/projects' },
    { label: 'Active Projects', value: kpis.activeProjects, icon: Zap, color: 'text-emerald-600 bg-emerald-50', to: '/projects' },
    { label: 'Completed Projects', value: kpis.completedProjects, icon: CheckCircle2, color: 'text-blue-600 bg-blue-50', to: '/projects' },
    { label: 'Total Tasks', value: kpis.totalTasks, icon: Activity, color: 'text-sky-600 bg-sky-50', to: '/tasks' },
    { label: 'Completed Tasks', value: kpis.completedTasks, icon: CheckCircle2, color: 'text-teal-600 bg-teal-50', to: '/tasks' },
    { label: 'Overdue Tasks', value: kpis.overdueTasks, icon: AlertTriangle, color: 'text-rose-600 bg-rose-50', to: '/tasks' },
    { label: 'Pending Reviews', value: kpis.pendingReviews, icon: ClipboardCheck, color: 'text-purple-600 bg-purple-50', to: '/reviews' },
    { label: 'Team Members', value: kpis.teamMembers, icon: Users, color: 'text-amber-600 bg-amber-50', to: '/teams' },
  ];

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Welcome back, {user?.name}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {ROLE_LABELS[user?.role]} Dashboard — Live studio metrics across all active pipelines
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => navigate('/timeline')}
            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-sm transition-colors flex items-center gap-1.5"
          >
            <Clock className="w-4 h-4" />
            Run Delay Impact Analysis
          </button>
          <button
            onClick={() => navigate('/kanban')}
            className="px-4 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 text-xs font-semibold transition-colors"
          >
            Open Kanban Board
          </button>
        </div>
      </div>

      {/* 8 KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.label}
              onClick={() => navigate(card.to)}
              className="text-left bg-white p-4 rounded-2xl border border-slate-200 hover:border-indigo-300 hover:shadow-md transition-all group"
            >
              <div className="flex items-center justify-between">
                <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${card.color}`}>
                  <Icon className="w-5 h-5" />
                </div>
                <ArrowUpRight className="w-4 h-4 text-slate-300 group-hover:text-indigo-500 transition-colors" />
              </div>
              <div className="mt-3 text-2xl font-extrabold text-slate-900">{card.value}</div>
              <div className="text-xs font-medium text-slate-500 mt-0.5">{card.label}</div>
            </button>
          );
        })}
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white p-5 rounded-2xl border border-slate-200">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Project Completion Progress</h3>
              <p className="text-xs text-slate-500">Live task completion % across active studio projects</p>
            </div>
            <button
              onClick={() => navigate('/analytics')}
              className="text-xs font-semibold text-indigo-600 hover:underline"
            >
              Full Analytics →
            </button>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.projectCompletion} margin={{ top: 10, right: 16, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="code" tick={{ fontSize: 12 }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 12 }} unit="%" />
                <Tooltip />
                <Bar dataKey="completionPercent" name="Completion %" fill="#6366f1" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200">
          <h3 className="text-sm font-bold text-slate-900">Tasks by Status</h3>
          <p className="text-xs text-slate-500 mb-2">Current workflow stage breakdown</p>
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={charts.tasksByStatus.filter((s) => s.count > 0)}
                  dataKey="count"
                  nameKey="status"
                  cx="50%"
                  cy="50%"
                  innerRadius={45}
                  outerRadius={75}
                  paddingAngle={2}
                >
                  {charts.tasksByStatus
                    .filter((s) => s.count > 0)
                    .map((_, index) => (
                      <Cell key={index} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                    ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="grid grid-cols-2 gap-1.5 text-[11px] mt-1">
            {charts.tasksByStatus.map((s, i) => (
              <div key={s.status} className="flex items-center justify-between px-2 py-1 rounded bg-slate-50">
                <span className="flex items-center gap-1.5 text-slate-600 truncate">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: PIE_COLORS[i % PIE_COLORS.length] }}
                  />
                  {s.status}
                </span>
                <span className="font-bold text-slate-900">{s.count}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom 3-Column Operational Panels */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Priority Tasks */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-slate-900">
              {user?.role === 'team_member' ? 'My Assigned Tasks' : 'Upcoming & Blocked Tasks'}
            </h3>
            <button onClick={() => navigate('/tasks')} className="text-xs text-indigo-600 font-semibold">
              View all
            </button>
          </div>
          <div className="space-y-2.5">
            {myTasks.map((t) => {
              const isOverdue = t.status !== 'Completed' && dayjs(t.dueDate).isBefore(dayjs(), 'day');
              return (
                <div
                  key={t._id}
                  onClick={() => navigate('/tasks')}
                  className="p-3 rounded-xl border border-slate-100 hover:border-indigo-200 bg-slate-50/70 cursor-pointer transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-indigo-600">{t.taskCode}</span>
                    <StatusBadge value={t.status} />
                  </div>
                  <div className="text-xs font-semibold text-slate-900 mt-1 truncate">{t.title}</div>
                  <div className="flex items-center justify-between mt-2 text-[11px] text-slate-500">
                    <span>{t.project?.name}</span>
                    <span className={isOverdue ? 'text-rose-600 font-semibold' : ''}>
                      Due {dayjs(t.dueDate).format('MMM D')}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Pending Approvals */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-slate-900">Pending Review Gates</h3>
            <button onClick={() => navigate('/reviews')} className="text-xs text-indigo-600 font-semibold">
              Review Queue
            </button>
          </div>
          {pendingReviews.length === 0 ? (
            <p className="text-xs text-slate-500 py-8 text-center">No pending deliverable approvals.</p>
          ) : (
            <div className="space-y-2.5">
              {pendingReviews.map((r) => (
                <div
                  key={r._id}
                  onClick={() => navigate('/reviews')}
                  className="p-3 rounded-xl border border-slate-100 hover:border-purple-200 bg-slate-50/70 cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900 truncate">
                      {r.deliverable?.title}
                    </span>
                    <StatusBadge value={r.decision} />
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1">
                    {r.version?.versionedFileName} • Stage:{' '}
                    <span className="font-semibold uppercase text-indigo-600">
                      {r.stage.replace('_', ' ')}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent Studio Activity */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-slate-900">Recent Studio Activity</h3>
            <button onClick={() => navigate('/activity')} className="text-xs text-indigo-600 font-semibold">
              Audit Log
            </button>
          </div>
          <div className="space-y-3">
            {recentActivity.map((log) => (
              <div key={log._id} className="flex items-start gap-2.5">
                <Avatar name={log.actor?.name} color={log.actor?.avatarColor} size="xs" />
                <div className="min-w-0 flex-1">
                  <p className="text-xs text-slate-700 leading-snug">{log.details}</p>
                  <span className="text-[10px] text-slate-400">
                    {dayjs(log.createdAt).format('MMM D, HH:mm')}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
