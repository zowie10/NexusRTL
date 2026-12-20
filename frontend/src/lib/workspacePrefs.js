import { useSyncExternalStore } from 'react';

const STORAGE_KEY = 'nexus_workspace_prefs_v1';
const listeners = new Set();

export const DEFAULT_WORKSPACE_PREFS = Object.freeze({
  oceanBg: true,
  codeFontSize: 'md', // 'sm' | 'md' | 'lg'
  reduceMotion: false,
  sendKey: 'enter', // 'enter' | 'ctrl_enter'
  defaultRtlLang: 'systemverilog', // 'systemverilog' | 'verilog'
  defaultFlowMode: 'nexus', // 'nexus' | 'direct'
  autoOpenIr: true,
  waveformRadix: 'hex', // 'hex' | 'dec' | 'bin'
  simStandard: 'auto', // 'auto' | 'sv2012' | 'v2005'
  preferredSimulator: 'auto', // 'auto' | 'iverilog' | 'questa'
  autoExpandWave: true,
});

function sanitizePrefs(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    oceanBg: typeof src.oceanBg === 'boolean' ? src.oceanBg : DEFAULT_WORKSPACE_PREFS.oceanBg,
    codeFontSize: ['sm', 'md', 'lg'].includes(src.codeFontSize) ? src.codeFontSize : DEFAULT_WORKSPACE_PREFS.codeFontSize,
    reduceMotion: typeof src.reduceMotion === 'boolean' ? src.reduceMotion : DEFAULT_WORKSPACE_PREFS.reduceMotion,
    sendKey: ['enter', 'ctrl_enter'].includes(src.sendKey) ? src.sendKey : DEFAULT_WORKSPACE_PREFS.sendKey,
    defaultRtlLang: ['systemverilog', 'verilog'].includes(src.defaultRtlLang) ? src.defaultRtlLang : DEFAULT_WORKSPACE_PREFS.defaultRtlLang,
    defaultFlowMode: ['nexus', 'direct'].includes(src.defaultFlowMode) ? src.defaultFlowMode : DEFAULT_WORKSPACE_PREFS.defaultFlowMode,
    autoOpenIr: typeof src.autoOpenIr === 'boolean' ? src.autoOpenIr : DEFAULT_WORKSPACE_PREFS.autoOpenIr,
    waveformRadix: ['hex', 'dec', 'bin'].includes(src.waveformRadix) ? src.waveformRadix : DEFAULT_WORKSPACE_PREFS.waveformRadix,
    simStandard: ['auto', 'sv2012', 'v2005'].includes(src.simStandard) ? src.simStandard : DEFAULT_WORKSPACE_PREFS.simStandard,
    preferredSimulator: ['auto', 'iverilog', 'questa'].includes(src.preferredSimulator) ? src.preferredSimulator : DEFAULT_WORKSPACE_PREFS.preferredSimulator,
    autoExpandWave: typeof src.autoExpandWave === 'boolean' ? src.autoExpandWave : DEFAULT_WORKSPACE_PREFS.autoExpandWave,
  };
}

function readInitialPrefs() {
  if (typeof window === 'undefined') return { ...DEFAULT_WORKSPACE_PREFS };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? sanitizePrefs(JSON.parse(raw)) : { ...DEFAULT_WORKSPACE_PREFS };
  } catch {
    return { ...DEFAULT_WORKSPACE_PREFS };
  }
}

function applyPrefsToDom(prefs) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.dataset.codeSize = prefs.codeFontSize;
  root.dataset.reduceMotion = prefs.reduceMotion ? 'true' : 'false';
}

let currentPrefs = readInitialPrefs();
applyPrefsToDom(currentPrefs);

export function getWorkspacePrefs() {
  return currentPrefs;
}

export function updateWorkspacePrefs(patch) {
  const next = sanitizePrefs({ ...currentPrefs, ...(patch || {}) });
  currentPrefs = next;
  applyPrefsToDom(next);
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    }
  } catch {
    // ignore storage errors
  }
  listeners.forEach((listener) => listener());
  return next;
}

export function resetWorkspacePrefs() {
  return updateWorkspacePrefs(DEFAULT_WORKSPACE_PREFS);
}

export function subscribeWorkspacePrefs(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useWorkspacePrefs() {
  return useSyncExternalStore(subscribeWorkspacePrefs, getWorkspacePrefs, () => DEFAULT_WORKSPACE_PREFS);
}
