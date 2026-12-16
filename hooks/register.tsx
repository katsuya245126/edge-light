import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Pill } from '../types'

// Edge lighting on the message box: a thin glowing strip along its top edge,
// in the pane of the session that needs you: amber while it waits on you,
// green when a turn is done.
// Nothing while working.
const VERSION = 'v1.9'

const pill = atom({ plugin: 'edge-light', key: 'pill' } as const, null)

// amber-500 and emerald-500. One color for any wait: a permission prompt and a
// question both mean the session is stuck until you act.
const LOOK: Record<Pill, { color: string; label: string }> = {
  needs: { color: '#f59e0b', label: 'Needs you' },
  completed: { color: '#10b981', label: 'Completed' },
}

// A light strip: bright in the middle, fading out at both ends, with a wide
// soft glow around it. The app draws it as a still image, so the mod does the
// breathing itself: a timer steps through brightness levels and each step
// redraws the strip. One breath is 3 s (30 steps of 100 ms), far under any
// flashing limit. Both states breathe the same way.
const HEIGHT = 6
const STEP_MS = 100
const STEPS = 30

// Green turns itself off after 10 s, so a strip that stays on always means amber.
const COMPLETED_STEPS = 10_000 / STEP_MS

const phase = atom({ plugin: 'edge-light', key: 'phase' } as const, 0)

// Brightness at each step: a smooth wave from 0.3 to 0.7 and back. Capped
// below full so the light stays soft; the narrow range keeps each step small.
const LEVELS = Array.from({ length: STEPS }, (_, i) => 0.5 - 0.2 * Math.cos((2 * Math.PI * i) / STEPS))

function strip(color: string, level: number): string {
  const fade = (id: string, peak: number) =>
    `<linearGradient id="${id}" x1="0" y1="0" x2="1" y2="0">` +
    `<stop offset="0" stop-color="${color}" stop-opacity="0"/>` +
    `<stop offset="0.5" stop-color="${color}" stop-opacity="${peak}"/>` +
    `<stop offset="1" stop-color="${color}" stop-opacity="0"/>` +
    '</linearGradient>'

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="4000" height="${HEIGHT}" viewBox="0 0 1000 ${HEIGHT}" preserveAspectRatio="none">` +
    '<defs>' +
    fade('g', 1) +
    fade('h', 0.9) +
    '<filter id="f" x="-5%" y="-300%" width="110%" height="700%"><feGaussianBlur stdDeviation="1.5"/></filter>' +
    '</defs>' +
    `<g opacity="${level.toFixed(2)}">` +
    // the glow: a wide, blurred band
    `<rect x="0" y="${HEIGHT / 2 - 2}" width="1000" height="4" fill="url(#h)" filter="url(#f)"/>` +
    // the light itself: a thin bright line
    `<rect x="0" y="${HEIGHT / 2 - 0.75}" width="1000" height="1.5" fill="url(#g)"/>` +
    '</g>' +
    '</svg>'
  )
}

// Built once: every step for each state.
const FRAMES: Record<Pill, string[]> = {
  needs: LEVELS.map(level => strip(LOOK.needs.color, level)),
  completed: LEVELS.map(level => strip(LOOK.completed.color, level)),
}

let breathing: { cancel: () => void } | null = null

// The desktop strip: its height in rows (a fraction of a text line) and how
// bright each of its segments is at the top of a breath, fading to the ends.
const STRIP_ROWS = 0.2
const SEGMENTS = 80
const SEGMENT_PEAKS = Array.from({ length: SEGMENTS }, (_, i) => Math.sin((Math.PI * (i + 0.5)) / SEGMENTS) ** 1.5)

// #rrggbb plus an alpha from 0 to 1 as #rrggbbaa.
function withAlpha(hex: string, alpha: number): string {
  const a = Math.round(Math.max(0, Math.min(1, alpha)) * 255)

  return hex + a.toString(16).padStart(2, '0')
}

// Debug: /edge-light <state> debug shows a step counter beside the strip
// and counts timer ticks, to tell a stopped timer from a strip the app won't redraw.
let isDebug = false

// While a test state is on, the session's own busy/idle changes leave it alone
// (running the command itself makes the session busy, then idle).
let isHeld = false
let ticks = 0

const isPill = (name: unknown): name is Pill => typeof name === 'string' && name in LOOK

// Command words: needs, plus the old approval and input, which mean the same.
const WORDS: Record<string, Pill> = { needs: 'needs', approval: 'needs', input: 'needs', completed: 'completed' }

// What is lit now, and for how many steps.
let lit: Pill | null = null
let litSteps = 0

async function show($: EngineInterface, next_: Pill | null) {
  lit = next_
  litSteps = 0
  await update($, pill, () => next_)

  const isBreathing = next_ !== null

  if (isBreathing && breathing === null) {
    breathing = $.clock.every(STEP_MS, () => {
      ticks += 1
      litSteps += 1
      if (lit === 'completed' && litSteps >= COMPLETED_STEPS) {
        isHeld = false
        void show($, null)

        return
      }
      void update($, phase, p => (p + 1) % STEPS)
    })
  } else if (!isBreathing && breathing !== null) {
    breathing.cancel()
    breathing = null
  }
}

// Tools that show their own confirmation mid-call. Claude Code doesn't report
// that as waiting (the session stays busy), so the strip lights while they run.
// shortcut: a hand-kept list, add a tool here when one is found to confirm.
const CONFIRMING_TOOLS = new Set(['mcp__claude-artifacts__delete_artifact'])

// Confirming tool calls still running.
let confirming = 0

export const register: Register = on => {
  on('tool.call', async ($, e, next) => {
    if (!CONFIRMING_TOOLS.has(e.tool)) return next(e)

    confirming += 1
    if (!isHeld) await show($, 'needs')
    try {
      return await next(e)
    } finally {
      confirming -= 1
      if (!isHeld && confirming === 0) await show($, null)
    }
  })

  let wasBusy = false
  // Set when Claude actually starts a turn. Without it, the busy moments at a
  // session's start (hooks, setup) would light a false "completed".
  let didTurn = false

  on('turn.start', async ($, e, next) => {
    didTurn = true

    return next(e)
  })

  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'edge-light',
      description: 'Show the edge-light strip: needs, completed, off or status; add debug for a step counter',
    })

    // A reload stops the breathing timer but keeps the strip: start it again.
    // A state an older version stored (approval, input) becomes needs.
    const current: unknown = await read($, pill)
    if (current !== null) {
      await show($, isPill(current) ? current : 'needs')
    }

    return next(e)
  })

  on('command.run', { command: 'edge-light' }, async ($, e) => {
    const words = e.args.trim().split(/\s+/).filter(Boolean)
    isDebug = words.includes('debug')
    if (words[0] === 'status') {
      return { text: `edge-light ${VERSION}: pill=${await read($, pill)} phase=${await read($, phase)} ticks=${ticks} timer=${breathing !== null ? 'running' : 'stopped'} held=${isHeld}` }
    }
    const word = words.find(w => w !== 'debug') ?? 'needs'
    const target: Pill | null = word === 'off' ? null : (WORDS[word] ?? 'needs')
    isHeld = target !== null
    await show($, target)

    return { text: `edge-light ${VERSION}: ${target ?? 'off'}${isDebug ? ' (debug on)' : ''}` }
  })

  on('session.state', async ($, e, next) => {
    if (isHeld) {
      wasBusy = e.status === 'busy'

      return next(e)
    }

    if (e.status === 'waiting') {
      // A permission prompt, a question, a plan to approve: all the same wait.
      await show($, 'needs')
    } else if (e.status === 'busy') {
      // A tool asking for its own confirmation keeps the session busy: stay amber.
      await show($, confirming > 0 ? 'needs' : null)
    } else if (wasBusy && didTurn) {
      // busy -> idle after a real turn: it finished and the session is yours.
      didTurn = false
      await show($, 'completed')
    }
    wasBusy = e.status === 'busy'

    return next(e)
  })

  // Typing in the message box means you've seen a finished session: green goes.
  // Amber stays until it's answered. prompt.edit is a key or a
  // paste; prompt.change covers the rest (history, a fill).
  on('prompt.edit', async ($, e, next) => {
    if ((await read($, pill)) === 'completed') {
      isHeld = false
      await show($, null)
    }

    return next(e)
  })

  on('prompt.change', async ($, e, next) => {
    if (e.text.trim() !== '' && (await read($, pill)) === 'completed') {
      isHeld = false
      await show($, null)
    }

    return next(e)
  })

  // Sending the next message means you've seen it.
  on('prompt.submit', async ($, e, next) => {
    if (!e.text.trimStart().startsWith('/edge-light')) {
      // A real message ends any test state.
      isHeld = false
      await show($, null)
    }

    return next(e)
  })

  // Desktop: a cell beside the message box floats the strip onto the box's top
  // edge. A floating Box moves nothing, so it takes no row of its own.
  on('ui.render', { component: 'BesidePrompt' }, async ($, e, next) => {
    const current = await read($, pill)

    if (current === null || e.surface !== 'desktop') {
      return next(e)
    }

    const step = (await read($, phase)) % STEPS
    const level = LEVELS[step]
    const { Box } = $.ui.resolve(e)
    // floatColumns is the whole chat pane; viewport.columns is the column the message box fills.
    const width = Math.min(e.viewport?.columns ?? e.props.floatColumns, e.props.floatColumns)

    // A row of thin segments, brightest in the middle and fading to nothing at
    // both ends: the light strip built from plain Boxes, which this cell draws.
    return (
      <Box position="absolute" anchor="above" bottom={0} right={0} width={width} height={STRIP_ROWS} flexDirection="row">
        {SEGMENT_PEAKS.map((peak, i) => (
          <Box key={`s${i}`} flexGrow={1} height={STRIP_ROWS} backgroundColor={withAlpha(LOOK[isPill(current) ? current : 'needs'].color, peak * level)} />
        ))}
      </Box>
    )
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const current = await read($, pill)

    if (current === null || e.props.hasSurvey || e.surface === 'desktop') {
      return next(e)
    }

    const { color, label } = LOOK[isPill(current) ? current : 'needs']
    const elements = $.ui.resolve(e)

    // The desktop and mobile apps draw the light strip; the terminal has no
    // Svg, so it gets a small colored dot and label instead.
    if ('Svg' in elements && e.surface !== 'terminal') {
      const { Svg } = elements

      const frames = FRAMES[isPill(current) ? current : 'needs']
      const step = (await read($, phase)) % frames.length

      if (isDebug) {
        const { Box, Text } = elements

        return (
          <Box flexDirection="column">
            <Svg source={frames[step]} alt={label} height={HEIGHT} />
            <Text dimColor>edge-light debug: step {step}, ticks {ticks}</Text>
          </Box>
        )
      }

      return <Svg source={frames[step]} alt={label} height={HEIGHT} />
    }

    const { Text } = elements

    return <Text color={color}>● {label}</Text>
  })
}
