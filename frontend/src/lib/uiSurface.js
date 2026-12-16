import { useSyncExternalStore } from 'react';

const STORAGE_KEY = 'nexus_ui_surface';
const listeners = new Set();

function readInitialSurface() {
  if (typeof window === 'undefined') return 'solid';
  try {
    return window.localStorage.getItem(STORAGE_KEY) === 'glass' ? 'glass' : 'solid';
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
  const normalized = next === 'glass' ? 'glass' : 'solid';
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
