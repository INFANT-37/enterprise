process.env.NODE_ENV = 'test';
process.env.USE_IN_MEMORY_DB = 'true';

const test = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const path = require('path');
const fs = require('fs');

const app = require('../src/app');
const { connectDB, disconnectDB } = require('../src/config/db');
const { seedDatabase } = require('../src/seed/seedData');
const Task = require('../src/models/Task');
const Project = require('../src/models/Project');
const DeliverableVersion = require('../src/models/DeliverableVersion');

let adminToken;
let pmToken;
let leadToken;
let memberToken;
let clientToken;

test.before(async () => {
  await connectDB();
  await seedDatabase({ clearExisting: true });

  const login = async (email) => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email, password: 'Password@123' });
    assert.equal(res.status, 200);
    return res.body.token;
  };

  adminToken = await login('admin@creativetech.studio');
  pmToken = await login('marcus.pm@creativetech.studio');
  leadToken = await login('liam.lead@creativetech.studio');
  memberToken = await login('noah@creativetech.studio');
  clientToken = await login('victor@nexgenrobotics.io');
});

test.after(async () => {
  await disconnectDB();
});

test('Auth & RBAC enforcement across roles', async () => {
  const meRes = await request(app)
    .get('/api/auth/me')
    .set('Authorization', `Bearer ${adminToken}`);
  assert.equal(meRes.status, 200);
  assert.equal(meRes.body.user.role, 'super_admin');

  // Team member cannot create projects
  const forbiddenProj = await request(app)
    .post('/api/projects')
    .set('Authorization', `Bearer ${memberToken}`)
    .send({ name: 'Unauthorized Project' });
  assert.equal(forbiddenProj.status, 403);

  // Client can only view their own projects
  const clientProjRes = await request(app)
    .get('/api/projects')
    .set('Authorization', `Bearer ${clientToken}`);
  assert.equal(clientProjRes.status, 200);
  assert.ok(clientProjRes.body.projects.length >= 1);
  for (const p of clientProjRes.body.projects) {
    assert.equal(p.client.companyName, 'NexGen Robotics');
  }
});

test('Task Kanban status update and dependency cycle rejection', async () => {
  const project = await Project.findOne({ code: 'CYB-101' });
  const t1 = await Task.findOne({ project: project._id, taskCode: 'CYB-T1' });
  const t4 = await Task.findOne({ project: project._id, taskCode: 'CYB-T4' });

  // Update Kanban status
  const statusRes = await request(app)
    .patch(`/api/tasks/${t4._id}/status`)
    .set('Authorization', `Bearer ${memberToken}`)
    .send({ status: 'Review' });
  assert.equal(statusRes.status, 200);
  assert.equal(statusRes.body.task.status, 'Review');

  // Attempt circular dependency: CYB-T4 already depends on CYB-T1, so making CYB-T1 depend on CYB-T4 must fail
  const cycleRes = await request(app)
    .post(`/api/tasks/${t1._id}/dependencies`)
    .set('Authorization', `Bearer ${leadToken}`)
    .send({ dependsOnId: t4._id });
  assert.equal(cycleRes.status, 400);
  assert.match(cycleRes.body.message, /circular/i);
});

test('Deliverable upload, version preservation, and multi-stage review workflow', async () => {
  const project = await Project.findOne({ code: 'CYB-101' });
  const tmpFile = path.join(__dirname, 'temp_test_asset.png');
  fs.writeFileSync(tmpFile, 'PNG_BINARY_TEST_DATA_V1');

  // Upload v1
  const up1 = await request(app)
    .post('/api/files/upload')
    .set('Authorization', `Bearer ${memberToken}`)
    .field('projectId', String(project._id))
    .field('title', 'Test_Shader_Preview')
    .field('versionDescription', 'First pass shader test')
    .attach('file', tmpFile);

  assert.equal(up1.status, 201);
  assert.equal(up1.body.version.versionNumber, 1);
  assert.equal(up1.body.version.versionedFileName, 'Test_Shader_Preview_v1.png');

  const delivId = up1.body.deliverable._id;
  const tlReviewId = up1.body.review._id;

  // Upload v2 on same deliverable — must NOT overwrite v1
  const up2 = await request(app)
    .post('/api/files/upload')
    .set('Authorization', `Bearer ${memberToken}`)
    .field('deliverableId', String(delivId))
    .field('versionDescription', 'Second pass with roughness fix')
    .attach('file', tmpFile);

  assert.equal(up2.status, 201);
  assert.equal(up2.body.version.versionNumber, 2);
  assert.equal(up2.body.version.versionedFileName, 'Test_Shader_Preview_v2.png');

  const allVersions = await DeliverableVersion.find({ deliverable: delivId });
  assert.equal(allVersions.length, 2);

  // Team Lead approves v2 -> auto-creates PM Final Approval stage
  const tlDecision = await request(app)
    .patch(`/api/reviews/${up2.body.review._id}/decision`)
    .set('Authorization', `Bearer ${leadToken}`)
    .send({ decision: 'Approved', feedback: 'Looks crisp!' });
  assert.equal(tlDecision.status, 200);
  assert.equal(tlDecision.body.deliverable.status, 'Team Lead Approved');

  // Member cannot perform PM final approval
  const reviewsRes = await request(app)
    .get(`/api/reviews?projectId=${project._id}&decision=Pending`)
    .set('Authorization', `Bearer ${pmToken}`);
  const pmReview = reviewsRes.body.reviews.find(
    (r) => String(r.deliverable._id) === String(delivId) && r.stage === 'project_manager'
  );
  assert.ok(pmReview);

  const deniedFinal = await request(app)
    .patch(`/api/reviews/${pmReview._id}/decision`)
    .set('Authorization', `Bearer ${memberToken}`)
    .send({ decision: 'Approved' });
  assert.equal(deniedFinal.status, 403);

  // PM grants Final Approval
  const pmFinal = await request(app)
    .patch(`/api/reviews/${pmReview._id}/decision`)
    .set('Authorization', `Bearer ${pmToken}`)
    .send({ decision: 'Approved', feedback: 'Approved for final delivery.' });
  assert.equal(pmFinal.status, 200);
  assert.equal(pmFinal.body.deliverable.status, 'Final Approved');

  if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
  // Also ensure earlier tlReviewId is valid
  assert.ok(tlReviewId);
});

test('Delay impact analysis does not mutate DB until PM approves and applies', async () => {
  const project = await Project.findOne({ code: 'CYB-101' });
  const t15 = await Task.findOne({ project: project._id, taskCode: 'CYB-T15' });
  const t18 = await Task.findOne({ project: project._id, taskCode: 'CYB-T18' });

  const originalProjEnd = project.expectedCompletionDate.toISOString();
  const originalT18Due = t18.dueDate.toISOString();

  // 1. Analyze delay (simulation only)
  const analyzeRes = await request(app)
    .post('/api/scheduling/analyze-delay')
    .set('Authorization', `Bearer ${pmToken}`)
    .send({
      projectId: String(project._id),
      delayedTaskId: String(t15._id),
      delayDays: 5,
    });

  assert.equal(analyzeRes.status, 200);
  assert.ok(analyzeRes.body.report.impactedTasks.length >= 2);
  assert.ok(analyzeRes.body.report.criticalPath.length >= 1);
  assert.equal(analyzeRes.body.report.requiresApproval, true);

  // Confirm DB was NOT modified during analysis
  const projectAfterAnalyze = await Project.findById(project._id);
  const t18AfterAnalyze = await Task.findById(t18._id);
  assert.equal(projectAfterAnalyze.expectedCompletionDate.toISOString(), originalProjEnd);
  assert.equal(t18AfterAnalyze.dueDate.toISOString(), originalT18Due);

  // 2. Team Lead cannot apply revised plan (PM / Super Admin only)
  const leadApply = await request(app)
    .post('/api/scheduling/apply-revised-plan')
    .set('Authorization', `Bearer ${leadToken}`)
    .send({
      projectId: String(project._id),
      delayedTaskId: String(t15._id),
      delayDays: 5,
    });
  assert.equal(leadApply.status, 403);

  // 3. PM approves & applies revised plan
  const pmApply = await request(app)
    .post('/api/scheduling/apply-revised-plan')
    .set('Authorization', `Bearer ${pmToken}`)
    .send({
      projectId: String(project._id),
      delayedTaskId: String(t15._id),
      delayDays: 5,
    });
  assert.equal(pmApply.status, 200);
  assert.equal(pmApply.body.appliedReport.applied, true);

  const t18Updated = await Task.findById(t18._id);
  assert.notEqual(t18Updated.dueDate.toISOString(), originalT18Due);
});

test('Analytics dashboard returns live database counts (>=100 tasks)', async () => {
  const res = await request(app)
    .get('/api/analytics/dashboard')
    .set('Authorization', `Bearer ${adminToken}`);

  assert.equal(res.status, 200);
  assert.equal(res.body.kpis.totalProjects, 4);
  assert.ok(res.body.kpis.totalTasks >= 100);
  assert.ok(res.body.charts.tasksByStatus.length === 7);
});
