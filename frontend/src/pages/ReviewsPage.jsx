import React, { useEffect, useState } from 'react';
import {
  ClipboardCheck,
  Upload,
  Download,
  CheckCircle2,
  XCircle,
  RotateCcw,
  GitCommit,
  FileDiff,
} from 'lucide-react';
import dayjs from 'dayjs';
import api, { downloadAuthenticatedFile } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { Modal, StatusBadge, formatFileSize } from '../components/UI';

export default function ReviewsPage() {
  const { user, hasRole } = useAuth();
  const canUpload = hasRole('super_admin', 'project_manager', 'team_lead', 'team_member');

  const [deliverables, setDeliverables] = useState([]);
  const [pendingReviews, setPendingReviews] = useState([]);
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);

  const [newVersionTarget, setNewVersionTarget] = useState(null);
  const [versionFile, setVersionFile] = useState(null);
  const [versionNotes, setVersionNotes] = useState('');

  const [decisionTarget, setDecisionTarget] = useState(null);
  const [decisionChoice, setDecisionChoice] = useState('Approved');
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');

  const [compareDeliv, setCompareDeliv] = useState(null);

  const load = async () => {
    setLoading(true);
    try {
      const [dRes, rRes, pRes] = await Promise.all([
        api.get('/reviews/deliverables'),
        api.get('/reviews?decision=Pending'),
        api.get('/projects'),
      ]);
      setDeliverables(dRes.data.deliverables || []);
      setPendingReviews(rRes.data.reviews || []);
      setProjects(pRes.data.projects || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const canActOnReviewStage = (stage) => {
    if (!user) return false;
    if (stage === 'team_lead') return ['team_lead', 'project_manager', 'super_admin'].includes(user.role);
    if (stage === 'project_manager') return ['project_manager', 'super_admin'].includes(user.role);
    if (stage === 'client') return ['client', 'project_manager', 'super_admin'].includes(user.role);
    return false;
  };

  const handleUploadNewVersion = async (e) => {
    e.preventDefault();
    if (!versionFile || !newVersionTarget) return;
    setError('');
    try {
      const fd = new FormData();
      fd.append('deliverableId', newVersionTarget._id);
      fd.append('versionDescription', versionNotes);
      fd.append('file', versionFile);
      await api.post('/files/upload', fd);
      setNewVersionTarget(null);
      setVersionFile(null);
      setVersionNotes('');
      load();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed uploading new version.');
    }
  };

  const handleDecisionSubmit = async (e) => {
    e.preventDefault();
    if (!decisionTarget) return;
    setError('');
    try {
      await api.patch(`/reviews/${decisionTarget._id}/decision`, {
        decision: decisionChoice,
        feedback,
      });
      setDecisionTarget(null);
      setFeedback('');
      load();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed submitting review decision.');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
          <ClipboardCheck className="w-6 h-6 text-indigo-600" />
          Deliverable Version Control & Approval Pipeline
        </h1>
        <p className="text-sm text-slate-500">
          Team Member Upload → Team Lead Review → Changes Requested / Approved → PM Final Approval → Client Sign-off
        </p>
      </div>

      {/* Pending Review Queue */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
        <h2 className="text-sm font-bold text-slate-900 mb-3">
          Pending Review Gates ({pendingReviews.length})
        </h2>
        {pendingReviews.length === 0 ? (
          <p className="text-xs text-slate-500 py-4">No deliverables currently awaiting review.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {pendingReviews.map((rev) => {
              const allowed = canActOnReviewStage(rev.stage);
              return (
                <div
                  key={rev._id}
                  className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-indigo-600 uppercase">
                        Stage: {rev.stage.replace('_', ' ')}
                      </span>
                      <StatusBadge value={rev.decision} />
                    </div>
                    <h4 className="text-sm font-bold text-slate-900 mt-1">{rev.deliverable?.title}</h4>
                    <p className="text-xs text-slate-600 mt-0.5">
                      {rev.project?.code} • File: <strong>{rev.version?.versionedFileName}</strong> (v
                      {rev.version?.versionNumber})
                    </p>
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200">
                    <button
                      onClick={() =>
                        downloadAuthenticatedFile(
                          `/files/download/${rev.version?._id}`,
                          rev.version?.versionedFileName
                        )
                      }
                      className="text-xs font-semibold text-slate-700 hover:text-indigo-600 flex items-center gap-1"
                    >
                      <Download className="w-3.5 h-3.5" /> Inspect File
                    </button>
                    {allowed ? (
                      <button
                        onClick={() => {
                          setDecisionTarget(rev);
                          setDecisionChoice('Approved');
                          setFeedback('');
                          setError('');
                        }}
                        className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold"
                      >
                        Review & Decide
                      </button>
                    ) : (
                      <span className="text-[11px] text-slate-400 italic">
                        Awaiting {rev.stage.replace('_', ' ')}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Deliverables & Complete Version History */}
      {loading ? (
        <div className="h-52 bg-white rounded-2xl border border-slate-200 animate-pulse" />
      ) : (
        <div className="space-y-4">
          {deliverables.map((d) => (
            <div key={d._id} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-100">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-indigo-600">{d.project?.code}</span>
                    <StatusBadge value={d.status} />
                    <span className="text-xs font-semibold text-slate-500">
                      Latest: v{d.currentVersion}
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-slate-900 mt-1">{d.title}</h3>
                  <p className="text-xs text-slate-500">{d.description}</p>
                </div>

                <div className="flex flex-wrap gap-2">
                  {d.versions?.length >= 2 && (
                    <button
                      onClick={() => setCompareDeliv(d)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <FileDiff className="w-3.5 h-3.5" /> Compare Versions
                    </button>
                  )}
                  {canUpload && (
                    <button
                      onClick={() => {
                        setNewVersionTarget(d);
                        setError('');
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold"
                    >
                      <Upload className="w-3.5 h-3.5" /> Upload v{(d.currentVersion || 0) + 1}
                    </button>
                  )}
                </div>
              </div>

              {/* Version History Timeline (never overwrites previous versions) */}
              <div className="mt-4 grid grid-cols-1 lg:grid-cols-2 gap-5">
                <div>
                  <h4 className="text-xs font-bold text-slate-700 mb-2 flex items-center gap-1.5">
                    <GitCommit className="w-4 h-4 text-indigo-500" />
                    Version History ({d.versions?.length || 0} preserved)
                  </h4>
                  <div className="space-y-2">
                    {(d.versions || []).map((v) => (
                      <div
                        key={v._id}
                        className={`p-3 rounded-xl border flex items-center justify-between gap-2 text-xs ${
                          v.isApproved
                            ? 'bg-emerald-50/60 border-emerald-200'
                            : 'bg-slate-50 border-slate-200'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-slate-900">v{v.versionNumber}</span>
                            <span className="font-medium text-indigo-700 truncate">{v.versionedFileName}</span>
                            {v.isApproved && (
                              <span className="px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-bold">
                                APPROVED
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            {v.description} • {formatFileSize(v.fileSize)} • By {v.uploadedBy?.name} on{' '}
                            {dayjs(v.createdAt).format('MMM D, HH:mm')}
                          </div>
                        </div>
                        <button
                          onClick={() =>
                            downloadAuthenticatedFile(`/files/download/${v._id}`, v.versionedFileName)
                          }
                          className="p-2 rounded-lg bg-white border border-slate-200 hover:border-indigo-300 text-slate-700 shrink-0"
                          title={`Download ${v.versionedFileName}`}
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Review History */}
                <div>
                  <h4 className="text-xs font-bold text-slate-700 mb-2">Review & Feedback Audit Trail</h4>
                  <div className="space-y-2">
                    {(d.reviews || []).map((r) => (
                      <div key={r._id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-slate-800 uppercase text-[11px]">
                            {r.stage.replace('_', ' ')} (v{r.version?.versionNumber})
                          </span>
                          <StatusBadge value={r.decision} />
                        </div>
                        {r.feedback && <p className="text-slate-600 mt-1">{r.feedback}</p>}
                        <div className="text-[10px] text-slate-400 mt-1">
                          {r.reviewer ? `Reviewed by ${r.reviewer.name}` : 'Pending assignment'}
                          {r.decidedAt ? ` • ${dayjs(r.decidedAt).format('MMM D, YYYY HH:mm')}` : ''}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Upload New Version Modal */}
      <Modal
        open={Boolean(newVersionTarget)}
        onClose={() => setNewVersionTarget(null)}
        title={`Upload New Version for "${newVersionTarget?.title}"`}
        subtitle={`Previous versions (v1..v${newVersionTarget?.currentVersion}) remain preserved`}
      >
        {error && <div className="mb-3 p-3 bg-rose-50 text-rose-700 rounded-xl text-xs">{error}</div>}
        <form onSubmit={handleUploadNewVersion} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              New Version File (v{(newVersionTarget?.currentVersion || 0) + 1}) *
            </label>
            <input
              type="file"
              required
              onChange={(e) => setVersionFile(e.target.files?.[0] || null)}
              className="w-full text-xs border border-slate-300 rounded-xl p-2"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Change Notes *</label>
            <textarea
              required
              rows={3}
              value={versionNotes}
              onChange={(e) => setVersionNotes(e.target.value)}
              placeholder="Summarize fixes or updates addressed in this revision..."
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setNewVersionTarget(null)} className="px-4 py-2 rounded-xl border text-xs font-semibold">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold">
              Submit Version
            </button>
          </div>
        </form>
      </Modal>

      {/* Review Decision Modal */}
      <Modal
        open={Boolean(decisionTarget)}
        onClose={() => setDecisionTarget(null)}
        title="Submit Review Decision"
        subtitle={`${decisionTarget?.deliverable?.title} — Stage: ${decisionTarget?.stage?.replace('_', ' ')}`}
      >
        {error && <div className="mb-3 p-3 bg-rose-50 text-rose-700 rounded-xl text-xs">{error}</div>}
        <form onSubmit={handleDecisionSubmit} className="space-y-4">
          <div className="grid grid-cols-3 gap-2">
            {[
              { value: 'Approved', icon: CheckCircle2, active: 'bg-emerald-600 text-white border-emerald-600' },
              { value: 'Changes Requested', icon: RotateCcw, active: 'bg-amber-500 text-white border-amber-500' },
              { value: 'Rejected', icon: XCircle, active: 'bg-rose-600 text-white border-rose-600' },
            ].map((opt) => {
              const Icon = opt.icon;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setDecisionChoice(opt.value)}
                  className={`p-3 rounded-xl border text-xs font-semibold flex flex-col items-center gap-1.5 transition-all ${
                    decisionChoice === opt.value ? opt.active : 'bg-white text-slate-700 border-slate-200'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {opt.value}
                </button>
              );
            })}
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Review Feedback</label>
            <textarea
              rows={3}
              required={decisionChoice !== 'Approved'}
              value={feedback}
              onChange={(e) => setFeedback(e.target.value)}
              placeholder="Provide detailed feedback, timestamps, or approval notes..."
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setDecisionTarget(null)} className="px-4 py-2 rounded-xl border text-xs font-semibold">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold">
              Record Decision
            </button>
          </div>
        </form>
      </Modal>

      {/* Version Metadata Comparison Modal */}
      <Modal
        open={Boolean(compareDeliv)}
        onClose={() => setCompareDeliv(null)}
        title={`Version Metadata Comparison — ${compareDeliv?.title}`}
      >
        {compareDeliv && (
          <table className="w-full text-left text-xs border border-slate-200 rounded-xl overflow-hidden">
            <thead className="bg-slate-50 text-slate-500">
              <tr>
                <th className="p-2.5">Version</th>
                <th className="p-2.5">Filename</th>
                <th className="p-2.5">Size</th>
                <th className="p-2.5">Uploaded By</th>
                <th className="p-2.5">Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {compareDeliv.versions.map((v) => (
                <tr key={v._id}>
                  <td className="p-2.5 font-bold">v{v.versionNumber}</td>
                  <td className="p-2.5 text-indigo-600 font-medium">{v.versionedFileName}</td>
                  <td className="p-2.5">{formatFileSize(v.fileSize)}</td>
                  <td className="p-2.5">{v.uploadedBy?.name}</td>
                  <td className="p-2.5 text-slate-600">{v.description}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Modal>
    </div>
  );
}
