import React from 'react';
import { AppModule, TakeoffProject } from '../types/takeoff';
import {
  LayoutDashboard,
  FolderKanban,
  FileImage,
  Sparkles,
  Ruler,
  Table2,
  BookOpen,
  Calculator,
  FileSpreadsheet,
  Settings,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  X
} from 'lucide-react';

interface AppSidebarProps {
  activeModule: AppModule;
  collapsed: boolean;
  mobileOpen: boolean;
  projects: TakeoffProject[];
  activeProjectId: string | null;
  onSelectModule: (module: AppModule) => void;
  onToggleCollapse: () => void;
  onCloseMobile: () => void;
  onSelectProject: (projectId: string) => void;
  onCreateNewProject: () => void;
}

interface NavItem {
  id: AppModule;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  group: 'overview' | 'takeoff' | 'commercial' | 'system';
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, group: 'overview' },
  { id: 'projects', label: 'Projects', icon: FolderKanban, group: 'overview' },
  { id: 'drawings', label: 'Drawings', icon: FileImage, group: 'takeoff' },
  { id: 'ai-takeoff', label: 'AI Takeoff', icon: Sparkles, group: 'takeoff' },
  { id: 'manual-takeoff', label: 'Manual Takeoff', icon: Ruler, group: 'takeoff' },
  { id: 'boq', label: 'Bill of Quantities', icon: Table2, group: 'commercial' },
  { id: 'rate-library', label: 'Rate Library', icon: BookOpen, group: 'commercial' },
  { id: 'cost-estimates', label: 'Cost Estimates', icon: Calculator, group: 'commercial' },
  { id: 'reports', label: 'Reports and Exports', icon: FileSpreadsheet, group: 'commercial' },
  { id: 'settings', label: 'Settings', icon: Settings, group: 'system' }
];

const GROUPS: Array<{ id: NavItem['group']; label: string }> = [
  { id: 'overview', label: 'Workspace' },
  { id: 'takeoff', label: 'Measurement' },
  { id: 'commercial', label: 'Commercial' },
  { id: 'system', label: 'System' }
];

export const AppSidebar: React.FC<AppSidebarProps> = ({
  activeModule,
  collapsed,
  mobileOpen,
  projects,
  activeProjectId,
  onSelectModule,
  onToggleCollapse,
  onCloseMobile,
  onSelectProject,
  onCreateNewProject
}) => {
  const sidebarContent = (isMobileDrawer: boolean) => {
    const isNarrow = !isMobileDrawer && collapsed;

    return (
      <div className="flex flex-col h-full bg-[#0f172a] text-slate-200 select-none">
        {/* Brand Header */}
        <div
          className={`h-14 flex items-center border-b border-slate-800 shrink-0 ${
            isNarrow ? 'justify-center px-2' : 'justify-between px-4'
          }`}
        >
          <button
            type="button"
            onClick={() => {
              onSelectModule('dashboard');
              if (isMobileDrawer) onCloseMobile();
            }}
            className="flex items-center gap-2.5 text-left min-w-0 cursor-pointer"
            title="QS-Takeoff Pro"
          >
            <div className="w-8 h-8 rounded-lg bg-teal-600 text-white flex items-center justify-center font-bold text-xs tracking-tight shrink-0">
              QS
            </div>
            {!isNarrow && (
              <div className="min-w-0">
                <div className="text-sm font-semibold text-white tracking-tight truncate">
                  QS-Takeoff Pro
                </div>
                <div className="text-[10px] text-slate-400 truncate">
                  Quantity Surveying Suite
                </div>
              </div>
            )}
          </button>

          {isMobileDrawer && (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation menu"
              className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Active Project Switcher */}
        {!isNarrow && (
          <div className="px-3 py-3 border-b border-slate-800/90 space-y-2 shrink-0">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium text-slate-400">Active Project</span>
              <button
                type="button"
                onClick={() => {
                  onCreateNewProject();
                  if (isMobileDrawer) onCloseMobile();
                }}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-400 hover:text-teal-300 cursor-pointer"
                title="Create new project"
              >
                <Plus className="w-3 h-3" />
                <span>New</span>
              </button>
            </div>
            <select
              aria-label="Select active project"
              value={activeProjectId || ''}
              onChange={e => {
                if (e.target.value) {
                  onSelectProject(e.target.value);
                  if (isMobileDrawer) onCloseMobile();
                }
              }}
              className="w-full bg-slate-900 border border-slate-700 rounded-md px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-teal-500 cursor-pointer truncate"
            >
              {projects.length === 0 && <option value="">No projects yet</option>}
              {projects.length > 0 && !activeProjectId && (
                <option value="">Select a project...</option>
              )}
              {projects.map(p => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Navigation Links */}
        <nav className="flex-1 overflow-y-auto py-3 px-2 space-y-4" aria-label="Main navigation">
          {GROUPS.map(group => {
            const items = NAV_ITEMS.filter(i => i.group === group.id);
            return (
              <div key={group.id} className="space-y-0.5">
                {!isNarrow && (
                  <div className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                    {group.label}
                  </div>
                )}
                {items.map(item => {
                  const Icon = item.icon;
                  const isActive = activeModule === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        onSelectModule(item.id);
                        if (isMobileDrawer) onCloseMobile();
                      }}
                      title={isNarrow ? item.label : undefined}
                      aria-current={isActive ? 'page' : undefined}
                      className={`w-full flex items-center rounded-md text-xs font-medium transition-colors cursor-pointer ${
                        isNarrow ? 'justify-center px-2 py-2.5' : 'gap-2.5 px-2.5 py-2'
                      } ${
                        isActive
                          ? 'bg-teal-600/20 text-teal-300 border border-teal-500/30'
                          : 'text-slate-300 hover:bg-slate-800/80 hover:text-white border border-transparent'
                      }`}
                    >
                      <Icon
                        className={`w-4 h-4 shrink-0 ${
                          isActive ? 'text-teal-400' : 'text-slate-400'
                        }`}
                      />
                      {!isNarrow && <span className="truncate">{item.label}</span>}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </nav>

        {/* Footer Collapse Toggle (Desktop) */}
        {!isMobileDrawer && (
          <div className="p-2 border-t border-slate-800 shrink-0">
            <button
              type="button"
              onClick={onToggleCollapse}
              className={`w-full flex items-center rounded-md text-xs text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer ${
                isNarrow ? 'justify-center py-2' : 'gap-2.5 px-2.5 py-2'
              }`}
              title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              {collapsed ? (
                <PanelLeftOpen className="w-4 h-4 shrink-0" />
              ) : (
                <>
                  <PanelLeftClose className="w-4 h-4 shrink-0" />
                  <span>Collapse sidebar</span>
                </>
              )}
            </button>
          </div>
        )}
      </div>
    );
  };

  return (
    <>
      {/* Desktop Persistent Collapsible Sidebar */}
      <aside
        className={`hidden md:flex flex-col shrink-0 border-r border-slate-800 transition-[width] duration-200 no-print ${
          collapsed ? 'w-16' : 'w-60'
        }`}
      >
        {sidebarContent(false)}
      </aside>

      {/* Mobile Slide-Over Sidebar */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex no-print">
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative w-64 max-w-[82vw] h-full shadow-2xl z-10">
            {sidebarContent(true)}
          </aside>
        </div>
      )}
    </>
  );
};
