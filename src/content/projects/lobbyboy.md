---
title: "LobbyBoy"
tagline: "An iPhone widget that turns the last film you logged on Letterboxd into moving pixel art on your Home Screen."
chapter: 03-campus
# First commit in the private PetBoxd repo (the app's old name): 18 Dec 2026.
date: 2026-12-18
order: 5
org: "Personal"
# TODO (Aryan): spark: what made you want your Home Screen to show the last film you watched?
impact: "Logging a film is the only thing left to do: within a few hours its scene or character is moving on the Home Screen, at the right time of day, with nothing to pick or tap."
stack: ["SwiftUI", "WidgetKit", "Python", "Claude Code", "GitHub Actions", "TMDB API"]
# No links: the code is in a private repo.
cover: ../../assets/covers/lobbyboy.jpg
# Walkthrough made from the PetBoxd repo's own art: its README iPhone mock-ups and the Drawing Kit's approved strips.
video: /projects/lobbyboy.mp4
heroVideo: /projects/lobbyboy-hero.mp4
---
Log a film on Letterboxd, as you would anyway. LobbyBoy checks your public diary every hour, looks the film up on TMDB and picks what to show: the film's iconic scene if it has one, otherwise the character you remember it by. Until its art is ready, the widget plays a silhouette under the words “Who's that?”.

Claude makes its own pixel-art drawing inspired by the film, in code and with no image model. A second Claude, which hasn't seen it being made, compares it with seven hand-approved examples and sends it back with notes until it measures up. Claude works in a locked container with no keys and no internet, because film text and stills come from strangers.

What's on screen keeps up with you. A busy week keeps them on the move, a quiet one sends them nodding off, everyone sleeps from 11 PM to 7 AM, and the light follows your time of day. Everyone who has appeared stays in a Collection in the app.

The characters belong to the studios behind their films. The pixel art is unofficial, non-commercial fan art, and LobbyBoy isn't connected with Letterboxd or any studio.
