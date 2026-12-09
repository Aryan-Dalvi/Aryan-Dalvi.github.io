---
title: "manim-engineer"
tagline: "Turns the hard parts of a research paper or talk into short, verified Manim animations."
chapter: 05-explaining
date: 2026-09-01
order: 4
org: "Personal"
metric: "85% lower LLM cost"
# TODO (Aryan): spark: which paper or talk made you wish this existed?
impact: "Turned a 315-segment paper into 3 of 3 accepted animations in 13 minutes, and cut LLM cost by 85%."
stack: ["Python", "Manim", "LaTeX", "Reveal.js", "Pydantic"]
links:
  - { label: "Code", href: "https://github.com/Aryan-Dalvi/manim-engineer" }
cover: ../../assets/covers/manim-engineer.png
# Rendered by manim-engineer itself from its softmax-temperature case (cases/e1_softmax_markdown).
video: /projects/manim-engineer.mp4
mediaFit: contain
---
Give it an arXiv ID, a PDF, slides or a transcript. It plans each concept, writes the Manim code, checks it, and renders GIFs, clips and a presenter deck.

A self-repair loop combines code checks, a layout check that runs 60x faster than a full render, and a vision-model critic.
