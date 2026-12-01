import { TakeoffProject, DrawingSheet, FolderNode, MeasurementItem, ProjectCategory } from '../types/takeoff';
import {
  SAMPLE_SHEETS,
  INITIAL_FOLDERS,
  INITIAL_MEASUREMENTS,
  INITIAL_SCALE_ZONES
} from '../data/sampleDrawings';
import { DEFAULT_CURRENCY } from './currency';

const PROJECTS_STORAGE_KEY = 'qs_takeoff_pro_projects_v2';
const LEGACY_STORAGE_KEY = 'qs_takeoff_pro_data_v1';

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

  return {
    id: 'proj_sample_oakwood',
    name: 'Oakwood Residential — Ground Floor',
    clientName: 'Oakwood Developments',
    location: 'Sample Project',
    category: 'Residential',
    currencyCode: migratedCurrency,
    activeSheetId: SAMPLE_SHEETS[0].id,
    sheets: SAMPLE_SHEETS,
    folders: migratedFolders,
    measurements: migratedMeasurements,
    scaleZones: INITIAL_SCALE_ZONES,
    scaleConfirmed: true,
    lastStep: 'measure',
    createdAt: now - 86400000 * 2,
    updatedAt: now - 1800000,
    isSample: true
  };
}

export function createBlankProject(params: {
  name: string;
  category: ProjectCategory;
  currencyCode: string;
  clientName?: string;
  location?: string;
}): TakeoffProject {
  const now = Date.now();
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

  return {
    id: `proj_${now}_${Math.random().toString(36).slice(2, 6)}`,
    name: params.name.trim() || 'Untitled Project',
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
    isSample: false
  };
}

function sanitizeSheetForStorage(sheet: DrawingSheet): DrawingSheet {
  const { rawBuffer: _rawBuffer, rawFile: _rawFile, ...serializable } = sheet;
  // Avoid exceeding localStorage quota with very large base64 images (> 1.5MB)
  if (serializable.url && serializable.url.length > 1_500_000) {
    return { ...serializable, url: undefined };
  }
  return serializable;
}

export function loadProjects(): TakeoffProject[] {
  try {
    const raw = localStorage.getItem(PROJECTS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch (err) {
    console.warn('Could not load saved projects:', err);
  }
  return [createSampleProject()];
}

export function saveProjects(projects: TakeoffProject[]): void {
  try {
    const sanitized = projects.map(p => ({
      ...p,
      sheets: p.sheets.map(sanitizeSheetForStorage)
    }));
    localStorage.setItem(PROJECTS_STORAGE_KEY, JSON.stringify(sanitized));
  } catch (err) {
    console.warn('Could not persist projects to localStorage:', err);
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
