import React, { useRef } from 'react';
import { AppSettings } from '../../types/takeoff';
import { SUPPORTED_CURRENCIES } from '../../utils/currency';
import { getStorageUsageBytes } from '../../utils/projectStorage';
import { Download, Upload, HardDrive, Keyboard, ShieldCheck } from 'lucide-react';

interface SettingsViewProps {
  settings: AppSettings;
  projectCount: number;
  onUpdateSettings: (next: AppSettings) => void;
  onExportWorkspaceBackup: () => void;
  onImportProjectFile: (file: File) => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  projectCount,
  onUpdateSettings,
  onExportWorkspaceBackup,
  onImportProjectFile
}) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const storageBytes = getStorageUsageBytes();
  const storageKb = (storageBytes / 1024).toFixed(1);

  return (
    <div className="h-full overflow-y-auto bg-[#f8fafc] px-4 sm:px-6 lg:px-8 py-6">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="pb-4 border-b border-slate-200">
          <h2 className="text-xl font-semibold tracking-tight text-slate-900">
            Workspace Settings
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
            Configure default measurement dimensions, autosave protection, and workspace backups.
          </p>
        </div>

        {/* Default Measurement & Project Settings */}
        <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <h3 className="text-sm font-semibold text-slate-900">Measurement Defaults</h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Default Project Currency
              </label>
              <select
                value={settings.defaultCurrencyCode}
                onChange={e =>
                  onUpdateSettings({ ...settings, defaultCurrencyCode: e.target.value })
                }
                className="w-full bg-white border border-slate-300 rounded-md px-3 py-2 text-slate-900 cursor-pointer"
              >
                {SUPPORTED_CURRENCIES.map(c => (
                  <option key={c.code} value={c.code}>
                    {c.code} — {c.name} ({c.symbol})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Default Wall Height (m)
              </label>
              <input
                type="number"
                min="0.5"
                max="20"
                step="0.1"
                value={settings.defaultWallHeight}
                onChange={e =>
                  onUpdateSettings({
                    ...settings,
                    defaultWallHeight: Math.max(0.5, parseFloat(e.target.value) || 2.8)
                  })
                }
                className="w-full border border-slate-300 rounded-md px-3 py-2 font-mono text-slate-900"
              />
            </div>

            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Default Wall Thickness (m)
              </label>
              <input
                type="number"
                min="0.05"
                max="2"
                step="0.01"
                value={settings.defaultWallThickness}
                onChange={e =>
                  onUpdateSettings({
                    ...settings,
                    defaultWallThickness: Math.max(0.05, parseFloat(e.target.value) || 0.23)
                  })
                }
                className="w-full border border-slate-300 rounded-md px-3 py-2 font-mono text-slate-900"
              />
            </div>

            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Default Floor Slab Thickness (m)
              </label>
              <input
                type="number"
                min="0.05"
                max="2"
                step="0.01"
                value={settings.defaultSlabThickness}
                onChange={e =>
                  onUpdateSettings({
                    ...settings,
                    defaultSlabThickness: Math.max(0.05, parseFloat(e.target.value) || 0.15)
                  })
                }
                className="w-full border border-slate-300 rounded-md px-3 py-2 font-mono text-slate-900"
              />
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100 space-y-2.5 text-xs">
            <label className="flex items-center justify-between gap-4 cursor-pointer">
              <div>
                <div className="font-medium text-slate-800">Snap to corners & orthogonal angles</div>
                <div className="text-slate-500">
                  Enable precision magnetic vertex and 90°/45° snapping by default on drawings.
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.snapEnabledByDefault}
                onChange={e =>
                  onUpdateSettings({ ...settings, snapEnabledByDefault: e.target.checked })
                }
                className="rounded border-slate-300 text-teal-700 focus:ring-teal-600 cursor-pointer"
              />
            </label>

            <label className="flex items-center justify-between gap-4 cursor-pointer">
              <div>
                <div className="font-medium text-slate-800">Verified automatic saving</div>
                <div className="text-slate-500">
                  Persist project changes to browser storage automatically with read-back verification.
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.autosaveEnabled}
                onChange={e =>
                  onUpdateSettings({ ...settings, autosaveEnabled: e.target.checked })
                }
                className="rounded border-slate-300 text-teal-700 focus:ring-teal-600 cursor-pointer"
              />
            </label>
          </div>
        </section>

        {/* Data Protection & Storage */}
        <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <HardDrive className="w-4 h-4 text-slate-500" />
              <h3 className="text-sm font-semibold text-slate-900">Data Protection & Storage</h3>
            </div>
            <span className="inline-flex items-center gap-1 text-xs text-emerald-700 font-medium">
              <ShieldCheck className="w-3.5 h-3.5" />
              {projectCount} projects · {storageKb} KB stored locally
            </span>
          </div>

          <p className="text-xs text-slate-600 leading-relaxed">
            Projects, measurements, custom rates, and settings are stored locally in your browser.
            Export a JSON archive regularly if you want to transfer work between devices or keep an
            offline archive.
          </p>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onExportWorkspaceBackup}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download Full Workspace Backup (JSON)</span>
            </button>

            <input
              ref={fileRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={e => {
                const file = e.target.files?.[0];
                if (file) onImportProjectFile(file);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Import Project Backup (JSON)</span>
            </button>
          </div>
        </section>

        {/* Keyboard Shortcuts Reference */}
        <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Keyboard className="w-4 h-4 text-slate-500" />
            <h3 className="text-sm font-semibold text-slate-900">Keyboard Shortcuts</h3>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
            {[
              ['Ctrl / Cmd + Z', 'Undo last measurement change'],
              ['Ctrl / Cmd + Shift + Z', 'Redo measurement change'],
              ['Esc', 'Return to Select tool / exit full-screen'],
              ['1 / 2 / 3 / 4', 'Select / Wall / Area / Count tool'],
              ['Double-click table row name', 'Inline edit description & specification'],
              ['Click unit rate', 'Inline edit rate with instant recalculation']
            ].map(([keys, desc]) => (
              <div
                key={keys}
                className="flex items-center justify-between gap-3 py-1.5 px-2.5 rounded bg-slate-50 border border-slate-100"
              >
                <span className="text-slate-600">{desc}</span>
                <kbd className="font-mono text-[11px] font-semibold text-slate-800 bg-white border border-slate-300 rounded px-1.5 py-0.5 whitespace-nowrap">
                  {keys}
                </kbd>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
