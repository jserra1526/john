"""Plain-text reporting of an optimisation result."""
from __future__ import annotations

from .model import Result


def _table(headers, rows, aligns=None) -> str:
    aligns = aligns or ["<"] + [">"] * (len(headers) - 1)
    widths = [max(len(str(h)), *(len(str(r[i])) for r in rows)) if rows else len(str(h))
              for i, h in enumerate(headers)]
    fmt = "  ".join(f"{{:{a}{w}}}" for a, w in zip(aligns, widths))
    lines = [fmt.format(*headers), "  ".join("-" * w for w in widths)]
    lines += [fmt.format(*r) for r in rows]
    return "\n".join(lines)


def format_report(res: Result, currency: str = "$") -> str:
    m = res.model
    out = [f"Status: {res.status}"]
    if not res.optimal:
        out.append("No optimal plan found - check supply vs. demand minimums and product specs.")
        return "\n".join(out)
    out.append(f"Gross margin: {currency}{res.objective:,.2f}\n")

    # Inputs
    rows = []
    for n, i in res.inputs.items():
        avail = i["available_kg"]
        util = f"{100 * i['kg'] / avail:.1f}%" if avail else "-"
        rows.append([n, i["kind"], f"{i['litres']:,.0f}", f"{i['kg']:,.0f}", util,
                     f"{currency}{i['cost']:,.2f}"])
    out += ["INPUTS", _table(["stream", "type", "litres", "kg", "used", "cost"], rows), ""]

    # Separators
    if res.feeds:
        rows = [[s, f, f"{q / m.streams[f].density:,.0f}", f"{q:,.0f}"]
                for (s, f), q in res.feeds.items()]
        out += ["SEPARATION", _table(["separator", "feed", "litres", "kg"], rows), ""]

    # Products
    rows = []
    for n, p in res.products.items():
        c = p["composition"]
        rows.append([n, f"{p['litres']:,.0f}", f"{p['kg']:,.0f}", f"{p['density']:.4f}",
                     f"{c['fat']:.3f}", f"{c['protein']:.3f}", f"{c['snf']:.3f}",
                     f"{c['ts']:.3f}", f"{currency}{p['revenue']:,.2f}"])
    out += ["PRODUCTS (composition % w/w)",
            _table(["product", "litres", "kg", "kg/L", "fat", "protein", "snf", "ts", "revenue"],
                   rows), ""]

    # Recipes
    out.append("RECIPES")
    for pn, p in res.products.items():
        if p["kg"] <= 0:
            continue
        rows = [[s, f"{q / m.streams[s].density:,.0f}", f"{q:,.0f}", f"{100 * q / p['kg']:.2f}%"]
                for (s, prod), q in res.flows.items() if prod == pn]
        out += [f"  {pn}", _indent(_table(["stream", "litres", "kg", "% of mass"], rows)), ""]

    # Component balance
    rows = [[c, f"{b['in_kg']:,.2f}", f"{b['out_kg']:,.2f}", f"{b['loss_kg']:,.2f}",
             f"{b['closure_kg']:.2e}"] for c, b in res.balance.items()]
    out += ["COMPONENT MASS BALANCE (kg)",
            _table(["component", "in", "products", "losses", "closure"], rows), ""]

    lit_in = sum(i["litres"] for i in res.inputs.values())
    lit_out = sum(p["litres"] for p in res.products.values())
    out.append(f"Volume: {lit_in:,.0f} L in -> {lit_out:,.0f} L out "
               f"({lit_out - lit_in:+,.0f} L; volume is not conserved when streams of "
               "different density are separated/blended - mass is).\n")

    # Shadow prices
    if res.duals:
        rows = [[k, f"{v:,.4f}"] for k, v in sorted(res.duals.items(), key=lambda kv: -abs(kv[1]))]
        out += ["BINDING CONSTRAINTS (shadow price, currency per unit of RHS: kg)",
                _table(["constraint", "shadow price"], rows[:20])]
    return "\n".join(out)


def _indent(s: str, n: int = 4) -> str:
    return "\n".join(" " * n + line for line in s.splitlines())
