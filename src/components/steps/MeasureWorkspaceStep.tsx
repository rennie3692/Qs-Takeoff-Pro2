import React, { useState } from 'react';
import {
  DrawingSheet,
  FolderNode,
  MeasurementItem,
  RecipeType,
  ScaleZone
} from '../../types/takeoff';
import { CurrencyConfig } from '../../utils/currency';
import { BlueprintCanvas } from '../BlueprintCanvas';
import { FolderManager } from '../FolderManager';
import { QUICK_TRADE_PRESETS, QuickPreset } from '../FloatingTakeoffDock';
import { lineLengthMeters, polygonAreaMeters, formatDim } from '../../utils/geometry';
import {
  MousePointer,
  Minus,
  Square,
  Crosshair,
  SlidersHorizontal,
  List,
  ArrowRight,
  Edit3,
  Trash2,
  X,
  Ruler,
  Scissors,
  Magnet,
  Search,
  FolderTree,
  GitCompare,
  Sparkles,
  Check
} from 'lucide-react';

interface MeasureWorkspaceStepProps {
  sheets: DrawingSheet[];
  currentSheet: DrawingSheet;
  activeSheetId: string;
  onSelectSheet: (id: string) => void;
  activeRevision: 'RevA' | 'RevB';
  onSelectRevision: (rev: 'RevA' | 'RevB') => void;
  scaleZones: ScaleZone[];
  measurements: MeasurementItem[];
  folders: FolderNode[];
  activeFolderId: string;
  onSelectFolder: (id: string) => void;
  onAddFolder: (name: string, multiplier: number, parentId?: string) => void;
  onUpdateFolderMultiplier: (folderId: string, multiplier: number) => void;
  onDeleteFolder: (folderId: string) => void;
  activeTool: 'select' | 'line' | 'polygon' | 'rectangle' | 'void' | 'count' | 'calibrate';
  onSelectTool: (tool: 'select' | 'line' | 'polygon' | 'rectangle' | 'void' | 'count' | 'calibrate') => void;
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
  feedbackToast: string | null;
  onDismissToast: () => void;
  primaryActionLabel?: string;
  onContinueToBoQ: () => void;
}

export const MeasureWorkspaceStep: React.FC<MeasureWorkspaceStepProps> = ({
  sheets,
  currentSheet,
  activeSheetId,
  onSelectSheet,
  activeRevision,
  onSelectRevision,
  scaleZones,
  measurements,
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
  feedbackToast,
  onDismissToast,
  primaryActionLabel = 'Generate BOQ',
  onContinueToBoQ
}) => {
  const [showMeasurementsPanel, setShowMeasurementsPanel] = useState<boolean>(true);
  const [showMoreToolsMenu, setShowMoreToolsMenu] = useState<boolean>(false);
  const [showRoomsDrawer, setShowRoomsDrawer] = useState<boolean>(false);
  const [showTemplatesModal, setShowTemplatesModal] = useState<boolean>(false);

  const activeScale = (currentSheet.scaleZones || scaleZones)[0];
  const pxPerM = activeScale?.pixelsPerMeter || 40;

  const getPlainQuantity = (item: MeasurementItem): string => {
    const sz = (currentSheet.scaleZones || scaleZones).find(z => z.id === item.scaleZoneId) || activeScale;
    const itemPx = sz?.pixelsPerMeter || pxPerM;
    if (item.tool === 'count') {
      return `${item.points.length} ${item.points.length === 1 ? 'item' : 'items'}`;
    }
    if (item.tool === 'line') {
      return `${formatDim(lineLengthMeters(item.points, itemPx))} m`;
    }
    return `${formatDim(polygonAreaMeters(item.points, itemPx))} m²`;
  };

  const getToolInstruction = (): string => {
    switch (activeTool) {
      case 'line':
        return 'Click along a wall or trench to trace its length. Double-click to finish.';
      case 'polygon':
      case 'rectangle':
        return 'Click each corner of a room, slab, or roof area. Double-click to close the shape.';
      case 'count':
        return 'Click each door, column, or fixture to count it. Double-click when done.';
      case 'void':
        return 'Trace an opening (like stairs or a shaft) inside a room to subtract its area.';
      case 'calibrate':
        return 'Click two points of a known distance on the drawing to recalibrate the scale.';
      default:
        return 'Choose Length, Area, or Count to measure on the drawing. Drag to pan or scroll to zoom.';
    }
  };

  const visibleMeasurements = measurements.filter(m => !m.isVoid && m.tool !== 'void');
  const cutoutCount = measurements.length - visibleMeasurements.length;

  return (
    <div className="h-full flex flex-col bg-[#f8fafc] overflow-hidden relative">
      {/* Clean Single-Row Measurement Toolbar */}
      <div className="bg-white border-b border-slate-200 px-3 sm:px-5 py-2 flex flex-wrap items-center justify-between gap-2 shrink-0 z-20">
        {/* Left: Essential 4 Tools */}
        <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg">
          <button
            type="button"
            onClick={() => onSelectTool('select')}
            className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              activeTool === 'select'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <MousePointer className="w-3.5 h-3.5" />
            <span>Select</span>
          </button>

          <button
            type="button"
            onClick={() => onSelectTool('line')}
            className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              activeTool === 'line'
                ? 'bg-teal-700 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Minus className="w-3.5 h-3.5" />
            <span>Length</span>
          </button>

          <button
            type="button"
            onClick={() => onSelectTool('polygon')}
            className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              activeTool === 'polygon' || activeTool === 'rectangle'
                ? 'bg-teal-700 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Square className="w-3.5 h-3.5" />
            <span>Area</span>
          </button>

          <button
            type="button"
            onClick={() => onSelectTool('count')}
            className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              activeTool === 'count'
                ? 'bg-teal-700 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Crosshair className="w-3.5 h-3.5" />
            <span>Count</span>
          </button>
        </div>

        {/* Center/Right: Drawing switcher (if multiple), More tools (progressive disclosure), List toggle, and Single Primary CTA */}
        <div className="flex items-center gap-2">
          {sheets.length > 1 && (
            <select
              value={activeSheetId}
              onChange={e => onSelectSheet(e.target.value)}
              aria-label="Active drawing sheet"
              className="hidden md:block bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:outline-none focus:border-teal-700 max-w-[190px] truncate cursor-pointer"
            >
              {sheets.map(s => (
                <option key={s.id} value={s.id}>
                  {s.title}
                </option>
              ))}
            </select>
          )}

          {/* Progressive Disclosure: Advanced & Specialized Tools */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowMoreToolsMenu(!showMoreToolsMenu)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                showMoreToolsMenu || activeTool === 'void'
                  ? 'border-teal-700 bg-teal-50 text-teal-800'
                  : 'border-slate-300 bg-white hover:bg-slate-50 text-slate-700'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">More tools</span>
            </button>

            {showMoreToolsMenu && (
              <>
                <div
                  className="fixed inset-0 z-30"
                  onClick={() => setShowMoreToolsMenu(false)}
                />
                <div className="absolute right-0 top-full mt-2 w-64 bg-white border border-slate-200 rounded-xl shadow-lg py-1.5 z-40 text-xs">
                  <div className="px-3 py-1.5 text-[11px] font-medium text-slate-400">
                    Specialized tools
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      onSelectTool('void');
                      setShowMoreToolsMenu(false);
                    }}
                    className="w-full px-3 py-2 text-left hover:bg-slate-50 flex items-center justify-between text-slate-700 cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <Scissors className="w-3.5 h-3.5 text-slate-500" />
                      <span>Cut out opening (deduction)</span>
                    </span>
                    {activeTool === 'void' && <Check className="w-3.5 h-3.5 text-teal-700" />}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setShowTemplatesModal(true);
                      setShowMoreToolsMenu(false);
                    }}
                    className="w-full px-3 py-2 text-left hover:bg-slate-50 flex items-center gap-2 text-slate-700 cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-slate-500" />
                    <span>Construction templates</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setShowRoomsDrawer(true);
                      setShowMoreToolsMenu(false);
                    }}
                    className="w-full px-3 py-2 text-left hover:bg-slate-50 flex items-center gap-2 text-slate-700 cursor-pointer"
                  >
                    <FolderTree className="w-3.5 h-3.5 text-slate-500" />
                    <span>Rooms & repeat multipliers</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onOpenScaleModal();
                      setShowMoreToolsMenu(false);
                    }}
                    className="w-full px-3 py-2 text-left hover:bg-slate-50 flex items-center justify-between text-slate-700 cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <Ruler className="w-3.5 h-3.5 text-slate-500" />
                      <span>Change drawing scale</span>
                    </span>
                    <span className="font-mono text-slate-500">{activeScale?.ratio || '1:100'}</span>
                  </button>

                  <div className="my-1.5 border-t border-slate-100" />
                  <div className="px-3 py-1 text-[11px] font-medium text-slate-400">
                    Drawing helpers
                  </div>

                  <button
                    type="button"
                    onClick={() => onToggleMagnet()}
                    className="w-full px-3 py-2 text-left hover:bg-slate-50 flex items-center justify-between text-slate-700 cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <Magnet className="w-3.5 h-3.5 text-slate-500" />
                      <span>Snap to corners</span>
                    </span>
                    <span className="text-[11px] font-medium text-teal-700">
                      {isMagnetEnabled ? 'On' : 'Off'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onToggleMagnifier()}
                    className="w-full px-3 py-2 text-left hover:bg-slate-50 flex items-center justify-between text-slate-700 cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <Search className="w-3.5 h-3.5 text-slate-500" />
                      <span>Precision magnifier</span>
                    </span>
                    <span className="text-[11px] font-medium text-teal-700">
                      {isMagnifierEnabled ? 'On' : 'Off'}
                    </span>
                  </button>

                  {currentSheet.hasRevisions && (
                    <>
                      <div className="my-1.5 border-t border-slate-100" />
                      <div className="px-3 py-1 text-[11px] font-medium text-slate-400">
                        Drawing revisions
                      </div>
                      <div className="px-3 py-1.5 flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onSelectRevision('RevA')}
                          className={`flex-1 py-1 rounded-md text-xs font-medium cursor-pointer ${
                            activeRevision === 'RevA'
                              ? 'bg-slate-900 text-white'
                              : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                          }`}
                        >
                          Rev A
                        </button>
                        <button
                          type="button"
                          onClick={() => onSelectRevision('RevB')}
                          className={`flex-1 py-1 rounded-md text-xs font-medium cursor-pointer ${
                            activeRevision === 'RevB'
                              ? 'bg-slate-900 text-white'
                              : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                          }`}
                        >
                          Rev B
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          onOpenRevisionSync();
                          setShowMoreToolsMenu(false);
                        }}
                        className="w-full px-3 py-2 text-left hover:bg-slate-50 flex items-center gap-2 text-slate-700 cursor-pointer"
                      >
                        <GitCompare className="w-3.5 h-3.5 text-slate-500" />
                        <span>Compare revisions side by side</span>
                      </button>
                    </>
                  )}
                </div>
              </>
            )}
          </div>

          {/* Toggle Measurements List */}
          <button
            type="button"
            onClick={() => setShowMeasurementsPanel(!showMeasurementsPanel)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              showMeasurementsPanel
                ? 'border-slate-300 bg-slate-100 text-slate-900'
                : 'border-slate-300 bg-white hover:bg-slate-50 text-slate-700'
            }`}
          >
            <List className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Items</span>
            <span className="font-mono tabular-nums">({visibleMeasurements.length})</span>
          </button>

          {/* Single Primary CTA */}
          <button
            type="button"
            onClick={onContinueToBoQ}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <span>{primaryActionLabel}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Subtle Contextual Guidance Line */}
      <div className="bg-slate-50 border-b border-slate-200 px-4 py-1.5 flex items-center justify-between gap-4 text-xs text-slate-600 shrink-0">
        <span className="truncate">{getToolInstruction()}</span>
        <span className="hidden md:inline text-slate-500 font-mono tabular-nums shrink-0">
          {currentSheet.title} · Scale {activeScale?.ratio || '1:100'}
        </span>
      </div>

      {/* Main Split: Drawing Canvas + Optional Clean Side Panel */}
      <div className="flex-1 flex overflow-hidden relative">
        {/* Drawing Canvas */}
        <div className="flex-1 relative overflow-hidden bg-slate-100">
          <BlueprintCanvas
            sheet={currentSheet}
            activeRevision={activeRevision}
            scaleZones={currentSheet.scaleZones || scaleZones}
            measurements={measurements}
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
            simplifiedHud={true}
          />

          {/* Clean Feedback Toast */}
          {feedbackToast && (
            <div className="absolute top-3 left-1/2 -translate-x-1/2 z-40 bg-slate-900 text-white px-4 py-2 rounded-lg shadow-lg flex items-center gap-3 text-xs max-w-[92vw]">
              <Check className="w-3.5 h-3.5 text-teal-400 shrink-0" />
              <span className="truncate">{feedbackToast}</span>
              <button
                type="button"
                onClick={onDismissToast}
                className="text-slate-400 hover:text-white cursor-pointer"
                aria-label="Dismiss message"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Clean Docked Measurements List (Desktop right column / Mobile overlay) */}
        {showMeasurementsPanel && (
          <aside className="w-full sm:w-80 bg-white border-l border-slate-200 flex flex-col fixed inset-y-0 right-0 z-30 sm:static sm:z-auto shadow-xl sm:shadow-none">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Measurements</h2>
                <p className="text-xs text-slate-500 tabular-nums">
                  {visibleMeasurements.length} measured
                  {cutoutCount > 0 ? ` · ${cutoutCount} cutout${cutoutCount > 1 ? 's' : ''}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowMeasurementsPanel(false)}
                aria-label="Close measurements list"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
              {measurements.length === 0 ? (
                <div className="p-6 text-center space-y-3">
                  <p className="text-sm font-medium text-slate-900">No measurements yet</p>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    Select <strong>Area</strong> to trace a room or <strong>Length</strong> to
                    measure a wall on the drawing.
                  </p>
                  <div className="pt-1 flex justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onSelectTool('polygon');
                        if (window.innerWidth < 640) setShowMeasurementsPanel(false);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium cursor-pointer"
                    >
                      Measure an area
                    </button>
                  </div>
                </div>
              ) : (
                measurements.map(item => {
                  const folder = folders.find(f => f.id === item.folderId);
                  const isSelected = selectedMeasurementId === item.id;
                  const qty = getPlainQuantity(item);

                  return (
                    <div
                      key={item.id}
                      onClick={() => onSelectMeasurement(item.id)}
                      className={`px-4 py-3 transition-colors cursor-pointer ${
                        isSelected ? 'bg-teal-50/70' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span
                              className="w-2.5 h-2.5 rounded-xs shrink-0"
                              style={{ backgroundColor: item.color }}
                            />
                            <span className="text-sm font-medium text-slate-900 truncate">
                              {item.name}
                            </span>
                          </div>
                          <div className="text-xs text-slate-500 mt-0.5 pl-4.5 flex items-center gap-1.5">
                            <span className="truncate">{folder?.name || 'General'}</span>
                            {item.isVoid && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-rose-600">Cutout</span>
                              </>
                            )}
                          </div>
                        </div>

                        <span className="text-xs font-mono font-semibold text-slate-800 tabular-nums shrink-0">
                          {qty}
                        </span>
                      </div>

                      <div className="flex items-center justify-end gap-1 mt-2">
                        <button
                          type="button"
                          onClick={e => {
                            e.stopPropagation();
                            onEditMeasurement(item);
                          }}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded text-xs text-slate-600 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                        >
                          <Edit3 className="w-3 h-3" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={e => {
                            e.stopPropagation();
                            onDeleteMeasurement(item.id);
                          }}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded text-xs text-slate-500 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Remove</span>
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </aside>
        )}

        {/* Progressive Disclosure Drawer: Rooms & Repeat Multipliers */}
        {showRoomsDrawer && (
          <div className="fixed inset-0 z-40 flex justify-end bg-slate-900/30 backdrop-blur-[1px]">
            <div className="w-full sm:w-80 bg-white h-full shadow-2xl flex flex-col">
              <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">Rooms & repeat multipliers</h2>
                  <p className="text-xs text-slate-500">Group items or multiply typical rooms</p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowRoomsDrawer(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto">
                <FolderManager
                  folders={folders}
                  measurements={measurements}
                  scaleZones={currentSheet.scaleZones || scaleZones}
                  activeFolderId={activeFolderId}
                  onSelectFolder={onSelectFolder}
                  onAddFolder={onAddFolder}
                  onUpdateFolderMultiplier={onUpdateFolderMultiplier}
                  onDeleteFolder={onDeleteFolder}
                  onQuickRecipeSelect={recipe => {
                    onQuickRecipeSelect(recipe);
                    setShowRoomsDrawer(false);
                  }}
                  activeRecipeType={activeRecipeType}
                  onTriggerCalibration={() => {
                    onSelectTool('calibrate');
                    setShowRoomsDrawer(false);
                  }}
                  onOpenScaleModal={() => {
                    setShowRoomsDrawer(false);
                    onOpenScaleModal();
                  }}
                />
              </div>
            </div>
          </div>
        )}

        {/* Progressive Disclosure Modal: Construction Templates */}
        {showTemplatesModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
            <div className="bg-white border border-slate-200 rounded-xl shadow-xl max-w-lg w-full max-h-[85vh] flex flex-col overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">Construction templates</h2>
                  <p className="text-xs text-slate-500">
                    Pick a common element to pre-fill standard dimensions before tracing
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowTemplatesModal(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
                {QUICK_TRADE_PRESETS.map(preset => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      onApplyPreset(preset);
                      onSelectTool(preset.tool);
                      setShowTemplatesModal(false);
                    }}
                    className="w-full px-5 py-3.5 text-left hover:bg-slate-50 transition-colors flex items-center justify-between gap-4 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-slate-900">{preset.name}</div>
                      <div className="text-xs text-slate-500 mt-0.5">{preset.description}</div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-xs font-mono font-medium text-slate-800 tabular-nums">
                        {selectedCurrency.symbol}
                        {preset.defaultRate.toLocaleString()} / {preset.unit}
                      </div>
                      <div className="text-[11px] text-teal-700 mt-0.5">Use template</div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
