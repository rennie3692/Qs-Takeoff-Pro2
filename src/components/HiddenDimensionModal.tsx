import React, { useState } from 'react';
import {
  MeasurementItem,
  RecipeType,
  WallRecipeConfig,
  TrenchRecipeConfig,
  RoofRecipeConfig,
  CeilingRecipeConfig,
  FloorRecipeConfig,
  CountRecipeConfig,
  FolderNode,
  ScaleZone,
  EdgeTag
} from '../types/takeoff';
import {
  lineLengthMeters,
  polygonAreaMeters,
  polygonPerimeterMeters,
  getRoofPitchFactor,
  formatDim
} from '../utils/geometry';
import { ChevronDown, ChevronUp, X } from 'lucide-react';

interface HiddenDimensionModalProps {
  isOpen: boolean;
  measurement: MeasurementItem | null;
  folders: FolderNode[];
  scaleZones: ScaleZone[];
  onSave: (updatedMeasurement: MeasurementItem) => void;
  onCancel: () => void;
}

const ELEMENT_TYPES: { id: RecipeType; label: string; hint: string }[] = [
  { id: 'wall', label: 'Wall', hint: 'Height & thickness' },
  { id: 'floor', label: 'Floor or slab', hint: 'Area, skirting & slab' },
  { id: 'ceiling', label: 'Ceiling', hint: 'Area & perimeter drop' },
  { id: 'roof', label: 'Roof', hint: 'Sloped area by pitch' },
  { id: 'trench', label: 'Foundation trench', hint: 'Width & excavation depth' },
  { id: 'count', label: 'Door or fixture', hint: 'Counted item' }
];

export const HiddenDimensionModal: React.FC<HiddenDimensionModalProps> = ({
  isOpen,
  measurement,
  folders,
  scaleZones,
  onSave,
  onCancel
}) => {
  if (!isOpen || !measurement) return null;

  const [name, setName] = useState(measurement.name);
  const [folderId, setFolderId] = useState(measurement.folderId);
  const [recipeType, setRecipeType] = useState<RecipeType>(measurement.recipeType);
  const [isUnlinked, setIsUnlinked] = useState(measurement.isUnlinkedMultiplier);
  const [edgeTags] = useState<Record<number, EdgeTag>>(measurement.edgeTags || {});
  const [showAdvanced, setShowAdvanced] = useState(false);

  const [wallConfig, setWallConfig] = useState<WallRecipeConfig>(() => ({
    height: 2.8,
    thickness: 0.23,
    outputLinear: true,
    outputArea: true,
    outputVolume: true,
    outputFormwork: false,
    ...((measurement.recipeType === 'wall' ? measurement.recipeConfig : {}) as Partial<WallRecipeConfig>)
  }));

  const [trenchConfig, setTrenchConfig] = useState<TrenchRecipeConfig>(() => ({
    centerLineWidth: 0.6,
    depth: 0.85,
    outputCenterline: true,
    outputVolume: true,
    outputBeddingArea: true,
    outputShoring: true,
    ...((measurement.recipeType === 'trench' ? measurement.recipeConfig : {}) as Partial<TrenchRecipeConfig>)
  }));

  const [roofConfig, setRoofConfig] = useState<RoofRecipeConfig>(() => ({
    pitchDegrees: 30,
    outputPlanArea: true,
    outputSlopedArea: true,
    outputRidge: true,
    outputValley: true,
    outputEave: true,
    outputHip: true,
    outputRake: true,
    ...((measurement.recipeType === 'roof' ? measurement.recipeConfig : {}) as Partial<RoofRecipeConfig>)
  }));

  const [ceilingConfig, setCeilingConfig] = useState<CeilingRecipeConfig>(() => ({
    bulkheadDrop: 0.35,
    outputCeilingArea: true,
    outputBulkheadTotal: true,
    outputCornice: true,
    ...((measurement.recipeType === 'ceiling' ? measurement.recipeConfig : {}) as Partial<CeilingRecipeConfig>)
  }));

  const [floorConfig, setFloorConfig] = useState<FloorRecipeConfig>(() => ({
    thickness: 0.15,
    outputNetArea: true,
    outputPerimeter: true,
    outputSkirting: true,
    autoDeductDoors: true,
    defaultDoorWidth: 0.9,
    outputSlabVolume: true,
    ...((measurement.recipeType === 'floor' ? measurement.recipeConfig : {}) as Partial<FloorRecipeConfig>)
  }));

  const [countConfig, setCountConfig] = useState<CountRecipeConfig>(() => ({
    itemType: 'Door (900mm)',
    width: 0.9,
    unitRate: 250,
    ...((measurement.recipeType === 'count' ? measurement.recipeConfig : {}) as Partial<CountRecipeConfig>)
  }));

  const sz = scaleZones.find(z => z.id === measurement.scaleZoneId) || scaleZones[0];
  const pxPerM = sz ? sz.pixelsPerMeter : 40;

  const measuredLength = lineLengthMeters(measurement.points, pxPerM);
  const measuredArea = polygonAreaMeters(measurement.points, pxPerM);
  const measuredPerimeter = polygonPerimeterMeters(measurement.points, pxPerM);

  const currentFolder = folders.find(f => f.id === folderId);
  const folderMultiplier = currentFolder ? currentFolder.multiplier : 1;

  const handleSave = () => {
    let finalConfig: Record<string, unknown> = {};
    if (recipeType === 'wall') finalConfig = { ...wallConfig };
    else if (recipeType === 'trench') finalConfig = { ...trenchConfig };
    else if (recipeType === 'roof') finalConfig = { ...roofConfig };
    else if (recipeType === 'ceiling') finalConfig = { ...ceilingConfig };
    else if (recipeType === 'floor') finalConfig = { ...floorConfig };
    else if (recipeType === 'count') finalConfig = { ...countConfig };

    onSave({
      ...measurement,
      name: name.trim() || 'Measured Item',
      folderId,
      recipeType,
      recipeConfig: finalConfig,
      isUnlinkedMultiplier: isUnlinked,
      edgeTags,
      hiddenDimensionsPrompted: true
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4">
      <div className="bg-white border border-slate-200 rounded-xl shadow-2xl w-full max-w-lg overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Measurement details</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Measured on drawing:{' '}
              <span className="font-mono font-medium text-slate-800 tabular-nums">
                {measurement.tool === 'line'
                  ? `${formatDim(measuredLength)} m length`
                  : measurement.tool === 'count'
                  ? `${measurement.points.length} ${measurement.points.length === 1 ? 'item' : 'items'}`
                  : `${formatDim(measuredArea)} m² area (${formatDim(measuredPerimeter)} m perimeter)`}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-5 flex-1 text-sm">
          {/* Name & Room */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700">Item name</label>
              <input
                type="text"
                value={name}
                onChange={e => setName(e.target.value)}
                placeholder="e.g. Living Room Floor"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-teal-700"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700">Room or section</label>
              <select
                value={folderId}
                onChange={e => setFolderId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-teal-700"
              >
                {folders.map(f => (
                  <option key={f.id} value={f.id}>
                    {f.type === 'subfolder' ? `↳ ${f.name}` : f.name}
                    {f.multiplier > 1 ? ` (×${f.multiplier})` : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Element Type */}
          <div className="space-y-2">
            <label className="block text-xs font-medium text-slate-700">What are you measuring?</label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {ELEMENT_TYPES.map(item => {
                const isSelected = recipeType === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setRecipeType(item.id)}
                    className={`p-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-teal-700 bg-teal-50/60 text-slate-900'
                        : 'border-slate-200 bg-white hover:border-slate-300 text-slate-700'
                    }`}
                  >
                    <div className="text-xs font-semibold">{item.label}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">{item.hint}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Primary Dimension Inputs (Clean & Focused per Type) */}
          {recipeType === 'wall' && (
            <div className="grid grid-cols-2 gap-4 pt-2 border-t border-slate-100">
              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700">Wall height (m)</label>
                <input
                  type="number"
                  step="0.05"
                  value={wallConfig.height}
                  onChange={e => setWallConfig({ ...wallConfig, height: parseFloat(e.target.value) || 0 })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums focus:outline-none focus:border-teal-700"
                />
                <span className="text-[11px] text-slate-500">
                  Area: {formatDim(measuredLength * wallConfig.height)} m²
                </span>
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700">Wall thickness (m)</label>
                <input
                  type="number"
                  step="0.01"
                  value={wallConfig.thickness}
                  onChange={e => setWallConfig({ ...wallConfig, thickness: parseFloat(e.target.value) || 0 })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums focus:outline-none focus:border-teal-700"
                />
                <span className="text-[11px] text-slate-500">
                  Volume: {formatDim(measuredLength * wallConfig.height * wallConfig.thickness)} m³
                </span>
              </div>
            </div>
          )}

          {recipeType === 'floor' && (
            <div className="grid grid-cols-2 gap-4 pt-2 border-t border-slate-100">
              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700">Slab thickness (m)</label>
                <input
                  type="number"
                  step="0.01"
                  value={floorConfig.thickness}
                  onChange={e => setFloorConfig({ ...floorConfig, thickness: parseFloat(e.target.value) || 0 })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums focus:outline-none focus:border-teal-700"
                />
                <span className="text-[11px] text-slate-500">e.g. 0.15 m for 150 mm slab</span>
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700">Standard door width (m)</label>
                <input
                  type="number"
                  step="0.05"
                  value={floorConfig.defaultDoorWidth}
                  onChange={e =>
                    setFloorConfig({ ...floorConfig, defaultDoorWidth: parseFloat(e.target.value) || 0 })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums focus:outline-none focus:border-teal-700"
                />
                <span className="text-[11px] text-slate-500">Subtracted from skirting length</span>
              </div>
            </div>
          )}

          {recipeType === 'trench' && (
            <div className="grid grid-cols-2 gap-4 pt-2 border-t border-slate-100">
              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700">Trench width (m)</label>
                <input
                  type="number"
                  step="0.05"
                  value={trenchConfig.centerLineWidth}
                  onChange={e =>
                    setTrenchConfig({ ...trenchConfig, centerLineWidth: parseFloat(e.target.value) || 0 })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums focus:outline-none focus:border-teal-700"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700">Trench depth (m)</label>
                <input
                  type="number"
                  step="0.05"
                  value={trenchConfig.depth}
                  onChange={e => setTrenchConfig({ ...trenchConfig, depth: parseFloat(e.target.value) || 0 })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums focus:outline-none focus:border-teal-700"
                />
              </div>
            </div>
          )}

          {recipeType === 'roof' && (
            <div className="grid grid-cols-2 gap-4 pt-2 border-t border-slate-100 items-end">
              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700">Roof pitch (degrees)</label>
                <input
                  type="number"
                  step="1"
                  min="0"
                  max="85"
                  value={roofConfig.pitchDegrees}
                  onChange={e =>
                    setRoofConfig({ ...roofConfig, pitchDegrees: parseFloat(e.target.value) || 0 })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums focus:outline-none focus:border-teal-700"
                />
              </div>
              <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs">
                <div className="text-slate-500">True sloped area</div>
                <div className="font-mono font-semibold text-slate-900 tabular-nums mt-0.5">
                  {formatDim(measuredArea * getRoofPitchFactor(roofConfig.pitchDegrees).factor)} m²
                </div>
              </div>
            </div>
          )}

          {recipeType === 'ceiling' && (
            <div className="pt-2 border-t border-slate-100 space-y-1">
              <label className="block text-xs font-medium text-slate-700">
                Vertical drop / bulkhead height (m)
              </label>
              <input
                type="number"
                step="0.05"
                value={ceilingConfig.bulkheadDrop}
                onChange={e =>
                  setCeilingConfig({ ...ceilingConfig, bulkheadDrop: parseFloat(e.target.value) || 0 })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums focus:outline-none focus:border-teal-700"
              />
              <span className="text-[11px] text-slate-500">Set to 0 for a flat ceiling without drops.</span>
            </div>
          )}

          {recipeType === 'count' && (
            <div className="grid grid-cols-2 gap-4 pt-2 border-t border-slate-100">
              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700">Fixture or item label</label>
                <input
                  type="text"
                  value={countConfig.itemType}
                  onChange={e => setCountConfig({ ...countConfig, itemType: e.target.value })}
                  placeholder="e.g. Door (900mm)"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:border-teal-700"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700">Opening width (m)</label>
                <input
                  type="number"
                  step="0.05"
                  value={countConfig.width || 0.9}
                  onChange={e =>
                    setCountConfig({ ...countConfig, width: parseFloat(e.target.value) || 0.9 })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums focus:outline-none focus:border-teal-700"
                />
              </div>
            </div>
          )}

          {/* Progressive Disclosure: Advanced Output & Multiplier Options */}
          <div className="pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setShowAdvanced(!showAdvanced)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              {showAdvanced ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              <span>Advanced calculation options</span>
            </button>

            {showAdvanced && (
              <div className="mt-3 p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3 text-xs">
                {recipeType === 'wall' && (
                  <div className="space-y-2">
                    <div className="font-medium text-slate-700">Include in Bill of Quantities:</div>
                    <label className="flex items-center gap-2 cursor-pointer text-slate-700">
                      <input
                        type="checkbox"
                        checked={wallConfig.outputLinear}
                        onChange={e => setWallConfig({ ...wallConfig, outputLinear: e.target.checked })}
                      />
                      <span>Linear length ({formatDim(measuredLength)} m)</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer text-slate-700">
                      <input
                        type="checkbox"
                        checked={wallConfig.outputArea}
                        onChange={e => setWallConfig({ ...wallConfig, outputArea: e.target.checked })}
                      />
                      <span>Wall face area ({formatDim(measuredLength * wallConfig.height)} m²)</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer text-slate-700">
                      <input
                        type="checkbox"
                        checked={wallConfig.outputVolume}
                        onChange={e => setWallConfig({ ...wallConfig, outputVolume: e.target.checked })}
                      />
                      <span>Wall volume ({formatDim(measuredLength * wallConfig.height * wallConfig.thickness)} m³)</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer text-slate-700">
                      <input
                        type="checkbox"
                        checked={wallConfig.outputFormwork}
                        onChange={e => setWallConfig({ ...wallConfig, outputFormwork: e.target.checked })}
                      />
                      <span>Wall formwork — both faces ({formatDim(2 * measuredLength * wallConfig.height)} m²)</span>
                    </label>
                  </div>
                )}

                {recipeType === 'floor' && (
                  <div className="space-y-2">
                    <div className="font-medium text-slate-700">Include in Bill of Quantities:</div>
                    <label className="flex items-center gap-2 cursor-pointer text-slate-700">
                      <input
                        type="checkbox"
                        checked={floorConfig.outputNetArea}
                        onChange={e => setFloorConfig({ ...floorConfig, outputNetArea: e.target.checked })}
                      />
                      <span>Floor finish area (subtracts internal openings automatically)</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer text-slate-700">
                      <input
                        type="checkbox"
                        checked={floorConfig.outputSkirting}
                        onChange={e => setFloorConfig({ ...floorConfig, outputSkirting: e.target.checked })}
                      />
                      <span>Perimeter skirting (subtracts counted door widths)</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer text-slate-700">
                      <input
                        type="checkbox"
                        checked={floorConfig.outputSlabVolume}
                        onChange={e => setFloorConfig({ ...floorConfig, outputSlabVolume: e.target.checked })}
                      />
                      <span>Concrete slab volume</span>
                    </label>
                  </div>
                )}

                {recipeType === 'trench' && (
                  <div className="space-y-2">
                    <div className="font-medium text-slate-700">Include in Bill of Quantities:</div>
                    <label className="flex items-center gap-2 cursor-pointer text-slate-700">
                      <input
                        type="checkbox"
                        checked={trenchConfig.outputVolume}
                        onChange={e => setTrenchConfig({ ...trenchConfig, outputVolume: e.target.checked })}
                      />
                      <span>Excavation volume (m³)</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer text-slate-700">
                      <input
                        type="checkbox"
                        checked={trenchConfig.outputBeddingArea}
                        onChange={e => setTrenchConfig({ ...trenchConfig, outputBeddingArea: e.target.checked })}
                      />
                      <span>Trench bottom bedding area (m²)</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer text-slate-700">
                      <input
                        type="checkbox"
                        checked={trenchConfig.outputShoring}
                        onChange={e => setTrenchConfig({ ...trenchConfig, outputShoring: e.target.checked })}
                      />
                      <span>Trench side support / shoring (m²)</span>
                    </label>
                  </div>
                )}

                {recipeType === 'ceiling' && (
                  <div className="space-y-2">
                    <div className="font-medium text-slate-700">Include in Bill of Quantities:</div>
                    <label className="flex items-center gap-2 cursor-pointer text-slate-700">
                      <input
                        type="checkbox"
                        checked={ceilingConfig.outputBulkheadTotal}
                        onChange={e => setCeilingConfig({ ...ceilingConfig, outputBulkheadTotal: e.target.checked })}
                      />
                      <span>Total ceiling area including drops</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer text-slate-700">
                      <input
                        type="checkbox"
                        checked={ceilingConfig.outputCornice}
                        onChange={e => setCeilingConfig({ ...ceilingConfig, outputCornice: e.target.checked })}
                      />
                      <span>Perimeter cornice length</span>
                    </label>
                  </div>
                )}

                {recipeType === 'roof' && (
                  <div className="space-y-2">
                    <div className="font-medium text-slate-700">Include in Bill of Quantities:</div>
                    <label className="flex items-center gap-2 cursor-pointer text-slate-700">
                      <input
                        type="checkbox"
                        checked={roofConfig.outputSlopedArea}
                        onChange={e => setRoofConfig({ ...roofConfig, outputSlopedArea: e.target.checked })}
                      />
                      <span>True sloped roof area</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer text-slate-700">
                      <input
                        type="checkbox"
                        checked={roofConfig.outputRidge}
                        onChange={e => setRoofConfig({ ...roofConfig, outputRidge: e.target.checked })}
                      />
                      <span>Ridge capping from tagged edges</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer text-slate-700">
                      <input
                        type="checkbox"
                        checked={roofConfig.outputEave}
                        onChange={e => setRoofConfig({ ...roofConfig, outputEave: e.target.checked })}
                      />
                      <span>Eaves gutters & fascias from tagged edges</span>
                    </label>
                  </div>
                )}

                {folderMultiplier > 1 && (
                  <div className="pt-2.5 border-t border-slate-200 flex items-center justify-between gap-3">
                    <div>
                      <div className="font-medium text-slate-800">Repeat multiplier</div>
                      <div className="text-slate-500">
                        This section repeats ×{folderMultiplier}. Turn off if this item occurs only once.
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsUnlinked(!isUnlinked)}
                      className={`px-2.5 py-1 rounded-lg border text-xs font-medium shrink-0 cursor-pointer ${
                        isUnlinked
                          ? 'border-slate-300 bg-white text-slate-700'
                          : 'border-teal-700 bg-teal-50 text-teal-800'
                      }`}
                    >
                      {isUnlinked ? 'Single (×1)' : `Repeat (×${folderMultiplier})`}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50/70 flex items-center justify-between">
          <button
            type="button"
            onClick={onCancel}
            className="text-sm font-medium text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="px-5 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold transition-colors cursor-pointer"
          >
            Save measurement
          </button>
        </div>
      </div>
    </div>
  );
};
