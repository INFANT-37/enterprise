const dayjs = require('dayjs');

const DEFAULT_WORKING_DAYS = [1, 2, 3, 4, 5]; // Mon-Fri

function normalizeWorkingDays(workingDays) {
  if (!Array.isArray(workingDays) || workingDays.length === 0) {
    return DEFAULT_WORKING_DAYS;
  }
  return workingDays;
}

function isWorkingDay(date, workingDays = DEFAULT_WORKING_DAYS) {
  const wd = normalizeWorkingDays(workingDays);
  return wd.includes(dayjs(date).day());
}

function snapToWorkingDay(date, workingDays = DEFAULT_WORKING_DAYS) {
  let current = dayjs(date).startOf('day');
  let guard = 0;
  while (!isWorkingDay(current, workingDays) && guard < 14) {
    current = current.add(1, 'day');
    guard++;
  }
  return current.toDate();
}

function addWorkingDays(date, daysToAdd, workingDays = DEFAULT_WORKING_DAYS) {
  let current = dayjs(date).startOf('day');
  const step = daysToAdd >= 0 ? 1 : -1;
  let remaining = Math.abs(Math.round(daysToAdd));
  let guard = 0;

  while (remaining > 0 && guard < 3650) {
    current = current.add(step, 'day');
    if (isWorkingDay(current, workingDays)) {
      remaining--;
    }
    guard++;
  }
  return current.toDate();
}

function diffWorkingDays(startDate, endDate, workingDays = DEFAULT_WORKING_DAYS) {
  const start = dayjs(startDate).startOf('day');
  const end = dayjs(endDate).startOf('day');
  if (end.isSame(start, 'day')) return 0;

  const forward = end.isAfter(start);
  let cursor = start;
  let count = 0;
  let guard = 0;

  while (!cursor.isSame(end, 'day') && guard < 3650) {
    cursor = cursor.add(forward ? 1 : -1, 'day');
    if (isWorkingDay(cursor, workingDays)) {
      count += forward ? 1 : -1;
    }
    guard++;
  }
  return count;
}

/**
 * Checks if adding an edge `dependsOnId -> taskId` would create a cycle in the DAG.
 */
function wouldCreateCycle(existingDependencies, taskId, dependsOnId) {
  const target = String(taskId);
  const prereq = String(dependsOnId);

  if (target === prereq) {
    return { hasCycle: true, reason: 'A task cannot depend on itself.' };
  }

  // Build adjacency: predecessor -> [successors]
  const adj = new Map();
  for (const dep of existingDependencies) {
    const u = String(dep.dependsOn?._id || dep.dependsOn);
    const v = String(dep.task?._id || dep.task);
    if (!adj.has(u)) adj.set(u, []);
    adj.get(u).push(v);
  }

  // Adding edge prereq -> target creates a cycle iff target can already reach prereq
  const visited = new Set();
  const queue = [target];
  while (queue.length > 0) {
    const curr = queue.shift();
    if (curr === prereq) {
      return {
        hasCycle: true,
        reason: 'Adding this dependency creates a circular dependency loop in the project DAG.',
      };
    }
    if (visited.has(curr)) continue;
    visited.add(curr);
    for (const next of adj.get(curr) || []) {
      if (!visited.has(next)) {
        queue.push(next);
      }
    }
  }

  return { hasCycle: false, reason: null };
}

/**
 * Performs Kahn's topological sort on tasks and dependencies.
 */
function topologicalSort(tasks, dependencies) {
  const taskMap = new Map();
  const inDegree = new Map();
  const successors = new Map();
  const predecessors = new Map();

  for (const t of tasks) {
    const id = String(t._id);
    taskMap.set(id, t);
    inDegree.set(id, 0);
    successors.set(id, []);
    predecessors.set(id, []);
  }

  for (const dep of dependencies) {
    const u = String(dep.dependsOn?._id || dep.dependsOn);
    const v = String(dep.task?._id || dep.task);
    if (!taskMap.has(u) || !taskMap.has(v)) continue;
    successors.get(u).push({ id: v, lagDays: Number(dep.lagDays || 0) });
    predecessors.get(v).push({ id: u, lagDays: Number(dep.lagDays || 0) });
    inDegree.set(v, inDegree.get(v) + 1);
  }

  const queue = [];
  for (const [id, deg] of inDegree.entries()) {
    if (deg === 0) queue.push(id);
  }

  const order = [];
  while (queue.length > 0) {
    // Deterministic ordering by startDate
    queue.sort((a, b) => new Date(taskMap.get(a).startDate) - new Date(taskMap.get(b).startDate));
    const u = queue.shift();
    order.push(u);
    for (const edge of successors.get(u)) {
      inDegree.set(edge.id, inDegree.get(edge.id) - 1);
      if (inDegree.get(edge.id) === 0) {
        queue.push(edge.id);
      }
    }
  }

  if (order.length !== tasks.length) {
    throw new Error('Cycle detected in task dependency graph. Cannot compute valid schedule.');
  }

  return { order, taskMap, successors, predecessors };
}

/**
 * Pure simulation of a task delay on a project DAG.
 * Does NOT mutate any database records.
 */
function analyzeDelayImpact({
  project,
  tasks,
  dependencies,
  delayedTaskId,
  delayDays,
  users = [],
}) {
  if (!project) throw new Error('Project is required for delay impact analysis.');
  if (!tasks || tasks.length === 0) {
    throw new Error('Project has no tasks to analyze.');
  }

  const workingDays = normalizeWorkingDays(project.workingDays);
  const delayedIdStr = String(delayedTaskId);
  const delayAmount = Math.max(0, Math.round(Number(delayDays || 0)));

  const { order, taskMap, successors, predecessors } = topologicalSort(tasks, dependencies);

  if (!taskMap.has(delayedIdStr)) {
    throw new Error('Selected delayed task does not belong to this project.');
  }

  const delayedTaskObj = taskMap.get(delayedIdStr);
  if (delayedTaskObj.status === 'Completed') {
    throw new Error('Cannot simulate a delay on an already Completed task.');
  }

  // Anchor project day 0
  const projectAnchorDate = snapToWorkingDay(project.startDate, workingDays);

  // Compute each task's working-day duration and baseline/current offsets
  const duration = new Map();
  const currentStartOffset = new Map();
  const currentEndOffset = new Map();

  for (const id of order) {
    const t = taskMap.get(id);
    const snappedStart = snapToWorkingDay(t.startDate, workingDays);
    const startOff = Math.max(0, diffWorkingDays(projectAnchorDate, snappedStart, workingDays));
    const dur = Math.max(1, diffWorkingDays(t.startDate, t.dueDate, workingDays) + 1);
    duration.set(id, dur);
    currentStartOffset.set(id, startOff);
    currentEndOffset.set(id, startOff + dur - 1);
  }

  // BFS from delayedTaskId to classify direct (depth 1) & indirect (depth >= 2) dependents
  const dependentDepth = new Map();
  const bfsQueue = [{ id: delayedIdStr, depth: 0 }];
  while (bfsQueue.length > 0) {
    const { id, depth } = bfsQueue.shift();
    for (const edge of successors.get(id) || []) {
      const nextDepth = depth + 1;
      if (!dependentDepth.has(edge.id) || dependentDepth.get(edge.id) > nextDepth) {
        dependentDepth.set(edge.id, nextDepth);
        bfsQueue.push({ id: edge.id, depth: nextDepth });
      }
    }
  }

  // Forward Pass (Simulated Schedule with Delay)
  const ES = new Map();
  const EF = new Map();

  for (const id of order) {
    const t = taskMap.get(id);
    const dur = duration.get(id);
    const ownStart = currentStartOffset.get(id);

    if (t.status === 'Completed') {
      // Completed tasks stay locked in the past
      ES.set(id, ownStart);
      EF.set(id, ownStart + dur - 1);
      continue;
    }

    let maxPredFinish = -Infinity;
    for (const pred of predecessors.get(id) || []) {
      const candidateStart = EF.get(pred.id) + 1 + (pred.lagDays || 0);
      if (candidateStart > maxPredFinish) {
        maxPredFinish = candidateStart;
      }
    }

    const earliestStart = Math.max(ownStart, maxPredFinish);
    const extraDelay = id === delayedIdStr ? delayAmount : 0;
    ES.set(id, earliestStart);
    EF.set(id, earliestStart + dur - 1 + extraDelay);
  }

  // Project completion before vs after simulation
  let currentMaxEndOffset = 0;
  let revisedMaxEndOffset = 0;
  for (const id of order) {
    if (currentEndOffset.get(id) > currentMaxEndOffset) {
      currentMaxEndOffset = currentEndOffset.get(id);
    }
    if (EF.get(id) > revisedMaxEndOffset) {
      revisedMaxEndOffset = EF.get(id);
    }
  }

  // Backward Pass (Simulated Critical Path)
  const LS = new Map();
  const LF = new Map();
  const slack = new Map();

  for (let i = order.length - 1; i >= 0; i--) {
    const id = order[i];
    const dur = duration.get(id);
    const extraDelay = id === delayedIdStr ? delayAmount : 0;
    const succs = successors.get(id) || [];

    let latestFinish = revisedMaxEndOffset;
    if (succs.length > 0) {
      latestFinish = Math.min(
        ...succs.map((s) => LS.get(s.id) - 1 - (s.lagDays || 0))
      );
    }

    LF.set(id, latestFinish);
    LS.set(id, latestFinish - dur + 1 - extraDelay);
    slack.set(id, LS.get(id) - ES.get(id));
  }

  // Compute baseline/original and revised completion dates
  const computedCurrentEndDate = addWorkingDays(projectAnchorDate, currentMaxEndOffset, workingDays);
  const projectExpectedDate = project.expectedCompletionDate
    ? new Date(project.expectedCompletionDate)
    : computedCurrentEndDate;
  const originalCompletionDate =
    computedCurrentEndDate > projectExpectedDate ? computedCurrentEndDate : projectExpectedDate;

  const revisedCompletionDate = addWorkingDays(projectAnchorDate, revisedMaxEndOffset, workingDays);
  const totalDelayWorkingDays = Math.max(
    0,
    diffWorkingDays(originalCompletionDate, revisedCompletionDate, workingDays)
  );
  const totalDelayCalendarDays = Math.max(
    0,
    dayjs(revisedCompletionDate).startOf('day').diff(dayjs(originalCompletionDate).startOf('day'), 'day')
  );

  // Build user lookup map for capacity checks
  const userLookup = new Map();
  for (const u of users) {
    userLookup.set(String(u._id), u);
  }

  // Collect impacted tasks & critical path
  const impactedTasks = [];
  const criticalPath = [];
  const affectedEmployeeMap = new Map();
  const allScheduledTasks = [];

  for (const id of order) {
    const t = taskMap.get(id);
    const revisedStart = addWorkingDays(projectAnchorDate, ES.get(id), workingDays);
    const revisedDue = addWorkingDays(projectAnchorDate, EF.get(id), workingDays);
    const shiftWorkingDays = Math.max(0, EF.get(id) - currentEndOffset.get(id));
    const isCritical = slack.get(id) <= 0;

    if (isCritical) {
      criticalPath.push({
        taskId: id,
        taskCode: t.taskCode || id.slice(-5).toUpperCase(),
        title: t.title,
        status: t.status,
        priority: t.priority,
        durationDays: duration.get(id),
        slackDays: slack.get(id),
        earliestStart: revisedStart,
        earliestFinish: revisedDue,
        assignedTo: t.assignedTo
          ? { _id: t.assignedTo._id || t.assignedTo, name: t.assignedTo.name || 'Unassigned' }
          : null,
      });
    }

    const depth = dependentDepth.get(id);
    const isImpacted = id === delayedIdStr || shiftWorkingDays > 0 || depth !== undefined;

    let impactType = 'Unaffected';
    if (id === delayedIdStr) impactType = 'Delayed Source';
    else if (depth === 1) impactType = 'Direct Dependent';
    else if (depth >= 2) impactType = 'Indirect Dependent';

    const scheduledItem = {
      taskId: id,
      taskCode: t.taskCode || id.slice(-5).toUpperCase(),
      title: t.title,
      status: t.status,
      priority: t.priority,
      impactType,
      isCritical,
      slackDays: slack.get(id),
      originalStartDate: t.startDate,
      originalDueDate: t.dueDate,
      revisedStartDate: revisedStart,
      revisedDueDate: revisedDue,
      shiftDays: shiftWorkingDays,
      estimatedHours: t.estimatedHours || 8,
      assignedTo: t.assignedTo
        ? {
            _id: String(t.assignedTo._id || t.assignedTo),
            name: t.assignedTo.name || 'Member',
            designation: t.assignedTo.designation || '',
            department: t.assignedTo.department || '',
          }
        : null,
      assignedTeam: t.assignedTeam
        ? {
            _id: String(t.assignedTeam._id || t.assignedTeam),
            name: t.assignedTeam.name || 'Team',
          }
        : null,
    };

    allScheduledTasks.push(scheduledItem);

    if (isImpacted && (shiftWorkingDays > 0 || id === delayedIdStr)) {
      impactedTasks.push(scheduledItem);

      if (scheduledItem.assignedTo) {
        const empId = scheduledItem.assignedTo._id;
        if (!affectedEmployeeMap.has(empId)) {
          const fullUser = userLookup.get(empId) || {};
          affectedEmployeeMap.set(empId, {
            _id: empId,
            name: scheduledItem.assignedTo.name,
            designation: scheduledItem.assignedTo.designation || fullUser.designation || 'Team Member',
            department: scheduledItem.assignedTo.department || fullUser.department || 'Production',
            weeklyCapacityHours: fullUser.weeklyCapacityHours || 40,
            impactedTaskCount: 0,
            criticalTaskCount: 0,
            totalImpactedHours: 0,
            maxShiftDays: 0,
          });
        }
        const empEntry = affectedEmployeeMap.get(empId);
        empEntry.impactedTaskCount += 1;
        if (isCritical) empEntry.criticalTaskCount += 1;
        empEntry.totalImpactedHours += Number(t.estimatedHours || 8);
        empEntry.maxShiftDays = Math.max(empEntry.maxShiftDays, shiftWorkingDays);
      }
    }
  }

  const affectedEmployees = Array.from(affectedEmployeeMap.values()).map((emp) => ({
    ...emp,
    overloadRisk:
      emp.totalImpactedHours > emp.weeklyCapacityHours || emp.criticalTaskCount >= 2
        ? 'High'
        : emp.impactedTaskCount >= 2
        ? 'Medium'
        : 'Low',
  }));

  // Generate intelligent execution plan recommendations
  const recommendedExecutionPlan = buildExecutionPlan({
    delayedTask: delayedTaskObj,
    delayAmount,
    totalDelayWorkingDays,
    impactedTasks,
    criticalPath,
    affectedEmployees,
    originalCompletionDate,
    revisedCompletionDate,
  });

  // Build dependency edges summary for visualization
  const dependencyEdges = dependencies
    .filter((d) => taskMap.has(String(d.task?._id || d.task)) && taskMap.has(String(d.dependsOn?._id || d.dependsOn)))
    .map((d) => ({
      from: String(d.dependsOn?._id || d.dependsOn),
      to: String(d.task?._id || d.task),
      lagDays: Number(d.lagDays || 0),
    }));

  return {
    project: {
      _id: project._id,
      name: project.name,
      code: project.code,
      workingDays,
    },
    delayedTask: {
      _id: delayedIdStr,
      taskCode: delayedTaskObj.taskCode,
      title: delayedTaskObj.title,
      delayDays: delayAmount,
    },
    originalCompletionDate,
    revisedCompletionDate,
    totalDelayWorkingDays,
    totalDelayCalendarDays,
    summary: {
      totalTasks: tasks.length,
      impactedCount: impactedTasks.length,
      directDependentCount: impactedTasks.filter((t) => t.impactType === 'Direct Dependent').length,
      indirectDependentCount: impactedTasks.filter((t) => t.impactType === 'Indirect Dependent').length,
      criticalPathLength: criticalPath.length,
      affectedEmployeesCount: affectedEmployees.length,
    },
    impactedTasks,
    affectedEmployees,
    criticalPath,
    allScheduledTasks,
    dependencyEdges,
    recommendedExecutionPlan,
    requiresApproval: true,
    applied: false,
  };
}

function buildExecutionPlan({
  delayedTask,
  delayAmount,
  totalDelayWorkingDays,
  impactedTasks,
  criticalPath,
  affectedEmployees,
  originalCompletionDate,
  revisedCompletionDate,
}) {
  const plan = [];

  if (totalDelayWorkingDays > 0) {
    plan.push({
      priority: 'Critical',
      actionType: 'Schedule Baseline Revision',
      title: `Approve +${totalDelayWorkingDays} working-day completion shift`,
      description: `Delaying "${delayedTask.title}" by ${delayAmount} working day(s) pushes project completion from ${dayjs(
        originalCompletionDate
      ).format('MMM D, YYYY')} to ${dayjs(revisedCompletionDate).format(
        'MMM D, YYYY'
      )}. Communicate revised milestone dates to the client once approved.`,
    });
  } else {
    plan.push({
      priority: 'Low',
      actionType: 'Buffer Absorbed',
      title: 'Delay absorbed within available task float',
      description: `The ${delayAmount}-day delay on "${delayedTask.title}" impacts downstream dates slightly but does not breach the final project completion deadline.`,
    });
  }

  const criticalImpacted = impactedTasks.filter((t) => t.isCritical && t.status !== 'Completed');
  if (criticalImpacted.length > 0) {
    const topCritical = criticalImpacted
      .slice(0, 3)
      .map((t) => `${t.taskCode || ''} ${t.title}`.trim())
      .join(', ');
    plan.push({
      priority: 'High',
      actionType: 'Fast-Track Critical Chain',
      title: `Prioritize & parallel-track ${criticalImpacted.length} critical path task(s)`,
      description: `Zero-float critical tasks (${topCritical}) directly govern the final delivery date. Start preliminary asset prep or environment setup concurrently where possible.`,
    });
  }

  const highRiskEmps = affectedEmployees.filter((e) => e.overloadRisk === 'High');
  if (highRiskEmps.length > 0) {
    const names = highRiskEmps.map((e) => `${e.name} (${e.totalImpactedHours}h)`).join(', ');
    plan.push({
      priority: 'High',
      actionType: 'Resource Rebalancing',
      title: `Mitigate workload bottleneck for ${highRiskEmps.length} team member(s)`,
      description: `Rescheduled tasks concentrate heavy critical hours on ${names}. Reassign non-critical or secondary tasks to available specialists.`,
    });
  }

  if (criticalPath.length > 2) {
    plan.push({
      priority: 'Medium',
      actionType: 'Daily Standup Checkpoint',
      title: 'Institute daily critical-path review gates',
      description: `Track handoffs across the ${criticalPath.length}-node critical path daily so Team Lead reviews happen within 4 hours of deliverable upload.`,
    });
  }

  return plan;
}

module.exports = {
  DEFAULT_WORKING_DAYS,
  isWorkingDay,
  snapToWorkingDay,
  addWorkingDays,
  diffWorkingDays,
  wouldCreateCycle,
  topologicalSort,
  analyzeDelayImpact,
};
