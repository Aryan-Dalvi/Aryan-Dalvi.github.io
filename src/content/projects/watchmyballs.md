---
title: "Watch My Balls"
tagline: "Software that watches a slowpitch softball play as it happens and tells a fielder, on smart glasses, what to do with the ball."
chapter: 03-campus
date: 2026-12-07
org: "Personal"
# TODO (Aryan): spark: what play (or what mistake on the field) made you want to build this?
# TODO (Aryan): name your partner, and add the Code link if the repo goes public.
impact: "It reads the whole play from a camera behind home plate, then pins the call (THROW 2B, cover 3B, back up the throw) onto the fielder's own view, with a behind-the-scenes mode that shows every input and how it moves the confidence."
stack: ["Python", "OpenCV", "Computer vision", "TypeScript", "iPhone"]
# Cover: an AI-generated field photo with the app's behind-the-scenes overlay drawn on it
# (source and tools in project files watchmyballs-card/).
cover: ../../assets/covers/watchmyballs.jpg
# Listed under "In the works" until it is finished (Aryan, 2026-12-09). Delete this line to give it
# its full chapter and page again.
comingSoon: true
---
A fixed iPhone behind the backstop tracks every runner, base and fielder, and a second phone on the fielder's head films what they see. The system works out where that head camera points in every frame and draws the call on the real field: a beacon on the target base and a few short labels, built so it never covers the ball. Phase 1 covers outfielders on fair balls to the outfield under NUS Inter-Hall Games rules, built with a teammate over the 2026–27 winter break.
