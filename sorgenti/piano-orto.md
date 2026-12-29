**DECISION:** The plot is 10 × 5 m, with a perennial strip on the north side. South of it are three identical sectors (A, B, C) of 8.1 m² each, with three beds per sector. Three crop groups rotate through them: **L** legumes + cucurbits → **S** solanacee → **R** roots, leaves and bulbs. Each group always uses the same bed row, so one layout serves all three years. The page is one offline HTML file: inline CSS and JS, SVG plan, no libraries.

**ASSUMPTIONS TO CONFIRM (user)**
- 50 m² includes the paths, and a 10 × 5 m shape is possible.
- The long side faces north, with full sun (6–8 h) and water available.
- The region is Centro.
- The plot can be reached from outside on the east and west sides, and there is no solid wall to the south.
- Year 1 is 2027, starting from bare soil in February.

## 1. GEOMETRY
Metres, origin at the NW corner, x → east, y → south.

| id | x | y | w (E-W) | h (N-S) | m² | use |
|---|---|---|---|---|---|---|
| P1 | 0 | 0 | 1.0 | 1.0 | 1.0 | topinambur, root barrier on all sides |
| P2 | 1.0 | 0 | 2.0 | 1.0 | 2.0 | carciofi |
| P3 | 3.0 | 0 | 3.5 | 1.0 | 3.5 | asparagi |
| P4 | 6.5 | 0 | 0.5 | 1.0 | 0.5 | menta in sunken pots |
| P5 | 7.0 | 0 | 3.0 | 1.0 | 3.0 | fragole, 3 modules of 1 × 1 (F1, F2, F3) |
| A1 / B1 / C1 | 0 / 3.5 / 7.0 | 1.5 | 3.0 | 0.9 | 2.7 each | north row, tall crops |
| A2 / B2 / C2 | 0 / 3.5 / 7.0 | 2.8 | 3.0 | 0.9 | 2.7 each | middle row, medium crops |
| A3 / B3 / C3 | 0 / 3.5 / 7.0 | 4.1 | 3.0 | 0.9 | 2.7 each | south row, low crops |

**Paths**
- Main path: (0, 1.0, 10 × 0.5) = 5.0 m².
- Two N-S paths: x = 3.0 and x = 6.5, y = 1.5, 0.5 × 3.5 each = 3.5 m².
- Six service paths: y = 2.4 and y = 3.7 in each sector, 3.0 × 0.4 each = 7.2 m².

**Sums:** perennials 10.0 + sectors 24.3 = 34.3 m² cultivated. Adding 15.7 m² of paths gives **50.0 m²**.

**Shade:** the tallest rotating crops (about 1.8 m) are in the north row, so they never shade the other beds. They do cast about 0.6 m of midday shade northwards in June, which falls on the path. In late September it is about 1.6 m and reaches the perennial strip, which is acceptable after the asparagus and main strawberry harvests. Topinambur sits in the NW corner.

## 2. PERENNIAL ZONE (outside rotation)
- **Topinambur:** full-perimeter barrier 50–60 cm deep, 5 cm above ground. Dig up every tuber each winter and replant 2.
- **Carciofi:** renew from offshoots (carducci) after about 4–5 years, one plant at a time.
- **Asparagi:** no harvest in year 1, very little in year 2, first real harvest in year 3. The bed then lasts 10 years or more.
- **Menta:** two bottom-drained pots, sunk with the rim 5 cm above the soil.
- **Fragole:** plant all three modules in year 1. Renew F1 at the end of summer in year 2, F2 in year 3, F3 in year 4, then every 3 years each. At renewal, replace the top 25 cm of soil with fresh soil and compost, and use healthy or purchased plants.

## 3. THREE-YEAR ROTATION

| | Sector A (west) | Sector B (centre) | Sector C (east) |
|---|---|---|---|
| Year 1 | L | S | R |
| Year 2 | S | R | L |
| Year 3 | R | L | S |
| Year 4 = Year 1 | L | S | R |

Row 1, 2 or 3 of a group always goes in bed 1, 2 or 3 of the sector it occupies.

**Why this order:** legumes leave nitrogen for the solanacee. Roots, leaves and bulbs then use the remaining fertility, with no fresh manure.

**Deliberate placements**
- **Cucurbits** follow fave and piselli in the same bed and year, so they use the empty summer bed and the same net.
- **Patate dolci** go in R after spinach and rocket. They are a different family from potatoes, and R avoids the excess nitrogen that gives leaves instead of roots.
- **Apiacee** are all in R. Prezzemolo and sedano are in different beds, as are finocchi and carote.
- **Alliums** are in R3 and never share a bed with legumes. The closest legume bed is 0.5 m away, across a path.
- **Patate** are in S3 and pomodori in S1, 1.7 m apart. Melanzane are only 0.4 m from the patate, so check them for Colorado beetle.

### Tiles per group
`x, y, w, h` are local to the 3.0 × 0.9 bed. `from–to` are half-months for Centro (1 = 1–15 Jan, 24 = 16–31 Dec). **-3 means early November of the previous year.** These periods are my indicative values: **The researched dates override them.**

| group-row | crop | x | y | w | h | m² | plants | from–to |
|---|---|---|---|---|---|---|---|---|
| L1 | fave | 0 | 0 | 1.5 | 0.9 | 1.35 | 12 | -3–10 |
| L1 | piselli | 1.5 | 0 | 1.5 | 0.9 | 1.35 | 45 | -3–10 |
| L1 | zucche (after fave) | 0 | 0 | 1.5 | 0.9 | 1.35 | 2 | 11–19 |
| L1 | meloni (after piselli) | 1.5 | 0 | 1.5 | 0.9 | 1.35 | 3 | 11–17 |
| L2 | ceci | 0 | 0 | 1.5 | 0.9 | 1.35 | 30 | 5–14 |
| L2 | lenticchie | 1.5 | 0 | 1.5 | 0.9 | 1.35 | 100 | 4–13 |
| L2 | *grano saraceno (extra, green manure)* | 0 | 0 | 3.0 | 0.9 | 2.70 | broadcast | 15–20 |
| L3 | fagioli | 0 | 0 | 1.8 | 0.9 | 1.62 | 45 | 8–18 |
| L3 | arachidi | 1.8 | 0 | 1.2 | 0.9 | 1.08 | 10 | 9–19 |
| S1 | lattuga, spring | 0 | 0 | 3.0 | 0.65 | 1.95 | 18 | 5–9 |
| S1 | pomodori | 0 | 0 | 3.0 | 0.65 | 1.95 | 6 | 10–19 |
| S1 | basilico | 0 | 0.65 | 2.4 | 0.25 | 0.60 | 8 | 10–19 |
| S1 | *tagete (extra)* | 2.4 | 0.65 | 0.6 | 0.25 | 0.15 | 3 | 10–19 |
| S2 | melanzane | 0 | 0 | 1.2 | 0.9 | 1.08 | 3 | 10–20 |
| S2 | peperoni | 1.2 | 0 | 1.2 | 0.9 | 1.08 | 4 | 10–20 |
| S2 | peperoncini | 2.4 | 0 | 0.6 | 0.9 | 0.54 | 2 | 10–20 |
| S3 | patate (early) | 0 | 0 | 3.0 | 0.9 | 2.70 | 14 | 5–12 |
| S3 | *grano saraceno (extra)* | 0 | 0 | 1.2 | 0.9 | 1.08 | broadcast | 13–19 |
| S3 | lattuga, autumn | 1.2 | 0 | 1.8 | 0.9 | 1.62 | 15 | 16–22 |
| R1 | spinaci, spring | 0 | 0 | 1.5 | 0.9 | 1.35 | 45 | 4–9 |
| R1 | rucola | 1.5 | 0 | 1.0 | 0.9 | 0.90 | 4 rows | 5–9 |
| R1 | prezzemolo | 2.5 | 0 | 0.5 | 0.9 | 0.45 | 8 | 6–20 |
| R1 | patate dolci | 0 | 0 | 2.5 | 0.9 | 2.25 | 7 | 10–20 |
| R2 | carote (2 sowings) | 0 | 0 | 1.2 | 0.9 | 1.08 | 80 | 5–22 |
| R2 | bietola | 1.2 | 0 | 0.9 | 0.9 | 0.81 | 8 | 6–23 |
| R2 | sedano | 2.1 | 0 | 0.9 | 0.9 | 0.81 | 8 | 9–21 |
| R3 | aglio | 0 | 0 | 1.2 | 0.9 | 1.08 | 35 | -3–12 |
| R3 | cipolle | 1.2 | 0 | 1.8 | 0.9 | 1.62 | 42 | 4–14 |
| R3 | finocchi (after aglio) | 0 | 0 | 1.2 | 0.9 | 1.08 | 10 | 15–22 |
| R3 | spinaci, autumn (after cipolle) | 1.2 | 0 | 1.8 | 0.9 | 1.62 | 55 | 17–24 |

Optional extra: 2 nasturzi at the ends of L1 in summer, drawn as markers with no area.

**Autumn rule (show it on the page):** fave, piselli and aglio sown in November belong to the *next* year's plan. They go in the sector their group will occupy next year. Those beds are free by then: R1 after patate dolci, S3 after grano saraceno.

**First-year exception:** starting in February 2027, sow fave, piselli and aglio in late winter. Transplant zucche and meloni from pots around mid-June.

**Limit of three years:** each family returns to a bed after a two-year break. That is short for solanacee, alliums, piselli and meloni, where about 4 years or more is usually advised (to confirm). To mitigate:
- Use grafted or resistant tomatoes, melanzane and meloni.
- Remove all diseased residues and every leftover potato.
- Add mature compost yearly, 3–4 kg/m² on S and on L1 before the cucurbits. Add none on R3 or on the other legumes.
- If wilt, white rot or nematodes appear, skip that crop in that bed for a cycle and grow it in pots.

## 4. CROP SHEETS
Bed codes are group rows. The actual bed is the sector for that year plus the row number. Areas and plant counts for rotating crops are in section 3.

| crop | family | bed | cultivars | good with | avoid | tip |
|---|---|---|---|---|---|---|
| fagioli | Fabacee | L3 | Borlotto nano Lingua di Fuoco; Contender | patate, carote, sedano | aglio, cipolle, finocchi | Sow twice, about 6–8 weeks apart |
| ceci | Fabacee | L2 | Sultano; Pascià | lenticchie | aglio, cipolle | Almost no water after flowering |
| fave | Fabacee | L1 | Aguadulce Supersimonia; Sciabola Verde | carciofi, piselli | aglio, cipolle | Pinch tips against black aphid; cut the stems and leave the roots |
| lenticchie | Fabacee | L2 | Castelluccio; Altamura | ceci | aglio, cipolle | Weed early, she competes poorly |
| piselli | Fabacee | L1 | Telefono (climbing); Senatore | carote, fave | aglio, cipolle, pomodori | 1.8 m net, later reused for meloni |
| arachidi | Fabacee | L3 | Lotos; Valencia type | fagioli | aglio, cipolle | Loose soil; earth up after flowering |
| peperoni | Solanacee | S2 | Friggitello; Corno di Toro Rosso | basilico, melanzane | finocchi, patate | Stake; remove the first flower |
| peperoncini | Solanacee | S2 | Diavolicchio Calabrese; Ciliegia Piccante | basilico, melanzane | finocchi, patate | Do not save seed: they cross with peperoni |
| pomodori | Solanacee | S1 | San Marzano; Principe Borghese | basilico, tagete, asparagi | patate, finocchi, piselli | Water at soil level; mulch; remove side shoots on climbing types |
| melanzane | Solanacee | S2 | Violetta Lunga di Napoli; Perlina F1 | peperoni, basilico | patate, finocchi | Check for Colorado beetle weekly |
| patate | Solanacee | S3 | Primura; Agata | fagioli | pomodori, melanzane, peperoni, zucche, sedano, cipolle | Certified seed potatoes; earth up twice |
| spinaci | Amarantacee | R1, R3 | Matador; Gigante d'Inverno | fragole, finocchi | bietola | Avoid summer sowing: it bolts |
| bietola | Amarantacee | R2 | Verde a Costa Bianca; Bright Lights | carote, sedano | spinaci | Cut the outer leaves, leave the heart |
| lattuga | Asteracee | S1, S3 | Foglia di Quercia; Meraviglia delle Quattro Stagioni | carote, cipolle, fragole | prezzemolo, sedano | Plant a few every 2 weeks |
| rucola | Brassicacee | R1 | Coltivata (*Eruca sativa*) | spinaci, lattuga | other Brassicacee | Fine net against flea beetle |
| carote | Apiacee | R2 | Nantese; Parigina (heavy soil) | cipolle, lattuga, piselli | finocchi | Keep moist until emergence, then thin to 5 cm |
| cipolle | Amarillidacee | R3 | Dorata di Parma; Rossa di Tropea | carote, lattuga, fragole | legumes, patate | Stop watering when the leaves fall over |
| aglio | Amarillidacee | R3 | Bianco Polesano; Rosso di Sulmona | fragole, carote | legumes, asparagi | Never in waterlogged soil; dry in the shade |
| patate dolci | Convolvulacee | R1 | Beauregard; Georgia Jet | spinaci (before) | zucche, patate, pomodori | Plant rooted slips on a ridge; cure in warmth after harvest |
| meloni | Cucurbitacee | L1 | Charentais; Retato degli Ortolani | basilico, nasturzio | patate | Train on the net; support each fruit |
| zucche | Cucurbitacee | L1 | Uchiki Kuri; Jack Be Little | nasturzio, fagioli | patate | Small fruit only; keep 2–3 per plant on the net |
| fragole | Rosacee | P5, 27 plants | Mara des Bois; Alba | aglio, lattuga, spinaci | pomodori, melanzane, patate, peperoni | Remove runners; straw mulch |
| carciofi | Asteracee | P2, 2 plants | Romanesco; Violetto di Toscana | fave | topinambur without barrier | Keep 2–3 offshoots; protect from frost |
| topinambur | Asteracee | P1, 2 plants | Bianka; Dwarf Sunray | none | everything if not contained | Harvest every tuber |
| asparagi | Asparagacee | P3, 10 crowns | Argenteuil; Violetto d'Albenga | pomodori, prezzemolo, basilico | aglio, cipolle, patate | Let the foliage grow; cut it when yellow |
| basilico | Lamiacee | S1 | Genovese; Greco a Palla | pomodori, peperoni | menta | Pinch the flowers |
| menta | Lamiacee | P4, 2 pots | Piperita; Spicata (Marocco) | pomodori (pot nearby) | prezzemolo | Never in open soil |
| prezzemolo | Apiacee | R1 | Gigante d'Italia; Comune | asparagi, pomodori | lattuga, sedano, menta | Slow to germinate: soak the seed |
| finocchi | Apiacee | R3 | Romanesco; Wädenswiler | spinaci, lattuga | pomodori, fagioli, peperoni, melanzane, carote | Earth up; irregular watering makes it bolt |
| sedano | Apiacee | R2 | Dorato d'Asti; Verde Pascal | bietola, fagioli | patate, prezzemolo, lattuga | Constant water |

**Label on the page**
- "Raccolto simbolico" (token harvest): **ceci, lenticchie, arachidi**. Arachidi are also risky in Nord.
- "Pochi frutti": zucche (about 4–6 small ones), meloni (about 6–9), carciofi (2 plants).
- Zucche and meloni share L1 in separate halves. They are not antagonists, but powdery mildew passes between them, so prune for air.
- Fragole face the S1 bed across the path in year 3. They share verticillium with the solanacee, so remove wilting plants at once.

## 5. PAGE (Italian text)
Header: title, year switch 1 / 2 / 3, region Nord / Centro / Sud (default Centro).

1. **Pianta** (default): SVG with `viewBox="0 0 10 5"`, compass, scale, sector colours, legend.
   - A month slider starts at the current month and shows what is in each bed. "Tutto l'anno" lists each bed's succession.
   - Tapping a crop opens its sheet and highlights its good and bad companions.
2. **Calendario:** 30 rows × 12 months. Separate marks for sowing under cover, sowing outdoors, transplant and harvest, using shape or letter as well as colour. Includes a "Questo mese" task list and a family filter.
3. **Rotazione:** three mini-plans side by side, the L → S → R cycle, the autumn rule and the three-year limits.
4. **Colture:** search plus the crop sheets.

**Phone (< 700 px)**
- Bottom tab bar; touch targets at least 44 px.
- The plan is about 175 px tall at 350 px width, too small for labels. Draw it with sectors stacked (perennials, then A, B, C full width), keeping "N ↑" and a small true-scale overview.
- The calendar opens on "Questo mese". The full grid scrolls inside its own container with a fixed crop column.
- Crop sheets open as a bottom panel.

**Data model:** one `const ORTO`, with everything drawn from it:
```
beds:[{id,x,y,w,h,zone:'P'|'A'|'B'|'C',row}]  paths:[{x,y,w,h}]
rotation:{A:['L','S','R'],B:['S','R','L'],C:['R','L','S']}
tiles:[{group,row,crop,x,y,w,h,plants,from,to,extra?}]
perennials:[{bed,crop,plants}]
crops:{id:{name,family,cultivars,good,bad,tip,yield?,cal:{nord|centro|sud:{semProt,semCampo,trapianto,raccolta}}}}
```
**Render rule** for calendar year Y, half-month t: draw group(sector, Y) tiles where `from ≤ t ≤ to`, plus group(sector, Y+1) tiles where `from < 1` and `t ≥ from + 24`. Year 4 wraps to year 1.

**Saved in `localStorage`:** year, region, view, and ticked tasks keyed by year, month and task. Wrap it in try/catch and include an "Azzera" button. No accounts, notes editor or drag-and-drop. Add a print stylesheet.

**RISKS**
- The researched dates may break a succession. The tightest are fave → zucche, piselli → meloni and aglio → finocchi. If fave or piselli run late, transplant into the gaps; do not move beds.
- Nord: arachidi, patate dolci and meloni have a short season, so use early cultivars and mulch film. Carciofi need winter protection.
- Companion planting has mixed evidence. Present it as traditional guidance, not certainty.
- Cultivar details and local seed availability: unverified.

**OPEN QUESTIONS** (defaults in use)
- Region, orientation, plot shape and start date: see the assumptions at the top.
- File location: default is the git-ignored `output/orto/`. Does the user want it elsewhere?

**VERIFIED**
- Both example images viewed.
- Script check of the geometry: total 50.0 m², no overlaps, everything inside the plot.
- Script check of the rotation: 30 crops in each year, and no crop family shared between groups.
- Script check of the beds: no listed bad pair shares a rotating bed, and no tile overlaps in time across the 3-year cycle and its restart. This used the Centro half-months above.

**inferred:** all periods, plant counts, yields, cultivar choices and companion lists come from general horticultural knowledge, not from sources checked here.