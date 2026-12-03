import React from 'react';
import { NavLink } from 'react-router-dom';
import { Briefcase, Compass, Cpu, Home, Layers, Menu } from 'lucide-react';

/** The five core pages used most, on a phone's bottom bar; everything else is in the drawer ("More"). */
const TABS: Array<{ to: string; label: string; Icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }> }> = [
  { to: '/home', label: 'Home', Icon: Home },
  { to: '/skills', label: 'Skills', Icon: Cpu },
  { to: '/careers', label: 'Careers', Icon: Compass },
  { to: '/roadmap', label: 'Roadmap', Icon: Layers },
  { to: '/job-agent', label: 'Jobs', Icon: Briefcase },
];

const itemClass = 'flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-md px-1 py-1.5 text-[11px] font-semibold transition-colors duration-150';

/** Fixed bottom navigation below 768px. Hidden from tablets up, where the sidebar is visible. */
export const BottomTabBar: React.FC<{ onOpenMore: () => void }> = ({ onOpenMore }) => (
  <nav
    aria-label="Main pages"
    className="sb-ui fixed inset-x-0 bottom-0 z-40 border-t border-sb-line bg-white font-sb-body md:hidden"
    style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    data-testid="bottom-tab-bar"
  >
    <ul className="mx-auto flex h-16 max-w-lg items-stretch gap-1 px-2">
      {TABS.map(({ to, label, Icon }) => (
        <li key={to} className="flex min-w-0 flex-1">
          <NavLink to={to} className={({ isActive }) => `${itemClass} ${isActive ? 'text-sb-accent' : 'text-sb-muted hover:text-sb-ink'}`}>
            {({ isActive }) => (
              <>
                <Icon className="h-5 w-5" aria-hidden />
                <span className="truncate">{label}</span>
                <span className={`mt-0.5 h-0.5 w-5 rounded-full ${isActive ? 'bg-sb-accent' : 'bg-transparent'}`} aria-hidden="true" />
              </>
            )}
          </NavLink>
        </li>
      ))}
      <li className="flex min-w-0 flex-1">
        <button type="button" onClick={onOpenMore} className={`${itemClass} text-sb-muted hover:text-sb-ink`} aria-label="More pages">
          <Menu className="h-5 w-5" aria-hidden />
          <span>More</span>
          <span className="mt-0.5 h-0.5 w-5" aria-hidden="true" />
        </button>
      </li>
    </ul>
  </nav>
);
