import React from 'react';
import { NavLink } from 'react-router-dom';
import { Tooltip } from '../../components/base/Tooltip';

export interface SidebarItemProps {
  to: string;
  icon: React.ReactNode;
  label: string;
  isCollapsed?: boolean;
  badge?: React.ReactNode;
  onClick?: () => void;
}

/** One navigation link: a soft purple background and a purple bar when it is the current page. */
export const SidebarItem: React.FC<SidebarItemProps> = ({ to, icon, label, isCollapsed = false, badge, onClick }) => {
  const content = (
    <NavLink
      to={to}
      end={to === '/market'}
      onClick={onClick}
      aria-label={label}
      className={({ isActive }) =>
        `relative flex items-center gap-3 rounded-[10px] text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sb-accent ${
          isCollapsed ? 'h-11 justify-center' : 'px-3 py-2'
        } ${isActive ? 'bg-sb-accent-soft font-semibold text-sb-accent' : 'text-sb-muted hover:bg-sb-page hover:text-sb-ink'}`
      }
    >
      {({ isActive }) => (
        <>
          {isActive && <span aria-hidden="true" className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-sb-accent" />}
          <span className="shrink-0">{icon}</span>
          {!isCollapsed && <span className="truncate">{label}</span>}
          {!isCollapsed && badge && <span className="ml-auto">{badge}</span>}
        </>
      )}
    </NavLink>
  );

  if (isCollapsed) {
    return (
      <Tooltip content={label} position="right" delay={100}>
        {content}
      </Tooltip>
    );
  }
  return content;
};

SidebarItem.displayName = 'SidebarItem';
