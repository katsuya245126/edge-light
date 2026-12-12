export type Pill = 'needs' | 'completed'

declare module 'claude-code' {
  interface PluginState {
    'edge-light': { pill: Pill | null; phase: number }
  }
}
