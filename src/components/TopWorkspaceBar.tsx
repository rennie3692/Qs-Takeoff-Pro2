import React from 'react';
import { AppModule, SaveStatus, TakeoffProject } from '../types/takeoff';
import { formatRelativeTime } from '../utils/projectStorage';
import {
  Menu,
  Undo2,
  Redo2,
  CheckCircle2,
  Loader2,
  AlertTriangle,
  Clock,
  RefreshCw,
  Download,
  Plus,
  Pencil
} from 'lucide-react';

interface TopWorkspaceBarProps {
  activeModule: AppModule;
  activeProject: TakeoffProject | null;
  saveStatus: SaveStatus;
  saveError: string | null;
  lastSavedAt: number | null;
  canUndo: boolean;
  canRedo: boolean;
  onOpenMobileMenu: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onRetrySave: () => void;
  onExportBackup: () => void;
  onCreateNewProject: () => void;
  onEditProjectDetails?: () => void;
  onSelectModule: (module: AppModule) => void;
}

const MODULE_TITLES: Record<AppModule, string> = {
  dashboard: 'Dashboard',
  projects: 'Projects',
  drawings: 'Drawings & Scale',
  'ai-takeoff': 'AI Takeoff Workspace',
  'manual-takeoff': 'Manual Takeoff Workspace',
  boq: 'Bill of Quantities',
  'rate-library': 'Rate Library',
  'cost-estimates': 'Cost Estimates',
  reports: 'Reports & Exports',
  settings: 'Settings'
};

export const TopWorkspaceBar: React.FC<TopWorkspaceBarProps> = ({
  activeModule,
  activeProject,
  saveStatus,
  saveError,
  lastSavedAt,
  canUndo,
  canRedo,
  onOpenMobileMenu,
  onUndo,
  onRedo,
  onRetrySave,
  onExportBackup,
  onCreateNewProject,
  onEditProjectDetails,
  onSelectModule
}) => {
  const showUndoRedo =
    Boolean(activeProject) &&
    (activeModule === 'manual-takeoff' ||
      activeModule === 'ai-takeoff' ||
      activeModule === 'boq');

  return (
    <header className="h-14 bg-white border-b border-slate-200 px-3 sm:px-5 flex items-center justify-between gap-3 shrink-0 no-print">
      {/* Left: Mobile Menu + Breadcrumb */}
      <div className="flex items-center gap-2.5 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="md:hidden p-2 -ml-1 rounded-md text-slate-600 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-2 min-w-0">
          <h1 className="text-sm sm:text-base font-semibold text-slate-900 truncate">
            {MODULE_TITLES[activeModule]}
          </h1>
          {activeProject && activeModule !== 'dashboard' && activeModule !== 'projects' && (
            <>
              <span className="text-slate-300 hidden sm:inline">/</span>
              <div className="hidden sm:flex items-center gap-1.5 min-w-0">
                <button
                  type="button"
                  onClick={() => onSelectModule('projects')}
                  className="text-xs font-medium text-slate-600 hover:text-slate-900 truncate max-w-[220px] cursor-pointer"
                  title={activeProject.name}
                >
                  {activeProject.name}
                </button>
                {onEditProjectDetails && (
                  <button
                    type="button"
                    onClick={onEditProjectDetails}
                    title="Edit project details"
                    className="p-1 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    <Pencil className="w-3 h-3" />
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Right: Undo/Redo, Real Autosave Status, Primary Quick Action */}
      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        {showUndoRedo && (
          <div className="flex items-center border border-slate-200 rounded-md overflow-hidden">
            <button
              type="button"
              onClick={onUndo}
              disabled={!canUndo}
              title="Undo (Ctrl+Z)"
              aria-label="Undo"
              className="px-2 py-1.5 text-slate-600 hover:bg-slate-50 hover:text-slate-900 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer border-r border-slate-200"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onRedo}
              disabled={!canRedo}
              title="Redo (Ctrl+Shift+Z)"
              aria-label="Redo"
              className="px-2 py-1.5 text-slate-600 hover:bg-slate-50 hover:text-slate-900 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Real Verified Autosave Status */}
        <div
          className="flex items-center gap-1.5 text-xs"
          role="status"
          aria-live="polite"
          title={saveError || (lastSavedAt ? `Last verified save: ${new Date(lastSavedAt).toLocaleTimeString()}` : undefined)}
        >
          {saveStatus === 'saving' && (
            <span className="inline-flex items-center gap-1.5 text-slate-500">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-teal-600" />
              <span className="hidden sm:inline">Saving…</span>
            </span>
          )}

          {saveStatus === 'saved' && (
            <span className="inline-flex items-center gap-1.5 text-slate-500">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span className="hidden md:inline">
                Saved{lastSavedAt ? ` · ${formatRelativeTime(lastSavedAt)}` : ''}
              </span>
            </span>
          )}

          {saveStatus === 'unsaved' && (
            <button
              type="button"
              onClick={onRetrySave}
              className="inline-flex items-center gap-1.5 text-amber-700 hover:text-amber-900 font-medium cursor-pointer"
            >
              <Clock className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">Unsaved · Save now</span>
            </button>
          )}

          {saveStatus === 'failed' && (
            <div className="inline-flex items-center gap-2 text-rose-700 bg-rose-50 border border-rose-200 rounded-md px-2 py-1">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span className="font-medium hidden sm:inline">Save failed</span>
              <button
                type="button"
                onClick={onRetrySave}
                className="inline-flex items-center gap-1 underline hover:text-rose-900 cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Retry</span>
              </button>
              <button
                type="button"
                onClick={onExportBackup}
                className="inline-flex items-center gap-1 underline hover:text-rose-900 cursor-pointer"
                title="Download JSON backup"
              >
                <Download className="w-3 h-3" />
                <span className="hidden md:inline">Backup</span>
              </button>
            </div>
          )}
        </div>

        {(activeModule === 'dashboard' || activeModule === 'projects') && (
          <button
            type="button"
            onClick={onCreateNewProject}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">New Project</span>
          </button>
        )}
      </div>
    </header>
  );
};
