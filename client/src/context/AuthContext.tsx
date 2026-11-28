import React, { createContext, useContext, useState, useEffect } from 'react';
import { User } from '../types';
import { apiClient } from '../api/client';
import { reconnectSocketWithToken } from '../api/socket';

interface AuthContextType {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  login: (identifier: string, password: string) => Promise<any>;
  register: (payload: {
    name: string;
    facultyId: string;
    email: string;
    password: string;
    confirmPassword: string;
    department?: string;
    designation?: string;
    phoneNumber?: string;
  }) => Promise<any>;
  verifyCode: (identifier: string, code: string) => Promise<any>;
  resendCode: (identifier: string) => Promise<any>;
  forgotPassword: (identifier: string) => Promise<any>;
  verifyResetCode: (identifier: string, code: string) => Promise<any>;
  resetPassword: (payload: {
    resetToken: string;
    newPassword: string;
    confirmPassword: string;
  }) => Promise<any>;
  logout: () => void;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(() => {
    const saved = localStorage.getItem('gbu_user');
    return saved ? JSON.parse(saved) : null;
  });
  const [token, setToken] = useState<string | null>(() => localStorage.getItem('gbu_auth_token'));
  const [isLoading, setIsLoading] = useState(true);

  const refreshProfile = async () => {
    const activeToken = localStorage.getItem('gbu_auth_token');
    if (!activeToken) {
      setUser(null);
      setIsLoading(false);
      return;
    }

    try {
      const res = await apiClient.get('/auth/me');
      if (res.data.success) {
        setUser(res.data.user);
        localStorage.setItem('gbu_user', JSON.stringify(res.data.user));
      }
    } catch {
      localStorage.removeItem('gbu_auth_token');
      localStorage.removeItem('gbu_user');
      setUser(null);
      setToken(null);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    refreshProfile();

    const handleExpired = () => {
      setUser(null);
      setToken(null);
    };

    window.addEventListener('gbu_auth_expired', handleExpired);
    return () => window.removeEventListener('gbu_auth_expired', handleExpired);
  }, []);

  const login = async (identifier: string, password: string) => {
    const res = await apiClient.post('/auth/login', { identifier, password });
    if (res.data.success && !res.data.requiresVerification && res.data.token) {
      const newToken = res.data.token;
      const newUser = res.data.user;

      localStorage.setItem('gbu_auth_token', newToken);
      localStorage.setItem('gbu_user', JSON.stringify(newUser));

      setToken(newToken);
      setUser(newUser);
      reconnectSocketWithToken(newToken);
    }
    return res.data;
  };

  const register = async (payload: {
    name: string;
    facultyId: string;
    email: string;
    password: string;
    confirmPassword: string;
    department?: string;
    designation?: string;
    phoneNumber?: string;
  }) => {
    const res = await apiClient.post('/auth/register', payload);
    return res.data;
  };

  const verifyCode = async (identifier: string, code: string) => {
    const res = await apiClient.post('/auth/verify-code', { identifier, code });
    if (res.data.success) {
      const newToken = res.data.token;
      const newUser = res.data.user;

      localStorage.setItem('gbu_auth_token', newToken);
      localStorage.setItem('gbu_user', JSON.stringify(newUser));

      setToken(newToken);
      setUser(newUser);
      reconnectSocketWithToken(newToken);
    }
    return res.data;
  };

  const resendCode = async (identifier: string) => {
    const res = await apiClient.post('/auth/resend-code', { identifier });
    return res.data;
  };

  const forgotPassword = async (identifier: string) => {
    const res = await apiClient.post('/auth/forgot-password', { identifier });
    return res.data;
  };

  const verifyResetCode = async (identifier: string, code: string) => {
    const res = await apiClient.post('/auth/verify-reset-code', { identifier, code });
    return res.data;
  };

  const resetPassword = async (payload: {
    resetToken: string;
    newPassword: string;
    confirmPassword: string;
  }) => {
    const res = await apiClient.post('/auth/reset-password', payload);
    return res.data;
  };

  const logout = () => {
    localStorage.removeItem('gbu_auth_token');
    localStorage.removeItem('gbu_user');
    setUser(null);
    setToken(null);
    reconnectSocketWithToken(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isLoading,
        login,
        register,
        verifyCode,
        resendCode,
        forgotPassword,
        verifyResetCode,
        resetPassword,
        logout,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
