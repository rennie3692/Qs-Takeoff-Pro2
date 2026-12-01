import React, { useState, useMemo } from 'react';
import {
  CalculatedRow,
  DrawingSheet,
  FolderNode,
  MeasurementItem,
  RecipeType,
  ScaleZone,
  TakeoffProject
} from '../../types/takeoff';
import { CurrencyConfig, SUPPORTED_CURRENCIES } from '../../utils/currency';
import { formatDim } from '../../utils/geometry';
import { MeasureWorkspaceStep } from './MeasureWorkspaceStep';
import { QuickPreset } from '../FloatingTakeoffDock';
import {
  ArrowLeft,
  Download,
  Edit3,
  Trash2,
  Crosshair,
  Loader2,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Table2,
  PenTool,
  SlidersHorizontal,
  Search,
  X,
  Printer,
  FileJson,
  Check
} from 'lucide-react';

interface QuantityTakeoffStepProps {
  project: TakeoffProject;
  sheets: DrawingSheet[];
  currentSheet: DrawingSheet;
  activeSheetId: string;
  onSelectSheet: (id: string) => void;
  activeRevision: 'RevA' | 'RevB';
  onSelectRevision: (rev: 'RevA' | 'RevB') => void;
  scaleZones: ScaleZone[];
  measurements: MeasurementItem[];
  calculatedRows: CalculatedRow[];
  folders: FolderNode[];
  activeFolderId: string;
  onSelectFolder: (id: string) => void;
  onAddFolder: (name: string, multiplier: number, parentId?: string) => void;
  onUpdateFolderMultiplier: (folderId: string, multiplier: number) => void;
  onDeleteFolder: (folderId: string) => void;
  activeTool: 'select' | 'line' | 'polygon' | 'rectangle' | 'void' | 'count' | 'calibrate';
  onSelectTool: (
    tool: 'select' | 'line' | 'polygon' | 'rectangle' | 'void' | 'count' | 'calibrate'
  ) => void;
  activeRecipeType: RecipeType;
  onQuickRecipeSelect: (recipe: RecipeType) => void;
  onApplyPreset: (preset: QuickPreset) => void;
  selectedMeasurementId: string | null;
  onSelectMeasurement: (id: string | null) => void;
  onCompleteMeasurement: (partial: Partial<MeasurementItem>) => void;
  onUpdateMeasurement: (id: string, updates: Partial<MeasurementItem>) => void;
  onEditMeasurement: (item: MeasurementItem) => void;
  onDeleteMeasurement: (id: string) => void;
  onCalibrateZone: (zoneId: string, measuredPx: number, realMeters: number, ratio?: string) => void;
  onOpenScaleModal: () => void;
  onOpenRevisionSync: () => void;
  isMagnetEnabled: boolean;
  onToggleMagnet: () => void;
  isMagnifierEnabled: boolean;
  onToggleMagnifier: () => void;
  onChangePage: (sheetId: string, pageNum: number) => void;
  selectedCurrency: CurrencyConfig;
  onCurrencyChange: (curr: CurrencyConfig) => void;
  feedbackToast: string | null;
  onDismissToast: () => void;
  aiAnalysisStatus: 'idle' | 'analyzing' | 'completed' | 'error';
  aiAnalysisSummary?: string;
  aiAnalysisError?: string | null;
  onRunAutoAnalysis: () => void;
  onExportJson: () => void;
  onBackToScale: () => void;
}

export const QuantityTakeoffStep: React.FC<QuantityTakeoffStepProps> = ({
  project,
  sheets,
  currentSheet,
  activeSheetId,
  onSelectSheet,
  activeRevision,
  onSelectRevision,
  scaleZones,
  measurements,
  calculatedRows,
  folders,
  activeFolderId,
  onSelectFolder,
  onAddFolder,
  onUpdateFolderMultiplier,
  onDeleteFolder,
  activeTool,
  onSelectTool,
  activeRecipeType,
  onQuickRecipeSelect,
  onApplyPreset,
  selectedMeasurementId,
  onSelectMeasurement,
  onCompleteMeasurement,
  onUpdateMeasurement,
  onEditMeasurement,
  onDeleteMeasurement,
  onCalibrateZone,
  onOpenScaleModal,
  onOpenRevisionSync,
  isMagnetEnabled,
  onToggleMagnet,
  isMagnifierEnabled,
  onToggleMagnifier,
  onChangePage,
  selectedCurrency,
  onCurrencyChange,
  feedbackToast,
  onDismissToast,
  aiAnalysisStatus,
  aiAnalysisSummary,
  aiAnalysisError,
  onRunAutoAnalysis,
  onExportJson,
  onBackToScale
}) => {
  const [viewMode, setViewMode] = useState<'table' | 'drawing'>('table');
  const [searchTerm, setSearchTerm] = useState('');
  const [showDetails, setShowDetails] = useState(false);
  const [dismissedAnalysisBanner, setDismissedAnalysisBanner] = useState(false);
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [includeFormulasInCsv, setIncludeFormulasInCsv] = useState(true);
  const [exportFeedback, setExportFeedback] = useState<string | null>(null);

  const activeScale = (currentSheet.scaleZones || scaleZones)[0];
  const isAnalyzing = aiAnalysisStatus === 'analyzing';

  const filteredRows = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return calculatedRows;
    return calculatedRows.filter(
      row =>
        row.itemName.toLowerCase().includes(q) ||
        row.trade.toLowerCase().includes(q) ||
        row.folderName.toLowerCase().includes(q)
    );
  }, [calculatedRows, searchTerm]);

  const totalEstimatedCost = useMemo(
    () => calculatedRows.reduce((sum, r) => sum + (r.totalCost || 0), 0),
    [calculatedRows]
  );

  const handleEditById = (measurementId: string) => {
    const found = measurements.find(m => m.id === measurementId);
    if (found) onEditMeasurement(found);
  };

  const handleLocateOnDrawing = (measurementId: string) => {
    onSelectMeasurement(measurementId);
    onSelectTool('select');
    setViewMode('drawing');
  };

  const handleDownloadCsv = () => {
    const headers = includeFormulasInCsv
      ? [
          'Element',
          'Category',
          'Location',
          'Measured',
          'Deductions',
          'Calculation',
          'Net Quantity',
          'Unit',
          `Rate (${selectedCurrency.code})`,
          `Estimated Cost (${selectedCurrency.code})`
        ]
      : [
          'Element',
          'Category',
          'Location',
          'Quantity',
          'Unit',
          `Rate (${selectedCurrency.code})`,
          `Estimated Cost (${selectedCurrency.code})`
        ];

    const clean = (val: unknown) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const lines = [headers.join(',')];

    calculatedRows.forEach(r => {
      if (includeFormulasInCsv) {
        lines.push(
          [
            clean(r.itemName),
            clean(r.trade),
            clean(r.folderName),
            clean(formatDim(r.grossQty)),
            clean(formatDim(r.deductions)),
            clean(r.formula),
            clean(formatDim(r.factoredTotal)),
            clean(r.unit),
            clean(r.unitRate || 0),
            clean(formatDim(r.totalCost || 0))
          ].join(',')
        );
      } else {
        lines.push(
          [
            clean(r.itemName),
            clean(r.trade),
            clean(r.folderName),
            clean(formatDim(r.factoredTotal)),
            clean(r.unit),
            clean(r.unitRate || 0),
            clean(formatDim(r.totalCost || 0))
          ].join(',')
        );
      }
    });

    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const safeName = project.name.replace(/[^a-z0-9]+/gi, '_').replace(/^_|_$/g, '') || 'Project';
    const link = document.createElement('a');
    link.href = url;
    link.download = `${safeName}_Takeoff_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setExportFeedback('Spreadsheet downloaded as CSV (opens in Excel or Google Sheets).');
  };

  return (
    <div className="h-full flex flex-col bg-[#f8fafc] overflow-hidden">
      {/* Clean Step 3 Header Bar */}
      <div className="bg-white border-b border-slate-200 px-4 sm:px-6 py-3.5 shrink-0 no-print">
        <div className="max-w-6xl mx-auto flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-baseline gap-2.5 flex-wrap">
              <h1 className="text-lg sm:text-xl font-semibold tracking-tight text-slate-900">
                Quantity Takeoff
              </h1>
              <span className="text-xs text-slate-500 tabular-nums">
                {currentSheet.title} · Scale {activeScale?.ratio || '1:100'}
              </span>
            </div>
            <p className="text-xs text-slate-600 mt-0.5">
              Review your preliminary quantities below, edit any item, or adjust measurements
              directly on the drawing.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {/* Simple 2-Mode Switcher: Table vs Drawing */}
            <div className="inline-flex items-center bg-slate-100 p-1 rounded-lg">
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  viewMode === 'table'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Table2 className="w-3.5 h-3.5" />
                <span>Quantities Table</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('drawing')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  viewMode === 'drawing'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <PenTool className="w-3.5 h-3.5" />
                <span>Edit on Drawing</span>
              </button>
            </div>

            {/* Single Primary CTA */}
            <button
              type="button"
              disabled={calculatedRows.length === 0 || isAnalyzing}
              onClick={() => {
                setExportFeedback(null);
                setIsExportModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 disabled:opacity-45 disabled:cursor-not-allowed text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Results</span>
            </button>
          </div>
        </div>
      </div>

      {/* VIEW A: CLEAN QUANTITIES TABLE */}
      {viewMode === 'table' ? (
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5">
          <div className="max-w-6xl mx-auto space-y-5">
            {/* Processing Banner */}
            {isAnalyzing && (
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                <div className="flex items-start gap-3">
                  <Loader2 className="w-5 h-5 text-teal-700 animate-spin shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <div className="text-sm font-semibold text-slate-900">
                      Analysing your drawing...
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      Identifying visible rooms, walls, and fixtures at scale{' '}
                      <span className="font-mono font-medium">{activeScale?.ratio || '1:100'}</span>{' '}
                      to generate your preliminary quantities.
                    </p>
                  </div>
                </div>

                {/* Matching Skeleton Rows */}
                <div className="border-t border-slate-100 pt-3 space-y-2.5">
                  {[1, 2, 3, 4].map(n => (
                    <div key={n} className="grid grid-cols-12 gap-3 items-center py-1.5">
                      <div className="col-span-5 h-3.5 rounded bg-slate-100 animate-pulse" />
                      <div className="col-span-3 h-3.5 rounded bg-slate-100 animate-pulse" />
                      <div className="col-span-2 h-3.5 rounded bg-slate-100 animate-pulse" />
                      <div className="col-span-2 h-3.5 rounded bg-slate-100 animate-pulse" />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Analysis Error Banner (Honest, Retryable, Zero Mock Results) */}
            {aiAnalysisStatus === 'error' && !isAnalyzing && (
              <div className="p-4 rounded-xl border border-amber-200 bg-amber-50/80 text-amber-950 space-y-3">
                <div className="flex items-start gap-3">
                  <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <div className="text-sm font-semibold">
                      Automatic drawing analysis did not complete
                    </div>
                    <p className="text-xs text-amber-900 leading-relaxed">
                      {aiAnalysisError ||
                        'You can try running the automatic check again, or measure walls, rooms, and items directly on the drawing.'}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2.5 pl-8">
                  {currentSheet.url && (
                    <button
                      type="button"
                      onClick={() => {
                        setDismissedAnalysisBanner(false);
                        onRunAutoAnalysis();
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs font-semibold transition-colors cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Try analysis again</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setViewMode('drawing')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-amber-300 bg-white hover:bg-amber-50 text-amber-950 text-xs font-medium transition-colors cursor-pointer"
                  >
                    <PenTool className="w-3.5 h-3.5" />
                    <span>Measure on drawing</span>
                  </button>
                </div>
              </div>
            )}

            {/* Completion Notice */}
            {aiAnalysisStatus === 'completed' &&
              aiAnalysisSummary &&
              !dismissedAnalysisBanner &&
              !isAnalyzing && (
                <div className="flex items-start justify-between gap-3 px-4 py-3 rounded-xl border border-teal-200 bg-teal-50/70 text-teal-950">
                  <div className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
                    <p className="text-xs sm:text-sm leading-relaxed">
                      <span className="font-semibold">Preliminary quantities ready.</span>{' '}
                      {aiAnalysisSummary}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDismissedAnalysisBanner(true)}
                    aria-label="Dismiss notice"
                    className="p-1 text-teal-700 hover:text-teal-950 cursor-pointer shrink-0"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

            {/* Summary Strip + Light Controls (Only when rows exist) */}
            {!isAnalyzing && calculatedRows.length > 0 && (
              <>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  {/* Unboxed Summary Metrics */}
                  <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
                    <div>
                      <div className="text-xs text-slate-500">Preliminary items</div>
                      <div className="text-base font-mono font-semibold text-slate-900 tabular-nums">
                        {calculatedRows.length}
                      </div>
                    </div>
                    <div className="h-7 w-px bg-slate-200 hidden sm:block" aria-hidden="true" />
                    <div>
                      <div className="text-xs text-slate-500">
                        Estimated total ({selectedCurrency.code})
                      </div>
                      <div className="text-lg font-mono font-semibold text-slate-900 tabular-nums">
                        {selectedCurrency.symbol}
                        {formatDim(totalEstimatedCost, 2)}
                      </div>
                    </div>
                  </div>

                  {/* Clean Table Controls */}
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        placeholder="Filter elements..."
                        value={searchTerm}
                        onChange={e => setSearchTerm(e.target.value)}
                        className="bg-white border border-slate-300 rounded-lg pl-8 pr-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-teal-700 w-40 sm:w-48"
                      />
                    </div>

                    <select
                      aria-label="Currency"
                      value={selectedCurrency.code}
                      onChange={e => {
                        const found = SUPPORTED_CURRENCIES.find(c => c.code === e.target.value);
                        if (found) onCurrencyChange(found);
                      }}
                      className="bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-800 focus:outline-none focus:border-teal-700 cursor-pointer"
                    >
                      {SUPPORTED_CURRENCIES.map(c => (
                        <option key={c.code} value={c.code}>
                          {c.code} ({c.symbol})
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      onClick={() => setShowDetails(v => !v)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        showDetails
                          ? 'border-teal-700 bg-teal-50 text-teal-800'
                          : 'border-slate-300 bg-white hover:bg-slate-50 text-slate-700'
                      }`}
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                      <span>{showDetails ? 'Hide details' : 'Calculation details'}</span>
                    </button>

                    {currentSheet.url && (
                      <button
                        type="button"
                        onClick={() => {
                          setDismissedAnalysisBanner(false);
                          onRunAutoAnalysis();
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <RefreshCw className="w-3.5 h-3.5 text-slate-500" />
                        <span>Re-analyse</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Clean Organized Takeoff Table */}
                <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-medium">
                        <tr>
                          <th className="py-3 px-4">Building element</th>
                          <th className="py-3 px-4 whitespace-nowrap">Location</th>
                          {showDetails && (
                            <th className="py-3 px-4 min-w-[200px] whitespace-nowrap">
                              How it was calculated
                            </th>
                          )}
                          <th className="py-3 px-4 text-right whitespace-nowrap">Quantity</th>
                          <th className="py-3 px-2 text-center w-14 whitespace-nowrap">Unit</th>
                          <th className="py-3 px-4 text-right whitespace-nowrap">
                            Est. cost ({selectedCurrency.symbol})
                          </th>
                          <th className="py-3 px-4 text-right whitespace-nowrap">Review</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredRows.map(row => {
                          const isSelected = row.measurementId === selectedMeasurementId;
                          return (
                            <tr
                              key={row.id}
                              onClick={() => onSelectMeasurement(row.measurementId)}
                              className={`transition-colors cursor-pointer ${
                                isSelected ? 'bg-teal-50/60' : 'hover:bg-slate-50/80'
                              }`}
                            >
                              <td className="py-3 px-4">
                                <div className="font-medium text-slate-900">{row.itemName}</div>
                                <div className="text-[11px] text-slate-500 mt-0.5">{row.trade}</div>
                              </td>

                              <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                                {row.folderName}
                              </td>

                              {showDetails && (
                                <td className="py-3 px-4 font-mono text-[11px] text-slate-600">
                                  {row.formula}
                                </td>
                              )}

                              <td className="py-3 px-4 text-right font-mono font-semibold text-slate-900 tabular-nums">
                                {formatDim(row.factoredTotal)}
                              </td>

                              <td className="py-3 px-2 text-center text-slate-500">{row.unit}</td>

                              <td className="py-3 px-4 text-right font-mono font-medium text-slate-900 tabular-nums">
                                {row.totalCost
                                  ? `${selectedCurrency.symbol}${formatDim(row.totalCost, 2)}`
                                  : '—'}
                              </td>

                              <td className="py-3 px-4 text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={e => {
                                      e.stopPropagation();
                                      handleEditById(row.measurementId);
                                    }}
                                    title="Edit item dimensions or rate"
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-slate-700 hover:text-slate-950 hover:bg-slate-100 transition-colors cursor-pointer"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                    <span className="hidden sm:inline">Edit</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={e => {
                                      e.stopPropagation();
                                      handleLocateOnDrawing(row.measurementId);
                                    }}
                                    title="View on drawing"
                                    aria-label={`View ${row.itemName} on drawing`}
                                    className="p-1.5 rounded-md text-slate-500 hover:text-teal-700 hover:bg-teal-50 transition-colors cursor-pointer"
                                  >
                                    <Crosshair className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={e => {
                                      e.stopPropagation();
                                      onDeleteMeasurement(row.measurementId);
                                    }}
                                    title="Remove item"
                                    aria-label={`Remove ${row.itemName}`}
                                    className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}

                        {filteredRows.length === 0 && (
                          <tr>
                            <td
                              colSpan={showDetails ? 7 : 6}
                              className="py-8 text-center text-sm text-slate-500"
                            >
                              No items match "{searchTerm}".
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )}

            {/* Empty State (When not analyzing and 0 items) */}
            {!isAnalyzing && calculatedRows.length === 0 && (
              <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-4">
                <h2 className="text-base font-semibold text-slate-900">No quantities yet</h2>
                <p className="text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
                  {currentSheet.url
                    ? 'Run automatic analysis to detect rooms, walls, and fixtures on your drawing, or trace measurements yourself.'
                    : 'Switch to Edit on Drawing to measure rooms, walls, or count fixtures on the plan.'}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                  {currentSheet.url && (
                    <button
                      type="button"
                      onClick={() => {
                        setDismissedAnalysisBanner(false);
                        onRunAutoAnalysis();
                      }}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium transition-colors cursor-pointer"
                    >
                      <RefreshCw className="w-4 h-4" />
                      <span>Analyse drawing</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setViewMode('drawing')}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-sm font-medium transition-colors cursor-pointer"
                  >
                    <PenTool className="w-4 h-4 text-slate-500" />
                    <span>Measure on drawing</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        /* VIEW B: INTERACTIVE DRAWING EDITOR (Preserves all manual measurement & canvas tools) */
        <div className="flex-1 overflow-hidden">
          <MeasureWorkspaceStep
            sheets={sheets}
            currentSheet={currentSheet}
            activeSheetId={activeSheetId}
            onSelectSheet={onSelectSheet}
            activeRevision={activeRevision}
            onSelectRevision={onSelectRevision}
            scaleZones={scaleZones}
            measurements={measurements}
            folders={folders}
            activeFolderId={activeFolderId}
            onSelectFolder={onSelectFolder}
            onAddFolder={onAddFolder}
            onUpdateFolderMultiplier={onUpdateFolderMultiplier}
            onDeleteFolder={onDeleteFolder}
            activeTool={activeTool}
            onSelectTool={onSelectTool}
            activeRecipeType={activeRecipeType}
            onQuickRecipeSelect={onQuickRecipeSelect}
            onApplyPreset={onApplyPreset}
            selectedMeasurementId={selectedMeasurementId}
            onSelectMeasurement={onSelectMeasurement}
            onCompleteMeasurement={onCompleteMeasurement}
            onUpdateMeasurement={onUpdateMeasurement}
            onEditMeasurement={onEditMeasurement}
            onDeleteMeasurement={onDeleteMeasurement}
            onCalibrateZone={onCalibrateZone}
            onOpenScaleModal={onOpenScaleModal}
            onOpenRevisionSync={onOpenRevisionSync}
            isMagnetEnabled={isMagnetEnabled}
            onToggleMagnet={onToggleMagnet}
            isMagnifierEnabled={isMagnifierEnabled}
            onToggleMagnifier={onToggleMagnifier}
            onChangePage={onChangePage}
            selectedCurrency={selectedCurrency}
            feedbackToast={feedbackToast}
            onDismissToast={onDismissToast}
            primaryActionLabel="Done Editing"
            onContinueToBoQ={() => setViewMode('table')}
          />
        </div>
      )}

      {/* Obvious Back & Export Footer (shown in Table view) */}
      {viewMode === 'table' && (
        <div className="bg-white border-t border-slate-200 px-4 sm:px-6 py-3 shrink-0 no-print">
          <div className="max-w-6xl mx-auto flex items-center justify-between gap-4">
            <button
              type="button"
              onClick={onBackToScale}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Scale</span>
            </button>

            <button
              type="button"
              onClick={() => setViewMode('drawing')}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-teal-800 hover:text-teal-950 transition-colors cursor-pointer"
            >
              <PenTool className="w-4 h-4" />
              <span>Add or adjust on drawing</span>
            </button>
          </div>
        </div>
      )}

      {/* Clean Export Results Modal */}
      {isExportModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 no-print">
          <div className="bg-white border border-slate-200 rounded-xl shadow-2xl max-w-lg w-full p-6 space-y-5">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-200">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Export your takeoff</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {project.name} · {calculatedRows.length} items · {selectedCurrency.symbol}
                  {formatDim(totalEstimatedCost, 2)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsExportModalOpen(false)}
                aria-label="Close export dialog"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {exportFeedback && (
              <div className="flex items-center gap-2 px-3 py-2.5 rounded-lg bg-teal-50 border border-teal-200 text-xs font-medium text-teal-900">
                <Check className="w-4 h-4 text-teal-700 shrink-0" />
                <span>{exportFeedback}</span>
              </div>
            )}

            <div className="space-y-3">
              <button
                type="button"
                onClick={handleDownloadCsv}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Download Spreadsheet (CSV)</span>
              </button>

              <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeFormulasInCsv}
                  onChange={e => setIncludeFormulasInCsv(e.target.checked)}
                  className="rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                />
                <span>Include calculation formulas and deductions</span>
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    window.print();
                    setExportFeedback('Print dialog opened. Select "Save as PDF" to keep a copy.');
                  }}
                  className="inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-800 cursor-pointer"
                >
                  <Printer className="w-4 h-4 text-slate-500" />
                  <span>Print / Save PDF</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onExportJson();
                    setExportFeedback('Project backup file downloaded.');
                  }}
                  className="inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-800 cursor-pointer"
                >
                  <FileJson className="w-4 h-4 text-slate-500" />
                  <span>Save Backup (JSON)</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
