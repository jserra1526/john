import os

import pytest

from milk_balance import Composition, MilkBalanceModel, estimate_density, load_config, separate

EXAMPLE = os.path.join(os.path.dirname(__file__), "..", "examples", "plant.yaml")


def test_density_in_realistic_range():
    assert 1.026 < estimate_density(4.0, 3.3, 8.8) < 1.034  # whole milk
    assert 1.030 < estimate_density(0.05, 3.5, 9.1) < 1.040  # skim
    assert 0.98 < estimate_density(40.0, 2.0, 5.3) < 1.00  # cream


def test_composition_validation():
    with pytest.raises(ValueError):
        Composition(fat=4, protein=9, snf=8.5)  # protein > snf
    c = Composition(fat=4, protein=3.3, snf=8.8)
    assert c.ts == pytest.approx(12.8)
    assert c.other_snf == pytest.approx(5.5)
    assert c.water == pytest.approx(87.2)


def test_separation_conserves_every_component():
    feed = Composition(fat=4.2, protein=3.4, snf=8.9)
    cy, cream, sy, skim = separate(feed, 40.0, 0.05)
    assert cy + sy == pytest.approx(1.0)
    for comp in ("fat", "protein", "other_snf", "snf", "water"):
        assert cy * cream.get(comp) + sy * skim.get(comp) == pytest.approx(feed.get(comp))
    # serum phase has identical SNF composition in both outputs
    assert cream.snf / (100 - cream.fat) == pytest.approx(skim.snf / (100 - skim.fat))


def test_example_plan_balances_and_meets_specs():
    model = MilkBalanceModel(load_config(EXAMPLE))
    res = model.solve()
    assert res.optimal
    for comp, b in res.balance.items():
        assert abs(b["closure_kg"]) < 0.01, comp
    for name, p in res.products.items():
        spec = model.products[name]
        lit = p["litres"]
        if spec.min_kg:
            assert lit >= spec.min_kg / spec.density - 1e-3
        for comp, (lo, hi) in spec.spec.items():
            val = p["composition"][comp]
            if lo is not None:
                assert val >= lo - 1e-6, (name, comp)
            if hi is not None:
                assert val <= hi + 1e-6, (name, comp)


def _simple(min_litres, protein_min=3.0):
    return {
        "sources": [{"name": "raw", "available_litres": 10000, "cost_per_litre": 0.5,
                     "composition": {"fat": 4.0, "protein": 3.3, "snf": 8.8}}],
        "separators": [{"name": "sep", "feeds": ["raw"], "cream_fat": 40, "skim_fat": 0.05}],
        "products": [
            {"name": "std_milk", "price_per_litre": 1.0, "min_litres": min_litres,
             "spec": {"fat": 3.0, "protein": {"min": protein_min}}},
            {"name": "cream", "price_per_kg": 2.5, "spec": {"fat": {"min": 40}},
             "streams": ["sep.cream"]},
            {"name": "skim_out", "price_per_kg": 0.1, "streams": ["sep.skim"]},
        ],
    }


def test_standardisation_hits_target_fat_exactly():
    res = MilkBalanceModel(_simple(1000)).solve()
    assert res.optimal
    assert res.products["std_milk"]["composition"]["fat"] == pytest.approx(3.0, abs=1e-6)
    # all fat accounted for: 4% * raw kg in
    assert res.balance["fat"]["in_kg"] == pytest.approx(res.balance["fat"]["out_kg"], abs=1e-3)


def test_infeasible_when_demand_exceeds_supply():
    res = MilkBalanceModel(_simple(20000)).solve()
    assert not res.optimal


def test_infeasible_when_protein_spec_unreachable():
    res = MilkBalanceModel(_simple(1000, protein_min=5.0)).solve()
    assert not res.optimal
