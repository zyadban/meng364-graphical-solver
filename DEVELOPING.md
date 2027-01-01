# Working on the source

Needs Node.js 22 or newer.

```
npm install
npm run dev      # live page while editing
npm test         # all tests
npm run table    # pass table for the 23 problems
npm run build    # writes dist/index.html, the single file to hand out
```

## Where things are
- `src/problems/ch3.ts`, `ch4.ts`: one entry per problem (data, figure, list of steps, independent check). Adding a problem means adding an entry here; the solvers stay as they are.
- `src/core/script.ts`, `force.ts`: the graphical method. It builds each polygon by crossing lines and writes the steps.
- `src/core/jac.ts`: the second, independent solver. `problem.ts` runs both and refuses to answer if they differ by more than 0.1%.
- `src/core/quiz.ts`, `code.ts`: quiz questions, problem codes and quiz codes.
- `src/ui/`: the page. All English and Arabic interface text is in `i18n.ts`.

## Tests
- `golden.test.ts`: every reference value.
- `random*.test.ts`: at least 200 valid random edits per problem, both solvers must agree.
- `polygons.test.ts`: every polygon closes, and each drawn arrow equals its answer.
- `inputs*.test.ts`: zero, tiny, huge and special values, alone and in pairs, are solved or explained.
- `quiz.test.ts`: quiz questions have one right answer and repeat from their code.

## Checks on the built page
These use the installed Chrome or Edge on Windows. Run `npm run build` first.
- `node tools/walk.mjs [chrome|edge] [en|ar] [1366x768]`: every mode of every problem with the network off, and measures the printed vectors.
- `node tools/labels.mjs`: finds labels that cover each other.
- `node tools/keys.mjs`: keyboard only, storage blocked, locked frame.
- `node tools/pdf.mjs <folder> en 3.16,4.12`: prints reports to PDF.
