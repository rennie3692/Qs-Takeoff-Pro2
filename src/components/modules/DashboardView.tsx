import React, { useMemo } from 'react';
import {
  TakeoffProject,
  RateLibraryItem,
  ActivityEvent,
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
  ArrowRight,
  FolderKanban,
  FileImage,
  CheckCircle2,
  Clock,
  Sparkles,
  Ruler,
  FileSpreadsheet,
  SlidersHorizontal
} from 'lucide-react';

interface DashboardViewProps {
  projects: TakeoffProject[];
  activeProjectId: string | null;
  rateLibrary: RateLibraryItem[];
  onCreateNewProject: () => void;
  onContinueProject: (projectId: string) => void;
  onOpenProjectModule: (projectId: string, module: AppModule) => void;
  onNavigateModule: (module: AppModule) => void;
  onRestoreSample: () => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  projects,
  activeProjectId,
  rateLibrary,
  onCreateNewProject,
  onContinueProject,
  onOpenProjectModule,
  onNavigateModule,
  onRestoreSample
}) => {
  const analytics = useMemo(() => {
    const projectMetrics = projects.map(project => {
      const activeSheet =
        project.sheets.find(s => s.id === project.activeSheetId) || project.sheets[0];
      const zones = activeSheet?.scaleZones?.length
        ? activeSheet.scaleZones
        : project.scaleZones;
      const rows = calculateMeasurementRows(
        project.measurements,
        project.folders,
        zones,
        rateLibrary
      );
      const baseCost = rows.reduce((sum, r) => sum + (r.totalCost || 0), 0);
      const currency =
        SUPPORTED_CURRENCIES.find(c => c.code === project.currencyCode) || DEFAULT_CURRENCY;
      const measurementCount = getMeasurementCountForProject(project.measurements);
      const verifiedCount = project.measurements.filter(
        m => !m.isVoid && m.tool !== 'void' && m.verificationStatus === 'verified'
      ).length;

      return {
        project,
        currency,
        baseCost,
        rowCount: rows.length,
        measurementCount,
        verifiedCount,
        drawingCount: project.sheets.length
      };
    });

    const totalProjects = projects.length;
    const activeProjects = projects.filter(p => p.status !== 'completed').length;
    const completedTakeoffs = projects.filter(p => p.status === 'completed').length;
    const drawingsUploaded = projects.reduce((sum, p) => sum + p.sheets.length, 0);

    // Group estimated values by currency so multi-currency totals remain accurate
    const valueByCurrency = new Map<string, { symbol: string; code: string; total: number }>();
    projectMetrics.forEach(pm => {
      const curr = valueByCurrency.get(pm.currency.code) || {
        symbol: pm.currency.symbol,
        code: pm.currency.code,
        total: 0
      };
      curr.total += pm.baseCost;
      valueByCurrency.set(pm.currency.code, curr);
    });

    const sortedMetrics = [...projectMetrics].sort(
      (a, b) => b.project.updatedAt - a.project.updatedAt
    );

    const recentActivities: ActivityEvent[] = projects
      .flatMap(p => p.activities || [])
      .sort((a, b) => b.timestamp - a.timestamp)
      .slice(0, 12);

    const continueTarget =
      (activeProjectId && projects.find(p => p.id === activeProjectId)) ||
      sortedMetrics.find(m => m.project.status !== 'completed')?.project ||
      sortedMetrics[0]?.project ||
      null;

    return {
      totalProjects,
      activeProjects,
      completedTakeoffs,
      drawingsUploaded,
      valueByCurrency: Array.from(valueByCurrency.values()),
      sortedMetrics,
      recentActivities,
      continueTarget
    };
  }, [projects, activeProjectId, rateLibrary]);

  const primaryCurrencyValue = analytics.valueByCurrency[0];

  const getActivityIcon = (type: ActivityEvent['type']) => {
    switch (type) {
      case 'drawing_uploaded':
        return FileImage;
      case 'scale_confirmed':
        return SlidersHorizontal;
      case 'ai_takeoff':
        return Sparkles;
      case 'measurement_verified':
        return CheckCircle2;
      case 'export_generated':
        return FileSpreadsheet;
      default:
        return Ruler;
    }
  };

  return (
    <div className="h-full overflow-y-auto bg-[#f8fafc] px-4 sm:px-6 lg:px-8 py-6">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Top Action Banner */}
        <section className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-slate-200">
          <div>
            <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900">
              Project Overview
            </h2>
            <p className="text-sm text-slate-600 mt-0.5">
              Live summary of your quantity takeoffs, drawing sheets, and commercial estimates.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {analytics.continueTarget && (
              <button
                type="button"
                onClick={() => onContinueProject(analytics.continueTarget!.id)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs sm:text-sm font-medium transition-colors cursor-pointer"
              >
                <span className="truncate max-w-[200px]">
                  Continue: {analytics.continueTarget.name}
                </span>
                <ArrowRight className="w-4 h-4 text-teal-700 shrink-0" />
              </button>
            )}

            <button
              type="button"
              onClick={onCreateNewProject}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-teal-700 hover:bg-teal-800 text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Create New Project</span>
            </button>
          </div>
        </section>

        {/* Real KPI Strip */}
        <section
          aria-label="Key project statistics"
          className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4"
        >
          <div className="bg-white border border-slate-200 rounded-lg p-4">
            <div className="text-xs font-medium text-slate-500">Total Projects</div>
            <div className="text-2xl font-mono font-semibold text-slate-900 tabular-nums mt-1.5">
              {analytics.totalProjects}
            </div>
            <div className="text-[11px] text-slate-500 mt-1">Stored in workspace</div>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-4">
            <div className="text-xs font-medium text-slate-500">Active Projects</div>
            <div className="text-2xl font-mono font-semibold text-teal-700 tabular-nums mt-1.5">
              {analytics.activeProjects}
            </div>
            <div className="text-[11px] text-slate-500 mt-1">In progress</div>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-4">
            <div className="text-xs font-medium text-slate-500">Completed Takeoffs</div>
            <div className="text-2xl font-mono font-semibold text-emerald-700 tabular-nums mt-1.5">
              {analytics.completedTakeoffs}
            </div>
            <div className="text-[11px] text-slate-500 mt-1">Marked complete</div>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-4">
            <div className="text-xs font-medium text-slate-500">Drawings Uploaded</div>
            <div className="text-2xl font-mono font-semibold text-slate-900 tabular-nums mt-1.5">
              {analytics.drawingsUploaded}
            </div>
            <div className="text-[11px] text-slate-500 mt-1">Across all projects</div>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-4 col-span-2 md:col-span-1">
            <div className="text-xs font-medium text-slate-500">Total Estimated Value</div>
            <div className="text-xl sm:text-2xl font-mono font-semibold text-slate-900 tabular-nums mt-1.5 truncate">
              {primaryCurrencyValue
                ? `${primaryCurrencyValue.symbol}${formatDim(primaryCurrencyValue.total, 2)}`
                : '$0.00'}
            </div>
            <div className="text-[11px] text-slate-500 mt-1 truncate">
              {analytics.valueByCurrency.length > 1
                ? analytics.valueByCurrency
                    .slice(1)
                    .map(v => `${v.symbol}${formatDim(v.total, 0)} ${v.code}`)
                    .join(' · ')
                : primaryCurrencyValue
                ? `${primaryCurrencyValue.code} base BOQ total`
                : 'No measured items yet'}
            </div>
          </div>
        </section>

        {/* Main 2-Column Content: Recent Projects + Recent Activity */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Recent Projects Table */}
          <div className="lg:col-span-8 bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Recent Projects</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Select any project to continue measuring or reviewing quantities.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigateModule('projects')}
                className="text-xs font-medium text-teal-700 hover:text-teal-900 cursor-pointer whitespace-nowrap"
              >
                View all projects
              </button>
            </div>

            {analytics.sortedMetrics.length === 0 ? (
              <div className="p-10 text-center space-y-3">
                <FolderKanban className="w-8 h-8 text-slate-300 mx-auto" />
                <div className="text-sm font-medium text-slate-900">No projects yet</div>
                <p className="text-xs text-slate-500 max-w-sm mx-auto">
                  Start by creating a project and uploading an architectural or structural drawing,
                  or load the sample project to explore the workspace.
                </p>
                <div className="pt-2 flex flex-wrap items-center justify-center gap-2.5">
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
                    Load Sample Project
                  </button>
                </div>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-medium">
                    <tr>
                      <th className="py-2.5 px-4">Project</th>
                      <th className="py-2.5 px-3 text-right">Drawings</th>
                      <th className="py-2.5 px-3 text-right">Items</th>
                      <th className="py-2.5 px-3 text-right">Estimated Value</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {analytics.sortedMetrics.slice(0, 8).map(item => {
                      const { project, currency, baseCost, measurementCount, drawingCount } = item;
                      const isCompleted = project.status === 'completed';
                      return (
                        <tr
                          key={project.id}
                          className="hover:bg-slate-50/80 transition-colors"
                        >
                          <td className="py-3 px-4">
                            <button
                              type="button"
                              onClick={() => onContinueProject(project.id)}
                              className="text-left group cursor-pointer"
                            >
                              <div className="font-medium text-slate-900 group-hover:text-teal-700">
                                {project.name}
                              </div>
                              <div className="text-[11px] text-slate-500 mt-0.5">
                                {project.category}
                                {project.clientName ? ` · ${project.clientName}` : ''}
                                {' · '}Updated {formatRelativeTime(project.updatedAt)}
                              </div>
                            </button>
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                            {drawingCount}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                            {measurementCount}
                          </td>
                          <td className="py-3 px-3 text-right font-mono font-medium tabular-nums text-slate-900">
                            {currency.symbol}
                            {formatDim(baseCost, 2)}
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            <span
                              className={`text-xs font-medium ${
                                isCompleted ? 'text-emerald-700' : 'text-teal-700'
                              }`}
                            >
                              {isCompleted ? 'Completed' : 'Active'}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => onOpenProjectModule(project.id, 'manual-takeoff')}
                                className="text-xs font-medium text-teal-700 hover:text-teal-900 cursor-pointer"
                              >
                                Open
                              </button>
                              <span className="text-slate-300">·</span>
                              <button
                                type="button"
                                onClick={() => onOpenProjectModule(project.id, 'boq')}
                                className="text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                              >
                                BOQ
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Recent Activities Feed */}
          <div className="lg:col-span-4 bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200">
              <h3 className="text-sm font-semibold text-slate-900">Recent Activities</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Audit log of recent project and measurement actions.
              </p>
            </div>

            {analytics.recentActivities.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                <Clock className="w-5 h-5 text-slate-300 mx-auto mb-2" />
                Activity events will appear here as you upload drawings, confirm scales, and
                measure items.
              </div>
            ) : (
              <ul className="divide-y divide-slate-100 max-h-[420px] overflow-y-auto">
                {analytics.recentActivities.map(act => {
                  const Icon = getActivityIcon(act.type);
                  return (
                    <li key={act.id} className="px-4 py-3 flex items-start gap-3">
                      <div className="w-7 h-7 rounded-md bg-slate-100 text-slate-600 flex items-center justify-center shrink-0 mt-0.5">
                        <Icon className="w-3.5 h-3.5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs text-slate-800 leading-snug">{act.message}</p>
                        <div className="text-[11px] text-slate-500 mt-1 truncate">
                          {act.projectName} · {formatRelativeTime(act.timestamp)}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
