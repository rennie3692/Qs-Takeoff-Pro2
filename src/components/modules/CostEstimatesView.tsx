import React, { useMemo } from 'react';
import {
  TakeoffProject,
  CalculatedRow,
  CostEstimateAdjustments
} from '../../types/takeoff';
import { CurrencyConfig } from '../../utils/currency';
import { formatDim } from '../../utils/geometry';
import { DEFAULT_COST_ADJUSTMENTS } from '../../utils/projectStorage';
import { ArrowRight, Table2, FileSpreadsheet } from 'lucide-react';

interface CostEstimatesViewProps {
  project: TakeoffProject | null;
  rows: CalculatedRow[];
  currency: CurrencyConfig;
  onUpdateAdjustments: (adj: CostEstimateAdjustments) => void;
  onGoToBoq: () => void;
  onGoToReports: () => void;
  onCreateNewProject: () => void;
}

export const CostEstimatesView: React.FC<CostEstimatesViewProps> = ({
  project,
  rows,
  currency,
  onUpdateAdjustments,
  onGoToBoq,
  onGoToReports,
  onCreateNewProject
}) => {
  const adjustments: CostEstimateAdjustments = project?.costAdjustments || DEFAULT_COST_ADJUSTMENTS;

  const breakdown = useMemo(() => {
    const byTrade = new Map<
      string,
      { trade: string; itemCount: number; verifiedCount: number; totalCost: number }
    >();
    let directWorksTotal = 0;

    rows.forEach(r => {
      const cost = r.totalCost || 0;
      directWorksTotal += cost;
      const entry = byTrade.get(r.trade) || {
        trade: r.trade,
        itemCount: 0,
        verifiedCount: 0,
        totalCost: 0
      };
      entry.itemCount += 1;
      if (r.verificationStatus === 'verified') entry.verifiedCount += 1;
      entry.totalCost += cost;
      byTrade.set(r.trade, entry);
    });

    const trades = Array.from(byTrade.values()).sort((a, b) => b.totalCost - a.totalCost);

    const preliminariesAmount = directWorksTotal * (adjustments.preliminariesPercent / 100);
    const constructionSubtotal = directWorksTotal + preliminariesAmount;
    const contingencyAmount = constructionSubtotal * (adjustments.contingencyPercent / 100);
    const overheadProfitAmount =
      (constructionSubtotal + contingencyAmount) * (adjustments.overheadProfitPercent / 100);
    const netTenderTotal = constructionSubtotal + contingencyAmount + overheadProfitAmount;
    const taxAmount = netTenderTotal * (adjustments.taxPercent / 100);
    const grandTotal = netTenderTotal + taxAmount;

    return {
      trades,
      directWorksTotal,
      preliminariesAmount,
      contingencyAmount,
      overheadProfitAmount,
      netTenderTotal,
      taxAmount,
      grandTotal
    };
  }, [rows, adjustments]);

  if (!project) {
    return (
      <div className="h-full flex items-center justify-center bg-[#f8fafc] p-6">
        <div className="bg-white border border-slate-200 rounded-xl p-8 max-w-md text-center space-y-3">
          <h2 className="text-base font-semibold text-slate-900">No active project</h2>
          <p className="text-xs text-slate-600">
            Select an existing project or create a new one to view commercial cost estimates.
          </p>
          <button
            type="button"
            onClick={onCreateNewProject}
            className="px-4 py-2 rounded-md bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer"
          >
            Create New Project
          </button>
        </div>
      </div>
    );
  }

  const updatePct = (field: keyof CostEstimateAdjustments, value: string) => {
    const parsed = parseFloat(value);
    const safe = Number.isNaN(parsed) ? 0 : Math.max(0, Math.min(100, parsed));
    onUpdateAdjustments({ ...adjustments, [field]: safe });
  };

  return (
    <div className="h-full overflow-y-auto bg-[#f8fafc] px-4 sm:px-6 lg:px-8 py-6">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-200">
          <div>
            <h2 className="text-xl font-semibold tracking-tight text-slate-900">
              Commercial Cost Estimate
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
              Live cost roll-up for <strong className="text-slate-800">{project.name}</strong> ({currency.code}).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onGoToBoq}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium cursor-pointer"
            >
              <Table2 className="w-3.5 h-3.5" />
              <span>Edit BOQ Rates</span>
            </button>
            <button
              type="button"
              onClick={onGoToReports}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Export Report</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div className="bg-white border border-slate-200 rounded-lg p-4">
            <div className="text-xs text-slate-500">Direct Measured Works</div>
            <div className="text-xl font-mono font-semibold text-slate-900 tabular-nums mt-1">
              {currency.symbol}
              {formatDim(breakdown.directWorksTotal, 2)}
            </div>
            <div className="text-[11px] text-slate-500 mt-1">{rows.length} BOQ line items</div>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-4">
            <div className="text-xs text-slate-500">Preliminaries & Contingency</div>
            <div className="text-xl font-mono font-semibold text-slate-900 tabular-nums mt-1">
              {currency.symbol}
              {formatDim(breakdown.preliminariesAmount + breakdown.contingencyAmount, 2)}
            </div>
            <div className="text-[11px] text-slate-500 mt-1">
              {adjustments.preliminariesPercent}% prelims · {adjustments.contingencyPercent}% cont.
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-4">
            <div className="text-xs text-slate-500">Overheads, Profit & Tax</div>
            <div className="text-xl font-mono font-semibold text-slate-900 tabular-nums mt-1">
              {currency.symbol}
              {formatDim(breakdown.overheadProfitAmount + breakdown.taxAmount, 2)}
            </div>
            <div className="text-[11px] text-slate-500 mt-1">
              {adjustments.overheadProfitPercent}% O&P · {adjustments.taxPercent}% tax
            </div>
          </div>

          <div className="bg-slate-900 border border-slate-800 rounded-lg p-4 text-white">
            <div className="text-xs text-slate-400">Grand Total Tender Estimate</div>
            <div className="text-xl sm:text-2xl font-mono font-semibold text-teal-400 tabular-nums mt-1">
              {currency.symbol}
              {formatDim(breakdown.grandTotal, 2)}
            </div>
            <div className="text-[11px] text-slate-400 mt-1">{currency.code} inclusive total</div>
          </div>
        </div>

        {/* 2-Column Trade Breakdown + Commercial Markups */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Trade Breakdown Table */}
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200">
              <h3 className="text-sm font-semibold text-slate-900">Trade Cost Summary</h3>
            </div>
            {breakdown.trades.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                No measured quantities in this project yet. Measure elements on your drawing to
                populate the trade cost breakdown.
              </div>
            ) : (
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-medium">
                  <tr>
                    <th className="py-2.5 px-4">Trade Package</th>
                    <th className="py-2.5 px-3 text-right">Items</th>
                    <th className="py-2.5 px-3 text-right">Verified</th>
                    <th className="py-2.5 px-3 text-right">Share</th>
                    <th className="py-2.5 px-4 text-right">Subtotal ({currency.code})</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {breakdown.trades.map(t => {
                    const share =
                      breakdown.directWorksTotal > 0
                        ? (t.totalCost / breakdown.directWorksTotal) * 100
                        : 0;
                    return (
                      <tr key={t.trade} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-4 font-medium text-slate-900">{t.trade}</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600">
                          {t.itemCount}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-emerald-700">
                          {t.verifiedCount}/{t.itemCount}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600">
                          {share.toFixed(1)}%
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono font-semibold tabular-nums text-slate-900">
                          {currency.symbol}
                          {formatDim(t.totalCost, 2)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>

          {/* Commercial Adjustments Panel */}
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-5 space-y-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Commercial Allowances & Markups
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Percentages are saved automatically to this project.
              </p>
            </div>

            <div className="space-y-3 text-xs">
              {(
                [
                  {
                    field: 'preliminariesPercent' as const,
                    label: 'Site Preliminaries',
                    amount: breakdown.preliminariesAmount
                  },
                  {
                    field: 'contingencyPercent' as const,
                    label: 'Design / Construction Contingency',
                    amount: breakdown.contingencyAmount
                  },
                  {
                    field: 'overheadProfitPercent' as const,
                    label: 'Contractor Overheads & Profit',
                    amount: breakdown.overheadProfitAmount
                  },
                  {
                    field: 'taxPercent' as const,
                    label: 'VAT / Sales Tax',
                    amount: breakdown.taxAmount
                  }
                ]
              ).map(row => (
                <div
                  key={row.field}
                  className="flex items-center justify-between gap-3 py-2 border-b border-slate-100 last:border-b-0"
                >
                  <label className="text-slate-700 font-medium">{row.label}</label>
                  <div className="flex items-center gap-3">
                    <div className="inline-flex items-center border border-slate-300 rounded px-2 py-1 bg-white">
                      <input
                        type="number"
                        min="0"
                        max="100"
                        step="0.5"
                        value={adjustments[row.field]}
                        onChange={e => updatePct(row.field, e.target.value)}
                        className="w-12 text-right font-mono text-slate-900 focus:outline-none tabular-nums"
                      />
                      <span className="text-slate-400 ml-1">%</span>
                    </div>
                    <span className="font-mono text-slate-800 w-24 text-right tabular-nums">
                      {currency.symbol}
                      {formatDim(row.amount, 2)}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            <div className="pt-3 border-t border-slate-200 flex items-center justify-between text-sm font-semibold text-slate-900">
              <span>Final Estimated Tender Sum</span>
              <span className="font-mono text-teal-800 tabular-nums">
                {currency.symbol}
                {formatDim(breakdown.grandTotal, 2)}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
