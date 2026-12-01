import React, { useMemo, useState } from 'react';
import { CalculatedRow, TakeoffProject } from '../../types/takeoff';
import { CurrencyConfig } from '../../utils/currency';
import { formatDim } from '../../utils/geometry';
import {
  Download,
  Printer,
  FileJson,
  ArrowLeft,
  Check,
  Home
} from 'lucide-react';

interface ExportResultsStepProps {
  project: TakeoffProject;
  rows: CalculatedRow[];
  currency: CurrencyConfig;
  activeSheetTitle: string;
  activeScaleRatio: string;
  onExportJson: () => void;
  onBackToBoQ: () => void;
  onBackHome: () => void;
  onExportLogged?: (format: string) => void;
}

export const ExportResultsStep: React.FC<ExportResultsStepProps> = ({
  project,
  rows,
  currency,
  activeSheetTitle,
  activeScaleRatio,
  onExportJson,
  onBackToBoQ,
  onBackHome,
  onExportLogged
}) => {
  const [includeFormulas, setIncludeFormulas] = useState(true);
  const [exportedMessage, setExportedMessage] = useState<string | null>(null);

  const summary = useMemo(() => {
    const byTrade = new Map<string, { count: number; totalCost: number }>();
    let grandTotal = 0;

    rows.forEach(r => {
      const cost = r.totalCost || 0;
      grandTotal += cost;
      const existing = byTrade.get(r.trade) || { count: 0, totalCost: 0 };
      existing.count += 1;
      existing.totalCost += cost;
      byTrade.set(r.trade, existing);
    });

    return {
      grandTotal,
      trades: Array.from(byTrade.entries()).map(([trade, data]) => ({
        trade,
        ...data
      }))
    };
  }, [rows]);

  const handleDownloadCsv = () => {
    const baseHeaders = [
      'Item Description',
      'Specification Notes',
      'Location',
      'Trade',
      'Origin',
      'Verification',
      'Total Quantity',
      'Unit',
      `Unit Rate (${currency.code})`,
      `Estimated Cost (${currency.code})`
    ];

    const detailedHeaders = [
      'Item Description',
      'Specification Notes',
      'Location',
      'Trade',
      'Origin',
      'Verification',
      'Gross Quantity',
      'Deductions',
      'Deduction Notes',
      'Calculation Formula',
      'Net Quantity',
      'Unit',
      'Repeat Multiplier',
      'Total Quantity',
      `Unit Rate (${currency.code})`,
      `Estimated Cost (${currency.code})`,
      'Revision'
    ];

    const headers = includeFormulas ? detailedHeaders : baseHeaders;
    const csvLines = [headers.join(',')];
    const clean = (val: unknown) => `"${String(val ?? '').replace(/"/g, '""')}"`;

    rows.forEach(r => {
      const originLabel = r.source === 'ai' ? 'AI-Generated' : 'Manual';
      const verifLabel =
        r.verificationStatus === 'verified'
          ? 'Verified'
          : r.verificationStatus === 'flagged'
          ? 'Flagged'
          : 'Unverified';

      if (includeFormulas) {
        csvLines.push(
          [
            clean(r.itemName),
            clean(r.customDescription || ''),
            clean(r.folderName),
            clean(r.trade),
            clean(originLabel),
            clean(verifLabel),
            clean(formatDim(r.grossQty)),
            clean(formatDim(r.deductions)),
            clean(r.deductionNotes),
            clean(r.formula),
            clean(formatDim(r.netTotal)),
            clean(r.unit),
            clean(r.isUnlinked ? '1 (Single)' : r.folderMultiplier),
            clean(formatDim(r.factoredTotal)),
            clean(r.unitRate || 0),
            clean(formatDim(r.totalCost || 0)),
            clean(r.revision)
          ].join(',')
        );
      } else {
        csvLines.push(
          [
            clean(r.itemName),
            clean(r.customDescription || ''),
            clean(r.folderName),
            clean(r.trade),
            clean(originLabel),
            clean(verifLabel),
            clean(formatDim(r.factoredTotal)),
            clean(r.unit),
            clean(r.unitRate || 0),
            clean(formatDim(r.totalCost || 0))
          ].join(',')
        );
      }
    });

    const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const safeName = project.name.replace(/[^a-z0-9]+/gi, '_').replace(/^_|_$/g, '') || 'Project';
    const link = document.createElement('a');
    link.href = url;
    link.download = `${safeName}_BOQ_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    setExportedMessage('Bill of Quantities downloaded as CSV (opens directly in Excel or Google Sheets).');
    onExportLogged?.('CSV Bill of Quantities');
  };

  const handlePrintPdf = () => {
    window.print();
    setExportedMessage('Print dialog opened. Choose "Save as PDF" to keep a clean copy.');
    onExportLogged?.('Printable PDF Summary');
  };

  const handleSaveBackup = () => {
    onExportJson();
    setExportedMessage('Project backup file downloaded.');
    onExportLogged?.('JSON Project Backup');
  };

  return (
    <div className="h-full overflow-y-auto bg-[#f8fafc] px-4 sm:px-6 py-6 sm:py-8">
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Heading */}
        <div className="space-y-1 no-print pb-4 border-b border-slate-200">
          <h2 className="text-xl font-semibold tracking-tight text-slate-900">
            Reports & Exports
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            Export your Bill of Quantities for <strong className="text-slate-800">{project.name}</strong> as an Excel-compatible CSV, printable PDF summary, or JSON archive.
          </p>
        </div>

        {/* Feedback Banner */}
        {exportedMessage && (
          <div className="flex items-center gap-3 p-4 rounded-xl border border-teal-200 bg-teal-50/70 text-teal-900 text-sm no-print">
            <Check className="w-4 h-4 text-teal-700 shrink-0" />
            <span>{exportedMessage}</span>
          </div>
        )}

        {/* Primary Export Card */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6 no-print">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-slate-900">
                Bill of Quantities spreadsheet (CSV)
              </h2>
              <p className="text-sm text-slate-600">
                Opens in Microsoft Excel, Google Sheets, or Numbers with all quantities and totals.
              </p>
            </div>

            <button
              type="button"
              disabled={rows.length === 0}
              onClick={handleDownloadCsv}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-teal-700 hover:bg-teal-800 disabled:opacity-45 text-white text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Download className="w-4 h-4" />
              <span>Download BOQ (CSV)</span>
            </button>
          </div>

          <label className="flex items-center gap-2.5 text-xs text-slate-600 cursor-pointer pt-2 border-t border-slate-100">
            <input
              type="checkbox"
              checked={includeFormulas}
              onChange={e => setIncludeFormulas(e.target.checked)}
              className="rounded border-slate-300 text-teal-700 focus:ring-teal-600"
            />
            <span>Include detailed calculation workings, deductions, and repeat multipliers</span>
          </label>

          {/* Secondary Export Actions */}
          <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handlePrintPdf}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-medium transition-colors cursor-pointer"
            >
              <Printer className="w-4 h-4 text-slate-500" />
              <span>Print or save as PDF</span>
            </button>

            <button
              type="button"
              onClick={handleSaveBackup}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-medium transition-colors cursor-pointer"
            >
              <FileJson className="w-4 h-4 text-slate-500" />
              <span>Save project backup (JSON)</span>
            </button>
          </div>
        </div>

        {/* Clean Printable Project Summary */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 pb-4 border-b border-slate-200">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">{project.name}</h2>
              <p className="text-xs text-slate-500 mt-1">
                Drawing: {activeSheetTitle} · Scale {activeScaleRatio}
                {project.clientName ? ` · Client: ${project.clientName}` : ''}
              </p>
            </div>
            <div className="text-left sm:text-right">
              <div className="text-xs text-slate-500">Estimated Total ({currency.code})</div>
              <div className="text-2xl font-mono font-semibold text-slate-900 tabular-nums">
                {currency.symbol}
                {formatDim(summary.grandTotal, 2)}
              </div>
            </div>
          </div>

          {summary.trades.length === 0 ? (
            <p className="text-sm text-slate-500 py-4 text-center">
              No bill items have been measured yet. Go back to Step 4 to measure on your drawing.
            </p>
          ) : (
            <div className="space-y-3">
              <h3 className="text-xs font-semibold text-slate-500">Summary by section</h3>
              <div className="divide-y divide-slate-100">
                {summary.trades.map(item => (
                  <div
                    key={item.trade}
                    className="py-2.5 flex items-center justify-between gap-4 text-sm"
                  >
                    <div>
                      <span className="font-medium text-slate-900">{item.trade}</span>
                      <span className="text-xs text-slate-500 ml-2 tabular-nums">
                        ({item.count} {item.count === 1 ? 'item' : 'items'})
                      </span>
                    </div>
                    <span className="font-mono font-medium text-slate-900 tabular-nums">
                      {currency.symbol}
                      {formatDim(item.totalCost, 2)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer Navigation */}
        <div className="pt-2 flex flex-wrap items-center justify-between gap-4 no-print">
          <button
            type="button"
            onClick={onBackToBoQ}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Bill of Quantities</span>
          </button>

          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-teal-700 hover:text-teal-900 transition-colors cursor-pointer"
          >
            <Home className="w-4 h-4" />
            <span>Return to Projects</span>
          </button>
        </div>
      </div>
    </div>
  );
};
