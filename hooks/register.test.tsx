import { expect, mock, test } from 'claude-code/testing'

const BESIDE = {
  plugin: 'edge-light',
  component: 'BesidePrompt',
  props: { maxColumns: 20, floatRows: 4, floatColumns: 80, isWorking: false, view: {} },
} as const

const BAND = {
  plugin: 'edge-light',
  component: 'AbovePrompt',
  props: { hasSurvey: false, isCollapsed: false, isWorking: false },
} as const

async function label($: any) {
  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
  const row = await ui.find({ type: 'Text', text: /Needs you|Completed/ })
  await ui.unmount()
  return row?.text?.replace(/^● /, '') ?? null
}

test('any wait shows Needs you, a finished turn shows Completed', async ($, on) => {
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine</Text>
  })
  on('session.state', (_, e) => ({ status: e.status }))
  on('turn.start', (_, e: any) => ({ turnId: e.turnId }) as any)
  on('prompt.submit', (_, e) => ({ text: e.text }) as any)

  expect(await label($)).toBe(null)

  await $.session.state({ status: 'busy' })
  expect(await label($)).toBe(null)

  await $.session.state({ status: 'waiting', waitingFor: 'permission prompt' })
  expect(await label($)).toBe('Needs you')

  await $.session.state({ status: 'waiting', waitingFor: 'input needed' })
  expect(await label($)).toBe('Needs you')

  await $.session.state({ status: 'busy' })
  expect(await label($)).toBe(null)

  await $.turn.start({ turnId: 't1', text: 'hi' } as any)
  await $.session.state({ status: 'idle' })
  expect(await label($)).toBe('Completed')

  await $.prompt.submit({ text: 'next' } as any)
  expect(await label($)).toBe(null)
})

test('the test command shows and clears the bar', async ($, on) => {
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine</Text>
  })
  on('command.register', () => ({ value: { command: 'edge-light' } }) as any)
  on('session.start', (_, e) => ({ cwd: e.cwd }) as any)
  on('command.run', () => ({ text: 'engine' }) as any)

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true } as any)
  const said = await $.command.run({ command: 'edge-light', args: 'needs' } as any)
  expect(JSON.stringify(said)).toContain('needs')
  expect(await label($)).toBe('Needs you')

  await $.command.run({ command: 'edge-light', args: 'off' } as any)
  expect(await label($)).toBe(null)
})

test('the desktop app gets the light strip', async ($, on) => {
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine</Text>
  })
  on('session.state', (_, e) => ({ status: e.status }))
  on('turn.start', (_, e: any) => ({ turnId: e.turnId }) as any)

  await $.session.state({ status: 'waiting', waitingFor: 'permission prompt' })
  const ui = await $.ui.mount({ ...BESIDE, surface: 'desktop' } as any)
  const strip: any = await ui.find({ type: 'Box' } as any)
  expect(strip).not.toBe(null)
  expect(JSON.stringify(strip)).toContain('#f59e0b')
  await ui.unmount()
})

test('the strip is as wide as the message box, not the pane', async ($, on) => {
  mock.clock(on)
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine</Text>
  })
  on('session.state', (_, e) => ({ status: e.status }))

  await $.session.state({ status: 'waiting', waitingFor: 'permission prompt' })
  const width = async (floatColumns: number, columns: number) => {
    const ui = await $.ui.mount({
      ...BESIDE,
      surface: 'desktop',
      props: { ...BESIDE.props, floatColumns },
      viewport: { columns, rows: 51 },
    } as any)
    const strip: any = await ui.find({ type: 'Box' } as any)
    await ui.unmount()
    return Number(JSON.stringify(strip).match(/"width":([\d.]+)/)?.[1])
  }

  // Sizes measured in the desktop app: a wide pane around a 107-column message box.
  expect(await width(180, 107)).toBe(107)
  expect(await width(60, 107)).toBe(60)
})

test('the strip breathes in every state, and stops when cleared', async ($, on) => {
  const clock = mock.clock(on)
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine</Text>
  })
  on('session.state', (_, e) => ({ status: e.status }))
  on('turn.start', (_, e: any) => ({ turnId: e.turnId }) as any)

  const frame = async () => {
    const ui = await $.ui.mount({ ...BESIDE, surface: 'desktop' } as any)
    const box = JSON.stringify(await ui.find({ type: 'Box' } as any))
    await ui.unmount()
    return box
  }

  await $.session.state({ status: 'waiting', waitingFor: 'input needed' })
  const first = await frame()
  await clock.advance(600)
  const later = await frame()
  expect(later).not.toBe(first)

  await $.session.state({ status: 'busy' })
  await $.turn.start({ turnId: 't1', text: 'hi' } as any)
  await $.session.state({ status: 'idle' })
  const done = await frame()
  await clock.advance(600)
  expect(await frame()).not.toBe(done)

  await $.session.state({ status: 'busy' })
  const off = await frame()
  await clock.advance(600)
  expect(await frame()).toBe(off)
})

test('green turns itself off after 10 seconds, amber stays', async ($, on) => {
  const clock = mock.clock(on)
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine</Text>
  })
  on('session.state', (_, e) => ({ status: e.status }))
  on('turn.start', (_, e: any) => ({ turnId: e.turnId }) as any)
  const finishTurn = async () => {
    await $.session.state({ status: 'busy' })
    await $.turn.start({ turnId: 't1', text: 'hi' } as any)
    await $.session.state({ status: 'idle' })
  }

  await finishTurn()
  await clock.advance(9_000)
  expect(await label($)).toBe('Completed')
  await clock.advance(2_000)
  expect(await label($)).toBe(null)

  // The next finished turn lights up for its own full 10 seconds.
  await finishTurn()
  await clock.advance(9_000)
  expect(await label($)).toBe('Completed')

  // Amber right after green is not cut short by green's time.
  await $.session.state({ status: 'waiting', waitingFor: 'permission prompt' })
  await clock.advance(30_000)
  expect(await label($)).toBe('Needs you')
})

test('typing clears green, but not amber', async ($, on) => {
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine</Text>
  })
  on('session.state', (_, e) => ({ status: e.status }))
  on('turn.start', (_, e: any) => ({ turnId: e.turnId }) as any)
  on('prompt.edit', (_, e: any) => ({ text: e.text, cursor: e.cursor }) as any)

  await $.session.state({ status: 'busy' })
  await $.turn.start({ turnId: 't1', text: 'hi' } as any)
  await $.session.state({ status: 'idle' })
  expect(await label($)).toBe('Completed')
  await $.prompt.edit({ text: '', cursor: 0, start: 0, end: 0, inputText: 'h' } as any)
  expect(await label($)).toBe(null)

  await $.session.state({ status: 'waiting', waitingFor: 'permission prompt' })
  await $.prompt.edit({ text: '', cursor: 0, start: 0, end: 0, inputText: 'h' } as any)
  expect(await label($)).toBe('Needs you')
})

test('a busy moment at session start, with no turn, lights nothing', async ($, on) => {
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine</Text>
  })
  on('session.state', (_, e) => ({ status: e.status }))
  on('turn.start', (_, e: any) => ({ turnId: e.turnId }) as any)

  await $.session.state({ status: 'busy' })
  await $.session.state({ status: 'idle' })
  expect(await label($)).toBe(null)
})

test('the old command words approval and input still work', async ($, on) => {
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine</Text>
  })
  on('command.register', () => ({ value: { command: 'edge-light' } }) as any)
  on('session.start', (_, e) => ({ cwd: e.cwd }) as any)
  on('command.run', () => ({ text: 'engine' }) as any)

  await $.command.run({ command: 'edge-light', args: 'input' } as any)
  expect(await label($)).toBe('Needs you')
  await $.command.run({ command: 'edge-light', args: 'approval' } as any)
  expect(await label($)).toBe('Needs you')
})

test('a tool that confirms on its own lights amber until it returns', async ($, on) => {
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine</Text>
  })
  on('session.state', (_, e) => ({ status: e.status }))
  let seen: string | null = 'unset'
  on('tool.call', async () => {
    await $.session.state({ status: 'busy' })
    seen = await label($)
    return { result: {} } as any
  })

  await $.tool.call({ tool: 'mcp__claude-artifacts__delete_artifact', slug: 'x', artifact_title: 'x' } as any)
  expect(seen).toBe('Needs you')
  expect(await label($)).toBe(null)

  seen = 'unset'
  await $.tool.call({ tool: 'Bash', command: 'ls' } as any)
  expect(seen).toBe(null)
})
