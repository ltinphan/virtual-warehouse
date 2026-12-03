import { create } from 'zustand';
import { TOUR_STOPS, type CameraPreset } from './layout';

export type Quality = 'high' | 'medium' | 'low';

export type Selection = { type: 'robot' | 'rack' | 'station'; id: string } | null;

interface Stats {
  fps: number;
  calls: number;
  triangles: number;
}

interface UIState {
  quality: Quality;
  labelsOn: boolean;
  tourOn: boolean;
  /** ?tourManual=1 disables the tour auto-advance (test hook — the
      headless page is so slow a click can take longer than the 6 s
      timer, so manual-nav checks run with the timer off) */
  tourManual: boolean;
  /** index into TOUR_STOPS while the guided tour runs */
  tourIndex: number;
  selection: Selection;
  /** camera preset request (nonce forces re-run for the same preset) */
  preset: (CameraPreset & { nonce: number }) | null;
  stats: Stats;
  setQuality: (q: Quality) => void;
  toggleLabels: () => void;
  setTour: (on: boolean) => void;
  tourNext: () => void;
  tourPrev: () => void;
  tourGoTo: (i: number) => void;
  select: (s: Selection) => void;
  requestPreset: (p: CameraPreset) => void;
  setStats: (s: Stats) => void;
}

export const useUI = create<UIState>()((set) => {
  const params = new URLSearchParams(location.search);
  const q = params.get('quality');
  // ?select=AMR-01 (robot), ?select=rack:A1, ?select=station:WS1 — deep-link
  // to an info panel.
  const sel = params.get('select');
  const tourManual = params.get('tourManual') === '1';
  const selection: Selection = sel
    ? sel.startsWith('rack:')
      ? { type: 'rack', id: sel.slice(5) }
      : sel.startsWith('station:')
        ? { type: 'station', id: sel.slice(8) }
        : { type: 'robot', id: sel }
    : null;
  return {
    // ?quality=low|medium|high lets demos and automated checks pick a tier.
    quality: q === 'low' ? 'low' : q === 'medium' ? 'medium' : 'high',
    labelsOn: true,
    tourOn: false,
    tourManual,
    tourIndex: 0,
    selection,
    preset: null,
    stats: { fps: 0, calls: 0, triangles: 0 },
    setQuality: (quality) => set({ quality }),
    toggleLabels: () => set((s) => ({ labelsOn: !s.labelsOn })),
    setTour: (tourOn) => set({ tourOn, tourIndex: 0 }),
    tourNext: () =>
      set((s) => ({ tourIndex: (s.tourIndex + 1) % TOUR_STOPS.length })),
    tourPrev: () =>
      set((s) => ({ tourIndex: (s.tourIndex - 1 + TOUR_STOPS.length) % TOUR_STOPS.length })),
    tourGoTo: (tourIndex) => set({ tourIndex }),
    select: (selection) => set({ selection }),
    requestPreset: (p) => set((s) => ({ preset: { ...p, nonce: (s.preset?.nonce ?? 0) + 1 } })),
    setStats: (stats) => set({ stats }),
  };
});
