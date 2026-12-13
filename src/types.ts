export type Family = 'Nintendo' | 'PlayStation' | 'Xbox';
export type Console = 'Wii' | 'Wii U' | 'Switch' | 'PS2' | 'PS3' | 'PS4' | 'Xbox 360';

export interface GameSession {
  startedAt: string;
  durationSeconds: number;
  outcome: string;
}
export interface Game {
  id: string;
  title: string;
  console: Console;
  path: string;
  artworkPath: string | null;
  favorite: boolean;
  playtimeSeconds: number;
  sessions?: GameSession[];
  lastPlayed: string | null;
  emulatorId: string | null;
  manuallyAdded: boolean;
}
export interface Emulator {
  id: string;
  name: string;
  consoles: string[];
  executable: string;
  args: string[];
  website: string;
  custom: boolean;
  downloadedPackage?: string | null;
}
export interface ModEntry {
  id: string;
  gameId: string;
  name: string;
  archivePath: string;
  installed: boolean;
  enabled: boolean;
}
export interface Diagnostic {
  time: string;
  level: string;
  operation: string;
  message: string;
}
export interface OrbitData {
  setupCompleted: boolean;
  root: string;
  controller: string;
  theme: string;
  backgroundMode: string;
  displayMode: 'fullscreen' | 'borderless' | 'windowed';
  selectedConsoles: string[];
  games: Game[];
  emulators: Emulator[];
  mods: ModEntry[];
  diagnostics: Diagnostic[];
}
export const families: Family[] = ['Nintendo', 'PlayStation', 'Xbox'];
export const consoles: Record<Family, Console[]> = {
  Nintendo: ['Wii', 'Wii U', 'Switch'],
  PlayStation: ['PS2', 'PS3', 'PS4'],
  Xbox: ['Xbox 360']
};
export const familyOf = (consoleName: string): Family =>
  consoleName.startsWith('PS') ? 'PlayStation' : consoleName.startsWith('Xbox') ? 'Xbox' : 'Nintendo';
export const allConsoles = Object.values(consoles).flat();
export const formatTime = (total: number): string => {
  if (!total) return 'Not played yet';
  if (total < 3600) return `${Math.max(1, Math.floor(total / 60))}m played`;
  return `${Math.floor(total / 3600)}h ${Math.floor((total % 3600) / 60)}m played`;
};
export const formatDate = (date: string | null): string => date
  ? new Date(date).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
  : 'Never';

export interface EmulatorRelease {
  emulatorId: string;
  version: string;
  source: string;
  assetName: string;
  bytes: number;
  autoExtract: boolean;
  sha256: string | null;
}
export interface DownloadProgress {
  emulatorId: string;
  received: number;
  total: number;
  phase: 'downloading' | 'downloaded' | 'extracting' | 'finished' | 'failed';
}
