---
title: "Sway"
tagline: "Turns a skincare catalog into a chat storefront where shoppers ask, compare and check out in one conversation."
chapter: 04-wider-world
# Started at LifeHack 2026 (first commit 29 Aug 2026, Visa's conversational commerce brief).
date: 2026-08-29
order: 2
org: "LifeHack 2026"
# TODO (Aryan): spark: what about AI shopping made you want checkout you can trust? Add your role.
team: ["Glen Han", "Nam Nguyen"]
impact: "A shopper goes from “A cleanser for dry skin?” to a confirmed S$34 order without leaving the chat. The assistant only suggests: the server prices the cart, checks the shopper's approval and creates the order without a model."
stack: ["React", "TypeScript", "FastAPI", "SQLite", "OpenAI API"]
links:
  - { label: "Code", href: "https://github.com/Aryan-Dalvi/sway" }
cover: ../../assets/covers/sway.jpg
# The 27-second launch film from the Sway repo (launch/one-chat). Payments in it are simulated.
video: /projects/sway.mp4
heroVideo: /projects/sway-hero.mp4
---
Shoppers ask about ingredients and skin types, compare up to three products and get a morning and evening routine, all from the store's own catalog. At checkout they set a spending limit, review the exact cart and address, and approve the total. The bank check and receipt stay in the conversation.

Merchants upload a CSV, Excel or JSON catalog, review every row before publishing, then either paste one script to add a chat widget to their site or share a standalone shop link with a QR code. A dashboard tracks revenue, orders, restocks and failed checkouts. Payments are simulated.
