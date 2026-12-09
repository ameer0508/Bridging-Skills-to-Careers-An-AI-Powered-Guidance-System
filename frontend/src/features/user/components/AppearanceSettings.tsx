import React from 'react';
import { Palette, Sun } from 'lucide-react';
import { useTheme } from '../../../theme/ThemeContext';

export const AppearanceSettings: React.FC = () => {
  const { resolvedTheme } = useTheme();

  return (
    <section
      className="rounded-[28px] border border-aurora-line bg-white p-5 shadow-aurora-sm sm:p-6 space-y-4"
      aria-labelledby="appearance-heading"
      data-testid="appearance-settings"
    >
      <div className="flex items-start gap-3">
        <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-aurora-violet/[0.08] text-aurora-violet">
          <Palette className="h-5 w-5" aria-hidden="true" />
        </span>
        <div className="space-y-1">
          <h3 id="appearance-heading" className="font-heading text-lg font-bold text-aurora-ink">
            Appearance
          </h3>
          <p className="text-sm text-aurora-muted">
            SkillBridge uses a consistent light appearance across the app.
          </p>
        </div>
      </div>

      <div
        className="flex items-center gap-3 rounded-2xl border border-aurora-violet bg-aurora-violet/[0.06] p-4 ring-2 ring-aurora-violet/30"
        data-testid="theme-option-light"
        aria-label={`Light appearance ${resolvedTheme === 'light' ? 'enabled' : 'disabled'}`}
      >
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600 border border-amber-200">
            <Sun className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <p className="text-sm font-bold text-aurora-ink">Light mode</p>
            <p className="text-xs text-aurora-muted">Always enabled</p>
          </div>
      </div>
    </section>
  );
};
