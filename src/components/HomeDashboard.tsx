import React, { useState } from 'react';
import { TakeoffProject } from '../types/takeoff';
import { SUPPORTED_CURRENCIES, DEFAULT_CURRENCY } from '../utils/currency';
import { calculateMeasurementRows } from '../utils/qsBrain';
import {
  formatRelativeTime,
  getStepLabel,
  getMeasurementCountForProject
} from '../utils/projectStorage';
import {
  Plus,
  ArrowRight,
  FolderOpen,
  Trash2,
  FileText,
  Compass
} from 'lucide-react';

interface HomeDashboardProps {
  projects: TakeoffProject[];
  onStartNewProject: () => void;
  onOpenProject: (projectId: string) => void;
  onDeleteProject: (projectId: string) => void;
  onRestoreSample: () => void;
}

const WORKFLOW_OVERVIEW = [
  {
    num: '01',
    title: 'Drawing',
    desc: 'Upload a PDF or image plan, check orientation, and pick the page you need.'
  },
  {
    num: '02',
    title: 'Scale Confirmation',
    desc: 'We check the drawing scale automatically, or let you confirm it in seconds.'
  },
  {
    num: '03',
    title: 'Quantity Takeoff',
    desc: 'Review preliminary quantities in a clear table, adjust on the plan, and export.'
  }
];

export const HomeDashboard: React.FC<HomeDashboardProps> = ({
  projects,
  onStartNewProject,
  onOpenProject,
  onDeleteProject,
  onRestoreSample
}) => {
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const sortedProjects = [...projects].sort((a, b) => b.updatedAt - a.updatedAt);

  const getProjectSummary = (project: TakeoffProject) => {
    const activeSheet = project.sheets.find(s => s.id === project.activeSheetId) || project.sheets[0];
    const zones = activeSheet?.scaleZones || project.scaleZones;
    const rows = calculateMeasurementRows(project.measurements, project.folders, zones);
    const totalCost = rows.reduce((sum, r) => sum + (r.totalCost || 0), 0);
    const currency =
      SUPPORTED_CURRENCIES.find(c => c.code === project.currencyCode) || DEFAULT_CURRENCY;
    const measuredCount = getMeasurementCountForProject(project.measurements);

    return { totalCost, currency, measuredCount };
  };

  return (
    <div className="min-h-screen w-full bg-[#f8fafc] text-slate-900 flex flex-col">
      {/* Clean 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 bg-white border-b border-slate-200">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
            <Compass className="w-5 h-5 text-teal-700" strokeWidth={2.2} />
            <span className="font-semibold text-base tracking-tight text-slate-900">
              QS-Takeoff Pro
            </span>
          </div>

          <nav className="hidden md:flex items-center gap-6 text-sm text-slate-600">
            <a
              href="#recent-projects"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Projects
            </a>
            <a
              href="#how-it-works"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              How it works
            </a>
          </nav>

          <button
            onClick={onStartNewProject}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
          >
            <Plus className="w-4 h-4" />
            <span>Start New Project</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-10 sm:py-16 space-y-14">
        {/* Focused Hero Section */}
        <section className="max-w-2xl space-y-5">
          <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-slate-900 leading-tight">
            Measure construction drawings and build clear Bills of Quantities.
          </h1>
          <p className="text-base text-slate-600 leading-relaxed">
            Follow a simple step-by-step workflow from uploading a floor plan to exporting
            ready-to-share quantities and cost estimates.
          </p>

          <div className="pt-2 flex flex-wrap items-center gap-5">
            <button
              onClick={onStartNewProject}
              className="inline-flex items-center gap-2.5 px-6 py-3 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
            >
              <Plus className="w-4 h-4" />
              <span>Start New Project</span>
            </button>

            {sortedProjects.some(p => p.isSample) ? (
              <button
                onClick={() => {
                  const sample = sortedProjects.find(p => p.isSample);
                  if (sample) onOpenProject(sample.id);
                }}
                className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-teal-800 transition-colors cursor-pointer"
              >
                <span>Open sample project</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                onClick={onRestoreSample}
                className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-teal-800 transition-colors cursor-pointer"
              >
                <span>Load sample residential plan</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </section>

        {/* Recent Projects */}
        <section id="recent-projects" className="space-y-4">
          <div className="flex items-baseline justify-between border-b border-slate-200 pb-3">
            <h2 className="text-lg font-semibold text-slate-900">Recent projects</h2>
            <span className="text-xs text-slate-500 tabular-nums">
              {sortedProjects.length} {sortedProjects.length === 1 ? 'project' : 'projects'}
            </span>
          </div>

          {sortedProjects.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-4">
              <div className="w-11 h-11 rounded-lg bg-slate-100 text-slate-500 flex items-center justify-center mx-auto">
                <FolderOpen className="w-5 h-5" />
              </div>
              <div className="space-y-1 max-w-md mx-auto">
                <h3 className="text-base font-semibold text-slate-900">No projects yet</h3>
                <p className="text-sm text-slate-500">
                  Start a new takeoff project to upload your first drawing, or load our sample
                  floor plan to explore how measurements calculate automatically.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-4 pt-1">
                <button
                  onClick={onStartNewProject}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium transition-colors cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Start New Project</span>
                </button>
                <button
                  onClick={onRestoreSample}
                  className="text-sm font-medium text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
                >
                  Load sample project
                </button>
              </div>
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200 overflow-hidden">
              {sortedProjects.map(project => {
                const { totalCost, currency, measuredCount } = getProjectSummary(project);
                const isConfirming = confirmDeleteId === project.id;

                return (
                  <div
                    key={project.id}
                    onClick={() => !isConfirming && onOpenProject(project.id)}
                    className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/80 transition-colors cursor-pointer"
                  >
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex items-center gap-2.5">
                        <FileText className="w-4 h-4 text-slate-400 shrink-0" />
                        <h3 className="text-base font-semibold text-slate-900 truncate">
                          {project.name}
                        </h3>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 pl-6.5">
                        <span>{project.category}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">
                          {project.sheets.length}{' '}
                          {project.sheets.length === 1 ? 'drawing' : 'drawings'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">
                          {measuredCount} {measuredCount === 1 ? 'measurement' : 'measurements'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>Current step: {getStepLabel(project.lastStep)}</span>
                        <span aria-hidden="true">·</span>
                        <span>Updated {formatRelativeTime(project.updatedAt)}</span>
                      </div>
                    </div>

                    <div
                      className="flex items-center justify-between sm:justify-end gap-5 pl-6.5 sm:pl-0 shrink-0"
                      onClick={e => e.stopPropagation()}
                    >
                      {totalCost > 0 && (
                        <div className="text-left sm:text-right">
                          <div className="text-xs text-slate-500">Estimated total</div>
                          <div className="text-sm font-mono font-semibold text-slate-900 tabular-nums">
                            {currency.symbol}
                            {Math.round(totalCost).toLocaleString()}
                          </div>
                        </div>
                      )}

                      {isConfirming ? (
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => {
                              onDeleteProject(project.id);
                              setConfirmDeleteId(null);
                            }}
                            className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-medium transition-colors cursor-pointer"
                          >
                            Delete
                          </button>
                          <button
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium transition-colors cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => onOpenProject(project.id)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <span>Open</span>
                            <ArrowRight className="w-3.5 h-3.5 text-slate-500" />
                          </button>
                          <button
                            onClick={() => setConfirmDeleteId(project.id)}
                            aria-label={`Delete ${project.name}`}
                            title="Delete project"
                            className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Simple 6-Step Overview */}
        <section id="how-it-works" className="space-y-4 pt-2">
          <div className="border-b border-slate-200 pb-3">
            <h2 className="text-lg font-semibold text-slate-900">How the workflow works</h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-6">
            {WORKFLOW_OVERVIEW.map(step => (
              <div key={step.num} className="space-y-1">
                <div className="flex items-baseline gap-2.5">
                  <span className="font-mono text-xs font-semibold text-teal-700 tabular-nums">
                    {step.num}.
                  </span>
                  <h3 className="text-sm font-semibold text-slate-900">{step.title}</h3>
                </div>
                <p className="text-sm text-slate-600 pl-7 leading-relaxed">{step.desc}</p>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
};
