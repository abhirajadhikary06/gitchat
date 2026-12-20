import { useEffect } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { AppShell } from '@/components/layout/AppShell';
import { LoginPage } from '@/features/auth/LoginPage';
import { ChatView } from '@/features/chat/ChatView';
import { useTheme } from '@/hooks/useTheme';
import { useAuthStore } from '@/stores/authStore';
import { useChatStore } from '@/stores/chatStore';

function AuthenticatedApp() {
  const activeConversationId = useChatStore((s) => s.activeConversationId);

  return (
    <AppShell>
      {activeConversationId ? (
        <ChatView conversationId={activeConversationId} />
      ) : (
        <div className="flex h-full flex-col items-center justify-center text-slate-400">
          <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-slate-100 dark:bg-slate-800">
            <span className="font-mono text-2xl font-bold text-brand-600">{`{}`}</span>
          </div>
          <p className="text-lg font-medium text-slate-600 dark:text-slate-300">
            Welcome to GitChat
          </p>
          <p className="mt-1 text-sm">
            Select a conversation or discover developers to start chatting
          </p>
        </div>
      )}
    </AppShell>
  );
}

export function App() {
  useTheme();
  const { user, initialized, fetchMe } = useAuthStore();

  useEffect(() => {
    fetchMe();
  }, [fetchMe]);

  if (!initialized) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-brand-600 border-t-transparent" />
      </div>
    );
  }

  return (
    <Routes>
      <Route
        path="/"
        element={user ? <AuthenticatedApp /> : <Navigate to="/login" replace />}
      />
      <Route
        path="/login"
        element={user ? <Navigate to="/" replace /> : <LoginPage />}
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
