import { createContext, useContext } from 'react';
import { APP_NAME } from '../utils/constants.js';
import { useHealthCheck } from '../hooks/useHealthCheck.js';

const AppContext = createContext(null);

export function AppProvider({ children }) {
  const { health, loading, error, refreshHealth } = useHealthCheck();

  const value = {
    appName: APP_NAME,
    health,
    healthLoading: loading,
    healthError: error,
    refreshHealth,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
}
