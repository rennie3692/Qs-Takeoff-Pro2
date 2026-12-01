import React, { useState } from 'react';
import { ProjectCategory } from '../../types/takeoff';
import { SUPPORTED_CURRENCIES, CurrencyConfig } from '../../utils/currency';
import { ArrowRight, ChevronDown, ChevronUp } from 'lucide-react';

interface ProjectDetailsStepProps {
  name: string;
  category: ProjectCategory;
  currencyCode: string;
  clientName: string;
  location: string;
  isNewProject: boolean;
  onSaveAndContinue: (details: {
    name: string;
    category: ProjectCategory;
    currencyCode: string;
    clientName: string;
    location: string;
  }) => void;
  onCancel?: () => void;
}

const CATEGORIES: { id: ProjectCategory; label: string; hint: string }[] = [
  { id: 'Residential', label: 'Residential', hint: 'Houses, apartments, extensions' },
  { id: 'Commercial', label: 'Commercial', hint: 'Offices, retail, mixed-use' },
  { id: 'Architectural', label: 'Architectural', hint: 'Floor plans, walls, finishes' },
  { id: 'Structural', label: 'Structural', hint: 'Foundations, slabs, frames' }
];

export const ProjectDetailsStep: React.FC<ProjectDetailsStepProps> = ({
  name,
  category,
  currencyCode,
  clientName,
  location,
  isNewProject,
  onSaveAndContinue,
  onCancel
}) => {
  const [projectName, setProjectName] = useState(name);
  const [projectCategory, setProjectCategory] = useState<ProjectCategory>(category);
  const [currency, setCurrency] = useState(currencyCode);
  const [client, setClient] = useState(clientName);
  const [siteLocation, setSiteLocation] = useState(location);
  const [showOptional, setShowOptional] = useState(Boolean(clientName || location));
  const [error, setError] = useState<string | null>(null);

  const selectedCurr: CurrencyConfig =
    SUPPORTED_CURRENCIES.find(c => c.code === currency) || SUPPORTED_CURRENCIES[0];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectName.trim()) {
      setError('Please enter a project name so you can find it later.');
      return;
    }
    setError(null);
    onSaveAndContinue({
      name: projectName.trim(),
      category: projectCategory,
      currencyCode: currency,
      clientName: client.trim(),
      location: siteLocation.trim()
    });
  };

  return (
    <div className="h-full overflow-y-auto bg-[#f8fafc] px-4 sm:px-6 py-8 sm:py-12">
      <div className="max-w-xl mx-auto space-y-8">
        <div className="space-y-2">
          <p className="text-xs font-medium text-teal-700">
            {isNewProject ? 'New Project' : 'Project Setup'}
          </p>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900">
            {isNewProject ? 'Create your project' : 'Project details'}
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            Give your takeoff a clear name and choose the currency for your cost estimate. You can
            update these details at any time.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
          {/* Project Name */}
          <div className="space-y-1.5">
            <label htmlFor="project-name" className="block text-sm font-medium text-slate-900">
              Project name
            </label>
            <input
              id="project-name"
              type="text"
              autoFocus
              value={projectName}
              onChange={e => {
                setProjectName(e.target.value);
                if (error) setError(null);
              }}
              placeholder="e.g. Riverside Duplex — Ground Floor"
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-teal-700 focus:ring-2 focus:ring-teal-700/15"
            />
            {error && <p className="text-xs text-rose-600">{error}</p>}
          </div>

          {/* Project Type */}
          <div className="space-y-2">
            <label className="block text-sm font-medium text-slate-900">Project type</label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {CATEGORIES.map(cat => {
                const isSelected = projectCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setProjectCategory(cat.id)}
                    className={`p-3 rounded-lg border text-left transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-teal-700 bg-teal-50/50 text-slate-900'
                        : 'border-slate-200 bg-white hover:border-slate-300 text-slate-700'
                    }`}
                  >
                    <div className="text-sm font-medium">{cat.label}</div>
                    <div className="text-xs text-slate-500 mt-0.5">{cat.hint}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Currency */}
          <div className="space-y-1.5">
            <label htmlFor="project-currency" className="block text-sm font-medium text-slate-900">
              Currency for cost estimate
            </label>
            <select
              id="project-currency"
              value={currency}
              onChange={e => setCurrency(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:border-teal-700 focus:ring-2 focus:ring-teal-700/15 cursor-pointer"
            >
              {SUPPORTED_CURRENCIES.map(curr => (
                <option key={curr.code} value={curr.code}>
                  {curr.name} ({curr.symbol} {curr.code})
                </option>
              ))}
            </select>
            <p className="text-xs text-slate-500">
              Rates and totals will appear in {selectedCurr.name} ({selectedCurr.symbol}).
            </p>
          </div>

          {/* Progressive Disclosure: Optional Details */}
          <div className="pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setShowOptional(!showOptional)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              {showOptional ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
              <span>Add optional client or site details</span>
            </button>

            {showOptional && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-4">
                <div className="space-y-1.5">
                  <label htmlFor="client-name" className="block text-xs font-medium text-slate-700">
                    Client name (optional)
                  </label>
                  <input
                    id="client-name"
                    type="text"
                    value={client}
                    onChange={e => setClient(e.target.value)}
                    placeholder="e.g. Meridian Homes"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-teal-700"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="site-location" className="block text-xs font-medium text-slate-700">
                    Site location (optional)
                  </label>
                  <input
                    id="site-location"
                    type="text"
                    value={siteLocation}
                    onChange={e => setSiteLocation(e.target.value)}
                    placeholder="e.g. Plot 14, West End"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-teal-700"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Single Primary Action */}
          <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-4">
            {onCancel ? (
              <button
                type="button"
                onClick={onCancel}
                className="text-sm font-medium text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
              >
                Cancel
              </button>
            ) : (
              <div />
            )}

            <button
              type="submit"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              <span>Continue to Upload Drawing</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
