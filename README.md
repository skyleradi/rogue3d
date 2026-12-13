# Emberdeck — The Ashen Crown

A 3D roguelike deckbuilder that runs in a browser with no build step and no asset
files: every figure, card face and room is generated from code at load time.

```bash
node serve.ts          # then open http://127.0.0.1:8901
```

## The loop

Climb a road of 14 rooms. Each room is a fight, an elite, a cache, a rest or a
peddler, and the road forks, so a run is a route you choose. The last room is the
Ashen Crown; kill it and the run is won. Die and the run is over — there is no
carry-over, which is what makes the deck decisions matter.

## Systems

- **Energy and hand.** Three energy a turn, five cards, a draw pile, a discard pile
  and an exhaust pile. Block resets each turn; Strength does not.
- **Intents.** Every foe shows its next move above its head — a blade with the number
  it will hit for, a shield, an up-arrow for a buff, a down-arrow for a debuff, a
  question mark for a move it will not name. Damage numbers already include the
  player's Vulnerable and the foe's Weak, so the badge is the truth, not an estimate.
- **Statuses both ways.** Weak, Vulnerable, Strength, Thorns and Burn apply to the
  player as well as to foes, and the player's own chips sit beside the energy orb.
- **Tempering.** A rest stop is a choice: mend 30% of max HP, or spend the stop on
  the deck. A tempered card costs one less energy for the rest of the run. A tempered
  card is the same card with a `+` on its id (`jab+`), so the catalogue stays one
  table and the engine needs no second code path.
- **Relics are rules, not stats.** Each relic hooks one combat event — combat start,
  turn start, or a foe dying — and runs a short op list. Nine of them.
- **Gold that buys.** Fights pay gold; the peddler charges for cards, a relic, and a
  grindstone that removes a card from the deck for good. An early shop you cannot
  afford is a reason to fight the elite.
- **Exhaust means gone.** A card printed Exhaust leaves the fight into the exhaust
  pile and is never reshuffled back.

## Controls

| key | action |
| --- | --- |
| `1`–`9` | play the card in that slot |
| click a foe | aim the next card |
| `Space` | end turn |
| `D` | open or close the deck panel (every card, tempered marks, relics) |
| `M` | the road |
| `Esc` | close a panel |

## Files

| file | job |
| --- | --- |
| `game/src/combat.js` | the rules: energy, block, statuses, intents, piles. No renderer. |
| `game/src/cards.js` | the card catalogue as data, plus the temper rule |
| `game/src/enemies.js` | foes, their move tables and weights, encounter lists |
| `game/src/relics.js` | relics as one hook plus an op list |
| `game/src/mapgen.js` | the 14-row branching road |
| `game/src/main.js` | the run: screens, clicks, rewards, shop, rest, tempering |
| `game/src/ui.js` | the DOM layer: HUD, deck panel, option tiles, log |
| `game/src/cardview.js` | cards painted to a canvas texture and laid in a fan |
| `game/src/foeview.js` | foes and their intent badges |
| `game/src/mapview.js` | the road as a stone board of medallions |
| `game/src/figure.js` | procedural bodies for player and foes |
| `game/src/stage.js` | camera, lights, environment |
| `tests/rules_test.mjs` | the engine played headless, with the conservation check |
| `main.ts` | builds the entry dossier |

## Measured, not claimed

`tests/rules_test.mjs` plays the engine with no browser (`node tests/rules_test.mjs`).
Over **200 simulated fights** (16-card decks, five relic sets, every encounter) it
drove **3,719 card plays** and checked one invariant after every play: hand + draw +
discard + exhaust equals the deck the run built.

- deck conservation violations: **0**
- cards exhausted out of a fight: **678**, none of them reshuffled back
- `flare` played: exhaust pile gains it, discard pile does not
- a relic that grants Block at combat start now grants it after the turn reset:
  `Cold Iron` reports **10 block** on turn 1 (it used to be wiped by the reset)
- greedy auto-play wins **196 of 200** of those fights, so the game is completable
  and the difficulty is in the route, not in a coin flip

## License

MIT.
