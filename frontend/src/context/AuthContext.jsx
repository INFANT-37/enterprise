import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { io } from 'socket.io-client';
import api from '../services/api';

const AuthContext = createContext(null);

export const ROLE_LABELS = {
  super_admin: 'Super Admin',
  project_manager: 'Project Manager',
  team_lead: 'Team Lead',
  team_member: 'Developer / Designer / Artist',
  client: 'Client / Reviewer',
};

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [socket, setSocket] = useState(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [liveToast, setLiveToast] = useState(null);

  const fetchUnreadCount = useCallback(async () => {
    try {
      const { data } = await api.get('/system/notifications?unreadOnly=true');
      setUnreadCount(data.unreadCount || 0);
    } catch {
      // ignore if unauthenticated
    }
  }, []);

  const loadUser = useCallback(async () => {
    const token = sessionStorage.getItem('proflow_token');
    if (!token) {
      setLoading(false);
      return;
    }
    try {
      const { data } = await api.get('/auth/me');
      setUser(data.user);
      await fetchUnreadCount();
    } catch {
      sessionStorage.removeItem('proflow_token');
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, [fetchUnreadCount]);

  useEffect(() => {
    loadUser();
  }, [loadUser]);

  // Connect Socket.IO when authenticated
  useEffect(() => {
    const token = sessionStorage.getItem('proflow_token');
    if (!user || !token) {
      if (socket) {
        socket.disconnect();
        setSocket(null);
      }
      return;
    }

    const s = io(import.meta.env.VITE_SOCKET_URL || '/', {
      auth: { token },
      transports: ['websocket', 'polling'],
    });

    s.on('notification:new', (notif) => {
      setUnreadCount((c) => c + 1);
      setLiveToast(notif);
      setTimeout(() => setLiveToast(null), 5000);
    });

    setSocket(s);

    return () => {
      s.disconnect();
    };
  }, [user]);

  const login = async (email, password) => {
    const { data } = await api.post('/auth/login', { email, password });
    sessionStorage.setItem('proflow_token', data.token);
    setUser(data.user);
    await fetchUnreadCount();
    return data.user;
  };

  const register = async (payload) => {
    const { data } = await api.post('/auth/register', payload);
    sessionStorage.setItem('proflow_token', data.token);
    setUser(data.user);
    return data.user;
  };

  const logout = () => {
    sessionStorage.removeItem('proflow_token');
    if (socket) socket.disconnect();
    setSocket(null);
    setUser(null);
    setUnreadCount(0);
  };

  const hasRole = (...roles) => user && roles.includes(user.role);

  return (
    <AuthContext.Provider
      value={{
        user,
        setUser,
        loading,
        socket,
        unreadCount,
        setUnreadCount,
        fetchUnreadCount,
        liveToast,
        setLiveToast,
        login,
        register,
        logout,
        hasRole,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
