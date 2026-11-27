"""CLI: python -m milk_balance examples/plant.yaml [--json out.json]"""
import argparse
import json
import sys

from . import MilkBalanceModel, format_report, load_config


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description="Optimise a milk mass balance.")
    ap.add_argument("config", help="plant config (.yaml or .json)")
    ap.add_argument("--json", help="also write full results to this JSON file")
    ap.add_argument("--currency", default="$")
    ap.add_argument("--solver-log", action="store_true")
    args = ap.parse_args(argv)

    res = MilkBalanceModel(load_config(args.config)).solve(msg=args.solver_log)
    print(format_report(res, currency=args.currency))
    if args.json:
        with open(args.json, "w") as fh:
            json.dump(res.to_dict(), fh, indent=2, default=str)
    return 0 if res.optimal else 1


if __name__ == "__main__":
    sys.exit(main())
