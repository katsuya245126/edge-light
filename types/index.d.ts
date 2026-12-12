export type Pill = 'approval' | 'input' | 'completed'

declare module 'claude-code' {
  interface PluginState {
    'edge-light': { pill: Pill | null; phase: number }
  }
}
