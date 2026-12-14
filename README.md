<div align="center">

<img src="assets/hero.svg" alt="edge-light: a breathing light strip on the Claude Code message box" width="100%">

<br>

![version](https://img.shields.io/badge/version-1.8.0-1f1d19?style=flat-square)
![Claude Code](https://img.shields.io/badge/Claude%20Code-2.1.345%2B-d97757?style=flat-square)
![surface](https://img.shields.io/badge/surface-desktop%20%7C%20terminal-f59e0b?style=flat-square)
![tests](https://img.shields.io/badge/tests-9%20passing-10b981?style=flat-square)

</div>

**edge-light** is a Claude Code mod. When a session needs you, a thin light strip breathes on the top edge of its message box. With several sessions open in split view, you can see which one is waiting without reading each pane.

## In split view

Four sessions side by side. Two need you, one is done, and one is still working, which you can tell without reading any of them.

<img src="assets/split-view.svg" alt="Four Claude Code sessions in split view: two amber strips (a permission prompt and a question), one green strip (tests pass), and one session still working with no strip" width="100%">

## States

| | State | When it shows | When it clears |
|:-:|---|---|---|
| 🟠 | **Needs you** | The session waits on you: a permission prompt, a question, or a plan to approve. | You answer, or the session starts to work again. |
| 🟢 | **Completed** | A turn finishes and the session is idle. | After 10 seconds, or sooner if you start to type or send a message. |

While Claude works, no strip shows.

There is one color for every kind of wait on purpose. Claude often asks for permission through a question card ("May I start Docker?") rather than a permission prompt, so two colors would split the same kind of moment in two.

<img src="assets/needs.svg" alt="Needs you: an amber strip on the message box" width="100%">
<img src="assets/completed.svg" alt="Completed: a green strip on the message box" width="100%">

> [!NOTE]
> The images in this README are illustrations. They use the same colors and the same breathing curve as the mod.

## Install

**Terminal session**

```
/plugin install edge-light --marketplace katsuya245126/edge-light
```

Answer `y` to add the marketplace, then press <kbd>Enter</kbd> for the user scope. The mod starts at once, and loads in every session after that, the desktop app included.

**Shell**

```bash
claude plugin install edge-light --marketplace katsuya245126/edge-light
```

**Desktop app** (`/plugin` does not run there)

1. Click **+** next to the prompt box, then **Plugins**.
2. Click **Add marketplace** and type `katsuya245126/edge-light`.
3. Click **Add plugin**.

## Try it

Each state has a test command, so you do not have to wait for a real one:

| Command | Result |
|---|---|
| `/edge-light needs` | Shows the amber strip |
| `/edge-light completed` | Shows the green strip |
| `/edge-light off` | Clears the strip |
| `/edge-light status` | Shows the version and the current state |

A test amber strip stays on until you clear it or send a message. Green turns itself off after 10 seconds, as in real use.

## How it works

The mod reads the session's state from Claude Code (`session.state`): any *waiting* is amber, and *busy* to *idle* after a real turn is green. It ignores the short busy moments at session start, so a new session does not light up.

On the desktop app, the strip floats on the top edge of the message box. It is a row of 80 segments, brightest in the middle and faded to nothing at both ends. A timer steps the brightness from 30% to 70% and back, one breath every 3 seconds. The terminal has no room for a strip, so it shows a colored dot and a label above the prompt instead.

## Performance

The mod uses no CPU when no strip shows. While a strip breathes, it redraws 10 times a second. On an M1 MacBook Air that costs about 15% of one CPU core (about 2% of the whole machine), measured with the strip on and off. Memory use is negligible.

## Limitations

- **Per-pane only.** The strip lights the message box of the session that needs you. A mod cannot light the edge of a whole split-view pane.
- **Always on while lit.** The strip shows when the message box has focus too. A mod cannot see which pane has focus.
- **Desktop and terminal.** The desktop app shows the strip; the terminal shows a dot and a label.

## Development

```bash
claude plugin validate .   # check the manifest and the hooks module
claude plugin test .       # run the tests in hooks/register.test.tsx
```

| Path | Contents |
|---|---|
| `hooks/register.tsx` | The mod |
| `hooks/register.test.tsx` | Tests |
| `types/index.d.ts` | State contract |
| `.claude-plugin/plugin.json` | Manifest |
| `.claude-plugin/marketplace.json` | Marketplace entry for one-line installs |
