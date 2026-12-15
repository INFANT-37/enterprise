import React, { useEffect, useState } from 'react';
import { Settings, Save, Lock, Building } from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';

export default function SettingsPage() {
  const { user, setUser, hasRole } = useAuth();
  const isSuperAdmin = hasRole('super_admin');

  const [profile, setProfile] = useState({
    name: user?.name || '',
    department: user?.department || '',
    designation: user?.designation || '',
    phone: user?.phone || '',
    availability: user?.availability || 'Available',
  });
  const [passwords, setPasswords] = useState({ currentPassword: '', newPassword: '' });
  const [org, setOrg] = useState(null);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    api.get('/system/settings').then((res) => setOrg(res.data.settings));
  }, []);

  const saveProfile = async (e) => {
    e.preventDefault();
    setStatusMsg('');
    setErrorMsg('');
    try {
      const { data } = await api.put('/auth/profile', profile);
      setUser(data.user);
      setStatusMsg('Profile updated successfully.');
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Failed updating profile.');
    }
  };

  const updatePassword = async (e) => {
    e.preventDefault();
    setStatusMsg('');
    setErrorMsg('');
    try {
      await api.put('/auth/password', passwords);
      setPasswords({ currentPassword: '', newPassword: '' });
      setStatusMsg('Password updated successfully.');
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Failed changing password.');
    }
  };

  const saveOrgSettings = async (e) => {
    e.preventDefault();
    setStatusMsg('');
    setErrorMsg('');
    try {
      const { data } = await api.put('/system/settings', org);
      setOrg(data.settings);
      setStatusMsg('Organization settings saved.');
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Failed saving organization settings.');
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
          <Settings className="w-6 h-6 text-indigo-600" /> Profile & Organization Settings
        </h1>
        <p className="text-sm text-slate-500">Manage your account preferences, security, and studio configuration</p>
      </div>

      {statusMsg && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-700">
          {statusMsg}
        </div>
      )}
      {errorMsg && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
          {errorMsg}
        </div>
      )}

      {/* User Profile */}
      <form onSubmit={saveProfile} className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
        <h2 className="text-sm font-bold text-slate-900">Personal Profile</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
            <input
              value={profile.name}
              onChange={(e) => setProfile({ ...profile, name: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Availability</label>
            <select
              value={profile.availability}
              onChange={(e) => setProfile({ ...profile, availability: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
            >
              {['Available', 'Busy', 'Partially Available', 'On Leave'].map((a) => (
                <option key={a} value={a}>{a}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Department</label>
            <input
              value={profile.department}
              onChange={(e) => setProfile({ ...profile, department: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Designation</label>
            <input
              value={profile.designation}
              onChange={(e) => setProfile({ ...profile, designation: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
            />
          </div>
        </div>
        <button type="submit" className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold">
          <Save className="w-3.5 h-3.5" /> Save Profile
        </button>
      </form>

      {/* Security / Change Password */}
      <form onSubmit={updatePassword} className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
        <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
          <Lock className="w-4 h-4 text-slate-500" /> Change Password
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Current Password</label>
            <input
              type="password"
              required
              value={passwords.currentPassword}
              onChange={(e) => setPasswords({ ...passwords, currentPassword: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">New Password (min 6 chars)</label>
            <input
              type="password"
              required
              minLength={6}
              value={passwords.newPassword}
              onChange={(e) => setPasswords({ ...passwords, newPassword: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
            />
          </div>
        </div>
        <button type="submit" className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold">
          Update Password
        </button>
      </form>

      {/* Organization Settings (Super Admin) */}
      {org && (
        <form onSubmit={saveOrgSettings} className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <Building className="w-4 h-4 text-indigo-600" /> Organization Settings
            </h2>
            {!isSuperAdmin && (
              <span className="text-[11px] text-slate-400">Read-only (Super Admin required to edit)</span>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Organization Name</label>
              <input
                disabled={!isSuperAdmin}
                value={org.organizationName}
                onChange={(e) => setOrg({ ...org, organizationName: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm disabled:bg-slate-50"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Overload Threshold (%)</label>
              <input
                type="number"
                disabled={!isSuperAdmin}
                value={org.overloadThresholdPercent}
                onChange={(e) => setOrg({ ...org, overloadThresholdPercent: Number(e.target.value) })}
                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm disabled:bg-slate-50"
              />
            </div>
          </div>
          {isSuperAdmin && (
            <button type="submit" className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold">
              Save Organization Settings
            </button>
          )}
        </form>
      )}
    </div>
  );
}
