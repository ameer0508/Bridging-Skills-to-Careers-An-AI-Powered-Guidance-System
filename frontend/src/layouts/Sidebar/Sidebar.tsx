import React, { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import {
  Activity,
  Bot,
  Briefcase,
  ChevronsLeft,
  ChevronsRight,
  Compass,
  Cpu,
  FileText,
  FlaskConical,
  FolderGit2,
  GraduationCap,
  Home,
  Layers,
  LogOut,
  MessageSquare,
  X,
} from 'lucide-react';
import { SidebarItem } from './SidebarItem';
import { useAuthStore } from '../../store/authStore';
import { Avatar } from '../../components/base/Avatar';
import { BrandMark } from '../../design/aurora/Brand';
import apiClient from '../../lib/axios';

export interface SidebarProps {
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  isMobileOpen?: boolean;
  onCloseMobile?: () => void;
}

interface NavItem {
  to: string;
  label: string;
  icon: React.ReactNode;
}

const icon = (Icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>) => <Icon className="h-[18px] w-[18px]" aria-hidden />;

// How long the phone drawer takes to slide open or closed
const DRAWER_SECONDS = 0.25;

/**
 * The seven core pages, then a few tools. Every other page still opens by its address; the
 * account and settings link is in the account menu at the top right.
 */
const buildGroups = (isAdmin: boolean): Array<{ title: string; items: NavItem[] }> => [
  {
    title: 'Your career',
    items: [
      { to: '/home', label: 'Home', icon: icon(Home) },
      { to: '/resume', label: 'My profile & resume', icon: icon(FileText) },
      { to: '/skills', label: 'Skills', icon: icon(Cpu) },
      { to: '/careers', label: 'Careers', icon: icon(Compass) },
      { to: '/roadmap', label: 'Roadmap', icon: icon(Layers) },
      { to: '/interview-agent', label: 'Interview prep', icon: icon(MessageSquare) },
      { to: '/job-agent', label: 'Jobs', icon: icon(Briefcase) },
    ],
  },
  {
    title: 'Tools',
    items: [
      { to: '/career-lab', label: 'Career Lab', icon: icon(FlaskConical) },
      { to: '/portfolio', label: 'Portfolio', icon: icon(FolderGit2) },
      { to: '/exams', label: 'Exam practice', icon: icon(GraduationCap) },
      { to: '/ai', label: 'Assistant', icon: icon(Bot) },
    ],
  },
  ...(isAdmin ? [{ title: 'Administration', items: [{ to: '/ai-observability', label: 'AI Observability', icon: icon(Activity) }] }] : []),
];

export const Sidebar: React.FC<SidebarProps> = ({ isCollapsed, onToggleCollapse, isMobileOpen = false, onCloseMobile }) => {
  const navigate = useNavigate();
  const reduce = useReducedMotion();
  const { user, clearSession, refreshToken } = useAuthStore();
  const groups = buildGroups(user?.role === 'admin');
  const drawerRef = useRef<HTMLDivElement>(null);

  const handleLogout = async () => {
    try {
      if (refreshToken) await apiClient.post('/auth/logout', { refreshToken });
    } catch {
      // The session is cleared whatever the server says
    } finally {
      clearSession();
      navigate('/login');
    }
  };

  // The phone drawer closes on Escape and takes focus when it opens
  useEffect(() => {
    if (!isMobileOpen) return;
    drawerRef.current?.querySelector<HTMLElement>('a, button')?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onCloseMobile?.();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isMobileOpen, onCloseMobile]);

  const content = (collapsed: boolean, mobile: boolean) => (
    <aside
      aria-label="Main navigation"
      className={`sb-ui flex h-full flex-col border-r border-sb-line bg-white font-sb-body ${collapsed ? 'w-[76px]' : 'w-64'}`}
    >
      <div className={`flex h-[72px] shrink-0 items-center ${collapsed ? 'justify-center' : 'justify-between px-5'}`}>
        <button type="button" onClick={() => navigate('/home')} className="flex items-center gap-2.5 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sb-accent" aria-label="SkillBridge home">
          <BrandMark className="h-8 w-8" flat />
          {!collapsed && <span className="font-sb-heading text-lg font-semibold tracking-tight text-sb-ink">SkillBridge</span>}
        </button>
        {mobile ? (
          <button type="button" onClick={onCloseMobile} aria-label="Close navigation" className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-sb-muted hover:bg-sb-page">
            <X className="h-5 w-5" aria-hidden />
          </button>
        ) : (
          !collapsed && (
            <button type="button" onClick={onToggleCollapse} aria-label="Collapse sidebar" className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-sb-muted transition-colors hover:bg-sb-page hover:text-sb-ink">
              <ChevronsLeft className="h-4 w-4" aria-hidden />
            </button>
          )
        )}
      </div>

      <nav aria-label="Workspace" className="aurora-scroll flex-1 space-y-5 overflow-y-auto px-3 pb-4">
        {groups.map(group => (
          <div key={group.title}>
            {collapsed ? (
              <div aria-hidden="true" className="mx-auto mb-2 mt-1 h-px w-8 bg-sb-line" />
            ) : (
              <p className="px-3 pb-1.5 text-xs font-semibold text-sb-muted">{group.title}</p>
            )}
            <ul className="space-y-0.5">
              {group.items.map(item => (
                <li key={item.to}>
                  <SidebarItem to={item.to} icon={item.icon} label={item.label} isCollapsed={collapsed} onClick={mobile ? onCloseMobile : undefined} />
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>

      <div className="shrink-0 border-t border-sb-line p-3">
        {collapsed ? (
          <div className="flex flex-col items-center gap-2">
            <button type="button" onClick={onToggleCollapse} aria-label="Expand sidebar" className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-sb-muted hover:bg-sb-page hover:text-sb-ink">
              <ChevronsRight className="h-4 w-4" aria-hidden />
            </button>
            <button type="button" onClick={handleLogout} aria-label="Sign Out" className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-sb-muted hover:bg-sb-danger-soft hover:text-sb-danger">
              <LogOut className="h-4 w-4" aria-hidden />
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-3 rounded-sb border border-sb-line bg-white p-2.5">
            <Avatar name={user?.fullName || user?.email || 'User'} size="sm" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-sb-ink">{user?.fullName || 'Your account'}</p>
              <p className="truncate text-xs text-sb-muted">{user?.email}</p>
            </div>
            <button type="button" onClick={handleLogout} title="Sign Out" aria-label="Sign Out" className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-sb-muted transition-colors hover:bg-sb-danger-soft hover:text-sb-danger">
              <LogOut className="h-4 w-4" aria-hidden />
            </button>
          </div>
        )}
      </div>
    </aside>
  );

  return (
    <>
      <div className="sticky top-0 z-40 hidden h-screen shrink-0 lg:block">{content(isCollapsed, false)}</div>
      {/*
        The phone drawer stays mounted and is animated open and closed. It used to be unmounted by
        AnimatePresence after its exit animation, but when the drawer was closed by tapping a link
        (closing and navigating in one click) that removal never happened: the invisible backdrop
        stayed over the page and swallowed every tap until a refresh. Now a closed drawer is inert,
        ignores the pointer from the moment it starts closing, and is hidden once it has slid away,
        whether or not any animation completes.
      */}
      <div
        className={`fixed inset-0 z-50 flex lg:hidden ${isMobileOpen ? '' : 'pointer-events-none'}`}
        style={{ visibility: isMobileOpen ? 'visible' : 'hidden', transition: `visibility 0s linear ${isMobileOpen || reduce ? '0s' : `${DRAWER_SECONDS + 0.05}s`}` }}
        data-testid="mobile-navigation"
        data-open={isMobileOpen}
        inert={!isMobileOpen}
        {...(isMobileOpen
          ? { role: 'dialog', 'aria-modal': true, 'aria-label': 'Navigation' }
          : { 'aria-hidden': true })}
      >
        <motion.div
          initial={false}
          animate={{ opacity: isMobileOpen ? 1 : 0 }}
          transition={{ duration: reduce ? 0 : DRAWER_SECONDS }}
          onClick={onCloseMobile}
          className="fixed inset-0 bg-sb-ink/40"
        />
        <motion.div
          ref={drawerRef}
          initial={false}
          animate={{ x: isMobileOpen ? 0 : '-100%' }}
          transition={{ duration: reduce ? 0 : DRAWER_SECONDS, ease: [0.22, 1, 0.36, 1] }}
          className="relative z-10 h-full"
        >
          {content(false, true)}
        </motion.div>
      </div>
    </>
  );
};

export default Sidebar;
