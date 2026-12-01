import React, { useState, useMemo } from 'react';
import {
  CalculatedRow,
  MeasurementItem,
  FolderNode,
  VerificationStatus,
  MeasurementSource
} from '../../types/takeoff';
import { formatDim } from '../../utils/geometry';
import { CurrencyConfig, SUPPORTED_CURRENCIES } from '../../utils/currency';
import {
  Search,
  ChevronDown,
  ChevronUp,
  ChevronRight,
  Crosshair,
  Edit3,
  Copy,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Circle,
  Sparkles,
  Ruler,
  Layers,
  Check,
  X,
  Unlink,
  Link,
  MapPinOff
} from 'lucide-react';

interface QuantityTakeoffTableProps {
  rows: CalculatedRow[];
  measurements: MeasurementItem[];
  folders: FolderNode[];
  selectedMeasurementId: string | null;
  currency: CurrencyConfig;
  compact?: boolean;
  onSelectMeasurement: (measurementId: string | null, focusOnCanvas?: boolean) => void;
  onEditMeasurementDimensions: (measurementId: string) => void;
  onInlineUpdateMeasurement: (measurementId: string, updates: Partial<MeasurementItem>) => void;
  onInlineUpdateRowRate: (measurementId: string, rowId: string, rate: number) => void;
  onSetVerification: (measurementIds: string[], status: VerificationStatus) => void;
  onDuplicateMeasurement: (measurementId: string) => void;
  onDeleteMeasurements: (measurementIds: string[]) => void;
  onToggleUnlink: (measurementId: string) => void;
  onCurrencyChange?: (curr: CurrencyConfig) => void;
  onLocateOnDrawing?: (measurementId: string) => void;
}

type SortField = 'itemName' | 'trade' | 'factoredTotal' | 'unitRate' | 'totalCost';

export const QuantityTakeoffTable: React.FC<QuantityTakeoffTableProps> = ({
  rows,
  measurements,
  selectedMeasurementId,
  currency,
  compact = false,
  onSelectMeasurement,
  onEditMeasurementDimensions,
  onInlineUpdateMeasurement,
  onInlineUpdateRowRate,
  onSetVerification,
  onDuplicateMeasurement,
  onDeleteMeasurements,
  onToggleUnlink,
  onCurrencyChange,
  onLocateOnDrawing
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [tradeFilter, setTradeFilter] = useState<string>('all');
  const [sourceFilter, setSourceFilter] = useState<'all' | MeasurementSource>('all');
  const [verificationFilter, setVerificationFilter] = useState<'all' | VerificationStatus>('all');
  const [groupByTrade, setGroupByTrade] = useState<boolean>(true);
  const [sortField, setSortField] = useState<SortField>('trade');
  const [sortAsc, setSortAsc] = useState<boolean>(true);

  const [expandedRowIds, setExpandedRowIds] = useState<Set<string>>(new Set());
  const [selectedMeasurementIds, setSelectedMeasurementIds] = useState<Set<string>>(new Set());
  const [collapsedTrades, setCollapsedTrades] = useState<Set<string>>(new Set());

  // Inline editing states
  const [editingRateRowId, setEditingRateRowId] = useState<string | null>(null);
  const [editingRateValue, setEditingRateValue] = useState<string>('');
  const [editingNameRowId, setEditingNameRowId] = useState<string | null>(null);
  const [editingNameValue, setEditingNameValue] = useState<string>('');
  const [editingDescValue, setEditingDescValue] = useState<string>('');

  // Delete confirmation modal state
  const [pendingDeleteIds, setPendingDeleteIds] = useState<string[] | null>(null);

  const measurementMap = useMemo(() => {
    const map = new Map<string, MeasurementItem>();
    measurements.forEach(m => map.set(m.id, m));
    return map;
  }, [measurements]);

  const availableTrades = useMemo(() => {
    const set = new Set<string>();
    rows.forEach(r => set.add(r.trade));
    return Array.from(set).sort();
  }, [rows]);

  const filteredRows = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return rows
      .filter(row => {
        const matchesSearch =
          !q ||
          row.itemName.toLowerCase().includes(q) ||
          (row.customDescription || '').toLowerCase().includes(q) ||
          row.trade.toLowerCase().includes(q) ||
          row.folderName.toLowerCase().includes(q) ||
          row.formula.toLowerCase().includes(q);
        const matchesTrade = tradeFilter === 'all' || row.trade === tradeFilter;
        const matchesSource = sourceFilter === 'all' || row.source === sourceFilter;
        const matchesVerif =
          verificationFilter === 'all' || row.verificationStatus === verificationFilter;
        return matchesSearch && matchesTrade && matchesSource && matchesVerif;
      })
      .sort((a, b) => {
        const va = a[sortField];
        const vb = b[sortField];
        if (typeof va === 'string') {
          return sortAsc
            ? va.localeCompare(String(vb || ''))
            : String(vb || '').localeCompare(va);
        }
        return sortAsc ? (Number(va) || 0) - (Number(vb) || 0) : (Number(vb) || 0) - (Number(va) || 0);
      });
  }, [rows, searchTerm, tradeFilter, sourceFilter, verificationFilter, sortField, sortAsc]);

  const groupedRows = useMemo(() => {
    if (!groupByTrade) {
      return [{ trade: 'All Items', rows: filteredRows, subtotal: filteredRows.reduce((s, r) => s + (r.totalCost || 0), 0) }];
    }
    const map = new Map<string, CalculatedRow[]>();
    filteredRows.forEach(r => {
      const list = map.get(r.trade) || [];
      list.push(r);
      map.set(r.trade, list);
    });
    return Array.from(map.entries()).map(([trade, list]) => ({
      trade,
      rows: list,
      subtotal: list.reduce((s, r) => s + (r.totalCost || 0), 0)
    }));
  }, [filteredRows, groupByTrade]);

  const summaryStats = useMemo(() => {
    const grandTotal = filteredRows.reduce((sum, r) => sum + (r.totalCost || 0), 0);
    const verifiedRows = filteredRows.filter(r => r.verificationStatus === 'verified').length;
    const aiRows = filteredRows.filter(r => r.source === 'ai').length;
    const manualRows = filteredRows.filter(r => r.source === 'manual').length;
    return { grandTotal, verifiedRows, aiRows, manualRows };
  }, [filteredRows]);

  const uniqueFilteredMeasurementIds = useMemo(() => {
    return Array.from(new Set(filteredRows.map(r => r.measurementId)));
  }, [filteredRows]);

  const allFilteredSelected =
    uniqueFilteredMeasurementIds.length > 0 &&
    uniqueFilteredMeasurementIds.every(id => selectedMeasurementIds.has(id));

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortAsc(!sortAsc);
    } else {
      setSortField(field);
      setSortAsc(true);
    }
  };

  const toggleRowExpanded = (rowId: string) => {
    setExpandedRowIds(prev => {
      const next = new Set(prev);
      if (next.has(rowId)) next.delete(rowId);
      else next.add(rowId);
      return next;
    });
  };

  const toggleTradeCollapsed = (trade: string) => {
    setCollapsedTrades(prev => {
      const next = new Set(prev);
      if (next.has(trade)) next.delete(trade);
      else next.add(trade);
      return next;
    });
  };

  const toggleSelectMeasurement = (measurementId: string) => {
    setSelectedMeasurementIds(prev => {
      const next = new Set(prev);
      if (next.has(measurementId)) next.delete(measurementId);
      else next.add(measurementId);
      return next;
    });
  };

  const toggleSelectAllFiltered = () => {
    if (allFilteredSelected) {
      setSelectedMeasurementIds(new Set());
    } else {
      setSelectedMeasurementIds(new Set(uniqueFilteredMeasurementIds));
    }
  };

  const startEditRate = (row: CalculatedRow) => {
    setEditingRateRowId(row.id);
    setEditingRateValue(String(row.unitRate ?? 0));
  };

  const commitEditRate = (row: CalculatedRow) => {
    const parsed = parseFloat(editingRateValue);
    if (!Number.isNaN(parsed) && parsed >= 0) {
      onInlineUpdateRowRate(row.measurementId, row.id, parsed);
    }
    setEditingRateRowId(null);
  };

  const startEditName = (row: CalculatedRow) => {
    const m = measurementMap.get(row.measurementId);
    setEditingNameRowId(row.id);
    setEditingNameValue(m?.name || row.itemName);
    setEditingDescValue(m?.customDescription || '');
  };

  const commitEditName = (row: CalculatedRow) => {
    const trimmedName = editingNameValue.trim();
    if (trimmedName) {
      onInlineUpdateMeasurement(row.measurementId, {
        name: trimmedName,
        customDescription: editingDescValue.trim() || undefined
      });
    }
    setEditingNameRowId(null);
  };

  const cycleVerification = (row: CalculatedRow) => {
    const next: VerificationStatus =
      row.verificationStatus === 'verified' ? 'unverified' : 'verified';
    onSetVerification([row.measurementId], next);
  };

  const confirmDelete = () => {
    if (!pendingDeleteIds || pendingDeleteIds.length === 0) return;
    onDeleteMeasurements(pendingDeleteIds);
    setSelectedMeasurementIds(prev => {
      const next = new Set(prev);
      pendingDeleteIds.forEach(id => next.delete(id));
      return next;
    });
    setPendingDeleteIds(null);
  };

  const SortIcon = ({ field }: { field: SortField }) =>
    sortField === field ? (
      sortAsc ? (
        <ChevronUp className="w-3 h-3 shrink-0" />
      ) : (
        <ChevronDown className="w-3 h-3 shrink-0" />
      )
    ) : null;

  return (
    <div className="flex flex-col h-full bg-white text-slate-900 overflow-hidden">
      {/* Search, Filters & Grouping Toolbar */}
      <div className="px-3 sm:px-4 py-2.5 bg-slate-50/90 border-b border-slate-200 space-y-2 shrink-0">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[160px]">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              placeholder="Search items, trades, formulas..."
              className="w-full bg-white border border-slate-300 rounded-md pl-8 pr-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-teal-700"
            />
          </div>

          <select
            aria-label="Filter by trade"
            value={tradeFilter}
            onChange={e => setTradeFilter(e.target.value)}
            className="bg-white border border-slate-300 rounded-md px-2 py-1.5 text-xs text-slate-700 focus:outline-none focus:border-teal-700 cursor-pointer"
          >
            <option value="all">All Trades</option>
            {availableTrades.map(t => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by source"
            value={sourceFilter}
            onChange={e => setSourceFilter(e.target.value as 'all' | MeasurementSource)}
            className="bg-white border border-slate-300 rounded-md px-2 py-1.5 text-xs text-slate-700 focus:outline-none focus:border-teal-700 cursor-pointer"
          >
            <option value="all">All Sources</option>
            <option value="manual">Manual</option>
            <option value="ai">AI-Generated</option>
          </select>

          <select
            aria-label="Filter by verification status"
            value={verificationFilter}
            onChange={e =>
              setVerificationFilter(e.target.value as 'all' | VerificationStatus)
            }
            className="bg-white border border-slate-300 rounded-md px-2 py-1.5 text-xs text-slate-700 focus:outline-none focus:border-teal-700 cursor-pointer"
          >
            <option value="all">All Statuses</option>
            <option value="verified">Verified</option>
            <option value="unverified">Unverified</option>
            <option value="flagged">Flagged</option>
          </select>

          <button
            type="button"
            onClick={() => setGroupByTrade(!groupByTrade)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-xs font-medium transition-colors cursor-pointer ${
              groupByTrade
                ? 'border-teal-700 bg-teal-50 text-teal-800'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
            }`}
            title="Group rows by trade classification"
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Group by Trade</span>
          </button>

          {onCurrencyChange && (
            <select
              aria-label="Project currency"
              value={currency.code}
              onChange={e => {
                const found = SUPPORTED_CURRENCIES.find(c => c.code === e.target.value);
                if (found) onCurrencyChange(found);
              }}
              className="bg-white border border-slate-300 rounded-md px-2 py-1.5 text-xs text-slate-700 focus:outline-none focus:border-teal-700 cursor-pointer"
            >
              {SUPPORTED_CURRENCIES.map(c => (
                <option key={c.code} value={c.code}>
                  {c.code} ({c.symbol})
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Summary Strip + Bulk Action Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 tabular-nums">
            <span>
              <strong className="text-slate-800">{filteredRows.length}</strong> items
            </span>
            <span>·</span>
            <span>
              Manual: <strong className="text-slate-700">{summaryStats.manualRows}</strong>
            </span>
            <span>·</span>
            <span>
              AI: <strong className="text-indigo-700">{summaryStats.aiRows}</strong>
            </span>
            <span>·</span>
            <span>
              Verified: <strong className="text-emerald-700">{summaryStats.verifiedRows}</strong>
            </span>
          </div>

          {selectedMeasurementIds.size > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 bg-teal-50 border border-teal-200 rounded-md px-2.5 py-1 text-teal-900">
              <span className="font-semibold tabular-nums">
                {selectedMeasurementIds.size} selected
              </span>
              <button
                type="button"
                onClick={() => {
                  onSetVerification(Array.from(selectedMeasurementIds), 'verified');
                  setSelectedMeasurementIds(new Set());
                }}
                className="px-2 py-0.5 rounded bg-emerald-700 hover:bg-emerald-800 text-white font-medium cursor-pointer"
              >
                Verify
              </button>
              <button
                type="button"
                onClick={() => {
                  onSetVerification(Array.from(selectedMeasurementIds), 'unverified');
                  setSelectedMeasurementIds(new Set());
                }}
                className="px-2 py-0.5 rounded border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-medium cursor-pointer"
              >
                Mark Unverified
              </button>
              <button
                type="button"
                onClick={() => setPendingDeleteIds(Array.from(selectedMeasurementIds))}
                className="px-2 py-0.5 rounded bg-rose-600 hover:bg-rose-700 text-white font-medium cursor-pointer"
              >
                Delete
              </button>
              <button
                type="button"
                onClick={() => setSelectedMeasurementIds(new Set())}
                className="p-0.5 text-slate-500 hover:text-slate-900 cursor-pointer"
                title="Clear selection"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Main Scrollable Quantity Table */}
      <div className="flex-1 overflow-auto">
        {rows.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <Ruler className="w-7 h-7 text-slate-300 mx-auto" />
            <p className="text-sm font-medium text-slate-800">No measurements yet</p>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
              Use the drawing measurement tools on the canvas or run AI Takeoff to generate
              preliminary building quantities.
            </p>
          </div>
        ) : filteredRows.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <p className="text-sm font-medium text-slate-800">No matching items</p>
            <p className="text-xs text-slate-500">
              Try clearing your search or adjusting the trade, source, or verification filter.
            </p>
          </div>
        ) : (
          <table className="w-full text-left border-collapse text-xs">
            <thead className="sticky top-0 z-10 bg-slate-50 border-b border-slate-200 text-slate-600 font-medium">
              <tr>
                <th className="py-2.5 pl-3 pr-1.5 w-8">
                  <input
                    type="checkbox"
                    aria-label="Select all filtered items"
                    checked={allFilteredSelected}
                    onChange={toggleSelectAllFiltered}
                    className="rounded border-slate-300 text-teal-700 focus:ring-teal-600 cursor-pointer"
                  />
                </th>
                <th className="py-2.5 px-1 w-6" aria-label="Expand details" />
                <th
                  onClick={() => toggleSort('itemName')}
                  className="py-2.5 px-2.5 cursor-pointer hover:text-slate-900"
                >
                  <span className="inline-flex items-center gap-1">
                    Description & Origin
                    <SortIcon field="itemName" />
                  </span>
                </th>
                {!compact && (
                  <th
                    onClick={() => toggleSort('trade')}
                    className="py-2.5 px-2.5 cursor-pointer hover:text-slate-900 whitespace-nowrap"
                  >
                    <span className="inline-flex items-center gap-1">
                      Trade
                      <SortIcon field="trade" />
                    </span>
                  </th>
                )}
                <th
                  onClick={() => toggleSort('factoredTotal')}
                  className="py-2.5 px-2.5 text-right cursor-pointer hover:text-slate-900 whitespace-nowrap"
                >
                  <span className="inline-flex items-center justify-end gap-1">
                    Qty
                    <SortIcon field="factoredTotal" />
                  </span>
                </th>
                <th className="py-2.5 px-1.5 text-center whitespace-nowrap">Unit</th>
                <th
                  onClick={() => toggleSort('unitRate')}
                  className="py-2.5 px-2.5 text-right cursor-pointer hover:text-slate-900 whitespace-nowrap"
                >
                  <span className="inline-flex items-center justify-end gap-1">
                    Rate ({currency.symbol})
                    <SortIcon field="unitRate" />
                  </span>
                </th>
                <th
                  onClick={() => toggleSort('totalCost')}
                  className="py-2.5 px-2.5 text-right cursor-pointer hover:text-slate-900 whitespace-nowrap"
                >
                  <span className="inline-flex items-center justify-end gap-1">
                    Amount
                    <SortIcon field="totalCost" />
                  </span>
                </th>
                <th className="py-2.5 px-2 text-center whitespace-nowrap">Status</th>
                <th className="py-2.5 pl-2 pr-3 text-right whitespace-nowrap">Actions</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100">
              {groupedRows.map(group => {
                const isGroupCollapsed = collapsedTrades.has(group.trade);
                const colSpanCount = compact ? 9 : 10;

                return (
                  <React.Fragment key={group.trade}>
                    {groupByTrade && (
                      <tr className="bg-slate-100/80 border-y border-slate-200/80">
                        <td colSpan={colSpanCount} className="py-2 px-3">
                          <div className="flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => toggleTradeCollapsed(group.trade)}
                              className="inline-flex items-center gap-1.5 font-semibold text-slate-800 hover:text-slate-950 cursor-pointer"
                            >
                              {isGroupCollapsed ? (
                                <ChevronRight className="w-3.5 h-3.5 text-slate-500" />
                              ) : (
                                <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
                              )}
                              <span>{group.trade}</span>
                              <span className="text-[11px] font-normal text-slate-500 tabular-nums">
                                ({group.rows.length})
                              </span>
                            </button>
                            <span className="font-mono font-semibold text-slate-800 tabular-nums">
                              Subtotal: {currency.symbol}
                              {formatDim(group.subtotal, 2)}
                            </span>
                          </div>
                        </td>
                      </tr>
                    )}

                    {!isGroupCollapsed &&
                      group.rows.map(row => {
                        const isActive = row.measurementId === selectedMeasurementId;
                        const isExpanded = expandedRowIds.has(row.id);
                        const isChecked = selectedMeasurementIds.has(row.measurementId);
                        const isEditingRate = editingRateRowId === row.id;
                        const isEditingName = editingNameRowId === row.id;

                        return (
                          <React.Fragment key={row.id}>
                            <tr
                              onClick={() => onSelectMeasurement(row.measurementId, true)}
                              className={`transition-colors cursor-pointer ${
                                isActive ? 'bg-teal-50/75' : 'hover:bg-slate-50/80'
                              }`}
                            >
                              <td
                                className="py-2.5 pl-3 pr-1.5 align-top"
                                onClick={e => e.stopPropagation()}
                              >
                                <input
                                  type="checkbox"
                                  aria-label={`Select ${row.itemName}`}
                                  checked={isChecked}
                                  onChange={() => toggleSelectMeasurement(row.measurementId)}
                                  className="rounded border-slate-300 text-teal-700 focus:ring-teal-600 cursor-pointer mt-0.5"
                                />
                              </td>

                              <td
                                className="py-2.5 px-1 align-top"
                                onClick={e => {
                                  e.stopPropagation();
                                  toggleRowExpanded(row.id);
                                }}
                              >
                                <button
                                  type="button"
                                  aria-label={isExpanded ? 'Hide breakdown' : 'Show breakdown'}
                                  className="p-0.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                                >
                                  {isExpanded ? (
                                    <ChevronDown className="w-3.5 h-3.5" />
                                  ) : (
                                    <ChevronRight className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              </td>

                              {/* Description & Origin */}
                              <td className="py-2.5 px-2.5 align-top min-w-[180px]">
                                {isEditingName ? (
                                  <div
                                    className="space-y-1.5"
                                    onClick={e => e.stopPropagation()}
                                  >
                                    <input
                                      type="text"
                                      value={editingNameValue}
                                      onChange={e => setEditingNameValue(e.target.value)}
                                      onKeyDown={e => {
                                        if (e.key === 'Enter') commitEditName(row);
                                        if (e.key === 'Escape') setEditingNameRowId(null);
                                      }}
                                      className="w-full border border-teal-600 rounded px-2 py-1 text-xs text-slate-900 focus:outline-none"
                                      placeholder="Item name"
                                      autoFocus
                                    />
                                    <input
                                      type="text"
                                      value={editingDescValue}
                                      onChange={e => setEditingDescValue(e.target.value)}
                                      onKeyDown={e => {
                                        if (e.key === 'Enter') commitEditName(row);
                                        if (e.key === 'Escape') setEditingNameRowId(null);
                                      }}
                                      className="w-full border border-slate-300 rounded px-2 py-1 text-[11px] text-slate-700 focus:outline-none focus:border-teal-600"
                                      placeholder="Custom specification / description (optional)"
                                    />
                                    <div className="flex items-center gap-1.5">
                                      <button
                                        type="button"
                                        onClick={() => commitEditName(row)}
                                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-teal-700 text-white text-[11px] font-medium cursor-pointer"
                                      >
                                        <Check className="w-3 h-3" />
                                        Save
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setEditingNameRowId(null)}
                                        className="px-2 py-0.5 rounded border border-slate-300 text-slate-600 text-[11px] cursor-pointer"
                                      >
                                        Cancel
                                      </button>
                                    </div>
                                  </div>
                                ) : (
                                  <div className="space-y-0.5">
                                    <div className="flex items-start gap-1.5">
                                      <span
                                        className="w-2 h-2 rounded-sm shrink-0 mt-1.5"
                                        style={{ backgroundColor: row.color }}
                                      />
                                      <div className="min-w-0">
                                        <div
                                          className="font-medium text-slate-900 leading-snug hover:text-teal-800"
                                          onDoubleClick={e => {
                                            e.stopPropagation();
                                            startEditName(row);
                                          }}
                                          title="Double-click to edit name & custom description"
                                        >
                                          {row.itemName}
                                        </div>
                                        {row.customDescription && (
                                          <div className="text-[11px] text-slate-600 leading-snug mt-0.5">
                                            {row.customDescription}
                                          </div>
                                        )}
                                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] text-slate-500 mt-0.5">
                                          <span
                                            className={`inline-flex items-center gap-0.5 font-medium ${
                                              row.source === 'ai'
                                                ? 'text-indigo-700'
                                                : 'text-slate-600'
                                            }`}
                                          >
                                            {row.source === 'ai' ? (
                                              <Sparkles className="w-2.5 h-2.5" />
                                            ) : (
                                              <Ruler className="w-2.5 h-2.5" />
                                            )}
                                            {row.source === 'ai' ? 'AI-Generated' : 'Manual'}
                                          </span>
                                          <span>·</span>
                                          <span>{row.folderName}</span>
                                          {!row.hasGeometry && (
                                            <>
                                              <span>·</span>
                                              <span className="inline-flex items-center gap-0.5 text-amber-700">
                                                <MapPinOff className="w-2.5 h-2.5" />
                                                No drawing geometry
                                              </span>
                                            </>
                                          )}
                                        </div>
                                      </div>
                                    </div>
                                  </div>
                                )}
                              </td>

                              {!compact && (
                                <td className="py-2.5 px-2.5 align-top text-slate-600 whitespace-nowrap">
                                  {row.trade}
                                </td>
                              )}

                              <td className="py-2.5 px-2.5 align-top text-right font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                                {formatDim(row.factoredTotal)}
                              </td>

                              <td className="py-2.5 px-1.5 align-top text-center text-slate-500 whitespace-nowrap">
                                {row.unit}
                              </td>

                              {/* Inline Editable Unit Rate */}
                              <td
                                className="py-2.5 px-2.5 align-top text-right font-mono tabular-nums whitespace-nowrap"
                                onClick={e => e.stopPropagation()}
                              >
                                {isEditingRate ? (
                                  <div className="inline-flex items-center gap-1 justify-end">
                                    <input
                                      type="number"
                                      min="0"
                                      step="0.01"
                                      value={editingRateValue}
                                      onChange={e => setEditingRateValue(e.target.value)}
                                      onBlur={() => commitEditRate(row)}
                                      onKeyDown={e => {
                                        if (e.key === 'Enter') commitEditRate(row);
                                        if (e.key === 'Escape') setEditingRateRowId(null);
                                      }}
                                      className="w-20 border border-teal-600 rounded px-1.5 py-0.5 text-right text-xs font-mono text-slate-900 focus:outline-none"
                                      autoFocus
                                    />
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => startEditRate(row)}
                                    title="Click to edit unit rate inline"
                                    className="text-slate-700 hover:text-teal-700 hover:underline cursor-pointer"
                                  >
                                    {formatDim(row.unitRate || 0, 2)}
                                  </button>
                                )}
                              </td>

                              <td className="py-2.5 px-2.5 align-top text-right font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                                {currency.symbol}
                                {formatDim(row.totalCost || 0, 2)}
                              </td>

                              {/* Verification Status Button */}
                              <td
                                className="py-2.5 px-2 align-top text-center whitespace-nowrap"
                                onClick={e => e.stopPropagation()}
                              >
                                <button
                                  type="button"
                                  onClick={() => cycleVerification(row)}
                                  title={
                                    row.verificationStatus === 'verified'
                                      ? 'Verified — click to mark unverified'
                                      : 'Click to mark quantity as verified'
                                  }
                                  className={`inline-flex items-center gap-1 text-[11px] font-medium cursor-pointer transition-colors ${
                                    row.verificationStatus === 'verified'
                                      ? 'text-emerald-700 hover:text-emerald-900'
                                      : row.verificationStatus === 'flagged'
                                      ? 'text-amber-700 hover:text-amber-900'
                                      : 'text-slate-500 hover:text-teal-700'
                                  }`}
                                >
                                  {row.verificationStatus === 'verified' ? (
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                  ) : row.verificationStatus === 'flagged' ? (
                                    <AlertCircle className="w-3.5 h-3.5" />
                                  ) : (
                                    <Circle className="w-3.5 h-3.5" />
                                  )}
                                  <span className={compact ? 'hidden xl:inline' : ''}>
                                    {row.verificationStatus === 'verified'
                                      ? 'Verified'
                                      : row.verificationStatus === 'flagged'
                                      ? 'Flagged'
                                      : 'Review'}
                                  </span>
                                </button>
                              </td>

                              {/* Row Actions */}
                              <td
                                className="py-2.5 pl-2 pr-3 align-top text-right whitespace-nowrap"
                                onClick={e => e.stopPropagation()}
                              >
                                <div className="inline-flex items-center gap-0.5">
                                  {row.hasGeometry && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        if (onLocateOnDrawing) {
                                          onLocateOnDrawing(row.measurementId);
                                        } else {
                                          onSelectMeasurement(row.measurementId, true);
                                        }
                                      }}
                                      title="Highlight on drawing"
                                      className="p-1 rounded text-slate-400 hover:text-teal-700 hover:bg-teal-50 cursor-pointer"
                                    >
                                      <Crosshair className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => startEditName(row)}
                                    title="Inline edit description"
                                    className="p-1 rounded text-slate-400 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onDuplicateMeasurement(row.measurementId)}
                                    title="Duplicate item"
                                    className="p-1 rounded text-slate-400 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                                  >
                                    <Copy className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setPendingDeleteIds([row.measurementId])}
                                    title="Delete item"
                                    className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </td>
                            </tr>

                            {/* Expandable Calculation Breakdown Row */}
                            {isExpanded && (
                              <tr className="bg-slate-50/90">
                                <td colSpan={colSpanCount} className="px-4 py-3 border-t border-slate-100">
                                  <div className="space-y-2.5 text-xs">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                      <div className="font-mono text-[11px] text-slate-700 bg-white border border-slate-200 rounded px-2.5 py-1.5 flex-1 min-w-[220px]">
                                        <span className="text-slate-400 mr-1.5">Working:</span>
                                        {row.formula}
                                      </div>

                                      <div className="flex flex-wrap items-center gap-1.5">
                                        <button
                                          type="button"
                                          onClick={() => onEditMeasurementDimensions(row.measurementId)}
                                          className="px-2.5 py-1 rounded border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-medium cursor-pointer"
                                        >
                                          Edit Dimensions & Recipe
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => onToggleUnlink(row.measurementId)}
                                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-medium cursor-pointer"
                                        >
                                          {row.isUnlinked ? (
                                            <>
                                              <Unlink className="w-3 h-3 text-amber-600" />
                                              Multiplier Unlinked (×1)
                                            </>
                                          ) : (
                                            <>
                                              <Link className="w-3 h-3 text-teal-600" />
                                              Linked Multiplier (×{row.folderMultiplier})
                                            </>
                                          )}
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            onSetVerification(
                                              [row.measurementId],
                                              row.verificationStatus === 'flagged'
                                                ? 'unverified'
                                                : 'flagged'
                                            )
                                          }
                                          className="px-2.5 py-1 rounded border border-slate-300 bg-white hover:bg-amber-50 text-amber-800 text-[11px] font-medium cursor-pointer"
                                        >
                                          {row.verificationStatus === 'flagged'
                                            ? 'Clear Flag'
                                            : 'Flag for Check'}
                                        </button>
                                      </div>
                                    </div>

                                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-[11px] pt-1">
                                      <div>
                                        <span className="text-slate-400 block">Gross Measured</span>
                                        <span className="font-mono text-slate-800 tabular-nums">
                                          {formatDim(row.grossQty)} {row.unit}
                                        </span>
                                      </div>
                                      <div>
                                        <span className="text-slate-400 block">Deductions</span>
                                        <span className="font-mono text-slate-800 tabular-nums">
                                          {row.deductions > 0
                                            ? `-${formatDim(row.deductions)} ${row.unit}`
                                            : '0.00'}
                                        </span>
                                      </div>
                                      <div>
                                        <span className="text-slate-400 block">Deduction Note</span>
                                        <span className="text-slate-700">{row.deductionNotes}</span>
                                      </div>
                                      <div>
                                        <span className="text-slate-400 block">Drawing Geometry</span>
                                        <span className="text-slate-700">
                                          {row.hasGeometry
                                            ? 'Linked to drawing annotation'
                                            : 'Not linked (no coordinates)'}
                                        </span>
                                      </div>
                                    </div>
                                  </div>
                                </td>
                              </tr>
                            )}
                          </React.Fragment>
                        );
                      })}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Grand Total Footer */}
      <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-4 shrink-0">
        <div className="text-xs text-slate-600 tabular-nums">
          Grand Total ({filteredRows.length} {filteredRows.length === 1 ? 'line item' : 'line items'})
        </div>
        <div className="text-base sm:text-lg font-mono font-semibold text-slate-900 tabular-nums">
          {currency.symbol}
          {formatDim(summaryStats.grandTotal, 2)}{' '}
          <span className="text-xs font-sans font-normal text-slate-500">{currency.code}</span>
        </div>
      </div>

      {/* Delete Confirmation Modal */}
      {pendingDeleteIds && pendingDeleteIds.length > 0 && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <div className="bg-white border border-slate-200 rounded-xl shadow-xl max-w-md w-full p-5 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900">
              Delete {pendingDeleteIds.length === 1 ? 'measurement' : `${pendingDeleteIds.length} measurements`}?
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              This removes the selected measurement{pendingDeleteIds.length === 1 ? '' : 's'} and any
              derived BOQ rows. You can still reverse this action immediately using Undo (Ctrl+Z).
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPendingDeleteIds(null)}
                className="px-3.5 py-1.5 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                className="px-3.5 py-1.5 rounded-md bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
              >
                Confirm Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
