# Program file format

A program is a plain JSON file. In the app: Settings, Training program, Import a program file (or Paste program text). First-run setup offers the same.
"Download a blank template" in either place gives a file to start from, and "Export this program" saves whatever is loaded now.

```json
{
  "format": "ft-program/1",
  "name": "Justin 12-week",
  "author": "Coach D",
  "weeks": 12,
  "deloadEvery": 4,
  "days": [
    {
      "dow": "Mon",
      "title": "Chest + delts",
      "focus": "Chest, delts",
      "exercises": [
        { "name": "Bench press", "sets": 4, "reps": "6", "rest": 180, "main": true, "note": "Add weight when every set is clean." },
        { "name": "Lateral raise", "sets": 3, "reps": "12-15", "rest": 60, "perHand": true }
      ]
    }
  ]
}
```

## Top level

| Field | Required | Meaning |
|---|---|---|
| `format` | no | `"ft-program/1"` |
| `name` | yes | Shown on the Plan tab |
| `author` | no | Coach name |
| `weeks` | yes | A number from 1 to 52, or a list of week objects (below) |
| `deloadEvery` | no | With a numeric `weeks`: every Nth week is a deload (half the sets, about 10% lighter). 0 or missing means none |
| `days` | yes | 1 to 7 sessions, one per weekday |

## Day

`dow` is 0 (Monday) to 6 (Sunday), or a name like `"Wed"`. `title` is required, `focus` is optional. Two sessions cannot share a weekday. `exercises` holds 1 to 20 exercises.
Rest days shift later sessions forward, as in the built-in plan. A session on Friday stays on Friday unless Friday is the rest day.

## Exercise

| Field | Meaning |
|---|---|
| `name` | Required |
| `sets` | Required, 1 to 12 |
| `reps` | Required. A number or a range such as `"8-10"` |
| `rest` | Seconds between sets (default 90) |
| `main` | `true` for the lift that follows the week table and tracks the top weight |
| `maxSets` | Cap on sets for a main lift |
| `perHand`, `perLeg` | Weight per hand, reps per leg |
| `bw` | Bodyweight lift. A logged weight of 0 is valid |
| `burnout` | Adds a high-rep back-off set outside deload weeks |
| `alt` | `{ "name": "Leg press" }`, an interchangeable version logged on its own |
| `note` | Shown under the exercise |
| `id` | Optional. Filled in from the name. Keep it the same if you edit a program mid-run so history lines up |

## Week list (optional)

Instead of a number, `weeks` can list every week:

```json
"weeks": [
  { "label": "4×6 · 3 left", "left": "3", "kind": "build", "block": 1, "blurb": "Leave 3 reps in the tank.",
    "main": [ { "reps": "6", "pct": 100 }, { "reps": "6", "pct": 100 } ] },
  { "label": "Deload", "kind": "deload", "block": 1, "main": [ { "reps": "6", "pct": 90 } ] }
]
```

`kind` is `build`, `deload` or `retest`. `main` lists the sets for `main` lifts that week, each with reps and a percent of top weight. `dietBreak: true` adds carbs for that week. Everything is optional. An exported program has this full list.
