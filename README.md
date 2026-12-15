# Mindforge

A brain-training web game by Phantomire Technologies.

It opens with **The Arókò**, a comic story with clues hidden in its pages, then four game modes:

- **Detective** – The Lagoon Gallery Theft (find the broken alibi)
- **Logic Lab** – sequence, Lights Out grid, labelled-boxes riddle
- **Hidden Hunt** – eight objects hidden in an illustrated attic
- **3D Escape Room** – a locked study built with Three.js

A master quest of **three doors** ties everything together. Door answers are stored only as hashes.

## Run it

It is one static file. Open `index.html` in a browser, or deploy the folder as a static site (Vercel needs no build step).

## Structure

Everything lives in `index.html`, split into commented sections: styles per screen, the HTML for each screen, and one script at the end (helpers, saved progress, sound, each game mode, the story, the doors and the router).
