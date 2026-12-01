import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  TakeoffProject,
  DrawingSheet,
  ScaleZone,
  MeasurementItem,
  CalculatedRow,
  FolderNode,
  RecipeType,
  VerificationStatus
} from '../../types/takeoff';
import { CurrencyConfig } from '../../utils/currency';
import { BlueprintCanvas } from '../BlueprintCanvas';
import { FolderManager } from '../FolderManager';
import { QuantityTakeoffTable } from './QuantityTakeoffTable';
import { inferMeasurementSource, measurementHasGeometry } from '../../utils/qsBrain';
import {
  MousePointer2,
  Minus,
  Pentagon,
  Square,
  Hash,
  Scissors,
  Ruler,
  Magnet,
  ZoomIn,
  Layers,
  Maximize2,
  Minimize2,
  PanelLeftClose,
  PanelRightClose,
  Columns2,
  Sparkles,
  RefreshCw,
  Loader2,
  AlertTriangle,
  FolderTree,
  GitCompare,
  CheckCircle2,
  Edit3,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  RotateCw,
  Upload
} from 'lucide-react';

interface SplitTakeoffWorkspaceProps {
  mode: 'manual' | 'ai';
  project: TakeoffProject;
  sheets: DrawingSheet[];
  currentSheet?: DrawingSheet;
  activeRevision: 'RevA' | 'RevB';
  scaleZones: ScaleZone[];
  scaleConfirmed: boolean;
  measurements: MeasurementItem[];
  calculatedRows: CalculatedRow[];
  folders: FolderNode[];
  activeFolderId: string;
  activeTool: 'select' | 'line' | 'polygon' | 'rectangle' | 'void' | 'count' | 'calibrate';
  activeRecipeType: RecipeType;
  selectedMeasurementId: string | null;
  isMagnetEnabled: boolean;
  isMagnifierEnabled: boolean;
  currency: CurrencyConfig;
  isAnalyzingAi: boolean;
  aiAnalysisError: string | null;
  aiAnalysisSummary?: string;
  isTransformingSheet?: boolean;
  onSelectSheet: (sheetId: string) => void;
  onSelectRevision: (rev: 'RevA' | 'RevB') => void;
  onSelectFolder: (folderId: string) => void;
  onAddFolder: (name: string, multiplier: number, parentId?: string) => void;
  onUpdateFolderMultiplier: (folderId: string, multiplier: number) => void;
  onDeleteFolder: (folderId: string) => void;
  onSelectTool: (
    tool: 'select' | 'line' | 'polygon' | 'rectangle' | 'void' | 'count' | 'calibrate'
  ) => void;
  onSelectRecipeType: (recipe: RecipeType) => void;
  onSelectMeasurement: (id: string | null) => void;
  onCompleteMeasurement: (item: Partial<MeasurementItem>) => void;
  onUpdateMeasurement: (id: string, updates: Partial<MeasurementItem>) => void;
  onEditMeasurementDimensions: (id: string) => void;
  onInlineUpdateRowRate: (measurementId: string, rowId: string, rate: number) => void;
  onSetVerification: (measurementIds: string[], status: VerificationStatus) => void;
  onDuplicateMeasurement: (id: string) => void;
  onDeleteMeasurements: (ids: string[]) => void;
  onToggleUnlink: (id: string) => void;
  onCalibrateZone: (zoneId: string, measuredPx: number, realMeters: number, ratio?: string) => void;
  onOpenScaleModal: () => void;
  onOpenRevisionSync: () => void;
  onToggleMagnet: () => void;
  onToggleMagnifier: () => void;
  onChangePage: (sheetId: string, pageNum: number) => void;
  onRotateSheet: (delta: 90 | -90) => void;
  onRunAiTakeoff: () => void;
  onGoToDrawings: () => void;
  onCurrencyChange: (curr: CurrencyConfig) => void;
}

interface LayerVisibility {
  wall: boolean;
  floor: boolean;
  ceiling: boolean;
  roof: boolean;
  trench: boolean;
  count: boolean;
  voids: boolean;
  manual: boolean;
  ai: boolean;
  annotations: boolean;
}

export const SplitTakeoffWorkspace: React.FC<SplitTakeoffWorkspaceProps> = ({
  mode,
  sheets,
  currentSheet,
  activeRevision,
  scaleZones,
  scaleConfirmed,
  measurements,
  calculatedRows,
  folders,
  activeFolderId,
  activeTool,
  activeRecipeType,
  selectedMeasurementId,
  isMagnetEnabled,
  isMagnifierEnabled,
  currency,
  isAnalyzingAi,
  aiAnalysisError,
  aiAnalysisSummary,
  isTransformingSheet = false,
  onSelectSheet,
  onSelectRevision,
  onSelectFolder,
  onAddFolder,
  onUpdateFolderMultiplier,
  onDeleteFolder,
  onSelectTool,
  onSelectRecipeType,
  onSelectMeasurement,
  onCompleteMeasurement,
  onUpdateMeasurement,
  onEditMeasurementDimensions,
  onInlineUpdateRowRate,
  onSetVerification,
  onDuplicateMeasurement,
  onDeleteMeasurements,
  onToggleUnlink,
  onCalibrateZone,
  onOpenScaleModal,
  onOpenRevisionSync,
  onToggleMagnet,
  onToggleMagnifier,
  onChangePage,
  onRotateSheet,
  onRunAiTakeoff,
  onGoToDrawings,
  onCurrencyChange
}) => {
  // Resizable Split Layout State
  const [splitPercent, setSplitPercent] = useState<number>(56);
  const [panelMode, setPanelMode] = useState<'split' | 'drawing-only' | 'table-only'>('split');
  const [isFullscreenDrawing, setIsFullscreenDrawing] = useState<boolean>(false);
  const [isDraggingSplit, setIsDraggingSplit] = useState<boolean>(false);
  const containerRef = useRef<HTMLDivElement>(null);

  // Layer Controls & Auxiliary Drawers
  const [showLayersPopover, setShowLayersPopover] = useState(false);
  const [showFoldersDrawer, setShowFoldersDrawer] = useState(false);
  const [layers, setLayers] = useState<LayerVisibility>({
    wall: true,
    floor: true,
    ceiling: true,
    roof: true,
    trench: true,
    count: true,
    voids: true,
    manual: true,
    ai: true,
    annotations: true
  });

  // Focus trigger to pan canvas when a row is clicked in the right table
  const [focusTrigger, setFocusTrigger] = useState<{ id: string; nonce: number } | null>(null);

  // Drag handler for resizable split divider
  useEffect(() => {
    if (!isDraggingSplit) return;
    const handleMove = (e: PointerEvent) => {
      if (!containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      const rawPct = ((e.clientX - rect.left) / rect.width) * 100;
      const clamped = Math.min(72, Math.max(28, rawPct));
      setSplitPercent(clamped);
    };
    const handleUp = () => setIsDraggingSplit(false);

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };
  }, [isDraggingSplit]);

  // Escape exits fullscreen drawing mode
  useEffect(() => {
    if (!isFullscreenDrawing) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsFullscreenDrawing(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isFullscreenDrawing]);

  const visibleMeasurements = useMemo(() => {
    return measurements.filter(m => {
      const source = inferMeasurementSource(m);
      if (source === 'manual' && !layers.manual) return false;
      if (source === 'ai' && !layers.ai) return false;
      if (m.isVoid || m.tool === 'void') return layers.voids;
      if (m.recipeType === 'wall') return layers.wall;
      if (m.recipeType === 'floor') return layers.floor;
      if (m.recipeType === 'ceiling') return layers.ceiling;
      if (m.recipeType === 'roof') return layers.roof;
      if (m.recipeType === 'trench') return layers.trench;
      if (m.recipeType === 'count') return layers.count;
      return true;
    });
  }, [measurements, layers]);

  const selectedMeasurement = useMemo(() => {
    if (!selectedMeasurementId) return null;
    return measurements.find(m => m.id === selectedMeasurementId) || null;
  }, [measurements, selectedMeasurementId]);

  const activeScale = scaleZones[0];

  const handleTableSelectMeasurement = (id: string | null, focusOnCanvas?: boolean) => {
    onSelectMeasurement(id);
    if (id && focusOnCanvas) {
      if (panelMode === 'table-only') {
        setPanelMode('split');
      }
      setFocusTrigger({ id, nonce: Date.now() });
    }
  };

  if (!currentSheet) {
    return (
      <div className="h-full flex items-center justify-center bg-[#f8fafc] p-6">
        <div className="bg-white border border-slate-200 rounded-xl p-8 max-w-md w-full text-center space-y-4">
          <Upload className="w-8 h-8 text-slate-300 mx-auto" />
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-slate-900">No drawing loaded</h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              Upload a PDF or image construction plan and confirm its scale before taking off
              quantities.
            </p>
          </div>
          <button
            type="button"
            onClick={onGoToDrawings}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Upload Drawing</span>
          </button>
        </div>
      </div>
    );
  }

  const showDrawingPanel = isFullscreenDrawing || panelMode !== 'table-only';
  const showTablePanel = !isFullscreenDrawing && panelMode !== 'drawing-only';
  const isMultiPage = Boolean(currentSheet.pageCount && currentSheet.pageCount > 1);

  return (
    <div
      className={`flex flex-col bg-[#f8fafc] overflow-hidden ${
        isFullscreenDrawing ? 'fixed inset-0 z-50 h-screen w-screen' : 'h-full w-full'
      }`}
    >
      {/* Top Takeoff Control Ribbon */}
      <div className="bg-white border-b border-slate-200 px-3 py-2 flex flex-wrap items-center justify-between gap-2 shrink-0">
        {/* Left: Sheet Switcher, Page Nav, Scale & Tools */}
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          {sheets.length > 1 ? (
            <select
              aria-label="Select drawing sheet"
              value={currentSheet.id}
              onChange={e => onSelectSheet(e.target.value)}
              className="bg-white border border-slate-300 rounded-md px-2 py-1 text-xs font-medium text-slate-800 max-w-[180px] truncate cursor-pointer focus:outline-none focus:border-teal-700"
            >
              {sheets.map(s => (
                <option key={s.id} value={s.id}>
                  {s.title}
                </option>
              ))}
            </select>
          ) : (
            <span className="text-xs font-semibold text-slate-800 truncate max-w-[160px]">
              {currentSheet.title}
            </span>
          )}

          {isMultiPage && (
            <div className="inline-flex items-center border border-slate-200 rounded-md overflow-hidden text-xs">
              <button
                type="button"
                disabled={isTransformingSheet || (currentSheet.currentPage || 1) <= 1}
                onClick={() =>
                  onChangePage(currentSheet.id, Math.max(1, (currentSheet.currentPage || 1) - 1))
                }
                aria-label="Previous page"
                className="p-1 text-slate-600 hover:bg-slate-100 disabled:opacity-35 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <span className="px-2 font-mono text-[11px] text-slate-700 tabular-nums">
                {currentSheet.currentPage || 1}/{currentSheet.pageCount}
              </span>
              <button
                type="button"
                disabled={
                  isTransformingSheet ||
                  (currentSheet.currentPage || 1) >= (currentSheet.pageCount || 1)
                }
                onClick={() =>
                  onChangePage(
                    currentSheet.id,
                    Math.min(currentSheet.pageCount || 1, (currentSheet.currentPage || 1) + 1)
                  )
                }
                aria-label="Next page"
                className="p-1 text-slate-600 hover:bg-slate-100 disabled:opacity-35 cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {currentSheet.url && (
            <div className="inline-flex items-center border border-slate-200 rounded-md overflow-hidden">
              <button
                type="button"
                disabled={isTransformingSheet}
                onClick={() => onRotateSheet(-90)}
                title="Rotate 90° left"
                className="p-1 text-slate-600 hover:bg-slate-100 disabled:opacity-35 cursor-pointer border-r border-slate-200"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={isTransformingSheet}
                onClick={() => onRotateSheet(90)}
                title="Rotate 90° right"
                className="p-1 text-slate-600 hover:bg-slate-100 disabled:opacity-35 cursor-pointer"
              >
                <RotateCw className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Scale Status & Calibrate Trigger */}
          <button
            type="button"
            onClick={onOpenScaleModal}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs font-medium transition-colors cursor-pointer ${
              scaleConfirmed
                ? 'border-emerald-200 bg-emerald-50/70 text-emerald-800 hover:bg-emerald-100/70'
                : 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
            }`}
            title="Inspect or recalibrate drawing scale"
          >
            <Ruler className="w-3.5 h-3.5" />
            <span className="font-mono tabular-nums">
              {activeScale?.ratio || currentSheet.defaultScale || '1:100'}
            </span>
            <span className="hidden sm:inline font-sans">
              {scaleConfirmed ? '· Verified' : '· Unconfirmed'}
            </span>
          </button>

          {/* Layers Toggle */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowLayersPopover(v => !v)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs font-medium transition-colors cursor-pointer ${
                showLayersPopover
                  ? 'border-teal-700 bg-teal-50 text-teal-800'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Layers</span>
            </button>

            {showLayersPopover && (
              <div className="absolute left-0 top-full mt-1.5 w-60 bg-white border border-slate-200 rounded-lg shadow-xl p-3 z-40 space-y-3">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <span className="text-xs font-semibold text-slate-900">Drawing Layers</span>
                  <button
                    type="button"
                    onClick={() =>
                      setLayers({
                        wall: true,
                        floor: true,
                        ceiling: true,
                        roof: true,
                        trench: true,
                        count: true,
                        voids: true,
                        manual: true,
                        ai: true,
                        annotations: true
                      })
                    }
                    className="text-[11px] text-teal-700 hover:underline cursor-pointer"
                  >
                    Show all
                  </button>
                </div>

                <div className="space-y-1.5 text-xs">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Elements
                  </div>
                  {(
                    [
                      ['wall', 'Walls & Linear'],
                      ['floor', 'Floors & Slabs'],
                      ['ceiling', 'Ceilings'],
                      ['roof', 'Roofing'],
                      ['trench', 'Substructure / Trenches'],
                      ['count', 'Doors & Counts'],
                      ['voids', 'Cutouts / Voids']
                    ] as Array<[keyof LayerVisibility, string]>
                  ).map(([key, label]) => (
                    <label
                      key={key}
                      className="flex items-center justify-between py-0.5 cursor-pointer text-slate-700"
                    >
                      <span>{label}</span>
                      <input
                        type="checkbox"
                        checked={layers[key]}
                        onChange={() => setLayers(prev => ({ ...prev, [key]: !prev[key] }))}
                        className="rounded border-slate-300 text-teal-700 focus:ring-teal-600 cursor-pointer"
                      />
                    </label>
                  ))}
                </div>

                <div className="space-y-1.5 text-xs pt-2 border-t border-slate-100">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Origin & Overlays
                  </div>
                  {(
                    [
                      ['manual', 'Manual Measurements'],
                      ['ai', 'AI-Generated Items'],
                      ['annotations', 'Dimension Labels']
                    ] as Array<[keyof LayerVisibility, string]>
                  ).map(([key, label]) => (
                    <label
                      key={key}
                      className="flex items-center justify-between py-0.5 cursor-pointer text-slate-700"
                    >
                      <span>{label}</span>
                      <input
                        type="checkbox"
                        checked={layers[key]}
                        onChange={() => setLayers(prev => ({ ...prev, [key]: !prev[key] }))}
                        className="rounded border-slate-300 text-teal-700 focus:ring-teal-600 cursor-pointer"
                      />
                    </label>
                  ))}
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowFoldersDrawer(v => !v)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs font-medium transition-colors cursor-pointer ${
              showFoldersDrawer
                ? 'border-teal-700 bg-teal-50 text-teal-800'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
            title="Manage sections and repeat multipliers"
          >
            <FolderTree className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">Sections</span>
          </button>

          {currentSheet.hasRevisions && (
            <button
              type="button"
              onClick={onOpenRevisionSync}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium cursor-pointer"
            >
              <GitCompare className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">Revisions ({activeRevision})</span>
            </button>
          )}
        </div>

        {/* Right: AI Takeoff Action + Split / Collapse / Fullscreen Controls */}
        <div className="flex items-center gap-2">
          {currentSheet.url && (
            <button
              type="button"
              disabled={isAnalyzingAi || !scaleConfirmed}
              onClick={onRunAiTakeoff}
              title={
                !scaleConfirmed
                  ? 'Confirm drawing scale first before running AI Takeoff'
                  : 'Run AI drawing analysis to identify building elements'
              }
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                mode === 'ai'
                  ? 'bg-teal-700 hover:bg-teal-800 text-white'
                  : 'border border-teal-700/40 bg-teal-50 hover:bg-teal-100 text-teal-800'
              }`}
            >
              {isAnalyzingAi ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              <span>{isAnalyzingAi ? 'Analyzing…' : 'AI Takeoff'}</span>
            </button>
          )}

          {/* Panel Layout Controls */}
          <div className="hidden md:inline-flex items-center border border-slate-200 rounded-md overflow-hidden bg-slate-50">
            <button
              type="button"
              onClick={() => {
                setIsFullscreenDrawing(false);
                setPanelMode('split');
              }}
              title="Split workspace"
              className={`p-1.5 cursor-pointer ${
                !isFullscreenDrawing && panelMode === 'split'
                  ? 'bg-white text-teal-700 font-semibold'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              <Columns2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setIsFullscreenDrawing(false);
                setPanelMode('drawing-only');
              }}
              title="Collapse quantity table (maximize drawing)"
              className={`p-1.5 border-x border-slate-200 cursor-pointer ${
                !isFullscreenDrawing && panelMode === 'drawing-only'
                  ? 'bg-white text-teal-700 font-semibold'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              <PanelRightClose className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setIsFullscreenDrawing(false);
                setPanelMode('table-only');
              }}
              title="Collapse drawing viewer (maximize table)"
              className={`p-1.5 cursor-pointer ${
                !isFullscreenDrawing && panelMode === 'table-only'
                  ? 'bg-white text-teal-700 font-semibold'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              <PanelLeftClose className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setIsFullscreenDrawing(v => !v)}
            title={isFullscreenDrawing ? 'Exit full-screen drawing (Esc)' : 'Full-screen drawing mode'}
            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium cursor-pointer"
          >
            {isFullscreenDrawing ? (
              <>
                <Minimize2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Exit Full Screen</span>
              </>
            ) : (
              <Maximize2 className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* AI Takeoff Contextual Banner (when in AI mode or actively analyzing / error) */}
      {(mode === 'ai' || isAnalyzingAi || aiAnalysisError) && (
        <div
          className={`px-4 py-2 border-b text-xs flex flex-wrap items-center justify-between gap-2 shrink-0 ${
            aiAnalysisError
              ? 'bg-rose-50 border-rose-200 text-rose-900'
              : isAnalyzingAi
              ? 'bg-teal-50/70 border-teal-200 text-teal-900'
              : 'bg-slate-50 border-slate-200 text-slate-700'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            {aiAnalysisError ? (
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            ) : isAnalyzingAi ? (
              <Loader2 className="w-4 h-4 text-teal-700 animate-spin shrink-0" />
            ) : (
              <Sparkles className="w-4 h-4 text-teal-700 shrink-0" />
            )}
            <span className="truncate sm:whitespace-normal">
              {aiAnalysisError
                ? aiAnalysisError
                : isAnalyzingAi
                ? 'Analyzing drawing with Gemini AI to identify measurable rooms, walls, and fixtures…'
                : aiAnalysisSummary
                ? aiAnalysisSummary
                : currentSheet.url
                ? scaleConfirmed
                  ? 'Click "AI Takeoff" to detect preliminary building elements on this drawing. All AI items are marked for quantity surveyor verification.'
                  : 'Confirm the drawing scale first so AI-generated quantities calculate accurately.'
                : 'Sample vector drawing loaded. Upload a PDF or image drawing to run AI Takeoff analysis.'}
            </span>
          </div>

          {aiAnalysisError && currentSheet.url && (
            <button
              type="button"
              onClick={onRunAiTakeoff}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-white border border-rose-300 text-rose-800 hover:bg-rose-100 font-medium cursor-pointer shrink-0"
            >
              <RefreshCw className="w-3 h-3" />
              Retry Analysis
            </button>
          )}
        </div>
      )}

      {/* Resizable Split-Screen Main Body */}
      <div
        ref={containerRef}
        className={`flex-1 flex flex-col lg:flex-row overflow-hidden relative ${
          isDraggingSplit ? 'select-none cursor-col-resize' : ''
        }`}
      >
        {/* LEFT PANEL: Drawing Viewer + Measurement Tools */}
        {showDrawingPanel && (
          <div
            style={
              showTablePanel
                ? { flexBasis: `${splitPercent}%` }
                : { flexBasis: '100%' }
            }
            className="flex flex-col min-w-0 min-h-[340px] lg:min-h-0 flex-1 lg:flex-none relative bg-slate-100 overflow-hidden"
          >
            {/* Compact Drawing Measurement Toolstrip */}
            <div className="bg-white/95 border-b border-slate-200 px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
              <div className="flex flex-wrap items-center gap-1">
                {(
                  [
                    { id: 'select', label: 'Select', icon: MousePointer2, shortcut: 'Esc' },
                    { id: 'line', label: 'Wall / Length', icon: Minus, recipe: 'wall' as RecipeType },
                    { id: 'polygon', label: 'Area', icon: Pentagon, recipe: 'floor' as RecipeType },
                    { id: 'rectangle', label: 'Rect', icon: Square, recipe: 'floor' as RecipeType },
                    { id: 'count', label: 'Count', icon: Hash, recipe: 'count' as RecipeType },
                    { id: 'void', label: 'Cutout', icon: Scissors },
                    { id: 'calibrate', label: 'Calibrate', icon: Ruler }
                  ] as const
                ).map(tool => {
                  const Icon = tool.icon;
                  const active = activeTool === tool.id;
                  return (
                    <button
                      key={tool.id}
                      type="button"
                      onClick={() => {
                        onSelectTool(tool.id);
                        if ('recipe' in tool && tool.recipe) {
                          onSelectRecipeType(tool.recipe);
                        }
                      }}
                      className={`inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-medium transition-colors cursor-pointer ${
                        active
                          ? 'bg-slate-900 text-white'
                          : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">{tool.label}</span>
                    </button>
                  );
                })}

                {/* Recipe selector when drawing polygon/line */}
                {(activeTool === 'polygon' ||
                  activeTool === 'rectangle' ||
                  activeTool === 'line') && (
                  <select
                    aria-label="Measurement element type"
                    value={activeRecipeType}
                    onChange={e => onSelectRecipeType(e.target.value as RecipeType)}
                    className="ml-1 bg-slate-50 border border-slate-300 rounded px-2 py-1 text-xs text-slate-800 focus:outline-none focus:border-teal-700 cursor-pointer"
                  >
                    {activeTool === 'line' ? (
                      <>
                        <option value="wall">Wall</option>
                        <option value="trench">Trench Excavation</option>
                      </>
                    ) : (
                      <>
                        <option value="floor">Floor / Slab</option>
                        <option value="ceiling">Ceiling</option>
                        <option value="roof">Pitched Roof</option>
                      </>
                    )}
                  </select>
                )}
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={onToggleMagnet}
                  title="Snap to corners & ortho angles"
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-medium cursor-pointer ${
                    isMagnetEnabled
                      ? 'bg-teal-50 text-teal-800 border border-teal-200'
                      : 'text-slate-500 hover:bg-slate-100 border border-transparent'
                  }`}
                >
                  <Magnet className="w-3.5 h-3.5" />
                  <span className="hidden xl:inline">Snap</span>
                </button>
                <button
                  type="button"
                  onClick={onToggleMagnifier}
                  title="Precision loupe magnifier"
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-medium cursor-pointer ${
                    isMagnifierEnabled
                      ? 'bg-teal-50 text-teal-800 border border-teal-200'
                      : 'text-slate-500 hover:bg-slate-100 border border-transparent'
                  }`}
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                  <span className="hidden xl:inline">Loupe</span>
                </button>
              </div>
            </div>

            {/* BlueprintCanvas Viewport */}
            <div className="flex-1 relative overflow-hidden">
              <BlueprintCanvas
                sheet={currentSheet}
                activeRevision={activeRevision}
                scaleZones={scaleZones}
                measurements={visibleMeasurements}
                selectedMeasurementId={selectedMeasurementId}
                activeTool={activeTool}
                activeFolderId={activeFolderId}
                onSelectMeasurement={id => onSelectMeasurement(id)}
                onCompleteMeasurement={onCompleteMeasurement}
                onUpdateMeasurement={onUpdateMeasurement}
                onCalibrateZone={onCalibrateZone}
                onOpenScaleModal={onOpenScaleModal}
                onCancelCalibrate={() => onSelectTool('select')}
                isMagnetEnabled={isMagnetEnabled}
                isMagnifierEnabled={isMagnifierEnabled}
                onToggleMagnet={onToggleMagnet}
                onToggleMagnifier={onToggleMagnifier}
                onChangePage={onChangePage}
                onSelectTool={onSelectTool}
                onRotateSheet={onRotateSheet}
                simplifiedHud={true}
                focusTrigger={focusTrigger}
                showAnnotations={layers.annotations}
              />

              {/* Optional Slide-Over Sections / Folder Manager Drawer */}
              {showFoldersDrawer && (
                <div className="absolute top-3 left-3 bottom-3 w-72 max-w-[90%] bg-white border border-slate-200 rounded-lg shadow-xl z-30 overflow-hidden flex flex-col">
                  <div className="px-3 py-2 border-b border-slate-200 flex items-center justify-between bg-slate-50">
                    <span className="text-xs font-semibold text-slate-900">
                      Project Sections & Multipliers
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowFoldersDrawer(false)}
                      className="text-xs text-slate-500 hover:text-slate-900 cursor-pointer"
                    >
                      Close
                    </button>
                  </div>
                  <div className="flex-1 overflow-y-auto">
                    <FolderManager
                      folders={folders}
                      activeFolderId={activeFolderId}
                      onSelectFolder={onSelectFolder}
                      onAddFolder={onAddFolder}
                      onUpdateMultiplier={onUpdateFolderMultiplier}
                      onDeleteFolder={onDeleteFolder}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Selected Measurement Inspection Strip */}
            {selectedMeasurement && (
              <div className="bg-white border-t border-slate-200 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-sm shrink-0"
                    style={{ backgroundColor: selectedMeasurement.color }}
                  />
                  <span className="font-semibold text-slate-900 truncate">
                    {selectedMeasurement.name}
                  </span>
                  <span className="text-slate-400">·</span>
                  <span className="text-slate-600">
                    {measurementHasGeometry(selectedMeasurement)
                      ? `${selectedMeasurement.points.length} vertices linked`
                      : 'No drawing coordinates'}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      onSetVerification(
                        [selectedMeasurement.id],
                        selectedMeasurement.verificationStatus === 'verified'
                          ? 'unverified'
                          : 'verified'
                      )
                    }
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded border text-xs font-medium cursor-pointer ${
                      selectedMeasurement.verificationStatus === 'verified'
                        ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                        : 'border-slate-300 bg-white hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>
                      {selectedMeasurement.verificationStatus === 'verified'
                        ? 'Verified'
                        : 'Verify'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onEditMeasurementDimensions(selectedMeasurement.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Edit Dimensions</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* RESIZABLE VERTICAL SPLITTER HANDLE (Desktop) */}
        {showDrawingPanel && showTablePanel && (
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize drawing and takeoff table panels"
            onPointerDown={() => setIsDraggingSplit(true)}
            onDoubleClick={() => setSplitPercent(56)}
            title="Drag to resize panels (double-click to reset)"
            className="hidden lg:flex w-1.5 bg-slate-200 hover:bg-teal-500 active:bg-teal-600 cursor-col-resize items-center justify-center transition-colors shrink-0"
          >
            <div className="w-0.5 h-8 rounded-full bg-slate-400" />
          </div>
        )}

        {/* RIGHT PANEL: Interactive Quantity Takeoff Table */}
        {showTablePanel && (
          <div
            style={
              showDrawingPanel
                ? { flexBasis: `${100 - splitPercent}%` }
                : { flexBasis: '100%' }
            }
            className="flex flex-col min-w-0 min-h-[320px] lg:min-h-0 flex-1 lg:flex-none border-t lg:border-t-0 border-slate-200 overflow-hidden"
          >
            <QuantityTakeoffTable
              rows={calculatedRows}
              measurements={measurements}
              folders={folders}
              selectedMeasurementId={selectedMeasurementId}
              currency={currency}
              compact={showDrawingPanel}
              onSelectMeasurement={handleTableSelectMeasurement}
              onEditMeasurementDimensions={onEditMeasurementDimensions}
              onInlineUpdateMeasurement={onUpdateMeasurement}
              onInlineUpdateRowRate={onInlineUpdateRowRate}
              onSetVerification={onSetVerification}
              onDuplicateMeasurement={onDuplicateMeasurement}
              onDeleteMeasurements={onDeleteMeasurements}
              onToggleUnlink={onToggleUnlink}
              onCurrencyChange={onCurrencyChange}
            />
          </div>
        )}
      </div>
    </div>
  );
};
