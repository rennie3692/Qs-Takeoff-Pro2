import React, { useState, useMemo, useRef } from 'react';
import {
  TakeoffProject,
  RateLibraryItem,
  ProjectCategory,
  AppModule
} from '../../types/takeoff';
import { calculateMeasurementRows } from '../../utils/qsBrain';
import {
  formatRelativeTime,
  getMeasurementCountForProject
} from '../../utils/projectStorage';
import { SUPPORTED_CURRENCIES, DEFAULT_CURRENCY } from '../../utils/currency';
import { formatDim } from '../../utils/geometry';
import {
  Plus,
  Search,
  Copy,
  Trash2,
  CheckCircle2,
  Circle,
  Upload,
  FolderOpen,
  ArrowRight
} from 'lucide-react';

interface ProjectsViewProps {
  projects: TakeoffProject[];
  activeProjectId: string | null;
  rateLibrary: RateLibraryItem[];
  onCreateNewProject: () => void;
  onOpenProject: (projectId: string, targetModule?: AppModule) => void;
  onDuplicateProject: (projectId: string) => void;
  onToggleProjectStatus: (projectId: string) => void;
  onDeleteProject: (projectId: string) => void;
  onImportProjectFile: (file: File) => void;
  onRestoreSample: () => void;
}

export const ProjectsView: React.FC<ProjectsViewProps> = ({
  projects,
  activeProjectId,
  rateLibrary,
  onCreateNewProject,
  onOpenProject,
  onDuplicateProject,
  onToggleProjectStatus,
  onDeleteProject,
  onImportProjectFile,
  onRestoreSample
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'completed'>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | ProjectCategory>('all');
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const importInputRef = useRef<HTMLInputElement>(null);

  const enrichedProjects = useMemo(() => {
    const q = search.trim().toLowerCase();
    return projects
      .map(project => {
        const sheet =
          project.sheets.find(s => s.id === project.activeSheetId) || project.sheets[0];
        const zones = sheet?.scaleZones?.length ? sheet.scaleZones : project.scaleZones;
        const rows = calculateMeasurementRows(
          project.measurements,
          project.folders,
          zones,
          rateLibrary
        );
        const totalValue = rows.reduce((sum, r) => sum + (r.totalCost || 0), 0);
        const currency =
          SUPPORTED_CURRENCIES.find(c => c.code === project.currencyCode) || DEFAULT_CURRENCY;

        return {
          project,
          currency,
          totalValue,
          measurementCount: getMeasurementCountForProject(project.measurements),
          drawingCount: project.sheets.length
        };
      })
      .filter(({ project }) => {
        const matchesQ =
          !q ||
          project.name.toLowerCase().includes(q) ||
          (project.clientName || '').toLowerCase().includes(q) ||
          (project.location || '').toLowerCase().includes(q);
        const status = project.status || 'active';
        const matchesStatus = statusFilter === 'all' || status === statusFilter;
        const matchesCat = categoryFilter === 'all' || project.category === categoryFilter;
        return matchesQ && matchesStatus && matchesCat;
      })
      .sort((a, b) => b.project.updatedAt - a.project.updatedAt);
  }, [projects, rateLibrary, search, statusFilter, categoryFilter]);

  const projectPendingDelete = projects.find(p => p.id === pendingDeleteId);

  return (
    <div className="h-full overflow-y-auto bg-[#f8fafc] px-4 sm:px-6 lg:px-8 py-6">
      <div className="max-w-7xl mx-auto space-y-5">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
          <div>
            <h2 className="text-xl font-semibold tracking-tight text-slate-900">
              Project Directory
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
              Manage all stored quantity surveying projects, drawings, and completion statuses.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={importInputRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={e => {
                const file = e.target.files?.[0];
                if (file) onImportProjectFile(file);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => importInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Import Backup (JSON)</span>
            </button>
            <button
              type="button"
              onClick={onCreateNewProject}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>New Project</span>
            </button>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search projects, clients, locations..."
              className="w-full bg-white border border-slate-300 rounded-md pl-8 pr-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-teal-700"
            />
          </div>

          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={e => setStatusFilter(e.target.value as 'all' | 'active' | 'completed')}
            className="bg-white border border-slate-300 rounded-md px-2.5 py-1.5 text-xs text-slate-700 focus:outline-none focus:border-teal-700 cursor-pointer"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active</option>
            <option value="completed">Completed</option>
          </select>

          <select
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={e => setCategoryFilter(e.target.value as 'all' | ProjectCategory)}
            className="bg-white border border-slate-300 rounded-md px-2.5 py-1.5 text-xs text-slate-700 focus:outline-none focus:border-teal-700 cursor-pointer"
          >
            <option value="all">All Categories</option>
            <option value="Residential">Residential</option>
            <option value="Commercial">Commercial</option>
            <option value="Architectural">Architectural</option>
            <option value="Structural">Structural</option>
          </select>
        </div>

        {/* Projects Table */}
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          {enrichedProjects.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <FolderOpen className="w-8 h-8 text-slate-300 mx-auto" />
              <div className="text-sm font-medium text-slate-900">
                {projects.length === 0 ? 'No projects stored yet' : 'No projects match your filters'}
              </div>
              {projects.length === 0 && (
                <div className="flex items-center justify-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={onCreateNewProject}
                    className="px-4 py-2 rounded-md bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer"
                  >
                    Create New Project
                  </button>
                  <button
                    type="button"
                    onClick={onRestoreSample}
                    className="px-4 py-2 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium cursor-pointer"
                  >
                    Restore Sample Project
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-medium">
                  <tr>
                    <th className="py-2.5 px-4">Project Name</th>
                    <th className="py-2.5 px-3">Category</th>
                    <th className="py-2.5 px-3 text-right">Drawings</th>
                    <th className="py-2.5 px-3 text-right">Items</th>
                    <th className="py-2.5 px-3 text-right">Estimated Value</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3">Updated</th>
                    <th className="py-2.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {enrichedProjects.map(
                    ({ project, currency, totalValue, measurementCount, drawingCount }) => {
                      const isActiveProj = project.id === activeProjectId;
                      const isCompleted = project.status === 'completed';

                      return (
                        <tr
                          key={project.id}
                          className={`transition-colors ${
                            isActiveProj ? 'bg-teal-50/50' : 'hover:bg-slate-50/80'
                          }`}
                        >
                          <td className="py-3 px-4">
                            <button
                              type="button"
                              onClick={() => onOpenProject(project.id)}
                              className="text-left group cursor-pointer"
                            >
                              <div className="font-semibold text-slate-900 group-hover:text-teal-700 flex items-center gap-2">
                                <span>{project.name}</span>
                                {isActiveProj && (
                                  <span className="text-[10px] font-medium text-teal-700">
                                    (Active)
                                  </span>
                                )}
                              </div>
                              {(project.clientName || project.location) && (
                                <div className="text-[11px] text-slate-500 mt-0.5">
                                  {[project.clientName, project.location].filter(Boolean).join(' · ')}
                                </div>
                              )}
                            </button>
                          </td>
                          <td className="py-3 px-3 text-slate-600">{project.category}</td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                            {drawingCount}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                            {measurementCount}
                          </td>
                          <td className="py-3 px-3 text-right font-mono font-semibold tabular-nums text-slate-900">
                            {currency.symbol}
                            {formatDim(totalValue, 2)}
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => onToggleProjectStatus(project.id)}
                              title="Toggle Active / Completed status"
                              className={`inline-flex items-center gap-1 text-xs font-medium cursor-pointer ${
                                isCompleted
                                  ? 'text-emerald-700 hover:text-emerald-900'
                                  : 'text-teal-700 hover:text-teal-900'
                              }`}
                            >
                              {isCompleted ? (
                                <CheckCircle2 className="w-3.5 h-3.5" />
                              ) : (
                                <Circle className="w-3.5 h-3.5" />
                              )}
                              <span>{isCompleted ? 'Completed' : 'Active'}</span>
                            </button>
                          </td>
                          <td className="py-3 px-3 text-slate-500 whitespace-nowrap">
                            {formatRelativeTime(project.updatedAt)}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => onOpenProject(project.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-medium cursor-pointer"
                              >
                                <span>Open</span>
                                <ArrowRight className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDuplicateProject(project.id)}
                                title="Duplicate project"
                                className="p-1.5 rounded text-slate-400 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                              >
                                <Copy className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setPendingDeleteId(project.id)}
                                title="Delete project"
                                className="p-1.5 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    }
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Delete Confirmation Modal */}
      {projectPendingDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <div className="bg-white border border-slate-200 rounded-xl shadow-xl max-w-md w-full p-5 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900">
              Delete "{projectPendingDelete.name}"?
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              This permanently deletes the project, its drawings, and all stored measurements from
              this browser. Export a JSON backup first if you want to keep a copy.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPendingDeleteId(null)}
                className="px-3.5 py-1.5 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteProject(projectPendingDelete.id);
                  setPendingDeleteId(null);
                }}
                className="px-3.5 py-1.5 rounded-md bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
              >
                Delete Project
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
