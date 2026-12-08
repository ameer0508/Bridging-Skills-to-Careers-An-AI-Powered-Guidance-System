import React from 'react';
import { Moon, Palette, Sun } from 'lucide-react';
import { useTheme } from '../../../theme/ThemeContext';

export const AppearanceSettings: React.FC = () => {
  const { resolvedTheme, setTheme } = useTheme();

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
            Choose Light or Dark mode across SkillBridge. Your preference is saved to your browser and synced to your account.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" role="radiogroup" aria-label="Theme selection">
        <button
          type="button"
          role="radio"
          aria-checked={resolvedTheme === 'light'}
          onClick={() => setTheme('light')}
          data-testid="theme-option-light"
          className={`flex items-center gap-3 rounded-2xl border p-4 text-left transition-all ${
            resolvedTheme === 'light'
              ? 'border-aurora-violet bg-aurora-violet/[0.06] ring-2 ring-aurora-violet/30'
              : 'border-aurora-line bg-aurora-canvas/50 hover:border-aurora-lavender'
          }`}
        >
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600 border border-amber-200">
            <Sun className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <p className="text-sm font-bold text-aurora-ink">Light</p>
            <p className="text-xs text-aurora-muted">Crisp daylight porcelain canvas</p>
          </div>
        </button>

        <button
          type="button"
          role="radio"
          aria-checked={resolvedTheme === 'dark'}
          onClick={() => setTheme('dark')}
          data-testid="theme-option-dark"
          className={`flex items-center gap-3 rounded-2xl border p-4 text-left transition-all ${
            resolvedTheme === 'dark'
              ? 'border-aurora-violet bg-aurora-violet/[0.08] ring-2 ring-aurora-violet/30'
              : 'border-aurora-line bg-aurora-canvas/50 hover:border-aurora-lavender'
          }`}
        >
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-950 text-indigo-300 border border-indigo-800">
            <Moon className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <p className="text-sm font-bold text-aurora-ink">Dark</p>
            <p className="text-xs text-aurora-muted">Low-glare slate obsidian workspace</p>
          </div>
        </button>
      </div>
    </section>
  );
};
