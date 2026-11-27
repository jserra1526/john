"""Milk mass balance optimisation: litres in, fat / protein / SNF balanced."""
from .composition import Composition, estimate_density, separate
from .model import MilkBalanceModel, Result
from .report import format_report

__all__ = ["Composition", "estimate_density", "separate", "MilkBalanceModel", "Result",
           "format_report", "load_config"]


def load_config(path: str) -> dict:
    """Load a YAML or JSON plant configuration."""
    import json

    with open(path) as fh:
        text = fh.read()
    if path.endswith(".json"):
        return json.loads(text)
    import yaml

    return yaml.safe_load(text)
