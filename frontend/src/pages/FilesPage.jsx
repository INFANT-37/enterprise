import React, { useEffect, useState } from 'react';
import {
  FileArchive,
  Upload,
  Download,
  Search,
  Image as ImageIcon,
  Film,
  Box,
  FileText,
  Layers,
  CheckCircle2,
} from 'lucide-react';
import dayjs from 'dayjs';
import api, { downloadAuthenticatedFile } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { Modal, StatusBadge, EmptyState, formatFileSize } from '../components/UI';

const CATEGORY_ICONS = {
  image: ImageIcon,
  video: Film,
  model3d: Box,
  pdf: FileText,
  design: Layers,
  archive: FileArchive,
};

export default function FilesPage() {
  const { hasRole } = useAuth();
  const canUpload = hasRole('super_admin', 'project_manager', 'team_lead', 'team_member');

  const [files, setFiles] = useState([]);
  const [projects, setProjects] = useState([]);
  const [filters, setFilters] = useState({ projectId: '', category: '', search: '' });
  const [loading, setLoading] = useState(true);

  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadForm, setUploadForm] = useState({
    projectId: '',
    title: '',
    versionDescription: '',
    file: null,
  });
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const [fRes, pRes] = await Promise.all([
        api.get('/files/all', {
          params: {
            projectId: filters.projectId || undefined,
            category: filters.category || undefined,
            search: filters.search || undefined,
          },
        }),
        api.get('/projects'),
      ]);
      setFiles(fRes.data.files || []);
      setProjects(pRes.data.projects || []);
      if (!uploadForm.projectId && pRes.data.projects?.length > 0) {
        setUploadForm((prev) => ({ ...prev, projectId: pRes.data.projects[0]._id }));
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [filters]);

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!uploadForm.file) return;
    setUploading(true);
    setError('');
    try {
      const fd = new FormData();
      fd.append('projectId', uploadForm.projectId);
      fd.append('title', uploadForm.title);
      fd.append('versionDescription', uploadForm.versionDescription);
      fd.append('file', uploadForm.file);

      await api.post('/files/upload', fd);
      setUploadOpen(false);
      setUploadForm((prev) => ({ ...prev, title: '', versionDescription: '', file: null }));
      load();
    } catch (err) {
      setError(err.response?.data?.message || 'Upload failed.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Files & Production Assets</h1>
          <p className="text-sm text-slate-500">
            Permission-protected repository for 3D models, videos, design kits, PDFs, and archives
          </p>
        </div>
        {canUpload && (
          <button
            onClick={() => {
              setError('');
              setUploadOpen(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-sm"
          >
            <Upload className="w-4 h-4" /> Upload Asset
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            value={filters.search}
            onChange={(e) => setFilters({ ...filters, search: e.target.value })}
            placeholder="Search filename or notes..."
            className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-xl text-sm outline-none"
          />
        </div>
        <select
          value={filters.projectId}
          onChange={(e) => setFilters({ ...filters, projectId: e.target.value })}
          className="px-3 py-2 border border-slate-200 rounded-xl text-sm"
        >
          <option value="">All Accessible Projects</option>
          {projects.map((p) => (
            <option key={p._id} value={p._id}>{p.code} — {p.name}</option>
          ))}
        </select>
        <select
          value={filters.category}
          onChange={(e) => setFilters({ ...filters, category: e.target.value })}
          className="px-3 py-2 border border-slate-200 rounded-xl text-sm"
        >
          <option value="">All File Types</option>
          <option value="model3d">3D Models (.glb, .fbx, .obj, .blend)</option>
          <option value="video">Videos (.mp4, .mov, .webm)</option>
          <option value="image">Images (.png, .jpg, .exr)</option>
          <option value="design">Design Files (.fig, .psd, .ai)</option>
          <option value="pdf">PDF Documents</option>
          <option value="archive">ZIP Archives</option>
        </select>
      </div>

      {loading ? (
        <div className="h-52 bg-white rounded-2xl border border-slate-200 animate-pulse" />
      ) : files.length === 0 ? (
        <EmptyState
          icon={FileArchive}
          title="No assets found"
          description="Upload project files or adjust filters to view versioned studio assets."
        />
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase text-[11px] border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3">Asset File</th>
                  <th className="px-4 py-3">Project</th>
                  <th className="px-4 py-3">Version</th>
                  <th className="px-4 py-3">Type & Size</th>
                  <th className="px-4 py-3">Uploaded By</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {files.map((f) => {
                  const Icon = CATEGORY_ICONS[f.fileCategory] || FileArchive;
                  return (
                    <tr key={f._id} className="hover:bg-slate-50">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                            <Icon className="w-4 h-4" />
                          </div>
                          <div>
                            <div className="font-semibold text-slate-900">{f.versionedFileName}</div>
                            <div className="text-[11px] text-slate-500 truncate max-w-xs">{f.description}</div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-700">
                        {f.project?.code} — {f.project?.name}
                      </td>
                      <td className="px-4 py-3">
                        <span className="px-2 py-0.5 rounded bg-slate-100 font-bold text-slate-700">
                          v{f.versionNumber}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        <span className="uppercase font-semibold">{f.fileCategory}</span> • {formatFileSize(f.fileSize)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-slate-800 font-medium">{f.uploadedBy?.name}</div>
                        <div className="text-[10px] text-slate-400">
                          {dayjs(f.createdAt).format('MMM D, YYYY HH:mm')}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        {f.isApproved ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold">
                            <CheckCircle2 className="w-3 h-3" /> Approved
                          </span>
                        ) : (
                          <StatusBadge value={f.deliverable?.status || 'Submitted'} />
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          onClick={() =>
                            downloadAuthenticatedFile(
                              `/files/download/${f._id}`,
                              f.versionedFileName || f.originalFileName
                            )
                          }
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold"
                        >
                          <Download className="w-3.5 h-3.5" /> Download
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal open={uploadOpen} onClose={() => setUploadOpen(false)} title="Upload Production Asset">
        {error && <div className="mb-3 p-3 bg-rose-50 text-rose-700 rounded-xl text-xs">{error}</div>}
        <form onSubmit={handleUpload} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Project *</label>
            <select
              required
              value={uploadForm.projectId}
              onChange={(e) => setUploadForm({ ...uploadForm, projectId: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
            >
              {projects.map((p) => (
                <option key={p._id} value={p._id}>{p.code} — {p.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Deliverable Title *</label>
            <input
              required
              value={uploadForm.title}
              onChange={(e) => setUploadForm({ ...uploadForm, title: e.target.value })}
              placeholder="e.g., Product_Animation"
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Version Notes</label>
            <textarea
              rows={2}
              value={uploadForm.versionDescription}
              onChange={(e) => setUploadForm({ ...uploadForm, versionDescription: e.target.value })}
              placeholder="Describe changes in this upload..."
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Select File (Images, Videos, PDF, 3D Models, ZIP, Design) *
            </label>
            <input
              type="file"
              required
              onChange={(e) => setUploadForm({ ...uploadForm, file: e.target.files?.[0] || null })}
              className="w-full text-xs border border-slate-300 rounded-xl p-2"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setUploadOpen(false)} className="px-4 py-2 rounded-xl border text-xs font-semibold">
              Cancel
            </button>
            <button
              type="submit"
              disabled={uploading}
              className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold"
            >
              {uploading ? 'Uploading...' : 'Upload & Submit for Review'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
