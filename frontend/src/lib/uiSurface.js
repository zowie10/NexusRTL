import { useSyncExternalStore } from 'react';

const STORAGE_KEY = 'nexus_ui_surface';
const listeners = new Set();

const VALID_SURFACES = new Set(['solid', 'glass', 'silicon']);

function readInitialSurface() {
  if (typeof window === 'undefined') return 'solid';
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    return VALID_SURFACES.has(saved) ? saved : 'solid';
  } catch {
    return 'solid';
  }
}

let currentSurface = readInitialSurface();

function applySurfaceAttribute(surface) {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.uiSurface = surface;
}

applySurfaceAttribute(currentSurface);

export function getUiSurface() {
  return currentSurface;
}

export function setUiSurface(next) {
  const normalized = VALID_SURFACES.has(next) ? next : 'solid';
  if (normalized === currentSurface) return;
  currentSurface = normalized;
  applySurfaceAttribute(normalized);
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(STORAGE_KEY, normalized);
    }
  } catch {
    // ignore storage errors
  }
  listeners.forEach(listener => listener());
}

export function subscribeUiSurface(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useUiSurface() {
  return useSyncExternalStore(subscribeUiSurface, getUiSurface, () => 'solid');
}
