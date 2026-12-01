import React, { useState, useMemo } from 'react';
import { CalculatedRow, MeasurementItem, FolderNode } from '../types/takeoff';
import { formatDim } from '../utils/geometry';
import { CurrencyConfig, SUPPORTED_CURRENCIES } from '../utils/currency';
import {
  Search,
  Trash2,
  Edit3,
  Unlink,
  Link,
  ChevronDown,
  ChevronUp,
  Eye,
  ArrowLeft,
  ArrowRight,
  Crosshair,
  SlidersHorizontal
} from 'lucide-react';

interface MeasurementSheetProps {
  rows: CalculatedRow[];
  measurements: MeasurementItem[];
  folders: FolderNode[];
  selectedMeasurementId: string | null;
  onSelectMeasurement: (id: string | null) => void;
  onEditMeasurement: (measurementId: string) => void;
  onDeleteMeasurement: (measurementId: string) => void;
  onToggleUnlink: (measurementId: string) => void;
  onBackToPlan?: () => void;
  onViewOnPlan?: (measurementId: string) => void;
  onContinueToExport?: () => void;
  currencySymbol?: string;
  currencyCode?: string;
  onCurrencyChange?: (curr: CurrencyConfig) => void;
}

export const MeasurementSheet: React.FC<MeasurementSheetProps> = ({
  rows,
  selectedMeasurementId,
  onSelectMeasurement,
  onEditMeasurement,
  onDeleteMeasurement,
  onToggleUnlink,
  onBackToPlan,
  onViewOnPlan,
  onContinueToExport,
  currencySymbol = '$',
  currencyCode = 'USD',
  onCurrencyChange
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedTrade, setSelectedTrade] = useState<string>('all');
  const [sortField, setSortField] = useState<keyof CalculatedRow>('trade');
  const [sortAsc, setSortAsc] = useState(true);
  const [showDetailedBreakdown, setShowDetailedBreakdown] = useState(false);
  const [formulaModalRow, setFormulaModalRow] = useState<CalculatedRow | null>(null);

  const filteredRows = useMemo(() => {
    return rows
      .filter(row => {
        const q = searchTerm.toLowerCase();
        const matchesSearch =
          row.itemName.toLowerCase().includes(q) ||
          row.folderName.toLowerCase().includes(q) ||
          row.formula.toLowerCase().includes(q) ||
          row.trade.toLowerCase().includes(q);
        const matchesTrade = selectedTrade === 'all' || row.trade === selectedTrade;
        return matchesSearch && matchesTrade;
      })
      .sort((a, b) => {
        const valA = a[sortField];
        const valB = b[sortField];
        if (typeof valA === 'string') {
          return sortAsc
            ? valA.localeCompare(String(valB || ''))
            : String(valB || '').localeCompare(valA);
        }
        return sortAsc
          ? (Number(valA) || 0) - (Number(valB) || 0)
          : (Number(valB) || 0) - (Number(valA) || 0);
      });
  }, [rows, searchTerm, selectedTrade, sortField, sortAsc]);

  const trades = useMemo(() => {
    const set = new Set<string>();
    rows.forEach(r => set.add(r.trade));
    return Array.from(set);
  }, [rows]);

  const totals = useMemo(() => {
    let totalConcreteVol = 0;
    let totalWallArea = 0;
    let totalEstimatedCost = 0;

    rows.forEach(r => {
      totalEstimatedCost += r.totalCost || 0;
      if (r.unit === 'm³') totalConcreteVol += r.factoredTotal;
      if (r.unit === 'm²' && r.trade.includes('Walls')) totalWallArea += r.factoredTotal;
    });

    return {
      concreteVol: totalConcreteVol,
      wallArea: totalWallArea,
      estimatedCost: totalEstimatedCost
    };
  }, [rows]);

  const handleSort = (field: keyof CalculatedRow) => {
    if (sortField === field) {
      setSortAsc(!sortAsc);
    } else {
      setSortField(field);
      setSortAsc(true);
    }
  };

  return (
    <div className="w-full h-full flex flex-col bg-[#f8fafc] text-slate-900 overflow-hidden">
      {/* Clean Page Header & Total Summary */}
      <div className="bg-white border-b border-slate-200 px-4 sm:px-6 py-4 sm:py-5 shrink-0">
        <div className="max-w-6xl mx-auto flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-medium text-teal-700">Step 5 of 6</p>
            <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900">
              Bill of Quantities
            </h1>
            <p className="text-xs sm:text-sm text-slate-600">
              Review your calculated quantities and estimated costs. Click any item to edit its
              dimensions or view it on the drawing.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-6 pt-1 md:pt-0">
            <div className="flex items-center gap-5 text-xs text-slate-600 border-r border-slate-200 pr-5">
              <div>
                <div className="text-slate-500">Line items</div>
                <div className="font-mono font-semibold text-slate-900 text-sm tabular-nums mt-0.5">
                  {rows.length}
                </div>
              </div>
              {totals.wallArea > 0 && (
                <div className="hidden sm:block">
                  <div className="text-slate-500">Wall area</div>
                  <div className="font-mono font-semibold text-slate-900 text-sm tabular-nums mt-0.5">
                    {formatDim(totals.wallArea)} m²
                  </div>
                </div>
              )}
              {totals.concreteVol > 0 && (
                <div className="hidden sm:block">
                  <div className="text-slate-500">Concrete & excavation</div>
                  <div className="font-mono font-semibold text-slate-900 text-sm tabular-nums mt-0.5">
                    {formatDim(totals.concreteVol)} m³
                  </div>
                </div>
              )}
            </div>

            <div>
              <div className="text-xs text-slate-500">Estimated total ({currencyCode})</div>
              <div className="text-xl sm:text-2xl font-mono font-semibold text-slate-900 tabular-nums">
                {currencySymbol}
                {formatDim(totals.estimatedCost, 2)}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Filter & Progressive Disclosure Toolbar */}
      <div className="bg-slate-50/80 border-b border-slate-200 px-4 sm:px-6 py-2.5 shrink-0">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search items..."
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                className="bg-white border border-slate-300 rounded-lg pl-8 pr-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-teal-700 w-44 sm:w-56"
              />
            </div>

            <select
              value={selectedTrade}
              onChange={e => setSelectedTrade(e.target.value)}
              aria-label="Filter by trade"
              className="bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-800 focus:outline-none focus:border-teal-700 cursor-pointer"
            >
              <option value="all">All sections ({rows.length})</option>
              {trades.map(t => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>

            {onCurrencyChange && (
              <select
                value={currencyCode}
                onChange={e => {
                  const found = SUPPORTED_CURRENCIES.find(c => c.code === e.target.value);
                  if (found) onCurrencyChange(found);
                }}
                aria-label="Currency"
                className="bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-800 focus:outline-none focus:border-teal-700 cursor-pointer"
              >
                {SUPPORTED_CURRENCIES.map(c => (
                  <option key={c.code} value={c.code}>
                    {c.code} ({c.symbol})
                  </option>
                ))}
              </select>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowDetailedBreakdown(!showDetailedBreakdown)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              showDetailedBreakdown
                ? 'border-teal-700 bg-teal-50 text-teal-800'
                : 'border-slate-300 bg-white hover:bg-slate-50 text-slate-700'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>
              {showDetailedBreakdown ? 'Hide calculation workings' : 'Show detailed breakdown'}
            </span>
          </button>
        </div>
      </div>

      {/* Main BOQ Table Area */}
      <div className="flex-1 overflow-auto px-4 sm:px-6 py-5">
        <div className="max-w-6xl mx-auto">
          {rows.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-4">
              <h2 className="text-base font-semibold text-slate-900">No items measured yet</h2>
              <p className="text-sm text-slate-500 max-w-md mx-auto">
                Return to your drawing to trace walls, rooms, or count fixtures. Your Bill of
                Quantities will appear here automatically.
              </p>
              {onBackToPlan && (
                <button
                  type="button"
                  onClick={onBackToPlan}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Go to drawing canvas</span>
                </button>
              )}
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-medium">
                    <tr>
                      <th className="py-3 px-4 w-10 text-center">#</th>
                      <th
                        onClick={() => handleSort('itemName')}
                        className="py-3 px-4 cursor-pointer hover:text-slate-900 whitespace-nowrap"
                      >
                        <span className="inline-flex items-center gap-1">
                          Item description
                          {sortField === 'itemName' &&
                            (sortAsc ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />)}
                        </span>
                      </th>
                      <th
                        onClick={() => handleSort('folderName')}
                        className="py-3 px-4 cursor-pointer hover:text-slate-900 whitespace-nowrap"
                      >
                        <span className="inline-flex items-center gap-1">
                          Location
                          {sortField === 'folderName' &&
                            (sortAsc ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />)}
                        </span>
                      </th>

                      {showDetailedBreakdown && (
                        <>
                          <th className="py-3 px-3 text-right whitespace-nowrap">Measured</th>
                          <th className="py-3 px-3 text-right whitespace-nowrap">Deductions</th>
                          <th className="py-3 px-3 min-w-[200px] whitespace-nowrap">Calculation</th>
                          <th className="py-3 px-3 text-center whitespace-nowrap">Repeat</th>
                        </>
                      )}

                      <th
                        onClick={() => handleSort('factoredTotal')}
                        className="py-3 px-4 text-right cursor-pointer hover:text-slate-900 whitespace-nowrap"
                      >
                        <span className="inline-flex items-center justify-end gap-1">
                          Quantity
                          {sortField === 'factoredTotal' &&
                            (sortAsc ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />)}
                        </span>
                      </th>
                      <th className="py-3 px-2 text-center w-14 whitespace-nowrap">Unit</th>
                      <th className="py-3 px-4 text-right whitespace-nowrap">
                        Rate ({currencySymbol})
                      </th>
                      <th
                        onClick={() => handleSort('totalCost')}
                        className="py-3 px-4 text-right cursor-pointer hover:text-slate-900 whitespace-nowrap"
                      >
                        <span className="inline-flex items-center justify-end gap-1">
                          Estimated cost
                          {sortField === 'totalCost' &&
                            (sortAsc ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />)}
                        </span>
                      </th>
                      <th className="py-3 px-3 text-right whitespace-nowrap">Actions</th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-100">
                    {filteredRows.map((row, idx) => {
                      const isSelected = row.measurementId === selectedMeasurementId;
                      return (
                        <tr
                          key={row.id}
                          onClick={() => onSelectMeasurement(row.measurementId)}
                          className={`transition-colors cursor-pointer ${
                            isSelected ? 'bg-teal-50/60' : 'hover:bg-slate-50/80'
                          }`}
                        >
                          <td className="py-3 px-4 text-center text-slate-400 tabular-nums">
                            {idx + 1}
                          </td>

                          <td className="py-3 px-4">
                            <div className="font-medium text-slate-900">{row.itemName}</div>
                            <div className="text-[11px] text-slate-500 mt-0.5">{row.trade}</div>
                          </td>

                          <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                            {row.folderName}
                            {!showDetailedBreakdown && row.folderMultiplier > 1 && !row.isUnlinked && (
                              <span className="text-slate-400 ml-1 tabular-nums">
                                (×{row.folderMultiplier})
                              </span>
                            )}
                          </td>

                          {showDetailedBreakdown && (
                            <>
                              <td className="py-3 px-3 text-right font-mono text-slate-600 tabular-nums">
                                {formatDim(row.grossQty)}
                              </td>
                              <td className="py-3 px-3 text-right font-mono tabular-nums">
                                {row.deductions > 0 ? (
                                  <span className="text-rose-600" title={row.deductionNotes}>
                                    -{formatDim(row.deductions)}
                                  </span>
                                ) : (
                                  <span className="text-slate-300">—</span>
                                )}
                              </td>
                              <td className="py-3 px-3 font-mono text-[11px] text-slate-600">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="truncate max-w-[240px]" title={row.formula}>
                                    {row.formula}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={e => {
                                      e.stopPropagation();
                                      setFormulaModalRow(row);
                                    }}
                                    title="Inspect full calculation"
                                    className="p-1 text-slate-400 hover:text-teal-700 cursor-pointer shrink-0"
                                  >
                                    <Eye className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </td>
                              <td className="py-3 px-3 text-center font-mono text-slate-600 tabular-nums">
                                {row.isUnlinked ? '×1' : `×${row.folderMultiplier}`}
                              </td>
                            </>
                          )}

                          <td className="py-3 px-4 text-right font-mono font-semibold text-slate-900 tabular-nums">
                            {formatDim(row.factoredTotal)}
                          </td>

                          <td className="py-3 px-2 text-center text-slate-500">{row.unit}</td>

                          <td className="py-3 px-4 text-right font-mono text-slate-600 tabular-nums">
                            {row.unitRate ? `${currencySymbol}${formatDim(row.unitRate, 2)}` : '—'}
                          </td>

                          <td className="py-3 px-4 text-right font-mono font-semibold text-slate-900 tabular-nums">
                            {row.totalCost ? `${currencySymbol}${formatDim(row.totalCost, 2)}` : '—'}
                          </td>

                          <td className="py-3 px-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              {onViewOnPlan && (
                                <button
                                  type="button"
                                  onClick={e => {
                                    e.stopPropagation();
                                    onViewOnPlan(row.measurementId);
                                  }}
                                  title="Locate on drawing"
                                  className="p-1.5 rounded-md text-slate-500 hover:text-teal-700 hover:bg-teal-50 transition-colors cursor-pointer"
                                >
                                  <Crosshair className="w-3.5 h-3.5" />
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={e => {
                                  e.stopPropagation();
                                  onEditMeasurement(row.measurementId);
                                }}
                                title="Edit dimensions"
                                className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>

                              {showDetailedBreakdown && (
                                <button
                                  type="button"
                                  onClick={e => {
                                    e.stopPropagation();
                                    onToggleUnlink(row.measurementId);
                                  }}
                                  title={
                                    row.isUnlinked
                                      ? 'Apply section repeat multiplier'
                                      : 'Ignore repeat multiplier (count once)'
                                  }
                                  className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                                    row.isUnlinked
                                      ? 'text-amber-600 hover:bg-amber-50'
                                      : 'text-slate-400 hover:text-slate-700 hover:bg-slate-100'
                                  }`}
                                >
                                  {row.isUnlinked ? (
                                    <Unlink className="w-3.5 h-3.5" />
                                  ) : (
                                    <Link className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={e => {
                                  e.stopPropagation();
                                  onDeleteMeasurement(row.measurementId);
                                }}
                                title="Remove item"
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
                          colSpan={showDetailedBreakdown ? 12 : 8}
                          className="py-10 text-center text-sm text-slate-500"
                        >
                          No items match your search.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Step Footer */}
      <div className="bg-white border-t border-slate-200 px-4 sm:px-6 py-3 shrink-0">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-4">
          {onBackToPlan ? (
            <button
              type="button"
              onClick={onBackToPlan}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to measurements</span>
            </button>
          ) : (
            <div />
          )}

          {onContinueToExport && (
            <button
              type="button"
              onClick={onContinueToExport}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              <span>Continue to Export</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Calculation Detail Modal */}
      {formulaModalRow && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4">
          <div className="bg-white border border-slate-200 rounded-xl shadow-2xl max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="text-base font-semibold text-slate-900">Calculation breakdown</h3>
              <button
                type="button"
                onClick={() => setFormulaModalRow(null)}
                className="text-xs font-medium text-slate-600 hover:text-slate-900 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 cursor-pointer"
              >
                Close
              </button>
            </div>
            <div className="space-y-3 text-sm">
              <div>
                <div className="text-xs text-slate-500">Item</div>
                <div className="font-medium text-slate-900 mt-0.5">{formulaModalRow.itemName}</div>
              </div>
              <div className="p-3.5 bg-slate-50 rounded-lg border border-slate-200 font-mono text-xs text-slate-800 break-words">
                {formulaModalRow.formula}
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs pt-1">
                <div>
                  <span className="text-slate-500 block">Gross measured</span>
                  <span className="font-mono font-medium text-slate-900 tabular-nums">
                    {formatDim(formulaModalRow.grossQty)} {formulaModalRow.unit}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Deductions</span>
                  <span className="font-mono font-medium text-rose-600 tabular-nums">
                    -{formatDim(formulaModalRow.deductions)} {formulaModalRow.unit}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Deduction note</span>
                  <span className="text-slate-700">{formulaModalRow.deductionNotes}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Net quantity</span>
                  <span className="font-mono font-semibold text-teal-800 tabular-nums">
                    {formatDim(formulaModalRow.netTotal)} {formulaModalRow.unit}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
