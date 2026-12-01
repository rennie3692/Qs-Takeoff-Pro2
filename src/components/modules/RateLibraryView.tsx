import React, { useState, useMemo } from 'react';
import { RateLibraryItem } from '../../types/takeoff';
import { CurrencyConfig } from '../../utils/currency';
import { formatDim } from '../../utils/geometry';
import { DEFAULT_RATE_LIBRARY } from '../../utils/projectStorage';
import {
  Plus,
  Search,
  Trash2,
  RotateCcw,
  Check,
  Sparkles
} from 'lucide-react';

interface RateLibraryViewProps {
  rates: RateLibraryItem[];
  currency: CurrencyConfig;
  activeProjectName?: string;
  onUpdateRates: (nextRates: RateLibraryItem[]) => void;
  onApplyLibraryToProject?: () => void;
}

const STANDARD_TRADES = [
  'Substructure / Excavation',
  'Superstructure / Walls',
  'Roofing & Rainwater',
  'Ceilings & Partitions',
  'Finishes & Flooring',
  'Doors, Fittings & Equipment',
  'General Takeoff'
];

const STANDARD_UNITS = ['m²', 'm³', 'm', 'nr', 'kg', 't', 'item'];

export const RateLibraryView: React.FC<RateLibraryViewProps> = ({
  rates,
  currency,
  activeProjectName,
  onUpdateRates,
  onApplyLibraryToProject
}) => {
  const [search, setSearch] = useState('');
  const [tradeFilter, setTradeFilter] = useState('all');
  const [showAddForm, setShowAddForm] = useState(false);

  const [newCode, setNewCode] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newTrade, setNewTrade] = useState(STANDARD_TRADES[1]);
  const [newUnit, setNewUnit] = useState('m²');
  const [newRate, setNewRate] = useState('50');
  const [newNotes, setNewNotes] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  const trades = useMemo(() => {
    const set = new Set<string>(STANDARD_TRADES);
    rates.forEach(r => set.add(r.trade));
    return Array.from(set);
  }, [rates]);

  const filteredRates = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rates.filter(r => {
      const matchesQ =
        !q ||
        r.code.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q) ||
        r.trade.toLowerCase().includes(q) ||
        (r.notes || '').toLowerCase().includes(q);
      const matchesTrade = tradeFilter === 'all' || r.trade === tradeFilter;
      return matchesQ && matchesTrade;
    });
  }, [rates, search, tradeFilter]);

  const handleAddRate = (e: React.FormEvent) => {
    e.preventDefault();
    const numericRate = parseFloat(newRate);
    if (!newDesc.trim() || Number.isNaN(numericRate) || numericRate < 0) return;

    const item: RateLibraryItem = {
      id: `rate_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      code: newCode.trim() || `CUS-${rates.length + 1}`,
      description: newDesc.trim(),
      trade: newTrade,
      unit: newUnit,
      unitRate: numericRate,
      notes: newNotes.trim() || undefined,
      updatedAt: Date.now()
    };

    onUpdateRates([item, ...rates]);
    setNewCode('');
    setNewDesc('');
    setNewRate('50');
    setNewNotes('');
    setShowAddForm(false);
    setFeedback(`Added rate "${item.description}".`);
  };

  const handleUpdateInlineRate = (id: string, value: string) => {
    const parsed = parseFloat(value);
    if (Number.isNaN(parsed) || parsed < 0) return;
    onUpdateRates(
      rates.map(r => (r.id === id ? { ...r, unitRate: parsed, updatedAt: Date.now() } : r))
    );
  };

  const handleDeleteRate = (id: string) => {
    onUpdateRates(rates.filter(r => r.id !== id));
  };

  const handleResetDefaults = () => {
    onUpdateRates(DEFAULT_RATE_LIBRARY.map(r => ({ ...r, updatedAt: Date.now() })));
    setFeedback('Restored standard construction unit rates.');
  };

  return (
    <div className="h-full overflow-y-auto bg-[#f8fafc] px-4 sm:px-6 lg:px-8 py-6">
      <div className="max-w-6xl mx-auto space-y-5">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-200">
          <div>
            <h2 className="text-xl font-semibold tracking-tight text-slate-900">
              Composite Rate Library
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
              Maintain standard trade unit rates ({currency.code}). Matching trade and unit rates
              automatically feed your Bill of Quantities and Cost Estimates.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onApplyLibraryToProject && activeProjectName && (
              <button
                type="button"
                onClick={() => {
                  onApplyLibraryToProject();
                  setFeedback(`Applied current Rate Library defaults to "${activeProjectName}".`);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-teal-700/40 bg-teal-50 hover:bg-teal-100 text-teal-800 text-xs font-medium cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Sync to Active Project</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleResetDefaults}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Defaults</span>
            </button>
            <button
              type="button"
              onClick={() => setShowAddForm(v => !v)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Rate</span>
            </button>
          </div>
        </div>

        {feedback && (
          <div className="flex items-center justify-between gap-2 px-4 py-2.5 rounded-lg border border-teal-200 bg-teal-50/70 text-teal-900 text-xs">
            <span className="inline-flex items-center gap-2">
              <Check className="w-4 h-4 text-teal-700" />
              {feedback}
            </span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="text-teal-700 hover:underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Add New Rate Form */}
        {showAddForm && (
          <form
            onSubmit={handleAddRate}
            className="bg-white border border-slate-200 rounded-lg p-4 space-y-3"
          >
            <div className="text-xs font-semibold text-slate-900">New Rate Item</div>
            <div className="grid grid-cols-1 sm:grid-cols-6 gap-3 text-xs">
              <div>
                <label className="block text-slate-500 mb-1">Code</label>
                <input
                  type="text"
                  value={newCode}
                  onChange={e => setNewCode(e.target.value)}
                  placeholder="e.g. SUP-04"
                  className="w-full border border-slate-300 rounded-md px-2.5 py-1.5 text-slate-900"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-slate-500 mb-1">Description *</label>
                <input
                  type="text"
                  required
                  value={newDesc}
                  onChange={e => setNewDesc(e.target.value)}
                  placeholder="e.g. Internal Partition Wall 100mm"
                  className="w-full border border-slate-300 rounded-md px-2.5 py-1.5 text-slate-900"
                />
              </div>
              <div>
                <label className="block text-slate-500 mb-1">Trade</label>
                <select
                  value={newTrade}
                  onChange={e => setNewTrade(e.target.value)}
                  className="w-full border border-slate-300 rounded-md px-2 py-1.5 text-slate-900 bg-white"
                >
                  {trades.map(t => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-slate-500 mb-1">Unit</label>
                <select
                  value={newUnit}
                  onChange={e => setNewUnit(e.target.value)}
                  className="w-full border border-slate-300 rounded-md px-2 py-1.5 text-slate-900 bg-white"
                >
                  {STANDARD_UNITS.map(u => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-slate-500 mb-1">Unit Rate ({currency.symbol})</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  required
                  value={newRate}
                  onChange={e => setNewRate(e.target.value)}
                  className="w-full border border-slate-300 rounded-md px-2.5 py-1.5 font-mono text-slate-900"
                />
              </div>
            </div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
              <input
                type="text"
                value={newNotes}
                onChange={e => setNewNotes(e.target.value)}
                placeholder="Specification notes or build-up assumptions (optional)"
                className="flex-1 border border-slate-300 rounded-md px-2.5 py-1.5 text-xs text-slate-800"
              />
              <div className="flex items-center gap-2 justify-end">
                <button
                  type="button"
                  onClick={() => setShowAddForm(false)}
                  className="px-3 py-1.5 rounded-md border border-slate-300 text-xs text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-3.5 py-1.5 rounded-md bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer"
                >
                  Save Rate
                </button>
              </div>
            </div>
          </form>
        )}

        {/* Filter Bar */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search rate codes, descriptions..."
              className="w-full bg-white border border-slate-300 rounded-md pl-8 pr-3 py-1.5 text-xs text-slate-900"
            />
          </div>

          <select
            aria-label="Filter rates by trade"
            value={tradeFilter}
            onChange={e => setTradeFilter(e.target.value)}
            className="bg-white border border-slate-300 rounded-md px-2.5 py-1.5 text-xs text-slate-700 cursor-pointer"
          >
            <option value="all">All Trades ({rates.length})</option>
            {trades.map(t => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>

        {/* Rate Table */}
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-medium">
                <tr>
                  <th className="py-2.5 px-4 w-24">Code</th>
                  <th className="py-2.5 px-3">Description</th>
                  <th className="py-2.5 px-3">Trade</th>
                  <th className="py-2.5 px-3 text-center w-16">Unit</th>
                  <th className="py-2.5 px-3 text-right w-36">
                    Unit Rate ({currency.symbol})
                  </th>
                  <th className="py-2.5 px-4 text-right w-16">Remove</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRates.map(item => (
                  <tr key={item.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4 font-mono text-slate-600">{item.code}</td>
                    <td className="py-2.5 px-3">
                      <div className="font-medium text-slate-900">{item.description}</div>
                      {item.notes && (
                        <div className="text-[11px] text-slate-500 mt-0.5">{item.notes}</div>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-slate-600">{item.trade}</td>
                    <td className="py-2.5 px-3 text-center font-mono text-slate-600">
                      {item.unit}
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        aria-label={`Rate for ${item.description}`}
                        value={item.unitRate}
                        onChange={e => handleUpdateInlineRate(item.id, e.target.value)}
                        className="w-28 text-right font-mono font-medium text-slate-900 bg-white border border-slate-200 hover:border-slate-300 focus:border-teal-600 rounded px-2 py-1 focus:outline-none tabular-nums"
                      />
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => handleDeleteRate(item.id)}
                        title="Remove rate"
                        className="p-1.5 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
                {filteredRates.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-500">
                      No rates match your filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 text-[11px] text-slate-500 flex items-center justify-between">
            <span>
              Showing {filteredRates.length} of {rates.length} composite rates
            </span>
            <span className="font-mono tabular-nums">
              Avg rate: {currency.symbol}
              {filteredRates.length > 0
                ? formatDim(
                    filteredRates.reduce((s, r) => s + r.unitRate, 0) / filteredRates.length,
                    2
                  )
                : '0.00'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
