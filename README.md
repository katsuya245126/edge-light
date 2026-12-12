# edge-light

A Claude Code mod. It shows a thin, breathing light strip on the top edge of the message box when a session needs you:

- **Amber:** a tool call waits for your approval.
- **Indigo:** Claude waits for your answer.
- **Green:** the turn is complete. It clears when you start to type.

Amber and indigo clear when you answer or the session starts to work again. The strip only uses CPU while it is lit.

To test a color, type `/edge-light approval`, `/edge-light input` or `/edge-light completed`. Type `/edge-light off` to clear it.

## Install

This repository is private. Your computer needs a GitHub login for github.com that can read it (an SSH key, or `gh auth login` and then `gh auth setup-git`).

At the prompt of a terminal session:

```
/plugin install edge-light --marketplace katsuya245126/edge-light
```

Answer `y` to add the marketplace, then press Enter for the user scope.

From a shell:

```bash
claude plugin install edge-light --marketplace katsuya245126/edge-light
```

In the desktop app, where `/plugin` does not run: click + next to the prompt box, then Plugins, Add marketplace with `katsuya245126/edge-light`, then Add plugin.

Requires Claude Code 2.1.345 or later.
