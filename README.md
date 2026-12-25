# Mindforge

Mystery and brain-training web games by Phantomire Technologies.

## Live now

**Night shift escape**: a first-person 3D escape room at night. Find clues, survive the old guard, and drive away.

Only the `public` folder goes online.

| File | What it does |
| --- | --- |
| `public/index.html` | The page: buttons, side bar, cards |
| `public/style.css` | Colours, fonts and layout |
| `public/loader.js` | Downloads the building and shows the percentage |
| `public/game.js` | The game itself, in numbered sections |
| `public/assets` | Pictures, light maps, fonts and the 3D building |
| `public/vendor` | three.js (3D engine) and fflate (unzipper) |

## Coming later

`later/first-games.html` holds the first Mindforge games: The Arókò story, Detective, Logic Lab, Hidden Hunt and the study escape room. It is kept here but is not online.

## Run it on your computer

```
npx serve public
```

There is no build step.
