import { Loader2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useSearchParams } from 'react-router-dom';
import { CreatePost } from './components/CreatePost';
import { MobileShell } from './components/MobileShell';
import { AuthProvider, useAuth } from './hooks/useAuth';
import { ThemeProvider } from './hooks/useTheme';
import { ToastProvider } from './hooks/useToast';
import { Challenges } from './pages/Challenges';
import { ChatRoom } from './pages/ChatRoom';
import { Chats } from './pages/Chats';
import { ClassPage } from './pages/ClassPage';
import { Dating } from './pages/Dating';
import { CaptionThis } from './pages/games/CaptionThis';
import { EmojiGuess } from './pages/games/EmojiGuess';
import { GuessFootballer } from './pages/games/GuessFootballer';
import { NeverHaveIEver } from './pages/games/NeverHaveIEver';
import { ShengQuiz } from './pages/games/ShengQuiz';
import { TapBattle } from './pages/games/TapBattle';
import { TriviaMaster } from './pages/games/TriviaMaster';
import { TruthOrDare } from './pages/games/TruthOrDare';
import { WouldYouRather } from './pages/games/WouldYouRather';
import { Home } from './pages/Home';
import { PrivacyPage, TermsPage } from './pages/LegalPages';
import { LoginPage } from './pages/LoginPage';
import { Profile } from './pages/Profile';
import { Reels } from './pages/Reels';
import { Search } from './pages/Search';
import { SignUpPage } from './pages/SignUpPage';
import { WelcomePage } from './pages/WelcomePage';

function FullScreenLoader() {
  return (
    <MobileShell>
      <div className="flex flex-1 items-center justify-center">
        <Loader2 className="h-7 w-7 animate-spin text-[#EC4899]" aria-label="Loading session" />
      </div>
    </MobileShell>
  );
}

function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <FullScreenLoader />;
  if (!user) return <Navigate to="/" replace />;
  return <>{children}</>;
}

function RedirectIfAuth({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const [searchParams] = useSearchParams();
  if (loading) return <FullScreenLoader />;
  if (user) {
    const rawNext = searchParams.get('next') ?? '';
    const safeNext = rawNext.startsWith('/') && !rawNext.startsWith('//') ? rawNext : '/home';
    return <Navigate to={safeNext} replace />;
  }
  return <>{children}</>;
}

function AdminEntryRoute() {
  const { user, loading } = useAuth();
  if (loading) return <FullScreenLoader />;
  if (!user) {
    return <Navigate to="/login?next=%2Fgames%2Fcaption-this%3Ftab%3Dadmin" replace />;
  }
  return <Navigate to="/games/caption-this?tab=admin" replace />;
}

function AppRoutes() {
  return (
    <Routes>
      <Route
        path="/"
        element={
          <RedirectIfAuth>
            <WelcomePage />
          </RedirectIfAuth>
        }
      />
      <Route
        path="/login"
        element={
          <RedirectIfAuth>
            <LoginPage />
          </RedirectIfAuth>
        }
      />
      <Route path="/signup" element={<SignUpPage />} />
      <Route path="/terms" element={<TermsPage />} />
      <Route path="/privacy" element={<PrivacyPage />} />

      <Route
        path="/home"
        element={
          <RequireAuth>
            <Home />
          </RequireAuth>
        }
      />
      <Route
        path="/search"
        element={
          <RequireAuth>
            <Search />
          </RequireAuth>
        }
      />
      <Route
        path="/add"
        element={
          <RequireAuth>
            <CreatePost />
          </RequireAuth>
        }
      />
      <Route
        path="/profile"
        element={
          <RequireAuth>
            <Profile />
          </RequireAuth>
        }
      />
      <Route
        path="/profile/:userId"
        element={
          <RequireAuth>
            <Profile />
          </RequireAuth>
        }
      />
      <Route
        path="/challenges"
        element={
          <RequireAuth>
            <Challenges />
          </RequireAuth>
        }
      />
      <Route
        path="/reels"
        element={
          <RequireAuth>
            <Reels />
          </RequireAuth>
        }
      />
      <Route
        path="/games/truth-or-dare"
        element={
          <RequireAuth>
            <TruthOrDare />
          </RequireAuth>
        }
      />
      <Route
        path="/games/would-you-rather"
        element={
          <RequireAuth>
            <WouldYouRather />
          </RequireAuth>
        }
      />
      <Route
        path="/games/emoji-guess"
        element={
          <RequireAuth>
            <EmojiGuess />
          </RequireAuth>
        }
      />
      <Route
        path="/games/sheng-quiz"
        element={
          <RequireAuth>
            <ShengQuiz />
          </RequireAuth>
        }
      />
      <Route
        path="/games/tap-battle"
        element={
          <RequireAuth>
            <TapBattle />
          </RequireAuth>
        }
      />
      <Route
        path="/games/guess-footballer"
        element={
          <RequireAuth>
            <GuessFootballer />
          </RequireAuth>
        }
      />
      <Route
        path="/games/caption-this"
        element={
          <RequireAuth>
            <CaptionThis />
          </RequireAuth>
        }
      />
      <Route
        path="/games/never-have-i-ever"
        element={
          <RequireAuth>
            <NeverHaveIEver />
          </RequireAuth>
        }
      />
      <Route
        path="/games/trivia-master"
        element={
          <RequireAuth>
            <TriviaMaster />
          </RequireAuth>
        }
      />
      <Route
        path="/chats"
        element={
          <RequireAuth>
            <Chats />
          </RequireAuth>
        }
      />
      <Route
        path="/chats/:conversationId"
        element={
          <RequireAuth>
            <ChatRoom />
          </RequireAuth>
        }
      />
      <Route
        path="/classes/:classId"
        element={
          <RequireAuth>
            <ClassPage />
          </RequireAuth>
        }
      />
      <Route
        path="/dating"
        element={
          <RequireAuth>
            <Dating />
          </RequireAuth>
        }
      />

      <Route path="/admin" element={<AdminEntryRoute />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <BrowserRouter>
            <AppRoutes />
          </BrowserRouter>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
