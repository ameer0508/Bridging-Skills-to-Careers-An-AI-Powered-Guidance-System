import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Bell, LogOut, Menu, Search, Sparkles, Target, User } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { useAuthStore } from '../../store/authStore';
import { Avatar } from '../../components/base/Avatar';
import apiClient from '../../lib/axios';

export interface TopBarProps {
  onOpenMobileSidebar?: () => void;
  onOpenCommandPalette?: () => void;
}

/** Page names, grouped as in the sidebar. Pages outside it keep a plain name. */
const ROUTE_TITLES: Record<string, { title: string; group: string }> = {
  '/home': { title: 'Home', group: 'Your career' },
  '/resume': { title: 'My profile & resume', group: 'Your career' },
  '/skills': { title: 'Skills', group: 'Your career' },
  '/careers': { title: 'Careers', group: 'Your career' },
  '/roadmap': { title: 'Roadmap', group: 'Your career' },
  '/interview-agent': { title: 'Interview prep', group: 'Your career' },
  '/interviews': { title: 'Interview prep', group: 'Your career' },
  '/job-agent': { title: 'Jobs', group: 'Your career' },
  '/career-lab': { title: 'Career Lab', group: 'Tools' },
  '/portfolio': { title: 'Portfolio', group: 'Tools' },
  '/exams': { title: 'Exam practice', group: 'Tools' },
  '/ai': { title: 'Assistant', group: 'Tools' },
  '/recommendations': { title: 'Recommendations', group: 'More' },
  '/readiness': { title: 'Career readiness', group: 'More' },
  '/career-domains': { title: 'More career domains', group: 'More' },
  '/resume-language': { title: 'Resume language check', group: 'More' },
  '/activity': { title: 'Learning activity', group: 'More' },
  '/analytics': { title: 'Progress analytics', group: 'More' },
  '/opportunities': { title: 'Job search', group: 'More' },
  '/applications': { title: 'Applications', group: 'More' },
  '/application-outcomes': { title: 'Application outcomes', group: 'More' },
  '/employer-postings': { title: 'Employer postings', group: 'More' },
  '/orchestrator': { title: 'Agent orchestrator', group: 'More' },
  '/market': { title: 'Market evidence', group: 'More' },
  '/market/salaries': { title: 'Salary insights', group: 'More' },
  '/ai-observability': { title: 'AI Observability', group: 'Administration' },
  '/profile': { title: 'Profile & Settings', group: 'Account' },
  '/settings': { title: 'Settings', group: 'Account' },
};

const titleFor = (path: string) =>
  ROUTE_TITLES[path] ?? Object.entries(ROUTE_TITLES).find(([route]) => route !== '/' && path.startsWith(`${route}/`))?.[1] ?? { title: 'SkillBridge', group: 'Workspace' };

const iconButton =
  'relative inline-flex h-10 w-10 items-center justify-center rounded-lg text-sb-muted transition-colors hover:bg-sb-page hover:text-sb-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sb-accent';

export const TopBar: React.FC<TopBarProps> = ({ onOpenMobileSidebar, onOpenCommandPalette }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const reduce = useReducedMotion();
  const clearSession = useAuthStore(state => state.clearSession);
  const user = useAuthStore(state => state.user);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const current = titleFor(location.pathname);

  // Real unread notifications; refreshed with the activity page and when the tab regains focus
  const unread = useQuery<number>({
    queryKey: ['activity', 'unread'],
    queryFn: async () => (await apiClient.get('/activity/unread-count')).data.data.unreadCount,
    staleTime: 60_000,
  });
  const unreadCount = unread.data ?? 0;

  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: MouseEvent) => menuRef.current && !menuRef.current.contains(e.target as Node) && setMenuOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMenuOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  return (
    <header className="sb-ui sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-sb-line bg-white px-4 font-sb-body md:px-6">
      <div className="flex min-w-0 items-center gap-2">
        <button type="button" onClick={onOpenMobileSidebar} aria-label="Open navigation" className={`${iconButton} lg:hidden`}>
          <Menu className="h-5 w-5" aria-hidden />
        </button>
        <div className="min-w-0">
          <p className="hidden text-xs font-medium text-sb-muted sm:block">{current.group}</p>
          <p className="truncate font-sb-heading text-base font-semibold text-sb-ink sm:text-lg">{current.title}</p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
        <button
          type="button"
          onClick={onOpenCommandPalette}
          aria-label="Search pages"
          className="hidden h-10 items-center gap-2 rounded-[10px] border border-sb-line-strong bg-white px-3 text-sm text-sb-muted transition-colors hover:bg-sb-page hover:text-sb-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sb-accent md:inline-flex"
        >
          <Search className="h-4 w-4" aria-hidden />
          <span>Search</span>
          <kbd className="rounded-md border border-sb-line bg-sb-page px-1.5 py-0.5 font-sans text-[10px] font-semibold text-sb-muted">Ctrl K</kbd>
        </button>
        <button type="button" onClick={onOpenCommandPalette} aria-label="Search pages" className={`${iconButton} md:hidden`}>
          <Search className="h-[18px] w-[18px]" aria-hidden />
        </button>
        <Link
          to="/ai"
          className="hidden h-10 items-center gap-2 rounded-[10px] border border-sb-line-strong bg-white px-3 text-sm font-semibold text-sb-ink transition-colors hover:bg-sb-page focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sb-accent sm:inline-flex"
        >
          <Sparkles className="h-4 w-4 text-sb-accent" aria-hidden /> Ask the assistant
        </Link>
        <Link to="/ai" aria-label="Ask the assistant" className={`${iconButton} sm:hidden`}>
          <Sparkles className="h-[18px] w-[18px] text-sb-accent" aria-hidden />
        </Link>
        <button
          type="button"
          aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : 'Notifications'}
          data-testid="notification-bell"
          data-unread={unreadCount}
          onClick={() => navigate('/activity')}
          className={iconButton}
        >
          <Bell className="h-[18px] w-[18px]" aria-hidden />
          {/* Shown only when there really is something unread */}
          {unreadCount > 0 && <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-sb-accent ring-2 ring-white" />}
        </button>
        <div className="relative" ref={menuRef}>
          <button
            type="button"
            onClick={() => setMenuOpen(o => !o)}
            aria-expanded={menuOpen}
            aria-haspopup="menu"
            aria-label="Account menu"
            className="rounded-full p-0.5 transition-shadow hover:ring-2 hover:ring-sb-line-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sb-accent"
          >
            <Avatar name={user?.fullName || user?.email} size="sm" />
          </button>
          <AnimatePresence>
            {menuOpen && (
              <motion.div
                role="menu"
                initial={reduce ? undefined : { opacity: 0, y: 6, scale: 0.98 }}
                animate={reduce ? undefined : { opacity: 1, y: 0, scale: 1 }}
                exit={reduce ? undefined : { opacity: 0, y: 6, scale: 0.98 }}
                transition={{ duration: 0.15 }}
                className="absolute right-0 top-12 z-50 w-64 origin-top-right rounded-sb border border-sb-line bg-white p-2 shadow-lg"
              >
                <div className="border-b border-sb-line px-3 pb-3 pt-2">
                  <p className="truncate text-sm font-semibold text-sb-ink">{user?.fullName || 'Your account'}</p>
                  <p className="truncate text-xs text-sb-muted">{user?.email}</p>
                  {user?.targetRole && (
                    <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-sb-accent-soft px-2.5 py-1 text-xs font-semibold text-sb-accent">
                      <Target className="h-3.5 w-3.5" aria-hidden /> Goal: {user.targetRole}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    navigate('/profile');
                  }}
                  className="mt-1 flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-sm font-medium text-sb-ink hover:bg-sb-page focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sb-accent"
                >
                  <User className="h-4 w-4 text-sb-accent" aria-hidden /> Profile & Settings
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    clearSession();
                    navigate('/login');
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-sm font-medium text-sb-danger hover:bg-sb-danger-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sb-accent"
                >
                  <LogOut className="h-4 w-4" aria-hidden /> Sign Out
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </header>
  );
};

TopBar.displayName = 'TopBar';
