'use client';

import { useCallback, useEffect, useState } from 'react';
import { clearToken, getToken, saveToken } from './api-client';

export function saveSession(token: string, email: string) {
  if (typeof window === 'undefined') return;
  // api.login / verifyEmail already stored the session where "remember me" put it.
  if (!getToken()) saveToken(token);
  localStorage.setItem('userEmail', email);
}

export function getUserEmail(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('userEmail');
}

export function clearSession() {
  clearToken();
  if (typeof window !== 'undefined') {
    localStorage.removeItem('userEmail');
  }
}

export function useAuth() {
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [email, setEmail] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  const refresh = useCallback(() => {
    setIsLoggedIn(!!getToken());
    setEmail(getUserEmail());
    setReady(true);
  }, []);

  useEffect(() => {
    refresh();
    window.addEventListener('auth-changed', refresh);
    return () => window.removeEventListener('auth-changed', refresh);
  }, [refresh]);

  function logout() {
    clearSession();
    window.dispatchEvent(new Event('auth-changed'));
    refresh();
  }

  function onLogin(token: string, userEmail: string) {
    saveSession(token, userEmail);
    window.dispatchEvent(new Event('auth-changed'));
    refresh();
  }

  return { isLoggedIn, email, ready, logout, onLogin };
}

export function notifyAuthChange() {
  window.dispatchEvent(new Event('auth-changed'));
}
