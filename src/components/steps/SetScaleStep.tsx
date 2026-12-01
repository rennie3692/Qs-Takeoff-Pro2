import React, { useState, useEffect } from 'react';
import { DrawingSheet, ScaleZone } from '../../types/takeoff';
import { BlueprintCanvas } from '../BlueprintCanvas';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  AlertTriangle,
  Ruler,
  ChevronDown,
  ChevronUp,
  Loader2,
  RefreshCw
} from 'lucide-react';

interface SetScaleStepProps {
  sheet: DrawingSheet;
  activeScale: ScaleZone;
  scaleConfirmed: boolean;
  scaleMethod?: 'calibrated' | 'standard' | 'custom' | 'auto';
  scaleCheckStatus?: 'idle' | 'checking' | 'reliable' | 'needs_confirmation' | 'error';
  scaleCheckSummary?: string;
  detectedScaleRatio?: string;
  isTransformingSheet?: boolean;
  onRecheckScale?: () => void;
  onApplyScale: (
    ratio: string,
    pixelsPerMeter: number,
    method: 'standard' | 'custom'
  ) => void;
  onCalibrateZone: (zoneId: string, measuredPx: number, realMeters: number, ratio?: string) => void;
  onChangePage: (sheetId: string, pageNum: number) => void;
  onRotateSheet?: (delta: 90 | -90) => void;
  onBack: () => void;
  onContinue: () => void;
}

const STANDARD_SCALES = [
  { ratio: '1:50', px: 80, label: 'Detailed room plan' },
  { ratio: '1:100', px: 40, label: 'Standard floor plan' },
  { ratio: '1:200', px: 20, label: 'Large building plan' },
  { ratio: '1:500', px: 8, label: 'Site layout' },
  { ratio: '1:20', px: 120, label: 'Construction detail' }
];

export const SetScaleStep: React.FC<SetScaleStepProps> = ({
  sheet,
  activeScale,
  scaleConfirmed,
  scaleMethod,
  scaleCheckStatus = 'idle',
  scaleCheckSummary,
  detectedScaleRatio,
  isTransformingSheet = false,
  onRecheckScale,
  onApplyScale,
  onCalibrateZone,
  onChangePage,
  onRotateSheet,
  onBack,
  onContinue
}) => {
  const [isCalibratingOnDrawing, setIsCalibratingOnDrawing] = useState(false);
  const [showManualAdjustment, setShowManualAdjustment] = useState(!scaleConfirmed);
  const [showCustomScale, setShowCustomScale] = useState(false);
  const [customDenom, setCustomDenom] = useState('100');
  const [feedback, setFeedback] = useState<string | null>(null);

  const isCheckingScale = scaleCheckStatus === 'checking';

  // Keep manual controls collapsed when scale is already reliably established on arrival
  useEffect(() => {
    setIsCalibratingOnDrawing(false);
    setFeedback(null);
    setShowManualAdjustment(!scaleConfirmed);
  }, [sheet.id, sheet.currentPage]);

  // If auto-check finishes and still needs confirmation, open controls automatically
  useEffect(() => {
    if (!isCheckingScale && !scaleConfirmed) {
      setShowManualAdjustment(true);
    }
  }, [isCheckingScale, scaleConfirmed]);

  const handleSelectStandard = (ratio: string, px: number) => {
    setIsCalibratingOnDrawing(false);
    onApplyScale(ratio, px, 'standard');
    setFeedback(`Scale confirmed at ${ratio}.`);
  };

  const handleApplyCustomRatio = () => {
    const denom = parseFloat(customDenom);
    if (!isNaN(denom) && denom > 0) {
      const px = Math.max(1, Math.round((4000 / denom) * 10) / 10);
      setIsCalibratingOnDrawing(false);
      onApplyScale(`1:${denom}`, px, 'custom');
      setFeedback(`Scale confirmed at 1:${denom}.`);
    }
  };

  const methodDescription =
    scaleMethod === 'auto'
      ? 'Verified automatically'
      : scaleMethod === 'calibrated'
      ? 'Measured on drawing'
      : scaleMethod === 'custom'
      ? 'Custom scale'
      : 'Standard scale';

  return (
    <div className="h-full flex flex-col lg:flex-row bg-[#f8fafc] overflow-hidden">
      {/* Left: Plain-English Guided Scale Panel */}
      <div className="w-full lg:w-[410px] xl:w-[440px] bg-white border-b lg:border-b-0 lg:border-r border-slate-200 flex flex-col shrink-0 max-h-[58vh] lg:max-h-full">
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
          {/* Heading & Plain-Language Explanation */}
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-teal-700">Step 2 of 3</p>
            <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900">
              Confirm drawing scale
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              Scale tells the app how big things are in real life, so every wall, room, and area is
              measured accurately.
            </p>
          </div>

          {/* Automatic Check State */}
          {isCheckingScale && (
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-start gap-3">
              <Loader2 className="w-5 h-5 text-teal-700 animate-spin shrink-0 mt-0.5" />
              <div className="space-y-1">
                <div className="text-sm font-semibold text-slate-900">
                  Checking drawing scale...
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Looking for a printed scale or labeled dimension line on {sheet.title}.
                </p>
              </div>
            </div>
          )}

          {/* Scale Confirmed State (Auto-verified OR User-confirmed) */}
          {!isCheckingScale && scaleConfirmed && (
            <div className="p-4 rounded-xl bg-teal-50/70 border border-teal-200 space-y-2.5">
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="w-5 h-5 text-teal-700 shrink-0 mt-0.5" />
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="text-sm font-semibold text-teal-950">
                    {scaleMethod === 'auto'
                      ? 'Scale established automatically'
                      : 'Scale confirmed'}
                  </div>
                  <p className="text-xs text-teal-900 leading-relaxed">
                    {scaleCheckSummary ||
                      'Your drawing scale is ready. You can continue straight to Quantity Takeoff.'}
                  </p>
                </div>
              </div>

              <div className="flex items-baseline justify-between gap-3 pt-2 border-t border-teal-200/70">
                <span className="text-lg font-mono font-semibold text-slate-900 tabular-nums">
                  {activeScale.ratio}
                </span>
                <span className="text-xs text-slate-700">{methodDescription}</span>
              </div>
            </div>
          )}

          {/* Needs Confirmation State (Clear, calm guidance) */}
          {!isCheckingScale && !scaleConfirmed && (
            <div className="p-4 rounded-xl bg-amber-50/80 border border-amber-200 space-y-2">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <div className="text-sm font-semibold text-amber-950">
                    Please confirm the scale
                  </div>
                  <p className="text-xs text-amber-900 leading-relaxed">
                    {scaleCheckSummary ||
                      'We could not verify the exact scale automatically. Confirm it using either option below.'}
                  </p>
                </div>
              </div>

              {scaleCheckStatus === 'error' && onRecheckScale && sheet.url && (
                <div className="pl-7">
                  <button
                    type="button"
                    onClick={onRecheckScale}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-900 underline underline-offset-2 hover:text-amber-950 cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Check automatically again</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {feedback && (
            <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-xs font-medium text-slate-800">
              <Check className="w-3.5 h-3.5 text-teal-700 shrink-0" />
              <span>{feedback}</span>
            </div>
          )}

          {/* Progressive disclosure toggle when scale is already confirmed */}
          {!isCheckingScale && scaleConfirmed && (
            <div className="pt-1">
              <button
                type="button"
                onClick={() => setShowManualAdjustment(v => !v)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                {showManualAdjustment ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
                <span>Need to adjust or change the scale?</span>
              </button>
            </div>
          )}

          {/* Simple Calibration / Standard Scale Options (Hidden by default when already confirmed) */}
          {!isCheckingScale && showManualAdjustment && (
            <div className="space-y-5 pt-1">
              {/* Option 1: Measure a known length */}
              <div className="space-y-2">
                <div className="flex items-baseline justify-between gap-2">
                  <h2 className="text-sm font-semibold text-slate-900">
                    Option 1: Measure one known length
                  </h2>
                  <span className="text-xs font-medium text-teal-700 shrink-0">Recommended</span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Click the start and end of any wall or dimension on the drawing, then type its
                  real length.
                </p>
                <button
                  type="button"
                  onClick={() => setIsCalibratingOnDrawing(v => !v)}
                  className={`w-full py-2.5 px-4 rounded-lg border text-sm font-medium transition-colors flex items-center justify-center gap-2 cursor-pointer ${
                    isCalibratingOnDrawing
                      ? 'border-amber-500 bg-amber-50 text-amber-900'
                      : 'border-slate-300 bg-white hover:bg-slate-50 text-slate-900'
                  }`}
                >
                  <Ruler className="w-4 h-4" />
                  <span>
                    {isCalibratingOnDrawing ? 'Cancel measuring' : 'Measure on drawing'}
                  </span>
                </button>
                {isCalibratingOnDrawing && (
                  <p className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-lg p-2.5">
                    Click point 1 and point 2 on the drawing to the right, then enter the real length.
                  </p>
                )}
              </div>

              {/* Option 2: Pick a standard printed scale */}
              <div className="space-y-2 pt-3 border-t border-slate-100">
                <h2 className="text-sm font-semibold text-slate-900">
                  Option 2: Choose a printed scale
                </h2>
                <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden bg-white">
                  {STANDARD_SCALES.map(item => {
                    const isSelected = scaleConfirmed && activeScale.ratio === item.ratio;
                    const isDetectedHint = !scaleConfirmed && detectedScaleRatio === item.ratio;

                    return (
                      <button
                        key={item.ratio}
                        type="button"
                        onClick={() => handleSelectStandard(item.ratio, item.px)}
                        className={`w-full px-3.5 py-2.5 flex items-center justify-between text-left transition-colors cursor-pointer ${
                          isSelected ? 'bg-teal-50/70' : 'hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                            {item.ratio}
                          </span>
                          <span className="text-xs text-slate-600 truncate">{item.label}</span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {isDetectedHint && (
                            <span className="text-xs font-medium text-teal-700">
                              Found on plan
                            </span>
                          )}
                          {isSelected && <Check className="w-4 h-4 text-teal-700" />}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Progressive Disclosure: Custom scale */}
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => setShowCustomScale(v => !v)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  {showCustomScale ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                  <span>Enter another scale ratio</span>
                </button>

                {showCustomScale && (
                  <div className="mt-2.5 p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center gap-2">
                    <span className="text-sm font-mono text-slate-600">1 :</span>
                    <input
                      type="number"
                      min="1"
                      max="5000"
                      value={customDenom}
                      onChange={e => setCustomDenom(e.target.value)}
                      className="w-24 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-mono text-slate-900 focus:outline-none focus:border-teal-700 tabular-nums"
                    />
                    <button
                      type="button"
                      onClick={handleApplyCustomRatio}
                      className="px-3.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-medium text-slate-800 cursor-pointer"
                    >
                      Confirm
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Obvious Back & Continue Footer */}
        <div className="p-4 sm:px-6 border-t border-slate-200 bg-white space-y-2 shrink-0">
          {!isCheckingScale && !scaleConfirmed && (
            <p className="text-xs text-amber-800">
              Confirm the drawing scale above to continue.
            </p>
          )}
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back</span>
            </button>

            <button
              type="button"
              disabled={!scaleConfirmed || isCheckingScale || isTransformingSheet}
              onClick={onContinue}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-teal-700 hover:bg-teal-800 disabled:opacity-45 disabled:cursor-not-allowed text-white text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              <span>Continue to Takeoff</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Right: Clean Interactive Drawing Preview */}
      <div className="flex-1 relative min-h-[280px] bg-slate-100 overflow-hidden">
        <BlueprintCanvas
          sheet={sheet}
          activeRevision="RevA"
          scaleZones={sheet.scaleZones?.length ? sheet.scaleZones : [activeScale]}
          measurements={[]}
          selectedMeasurementId={null}
          activeTool={isCalibratingOnDrawing ? 'calibrate' : 'select'}
          activeFolderId=""
          onSelectMeasurement={() => {}}
          onCompleteMeasurement={() => {}}
          onUpdateMeasurement={() => {}}
          onCalibrateZone={(zoneId, measuredPx, realMeters, ratio) => {
            onCalibrateZone(zoneId, measuredPx, realMeters, ratio);
            setIsCalibratingOnDrawing(false);
            setFeedback(`Scale confirmed from ${realMeters.toFixed(2)} m line.`);
          }}
          onCancelCalibrate={() => setIsCalibratingOnDrawing(false)}
          isMagnetEnabled={true}
          isMagnifierEnabled={false}
          onToggleMagnet={() => {}}
          onToggleMagnifier={() => {}}
          onChangePage={onChangePage}
          onRotateSheet={sheet.url ? onRotateSheet : undefined}
          simplifiedHud={true}
        />

        {isTransformingSheet && (
          <div className="absolute inset-0 bg-white/75 backdrop-blur-[1px] z-40 flex flex-col items-center justify-center gap-2 text-slate-800">
            <Loader2 className="w-6 h-6 text-teal-700 animate-spin" />
            <span className="text-xs font-medium">Updating drawing view...</span>
          </div>
        )}
      </div>
    </div>
  );
};
