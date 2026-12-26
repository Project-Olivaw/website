"""Packs named, coloured parts into one small file for `src/lib/stage` (read there by `load.ts`).

Layout, before gzip: "OLV1", the header's length (u32), the header (JSON), then the streams it lists. Positions are 16 bit steps
over the model's box, written as differences and split into low and high bytes, because that is what gzip likes.
Each triangle carries three bits that say which of its edges are real edges of the part: they are drawn as lines and never smoothed.
"""
import gzip
import json

import numpy as np

FLAT_FLAT, FLAT_ROUND, ROUND_ROUND, UNKNOWN = 3.0, 15.0, 32.0, 30.0      # degrees above which two faces meet in an edge


def weld(points, triangles, owner):
    keys, index = np.unique(np.round(points, 3), axis=0, return_inverse=True)
    t = index.reshape(-1)[triangles]
    keep = (t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])
    return keys, t[keep], owner[keep]


def edges(points, triangles, owner):
    """Bit i of a triangle: the edge from corner i to corner i + 1 is an edge of the part."""
    a, b, c = (points[triangles[:, i]] for i in range(3))
    n = np.cross(b - a, c - a)
    n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
    sides, bits = {}, np.zeros(len(triangles), np.uint8)
    for t, corners in enumerate(triangles):
        for i in range(3):
            u, v = int(corners[i]), int(corners[(i + 1) % 3])
            sides.setdefault((min(u, v), max(u, v)), []).append((t, i))
    for group in sides.values():
        if len(group) == 2:
            (s, _), (t, _) = group
            same = owner[s] == owner[t] and owner[s] != 0
            flats = int(owner[s] > 0) + int(owner[t] > 0)
            limit = UNKNOWN if owner[s] == 0 else (ROUND_ROUND, FLAT_ROUND, FLAT_FLAT)[flats]
            if same or np.degrees(np.arccos(np.clip(n[s] @ n[t], -1, 1))) < limit:
                continue
        for t, i in group:
            bits[t] |= 1 << i
    return bits


def _zigzag(values):
    v = np.asarray(values, np.int64)
    return ((v << 1) ^ (v >> 63)).astype(np.uint32)


def _planes(values, bytes_):
    return b"".join(((values >> (8 * k)) & 255).astype(np.uint8).tobytes() for k in range(bytes_))


def pack(parts, bodies, path):
    """`parts`: dicts with name, colour, body, explode, points, triangles, owner. Returns (triangles, bytes)."""
    low = np.min([p["points"].min(0) for p in parts], 0)
    high = np.max([p["points"].max(0) for p in parts], 0)
    step = float(max(high - low)) / 65535
    colours, head, places, corners, lines = [], [], [], [], []
    first_point = first_triangle = 0
    for p in parts:
        q = np.round((p["points"] - low) / step).astype(np.int64)
        order, triangles = {}, p["triangles"]
        for v in triangles.reshape(-1):
            order.setdefault(int(v), len(order))
        q, t = q[list(order)], np.vectorize(order.get)(triangles).astype(np.int64)
        if p["colour"] not in colours:
            colours.append(p["colour"])
        places.append(q)
        corners.append(t)
        lines.append(p["edges"])
        middle = (p["points"].min(0) + p["points"].max(0)) / 2
        head.append({"n": p["name"], "c": colours.index(p["colour"]), "b": p["body"], "v": [first_point, len(q)], "t": [first_triangle, len(t)],
                     "m": [round(float(x), 1) for x in middle], "e": [round(float(x), 1) for x in p["explode"]]})
        first_point, first_triangle = first_point + len(q), first_triangle + len(t)
    moves = np.concatenate([np.diff(q, axis=0, prepend=np.zeros((1, 3), np.int64)) for q in places]).T.reshape(-1)
    # Corners are numbered in the order of their first use, so "how far below the highest so far" is a small number.
    back = []
    for t in corners:
        flat, top = t.reshape(-1), 0
        for v in flat:
            back.append(top - v)
            top = max(top, int(v) + 1)
    back = np.array(back, np.uint32)
    header = json.dumps({"points": first_point, "triangles": first_triangle, "low": [round(float(x), 4) for x in low], "high": [round(float(x), 4) for x in high],
                         "step": step, "colours": colours, "bodies": bodies, "parts": head}, separators=(",", ":")).encode()
    header += b" " * (-len(header) % 4)
    raw = b"OLV1" + np.uint32(len(header)).tobytes() + header + _planes(_zigzag(moves), 3) + _planes(back, 2) + np.concatenate(lines).tobytes()
    data = gzip.compress(raw, 9, mtime=0)
    path.write_bytes(data)
    return first_triangle, len(data)
