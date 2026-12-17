# Holdout

**Play it: https://mightybred.github.io/holdout/**

A daily jury puzzle. The jury is split, and you need every juror on **not guilty** in as few moves as you can.

- Talk to a juror and their vote flips.
- Anyone their arrows point to **copies** the new vote. A dashed red arrow means that juror takes the **opposite** one.
- Order matters. Sometimes you have to push someone back to guilty to win.

Three tables a day (6, 8 and 10 jurors). ★★★ for par, ★★☆ within two moves, ★☆☆ for any verdict.

Plain HTML, CSS and JavaScript. No build step, no backend, no dependencies, no tracking. Your stats stay in your browser.

## Run it locally

```bash
python3 -m http.server 8000
# then visit http://localhost:8000
```

Preview any day's puzzle without touching your stats: `?day=40`.

## How puzzles are made

Every puzzle is generated in the browser from the day number, so everyone gets the same one and there is nothing to write by hand. `engine.js` solves each candidate exhaustively to find the true par, then throws it away unless:

- no sequence of moves can leave you stuck,
- on Medium and Hard, always grabbing the most "not guilty" votes right now does not reach par,
- on Hard, every par solution needs at least one move that turns a juror guilty.

Check the next year of puzzles:

```bash
node scripts/validate.js
```

Day 1 is set by `EPOCH` at the top of `app.js`. Changing the generator changes every puzzle, including past ones.

## License

MIT. See `LICENSE`.
