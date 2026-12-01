import React, { useRef, useState, useEffect } from 'react';
import { DrawingSheet } from '../../types/takeoff';
import { SAMPLE_SHEETS } from '../../data/sampleDrawings';
import { BlueprintCanvas } from '../BlueprintCanvas';
import {
  Upload,
  CheckCircle2,
  ArrowRight,
  ArrowLeft,
  AlertCircle,
  Loader2,
  Trash2,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  RotateCw,
  Maximize2,
  RefreshCw,
  Clock
} from 'lucide-react';

interface UploadDrawingStepProps {
  sheets: DrawingSheet[];
  activeSheetId: string;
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
  onUploadFile: (file: File) => void;
  onRetryUpload: () => void;
  onDismissFailedFile: () => void;
  onSelectSheet: (sheetId: string) => void;
  onAddSampleSheet: (sheet: DrawingSheet) => void;
  onRemoveSheet: (sheetId: string) => void;
  onChangePage: (sheetId: string, pageNum: number) => void;
  onRotateSheet: (sheetId: string, delta: 90 | -90) => void;
  onBack: () => void;
  onContinue: () => void;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const UploadDrawingStep: React.FC<UploadDrawingStepProps> = ({
  sheets,
  activeSheetId,
  isUploading,
  uploadProgressPercent,
  uploadProgressText,
  uploadingFileName,
  uploadingFileSize,
  slowProcessingMessage,
  uploadError,
  failedUploadFile,
  isTransformingSheet,
  onUploadFile,
  onRetryUpload,
  onDismissFailedFile,
  onSelectSheet,
  onAddSampleSheet,
  onRemoveSheet,
  onChangePage,
  onRotateSheet,
  onBack,
  onContinue
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [showSamples, setShowSamples] = useState(false);

  // Preview Zoom & Pan state (for uploaded PDF/image sheets)
  const [previewZoom, setPreviewZoom] = useState<number>(1);
  const [previewPan, setPreviewPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isPanningPreview, setIsPanningPreview] = useState(false);
  const panStartRef = useRef<{ x: number; y: number; originX: number; originY: number } | null>(
    null
  );

  const activeSheet = sheets.find(s => s.id === activeSheetId) || sheets[0];

  useEffect(() => {
    setPreviewZoom(1);
    setPreviewPan({ x: 0, y: 0 });
  }, [activeSheet?.id, activeSheet?.currentPage, activeSheet?.rotation]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onUploadFile(file);
      e.target.value = '';
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (isUploading) return;
    const file = e.dataTransfer.files?.[0];
    if (file) {
      onUploadFile(file);
    }
  };

  const handleZoomIn = () => setPreviewZoom(z => Math.min(4, Math.round((z + 0.25) * 100) / 100));
  const handleZoomOut = () =>
    setPreviewZoom(z => {
      const next = Math.max(0.5, Math.round((z - 0.25) * 100) / 100);
      if (next <= 1) setPreviewPan({ x: 0, y: 0 });
      return next;
    });
  const handleResetView = () => {
    setPreviewZoom(1);
    setPreviewPan({ x: 0, y: 0 });
  };

  const handlePreviewWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.15 : -0.15;
    setPreviewZoom(z => {
      const next = Math.min(4, Math.max(0.5, Math.round((z + delta) * 100) / 100));
      if (next <= 1) setPreviewPan({ x: 0, y: 0 });
      return next;
    });
  };

  const handlePreviewPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (previewZoom <= 1) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsPanningPreview(true);
    panStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      originX: previewPan.x,
      originY: previewPan.y
    };
  };

  const handlePreviewPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isPanningPreview || !panStartRef.current) return;
    setPreviewPan({
      x: panStartRef.current.originX + (e.clientX - panStartRef.current.x),
      y: panStartRef.current.originY + (e.clientY - panStartRef.current.y)
    });
  };

  const handlePreviewPointerUp = () => {
    setIsPanningPreview(false);
    panStartRef.current = null;
  };

  const hasMultiPage = Boolean(activeSheet && (activeSheet.pageCount || 1) > 1);
  const currentPage = activeSheet?.currentPage || 1;
  const pageCount = activeSheet?.pageCount || 1;
  const isUploadedSheet = Boolean(activeSheet?.url);
  const displayFileName = activeSheet?.rawFile?.name || activeSheet?.title || '';

  return (
    <div className="h-full overflow-y-auto bg-[#f8fafc] px-4 sm:px-6 py-6 sm:py-8">
      <div className={`${activeSheet ? 'max-w-5xl' : 'max-w-2xl'} mx-auto space-y-6`}>
        {/* Hidden shared file input */}
        <input
          ref={inputRef}
          type="file"
          accept=".pdf,image/png,image/jpeg,image/webp,image/svg+xml"
          onChange={handleFileChange}
          className="hidden"
        />

        {/* Step Heading */}
        <div className="space-y-1">
          <p className="text-xs font-medium text-teal-700">Step 1 of 3</p>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900">
            {activeSheet ? 'Check your drawing' : 'Upload your drawing'}
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed max-w-2xl">
            {activeSheet
              ? 'Make sure the right page is showing and upright. When it looks good, continue to confirm the scale.'
              : 'Upload a PDF or image of your floor plan, elevation, or site layout to begin.'}
          </p>
        </div>

        {/* Upload Processing Progress Card (Shown cleanly while uploading) */}
        {isUploading && (
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <Loader2 className="w-4 h-4 text-teal-700 animate-spin shrink-0" />
                <span className="text-sm font-semibold text-slate-900 truncate">
                  {uploadingFileName || 'Preparing drawing'}
                </span>
              </div>
              <span className="text-xs font-mono font-semibold text-teal-800 tabular-nums shrink-0">
                {Math.max(5, Math.min(100, uploadProgressPercent))}%
              </span>
            </div>

            <div
              role="progressbar"
              aria-valuenow={uploadProgressPercent}
              aria-valuemin={0}
              aria-valuemax={100}
              className="h-2 w-full rounded-full bg-slate-200 overflow-hidden"
            >
              <div
                className="h-full bg-teal-700 transition-all duration-300 ease-out"
                style={{ width: `${Math.max(8, Math.min(100, uploadProgressPercent))}%` }}
              />
            </div>

            <div className="flex items-center justify-between gap-2 text-xs text-slate-600">
              <span>{uploadProgressText || 'Preparing your drawing...'}</span>
              {uploadingFileSize && (
                <span className="font-mono text-slate-500 tabular-nums shrink-0">
                  {uploadingFileSize}
                </span>
              )}
            </div>

            {slowProcessingMessage && (
              <div className="flex items-start gap-2 pt-2 border-t border-slate-100 text-xs text-amber-800">
                <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                <span className="leading-relaxed">{slowProcessingMessage}</span>
              </div>
            )}
          </div>
        )}

        {/* Upload Error Card with Preserved File & Retry */}
        {uploadError && !isUploading && (
          <div className="p-4 rounded-xl border border-rose-200 bg-rose-50 text-rose-900 space-y-3">
            <div className="flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold">Could not prepare this drawing</div>
                <p className="text-xs text-rose-800 mt-0.5 leading-relaxed">{uploadError}</p>
                {failedUploadFile && (
                  <p className="text-xs text-rose-700 mt-1.5 font-mono truncate">
                    {failedUploadFile.name} · {formatFileSize(failedUploadFile.size)}
                  </p>
                )}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 pl-8">
              {failedUploadFile && (
                <button
                  type="button"
                  onClick={onRetryUpload}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-rose-700 hover:bg-rose-800 text-white text-xs font-semibold transition-colors cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Try again</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="px-3 py-1.5 rounded-lg border border-rose-300 bg-white hover:bg-rose-50 text-rose-900 text-xs font-medium transition-colors cursor-pointer"
              >
                Choose another file
              </button>
              <button
                type="button"
                onClick={onDismissFailedFile}
                className="text-xs font-medium text-rose-700 hover:text-rose-900 px-1.5 py-1 cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {/* STATE A: No Drawing Yet -> Focused Upload Dropzone */}
        {!activeSheet && !isUploading && (
          <div className="space-y-5">
            <div
              onDragOver={e => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              onClick={() => inputRef.current?.click()}
              className={`bg-white rounded-xl border-2 border-dashed p-10 sm:p-14 text-center transition-colors cursor-pointer ${
                isDragging
                  ? 'border-teal-600 bg-teal-50/40'
                  : 'border-slate-300 hover:border-teal-600/70 hover:bg-slate-50/50'
              }`}
            >
              <div className="w-12 h-12 rounded-xl bg-slate-100 text-teal-700 flex items-center justify-center mx-auto mb-4">
                <Upload className="w-5 h-5" />
              </div>
              <p className="text-base font-semibold text-slate-900">
                Drop your drawing here, or click to browse
              </p>
              <p className="text-xs text-slate-500 mt-1.5">
                Supports PDF (single or multi-page), PNG, JPG, and SVG
              </p>
            </div>

            {/* Quiet Sample Plan Disclosure */}
            <div className="pt-1">
              <button
                type="button"
                onClick={() => setShowSamples(v => !v)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                {showSamples ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
                <span>Want to try it first? Load a sample floor plan</span>
              </button>

              {showSamples && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-3">
                  {SAMPLE_SHEETS.map(sample => (
                    <button
                      key={sample.id}
                      type="button"
                      onClick={() => onAddSampleSheet(sample)}
                      className="p-3.5 rounded-xl border border-slate-200 bg-white hover:border-teal-700/60 hover:bg-slate-50 text-left transition-colors cursor-pointer"
                    >
                      <div className="text-sm font-medium text-slate-900">{sample.title}</div>
                      <div className="text-xs text-slate-500 mt-1">{sample.subtitle}</div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* STATE B: Drawing Uploaded -> Clear, Front-and-Center Preview */}
        {activeSheet && (
          <section
            aria-label="Uploaded drawing preview"
            className="bg-white border border-slate-200 rounded-xl overflow-hidden"
          >
            {/* Clean File Name, Upload Status & Simple Controls */}
            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0 space-y-0.5">
                <div className="flex items-center gap-2 min-w-0">
                  <CheckCircle2 className="w-4 h-4 text-teal-700 shrink-0" />
                  <h2 className="text-sm font-semibold text-slate-900 truncate">
                    {displayFileName}
                  </h2>
                </div>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 pl-6 tabular-nums">
                  <span className="text-teal-700 font-medium">Uploaded and ready</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {hasMultiPage
                      ? `Page ${currentPage} of ${pageCount}`
                      : isUploadedSheet
                      ? 'Single page'
                      : 'Sample plan'}
                  </span>
                  {Boolean(activeSheet.rotation) && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>Rotated {activeSheet.rotation}°</span>
                    </>
                  )}
                </div>
              </div>

              {/* Simple Preview Controls */}
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {sheets.length > 1 && (
                  <select
                    aria-label="Switch drawing"
                    value={activeSheet.id}
                    onChange={e => onSelectSheet(e.target.value)}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 max-w-[170px] truncate cursor-pointer focus:outline-none focus:border-teal-700"
                  >
                    {sheets.map(s => (
                      <option key={s.id} value={s.id}>
                        {s.title}
                      </option>
                    ))}
                  </select>
                )}

                {isUploadedSheet && (
                  <>
                    <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                      <button
                        type="button"
                        onClick={handleZoomOut}
                        disabled={previewZoom <= 0.5 || isTransformingSheet}
                        title="Zoom out"
                        aria-label="Zoom out"
                        className="p-1.5 rounded-md text-slate-700 hover:bg-white disabled:opacity-40 transition-colors cursor-pointer"
                      >
                        <ZoomOut className="w-4 h-4" />
                      </button>
                      <span className="px-2 text-xs font-mono font-medium text-slate-700 tabular-nums min-w-[46px] text-center">
                        {Math.round(previewZoom * 100)}%
                      </span>
                      <button
                        type="button"
                        onClick={handleZoomIn}
                        disabled={previewZoom >= 4 || isTransformingSheet}
                        title="Zoom in"
                        aria-label="Zoom in"
                        className="p-1.5 rounded-md text-slate-700 hover:bg-white disabled:opacity-40 transition-colors cursor-pointer"
                      >
                        <ZoomIn className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={handleResetView}
                        disabled={previewZoom === 1 && previewPan.x === 0 && previewPan.y === 0}
                        title="Reset zoom"
                        aria-label="Reset zoom"
                        className="p-1.5 rounded-md text-slate-600 hover:bg-white disabled:opacity-40 transition-colors cursor-pointer border-l border-slate-200 ml-0.5"
                      >
                        <Maximize2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                      <button
                        type="button"
                        onClick={() => onRotateSheet(activeSheet.id, -90)}
                        disabled={isTransformingSheet || isUploading}
                        title="Rotate left"
                        aria-label="Rotate drawing left"
                        className="p-1.5 rounded-md text-slate-700 hover:bg-white disabled:opacity-40 transition-colors cursor-pointer"
                      >
                        <RotateCcw className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onRotateSheet(activeSheet.id, 90)}
                        disabled={isTransformingSheet || isUploading}
                        title="Rotate right"
                        aria-label="Rotate drawing right"
                        className="p-1.5 rounded-md text-slate-700 hover:bg-white disabled:opacity-40 transition-colors cursor-pointer"
                      >
                        <RotateCw className="w-4 h-4" />
                      </button>
                    </div>
                  </>
                )}

                <button
                  type="button"
                  onClick={() => inputRef.current?.click()}
                  disabled={isUploading}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Upload className="w-3.5 h-3.5 text-slate-500" />
                  <span>Upload another</span>
                </button>

                {sheets.length > 1 && (
                  <button
                    type="button"
                    onClick={() => onRemoveSheet(activeSheet.id)}
                    title="Remove this drawing"
                    aria-label={`Remove ${activeSheet.title}`}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            {/* Drawing Viewport */}
            {isUploadedSheet ? (
              <div
                onWheel={handlePreviewWheel}
                onPointerDown={handlePreviewPointerDown}
                onPointerMove={handlePreviewPointerMove}
                onPointerUp={handlePreviewPointerUp}
                onPointerCancel={handlePreviewPointerUp}
                className={`relative h-[360px] sm:h-[500px] bg-slate-100 overflow-hidden flex items-center justify-center select-none ${
                  previewZoom > 1
                    ? isPanningPreview
                      ? 'cursor-grabbing'
                      : 'cursor-grab'
                    : 'cursor-default'
                }`}
              >
                <img
                  src={activeSheet.url}
                  alt={`Preview of ${activeSheet.title}`}
                  draggable={false}
                  style={{
                    transform: `translate(${previewPan.x}px, ${previewPan.y}px) scale(${previewZoom})`,
                    transformOrigin: 'center center'
                  }}
                  className="max-w-full max-h-full object-contain bg-white shadow-xs transition-transform duration-75"
                />

                {previewZoom > 1 && !isTransformingSheet && (
                  <div className="absolute bottom-3 left-3 px-2.5 py-1 rounded-md bg-slate-900/75 text-white text-xs pointer-events-none">
                    Drag to move · Scroll to zoom
                  </div>
                )}

                {isTransformingSheet && (
                  <div className="absolute inset-0 bg-white/75 backdrop-blur-[1px] flex flex-col items-center justify-center gap-2 text-slate-800">
                    <Loader2 className="w-6 h-6 text-teal-700 animate-spin" />
                    <span className="text-xs font-medium">Updating preview...</span>
                  </div>
                )}
              </div>
            ) : (
              <div className="relative h-[360px] sm:h-[500px] bg-slate-100 overflow-hidden">
                <BlueprintCanvas
                  sheet={activeSheet}
                  activeRevision="RevA"
                  scaleZones={
                    activeSheet.scaleZones?.length
                      ? activeSheet.scaleZones
                      : [
                          {
                            id: 'sz_preview',
                            name: 'Drawing Scale (1:100)',
                            ratio: activeSheet.defaultScale || '1:100',
                            pixelsPerMeter: 40,
                            isDefault: true
                          }
                        ]
                  }
                  measurements={[]}
                  selectedMeasurementId={null}
                  activeTool="select"
                  activeFolderId=""
                  onSelectMeasurement={() => {}}
                  onCompleteMeasurement={() => {}}
                  onUpdateMeasurement={() => {}}
                  isMagnetEnabled={false}
                  isMagnifierEnabled={false}
                  onToggleMagnet={() => {}}
                  onToggleMagnifier={() => {}}
                  simplifiedHud={true}
                />
              </div>
            )}

            {/* Simple Multi-Page PDF Navigation */}
            {hasMultiPage && (
              <div className="px-4 py-2.5 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
                <button
                  type="button"
                  disabled={currentPage <= 1 || isTransformingSheet}
                  onClick={() => onChangePage(activeSheet.id, currentPage - 1)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>Previous page</span>
                </button>

                <div className="flex items-center gap-2 text-xs text-slate-700">
                  <span>Page</span>
                  <select
                    aria-label="Select page"
                    disabled={isTransformingSheet}
                    value={currentPage}
                    onChange={e => onChangePage(activeSheet.id, Number(e.target.value))}
                    className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-mono font-semibold text-slate-900 tabular-nums focus:outline-none focus:border-teal-700 cursor-pointer"
                  >
                    {Array.from({ length: pageCount }, (_, i) => i + 1).map(num => (
                      <option key={num} value={num}>
                        {num}
                      </option>
                    ))}
                  </select>
                  <span className="tabular-nums text-slate-500">of {pageCount}</span>
                </div>

                <button
                  type="button"
                  disabled={currentPage >= pageCount || isTransformingSheet}
                  onClick={() => onChangePage(activeSheet.id, currentPage + 1)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  <span>Next page</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </section>
        )}

        {/* Obvious Back & Continue Footer */}
        <div className="pt-4 border-t border-slate-200 flex items-center justify-between gap-4">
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
            disabled={!activeSheet || isUploading || isTransformingSheet}
            onClick={onContinue}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-teal-700 hover:bg-teal-800 disabled:opacity-45 disabled:cursor-not-allowed text-white text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
          >
            <span>Continue to Scale Confirmation</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
