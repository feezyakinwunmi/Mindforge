# ỌNÀ: free life in Eko

A third-person open-world game that runs in a phone or computer browser.

## Run it

```bash
npm install
npm run build   # downloads the free assets, builds people and textures, bundles the game
npm start
```

## Where things are

| File | What it does |
| --- | --- |
| `src/game.js` | Player, camera, driving, fights, police, jobs, shops, house, saving. **Prices are at the top.** |
| `src/world.js` | Streets, houses, market, sky, day and night |
| `src/people.js` | Bodies, clothes, hair, skin and animation |
| `src/people-ai.js` | How people on the street behave and what they say |
| `src/vehicles.js` | Danfo, keke, car and okada: shapes and handling |
| `src/traffic.js` | Vehicles that drive themselves |
| `src/ui.js`, `public/style.css` | Buttons, map, menus |
| `tools/` | Builds people and textures from the original free files |

## Credits (all CC0, free for commercial use)

MakeHuman / MPFB base body, Quaternius Universal Animation Library, Poly Haven and ambientCG photo textures and skies. three.js is MIT.
