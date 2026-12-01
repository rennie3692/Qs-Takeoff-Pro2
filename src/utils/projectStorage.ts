import {
  TakeoffProject,
  DrawingSheet,
  FolderNode,
  MeasurementItem,
  ProjectCategory,
  RateLibraryItem,
  AppSettings,
  ActivityEvent,
  CostEstimateAdjustments
} from '../types/takeoff';
import {
  SAMPLE_SHEETS,
  INITIAL_FOLDERS,
  INITIAL_MEASUREMENTS,
  INITIAL_SCALE_ZONES
} from '../data/sampleDrawings';
import { DEFAULT_CURRENCY } from './currency';

export const PROJECTS_STORAGE_KEY = 'qs_takeoff_pro_projects_v2';
const LEGACY_STORAGE_KEY = 'qs_takeoff_pro_data_v1';
export const RATE_LIBRARY_STORAGE_KEY = 'qs_takeoff_pro_rates_v1';
export const APP_SETTINGS_STORAGE_KEY = 'qs_takeoff_pro_settings_v1';

export interface SaveResult {
  ok: boolean;
  savedAt?: number;
  bytes?: number;
  error?: string;
  trimmedLargeImages?: boolean;
}

export const DEFAULT_COST_ADJUSTMENTS: CostEstimateAdjustments = {
  preliminariesPercent: 8,
  contingencyPercent: 5,
  overheadProfitPercent: 10,
  taxPercent: 0
};

export const DEFAULT_APP_SETTINGS: AppSettings = {
  defaultCurrencyCode: DEFAULT_CURRENCY.code,
  defaultWallHeight: 2.8,
  defaultWallThickness: 0.23,
  defaultSlabThickness: 0.15,
  snapEnabledByDefault: true,
  autosaveEnabled: true,
  sidebarCollapsed: false
};

export const DEFAULT_RATE_LIBRARY: RateLibraryItem[] = [
  {
    id: 'rate_sub_excavation',
    code: 'SUB-01',
    description: 'Trench Excavation & Disposal',
    trade: 'Substructure / Excavation',
    unit: 'm³',
    unitRate: 28.5,
    notes: 'Standard mechanical excavation in medium soil',
    updatedAt: Date.now()
  },
  {
    id: 'rate_sub_bedding',
    code: 'SUB-02',
    description: 'Foundation Trench Blinding / Bedding',
    trade: 'Substructure / Excavation',
    unit: 'm²',
    unitRate: 12.0,
    notes: '50mm lean concrete blinding',
    updatedAt: Date.now()
  },
  {
    id: 'rate_wall_linear',
    code: 'SUP-01',
    description: 'Wall Setting Out & Damp Proof Course',
    trade: 'Superstructure / Walls',
    unit: 'm',
    unitRate: 15.0,
    notes: 'Linear wall base preparation',
    updatedAt: Date.now()
  },
  {
    id: 'rate_wall_area',
    code: 'SUP-02',
    description: 'Blockwork / Masonry Wall Construction',
    trade: 'Superstructure / Walls',
    unit: 'm²',
    unitRate: 48.5,
    notes: 'Supply and lay standard masonry with mortar',
    updatedAt: Date.now()
  },
  {
    id: 'rate_wall_vol',
    code: 'SUP-03',
    description: 'Structural Wall Concrete / Solid Masonry',
    trade: 'Superstructure / Walls',
    unit: 'm³',
    unitRate: 185.0,
    notes: 'In-situ structural concrete or solid wall volume',
    updatedAt: Date.now()
  },
  {
    id: 'rate_roof_sloped',
    code: 'ROF-01',
    description: 'Pitched Roof Covering & Underlay',
    trade: 'Roofing & Rainwater',
    unit: 'm²',
    unitRate: 65.0,
    notes: 'True sloped area rate including battens',
    updatedAt: Date.now()
  },
  {
    id: 'rate_roof_ridge',
    code: 'ROF-02',
    description: 'Ridge / Hip / Eave Rainwater Goods',
    trade: 'Roofing & Rainwater',
    unit: 'm',
    unitRate: 35.0,
    notes: 'Linear roofing flashings & gutters',
    updatedAt: Date.now()
  },
  {
    id: 'rate_ceil_area',
    code: 'CEI-01',
    description: 'Suspended Plasterboard Ceiling & Bulkheads',
    trade: 'Ceilings & Partitions',
    unit: 'm²',
    unitRate: 38.0,
    notes: 'Includes metal grid, boarding & jointing',
    updatedAt: Date.now()
  },
  {
    id: 'rate_ceil_cornice',
    code: 'CEI-02',
    description: 'Perimeter Cove Cornice Moulding',
    trade: 'Ceilings & Partitions',
    unit: 'm',
    unitRate: 14.5,
    notes: 'Supply and fix perimeter cornice',
    updatedAt: Date.now()
  },
  {
    id: 'rate_floor_area',
    code: 'FIN-01',
    description: 'Floor Finish & Levelling Screed',
    trade: 'Finishes & Flooring',
    unit: 'm²',
    unitRate: 52.0,
    notes: 'Standard ceramic / engineered floor finish',
    updatedAt: Date.now()
  },
  {
    id: 'rate_floor_slab',
    code: 'FIN-02',
    description: 'Reinforced Concrete Floor Slab (C30)',
    trade: 'Finishes & Flooring',
    unit: 'm³',
    unitRate: 165.0,
    notes: 'Ready-mix poured, vibrated and power-floated',
    updatedAt: Date.now()
  },
  {
    id: 'rate_floor_skirting',
    code: 'FIN-03',
    description: 'Timber / Tile Skirting Baseboard',
    trade: 'Finishes & Flooring',
    unit: 'm',
    unitRate: 16.5,
    notes: '100mm skirting net of door openings',
    updatedAt: Date.now()
  },
  {
    id: 'rate_count_door',
    code: 'FIT-01',
    description: 'Internal Door Set, Frame & Ironmongery',
    trade: 'Doors, Fittings & Equipment',
    unit: 'nr',
    unitRate: 240.0,
    notes: 'Supply and hang complete door assembly',
    updatedAt: Date.now()
  }
];

export function createActivityEvent(params: {
  type: ActivityEvent['type'];
  message: string;
  projectId: string;
  projectName: string;
}): ActivityEvent {
  return {
    id: `act_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    timestamp: Date.now(),
    type: params.type,
    message: params.message,
    projectId: params.projectId,
    projectName: params.projectName
  };
}

function normalizeProject(raw: TakeoffProject): TakeoffProject {
  const normalizedMeasurements: MeasurementItem[] = (raw.measurements || []).map(m => ({
    ...m,
    source: m.source || (m.id.startsWith('m_ai_') ? 'ai' : 'manual'),
    verificationStatus: m.verificationStatus || 'unverified'
  }));

  return {
    ...raw,
    status: raw.status || 'active',
    costAdjustments: raw.costAdjustments
      ? { ...DEFAULT_COST_ADJUSTMENTS, ...raw.costAdjustments }
      : { ...DEFAULT_COST_ADJUSTMENTS },
    activities: Array.isArray(raw.activities) ? raw.activities : [],
    measurements: normalizedMeasurements
  };
}

export function createSampleProject(): TakeoffProject {
  const now = Date.now();
  let migratedFolders = INITIAL_FOLDERS;
  let migratedMeasurements = INITIAL_MEASUREMENTS;
  let migratedCurrency = DEFAULT_CURRENCY.code;

  try {
    const legacyFolders = localStorage.getItem(`${LEGACY_STORAGE_KEY}_folders`);
    const legacyMeasurements = localStorage.getItem(`${LEGACY_STORAGE_KEY}_measurements`);
    const legacyCurrency = localStorage.getItem(`${LEGACY_STORAGE_KEY}_currency`);

    if (legacyFolders) {
      const parsed = JSON.parse(legacyFolders);
      if (Array.isArray(parsed) && parsed.length > 0) migratedFolders = parsed;
    }
    if (legacyMeasurements) {
      const parsed = JSON.parse(legacyMeasurements);
      if (Array.isArray(parsed)) migratedMeasurements = parsed;
    }
    if (legacyCurrency) {
      const parsed = JSON.parse(legacyCurrency);
      if (parsed?.code) migratedCurrency = parsed.code;
    }
  } catch {
    // Fallback to initial defaults
  }

  const projectId = 'proj_sample_oakwood';
  const projectName = 'Oakwood Residential — Ground Floor';

  return normalizeProject({
    id: projectId,
    name: projectName,
    clientName: 'Oakwood Developments',
    location: 'Sample Project',
    category: 'Residential',
    currencyCode: migratedCurrency,
    activeSheetId: SAMPLE_SHEETS[0].id,
    sheets: SAMPLE_SHEETS,
    folders: migratedFolders,
    measurements: migratedMeasurements.map((m, idx) => ({
      ...m,
      source: 'manual',
      verificationStatus: idx < 2 ? 'verified' : 'unverified'
    })),
    scaleZones: INITIAL_SCALE_ZONES,
    scaleConfirmed: true,
    lastStep: 'measure',
    createdAt: now - 86400000 * 2,
    updatedAt: now - 1800000,
    isSample: true,
    status: 'active',
    costAdjustments: { ...DEFAULT_COST_ADJUSTMENTS },
    activities: [
      {
        id: 'act_sample_1',
        timestamp: now - 86400000 * 2,
        type: 'project_created',
        message: 'Sample residential takeoff workspace initialized',
        projectId,
        projectName
      },
      {
        id: 'act_sample_2',
        timestamp: now - 3600000 * 3,
        type: 'scale_confirmed',
        message: 'Scale confirmed at 1:100 on Ground Floor Plan',
        projectId,
        projectName
      }
    ]
  });
}

export function createBlankProject(params: {
  name: string;
  category: ProjectCategory;
  currencyCode: string;
  clientName?: string;
  location?: string;
}): TakeoffProject {
  const now = Date.now();
  const projectId = `proj_${now}_${Math.random().toString(36).slice(2, 6)}`;
  const projectName = params.name.trim() || 'Untitled Project';

  const defaultFolders: FolderNode[] = [
    {
      id: `f_general_${now}`,
      name: 'General Building',
      code: 'GEN-01',
      type: 'folder',
      multiplier: 1,
      color: '#0f766e'
    },
    {
      id: `f_ground_${now}`,
      name: 'Ground Floor',
      code: 'GF-01',
      type: 'folder',
      multiplier: 1,
      color: '#2563eb'
    }
  ];

  return normalizeProject({
    id: projectId,
    name: projectName,
    clientName: params.clientName?.trim() || '',
    location: params.location?.trim() || '',
    category: params.category,
    currencyCode: params.currencyCode || DEFAULT_CURRENCY.code,
    activeSheetId: '',
    sheets: [],
    folders: defaultFolders,
    measurements: [],
    scaleZones: [
      {
        id: `sz_default_${now}`,
        name: 'Drawing Scale (1:100)',
        ratio: '1:100',
        pixelsPerMeter: 40,
        isDefault: true
      }
    ],
    scaleConfirmed: false,
    lastStep: 'upload',
    createdAt: now,
    updatedAt: now,
    isSample: false,
    status: 'active',
    costAdjustments: { ...DEFAULT_COST_ADJUSTMENTS },
    activities: [
      createActivityEvent({
        type: 'project_created',
        message: `Created project "${projectName}"`,
        projectId,
        projectName
      })
    ]
  });
}

function sanitizeSheetForStorage(
  sheet: DrawingSheet,
  maxImageLength: number
): { sheet: DrawingSheet; trimmed: boolean } {
  const { rawBuffer: _rawBuffer, rawFile: _rawFile, ...serializable } = sheet;
  if (serializable.url && serializable.url.length > maxImageLength) {
    return { sheet: { ...serializable, url: undefined }, trimmed: true };
  }
  return { sheet: serializable, trimmed: false };
}

export function loadProjects(): TakeoffProject[] {
  try {
    const raw = localStorage.getItem(PROJECTS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.map(normalizeProject);
      }
    }
  } catch (err) {
    console.warn('Could not load saved projects:', err);
  }
  return [createSampleProject()];
}

export function saveProjects(projects: TakeoffProject[]): SaveResult {
  const attemptWrite = (maxImgLen: number): SaveResult => {
    let trimmedLargeImages = false;
    const sanitized = projects.map(p => ({
      ...p,
      sheets: p.sheets.map(s => {
        const res = sanitizeSheetForStorage(s, maxImgLen);
        if (res.trimmed) trimmedLargeImages = true;
        return res.sheet;
      })
    }));
    const payload = JSON.stringify(sanitized);
    localStorage.setItem(PROJECTS_STORAGE_KEY, payload);
    // Verify persistence via read-back check
    const readBack = localStorage.getItem(PROJECTS_STORAGE_KEY);
    if (readBack === null || readBack.length !== payload.length) {
      return {
        ok: false,
        error: 'Storage verification failed after writing. Please export a JSON backup.'
      };
    }
    return {
      ok: true,
      savedAt: Date.now(),
      bytes: payload.length,
      trimmedLargeImages
    };
  };

  try {
    return attemptWrite(1_800_000);
  } catch (firstErr) {
    // Retry once by shedding embedded raster previews while keeping all measurements & metadata safe
    try {
      const fallbackResult = attemptWrite(0);
      if (fallbackResult.ok) {
        return {
          ...fallbackResult,
          trimmedLargeImages: true
        };
      }
      return fallbackResult;
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : firstErr instanceof Error
          ? firstErr.message
          : 'Browser storage quota exceeded.';
      return {
        ok: false,
        error: `Could not autosave to browser storage (${msg}). Export a JSON backup to protect your work.`
      };
    }
  }
}

export function loadRateLibrary(): RateLibraryItem[] {
  try {
    const raw = localStorage.getItem(RATE_LIBRARY_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch {
    // ignore
  }
  return DEFAULT_RATE_LIBRARY;
}

export function saveRateLibrary(items: RateLibraryItem[]): SaveResult {
  try {
    const payload = JSON.stringify(items);
    localStorage.setItem(RATE_LIBRARY_STORAGE_KEY, payload);
    return { ok: true, savedAt: Date.now(), bytes: payload.length };
  } catch (err: unknown) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to save Rate Library.'
    };
  }
}

export function loadAppSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(APP_SETTINGS_STORAGE_KEY);
    if (raw) {
      return { ...DEFAULT_APP_SETTINGS, ...JSON.parse(raw) };
    }
  } catch {
    // ignore
  }
  return { ...DEFAULT_APP_SETTINGS };
}

export function saveAppSettings(settings: AppSettings): SaveResult {
  try {
    const payload = JSON.stringify(settings);
    localStorage.setItem(APP_SETTINGS_STORAGE_KEY, payload);
    return { ok: true, savedAt: Date.now(), bytes: payload.length };
  } catch (err: unknown) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to save settings.'
    };
  }
}

export function getStorageUsageBytes(): number {
  try {
    const keys = [PROJECTS_STORAGE_KEY, RATE_LIBRARY_STORAGE_KEY, APP_SETTINGS_STORAGE_KEY];
    return keys.reduce((total, key) => {
      const val = localStorage.getItem(key);
      return total + (val ? val.length * 2 : 0);
    }, 0);
  } catch {
    return 0;
  }
}

export function formatRelativeTime(timestamp: number): string {
  const diffMs = Date.now() - timestamp;
  const diffMins = Math.floor(diffMs / 60000);
  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins} min ago`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `${diffHours} hr ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return `${diffDays} days ago`;
  return new Date(timestamp).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  });
}

export function getStepLabel(step: TakeoffProject['lastStep']): string {
  switch (step) {
    case 'project':
      return 'Project setup';
    case 'upload':
      return 'Step 1: Drawing';
    case 'scale':
      return 'Step 2: Scale Confirmation';
    case 'takeoff':
    case 'measure':
    case 'boq':
    case 'export':
      return 'Step 3: Quantity Takeoff';
    default:
      return 'In progress';
  }
}

export function getMeasurementCountForProject(measurements: MeasurementItem[]): number {
  return measurements.filter(m => !m.isVoid && m.tool !== 'void').length;
}
