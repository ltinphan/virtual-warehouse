import { create } from 'zustand';
import type { CameraPreset } from './layout';

export type Quality = 'high' | 'medium' | 'low';

export type Selection = { type: 'robot' | 'rack'; id: string } | null;

interface Stats {
  fps: number;
  calls: number;
  triangles: number;
}

interface UIState {
  quality: Quality;
  labelsOn: boolean;
  tourOn: boolean;
  selection: Selection;
  /** camera preset request (nonce forces re-run for the same preset) */
  preset: (CameraPreset & { nonce: number }) | null;
  stats: Stats;
  setQuality: (q: Quality) => void;
  toggleLabels: () => void;
  setTour: (on: boolean) => void;
  select: (s: Selection) => void;
  requestPreset: (p: CameraPreset) => void;
  setStats: (s: Stats) => void;
}

export const useUI = create<UIState>()((set) => {
  const params = new URLSearchParams(location.search);
  const q = params.get('quality');
  // ?select=AMR-01 (robot) or ?select=rack:A1 — deep-link to an info panel.
  const sel = params.get('select');
  const selection: Selection = sel
    ? sel.startsWith('rack:')
      ? { type: 'rack', id: sel.slice(5) }
      : { type: 'robot', id: sel }
    : null;
  return {
    // ?quality=low|medium|high lets demos and automated checks pick a tier.
    quality: q === 'low' ? 'low' : q === 'medium' ? 'medium' : 'high',
    labelsOn: true,
    tourOn: false,
    selection,
    preset: null,
    stats: { fps: 0, calls: 0, triangles: 0 },
    setQuality: (quality) => set({ quality }),
    toggleLabels: () => set((s) => ({ labelsOn: !s.labelsOn })),
    setTour: (tourOn) => set({ tourOn }),
    select: (selection) => set({ selection }),
    requestPreset: (p) => set((s) => ({ preset: { ...p, nonce: (s.preset?.nonce ?? 0) + 1 } })),
    setStats: (stats) => set({ stats }),
  };
});
