"""Reads a STEP assembly into one coarse triangle mesh per named part, in assembled position (OpenCascade).

Coarse on purpose: flat faces cost two triangles whatever the tolerance, so a loose tolerance on round
ones gives a small file without a decimation step that would round off the facets.
"""
import numpy as np
from OCP.BRep import BRep_Tool
from OCP.BRepAdaptor import BRepAdaptor_Surface
from OCP.BRepMesh import BRepMesh_IncrementalMesh
from OCP.collections import Sequence_TDF_Label
from OCP.GeomAbs import GeomAbs_Plane
from OCP.IFSelect import IFSelect_RetDone
from OCP.STEPCAFControl import STEPCAFControl_Reader
from OCP.TCollection import TCollection_ExtendedString
from OCP.TDataStd import TDataStd_Name
from OCP.TDF import TDF_Label
from OCP.TDocStd import TDocStd_Document
from OCP.TopAbs import TopAbs_FACE, TopAbs_REVERSED
from OCP.TopExp import TopExp_Explorer
from OCP.TopLoc import TopLoc_Location
from OCP.TopoDS import TopoDS
from OCP.XCAFDoc import XCAFDoc_DocumentTool


def _name(label):
    n = TDataStd_Name()
    return n.Get().ToExtString() if label.FindAttribute(TDataStd_Name.GetID_s(), n) else ""


def _faces(shape, deflection, angle):
    """Points, triangles, and for each triangle the number of its CAD face: positive when flat, negative when round."""
    BRepMesh_IncrementalMesh(shape, deflection, False, angle, True)
    points, triangles, owner, number = [], [], [], 0
    faces = TopExp_Explorer(shape, TopAbs_FACE)
    while faces.More():
        face, at = TopoDS.Face(faces.Current()), TopLoc_Location()
        t, number = BRep_Tool.Triangulation_s(face, at), number + 1
        if t is not None:
            move, back, first = at.Transformation(), face.Orientation() == TopAbs_REVERSED, len(points) - 1
            for i in range(1, t.NbNodes() + 1):
                p = t.Node(i).Transformed(move)
                points.append((p.X(), p.Y(), p.Z()))
            for i in range(1, t.NbTriangles() + 1):
                a, b, c = t.Triangle(i).Get()
                triangles.append((first + a, first + c, first + b) if back else (first + a, first + b, first + c))
            owner += [number if BRepAdaptor_Surface(face).GetType() == GeomAbs_Plane else -number] * t.NbTriangles()
        faces.Next()
    return np.array(points, float).reshape(-1, 3), np.array(triangles, int).reshape(-1, 3), np.array(owner, int)


def read(path, deflection=0.3, angle=0.45):
    """{part name: (points, triangles, face of each triangle)}, millimetres. Sub-parts of a bought component are named parent/child."""
    doc = TDocStd_Document(TCollection_ExtendedString("x"))
    reader = STEPCAFControl_Reader()
    reader.SetNameMode(True)
    if reader.ReadFile(str(path)) != IFSelect_RetDone:
        raise SystemExit(f"cannot read {path}")
    reader.Transfer(doc)
    tool, out = XCAFDoc_DocumentTool.ShapeTool_s(doc.Main()), {}

    def definition(label, at, path_):
        if tool.IsAssembly_s(label):
            children = Sequence_TDF_Label()
            tool.GetComponents_s(label, children)
            for i in range(1, children.Length() + 1):
                occurrence(children.Value(i), at, path_)
            return
        points, triangles, owner = _faces(tool.GetShape_s(label).Moved(at), deflection, angle)
        if len(triangles):
            name, n = "/".join(path_[1:]).replace(":", "_") or path_[0], 2
            while name in out:
                name, n = f"{name.split('~')[0]}~{n}", n + 1
            out[name] = (points, triangles, owner)

    def occurrence(label, at, path_):
        if not tool.IsReference_s(label):
            return definition(label, at, path_ + [_name(label)])
        target = TDF_Label()
        tool.GetReferredShape_s(label, target)
        own = _name(label)
        if (not own or own.isdigit()) and _name(target):
            own = _name(target)
        definition(target, at.Multiplied(tool.GetLocation_s(label)), path_ + [own])

    roots = Sequence_TDF_Label()
    tool.GetFreeShapes(roots)
    for i in range(1, roots.Length() + 1):
        occurrence(roots.Value(i), TopLoc_Location(), [])
    return out
