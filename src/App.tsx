import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  MeasurementItem,
  FolderNode,
  DrawingSheet,
  RecipeType,
  TakeoffProject,
  ProjectCategory,
  AppModule,
  SaveStatus,
  VerificationStatus,
  RateLibraryItem,
  AppSettings,
  CostEstimateAdjustments,
  ActivityEvent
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
  loadRateLibrary,
  saveRateLibrary,
  loadAppSettings,
  saveAppSettings,
  createBlankProject,
  createSampleProject,
  createActivityEvent
} from './utils/projectStorage';
import { CurrencyConfig, SUPPORTED_CURRENCIES, DEFAULT_CURRENCY } from './utils/currency';
import { AppSidebar } from './components/AppSidebar';
import { TopWorkspaceBar } from './components/TopWorkspaceBar';
import { DashboardView } from './components/modules/DashboardView';
import { ProjectsView } from './components/modules/ProjectsView';
import { DrawingsView } from './components/modules/DrawingsView';
import { SplitTakeoffWorkspace } from './components/modules/SplitTakeoffWorkspace';
import { QuantityTakeoffTable } from './components/modules/QuantityTakeoffTable';
import { RateLibraryView } from './components/modules/RateLibraryView';
import { CostEstimatesView } from './components/modules/CostEstimatesView';
import { SettingsView } from './components/modules/SettingsView';
import { ProjectDetailsStep } from './components/steps/ProjectDetailsStep';
import { ExportResultsStep } from './components/steps/ExportResultsStep';
import { HiddenDimensionModal } from './components/HiddenDimensionModal';
import { ScaleModal } from './components/ScaleModal';
import { RevisionSyncView } from './components/RevisionSyncView';
import { formatDim } from './utils/geometry';
import { ArrowRight, Plus } from 'lucide-react';

export type AppStage = 'setup' | 'takeoff' | 'boq';

const MAX_HISTORY_DEPTH = 40;

export default function App() {
  // Persisted Workspace State
  const [projects, setProjects] = useState<TakeoffProject[]>(() => loadProjects());
  const [rateLibrary, setRateLibrary] = useState<RateLibraryItem[]>(() => loadRateLibrary());
  const [appSettings, setAppSettings] = useState<AppSettings>(() => loadAppSettings());

  // Navigation & Active Project State
  const [activeModule, setActiveModule] = useState<AppModule>('dashboard');
  const [activeProjectId, setActiveProjectId] = useState<string | null>(() => {
    const initial = loadProjects();
    return initial[0]?.id || null;
  });
  const [drawingsSubTab, setDrawingsSubTab] = useState<'sheets' | 'scale'>('sheets');
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [projectFormMode, setProjectFormMode] = useState<'none' | 'create' | 'edit'>('none');

  // Verified Autosave State
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('saved');
  const [saveError, setSaveError] = useState<string | null>(null);
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(() => Date.now());
  const isFirstSaveRef = useRef(true);

  // Per-project Undo / Redo Stacks for Measurements
  const [undoStacks, setUndoStacks] = useState<Record<string, MeasurementItem[][]>>({});
  const [redoStacks, setRedoStacks] = useState<Record<string, MeasurementItem[][]>>({});

  // Canvas & Tool State
  const [activeRevision, setActiveRevision] = useState<'RevA' | 'RevB'>('RevA');
  const [activeTool, setActiveTool] = useState<
    'select' | 'line' | 'polygon' | 'rectangle' | 'void' | 'count' | 'calibrate'
  >('select');
  const [activeFolderId, setActiveFolderId] = useState<string>('');
  const [activeRecipeType, setActiveRecipeType] = useState<RecipeType>('floor');
  const [selectedMeasurementId, setSelectedMeasurementId] = useState<string | null>(null);

  // Drawing Helpers
  const [isMagnetEnabled, setIsMagnetEnabled] = useState<boolean>(
    () => loadAppSettings().snapEnabledByDefault
  );
  const [isMagnifierEnabled, setIsMagnifierEnabled] = useState(false);

  // Modals & Toast Feedback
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

  const autoScaleCheckedRef = useRef<Set<string>>(new Set());

  const showToast = useCallback((msg: string, durationMs = 3600) => {
    setFeedbackToast(msg);
    window.setTimeout(() => {
      setFeedbackToast(prev => (prev === msg ? null : prev));
    }, durationMs);
  }, []);

  // Track elapsed upload time for slow-processing guidance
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

  // Verified Autosave Persistence for Projects
  const persistNow = useCallback((projectsToSave: TakeoffProject[]) => {
    setSaveStatus('saving');
    setSaveError(null);
    const res = saveProjects(projectsToSave);
    if (res.ok) {
      setSaveStatus('saved');
      setLastSavedAt(res.savedAt || Date.now());
      setSaveError(null);
    } else {
      setSaveStatus('failed');
      setSaveError(res.error || 'Failed to save projects to browser storage.');
    }
  }, []);

  useEffect(() => {
    if (isFirstSaveRef.current) {
      isFirstSaveRef.current = false;
      return;
    }
    if (!appSettings.autosaveEnabled) {
      setSaveStatus('unsaved');
      return;
    }
    setSaveStatus('saving');
    const timer = window.setTimeout(() => {
      persistNow(projects);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [projects, appSettings.autosaveEnabled, persistNow]);

  // Persist Rate Library & Settings
  useEffect(() => {
    const res = saveRateLibrary(rateLibrary);
    if (!res.ok) {
      setSaveStatus('failed');
      setSaveError(res.error || 'Could not save Rate Library.');
    }
  }, [rateLibrary]);

  useEffect(() => {
    saveAppSettings(appSettings);
  }, [appSettings]);

  // Active Project Derived Data
  const activeProject = useMemo(() => {
    if (!activeProjectId) return null;
    return projects.find(p => p.id === activeProjectId) || null;
  }, [projects, activeProjectId]);

  // Keep activeProjectId valid if deleted
  useEffect(() => {
    if (activeProjectId && !projects.some(p => p.id === activeProjectId)) {
      setActiveProjectId(projects[0]?.id || null);
    }
  }, [projects, activeProjectId]);

  useEffect(() => {
    if (activeProject && activeProject.folders.length > 0) {
      const exists = activeProject.folders.some(f => f.id === activeFolderId);
      if (!exists) {
        setActiveFolderId(activeProject.folders[0].id);
      }
    }
  }, [activeProject, activeFolderId]);

  const selectedCurrency: CurrencyConfig = useMemo(() => {
    const code = activeProject?.currencyCode || appSettings.defaultCurrencyCode;
    return SUPPORTED_CURRENCIES.find(c => c.code === code) || DEFAULT_CURRENCY;
  }, [activeProject, appSettings.defaultCurrencyCode]);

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
      activeScaleZones,
      rateLibrary
    );
  }, [activeProject, currentSheetMeasurements, activeScaleZones, rateLibrary]);

  // Project Updater with optional Activity Logging
  const updateActiveProject = useCallback(
    (
      updater: (project: TakeoffProject) => TakeoffProject,
      activity?: { type: ActivityEvent['type']; message: string }
    ) => {
      if (!activeProjectId) return;
      setProjects(prev =>
        prev.map(p => {
          if (p.id !== activeProjectId) return p;
          const updated = updater(p);
          const nextActivities = activity
            ? [
                createActivityEvent({
                  type: activity.type,
                  message: activity.message,
                  projectId: updated.id,
                  projectName: updated.name
                }),
                ...(updated.activities || [])
              ].slice(0, 50)
            : updated.activities || [];
          return {
            ...updated,
            activities: nextActivities,
            updatedAt: Date.now()
          };
        })
      );
    },
    [activeProjectId]
  );

  // Measurement mutation helper that automatically pushes prior snapshot onto Undo stack
  const mutateMeasurementsWithHistory = useCallback(
    (
      mutator: (prevMeasurements: MeasurementItem[]) => MeasurementItem[],
      activity?: { type: ActivityEvent['type']; message: string }
    ) => {
      if (!activeProjectId || !activeProject) return;
      const previousSnapshot = activeProject.measurements;
      setUndoStacks(prev => {
        const current = prev[activeProjectId] || [];
        return {
          ...prev,
          [activeProjectId]: [...current, previousSnapshot].slice(-MAX_HISTORY_DEPTH)
        };
      });
      setRedoStacks(prev => ({ ...prev, [activeProjectId]: [] }));
      updateActiveProject(
        p => ({ ...p, measurements: mutator(p.measurements) }),
        activity
      );
    },
    [activeProjectId, activeProject, updateActiveProject]
  );

  const canUndo = Boolean(activeProjectId && (undoStacks[activeProjectId]?.length || 0) > 0);
  const canRedo = Boolean(activeProjectId && (redoStacks[activeProjectId]?.length || 0) > 0);

  const handleUndo = useCallback(() => {
    if (!activeProjectId || !activeProject) return;
    const stack = undoStacks[activeProjectId] || [];
    if (stack.length === 0) return;

    const previous = stack[stack.length - 1];
    const currentSnapshot = activeProject.measurements;

    setUndoStacks(prev => ({
      ...prev,
      [activeProjectId]: stack.slice(0, -1)
    }));
    setRedoStacks(prev => ({
      ...prev,
      [activeProjectId]: [...(prev[activeProjectId] || []), currentSnapshot].slice(-MAX_HISTORY_DEPTH)
    }));

    updateActiveProject(p => ({ ...p, measurements: previous }));
    showToast('Undid last measurement change');
  }, [activeProjectId, activeProject, undoStacks, updateActiveProject, showToast]);

  const handleRedo = useCallback(() => {
    if (!activeProjectId || !activeProject) return;
    const stack = redoStacks[activeProjectId] || [];
    if (stack.length === 0) return;

    const nextSnapshot = stack[stack.length - 1];
    const currentSnapshot = activeProject.measurements;

    setRedoStacks(prev => ({
      ...prev,
      [activeProjectId]: stack.slice(0, -1)
    }));
    setUndoStacks(prev => ({
      ...prev,
      [activeProjectId]: [...(prev[activeProjectId] || []), currentSnapshot].slice(-MAX_HISTORY_DEPTH)
    }));

    updateActiveProject(p => ({ ...p, measurements: nextSnapshot }));
    showToast('Redid measurement change');
  }, [activeProjectId, activeProject, redoStacks, updateActiveProject, showToast]);

  // Global Keyboard Shortcuts (Undo, Redo, Escape, Quick Tools)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if ((e.metaKey || e.ctrlKey) && !isTyping) {
        if (e.key.toLowerCase() === 'z' && !e.shiftKey) {
          e.preventDefault();
          handleUndo();
          return;
        }
        if ((e.key.toLowerCase() === 'z' && e.shiftKey) || e.key.toLowerCase() === 'y') {
          e.preventDefault();
          handleRedo();
          return;
        }
      }

      if (isTyping) return;

      if (activeModule === 'manual-takeoff' || activeModule === 'ai-takeoff') {
        if (e.key === '1') setActiveTool('select');
        else if (e.key === '2') {
          setActiveTool('line');
          setActiveRecipeType('wall');
        } else if (e.key === '3') {
          setActiveTool('polygon');
          setActiveRecipeType('floor');
        } else if (e.key === '4') {
          setActiveTool('count');
          setActiveRecipeType('count');
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo, handleRedo, activeModule]);

  // ============================================================
  // PROJECT LIFECYCLE HANDLERS
  // ============================================================

  const handleOpenProject = (projectId: string, targetModule?: AppModule) => {
    const found = projects.find(p => p.id === projectId);
    if (!found) return;
    setActiveProjectId(found.id);
    setActiveRevision('RevA');
    setActiveTool('select');
    setSelectedMeasurementId(null);
    setUploadError(null);
    setFailedUploadFile(null);
    setUploadSuccessMessage(null);
    setAiAnalysisError(null);

    if (targetModule) {
      setActiveModule(targetModule);
      return;
    }

    if (found.sheets.length === 0) {
      setDrawingsSubTab('sheets');
      setActiveModule('drawings');
      return;
    }

    const sheet = found.sheets.find(s => s.id === found.activeSheetId) || found.sheets[0];
    const confirmed =
      typeof sheet?.scaleConfirmed === 'boolean' ? sheet.scaleConfirmed : sheet?.type === 'vector';
    if (!confirmed) {
      setDrawingsSubTab('scale');
      setActiveModule('drawings');
    } else {
      setActiveModule('manual-takeoff');
    }
  };

  const handleSaveProjectDetails = (details: {
    name: string;
    category: ProjectCategory;
    currencyCode: string;
    clientName: string;
    location: string;
  }) => {
    if (projectFormMode === 'create' || !activeProject) {
      const created = createBlankProject(details);
      setProjects(prev => [created, ...prev]);
      setActiveProjectId(created.id);
      setProjectFormMode('none');
      setDrawingsSubTab('sheets');
      setActiveModule('drawings');
      showToast(`Created project "${created.name}"`);
    } else {
      updateActiveProject(
        p => ({
          ...p,
          name: details.name,
          category: details.category,
          currencyCode: details.currencyCode,
          clientName: details.clientName,
          location: details.location
        }),
        { type: 'project_updated', message: `Updated details for "${details.name}"` }
      );
      setProjectFormMode('none');
      showToast('Project details updated');
    }
  };

  const handleDuplicateProject = (projectId: string) => {
    const source = projects.find(p => p.id === projectId);
    if (!source) return;
    const now = Date.now();
    const copyName = `${source.name} (Copy)`;
    const copyId = `proj_${now}_${Math.random().toString(36).slice(2, 6)}`;
    const clone: TakeoffProject = {
      ...JSON.parse(JSON.stringify(source)),
      id: copyId,
      name: copyName,
      isSample: false,
      status: 'active',
      createdAt: now,
      updatedAt: now,
      activities: [
        createActivityEvent({
          type: 'project_created',
          message: `Duplicated from "${source.name}"`,
          projectId: copyId,
          projectName: copyName
        })
      ]
    };
    setProjects(prev => [clone, ...prev]);
    setActiveProjectId(clone.id);
    showToast(`Duplicated "${source.name}"`);
  };

  const handleToggleProjectStatus = (projectId: string) => {
    setProjects(prev =>
      prev.map(p => {
        if (p.id !== projectId) return p;
        const nextStatus = p.status === 'completed' ? 'active' : 'completed';
        return {
          ...p,
          status: nextStatus,
          updatedAt: Date.now(),
          activities: [
            createActivityEvent({
              type: 'project_updated',
              message:
                nextStatus === 'completed'
                  ? `Marked takeoff "${p.name}" as completed`
                  : `Reopened "${p.name}" as active`,
              projectId: p.id,
              projectName: p.name
            }),
            ...(p.activities || [])
          ].slice(0, 50)
        };
      })
    );
  };

  const handleDeleteProject = (projectId: string) => {
    setProjects(prev => prev.filter(p => p.id !== projectId));
    showToast('Project deleted');
  };

  const handleRestoreSample = () => {
    const sample = createSampleProject();
    setProjects(prev => {
      const exists = prev.some(p => p.id === sample.id);
      return exists ? prev : [sample, ...prev];
    });
    setActiveProjectId(sample.id);
    setActiveModule('manual-takeoff');
    showToast('Sample residential project loaded');
  };

  // ============================================================
  // DRAWING UPLOAD, PAGINATION, ROTATION & SCALE CHECK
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

      updateActiveProject(
        p => ({
          ...p,
          scaleConfirmed: false,
          sheets: [newSheet, ...p.sheets],
          activeSheetId: newSheet.id
        }),
        { type: 'drawing_uploaded', message: `Uploaded drawing "${file.name}"` }
      );
      setUploadSuccessMessage(
        `"${file.name}" uploaded. Review orientation and pages, then confirm scale.`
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
    updateActiveProject(
      p => {
        const exists = p.sheets.some(s => s.id === sampleSheet.id);
        return {
          ...p,
          scaleConfirmed: true,
          sheets: exists ? p.sheets : [...p.sheets, sampleSheet],
          activeSheetId: sampleSheet.id
        };
      },
      { type: 'drawing_uploaded', message: `Added sample drawing "${sampleSheet.title}"` }
    );
    setUploadSuccessMessage(`Loaded "${sampleSheet.title}".`);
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
      showToast('Original PDF pages are unavailable after reloading. Re-upload the PDF to switch pages.');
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
        (targetSheet.rawFile?.type === 'application/pdf' ||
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
  // AI SCALE CHECK & AI TAKEOFF ANALYSIS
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

        updateActiveProject(
          p => ({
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
          }),
          {
            type: 'scale_confirmed',
            message: `Auto-verified scale ${verifiedRatio} on "${sheet.title}"`
          }
        );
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

  useEffect(() => {
    if (activeModule !== 'drawings' || drawingsSubTab !== 'scale' || !currentSheet) return;
    if (currentSheet.scaleConfirmed) return;
    const key = `${currentSheet.id}_${currentSheet.currentPage || 1}_${currentSheet.rotation || 0}`;
    if (autoScaleCheckedRef.current.has(key)) return;
    if (currentSheet.scaleCheckStatus && currentSheet.scaleCheckStatus !== 'idle') return;
    runScaleCheckForSheet(currentSheet);
  }, [activeModule, drawingsSubTab, currentSheet?.id, currentSheet?.currentPage, currentSheet?.rotation]);

  const runAutoTakeoffAnalysis = async (sheet: DrawingSheet) => {
    if (!activeProject || !sheet.url) return;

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

      mutateMeasurementsWithHistory(
        prev => {
          const manualOnly = prev.filter(m => (m.source || (m.id.startsWith('m_ai_') ? 'ai' : 'manual')) !== 'ai');
          return [...manualOnly, ...generated];
        },
        {
          type: 'ai_takeoff',
          message: `AI Takeoff identified ${generated.length} element${generated.length === 1 ? '' : 's'} on "${sheet.title}"`
        }
      );

      updateActiveProject(p => ({
        ...p,
        sheets: p.sheets.map(s =>
          s.id === sheet.id
            ? {
                ...s,
                aiAnalysisStatus: 'completed',
                aiAnalysisSummary: result.summary
              }
            : s
        )
      }));

      showToast(`AI Takeoff identified ${generated.length} elements for review`);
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

  // ============================================================
  // SCALE CALIBRATION
  // ============================================================

  const handleApplyScale = (
    ratio: string,
    pixelsPerMeter: number,
    method: 'standard' | 'custom' | 'calibrated' = 'standard'
  ) => {
    if (!activeProject) return;
    updateActiveProject(
      p => ({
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
      }),
      {
        type: 'scale_confirmed',
        message: `Confirmed scale ${ratio} (${method}) on "${currentSheet?.title || 'drawing'}"`
      }
    );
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

    updateActiveProject(
      p => ({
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
      }),
      {
        type: 'scale_confirmed',
        message: `Calibrated scale to ${computedRatio} (${formatDim(realMeters)}m reference)`
      }
    );

    setActiveTool('select');
    showToast(`Scale confirmed at ${computedRatio}`);
  };

  // ============================================================
  // MEASUREMENTS, INLINE EDITS, VERIFICATION, DUPLICATE, DELETE
  // ============================================================

  const handleCompleteMeasurement = (partialItem: Partial<MeasurementItem>) => {
    if (!activeProject) return;
    const newId = `m_${Date.now()}`;
    const newUid = `uid-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

    const effectiveTool = partialItem.tool || 'polygon';
    const inferredRecipe: RecipeType =
      partialItem.recipeType ||
      (effectiveTool === 'line'
        ? activeRecipeType === 'trench'
          ? 'trench'
          : 'wall'
        : effectiveTool === 'count'
        ? 'count'
        : activeRecipeType);

    const effectiveName =
      partialItem.name ||
      (partialItem.isVoid
        ? 'Opening Cutout'
        : effectiveTool === 'line'
        ? inferredRecipe === 'trench'
          ? 'Foundation Trench'
          : 'Measured Wall'
        : effectiveTool === 'count'
        ? 'Counted Item'
        : inferredRecipe === 'ceiling'
        ? 'Measured Ceiling'
        : inferredRecipe === 'roof'
        ? 'Measured Roof'
        : 'Measured Floor');

    const newItem: MeasurementItem = {
      id: newId,
      uid: newUid,
      name: effectiveName,
      folderId:
        partialItem.folderId || activeFolderId || activeProject.folders[0]?.id || 'f_general',
      sheetId: currentSheet?.id,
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
              height: appSettings.defaultWallHeight,
              thickness: appSettings.defaultWallThickness,
              outputLinear: true,
              outputArea: true,
              outputVolume: true,
              outputFormwork: false
            }
          : inferredRecipe === 'floor'
          ? {
              thickness: appSettings.defaultSlabThickness,
              outputNetArea: true,
              outputPerimeter: false,
              outputSkirting: true,
              autoDeductDoors: true,
              defaultDoorWidth: 0.9,
              outputSlabVolume: false
            }
          : {}),
      hiddenDimensionsPrompted: false,
      isUnlinkedMultiplier: false,
      isVoid: partialItem.isVoid,
      revision: activeRevision,
      timestamp: Date.now(),
      source: 'manual',
      verificationStatus: 'unverified'
    };

    if (newItem.isVoid) {
      handleSaveMeasurement({ ...newItem, hiddenDimensionsPrompted: true });
      return;
    }

    setEditingMeasurement(newItem);
  };

  const handleSaveMeasurement = (savedItem: MeasurementItem) => {
    const isExisting = Boolean(activeProject?.measurements.some(m => m.id === savedItem.id));
    mutateMeasurementsWithHistory(
      prev => {
        const idx = prev.findIndex(m => m.id === savedItem.id);
        const next = [...prev];
        if (idx >= 0) next[idx] = savedItem;
        else next.push(savedItem);
        return next;
      },
      {
        type: isExisting ? 'measurement_updated' : 'measurement_added',
        message: `${isExisting ? 'Updated' : 'Measured'} "${savedItem.name}"`
      }
    );
    setEditingMeasurement(null);
    setSelectedMeasurementId(savedItem.id);
    setActiveTool('select');
    showToast(`Saved "${savedItem.name}"`);
  };

  const handleUpdateMeasurement = (id: string, updates: Partial<MeasurementItem>) => {
    mutateMeasurementsWithHistory(
      prev => prev.map(m => (m.id === id ? { ...m, ...updates } : m)),
      updates.name
        ? { type: 'measurement_updated', message: `Renamed item to "${updates.name}"` }
        : undefined
    );
  };

  const handleInlineUpdateRowRate = (measurementId: string, rowId: string, rate: number) => {
    mutateMeasurementsWithHistory(
      prev =>
        prev.map(m => {
          if (m.id !== measurementId) return m;
          return {
            ...m,
            rowRateOverrides: {
              ...(m.rowRateOverrides || {}),
              [rowId]: rate
            }
          };
        }),
      {
        type: 'rate_applied',
        message: `Updated unit rate to ${selectedCurrency.symbol}${formatDim(rate, 2)}`
      }
    );
  };

  const handleSetVerification = (measurementIds: string[], status: VerificationStatus) => {
    const idSet = new Set(measurementIds);
    mutateMeasurementsWithHistory(
      prev =>
        prev.map(m =>
          idSet.has(m.id)
            ? {
                ...m,
                verificationStatus: status,
                verifiedAt: status === 'verified' ? Date.now() : undefined
              }
            : m
        ),
      {
        type: 'measurement_verified',
        message: `Marked ${measurementIds.length} item${measurementIds.length === 1 ? '' : 's'} as ${status}`
      }
    );
    showToast(
      `Marked ${measurementIds.length} item${measurementIds.length === 1 ? '' : 's'} as ${status}`
    );
  };

  const handleDuplicateMeasurement = (id: string) => {
    const source = activeProject?.measurements.find(m => m.id === id);
    if (!source) return;
    const now = Date.now();
    const cloned: MeasurementItem = {
      ...JSON.parse(JSON.stringify(source)),
      id: `m_${now}_${Math.random().toString(36).slice(2, 5)}`,
      uid: `uid-${now}-${Math.random().toString(36).slice(2, 6)}`,
      name: `${source.name} (Copy)`,
      points: (source.points || []).map(p => ({ x: p.x + 14, y: p.y + 14 })),
      timestamp: now,
      verificationStatus: 'unverified'
    };
    mutateMeasurementsWithHistory(
      prev => [...prev, cloned],
      { type: 'measurement_added', message: `Duplicated "${source.name}"` }
    );
    setSelectedMeasurementId(cloned.id);
    showToast(`Duplicated "${source.name}"`);
  };

  const handleDeleteMeasurements = (ids: string[]) => {
    const idSet = new Set(ids);
    mutateMeasurementsWithHistory(
      prev => prev.filter(m => !idSet.has(m.id)),
      {
        type: 'measurement_updated',
        message: `Removed ${ids.length} measurement${ids.length === 1 ? '' : 's'}`
      }
    );
    if (selectedMeasurementId && idSet.has(selectedMeasurementId)) {
      setSelectedMeasurementId(null);
    }
    showToast(`Removed ${ids.length} measurement${ids.length === 1 ? '' : 's'}`);
  };

  const handleToggleUnlink = (id: string) => {
    mutateMeasurementsWithHistory(prev =>
      prev.map(m => (m.id === id ? { ...m, isUnlinkedMultiplier: !m.isUnlinkedMultiplier } : m))
    );
  };

  // ============================================================
  // FOLDERS, REVISIONS, COST ADJUSTMENTS, BACKUPS & IMPORTS
  // ============================================================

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
    updateActiveProject(p => ({ ...p, folders: [...p.folders, newFolder] }));
    setActiveFolderId(newFolder.id);
  };

  const handleUpdateFolderMultiplier = (folderId: string, multiplier: number) => {
    updateActiveProject(p => ({
      ...p,
      folders: p.folders.map(f => (f.id === folderId ? { ...f, multiplier } : f))
    }));
  };

  const handleDeleteFolder = (folderId: string) => {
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

    mutateMeasurementsWithHistory(
      prev => [...prev.filter(m => m.revision === 'RevA'), ...newRevBItems],
      { type: 'project_updated', message: 'Synced measurements to Revision B' }
    );
    setActiveRevision('RevB');
    showToast('Measurements synced to Revision B');
  };

  const handleApplyLibraryToActiveProject = () => {
    if (!activeProject) return;
    mutateMeasurementsWithHistory(
      prev =>
        prev.map(m => {
          const { rowRateOverrides: _r, unitRateOverride: _u, ...rest } = m;
          return rest;
        }),
      { type: 'rate_applied', message: 'Applied Rate Library defaults across project BOQ' }
    );
    showToast('Rate Library defaults applied to active project');
  };

  const handleUpdateCostAdjustments = (adj: CostEstimateAdjustments) => {
    updateActiveProject(p => ({ ...p, costAdjustments: adj }));
  };

  const handleExportProjectJson = () => {
    if (!activeProject) return;
    const projectData = {
      type: 'qs_takeoff_project_backup',
      version: 2,
      exportedAt: new Date().toISOString(),
      project: activeProject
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

  const handleExportFullWorkspaceJson = () => {
    const payload = {
      type: 'qs_takeoff_workspace_backup',
      version: 2,
      exportedAt: new Date().toISOString(),
      projects,
      rateLibrary,
      appSettings
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json'
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `QS_Takeoff_Pro_Workspace_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Full workspace backup downloaded');
  };

  const handleImportProjectFile = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);

      if (parsed?.type === 'qs_takeoff_workspace_backup' && Array.isArray(parsed.projects)) {
        setProjects(prev => {
          const existingIds = new Set(prev.map(p => p.id));
          const incoming = parsed.projects.filter((p: TakeoffProject) => !existingIds.has(p.id));
          return [...incoming, ...prev];
        });
        if (Array.isArray(parsed.rateLibrary) && parsed.rateLibrary.length > 0) {
          setRateLibrary(parsed.rateLibrary);
        }
        showToast(`Imported workspace backup (${parsed.projects.length} projects)`);
        return;
      }

      const importedProject: TakeoffProject | null = parsed?.project?.id
        ? parsed.project
        : parsed?.project && Array.isArray(parsed.measurements)
        ? {
            ...createBlankProject({
              name: String(parsed.project),
              category: (parsed.category as ProjectCategory) || 'Residential',
              currencyCode: String(parsed.currency || DEFAULT_CURRENCY.code)
            }),
            folders: Array.isArray(parsed.folders) ? parsed.folders : [],
            scaleZones: Array.isArray(parsed.scaleZones) ? parsed.scaleZones : [],
            measurements: parsed.measurements
          }
        : null;

      if (!importedProject) {
        showToast('Unrecognized backup file format.');
        return;
      }

      const uniqueId = projects.some(p => p.id === importedProject.id)
        ? `proj_imp_${Date.now()}`
        : importedProject.id;
      const finalProject: TakeoffProject = {
        ...importedProject,
        id: uniqueId,
        updatedAt: Date.now()
      };

      setProjects(prev => [finalProject, ...prev]);
      setActiveProjectId(finalProject.id);
      showToast(`Imported "${finalProject.name}"`);
    } catch {
      showToast('Could not read that JSON backup file.');
    }
  };

  // ============================================================
  // RENDER ENTERPRISE APPLICATION SHELL
  // ============================================================

  const renderNoActiveProjectCard = (title: string) => (
    <div className="h-full flex items-center justify-center bg-[#f8fafc] p-6">
      <div className="bg-white border border-slate-200 rounded-xl p-8 max-w-md w-full text-center space-y-4">
        <h2 className="text-base font-semibold text-slate-900">{title}</h2>
        <p className="text-xs text-slate-600 leading-relaxed">
          Select a project from the sidebar or create a new project to begin.
        </p>
        <div className="flex items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={() => setProjectFormMode('create')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Create New Project</span>
          </button>
          <button
            type="button"
            onClick={handleRestoreSample}
            className="px-4 py-2 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium cursor-pointer"
          >
            Load Sample
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex w-screen h-screen overflow-hidden bg-[#f8fafc] text-slate-900">
      {/* Persistent Collapsible Enterprise Sidebar */}
      <AppSidebar
        activeModule={activeModule}
        collapsed={appSettings.sidebarCollapsed}
        mobileOpen={isMobileSidebarOpen}
        projects={projects}
        activeProjectId={activeProjectId}
        onSelectModule={mod => {
          setProjectFormMode('none');
          setActiveModule(mod);
        }}
        onToggleCollapse={() =>
          setAppSettings(prev => ({ ...prev, sidebarCollapsed: !prev.sidebarCollapsed }))
        }
        onCloseMobile={() => setIsMobileSidebarOpen(false)}
        onSelectProject={id => {
          setActiveProjectId(id);
          setSelectedMeasurementId(null);
        }}
        onCreateNewProject={() => setProjectFormMode('create')}
      />

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        <TopWorkspaceBar
          activeModule={activeModule}
          activeProject={activeProject}
          saveStatus={saveStatus}
          saveError={saveError}
          lastSavedAt={lastSavedAt}
          canUndo={canUndo}
          canRedo={canRedo}
          onOpenMobileMenu={() => setIsMobileSidebarOpen(true)}
          onUndo={handleUndo}
          onRedo={handleRedo}
          onRetrySave={() => persistNow(projects)}
          onExportBackup={handleExportFullWorkspaceJson}
          onCreateNewProject={() => setProjectFormMode('create')}
          onEditProjectDetails={
            activeProject ? () => setProjectFormMode('edit') : undefined
          }
          onSelectModule={mod => {
            setProjectFormMode('none');
            setActiveModule(mod);
          }}
        />

        <main className="flex-1 overflow-hidden relative">
          {projectFormMode !== 'none' ? (
            <ProjectDetailsStep
              name={projectFormMode === 'edit' ? activeProject?.name || '' : ''}
              category={projectFormMode === 'edit' ? activeProject?.category || 'Residential' : 'Residential'}
              currencyCode={
                projectFormMode === 'edit'
                  ? activeProject?.currencyCode || appSettings.defaultCurrencyCode
                  : appSettings.defaultCurrencyCode
              }
              clientName={projectFormMode === 'edit' ? activeProject?.clientName || '' : ''}
              location={projectFormMode === 'edit' ? activeProject?.location || '' : ''}
              isNewProject={projectFormMode === 'create'}
              onSaveAndContinue={handleSaveProjectDetails}
              onCancel={() => setProjectFormMode('none')}
            />
          ) : activeModule === 'dashboard' ? (
            <DashboardView
              projects={projects}
              activeProjectId={activeProjectId}
              rateLibrary={rateLibrary}
              onCreateNewProject={() => setProjectFormMode('create')}
              onContinueProject={id => handleOpenProject(id)}
              onOpenProjectModule={(id, mod) => handleOpenProject(id, mod)}
              onNavigateModule={setActiveModule}
              onRestoreSample={handleRestoreSample}
            />
          ) : activeModule === 'projects' ? (
            <ProjectsView
              projects={projects}
              activeProjectId={activeProjectId}
              rateLibrary={rateLibrary}
              onCreateNewProject={() => setProjectFormMode('create')}
              onOpenProject={(id, mod) => handleOpenProject(id, mod)}
              onDuplicateProject={handleDuplicateProject}
              onToggleProjectStatus={handleToggleProjectStatus}
              onDeleteProject={handleDeleteProject}
              onImportProjectFile={handleImportProjectFile}
              onRestoreSample={handleRestoreSample}
            />
          ) : activeModule === 'drawings' ? (
            activeProject ? (
              <DrawingsView
                sheets={activeProject.sheets}
                activeSheetId={activeProject.activeSheetId}
                currentSheet={currentSheet}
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
                initialSubTab={drawingsSubTab}
                onUploadFile={handleUploadFile}
                onRetryUpload={handleRetryUpload}
                onDismissFailedFile={() => {
                  setUploadError(null);
                  setFailedUploadFile(null);
                }}
                onSelectSheet={id => {
                  const chosen = activeProject.sheets.find(s => s.id === id);
                  const confirmed = chosen
                    ? Boolean(chosen.scaleConfirmed ?? chosen.type === 'vector')
                    : false;
                  updateActiveProject(p => ({
                    ...p,
                    activeSheetId: id,
                    scaleConfirmed: confirmed
                  }));
                }}
                onAddSampleSheet={handleAddSampleSheet}
                onRemoveSheet={handleRemoveSheet}
                onChangePage={handleChangeSheetPage}
                onRotateSheet={handleRotateSheet}
                onRecheckScale={() => currentSheet && runScaleCheckForSheet(currentSheet)}
                onApplyScale={handleApplyScale}
                onCalibrateZone={handleCalibrateZone}
                onContinueToTakeoff={() => setActiveModule('manual-takeoff')}
                onBackToProjects={() => setActiveModule('projects')}
              />
            ) : (
              renderNoActiveProjectCard('Select a project to manage drawings')
            )
          ) : activeModule === 'manual-takeoff' || activeModule === 'ai-takeoff' ? (
            activeProject ? (
              <SplitTakeoffWorkspace
                mode={activeModule === 'ai-takeoff' ? 'ai' : 'manual'}
                project={activeProject}
                sheets={activeProject.sheets}
                currentSheet={currentSheet}
                activeRevision={activeRevision}
                scaleZones={activeScaleZones}
                scaleConfirmed={activeSheetScaleConfirmed}
                measurements={currentSheetMeasurements}
                calculatedRows={calculatedRows}
                folders={activeProject.folders}
                activeFolderId={activeFolderId}
                activeTool={activeTool}
                activeRecipeType={activeRecipeType}
                selectedMeasurementId={selectedMeasurementId}
                isMagnetEnabled={isMagnetEnabled}
                isMagnifierEnabled={isMagnifierEnabled}
                currency={selectedCurrency}
                isAnalyzingAi={currentSheet?.aiAnalysisStatus === 'analyzing'}
                aiAnalysisError={aiAnalysisError}
                aiAnalysisSummary={currentSheet?.aiAnalysisSummary}
                isTransformingSheet={isTransformingSheet}
                onSelectSheet={id => {
                  const chosen = activeProject.sheets.find(s => s.id === id);
                  const confirmed = chosen
                    ? Boolean(chosen.scaleConfirmed ?? chosen.type === 'vector')
                    : false;
                  updateActiveProject(p => ({
                    ...p,
                    activeSheetId: id,
                    scaleConfirmed: confirmed
                  }));
                }}
                onSelectRevision={setActiveRevision}
                onSelectFolder={setActiveFolderId}
                onAddFolder={handleAddFolder}
                onUpdateFolderMultiplier={handleUpdateFolderMultiplier}
                onDeleteFolder={handleDeleteFolder}
                onSelectTool={setActiveTool}
                onSelectRecipeType={setActiveRecipeType}
                onSelectMeasurement={setSelectedMeasurementId}
                onCompleteMeasurement={handleCompleteMeasurement}
                onUpdateMeasurement={handleUpdateMeasurement}
                onEditMeasurementDimensions={id => {
                  const target = activeProject.measurements.find(m => m.id === id);
                  if (target) setEditingMeasurement(target);
                }}
                onInlineUpdateRowRate={handleInlineUpdateRowRate}
                onSetVerification={handleSetVerification}
                onDuplicateMeasurement={handleDuplicateMeasurement}
                onDeleteMeasurements={handleDeleteMeasurements}
                onToggleUnlink={handleToggleUnlink}
                onCalibrateZone={handleCalibrateZone}
                onOpenScaleModal={() => setIsScaleModalOpen(true)}
                onOpenRevisionSync={() => setIsRevisionSyncOpen(true)}
                onToggleMagnet={() => setIsMagnetEnabled(v => !v)}
                onToggleMagnifier={() => setIsMagnifierEnabled(v => !v)}
                onChangePage={handleChangeSheetPage}
                onRotateSheet={delta => currentSheet && handleRotateSheet(currentSheet.id, delta)}
                onRunAiTakeoff={() => currentSheet && runAutoTakeoffAnalysis(currentSheet)}
                onGoToDrawings={() => {
                  setDrawingsSubTab('sheets');
                  setActiveModule('drawings');
                }}
                onCurrencyChange={curr =>
                  updateActiveProject(p => ({ ...p, currencyCode: curr.code }))
                }
              />
            ) : (
              renderNoActiveProjectCard('Select a project to start quantity takeoff')
            )
          ) : activeModule === 'boq' ? (
            activeProject ? (
              <div className="h-full flex flex-col overflow-hidden bg-[#f8fafc]">
                <div className="bg-white border-b border-slate-200 px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3 shrink-0">
                  <div>
                    <h2 className="text-base sm:text-lg font-semibold text-slate-900">
                      Bill of Quantities — {activeProject.name}
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Review grouped trade quantities, edit descriptions and unit rates inline,
                      and verify items prior to tender export.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveModule('cost-estimates')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium cursor-pointer"
                    >
                      <span>Cost Estimate</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveModule('reports')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer"
                    >
                      <span>Export BOQ</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <div className="flex-1 overflow-hidden">
                  <QuantityTakeoffTable
                    rows={calculatedRows}
                    measurements={currentSheetMeasurements}
                    folders={activeProject.folders}
                    selectedMeasurementId={selectedMeasurementId}
                    currency={selectedCurrency}
                    compact={false}
                    onSelectMeasurement={id => setSelectedMeasurementId(id)}
                    onEditMeasurementDimensions={id => {
                      const target = activeProject.measurements.find(m => m.id === id);
                      if (target) setEditingMeasurement(target);
                    }}
                    onInlineUpdateMeasurement={handleUpdateMeasurement}
                    onInlineUpdateRowRate={handleInlineUpdateRowRate}
                    onSetVerification={handleSetVerification}
                    onDuplicateMeasurement={handleDuplicateMeasurement}
                    onDeleteMeasurements={handleDeleteMeasurements}
                    onToggleUnlink={handleToggleUnlink}
                    onCurrencyChange={curr =>
                      updateActiveProject(p => ({ ...p, currencyCode: curr.code }))
                    }
                    onLocateOnDrawing={id => {
                      setSelectedMeasurementId(id);
                      setActiveModule('manual-takeoff');
                    }}
                  />
                </div>
              </div>
            ) : (
              renderNoActiveProjectCard('Select a project to view its Bill of Quantities')
            )
          ) : activeModule === 'rate-library' ? (
            <RateLibraryView
              rates={rateLibrary}
              currency={selectedCurrency}
              activeProjectName={activeProject?.name}
              onUpdateRates={setRateLibrary}
              onApplyLibraryToProject={activeProject ? handleApplyLibraryToActiveProject : undefined}
            />
          ) : activeModule === 'cost-estimates' ? (
            <CostEstimatesView
              project={activeProject}
              rows={calculatedRows}
              currency={selectedCurrency}
              onUpdateAdjustments={handleUpdateCostAdjustments}
              onGoToBoq={() => setActiveModule('boq')}
              onGoToReports={() => setActiveModule('reports')}
              onCreateNewProject={() => setProjectFormMode('create')}
            />
          ) : activeModule === 'reports' ? (
            activeProject ? (
              <ExportResultsStep
                project={activeProject}
                rows={calculatedRows}
                currency={selectedCurrency}
                activeSheetTitle={currentSheet?.title || 'No sheet loaded'}
                activeScaleRatio={
                  activeScaleZones[0]?.ratio || currentSheet?.defaultScale || '1:100'
                }
                onExportJson={handleExportProjectJson}
                onBackToBoQ={() => setActiveModule('boq')}
                onBackHome={() => setActiveModule('projects')}
                onExportLogged={format =>
                  updateActiveProject(
                    p => p,
                    { type: 'export_generated', message: `Exported ${format}` }
                  )
                }
              />
            ) : (
              renderNoActiveProjectCard('Select a project to generate reports and exports')
            )
          ) : (
            <SettingsView
              settings={appSettings}
              projectCount={projects.length}
              onUpdateSettings={next => {
                setAppSettings(next);
                setIsMagnetEnabled(next.snapEnabledByDefault);
              }}
              onExportWorkspaceBackup={handleExportFullWorkspaceJson}
              onImportProjectFile={handleImportProjectFile}
            />
          )}
        </main>
      </div>

      {/* Preserved Modals: Hidden Dimension Recipe Editor, Scale Modal, Revision Sync */}
      {editingMeasurement && activeProject && (
        <HiddenDimensionModal
          measurement={editingMeasurement}
          folders={activeProject.folders}
          onSave={handleSaveMeasurement}
          onCancel={() => {
            setEditingMeasurement(null);
            setActiveTool('select');
          }}
        />
      )}

      {isScaleModalOpen && activeProject && (
        <ScaleModal
          scaleZones={activeScaleZones}
          onUpdateScaleZones={zones => {
            updateActiveProject(
              p => ({
                ...p,
                scaleConfirmed: true,
                scaleZones: zones,
                sheets: p.sheets.map(s =>
                  s.id === currentSheet?.id
                    ? {
                        ...s,
                        scaleZones: zones,
                        defaultScale: zones[0]?.ratio || s.defaultScale,
                        scaleConfirmed: true,
                        scaleMethod: 'standard'
                      }
                    : s
                )
              }),
              {
                type: 'scale_confirmed',
                message: `Updated drawing scale to ${zones[0]?.ratio || 'custom'}`
              }
            );
          }}
          onActivateCalibrateTool={() => {
            setIsScaleModalOpen(false);
            setActiveTool('calibrate');
            showToast('Click two points with a known distance on the drawing.');
          }}
          onClose={() => setIsScaleModalOpen(false)}
        />
      )}

      {isRevisionSyncOpen && activeProject && currentSheet && (
        <RevisionSyncView
          sheet={currentSheet}
          measurements={activeProject.measurements}
          folders={activeProject.folders}
          scaleZones={activeScaleZones}
          onClose={() => setIsRevisionSyncOpen(false)}
          onSyncAllToRevB={handleSyncAllToRevB}
          currencySymbol={selectedCurrency.symbol}
        />
      )}

      {/* Subtle Toast Notification */}
      {feedbackToast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 bg-slate-900 text-white text-xs font-medium px-4 py-2.5 rounded-lg shadow-lg border border-slate-700 no-print"
        >
          {feedbackToast}
        </div>
      )}
    </div>
  );
}
