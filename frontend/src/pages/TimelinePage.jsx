import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  GanttChartSquare,
  Zap,
  AlertTriangle,
  CheckCircle2,
  GitBranch,
  Users,
  ShieldAlert,
  CalendarClock,
  Sparkles,
} from 'lucide-react';
import dayjs from 'dayjs';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { StatusBadge } from '../components/UI';

export default function TimelinePage() {
  const { hasRole } = useAuth();
  const [searchParams] = useSearchParams();
  const canAnalyze = hasRole('super_admin', 'project_manager', 'team_lead');
  const canApply = hasRole('super_admin', 'project_manager');

  const [projects, setProjects] = useState([]);
  const [selectedProjectId, setSelectedProjectId] = useState(searchParams.get('project') || '');
  const [projectData, setProjectData] = useState(null);
  const [cpmData, setCpmData] = useState({ criticalPath: [], allScheduledTasks: [], dependencyEdges: [] });

  const [showBaseline, setShowBaseline] = useState(true);
  const [showCriticalOnly, setShowCriticalOnly] = useState(false);

  // Delay Simulator State
  const [delayedTaskId, setDelayedTaskId] = useState('');
  const [delayDays, setDelayDays] = useState(5);
  const [impactReport, setImpactReport] = useState(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [applying, setApplying] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/projects').then((res) => {
      const list = res.data.projects || [];
      setProjects(list);
      if (!selectedProjectId && list.length > 0) {
        const cyb = list.find((p) => p.code === 'CYB-101') || list[0];
        setSelectedProjectId(cyb._id);
      }
    });
  }, []);

  const loadProjectTimeline = async (pid) => {
    if (!pid) return;
    setError('');
    try {
      const [pRes, cRes] = await Promise.all([
        api.get(`/projects/${pid}`),
        api.get(`/scheduling/critical-path/${pid}`),
      ]);
      setProjectData(pRes.data);
      setCpmData(cRes.data);

      const tasks = pRes.data.tasks || [];
      const defaultDelayed =
        tasks.find((t) => t.taskCode?.includes('T15') && t.status !== 'Completed') ||
        tasks.find((t) => t.status !== 'Completed');
      if (defaultDelayed) setDelayedTaskId(defaultDelayed._id);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed loading project timeline.');
    }
  };

  useEffect(() => {
    if (selectedProjectId) {
      setImpactReport(null);
      setMessage('');
      loadProjectTimeline(selectedProjectId);
    }
  }, [selectedProjectId]);

  const handleAnalyzeDelay = async (e) => {
    e.preventDefault();
    if (!selectedProjectId || !delayedTaskId) return;
    setAnalyzing(true);
    setError('');
    setMessage('');
    try {
      const { data } = await api.post('/scheduling/analyze-delay', {
        projectId: selectedProjectId,
        delayedTaskId,
        delayDays: Number(delayDays),
      });
      setImpactReport(data.report);
    } catch (err) {
      setError(err.response?.data?.message || 'Delay impact analysis failed.');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleApplyRevisedPlan = async () => {
    if (!impactReport) return;
    setApplying(true);
    setError('');
    try {
      const { data } = await api.post('/scheduling/apply-revised-plan', {
        projectId: selectedProjectId,
        delayedTaskId,
        delayDays: Number(delayDays),
      });
      setImpactReport(data.appliedReport);
      setMessage('Approved revised execution plan applied to production schedule and affected team notified.');
      await loadProjectTimeline(selectedProjectId);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed applying revised schedule.');
    } finally {
      setApplying(false);
    }
  };

  const criticalSet = useMemo(() => {
    const src = impactReport ? impactReport.criticalPath : cpmData.criticalPath;
    return new Set((src || []).map((c) => String(c.taskId)));
  }, [impactReport, cpmData]);

  const simulatedTaskMap = useMemo(() => {
    if (!impactReport) return new Map();
    return new Map((impactReport.allScheduledTasks || []).map((t) => [String(t.taskId), t]));
  }, [impactReport]);

  // Compute Gantt Chart date window
  const ganttWindow = useMemo(() => {
    if (!projectData) return null;
    const tasks = projectData.tasks || [];
    if (tasks.length === 0) return null;

    let minDate = dayjs(projectData.project.startDate);
    let maxDate = dayjs(
      impactReport?.revisedCompletionDate || projectData.project.expectedCompletionDate
    );

    tasks.forEach((t) => {
      const sim = simulatedTaskMap.get(String(t._id));
      const s = dayjs(t.baselineStartDate || t.startDate);
      const e = dayjs(sim?.revisedDueDate || t.dueDate);
      if (s.isBefore(minDate)) minDate = s;
      if (e.isAfter(maxDate)) maxDate = e;
    });

    minDate = minDate.subtract(2, 'day').startOf('day');
    maxDate = maxDate.add(3, 'day').startOf('day');
    const totalDays = Math.max(7, maxDate.diff(minDate, 'day') + 1);

    const weeks = [];
    let cur = minDate;
    while (cur.isBefore(maxDate)) {
      weeks.push({
        label: cur.format('MMM D'),
        offsetPercent: (cur.diff(minDate, 'day') / totalDays) * 100,
      });
      cur = cur.add(7, 'day');
    }

    return { minDate, maxDate, totalDays, weeks };
  }, [projectData, impactReport, simulatedTaskMap]);

  const visibleTasks = useMemo(() => {
    if (!projectData?.tasks) return [];
    if (!showCriticalOnly) return projectData.tasks;
    return projectData.tasks.filter((t) => criticalSet.has(String(t._id)));
  }, [projectData, showCriticalOnly, criticalSet]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <GanttChartSquare className="w-6 h-6 text-indigo-600" />
            Project Timeline & Delay Impact Engine
          </h1>
          <p className="text-sm text-slate-500">
            DAG critical-path scheduling, baseline vs. revised comparison, and non-destructive delay simulation
          </p>
        </div>
        <select
          value={selectedProjectId}
          onChange={(e) => setSelectedProjectId(e.target.value)}
          className="px-4 py-2.5 bg-white border border-slate-300 rounded-xl text-sm font-semibold text-slate-800 shadow-sm"
        >
          {projects.map((p) => (
            <option key={p._id} value={p._id}>
              {p.code} — {p.name}
            </option>
          ))}
        </select>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700">
          {error}
        </div>
      )}
      {message && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" /> {message}
        </div>
      )}

      {/* Delay Impact Simulation Console */}
      {canAnalyze && projectData && (
        <div className="bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 text-white rounded-2xl p-6 shadow-xl border border-indigo-500/30">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-indigo-500/20 border border-indigo-400/30 text-indigo-300 text-[11px] font-semibold">
                <Sparkles className="w-3 h-3" /> Advanced DAG + CPM Rescheduling Engine
              </div>
              <h2 className="text-lg font-bold mt-2">Simulate Task Delay Impact (Preview Before Approval)</h2>
              <p className="text-xs text-slate-300 mt-0.5">
                Computes topological forward/backward pass, transitive dependents, critical path & overload risk without altering the live schedule.
              </p>
            </div>

            <form onSubmit={handleAnalyzeDelay} className="flex flex-wrap items-end gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">Delayed Task</label>
                <select
                  value={delayedTaskId}
                  onChange={(e) => setDelayedTaskId(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-xs text-white max-w-xs"
                >
                  {(projectData.tasks || [])
                    .filter((t) => t.status !== 'Completed')
                    .map((t) => (
                      <option key={t._id} value={t._id}>
                        {t.taskCode} — {t.title} ({t.status})
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">Delay (Working Days)</label>
                <input
                  type="number"
                  min="1"
                  max="120"
                  value={delayDays}
                  onChange={(e) => setDelayDays(Number(e.target.value))}
                  className="w-24 px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-xs text-white"
                />
              </div>
              <button
                type="submit"
                disabled={analyzing}
                className="px-4 py-2 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white text-xs font-bold shadow-lg shadow-indigo-500/25 flex items-center gap-1.5"
              >
                <Zap className="w-4 h-4" />
                {analyzing ? 'Computing DAG...' : 'Analyze Delay Impact'}
              </button>
            </form>
          </div>

          {/* Impact Report Output */}
          {impactReport && (
            <div className="mt-6 pt-6 border-t border-white/10 space-y-5">
              {/* Executive KPI Comparison */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                <div className="bg-white/5 border border-white/10 rounded-xl p-3">
                  <div className="text-[10px] uppercase text-slate-400">Original Completion</div>
                  <div className="text-sm font-bold mt-1">
                    {dayjs(impactReport.originalCompletionDate).format('MMM D, YYYY')}
                  </div>
                </div>
                <div className="bg-rose-500/10 border border-rose-400/30 rounded-xl p-3">
                  <div className="text-[10px] uppercase text-rose-300">Revised Completion</div>
                  <div className="text-sm font-bold text-rose-200 mt-1">
                    {dayjs(impactReport.revisedCompletionDate).format('MMM D, YYYY')}
                  </div>
                </div>
                <div className="bg-amber-500/10 border border-amber-400/30 rounded-xl p-3">
                  <div className="text-[10px] uppercase text-amber-300">Total Delay</div>
                  <div className="text-sm font-bold text-amber-200 mt-1">
                    +{impactReport.totalDelayWorkingDays} workdays ({impactReport.totalDelayCalendarDays} cal.)
                  </div>
                </div>
                <div className="bg-white/5 border border-white/10 rounded-xl p-3">
                  <div className="text-[10px] uppercase text-slate-400">Impacted Tasks</div>
                  <div className="text-sm font-bold mt-1">
                    {impactReport.summary.impactedCount} ({impactReport.summary.directDependentCount} direct /{' '}
                    {impactReport.summary.indirectDependentCount} indirect)
                  </div>
                </div>
                <div className="bg-white/5 border border-white/10 rounded-xl p-3">
                  <div className="text-[10px] uppercase text-slate-400">Critical Path Nodes</div>
                  <div className="text-sm font-bold mt-1">{impactReport.summary.criticalPathLength} tasks</div>
                </div>
                <div className="bg-white/5 border border-white/10 rounded-xl p-3">
                  <div className="text-[10px] uppercase text-slate-400">Affected Employees</div>
                  <div className="text-sm font-bold mt-1">{impactReport.summary.affectedEmployeesCount} members</div>
                </div>
              </div>

              {/* Critical Path Chain */}
              <div className="bg-white/5 border border-white/10 rounded-xl p-4">
                <div className="text-xs font-bold text-indigo-300 flex items-center gap-1.5 mb-2">
                  <GitBranch className="w-4 h-4" /> Critical Path (Zero-Slack Chain)
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {impactReport.criticalPath.map((cp, idx) => (
                    <React.Fragment key={cp.taskId}>
                      <span className="px-2.5 py-1 rounded-lg bg-rose-500/20 border border-rose-400/40 text-xs font-semibold text-white">
                        {cp.taskCode} ({cp.durationDays}d)
                      </span>
                      {idx < impactReport.criticalPath.length - 1 && (
                        <span className="text-slate-400 text-xs">→</span>
                      )}
                    </React.Fragment>
                  ))}
                </div>
              </div>

              {/* Impacted Tasks & Recommended Plan */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="bg-white text-slate-900 rounded-xl p-4 overflow-hidden">
                  <h4 className="text-xs font-bold text-slate-900 mb-2">
                    Impacted Tasks ({impactReport.impactedTasks.length})
                  </h4>
                  <div className="max-h-60 overflow-y-auto">
                    <table className="w-full text-left text-[11px]">
                      <thead className="bg-slate-50 text-slate-500 sticky top-0">
                        <tr>
                          <th className="p-2">Task</th>
                          <th className="p-2">Impact</th>
                          <th className="p-2">Original Due</th>
                          <th className="p-2">Revised Due</th>
                          <th className="p-2">Shift</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {impactReport.impactedTasks.map((it) => (
                          <tr key={it.taskId}>
                            <td className="p-2 font-semibold">
                              <span className="text-indigo-600">{it.taskCode}</span>
                              {it.isCritical && (
                                <span className="ml-1 px-1.5 py-0.2 rounded bg-rose-100 text-rose-700 text-[9px] font-bold">
                                  CRIT
                                </span>
                              )}
                              <div className="text-[10px] text-slate-500 truncate max-w-[150px]">{it.title}</div>
                            </td>
                            <td className="p-2">{it.impactType}</td>
                            <td className="p-2 text-slate-500">{dayjs(it.originalDueDate).format('MMM D')}</td>
                            <td className="p-2 font-bold text-rose-600">{dayjs(it.revisedDueDate).format('MMM D')}</td>
                            <td className="p-2 font-bold text-amber-600">+{it.shiftDays}d</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="space-y-3">
                  {/* Affected Employees */}
                  <div className="bg-white/5 border border-white/10 rounded-xl p-4">
                    <h4 className="text-xs font-bold text-indigo-300 flex items-center gap-1.5 mb-2">
                      <Users className="w-4 h-4" /> Affected Team Members
                    </h4>
                    <div className="flex flex-wrap gap-2">
                      {impactReport.affectedEmployees.map((emp) => (
                        <div
                          key={emp._id}
                          className="px-3 py-1.5 rounded-lg bg-white/10 border border-white/10 text-xs"
                        >
                          <span className="font-semibold text-white">{emp.name}</span>
                          <span className="text-slate-300 ml-1.5">
                            ({emp.impactedTaskCount} tasks, {emp.totalImpactedHours}h)
                          </span>
                          <span
                            className={`ml-2 px-1.5 py-0.5 rounded text-[10px] font-bold ${
                              emp.overloadRisk === 'High'
                                ? 'bg-rose-500 text-white'
                                : 'bg-amber-500/30 text-amber-200'
                            }`}
                          >
                            {emp.overloadRisk} Risk
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Recommended Execution Plan */}
                  <div className="bg-white/5 border border-white/10 rounded-xl p-4 space-y-2">
                    <h4 className="text-xs font-bold text-emerald-300 flex items-center gap-1.5">
                      <ShieldAlert className="w-4 h-4" /> Recommended Execution Plan
                    </h4>
                    {impactReport.recommendedExecutionPlan.map((rec, i) => (
                      <div key={i} className="p-2.5 rounded-lg bg-slate-900/60 border border-white/10 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-white">{rec.title}</span>
                          <span className="text-[10px] px-2 py-0.5 rounded bg-indigo-500/30 text-indigo-200 font-semibold">
                            {rec.priority}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-300 mt-1">{rec.description}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* PM Approval Gate */}
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-amber-500/10 border border-amber-400/30 rounded-xl p-4">
                <div className="flex items-center gap-2.5 text-xs text-amber-100">
                  <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0" />
                  <span>
                    {impactReport.applied
                      ? 'This revised schedule has been approved and applied to the live database.'
                      : 'Production schedule has NOT been modified yet. Project Manager approval is required to apply these revised dates.'}
                  </span>
                </div>
                {canApply && !impactReport.applied && (
                  <button
                    onClick={handleApplyRevisedPlan}
                    disabled={applying}
                    className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs shrink-0 transition-colors"
                  >
                    {applying ? 'Applying Plan...' : 'Approve & Apply Revised Plan'}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Interactive Gantt Chart */}
      {projectData && ganttWindow && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <CalendarClock className="w-4 h-4 text-indigo-600" />
                Interactive Project Gantt Chart ({visibleTasks.length} tasks)
              </h3>
              <p className="text-xs text-slate-500">
                Project Window: {dayjs(projectData.project.startDate).format('MMM D, YYYY')} →{' '}
                {dayjs(
                  impactReport?.revisedCompletionDate || projectData.project.expectedCompletionDate
                ).format('MMM D, YYYY')}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-4 text-xs">
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showBaseline}
                  onChange={(e) => setShowBaseline(e.target.checked)}
                />
                <span>Show Baseline vs Revised</span>
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showCriticalOnly}
                  onChange={(e) => setShowCriticalOnly(e.target.checked)}
                />
                <span>Critical Path Only</span>
              </label>
            </div>
          </div>

          <div className="overflow-x-auto">
            <div className="min-w-[960px]">
              {/* Timeline Header */}
              <div className="grid grid-cols-12 bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                <div className="col-span-4 px-4 py-2.5 border-r border-slate-200">
                  Task / Dependencies / Status
                </div>
                <div className="col-span-8 relative h-9">
                  {ganttWindow.weeks.map((w, i) => (
                    <div
                      key={i}
                      className="absolute top-0 bottom-0 border-l border-slate-200 pl-1.5 flex items-center text-[10px]"
                      style={{ left: `${w.offsetPercent}%` }}
                    >
                      {w.label}
                    </div>
                  ))}
                </div>
              </div>

              {/* Milestone Strip */}
              {(projectData.milestones || []).length > 0 && (
                <div className="grid grid-cols-12 bg-indigo-50/40 border-b border-slate-200 text-xs">
                  <div className="col-span-4 px-4 py-2 font-bold text-indigo-700 border-r border-slate-200">
                    Milestones ({projectData.milestones.length})
                  </div>
                  <div className="col-span-8 relative h-8">
                    {projectData.milestones.map((m) => {
                      const leftPct = Math.max(
                        0,
                        Math.min(
                          97,
                          (dayjs(m.dueDate).diff(ganttWindow.minDate, 'day') / ganttWindow.totalDays) * 100
                        )
                      );
                      return (
                        <div
                          key={m._id}
                          title={`${m.title} (${dayjs(m.dueDate).format('MMM D')})`}
                          style={{ left: `${leftPct}%` }}
                          className="absolute top-1.5 flex items-center gap-1"
                        >
                          <span className="w-3 h-3 rotate-45 bg-indigo-600 inline-block shadow-sm" />
                          <span className="text-[10px] font-bold text-indigo-800 whitespace-nowrap bg-white/80 px-1 rounded">
                            {m.title.split(':')[0]}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Task Rows */}
              <div className="divide-y divide-slate-100 max-h-[520px] overflow-y-auto">
                {visibleTasks.map((t) => {
                  const isCrit = criticalSet.has(String(t._id));
                  const sim = simulatedTaskMap.get(String(t._id));

                  const baseStart = dayjs(t.baselineStartDate || t.startDate);
                  const baseEnd = dayjs(t.baselineDueDate || t.dueDate);
                  const baseLeft = Math.max(
                    0,
                    (baseStart.diff(ganttWindow.minDate, 'day') / ganttWindow.totalDays) * 100
                  );
                  const baseWidth = Math.max(
                    1.5,
                    ((baseEnd.diff(baseStart, 'day') + 1) / ganttWindow.totalDays) * 100
                  );

                  const curStart = dayjs(sim?.revisedStartDate || t.startDate);
                  const curEnd = dayjs(sim?.revisedDueDate || t.dueDate);
                  const curLeft = Math.max(
                    0,
                    (curStart.diff(ganttWindow.minDate, 'day') / ganttWindow.totalDays) * 100
                  );
                  const curWidth = Math.max(
                    1.5,
                    ((curEnd.diff(curStart, 'day') + 1) / ganttWindow.totalDays) * 100
                  );

                  const isDelayed =
                    t.delayDays > 0 ||
                    (sim && sim.shiftDays > 0) ||
                    (t.status !== 'Completed' && dayjs(t.dueDate).isBefore(dayjs(), 'day'));

                  const barColor =
                    t.status === 'Completed'
                      ? 'bg-emerald-500'
                      : isDelayed
                      ? 'bg-rose-500'
                      : isCrit
                      ? 'bg-amber-500'
                      : 'bg-indigo-600';

                  return (
                    <div key={t._id} className="grid grid-cols-12 items-center hover:bg-slate-50 text-xs">
                      <div className="col-span-4 px-4 py-2.5 border-r border-slate-100 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-bold text-indigo-600">{t.taskCode}</span>
                            {isCrit && (
                              <span className="px-1.5 py-0.2 rounded bg-rose-100 text-rose-700 text-[9px] font-bold">
                                CRITICAL
                              </span>
                            )}
                            {sim && sim.shiftDays > 0 && (
                              <span className="px-1.5 py-0.2 rounded bg-amber-100 text-amber-800 text-[9px] font-bold">
                                +{sim.shiftDays}d
                              </span>
                            )}
                          </div>
                          <div className="font-medium text-slate-800 truncate">{t.title}</div>
                        </div>
                        <StatusBadge value={t.status} />
                      </div>

                      <div className="col-span-8 relative h-10 flex items-center">
                        {/* Baseline Ghost Bar */}
                        {showBaseline && (
                          <div
                            style={{ left: `${baseLeft}%`, width: `${baseWidth}%` }}
                            className="absolute top-1.5 h-2 rounded bg-slate-300/80"
                            title={`Baseline: ${baseStart.format('MMM D')} - ${baseEnd.format('MMM D')}`}
                          />
                        )}
                        {/* Current or Simulated Bar */}
                        <div
                          style={{ left: `${curLeft}%`, width: `${curWidth}%` }}
                          className={`absolute bottom-1.5 h-4 rounded-md ${barColor} text-white text-[9px] font-bold flex items-center px-1.5 truncate shadow-sm`}
                          title={`${t.taskCode}: ${curStart.format('MMM D')} → ${curEnd.format('MMM D')}`}
                        >
                          {curStart.format('M/D')}–{curEnd.format('M/D')}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex flex-wrap gap-4 text-[11px] text-slate-600">
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-slate-300 inline-block" /> Baseline Schedule
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-indigo-600 inline-block" /> On-Track Task
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-amber-500 inline-block" /> Critical Path Task
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-rose-500 inline-block" /> Delayed / Shifted Task
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-emerald-500 inline-block" /> Completed
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
