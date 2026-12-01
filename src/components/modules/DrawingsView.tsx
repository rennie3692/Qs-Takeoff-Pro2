import React, { useState, useEffect } from 'react';
import { DrawingSheet, ScaleZone } from '../../types/takeoff';
import { UploadDrawingStep } from '../steps/UploadDrawingStep';
import { SetScaleStep } from '../steps/SetScaleStep';
import { FileImage, Ruler, CheckCircle2, AlertCircle } from 'lucide-react';

interface DrawingsViewProps {
  sheets: DrawingSheet[];
  activeSheetId: string;
  currentSheet?: DrawingSheet;
  activeScale: ScaleZone;
  scaleConfirmed: boolean;
  isUploading: boolean;
  uploadProgressPercent: number;
  uploadProgressText: string;
  uploadingFileName?: string;
  uploadingFileSize?: string;
  slowProcessingMessage?: string | null;
  uploadError: string | null;
  failedUploadFile: File | null;
  uploadSuccessMessage: string | null;
  isTransformingSheet: boolean;
  initialSubTab?: 'sheets' | 'scale';
  onUploadFile: (file: File) => void;
  onRetryUpload: () => void;
  onDismissFailedFile: () => void;
  onSelectSheet: (sheetId: string) => void;
  onAddSampleSheet: (sheet: DrawingSheet) => void;
  onRemoveSheet: (sheetId: string) => void;
  onChangePage: (sheetId: string, pageNum: number) => void;
  onRotateSheet: (sheetId: string, delta: 90 | -90) => void;
  onRecheckScale: () => void;
  onApplyScale: (ratio: string, pixelsPerMeter: number, method: 'standard' | 'custom' | 'calibrated') => void;
  onCalibrateZone: (zoneId: string, measuredPx: number, realMeters: number, ratio?: string) => void;
  onContinueToTakeoff: () => void;
  onBackToProjects: () => void;
}

export const DrawingsView: React.FC<DrawingsViewProps> = ({
  sheets,
  activeSheetId,
  currentSheet,
  activeScale,
  scaleConfirmed,
  isUploading,
  uploadProgressPercent,
  uploadProgressText,
  uploadingFileName,
  uploadingFileSize,
  slowProcessingMessage,
  uploadError,
  failedUploadFile,
  uploadSuccessMessage,
  isTransformingSheet,
  initialSubTab = 'sheets',
  onUploadFile,
  onRetryUpload,
  onDismissFailedFile,
  onSelectSheet,
  onAddSampleSheet,
  onRemoveSheet,
  onChangePage,
  onRotateSheet,
  onRecheckScale,
  onApplyScale,
  onCalibrateZone,
  onContinueToTakeoff,
  onBackToProjects
}) => {
  const [subTab, setSubTab] = useState<'sheets' | 'scale'>(initialSubTab);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  // If scale tab is chosen without any sheet, fall back to sheets tab
  const effectiveTab = subTab === 'scale' && !currentSheet ? 'sheets' : subTab;

  return (
    <div className="h-full flex flex-col bg-[#f8fafc] overflow-hidden">
      {/* Sub-navigation bar */}
      <div className="bg-white border-b border-slate-200 px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="inline-flex items-center gap-1 border border-slate-200 rounded-md p-0.5 bg-slate-50">
          <button
            type="button"
            onClick={() => setSubTab('sheets')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium transition-colors cursor-pointer ${
              effectiveTab === 'sheets'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <FileImage className="w-3.5 h-3.5" />
            <span>1. Drawing Sheets ({sheets.length})</span>
          </button>

          <button
            type="button"
            disabled={!currentSheet}
            onClick={() => setSubTab('scale')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
              effectiveTab === 'scale'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Ruler className="w-3.5 h-3.5" />
            <span>2. Scale Confirmation</span>
            {currentSheet &&
              (scaleConfirmed ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              ) : (
                <AlertCircle className="w-3.5 h-3.5 text-amber-600" />
              ))}
          </button>
        </div>

        {currentSheet && (
          <div className="text-xs text-slate-500">
            Active sheet: <span className="font-medium text-slate-800">{currentSheet.title}</span> ·{' '}
            Scale{' '}
            <span className="font-mono font-medium text-slate-800">{activeScale.ratio}</span>{' '}
            {scaleConfirmed ? (
              <span className="text-emerald-700 font-medium">(Confirmed)</span>
            ) : (
              <span className="text-amber-700 font-medium">(Needs confirmation)</span>
            )}
          </div>
        )}
      </div>

      {/* Main Content */}
      <div className="flex-1 overflow-hidden">
        {effectiveTab === 'sheets' ? (
          <UploadDrawingStep
            sheets={sheets}
            activeSheetId={activeSheetId}
            isUploading={isUploading}
            uploadProgressPercent={uploadProgressPercent}
            uploadProgressText={uploadProgressText}
            uploadingFileName={uploadingFileName}
            uploadingFileSize={uploadingFileSize}
            slowProcessingMessage={slowProcessingMessage}
            uploadError={uploadError}
            failedUploadFile={failedUploadFile}
            uploadSuccessMessage={uploadSuccessMessage}
            isTransformingSheet={isTransformingSheet}
            onUploadFile={onUploadFile}
            onRetryUpload={onRetryUpload}
            onDismissFailedFile={onDismissFailedFile}
            onSelectSheet={onSelectSheet}
            onAddSampleSheet={onAddSampleSheet}
            onRemoveSheet={onRemoveSheet}
            onChangePage={onChangePage}
            onRotateSheet={onRotateSheet}
            onBack={onBackToProjects}
            onContinue={() => setSubTab('scale')}
          />
        ) : currentSheet ? (
          <SetScaleStep
            sheet={currentSheet}
            activeScale={activeScale}
            scaleConfirmed={scaleConfirmed}
            scaleMethod={currentSheet.scaleMethod}
            scaleCheckStatus={currentSheet.scaleCheckStatus}
            scaleCheckSummary={currentSheet.scaleCheckSummary}
            detectedScaleRatio={currentSheet.detectedScaleRatio}
            isTransformingSheet={isTransformingSheet}
            onRecheckScale={onRecheckScale}
            onApplyScale={onApplyScale}
            onCalibrateZone={onCalibrateZone}
            onChangePage={onChangePage}
            onRotateSheet={delta => onRotateSheet(currentSheet.id, delta)}
            onBack={() => setSubTab('sheets')}
            onContinue={onContinueToTakeoff}
          />
        ) : null}
      </div>
    </div>
  );
};
