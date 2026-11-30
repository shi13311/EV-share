import React from 'react';
import { BrowserRouter } from 'react-router-dom';
import { AuthProvider } from './context';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import AppRoutes from './routes/AppRoutes';
import './App.css';

export function App() {
  const rawBase = import.meta.env.BASE_URL || '/';
  const basename = rawBase.endsWith('/') && rawBase !== '/' ? rawBase.slice(0, -1) : rawBase;

  return (
    <ErrorBoundary>
      <BrowserRouter basename={basename === '/' ? undefined : basename}>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </BrowserRouter>
    </ErrorBoundary>
  );
}

export default App;
