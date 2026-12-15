const test = require('node:test');
const assert = require('node:assert/strict');
const {
  wouldCreateCycle,
  topologicalSort,
  analyzeDelayImpact,
  addWorkingDays,
} = require('../src/services/schedulingEngine');

test('wouldCreateCycle detects self-loops, direct cycles, and transitive cycles', () => {
  const deps = [
    { dependsOn: 'T1', task: 'T2' },
    { dependsOn: 'T2', task: 'T3' },
  ];

  // Self loop T1 -> T1
  assert.equal(wouldCreateCycle(deps, 'T1', 'T1').hasCycle, true);

  // Transitive cycle: T3 -> T1 when T1 -> T2 -> T3 exists
  assert.equal(wouldCreateCycle(deps, 'T1', 'T3').hasCycle, true);

  // Valid new edge: T1 -> T4
  assert.equal(wouldCreateCycle(deps, 'T4', 'T1').hasCycle, false);
});

test('topologicalSort produces valid execution ordering', () => {
  const tasks = [
    { _id: 'T3', startDate: '2026-01-05' },
    { _id: 'T1', startDate: '2026-01-01' },
    { _id: 'T2', startDate: '2026-01-03' },
  ];
  const deps = [
    { dependsOn: 'T1', task: 'T2' },
    { dependsOn: 'T2', task: 'T3' },
  ];

  const { order } = topologicalSort(tasks, deps);
  assert.deepEqual(order, ['T1', 'T2', 'T3']);
});

test('analyzeDelayImpact computes critical path, direct/indirect dependents, and leaves inputs untouched', () => {
  // Monday Jan 5, 2026
  const monday = new Date('2026-01-05T00:00:00Z');
  const project = {
    _id: 'P1',
    name: 'Test Production',
    code: 'TST-1',
    startDate: monday,
    expectedCompletionDate: addWorkingDays(monday, 9), // 10 working days total (indices 0..9)
    workingDays: [1, 2, 3, 4, 5],
  };

  // Critical chain: T1 (3d: 0..2) -> T2 (4d: 3..6) -> T3 (3d: 7..9)
  // Non-critical side branch: T4 (2d: 0..1) -> T3
  const tasks = [
    {
      _id: 'T1',
      taskCode: 'TST-T1',
      title: 'Concept',
      status: 'Completed',
      priority: 'High',
      startDate: monday,
      dueDate: addWorkingDays(monday, 2),
      estimatedHours: 16,
      assignedTo: { _id: 'U1', name: 'Alice', designation: 'Artist', department: '3D' },
    },
    {
      _id: 'T2',
      taskCode: 'TST-T2',
      title: 'Critical Rigging',
      status: 'In Progress',
      priority: 'Critical',
      startDate: addWorkingDays(monday, 3),
      dueDate: addWorkingDays(monday, 6),
      estimatedHours: 32,
      assignedTo: { _id: 'U2', name: 'Bob', designation: 'Rigger', department: '3D' },
    },
    {
      _id: 'T3',
      taskCode: 'TST-T3',
      title: 'Final Render',
      status: 'To Do',
      priority: 'High',
      startDate: addWorkingDays(monday, 7),
      dueDate: addWorkingDays(monday, 9),
      estimatedHours: 24,
      assignedTo: { _id: 'U3', name: 'Carol', designation: 'Compositor', department: 'Video' },
    },
    {
      _id: 'T4',
      taskCode: 'TST-T4',
      title: 'Audio Scratch',
      status: 'To Do',
      priority: 'Low',
      startDate: monday,
      dueDate: addWorkingDays(monday, 1),
      estimatedHours: 8,
      assignedTo: { _id: 'U4', name: 'Dan', designation: 'Sound', department: 'Video' },
    },
    {
      _id: 'T5',
      taskCode: 'TST-T5',
      title: 'Post Launch Docs',
      status: 'To Do',
      priority: 'Medium',
      startDate: addWorkingDays(monday, 10),
      dueDate: addWorkingDays(monday, 11),
      estimatedHours: 8,
      assignedTo: { _id: 'U3', name: 'Carol', designation: 'Compositor', department: 'Video' },
    },
  ];

  const deps = [
    { dependsOn: 'T1', task: 'T2' },
    { dependsOn: 'T2', task: 'T3' },
    { dependsOn: 'T4', task: 'T3' },
    { dependsOn: 'T3', task: 'T5' },
  ];

  const originalT2Due = tasks[1].dueDate.toISOString();

  // Delay critical task T2 by 5 working days
  const report = analyzeDelayImpact({
    project,
    tasks,
    dependencies: deps,
    delayedTaskId: 'T2',
    delayDays: 5,
    users: [],
  });

  // Verify original tasks are unmutated
  assert.equal(tasks[1].dueDate.toISOString(), originalT2Due);

  // Verify T2 (source), T3 (direct), T5 (indirect) are impacted, while T1 & T4 are not
  const impactedIds = report.impactedTasks.map((t) => t.taskId);
  assert.equal(impactedIds.includes('T2'), true);
  assert.equal(impactedIds.includes('T3'), true);
  assert.equal(impactedIds.includes('T5'), true);
  assert.equal(impactedIds.includes('T4'), false);
  assert.equal(impactedIds.includes('T1'), false);

  const t3Impact = report.impactedTasks.find((t) => t.taskId === 'T3');
  const t5Impact = report.impactedTasks.find((t) => t.taskId === 'T5');
  assert.equal(t3Impact.impactType, 'Direct Dependent');
  assert.equal(t5Impact.impactType, 'Indirect Dependent');
  assert.equal(t3Impact.shiftDays, 5);
  assert.equal(t5Impact.shiftDays, 5);

  // Verify critical path contains T2, T3, T5 (and not T4 which has positive slack)
  const critIds = report.criticalPath.map((c) => c.taskId);
  assert.equal(critIds.includes('T2'), true);
  assert.equal(critIds.includes('T3'), true);
  assert.equal(critIds.includes('T5'), true);
  assert.equal(critIds.includes('T4'), false);

  // Verify affected employees & execution plan
  assert.equal(report.affectedEmployees.length, 2);
  assert.ok(report.recommendedExecutionPlan.length >= 2);
  assert.equal(report.requiresApproval, true);
  assert.equal(report.applied, false);
});
