# john

## Milk mass balance optimiser (`milk_balance/`)

A linear-programming model that plans how raw milk and ingredients are separated and
blended into products. It takes **volumes in litres** and **balances every solid:
butterfat, protein and SNF** (plus lactose/minerals and water), while maximising margin.

```
pip install -r requirements.txt
python -m milk_balance examples/plant.yaml            # report to terminal
python -m milk_balance examples/plant.yaml --json out.json
python -m pytest -q
```

### What it models

| Element | Config key | Notes |
|---|---|---|
| Raw milk silos | `sources` | Litres (or kg) available, cost, composition |
| Bought ingredients | `ingredients` | SMP, cream, MPC, water… same fields as sources |
| Separators | `separators` | Feeds, cream fat %, skim fat %, capacity (L), cost/L, loss % |
| Products / outlets | `products` | Price, min/max litres, spec min/max/target per component, allowed streams, max inclusion % |

Spec components: `fat`, `protein`, `snf`, `ts` (total solids), `other_snf`. Write a number
for an exact target (`fat: 3.4`) or `{min: …, max: …}`.

### How the balance works

* **Mass is balanced, not volume.** All compositions are % w/w. Each stream's litres are
  converted to kg using its density, either measured (`density:` in kg/L) or estimated from
  composition (additive specific volumes: fat 0.93, protein 1.40, lactose + minerals 1.70,
  water 0.998 kg/L). Litres in ≠ litres out once you separate or blend, and the report
  shows that difference.
* Components tracked independently: **fat, protein, other SNF (lactose + minerals), water**.
  SNF = protein + other SNF, TS = fat + SNF. So protein and SNF are balanced each in their
  own right.
* **Separation**: fat goes to the cream at the set fat %. The serum (non-fat) phase has the
  same composition in cream and skim, so protein and SNF split in proportion to serum mass.
  Outputs are generated per feed silo, which keeps the model linear when several silos of
  different milk go through one separator.
* **Closure**: everything a separator produces must go to a product. Add bulk cream / bulk
  skim outlets for surplus. The report prints in / products / losses / closure for every
  component, and closure should be ~0.
* **Shadow prices** show which constraints are binding: a supply limit, a product's volume
  cap, or a protein minimum. Their size is the margin change per kg of right-hand side. For
  spec constraints that is roughly the value of one more kg of that component in the product.

### Watch-outs

* Give every outlet realistic specs. If an outlet has no SNF floor, the LP will happily sell
  water as "skim".
* Densities of products are estimated from spec mid-points unless you set `density`, and
  litres sold are computed from that.
* Composition per stream is fixed (that's what keeps it an LP). For time-varying milk, run
  per day/shift or split silos by quality.
