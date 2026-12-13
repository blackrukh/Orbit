import { invoke } from '@tauri-apps/api/core';
import type { OrbitData, Game, Emulator, Console } from './types';

export const isDesktop = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

const samples: [string, Console, string][] = [
  ['Starlight Odyssey', 'PS3', 'demo-1'], ['Velocity Horizon', 'PS2', 'demo-2'],
  ['Dreams of Europa', 'PS4', 'demo-3'], ['Celestial Circuit', 'Wii U', 'demo-4'],
  ['Skybound Journey', 'Wii', 'demo-5'], ['Afterglow', 'Switch', 'demo-6'],
  ['Neon Drift', 'Xbox 360', 'demo-7']
];
export const previewData: OrbitData = {
  setupCompleted: true,
  root: '/Users/you/Games/Orbit',
  controller: 'DualSense (PS5)', theme: 'Orbit Dark', backgroundMode: 'Game artwork', displayMode: 'fullscreen',
  selectedConsoles: ['Wii', 'Wii U', 'Switch', 'Xbox 360', 'PS2', 'PS3', 'PS4'],
  games: samples.map(([title, console, id], i): Game => ({
    id, title, console, path: `/preview/${id}`, artworkPath: `/orbit-art/preview-${i+1}.webp`, favorite: i === 0,
    playtimeSeconds: i * 4352, lastPlayed: i < 3 ? new Date(Date.now() - i * 86400000).toISOString() : null,
    emulatorId: null, manuallyAdded: false
  })),
  emulators: [
    ['dolphin', 'Dolphin', 'Wii'], ['cemu', 'Cemu', 'Wii U'],
    ['pcsx2', 'PCSX2', 'PS2'], ['rpcs3', 'RPCS3', 'PS3'],
    ['shadps4', 'shadPS4', 'PS4'], ['xbox360', 'Xenia / XeniOS', 'Xbox 360']
  ].map(([id, name, console]): Emulator => ({ id, name, consoles: [console], executable: '', args: [], website: '', custom: false })),
  mods: [], diagnostics: [{ time: new Date().toISOString(), level: 'info', operation: 'preview', message: 'Interactive UI preview — no local files are accessed.' }]
};

export async function native<T>(command: string, args?: Record<string, unknown>): Promise<T> {
  if (!isDesktop) throw new Error('This action requires the installed desktop application. You are viewing Orbit in browser preview mode.');
  return invoke<T>(command, args);
}
export async function snapshot(): Promise<OrbitData> {
  if (!isDesktop) return structuredClone(previewData);
  return native<OrbitData>('app_snapshot');
}
export async function choosePath(directory = false): Promise<string | null> {
  if (!isDesktop) throw new Error('File selection is available in the desktop application.');
  const { open } = await import('@tauri-apps/plugin-dialog');
  const result = await open({ directory, multiple: false, title: directory ? 'Select a folder' : 'Select a file' });
  return typeof result === 'string' ? result : null;
}
export async function openWebsite(url: string): Promise<void> {
  const parsed = new URL(url);
  if (parsed.protocol !== 'https:') throw new Error('Only HTTPS websites may be opened.');
  if (isDesktop) {
    const { openUrl } = await import('@tauri-apps/plugin-opener');
    await openUrl(url);
  } else window.open(url, '_blank', 'noopener,noreferrer');
}
