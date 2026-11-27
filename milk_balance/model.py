"""Linear-programming milk mass balance / standardisation optimiser.

The plant is modelled as a network:

    sources (raw milk silos)  --+--> separators --> cream / skim --+
    ingredients (SMP, water..) -+----------------------------------+--> products

* Every stream has a fixed composition, so component flows are linear in the
  stream mass and the whole problem is an LP (solved with CBC via PuLP).
* Separator outputs are generated per feed source, which keeps the model
  linear even when a separator processes several silos of different milk.
* Everything that leaves a separator must go to a product (create a bulk
  cream / skim outlet product if you want to sell surplus), so the component
  balance always closes: inputs = products + process losses.
* Balancing is in kg; litres are converted at the edges with stream densities.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Dict, List, Optional, Tuple

import pulp

from .composition import BALANCED, SPEC_COMPONENTS, Composition, estimate_density, separate


# --------------------------------------------------------------------------- #
# Config objects
# --------------------------------------------------------------------------- #
@dataclass
class Stream:
    """A stream with fixed composition that can be blended into products."""

    name: str
    comp: Composition
    kind: str  # "source" | "ingredient" | "cream" | "skim"
    group: str  # name used for reporting / allowed-stream matching
    cost_per_kg: float = 0.0
    available_kg: Optional[float] = None
    min_use_kg: float = 0.0
    parent: Optional[str] = None  # separator name for derived streams
    feed: Optional[str] = None  # source feeding the separator

    @property
    def density(self) -> float:
        return self.comp.density


@dataclass
class Separator:
    name: str
    feeds: List[str]
    cream_fat: float
    skim_fat: float
    capacity_litres: Optional[float] = None
    cost_per_litre: float = 0.0
    loss_pct: float = 0.0


@dataclass
class Product:
    name: str
    price_per_kg: float
    density: float
    min_kg: float = 0.0
    max_kg: Optional[float] = None
    processing_cost_per_kg: float = 0.0
    spec: Dict[str, Tuple[Optional[float], Optional[float]]] = field(default_factory=dict)
    allowed: Optional[List[str]] = None
    max_inclusion: Dict[str, float] = field(default_factory=dict)  # stream -> max % w/w


def _composition(d: dict) -> Composition:
    return Composition(
        fat=float(d["fat"]),
        protein=float(d["protein"]),
        snf=float(d["snf"]),
        density_override=float(d["density"]) if d.get("density") is not None else None,
    )


def _qty_kg(d: dict, key: str, density: float) -> Optional[float]:
    """Read ``<key>_kg`` or ``<key>_litres`` from a config dict, returning kg."""
    if d.get(f"{key}_kg") is not None:
        return float(d[f"{key}_kg"])
    if d.get(f"{key}_litres") is not None:
        return float(d[f"{key}_litres"]) * density
    return None


def _price_per_kg(d: dict, key: str, density: float) -> float:
    if d.get(f"{key}_per_kg") is not None:
        return float(d[f"{key}_per_kg"])
    if d.get(f"{key}_per_litre") is not None:
        return float(d[f"{key}_per_litre"]) / density
    return 0.0


def _parse_spec(raw: dict) -> Dict[str, Tuple[Optional[float], Optional[float]]]:
    spec = {}
    for comp, val in (raw or {}).items():
        if comp not in SPEC_COMPONENTS:
            raise ValueError(f"unknown spec component '{comp}', use one of {SPEC_COMPONENTS}")
        if isinstance(val, (int, float)):
            spec[comp] = (float(val), float(val))
        else:
            lo, hi = val.get("min"), val.get("max")
            if "target" in val:
                lo = hi = val["target"]
            spec[comp] = (
                float(lo) if lo is not None else None,
                float(hi) if hi is not None else None,
            )
    return spec


def _product_density(raw: dict, spec) -> float:
    """Product density: explicit, else estimated from spec mid-points."""
    if raw.get("density") is not None:
        return float(raw["density"])

    def mid(c, default):
        lo, hi = spec.get(c, (None, None))
        vals = [v for v in (lo, hi) if v is not None]
        return sum(vals) / len(vals) if vals else default

    fat = mid("fat", 3.5)
    snf_default = 8.7 * (1 - fat / 100) / (1 - 0.035)
    snf = mid("snf", snf_default)
    protein = min(mid("protein", 0.37 * snf), snf)
    return estimate_density(fat, protein, snf)


# --------------------------------------------------------------------------- #
# Model
# --------------------------------------------------------------------------- #
class MilkBalanceModel:
    def __init__(self, config: dict):
        self.config = config
        self.streams: Dict[str, Stream] = {}
        self.sources: List[str] = []
        self.ingredients: List[str] = []
        self.separators: Dict[str, Separator] = {}
        self.products: Dict[str, Product] = {}
        self._parse()

    # ---- parsing ------------------------------------------------------------
    def _parse(self) -> None:
        for kind, key, bucket in (
            ("source", "sources", self.sources),
            ("ingredient", "ingredients", self.ingredients),
        ):
            for raw in self.config.get(key, []) or []:
                comp = _composition(raw["composition"])
                name = raw["name"]
                if name in self.streams:
                    raise ValueError(f"duplicate stream name '{name}'")
                self.streams[name] = Stream(
                    name=name,
                    comp=comp,
                    kind=kind,
                    group=name,
                    cost_per_kg=_price_per_kg(raw, "cost", comp.density),
                    available_kg=_qty_kg(raw, "available", comp.density),
                    min_use_kg=_qty_kg(raw, "min_use", comp.density) or 0.0,
                )
                bucket.append(name)

        for raw in self.config.get("separators", []) or []:
            sep = Separator(
                name=raw["name"],
                feeds=list(raw["feeds"]),
                cream_fat=float(raw["cream_fat"]),
                skim_fat=float(raw.get("skim_fat", 0.05)),
                capacity_litres=raw.get("capacity_litres"),
                cost_per_litre=float(raw.get("cost_per_litre", 0.0)),
                loss_pct=float(raw.get("loss_pct", 0.0)),
            )
            self.separators[sep.name] = sep
            for feed in sep.feeds:
                if feed not in self.streams or self.streams[feed].kind != "source":
                    raise ValueError(f"separator '{sep.name}' feed '{feed}' is not a source")
                _, c_comp, _, s_comp = separate(
                    self.streams[feed].comp, sep.cream_fat, sep.skim_fat
                )
                for phase, comp in (("cream", c_comp), ("skim", s_comp)):
                    nm = f"{sep.name}.{phase}[{feed}]"
                    self.streams[nm] = Stream(
                        name=nm, comp=comp, kind=phase, group=f"{sep.name}.{phase}",
                        parent=sep.name, feed=feed,
                    )

        for raw in self.config.get("products", []) or []:
            spec = _parse_spec(raw.get("spec", {}))
            dens = _product_density(raw, spec)
            prod = Product(
                name=raw["name"],
                price_per_kg=_price_per_kg(raw, "price", dens),
                density=dens,
                min_kg=_qty_kg(raw, "min", dens) or 0.0,
                max_kg=_qty_kg(raw, "max", dens),
                processing_cost_per_kg=_price_per_kg(raw, "processing_cost", dens),
                spec=spec,
                allowed=raw.get("streams"),
                max_inclusion={k: float(v) for k, v in (raw.get("max_inclusion") or {}).items()},
            )
            self.products[prod.name] = prod

        if not self.products:
            raise ValueError("config must define at least one product")

    def _allowed(self, prod: Product, stream: Stream) -> bool:
        if prod.allowed is None:
            return True
        return stream.name in prod.allowed or stream.group in prod.allowed or (
            stream.feed is not None and f"{stream.group}[{stream.feed}]" in prod.allowed
        )

    # ---- build & solve ------------------------------------------------------
    def build(self) -> pulp.LpProblem:
        prob = pulp.LpProblem(self.config.get("name", "milk_mass_balance"), pulp.LpMaximize)
        self.x: Dict[Tuple[str, str], pulp.LpVariable] = {}
        for s in self.streams.values():
            for p in self.products.values():
                if self._allowed(p, s):
                    self.x[s.name, p.name] = _var(prob, _vn("x", s.name, p.name))

        # kg of each source fed to each separator
        self.feed: Dict[Tuple[str, str], pulp.LpVariable] = {
            (sep.name, f): _var(prob, _vn("feed", sep.name, f))
            for sep in self.separators.values()
            for f in sep.feeds
        }

        def to_products(stream: str):
            return pulp.lpSum(v for (s, _), v in self.x.items() if s == stream)

        # Total use of every purchased/raw stream
        self.use: Dict[str, pulp.LpAffineExpression] = {}
        for name in self.sources + self.ingredients:
            st = self.streams[name]
            use = to_products(name) + pulp.lpSum(
                v for (_, f), v in self.feed.items() if f == name
            )
            self.use[name] = use
            if st.available_kg is not None:
                prob += use <= st.available_kg, _vn("supply", name)
            if st.min_use_kg:
                prob += use >= st.min_use_kg, _vn("min_use", name)

        # Separator: outputs fixed by feed composition, all output must be used
        for sep in self.separators.values():
            keep = 1.0 - sep.loss_pct / 100.0
            for f in sep.feeds:
                cy, _, sy, _ = separate(self.streams[f].comp, sep.cream_fat, sep.skim_fat)
                for phase, y in (("cream", cy), ("skim", sy)):
                    nm = f"{sep.name}.{phase}[{f}]"
                    prob += (
                        to_products(nm) == keep * y * self.feed[sep.name, f],
                        _vn("sep_out", sep.name, phase, f),
                    )
            if sep.capacity_litres is not None:
                prob += (
                    pulp.lpSum(
                        (1.0 / self.streams[f].density) * self.feed[sep.name, f] for f in sep.feeds
                    ) <= float(sep.capacity_litres),
                    _vn("sep_cap", sep.name),
                )

        # Products: volume limits, specs, inclusion limits
        self.prod_kg: Dict[str, pulp.LpAffineExpression] = {}
        for p in self.products.values():
            terms = [(s, v) for (s, pn), v in self.x.items() if pn == p.name]
            mass = pulp.lpSum(v for _, v in terms)
            self.prod_kg[p.name] = mass
            if p.min_kg:
                prob += mass >= p.min_kg, _vn("min_vol", p.name)
            if p.max_kg is not None:
                prob += mass <= p.max_kg, _vn("max_vol", p.name)
            for comp, (lo, hi) in p.spec.items():
                comp_kg = pulp.lpSum(self.streams[s].comp.fraction(comp) * v for s, v in terms)
                if lo is not None and hi is not None and abs(lo - hi) < 1e-12:
                    prob += comp_kg == lo / 100.0 * mass, _vn("spec_eq", p.name, comp)
                    continue
                if lo is not None:
                    prob += comp_kg >= lo / 100.0 * mass, _vn("spec_min", p.name, comp)
                if hi is not None:
                    prob += comp_kg <= hi / 100.0 * mass, _vn("spec_max", p.name, comp)
            for sname, pct in p.max_inclusion.items():
                inc = pulp.lpSum(
                    v for s, v in terms if s == sname or self.streams[s].group == sname
                )
                prob += inc <= pct / 100.0 * mass, _vn("max_inc", p.name, sname)

        # Objective: revenue - raw material cost - separation cost - processing cost
        revenue = pulp.lpSum(
            (p.price_per_kg - p.processing_cost_per_kg) * self.prod_kg[p.name]
            for p in self.products.values()
        )
        material = pulp.lpSum(
            self.streams[n].cost_per_kg * self.use[n] for n in self.sources + self.ingredients
        )
        separation = pulp.lpSum(
            (sep.cost_per_litre / self.streams[f].density) * self.feed[sep.name, f]
            for sep in self.separators.values()
            for f in sep.feeds
        )
        prob += revenue - material - separation
        self.prob = prob
        return prob

    def solve(self, msg: bool = False) -> "Result":
        self.build()
        self.prob.solve(pulp.PULP_CBC_CMD(msg=msg))
        return Result(self)


def _var(prob: pulp.LpProblem, name: str):
    """Non-negative continuous variable (PuLP 4.x and 2.x APIs)."""
    if hasattr(prob, "add_variable"):
        return prob.add_variable(name, lowBound=0)
    return pulp.LpVariable(name, lowBound=0)


def _vn(*parts: str) -> str:
    """Make a safe LP variable / constraint name."""
    raw = "__".join(parts)
    return "".join(ch if ch.isalnum() else "_" for ch in raw)


# --------------------------------------------------------------------------- #
# Results
# --------------------------------------------------------------------------- #
class Result:
    def __init__(self, model: MilkBalanceModel):
        self.model = model
        self.status = pulp.LpStatus[model.prob.status]
        self.optimal = self.status == "Optimal"
        self.objective = pulp.value(model.prob.objective) if self.optimal else None
        if self.optimal:
            self._extract()

    def _extract(self) -> None:
        m = self.model
        v = lambda e: float(pulp.value(e) or 0.0)  # noqa: E731

        self.flows = {k: v(x) for k, x in m.x.items() if v(x) > 1e-6}
        self.feeds = {k: v(x) for k, x in m.feed.items() if v(x) > 1e-6}

        # Products
        self.products = {}
        for p in m.products.values():
            kg = v(m.prod_kg[p.name])
            comp_kg = {c: 0.0 for c in BALANCED}
            for (s, pn), q in self.flows.items():
                if pn == p.name:
                    for c in BALANCED:
                        comp_kg[c] += q * m.streams[s].comp.fraction(c)
            pct = {c: (100 * comp_kg[c] / kg if kg else 0.0) for c in BALANCED}
            pct["snf"] = pct["protein"] + pct["other_snf"]
            pct["ts"] = pct["fat"] + pct["snf"]
            self.products[p.name] = {
                "kg": kg,
                "litres": kg / p.density,
                "density": p.density,
                "composition": pct,
                "component_kg": comp_kg,
                "revenue": kg * p.price_per_kg,
            }

        # Inputs (sources + ingredients)
        self.inputs = {}
        for n in m.sources + m.ingredients:
            st = m.streams[n]
            kg = v(m.use[n])
            self.inputs[n] = {
                "kind": st.kind,
                "kg": kg,
                "litres": kg / st.density,
                "available_kg": st.available_kg,
                "cost": kg * st.cost_per_kg,
                "component_kg": {c: kg * st.comp.fraction(c) for c in BALANCED},
            }

        # Separator losses
        self.losses = {}
        for sep in m.separators.values():
            loss = {c: 0.0 for c in BALANCED}
            for f in sep.feeds:
                q = self.feeds.get((sep.name, f), 0.0) * sep.loss_pct / 100.0
                for c in BALANCED:
                    loss[c] += q * m.streams[f].comp.fraction(c)
            self.losses[sep.name] = loss

        self.balance = self._component_balance()
        self.duals = {
            name: c.pi for name, c in m.prob.constraints.items() if c.pi not in (None, 0)
        }

    def _component_balance(self) -> Dict[str, dict]:
        """kg in / out / loss / closure for every component."""
        comps = list(BALANCED) + ["snf", "ts", "total"]

        def expand(d):
            d = dict(d)
            d["snf"] = d["protein"] + d["other_snf"]
            d["ts"] = d["fat"] + d["snf"]
            d["total"] = d["ts"] + d["water"]
            return d

        tot_in = expand({c: sum(i["component_kg"][c] for i in self.inputs.values()) for c in BALANCED})
        tot_out = expand({c: sum(p["component_kg"][c] for p in self.products.values()) for c in BALANCED})
        tot_loss = expand({c: sum(l[c] for l in self.losses.values()) for c in BALANCED})
        return {
            c: {
                "in_kg": tot_in[c],
                "out_kg": tot_out[c],
                "loss_kg": tot_loss[c],
                "closure_kg": tot_in[c] - tot_out[c] - tot_loss[c],
            }
            for c in comps
        }

    def to_dict(self) -> dict:
        out = {"status": self.status, "objective": self.objective}
        if self.optimal:
            out.update(
                products=self.products,
                inputs=self.inputs,
                flows=[{"stream": s, "product": p, "kg": q,
                        "litres": q / self.model.streams[s].density}
                       for (s, p), q in self.flows.items()],
                separator_feeds=[{"separator": s, "feed": f, "kg": q,
                                  "litres": q / self.model.streams[f].density}
                                 for (s, f), q in self.feeds.items()],
                losses=self.losses,
                balance=self.balance,
                shadow_prices=self.duals,
            )
        return out
