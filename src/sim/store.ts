import { create } from 'zustand';
import type { Lang } from './i18n';
import { TOUR_STOPS, type CameraPreset } from './layout';

export type Quality = 'high' | 'medium' | 'low';
export type SimSpeed = 0 | 0.5 | 1 | 2;

export type Selection = { type: 'robot' | 'rack' | 'station'; id: string } | null;

interface Stats {
  fps: number;
  calls: number;
  triangles: number;
}

interface UIState {
  lang: Lang;
  quality: Quality;
  simSpeed: SimSpeed;
  labelsOn: boolean;
  minimapOpen: boolean;
  tourOn: boolean;
  /** ?tourManual=1 disables the tour auto-advance (test hook — the
      headless page is so slow a click can take longer than the 6 s
      timer, so manual-nav checks run with the timer off) */
  tourManual: boolean;
  /** index into TOUR_STOPS while the guided tour runs */
  tourIndex: number;
  selection: Selection;
  /** robot id smoothly tracked by CameraRig when active */
  followRobotId: string | null;
  /** camera preset request (nonce forces re-run for the same preset) */
  preset: (CameraPreset & { nonce: number }) | null;
  stats: Stats;
  setLang: (lang: Lang) => void;
  setQuality: (q: Quality) => void;
  setSimSpeed: (speed: SimSpeed) => void;
  toggleLabels: () => void;
  setMinimapOpen: (open: boolean) => void;
  setTour: (on: boolean) => void;
  tourNext: () => void;
  tourPrev: () => void;
  tourGoTo: (i: number) => void;
  select: (s: Selection) => void;
  setFollowRobot: (id: string | null) => void;
  requestPreset: (p: CameraPreset) => void;
  setStats: (s: Stats) => void;
}

export const useUI = create<UIState>()((set) => {
  const params = new URLSearchParams(location.search);
  const q = params.get('quality');
  const langParam = params.get('lang');
  // ?select=ACR-01 / ?select=AMR-03 / ?select=FLT-01 / ?select=rack:A1 / ?select=station:WS2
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
    lang: langParam === 'vi' ? 'vi' : 'en',
    quality: q === 'low' ? 'low' : q === 'medium' ? 'medium' : 'high',
    simSpeed: 1,
    labelsOn: true,
    minimapOpen: true,
    tourOn: false,
    tourManual,
    tourIndex: 0,
    selection,
    followRobotId: null,
    preset: null,
    stats: { fps: 0, calls: 0, triangles: 0 },
    setLang: (lang) => set({ lang }),
    setQuality: (quality) => set({ quality }),
    setSimSpeed: (simSpeed) => set({ simSpeed }),
    toggleLabels: () => set((s) => ({ labelsOn: !s.labelsOn })),
    setMinimapOpen: (minimapOpen) => set({ minimapOpen }),
    setTour: (tourOn) =>
      set((s) => ({ tourOn, tourIndex: 0, followRobotId: tourOn ? null : s.followRobotId })),
    tourNext: () =>
      set((s) => ({ tourIndex: (s.tourIndex + 1) % TOUR_STOPS.length })),
    tourPrev: () =>
      set((s) => ({ tourIndex: (s.tourIndex - 1 + TOUR_STOPS.length) % TOUR_STOPS.length })),
    tourGoTo: (tourIndex) => set({ tourIndex }),
    select: (selection) =>
      set((s) => ({
        selection,
        followRobotId:
          selection?.type === 'robot' && s.followRobotId
            ? selection.id
            : selection === null
              ? null
              : s.followRobotId,
      })),
    setFollowRobot: (followRobotId) => set({ followRobotId, tourOn: false }),
    requestPreset: (p) =>
      set((s) => ({
        followRobotId: null,
        preset: { ...p, nonce: (s.preset?.nonce ?? 0) + 1 },
      })),
    setStats: (stats) => set({ stats }),
  };
});
