import React from 'react';
import { WorkflowStep } from '../types/takeoff';
import { ArrowLeft, Check, Pencil } from 'lucide-react';

export interface StepDefinition {
  id: 'upload' | 'scale' | 'takeoff';
  number: number;
  label: string;
  shortLabel: string;
}

export const WORKFLOW_STEPS: StepDefinition[] = [
  { id: 'upload', number: 1, label: 'Drawing', shortLabel: 'Drawing' },
  { id: 'scale', number: 2, label: 'Scale Confirmation', shortLabel: 'Scale' },
  { id: 'takeoff', number: 3, label: 'Quantity Takeoff', shortLabel: 'Takeoff' }
];

interface WorkflowHeaderProps {
  projectName: string;
  currentStep: WorkflowStep;
  hasDrawing: boolean;
  scaleConfirmed: boolean;
  measurementCount: number;
  onSelectStep: (step: WorkflowStep) => void;
  onEditProjectDetails?: () => void;
  onBackHome: () => void;
}

export const WorkflowHeader: React.FC<WorkflowHeaderProps> = ({
  projectName,
  currentStep,
  hasDrawing,
  scaleConfirmed,
  measurementCount,
  onSelectStep,
  onEditProjectDetails,
  onBackHome
}) => {
  const normalizedStep: 'upload' | 'scale' | 'takeoff' | 'project' =
    currentStep === 'measure' || currentStep === 'boq' || currentStep === 'export'
      ? 'takeoff'
      : currentStep;

  const showStepper = normalizedStep !== 'project';
  const currentIdx = WORKFLOW_STEPS.findIndex(s => s.id === normalizedStep);

  const isStepCompleted = (step: StepDefinition['id']): boolean => {
    switch (step) {
      case 'upload':
        return hasDrawing;
      case 'scale':
        return hasDrawing && scaleConfirmed;
      case 'takeoff':
        return measurementCount > 0;
    }
  };

  const canNavigateTo = (step: StepDefinition['id']): boolean => {
    if (step === 'upload') return true;
    if (!hasDrawing) return false;
    if (step === 'scale') return true;
    return scaleConfirmed;
  };

  return (
    <header className="bg-white border-b border-slate-200 shrink-0 z-30 no-print">
      {/* Top Row: Back to Projects + Project Name */}
      <div className="h-12 px-4 sm:px-6 flex items-center justify-between gap-4 border-b border-slate-100">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Projects</span>
          </button>

          <span className="text-slate-300" aria-hidden="true">
            /
          </span>

          <div className="flex items-center gap-1.5 min-w-0">
            <span className="text-sm font-semibold text-slate-900 truncate">
              {projectName || 'New Project'}
            </span>
            {showStepper && onEditProjectDetails && (
              <button
                type="button"
                onClick={onEditProjectDetails}
                title="Edit project details"
                aria-label="Edit project details"
                className="p-1 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
              >
                <Pencil className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>

        <span className="text-xs text-slate-400 hidden sm:inline whitespace-nowrap shrink-0">
          Saved automatically
        </span>
      </div>

      {/* Clean 3-Step Progress Bar (Desktop & Mobile) */}
      {showStepper && (
        <nav aria-label="Takeoff progress" className="px-4 sm:px-6 py-2.5 bg-slate-50/70">
          <ol className="max-w-3xl mx-auto flex items-center justify-between gap-2 sm:gap-3">
            {WORKFLOW_STEPS.map((step, index) => {
              const isActive = step.id === normalizedStep;
              const completed = isStepCompleted(step.id) && index < currentIdx;
              const enabled = canNavigateTo(step.id);

              return (
                <li key={step.id} className="flex items-center flex-1 last:flex-none">
                  <button
                    type="button"
                    disabled={!enabled}
                    onClick={() => enabled && onSelectStep(step.id)}
                    aria-current={isActive ? 'step' : undefined}
                    className={`flex items-center gap-2 text-xs sm:text-sm transition-colors whitespace-nowrap shrink-0 ${
                      enabled ? 'cursor-pointer' : 'cursor-not-allowed opacity-45'
                    } ${
                      isActive
                        ? 'text-teal-800 font-semibold'
                        : completed
                        ? 'text-slate-800 hover:text-teal-700 font-medium'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <span
                      className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-mono tabular-nums transition-colors ${
                        isActive
                          ? 'bg-teal-700 text-white'
                          : completed
                          ? 'bg-teal-100 text-teal-800'
                          : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {completed ? <Check className="w-3.5 h-3.5" strokeWidth={2.5} /> : step.number}
                    </span>
                    <span className="hidden sm:inline">{step.label}</span>
                    <span className="sm:hidden">{step.shortLabel}</span>
                  </button>

                  {index < WORKFLOW_STEPS.length - 1 && (
                    <div
                      className={`h-px flex-1 mx-2 sm:mx-4 ${
                        index < currentIdx ? 'bg-teal-400' : 'bg-slate-200'
                      }`}
                      aria-hidden="true"
                    />
                  )}
                </li>
              );
            })}
          </ol>
        </nav>
      )}
    </header>
  );
};
