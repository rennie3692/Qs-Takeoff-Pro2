import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  MeasurementItem,
  FolderNode,
  DrawingSheet,
  RecipeType,
  TakeoffProject,
  WorkflowStep,
  ProjectCategory
} from './types/takeoff';
import { calculateMeasurementRows } from './utils/qsBrain';
import {
  processUploadedPlanFile,
  renderPdfPage,
  rotateImageDataUrl
} from './utils/pdfLoader';
import {
  detectDrawingScale,
  analyzeDrawingForTakeoff,
  convertDetectedElementsToMeasurements
} from './utils/drawingAnalysis';
import {
  loadProjects,
  saveProjects,
  createBlankProject,
  createSampleProject,
  getMeasurementCountForProject
} from './utils/projectStorage';
import { CurrencyConfig, SUPPORTED_CURRENCIES, DEFAULT_CURRENCY } from './utils/currency';
import { HomeDashboard } from './components/HomeDashboard';
import { WorkflowHeader } from './components/WorkflowHeader';
import { ProjectDetailsStep } from './components/steps/ProjectDetailsStep';
import { UploadDrawingStep } from './components/steps/UploadDrawingStep';
import { SetScaleStep } from './components/steps/SetScaleStep';
import { QuantityTakeoffStep } from './components/steps/QuantityTakeoffStep';
import { HiddenDimensionModal } from './components/HiddenDimensionModal';
import { ScaleModal } from './components/ScaleModal';
import { RevisionSyncView } from './components/RevisionSyncView';
import { QuickPreset } from './components/FloatingTakeoffDock';

export type AppStage = 'setup' | 'takeoff' | 'boq';

export default function App() {
  // Multi-project state persisted in localStorage
  const [projects, setProjects] = useState<TakeoffProject[]>(() => loadProjects());
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [isCreatingNew, setIsCreatingNew] = useState<boolean>(false);
  const [currentStep, setCurrentStep] = useState<WorkflowStep>('project');

  // Canvas & Tool State
  const [activeRevision, setActiveRevision] = useState<'RevA' | 'RevB'>('RevA');
  const [activeTool, setActiveTool] = useState<
    'select' | 'line' | 'polygon' | 'rectangle' | 'void' | 'count' | 'calibrate'
  >('select');
  const [activeFolderId, setActiveFolderId] = useState<string>('');
  const [activeRecipeType, setActiveRecipeType] = useState<RecipeType>('floor');
  const [activePreset, setActivePreset] = useState<QuickPreset | null>(null);
  const [selectedMeasurementId, setSelectedMeasurementId] = useState<string | null>(null);

  // Drawing Helpers
  const [isMagnetEnabled, setIsMagnetEnabled] = useState(true);
  const [isMagnifierEnabled, setIsMagnifierEnabled] = useState(false);

  // Modals & Feedback
  const [editingMeasurement, setEditingMeasurement] = useState<MeasurementItem | null>(null);
  const [isScaleModalOpen, setIsScaleModalOpen] = useState(false);
  const [isRevisionSyncOpen, setIsRevisionSyncOpen] = useState(false);
  const [feedbackToast, setFeedbackToast] = useState<string | null>(null);

  // Upload & Sheet Transform Status
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgressPercent, setUploadProgressPercent] = useState(0);
  const [uploadProgressText, setUploadProgressText] = useState('');
  const [uploadingFileMeta, setUploadingFileMeta] = useState<{
    name: string;
    sizeLabel: string;
  } | null>(null);
  const [uploadElapsedSeconds, setUploadElapsedSeconds] = useState(0);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [failedUploadFile, setFailedUploadFile] = useState<File | null>(null);
  const [uploadSuccessMessage, setUploadSuccessMessage] = useState<string | null>(null);
  const [isTransformingSheet, setIsTransformingSheet] = useState(false);
  const [aiAnalysisError, setAiAnalysisError] = useState<string | null>(null);

  // Track which drawing/page/rotation keys have already triggered auto-check or auto-analysis
  const autoScaleCheckedRef = useRef<Set<string>>(new Set());
  const autoAnalyzedRef = useRef<Set<string>>(new Set());

  // Track elapsed processing time so large/slow drawings show helpful guidance
  useEffect(() => {
    if (!isUploading) {
      setUploadElapsedSeconds(0);
      return;
    }
    const interval = window.setInterval(() => {
      setUploadElapsedSeconds(prev => prev + 1);
    }, 1000);
    return () => window.clearInterval(interval);
  }, [isUploading]);

  const slowProcessingMessage = useMemo(() => {
    if (!isUploading) return null;
    if (uploadElapsedSeconds >= 10) {
      return 'Still working on this drawing. Large or high-resolution PDF files can take a little longer to render cleanly.';
    }
    if (uploadElapsedSeconds >= 4) {
      return 'Taking a bit longer than usual — high-resolution PDF sheets need a few extra seconds to prepare.';
    }
    return null;
  }, [isUploading, uploadElapsedSeconds]);

  // Persist projects whenever updated
  useEffect(() => {
    saveProjects(projects);
  }, [projects]);

  const showToast = (msg: string, durationMs = 4000) => {
    setFeedbackToast(msg);
    window.setTimeout(() => {
      setFeedbackToast(prev => (prev === msg ? null : prev));
    }, durationMs);
  };

  const activeProject = useMemo(() => {
    if (!activeProjectId) return null;
    return projects.find(p => p.id === activeProjectId) || null;
  }, [projects, activeProjectId]);

  const updateActiveProject = (updater: (project: TakeoffProject) => TakeoffProject) => {
    if (!activeProjectId) return;
    setProjects(prev =>
      prev.map(p =>
        p.id === activeProjectId ? { ...updater(p), updatedAt: Date.now() } : p
      )
    );
  };

  // Ensure activeFolderId points to a valid folder when switching projects
  useEffect(() => {
    if (activeProject && activeProject.folders.length > 0) {
      const exists = activeProject.folders.some(f => f.id === activeFolderId);
      if (!exists) {
        setActiveFolderId(activeProject.folders[0].id);
      }
    }
  }, [activeProject, activeFolderId]);

  // Derived active project data
  const selectedCurrency: CurrencyConfig = useMemo(() => {
    if (!activeProject) return DEFAULT_CURRENCY;
    return (
      SUPPORTED_CURRENCIES.find(c => c.code === activeProject.currencyCode) ||
      DEFAULT_CURRENCY
    );
  }, [activeProject]);

  const currentSheet: DrawingSheet | undefined = useMemo(() => {
    if (!activeProject || activeProject.sheets.length === 0) return undefined;
    return (
      activeProject.sheets.find(s => s.id === activeProject.activeSheetId) ||
      activeProject.sheets[0]
    );
  }, [activeProject]);

  const activeScaleZones = useMemo(() => {
    if (currentSheet?.scaleZones?.length) return currentSheet.scaleZones;
    return activeProject?.scaleZones || [];
  }, [currentSheet, activeProject]);

  const activeSheetScaleConfirmed = useMemo(() => {
    if (!currentSheet) return false;
    if (typeof currentSheet.scaleConfirmed === 'boolean') {
      return currentSheet.scaleConfirmed;
    }
    return currentSheet.type === 'vector';
  }, [currentSheet]);

  const currentSheetMeasurements = useMemo(() => {
    if (!activeProject) return [];
    return activeProject.measurements.filter(m => {
      if (activeRevision === 'RevB') {
        return (
          m.revision === 'RevB' ||
          (m.revision === 'RevA' &&
            !activeProject.measurements.some(b => b.syncLinkedId === m.id))
        );
      }
      return m.revision === 'RevA';
    });
  }, [activeProject, activeRevision]);

  const calculatedRows = useMemo(() => {
    if (!activeProject) return [];
    return calculateMeasurementRows(
      currentSheetMeasurements,
      activeProject.folders,
      activeScaleZones
    );
  }, [activeProject, currentSheetMeasurements, activeScaleZones]);

  // ============================================================
  // HOME & PROJECT LIFECYCLE HANDLERS
  // ============================================================

  const handleStartNewProject = () => {
    setActiveProjectId(null);
    setIsCreatingNew(true);
    setCurrentStep('project');
    setUploadError(null);
    setFailedUploadFile(null);
    setUploadSuccessMessage(null);
  };

  const normalizeWorkflowStep = (step?: WorkflowStep): WorkflowStep => {
    if (!step) return 'takeoff';
    if (step === 'measure' || step === 'boq' || step === 'export') return 'takeoff';
    return step;
  };

  const handleOpenProject = (projectId: string) => {
    const found = projects.find(p => p.id === projectId);
    if (!found) return;
    setIsCreatingNew(false);
    setActiveProjectId(found.id);
    setActiveRevision('RevA');
    setActiveTool('select');
    setSelectedMeasurementId(null);
    setUploadError(null);
    setFailedUploadFile(null);
    setUploadSuccessMessage(null);
    setAiAnalysisError(null);

    if (found.sheets.length === 0) {
      setCurrentStep('upload');
    } else {
      const sheet =
        found.sheets.find(s => s.id === found.activeSheetId) || found.sheets[0];
      const sheetConfirmed =
        typeof sheet?.scaleConfirmed === 'boolean'
          ? sheet.scaleConfirmed
          : sheet?.type === 'vector';
      const requestedStep = normalizeWorkflowStep(found.lastStep);
      if (!sheetConfirmed && requestedStep === 'takeoff') {
        setCurrentStep('scale');
      } else {
        setCurrentStep(requestedStep);
      }
    }
  };

  const handleDeleteProject = (projectId: string) => {
    setProjects(prev => prev.filter(p => p.id !== projectId));
    if (activeProjectId === projectId) {
      setActiveProjectId(null);
    }
  };

  const handleRestoreSample = () => {
    const sample = createSampleProject();
    setProjects(prev => {
      const exists = prev.some(p => p.id === sample.id);
      if (exists) return prev;
      return [sample, ...prev];
    });
    setActiveProjectId(sample.id);
    setIsCreatingNew(false);
    setCurrentStep('takeoff');
  };

  const handleSelectStep = (rawStep: WorkflowStep) => {
    if (!activeProject) return;
    const step = normalizeWorkflowStep(rawStep);
    if (step !== 'project' && step !== 'upload' && activeProject.sheets.length === 0) {
      return;
    }
    if (step === 'takeoff' && !activeSheetScaleConfirmed) {
      setCurrentStep('scale');
      return;
    }
    setCurrentStep(step);
    setActiveTool('select');
    updateActiveProject(p => ({ ...p, lastStep: step }));
  };

  const handleSaveProjectDetails = (details: {
    name: string;
    category: ProjectCategory;
    currencyCode: string;
    clientName: string;
    location: string;
  }) => {
    if (isCreatingNew || !activeProject) {
      const created = createBlankProject(details);
      setProjects(prev => [created, ...prev]);
      setActiveProjectId(created.id);
      setIsCreatingNew(false);
      setCurrentStep('upload');
    } else {
      updateActiveProject(p => ({
        ...p,
        name: details.name,
        category: details.category,
        currencyCode: details.currencyCode,
        clientName: details.clientName,
        location: details.location,
        lastStep: 'upload'
      }));
      setCurrentStep('upload');
    }
  };

  // ============================================================
  // DRAWING UPLOAD & SHEET MANAGEMENT
  // ============================================================

  const formatUploadSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const handleUploadFile = async (file: File) => {
    if (!activeProject) return;
    setIsUploading(true);
    setUploadError(null);
    setFailedUploadFile(null);
    setUploadSuccessMessage(null);
    setUploadProgressPercent(8);
    setUploadElapsedSeconds(0);
    setUploadingFileMeta({ name: file.name, sizeLabel: formatUploadSize(file.size) });
    setUploadProgressText('Reading file...');

    try {
      const sheetId = `sheet_upload_${Date.now()}`;
      const rendered = await processUploadedPlanFile(file, 1, sheetId, update => {
        setUploadProgressPercent(update.percent);
        setUploadProgressText(update.label);
      });

      const isPdf =
        file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
      let rawBuffer: ArrayBuffer | undefined = undefined;
      if (isPdf) {
        try {
          const buf = await file.arrayBuffer();
          rawBuffer = buf.slice(0);
        } catch {
          // fallback to rawFile
        }
      }

      const newSheet: DrawingSheet = {
        id: sheetId,
        title: file.name.replace(/\.[^/.]+$/, ''),
        subtitle: `${isPdf ? 'PDF drawing' : 'Image drawing'} · ${rendered.width}×${rendered.height}px`,
        type: 'uploaded',
        url: rendered.dataUrl,
        width: rendered.width,
        height: rendered.height,
        pageCount: rendered.pageCount,
        currentPage: rendered.currentPage,
        rawBuffer,
        rawFile: file,
        scaleZones: [
          {
            id: `sz_up_${Date.now()}`,
            name: 'Unconfirmed Scale',
            ratio: '1:100',
            pixelsPerMeter: 40,
            isDefault: true
          }
        ],
        defaultScale: '1:100',
        scaleConfirmed: false,
        scaleMethod: undefined,
        scaleCheckStatus: 'idle',
        scaleCheckSummary: undefined,
        detectedScaleRatio: undefined,
        extractedPdfText: rendered.extractedText,
        aiAnalysisStatus: 'idle',
        aiAnalysisSummary: undefined,
        rotation: 0,
        revALabel: 'Uploaded Issue'
      };

      updateActiveProject(p => ({
        ...p,
        scaleConfirmed: false,
        sheets: [newSheet, ...p.sheets],
        activeSheetId: newSheet.id
      }));
      setUploadSuccessMessage(
        `"${file.name}" is ready to preview. Check its orientation and pages, then continue to confirm the scale.`
      );
    } catch (err: unknown) {
      const message =
        err instanceof Error
          ? err.message
          : 'Please check that the file is a valid PDF, PNG, or JPG drawing.';
      setUploadError(message);
      setFailedUploadFile(file);
    } finally {
      setIsUploading(false);
      setUploadProgressText('');
      setUploadProgressPercent(0);
      setUploadingFileMeta(null);
    }
  };

  const handleRetryUpload = () => {
    if (failedUploadFile && !isUploading) {
      handleUploadFile(failedUploadFile);
    }
  };

  const handleAddSampleSheet = (sampleSheet: DrawingSheet) => {
    if (!activeProject) return;
    setUploadError(null);
    setFailedUploadFile(null);
    updateActiveProject(p => {
      const exists = p.sheets.some(s => s.id === sampleSheet.id);
      return {
        ...p,
        scaleConfirmed: true,
        sheets: exists ? p.sheets : [...p.sheets, sampleSheet],
        activeSheetId: sampleSheet.id
      };
    });
    setUploadSuccessMessage(`Previewing "${sampleSheet.title}".`);
  };

  const handleRemoveSheet = (sheetId: string) => {
    if (!activeProject) return;
    updateActiveProject(p => {
      const remaining = p.sheets.filter(s => s.id !== sheetId);
      const nextActiveId =
        p.activeSheetId === sheetId ? remaining[0]?.id || '' : p.activeSheetId;
      const nextActiveSheet = remaining.find(s => s.id === nextActiveId);
      const nextConfirmed = nextActiveSheet
        ? Boolean(nextActiveSheet.scaleConfirmed ?? nextActiveSheet.type === 'vector')
        : false;
      return {
        ...p,
        sheets: remaining,
        activeSheetId: nextActiveId,
        scaleConfirmed: nextConfirmed
      };
    });
  };

  const handleChangeSheetPage = async (sheetId: string, pageNum: number) => {
    if (!activeProject) return;
    const targetSheet = activeProject.sheets.find(s => s.id === sheetId);
    if (!targetSheet) return;
    const source = targetSheet.rawFile || targetSheet.rawBuffer;
    if (!source) {
      showToast(
        'Original PDF pages are unavailable after reloading. Re-upload the PDF to browse pages.'
      );
      return;
    }

    setIsTransformingSheet(true);
    try {
      const rendered = await renderPdfPage(
        source,
        pageNum,
        1200,
        sheetId,
        targetSheet.rotation || 0
      );
      updateActiveProject(p => ({
        ...p,
        sheets: p.sheets.map(s =>
          s.id === sheetId
            ? {
                ...s,
                url: rendered.dataUrl,
                width: rendered.width,
                height: rendered.height,
                currentPage: rendered.currentPage,
                extractedPdfText: rendered.extractedText,
                scaleCheckStatus: s.scaleConfirmed ? s.scaleCheckStatus : 'idle',
                aiAnalysisStatus: 'idle'
              }
            : s
        )
      }));
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Could not load that PDF page.');
    } finally {
      setIsTransformingSheet(false);
    }
  };

  const handleRotateSheet = async (sheetId: string, delta: 90 | -90) => {
    if (!activeProject) return;
    const targetSheet = activeProject.sheets.find(s => s.id === sheetId);
    if (!targetSheet || !targetSheet.url) return;

    const currentRot = targetSheet.rotation || 0;
    const nextRotation = ((((currentRot + delta) % 360) + 360) % 360) as 0 | 90 | 180 | 270;

    setIsTransformingSheet(true);
    try {
      const pdfSource = targetSheet.rawFile || targetSheet.rawBuffer;
      const isPdfSheet =
        Boolean(pdfSource) &&
        ((targetSheet.rawFile?.type === 'application/pdf') ||
          Boolean(targetSheet.rawFile?.name.toLowerCase().endsWith('.pdf')) ||
          Boolean(targetSheet.rawBuffer));

      if (isPdfSheet && pdfSource) {
        const rendered = await renderPdfPage(
          pdfSource,
          targetSheet.currentPage || 1,
          1200,
          sheetId,
          nextRotation
        );
        updateActiveProject(p => ({
          ...p,
          sheets: p.sheets.map(s =>
            s.id === sheetId
              ? {
                  ...s,
                  url: rendered.dataUrl,
                  width: rendered.width,
                  height: rendered.height,
                  rotation: nextRotation
                }
              : s
          )
        }));
      } else {
        const rotated = await rotateImageDataUrl(targetSheet.url, delta);
        updateActiveProject(p => ({
          ...p,
          sheets: p.sheets.map(s =>
            s.id === sheetId
              ? {
                  ...s,
                  url: rotated.dataUrl,
                  width: rotated.width,
                  height: rotated.height,
                  rotation: nextRotation
                }
              : s
          )
        }));
      }
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Could not rotate this drawing.');
    } finally {
      setIsTransformingSheet(false);
    }
  };

  // ============================================================
  // AUTOMATIC SCALE CHECK & DRAWING TAKEOFF ANALYSIS
  // ============================================================

  const runScaleCheckForSheet = async (sheet: DrawingSheet) => {
    if (!activeProjectId) return;
    const sheetKey = `${sheet.id}_${sheet.currentPage || 1}_${sheet.rotation || 0}`;
    autoScaleCheckedRef.current.add(sheetKey);

    if (!sheet.url) {
      updateActiveProject(p => ({
        ...p,
        scaleConfirmed: true,
        sheets: p.sheets.map(s =>
          s.id === sheet.id
            ? {
                ...s,
                scaleConfirmed: true,
                scaleMethod: s.scaleMethod || 'auto',
                scaleCheckStatus: 'reliable',
                scaleCheckSummary: `This drawing already has a verified ${s.defaultScale || '1:100'} scale.`
              }
            : s
        )
      }));
      return;
    }

    updateActiveProject(p => ({
      ...p,
      sheets: p.sheets.map(s =>
        s.id === sheet.id ? { ...s, scaleCheckStatus: 'checking' } : s
      )
    }));

    try {
      const result = await detectDrawingScale(sheet);
      if (result.status === 'reliable' && result.pixelsPerMeter) {
        const verifiedRatio =
          result.detectedRatio ||
          `1:${Math.max(1, Math.round(4000 / result.pixelsPerMeter))}`;
        const verifiedPx = result.pixelsPerMeter;

        updateActiveProject(p => ({
          ...p,
          scaleConfirmed: true,
          scaleZones: p.scaleZones.map(z => ({
            ...z,
            ratio: verifiedRatio,
            pixelsPerMeter: verifiedPx
          })),
          sheets: p.sheets.map(s => {
            if (s.id !== sheet.id) return s;
            const updatedZones = (s.scaleZones || []).map(z => ({
              ...z,
              name: `Verified Scale (${verifiedRatio})`,
              ratio: verifiedRatio,
              pixelsPerMeter: verifiedPx
            }));
            return {
              ...s,
              scaleZones:
                updatedZones.length > 0
                  ? updatedZones
                  : [
                      {
                        id: 'sz_auto',
                        name: `Verified Scale (${verifiedRatio})`,
                        ratio: verifiedRatio,
                        pixelsPerMeter: verifiedPx,
                        isDefault: true
                      }
                    ],
              defaultScale: verifiedRatio,
              scaleConfirmed: true,
              scaleMethod: 'auto',
              scaleCheckStatus: 'reliable',
              scaleCheckSummary: result.summary,
              detectedScaleRatio: verifiedRatio
            };
          })
        }));
      } else {
        updateActiveProject(p => ({
          ...p,
          sheets: p.sheets.map(s =>
            s.id === sheet.id
              ? {
                  ...s,
                  scaleCheckStatus: 'needs_confirmation',
                  scaleCheckSummary: result.summary,
                  detectedScaleRatio: result.detectedRatio
                }
              : s
          )
        }));
      }
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Could not check scale automatically. Please confirm the drawing scale below.';
      updateActiveProject(p => ({
        ...p,
        sheets: p.sheets.map(s =>
          s.id === sheet.id
            ? {
                ...s,
                scaleCheckStatus: 'error',
                scaleCheckSummary: msg
              }
            : s
        )
      }));
    }
  };

  const runAutoTakeoffAnalysis = async (sheet: DrawingSheet) => {
    if (!activeProject || !sheet.url) return;
    const sheetKey = `${sheet.id}_${sheet.currentPage || 1}_${sheet.rotation || 0}`;
    autoAnalyzedRef.current.add(sheetKey);

    const activeScale = (sheet.scaleZones || activeProject.scaleZones)[0];
    const pxPerM = activeScale?.pixelsPerMeter || 40;
    const scaleRatio = activeScale?.ratio || sheet.defaultScale || '1:100';
    const scaleZoneId = activeScale?.id || 'sz_main';
    const defaultFolderId = activeProject.folders[0]?.id || 'f_general';

    setAiAnalysisError(null);
    updateActiveProject(p => ({
      ...p,
      sheets: p.sheets.map(s =>
        s.id === sheet.id ? { ...s, aiAnalysisStatus: 'analyzing' } : s
      )
    }));

    try {
      const result = await analyzeDrawingForTakeoff(sheet, pxPerM, scaleRatio);
      const generated = convertDetectedElementsToMeasurements(
        result.elements,
        defaultFolderId,
        scaleZoneId
      );

      updateActiveProject(p => {
        const manualMeasurements = p.measurements.filter(m => !m.id.startsWith('m_ai_'));
        return {
          ...p,
          measurements: [...manualMeasurements, ...generated],
          sheets: p.sheets.map(s =>
            s.id === sheet.id
              ? {
                  ...s,
                  aiAnalysisStatus: 'completed',
                  aiAnalysisSummary: result.summary
                }
              : s
          )
        };
      });
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Automatic drawing analysis could not finish. You can retry or measure directly on the drawing.';
      setAiAnalysisError(msg);
      updateActiveProject(p => ({
        ...p,
        sheets: p.sheets.map(s =>
          s.id === sheet.id
            ? {
                ...s,
                aiAnalysisStatus: 'error',
                aiAnalysisSummary: msg
              }
            : s
        )
      }));
    }
  };

  // Automatically check scale reliability when entering Step 2
  useEffect(() => {
    if (currentStep !== 'scale' || !currentSheet) return;
    if (currentSheet.scaleConfirmed) return;
    const key = `${currentSheet.id}_${currentSheet.currentPage || 1}_${currentSheet.rotation || 0}`;
    if (autoScaleCheckedRef.current.has(key)) return;
    if (currentSheet.scaleCheckStatus && currentSheet.scaleCheckStatus !== 'idle') return;
    runScaleCheckForSheet(currentSheet);
  }, [currentStep, currentSheet?.id, currentSheet?.currentPage, currentSheet?.rotation]);

  // Automatically analyse uploaded drawing when entering Step 3 with confirmed scale
  useEffect(() => {
    if (currentStep !== 'takeoff' || !activeProject || !currentSheet || !currentSheet.url) return;
    if (!activeSheetScaleConfirmed) return;
    if (activeProject.measurements.length > 0) return;
    const key = `${currentSheet.id}_${currentSheet.currentPage || 1}_${currentSheet.rotation || 0}`;
    if (autoAnalyzedRef.current.has(key)) return;
    if (currentSheet.aiAnalysisStatus && currentSheet.aiAnalysisStatus !== 'idle') return;
    runAutoTakeoffAnalysis(currentSheet);
  }, [
    currentStep,
    currentSheet?.id,
    currentSheet?.currentPage,
    currentSheet?.rotation,
    activeSheetScaleConfirmed
  ]);

  // ============================================================
  // SCALE CALIBRATION
  // ============================================================

  const handleApplyScale = (
    ratio: string,
    pixelsPerMeter: number,
    method: 'standard' | 'custom' | 'calibrated' = 'standard'
  ) => {
    if (!activeProject) return;
    updateActiveProject(p => ({
      ...p,
      scaleConfirmed: true,
      scaleZones: p.scaleZones.map(z => ({ ...z, ratio, pixelsPerMeter })),
      sheets: p.sheets.map(s => {
        if (s.id === (currentSheet?.id || p.activeSheetId)) {
          const updatedZones = (s.scaleZones || []).map(z => ({
            ...z,
            name: `Drawing Scale (${ratio})`,
            ratio,
            pixelsPerMeter
          }));
          return {
            ...s,
            scaleZones:
              updatedZones.length > 0
                ? updatedZones
                : [
                    {
                      id: 'sz_main',
                      name: `Drawing Scale (${ratio})`,
                      ratio,
                      pixelsPerMeter,
                      isDefault: true
                    }
                  ],
            defaultScale: ratio,
            scaleConfirmed: true,
            scaleMethod: method
          };
        }
        return s;
      })
    }));
    showToast(`Scale confirmed at ${ratio}`);
  };

  const handleCalibrateZone = (
    zoneId: string,
    measuredPx: number,
    realMeters: number,
    ratio?: string
  ) => {
    const newPxPerM = Math.round((measuredPx / realMeters) * 10) / 10;
    const computedRatio = ratio || `1:${Math.max(1, Math.round(4000 / newPxPerM))}`;

    updateActiveProject(p => ({
      ...p,
      scaleConfirmed: true,
      scaleZones: p.scaleZones.map(z =>
        z.id === zoneId || !zoneId
          ? { ...z, pixelsPerMeter: newPxPerM, ratio: computedRatio }
          : z
      ),
      sheets: p.sheets.map(s => {
        if (s.id === (currentSheet?.id || p.activeSheetId)) {
          const updatedZones = (s.scaleZones || []).map(z =>
            z.id === zoneId || !zoneId
              ? {
                  ...z,
                  name: `Calibrated Scale (${computedRatio})`,
                  pixelsPerMeter: newPxPerM,
                  ratio: computedRatio
                }
              : z
          );
          return {
            ...s,
            scaleZones:
              updatedZones.length > 0
                ? updatedZones
                : [
                    {
                      id: zoneId || 'sz_main',
                      name: `Calibrated Scale (${computedRatio})`,
                      ratio: computedRatio,
                      pixelsPerMeter: newPxPerM,
                      isDefault: true
                    }
                  ],
            defaultScale: computedRatio,
            scaleConfirmed: true,
            scaleMethod: 'calibrated'
          };
        }
        return s;
      })
    }));

    setActiveTool('select');
    showToast(`Scale confirmed at ${computedRatio}`);
  };

  // ============================================================
  // MEASUREMENTS & ROOMS
  // ============================================================

  const handleCompleteMeasurement = (partialItem: Partial<MeasurementItem>) => {
    if (!activeProject) return;
    const newId = `m_${Date.now()}`;
    const newUid = `uid-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

    const effectiveTool = partialItem.tool || (activePreset ? activePreset.tool : 'polygon');
    const inferredRecipe: RecipeType =
      partialItem.recipeType ||
      (activePreset
        ? activePreset.recipeType
        : effectiveTool === 'line'
        ? 'wall'
        : effectiveTool === 'count'
        ? 'count'
        : activeRecipeType);

    const effectiveName =
      partialItem.name ||
      (activePreset
        ? activePreset.name
        : partialItem.isVoid
        ? 'Opening Cutout'
        : effectiveTool === 'line'
        ? 'Measured Wall'
        : effectiveTool === 'count'
        ? 'Counted Item'
        : 'Measured Area');

    const newItem: MeasurementItem = {
      id: newId,
      uid: newUid,
      name: effectiveName,
      folderId:
        partialItem.folderId || activeFolderId || activeProject.folders[0]?.id || 'f_general',
      tool: effectiveTool,
      points: partialItem.points || [],
      color:
        partialItem.color ||
        (partialItem.isVoid
          ? '#ec4899'
          : effectiveTool === 'line'
          ? '#2563eb'
          : effectiveTool === 'count'
          ? '#d97706'
          : '#0f766e'),
      scaleZoneId:
        partialItem.scaleZoneId || activeScaleZones[0]?.id || 'sz_main_1_100',
      recipeType: inferredRecipe,
      recipeConfig:
        partialItem.recipeConfig ||
        (inferredRecipe === 'wall'
          ? {
              height: 2.8,
              thickness: 0.23,
              outputLinear: true,
              outputArea: true,
              outputVolume: true,
              outputFormwork: false
            }
          : {}),
      hiddenDimensionsPrompted: false,
      isUnlinkedMultiplier: false,
      isVoid: partialItem.isVoid,
      revision: activeRevision,
      timestamp: Date.now()
    };

    if (newItem.isVoid) {
      // Save cutouts immediately without interrupting with a complex modal
      handleSaveMeasurement({ ...newItem, hiddenDimensionsPrompted: true });
      return;
    }

    setEditingMeasurement(newItem);
  };

  const handleSaveMeasurement = (savedItem: MeasurementItem) => {
    updateActiveProject(p => {
      const idx = p.measurements.findIndex(m => m.id === savedItem.id);
      const next = [...p.measurements];
      if (idx >= 0) next[idx] = savedItem;
      else next.push(savedItem);
      return { ...p, measurements: next };
    });
    setEditingMeasurement(null);
    setSelectedMeasurementId(savedItem.id);
    setActiveTool('select');
    showToast(`Saved "${savedItem.name}"`);
  };

  const handleUpdateMeasurement = (id: string, updates: Partial<MeasurementItem>) => {
    updateActiveProject(p => ({
      ...p,
      measurements: p.measurements.map(m => (m.id === id ? { ...m, ...updates } : m))
    }));
  };

  const handleDeleteMeasurement = (id: string) => {
    updateActiveProject(p => ({
      ...p,
      measurements: p.measurements.filter(m => m.id !== id)
    }));
    if (selectedMeasurementId === id) setSelectedMeasurementId(null);
    showToast('Measurement removed');
  };

  const handleToggleUnlink = (id: string) => {
    updateActiveProject(p => ({
      ...p,
      measurements: p.measurements.map(m =>
        m.id === id ? { ...m, isUnlinkedMultiplier: !m.isUnlinkedMultiplier } : m
      )
    }));
  };

  const handleAddFolder = (name: string, multiplier: number, parentId?: string) => {
    if (!activeProject) return;
    const newFolder: FolderNode = {
      id: `f_${Date.now()}`,
      name,
      code: `SEC-${activeProject.folders.length + 1}`,
      type: parentId ? 'subfolder' : 'folder',
      parentId,
      multiplier,
      color: '#0f766e'
    };
    updateActiveProject(p => ({
      ...p,
      folders: [...p.folders, newFolder]
    }));
    setActiveFolderId(newFolder.id);
  };

  const handleUpdateFolderMultiplier = (folderId: string, multiplier: number) => {
    updateActiveProject(p => ({
      ...p,
      folders: p.folders.map(f => (f.id === folderId ? { ...f, multiplier } : f))
    }));
  };

  const handleDeleteFolder = (folderId: string) => {
    if (!activeProject) return;
    updateActiveProject(p => ({
      ...p,
      folders: p.folders.filter(f => f.id !== folderId && f.parentId !== folderId)
    }));
  };

  const handleSyncAllToRevB = () => {
    if (!activeProject) return;
    const revAItems = activeProject.measurements.filter(m => m.revision === 'RevA');
    const newRevBItems: MeasurementItem[] = revAItems.map(mA => {
      const existing = activeProject.measurements.find(
        b => b.syncLinkedId === mA.id || (b.revision === 'RevB' && b.uid === mA.uid)
      );
      if (existing) return existing;
      return {
        ...mA,
        id: `m_revb_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        revision: 'RevB',
        syncLinkedId: mA.id,
        name: `${mA.name} (Rev B)`
      };
    });

    updateActiveProject(p => ({
      ...p,
      measurements: [
        ...p.measurements.filter(m => m.revision === 'RevA'),
        ...newRevBItems
      ]
    }));
    setActiveRevision('RevB');
    showToast('Measurements synced to Revision B.');
  };

  const handleExportProjectJson = () => {
    if (!activeProject) return;
    const projectData = {
      project: activeProject.name,
      category: activeProject.category,
      currency: activeProject.currencyCode,
      exportedAt: new Date().toISOString(),
      folders: activeProject.folders,
      scaleZones: activeScaleZones,
      measurements: activeProject.measurements
    };
    const blob = new Blob([JSON.stringify(projectData, null, 2)], {
      type: 'application/json'
    });
    const url = URL.createObjectURL(blob);
    const safeName =
      activeProject.name.replace(/[^a-z0-9]+/gi, '_').replace(/^_|_$/g, '') || 'Project';
    const a = document.createElement('a');
    a.href = url;
    a.download = `${safeName}_Backup_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // ============================================================
  // RENDER: HOME SCREEN VS GUIDED 6-STEP WORKSPACE
  // ============================================================

  if (!activeProject && !isCreatingNew) {
    return (
      <HomeDashboard
        projects={projects}
        onStartNewProject={handleStartNewProject}
        onOpenProject={handleOpenProject}
        onDeleteProject={handleDeleteProject}
        onRestoreSample={handleRestoreSample}
      />
    );
  }

  return (
    <div className="flex flex-col w-screen h-screen overflow-hidden bg-[#f8fafc] text-slate-900">
      <WorkflowHeader
        projectName={activeProject?.name || 'New Project'}
        currentStep={currentStep}
        hasDrawing={Boolean(activeProject && activeProject.sheets.length > 0)}
        scaleConfirmed={activeSheetScaleConfirmed}
        measurementCount={
          activeProject ? getMeasurementCountForProject(activeProject.measurements) : 0
        }
        onSelectStep={handleSelectStep}
        onEditProjectDetails={
          activeProject ? () => setCurrentStep('project') : undefined
        }
        onBackHome={() => {
          setActiveProjectId(null);
          setIsCreatingNew(false);
        }}
      />

      <main className="flex-1 overflow-hidden relative">
        {/* PROJECT SETUP (when starting a new project or editing project name/currency) */}
        {currentStep === 'project' && (
          <ProjectDetailsStep
            name={activeProject?.name || ''}
            category={activeProject?.category || 'Residential'}
            currencyCode={activeProject?.currencyCode || DEFAULT_CURRENCY.code}
            clientName={activeProject?.clientName || ''}
            location={activeProject?.location || ''}
            isNewProject={isCreatingNew || !activeProject}
            onSaveAndContinue={handleSaveProjectDetails}
            onCancel={() => {
              if (isCreatingNew) {
                setIsCreatingNew(false);
              } else if (activeProject && activeProject.sheets.length > 0) {
                setCurrentStep('upload');
              } else {
                setActiveProjectId(null);
              }
            }}
          />
        )}

        {/* STEP 1: DRAWING */}
        {currentStep === 'upload' && activeProject && (
          <UploadDrawingStep
            sheets={activeProject.sheets}
            activeSheetId={activeProject.activeSheetId}
            isUploading={isUploading}
            uploadProgressPercent={uploadProgressPercent}
            uploadProgressText={uploadProgressText}
            uploadingFileName={uploadingFileMeta?.name}
            uploadingFileSize={uploadingFileMeta?.sizeLabel}
            slowProcessingMessage={slowProcessingMessage}
            uploadError={uploadError}
            failedUploadFile={failedUploadFile}
            uploadSuccessMessage={uploadSuccessMessage}
            isTransformingSheet={isTransformingSheet}
            onUploadFile={handleUploadFile}
            onRetryUpload={handleRetryUpload}
            onDismissFailedFile={() => {
              setUploadError(null);
              setFailedUploadFile(null);
            }}
            onSelectSheet={id => {
              const chosen = activeProject.sheets.find(s => s.id === id);
              const chosenConfirmed = chosen
                ? Boolean(chosen.scaleConfirmed ?? chosen.type === 'vector')
                : false;
              updateActiveProject(p => ({
                ...p,
                activeSheetId: id,
                scaleConfirmed: chosenConfirmed
              }));
            }}
            onAddSampleSheet={handleAddSampleSheet}
            onRemoveSheet={handleRemoveSheet}
            onChangePage={handleChangeSheetPage}
            onRotateSheet={handleRotateSheet}
            onBack={() => {
              setActiveProjectId(null);
              setIsCreatingNew(false);
            }}
            onContinue={() => handleSelectStep('scale')}
          />
        )}

        {/* STEP 2: SCALE CONFIRMATION */}
        {currentStep === 'scale' && activeProject && currentSheet && (
          <SetScaleStep
            sheet={currentSheet}
            activeScale={
              activeScaleZones[0] || {
                id: 'sz_default',
                name: 'Drawing Scale (1:100)',
                ratio: '1:100',
                pixelsPerMeter: 40,
                isDefault: true
              }
            }
            scaleConfirmed={activeSheetScaleConfirmed}
            scaleMethod={currentSheet.scaleMethod}
            scaleCheckStatus={currentSheet.scaleCheckStatus}
            scaleCheckSummary={currentSheet.scaleCheckSummary}
            detectedScaleRatio={currentSheet.detectedScaleRatio}
            isTransformingSheet={isTransformingSheet}
            onRecheckScale={() => runScaleCheckForSheet(currentSheet)}
            onApplyScale={(ratio, px, method) => handleApplyScale(ratio, px, method)}
            onCalibrateZone={handleCalibrateZone}
            onChangePage={handleChangeSheetPage}
            onRotateSheet={delta => handleRotateSheet(currentSheet.id, delta)}
            onBack={() => handleSelectStep('upload')}
            onContinue={() => {
              if (!activeSheetScaleConfirmed) return;
              handleSelectStep('takeoff');
            }}
          />
        )}

        {/* STEP 3: QUANTITY TAKEOFF */}
        {(currentStep === 'takeoff' ||
          currentStep === 'measure' ||
          currentStep === 'boq' ||
          currentStep === 'export') &&
          activeProject &&
          currentSheet && (
            <QuantityTakeoffStep
              project={activeProject}
              sheets={activeProject.sheets}
              currentSheet={currentSheet}
              activeSheetId={currentSheet.id}
              onSelectSheet={id => {
                const chosen = activeProject.sheets.find(s => s.id === id);
                const chosenConfirmed = chosen
                  ? Boolean(chosen.scaleConfirmed ?? chosen.type === 'vector')
                  : false;
                updateActiveProject(p => ({
                  ...p,
                  activeSheetId: id,
                  scaleConfirmed: chosenConfirmed
                }));
                if (chosen && !chosenConfirmed) {
                  setCurrentStep('scale');
                  showToast(`Confirm the scale for "${chosen.title}" first.`);
                }
              }}
              activeRevision={activeRevision}
              onSelectRevision={setActiveRevision}
              scaleZones={activeScaleZones}
              measurements={currentSheetMeasurements}
              calculatedRows={calculatedRows}
              folders={activeProject.folders}
              activeFolderId={activeFolderId}
              onSelectFolder={setActiveFolderId}
              onAddFolder={handleAddFolder}
              onUpdateFolderMultiplier={handleUpdateFolderMultiplier}
              onDeleteFolder={handleDeleteFolder}
              activeTool={activeTool}
              onSelectTool={tool => {
                setActiveTool(tool);
                if (tool === 'line') setActiveRecipeType('wall');
                else if (tool === 'count') setActiveRecipeType('count');
                else if (tool === 'polygon' || tool === 'rectangle') setActiveRecipeType('floor');
              }}
              activeRecipeType={activeRecipeType}
              onQuickRecipeSelect={recipe => {
                setActiveRecipeType(recipe);
                if (recipe === 'wall' || recipe === 'trench') setActiveTool('line');
                else if (recipe === 'count') setActiveTool('count');
                else setActiveTool('polygon');
              }}
              onApplyPreset={preset => {
                setActivePreset(preset);
                setActiveRecipeType(preset.recipeType);
                showToast(`Template selected: ${preset.name}`);
              }}
              selectedMeasurementId={selectedMeasurementId}
              onSelectMeasurement={setSelectedMeasurementId}
              onCompleteMeasurement={handleCompleteMeasurement}
              onUpdateMeasurement={handleUpdateMeasurement}
              onEditMeasurement={item => setEditingMeasurement(item)}
              onDeleteMeasurement={handleDeleteMeasurement}
              onCalibrateZone={handleCalibrateZone}
              onOpenScaleModal={() => setIsScaleModalOpen(true)}
              onOpenRevisionSync={() => setIsRevisionSyncOpen(true)}
              isMagnetEnabled={isMagnetEnabled}
              onToggleMagnet={() => setIsMagnetEnabled(v => !v)}
              isMagnifierEnabled={isMagnifierEnabled}
              onToggleMagnifier={() => setIsMagnifierEnabled(v => !v)}
              onChangePage={handleChangeSheetPage}
              selectedCurrency={selectedCurrency}
              onCurrencyChange={curr =>
                updateActiveProject(p => ({ ...p, currencyCode: curr.code }))
              }
              feedbackToast={feedbackToast}
              onDismissToast={() => setFeedbackToast(null)}
              aiAnalysisStatus={currentSheet.aiAnalysisStatus || 'idle'}
              aiAnalysisSummary={currentSheet.aiAnalysisSummary}
              aiAnalysisError={aiAnalysisError}
              onRunAutoAnalysis={() => runAutoTakeoffAnalysis(currentSheet)}
              onExportJson={handleExportProjectJson}
              onBackToScale={() => handleSelectStep('scale')}
            />
          )}
      </main>

      {/* MEASUREMENT DETAILS MODAL */}
      {editingMeasurement && activeProject && (
        <HiddenDimensionModal
          isOpen={true}
          measurement={editingMeasurement}
          folders={activeProject.folders}
          scaleZones={activeScaleZones}
          onSave={handleSaveMeasurement}
          onCancel={() => {
            setEditingMeasurement(null);
            setActiveTool('select');
          }}
        />
      )}

      {/* SCALE SETTINGS MODAL (accessible on demand during Step 4) */}
      {isScaleModalOpen && currentSheet && (
        <ScaleModal
          isOpen={true}
          currentScale={activeScaleZones[0]}
          sheetTitle={currentSheet.title}
          onClose={() => setIsScaleModalOpen(false)}
          onApplyScale={handleApplyScale}
          onStartTwoPointCalibration={() => setActiveTool('calibrate')}
        />
      )}

      {/* REVISION COMPARISON MODAL (only opened when requested via More tools) */}
      {isRevisionSyncOpen && activeProject && currentSheet && (
        <RevisionSyncView
          sheet={currentSheet}
          measurementsRevA={activeProject.measurements.filter(m => m.revision === 'RevA')}
          measurementsRevB={activeProject.measurements.filter(m => m.revision === 'RevB')}
          scaleZones={activeScaleZones}
          folders={activeProject.folders}
          onSyncAllToRevB={handleSyncAllToRevB}
          onUpdateMeasurement={handleUpdateMeasurement}
          onClose={() => setIsRevisionSyncOpen(false)}
        />
      )}
    </div>
  );
}
