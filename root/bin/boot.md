---
name: boot
desc: replay the terminal startup (welcome banner)
agent: no
page: false
man: |
  # BOOT(1)

  ## NAME
  boot — replay the terminal startup

  ## SYNOPSIS
  boot

  ## DESCRIPTION
  Clears the screen and replays what a freshly opened terminal shows: the
  welcome banner (see motd), then the prompt — a local shell, no remote
  connection.

  ## EXAMPLES
  boot

  ## SEE ALSO
  motd, clear, exit
js: |
  // A freshly opened local terminal: no login sequence, straight to the banner.
  await ctx.exec('motd');
---
