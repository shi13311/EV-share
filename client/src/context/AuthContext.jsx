import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { authService } from '../services';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  /**
   * Check authentication state with server using HttpOnly cookie session
   */
  const checkAuthStatus = useCallback(async () => {
    try {
      setLoading(true);
      const response = await authService.getMe();
      if (response?.data?.user) {
        setUser(response.data.user);
        authService.setCurrentUser?.(response.data.user);
      } else {
        setUser(null);
        authService.setCurrentUser?.(null);
      }
    } catch (error) {
      setUser(null);
      authService.setCurrentUser?.(null);
    } finally {
      setLoading(false);
    }
  }, []);

  // Restore authenticated session on initial mount/refresh
  useEffect(() => {
    checkAuthStatus();
  }, [checkAuthStatus]);

  /**
   * Log in user with credentials
   */
  const login = async (credentials) => {
    const response = await authService.login(credentials);
    const loggedInUser = response?.data?.user;
    setUser(loggedInUser);
    authService.setCurrentUser?.(loggedInUser);
    return loggedInUser;
  };

  /**
   * Register new Driver or Host
   */
  const register = async (userData) => {
    const response = await authService.register(userData);
    const registeredUser = response?.data?.user;
    setUser(registeredUser);
    authService.setCurrentUser?.(registeredUser);
    return registeredUser;
  };

  /**
   * Log out user and clear session
   */
  const logout = async () => {
    try {
      await authService.logout();
    } finally {
      setUser(null);
      authService.setCurrentUser?.(null);
    }
  };

  const value = {
    user,
    loading,
    isAuthenticated: Boolean(user),
    login,
    register,
    logout,
    checkAuthStatus
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

/**
 * Hook to consume AuthContext cleanly
 */
export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

export default AuthContext;
