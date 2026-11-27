"""Milk composition, density and litre <-> kg conversion.

All compositions are expressed as % w/w (kg per 100 kg of stream).

Component model
---------------
The model tracks three independent solids components plus water:

* ``fat``       - butterfat (bfat)
* ``protein``   - true/crude protein (part of SNF)
* ``other_snf`` - lactose + minerals + NPN (= SNF - protein)
* ``water``     - 100 - total solids

Derived quantities:

* ``snf`` = protein + other_snf
* ``ts``  (total solids) = fat + snf

Mass is conserved in every process; volume is NOT (mixing fat-rich and
fat-poor streams changes density), so all balancing is done in kg and
litres are converted at the boundary using each stream's density.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Optional

# Partial specific densities (kg/L at ~20 C) used for density estimation.
# Values in line with standard dairy-science references (Walstra et al.).
COMPONENT_DENSITY = {
    "fat": 0.93,
    "protein": 1.40,
    "other_snf": 1.70,  # lactose ~1.6, minerals much higher -> lumped value
    "water": 0.9982,
}

# Components balanced by the optimiser (each is conserved independently).
BALANCED = ("fat", "protein", "other_snf", "water")
# Components that can carry product specifications.
SPEC_COMPONENTS = ("fat", "protein", "snf", "ts", "other_snf")


@dataclass(frozen=True)
class Composition:
    """Composition of a stream in % w/w."""

    fat: float
    protein: float
    snf: float
    density_override: Optional[float] = field(default=None, compare=False)

    def __post_init__(self) -> None:
        for name in ("fat", "protein", "snf"):
            v = getattr(self, name)
            if v < 0 or v > 100:
                raise ValueError(f"{name}={v}% is outside 0-100%")
        if self.protein > self.snf + 1e-9:
            raise ValueError(
                f"protein ({self.protein}%) cannot exceed SNF ({self.snf}%): "
                "protein is part of SNF"
            )
        if self.fat + self.snf > 100 + 1e-9:
            raise ValueError("fat + SNF exceeds 100%")

    # ---- derived quantities -------------------------------------------------
    @property
    def other_snf(self) -> float:
        return self.snf - self.protein

    @property
    def ts(self) -> float:
        return self.fat + self.snf

    @property
    def water(self) -> float:
        return 100.0 - self.ts

    def get(self, component: str) -> float:
        """Return % w/w of a component (balanced or derived)."""
        return float(getattr(self, component))

    def fraction(self, component: str) -> float:
        """Return kg component per kg stream."""
        return self.get(component) / 100.0

    @property
    def density(self) -> float:
        """Density in kg/L (override if given, otherwise estimated)."""
        if self.density_override is not None:
            return self.density_override
        return estimate_density(self.fat, self.protein, self.snf)

    def as_dict(self) -> dict:
        return {
            "fat": self.fat,
            "protein": self.protein,
            "snf": self.snf,
            "other_snf": self.other_snf,
            "ts": self.ts,
            "water": self.water,
        }


def estimate_density(fat: float, protein: float, snf: float) -> float:
    """Estimate density (kg/L) from composition using additive specific volumes.

    1/rho = sum(w_i / rho_i). Accurate to ~0.3% for milk, skim and cream,
    which is adequate for planning. Supply measured densities where you have
    them via ``density`` in the config.
    """
    other = snf - protein
    water = 100.0 - fat - snf
    specific_volume = (
        fat / COMPONENT_DENSITY["fat"]
        + protein / COMPONENT_DENSITY["protein"]
        + other / COMPONENT_DENSITY["other_snf"]
        + water / COMPONENT_DENSITY["water"]
    ) / 100.0
    return 1.0 / specific_volume


def separate(feed: Composition, cream_fat: float, skim_fat: float):
    """Split a feed into cream and skim at the given fat %.

    Fat partitions to the cream; the serum (non-fat) phase has the same SNF
    composition in both outputs, so protein and other SNF split in proportion
    to the serum mass of each stream.

    Returns (cream_yield, cream_comp, skim_yield, skim_comp) where yields are
    kg output per kg feed (before any process loss).
    """
    if not skim_fat < feed.fat < cream_fat:
        raise ValueError(
            f"feed fat {feed.fat}% must lie between skim fat {skim_fat}% "
            f"and cream fat {cream_fat}%"
        )
    cream_yield = (feed.fat - skim_fat) / (cream_fat - skim_fat)
    serum_frac = 1.0 - feed.fat / 100.0
    snf_in_serum = feed.snf / serum_frac
    protein_in_serum = feed.protein / serum_frac

    def _phase(fat_pct: float) -> Composition:
        s = 1.0 - fat_pct / 100.0
        return Composition(fat=fat_pct, protein=protein_in_serum * s, snf=snf_in_serum * s)

    return cream_yield, _phase(cream_fat), 1.0 - cream_yield, _phase(skim_fat)
