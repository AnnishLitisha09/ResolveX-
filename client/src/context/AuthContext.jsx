import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { getStoredAuthToken, setAuthToken } from '../services/api.js';
import {
  fetchCurrentUser,
  loginUser,
  logoutUser,
  registerCitizen,
} from '../services/authService.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [token, setTokenState] = useState(() => getStoredAuthToken());
  const [user, setUser] = useState(null);
  const [isLoading, setIsLoading] = useState(() => Boolean(getStoredAuthToken()));

  const clearSession = useCallback(() => {
    setAuthToken(null);
    setTokenState(null);
    setUser(null);
  }, []);

  const applySession = useCallback((nextToken, nextUser) => {
    setAuthToken(nextToken);
    setTokenState(nextToken);
    setUser(nextUser);
  }, []);

  const refreshUser = useCallback(async () => {
    const activeToken = getStoredAuthToken();
    if (!activeToken) {
      clearSession();
      setIsLoading(false);
      return null;
    }

    setIsLoading(true);
    try {
      const response = await fetchCurrentUser();
      const fetchedUser = response.data?.user ?? null;
      if (!fetchedUser) {
        clearSession();
        return null;
      }
      setUser(fetchedUser);
      setTokenState(activeToken);
      return fetchedUser;
    } catch {
      clearSession();
      return null;
    } finally {
      setIsLoading(false);
    }
  }, [clearSession]);

  useEffect(() => {
    if (token && !user) {
      refreshUser();
    } else {
      setIsLoading(false);
    }
  }, [token, user, refreshUser]);

  const register = useCallback(
    async (payload) => {
      const response = await registerCitizen(payload);
      const { user: createdUser, token: issuedToken } = response.data;
      applySession(issuedToken, createdUser);
      return createdUser;
    },
    [applySession]
  );

  const login = useCallback(
    async (credentials) => {
      const response = await loginUser(credentials);
      const { user: authenticatedUser, token: issuedToken } = response.data;
      applySession(issuedToken, authenticatedUser);
      return authenticatedUser;
    },
    [applySession]
  );

  const logout = useCallback(async () => {
    try {
      if (getStoredAuthToken()) {
        await logoutUser();
      }
    } catch {
      // Clear local session even if token was already expired or server unreachable
    } finally {
      clearSession();
    }
  }, [clearSession]);

  const value = {
    user,
    token,
    isAuthenticated: Boolean(user && token),
    isLoading,
    register,
    login,
    logout,
    refreshUser,
    updateUser: setUser,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
