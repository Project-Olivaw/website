"""Makes the small 3D files of the robots from their own CAD: website/src/content/projects/<robot>/model.parts

    ./build.sh            every robot in models.toml
    ./build.sh potro      one

Needs uv and the robots' repositories next to this one. The site itself needs neither: the results are committed.
"""
import importlib
import json
import re
import sys
import tomllib
from pathlib import Path

import numpy as np

from pack import edges, pack, weld
from read_step import read

HERE = Path(__file__).resolve().parent
SITE = HERE.parents[1]
ROBOTS = SITE.parent


def first(rules, name, default=None):
    """The value of the first [pattern, value] whose pattern starts the name."""
    return next((v for k, v in rules if re.match(k, name)), default)


BOUGHT = {"scr": "#9ea7b0", "ins": "#c99d3a", "brg": "#b7c0c8", "m2_": "#5d666f"}


def colours(repo):
    """The colour of a part, as the robot's assembly manual paints it. A robot without a manual yet gets its colours from
    `colour` in models.toml, and grey where that says nothing."""
    if not (repo / "docs/manual/tools/project.py").exists():
        return lambda name: BOUGHT.get(name[:3], "#7d868f")
    sys.path.insert(0, str(repo / "docs/manual/tools"))
    for m in ("project", "kit_colors"):
        sys.modules.pop(m, None)
    project, kit = importlib.import_module("project"), importlib.import_module("kit_colors")

    def of(name):
        finish = name.split("/")[-1].split(".")[0]
        if "/" in name and finish in kit.FINISHES:
            return kit.resolve(finish)
        for prefix, colour in project.COLORS:
            if name.startswith(prefix):
                return kit.resolve(colour)
        return BOUGHT.get(name[:3], "#7d868f")

    return of


def lighter(points, triangles, limit):
    import fast_simplification
    p, t = fast_simplification.simplify(points.astype(np.float32), triangles.astype(np.int32), target_count=limit)
    return p.astype(float), t.astype(int), np.zeros(len(t), int)


def build(name, spec):
    repo, parts = ROBOTS / spec["repo"], {}
    for step in spec["step"]:
        parts |= read(repo / step, spec.get("deflection", 0.3), spec.get("angle", 0.45))
    paint, bodies, out = colours(repo), ["body"], []
    for part, (points, triangles, owner) in parts.items():
        if any(re.match(k, part) for k in spec.get("drop", [])):
            continue
        points, triangles, owner = weld(points, triangles, owner)
        limit = first(spec.get("limit", []), part)
        if limit and len(triangles) > limit:
            points, triangles, owner = weld(*lighter(points, triangles, limit))
        middle = (points.min(0) + points.max(0)) / 2
        body = first(spec.get("body", []), part, "body")
        if callable(where := BODIES.get(name)):
            body = where(part, middle) or body
        if body not in bodies:
            bodies.append(body)
        out.append(dict(name=part, colour=first(spec.get("colour", []), part) or paint(part), body=bodies.index(body), explode=first(spec.get("explode", []), part, [0, 0, 0]),
                        points=points, triangles=triangles, owner=owner, edges=edges(points, triangles, owner)))
    if "explode" not in spec:
        low, high = np.min([p["points"].min(0) for p in out], 0), np.max([p["points"].max(0) for p in out], 0)
        for p in out:
            p["explode"] = [round(float(v), 1) for v in ((p["points"].min(0) + p["points"].max(0)) / 2 - (low + high) / 2) * 0.8]
    target = SITE / "src/content/projects" / spec.get("project", name) / "model.parts"
    target.parent.mkdir(parents=True, exist_ok=True)
    triangles, size = pack(out, bodies, target)
    print(f"{name}: {len(out)} parts, {triangles} triangles, {size / 1000:.0f} kB, bodies {len(bodies)}")


def potro_body(part, at):
    """Which moving member of the walker carries this part. x forward, y left; the front legs reach forward."""
    leg, axle = ("f" if at[0] > 0 else "r") + ("l" if at[1] > 0 else "r"), "axle_front" if at[0] > 0 else "axle_rear"
    for stem, member in (("bar_k", "k"), ("bar_j", "j"), ("bar_c", "c"), ("bar_f", "f"), ("upper_triangle", "upper"), ("lower_triangle", "lower"), ("foot_pad", "lower")):
        if part.startswith(stem):
            return f"{leg}_{member}"
    if part.startswith(("crank", "coupler", "tt_shaft")):
        return axle
    if part.startswith("chain_"):
        return "chain_left" if at[1] > 0 else "chain_right"
    return None


BODIES = {"potro": potro_body}

if __name__ == "__main__":
    specs = tomllib.loads((HERE / "models.toml").read_text())
    for robot in sys.argv[1:] or specs:
        build(robot, specs[robot])
