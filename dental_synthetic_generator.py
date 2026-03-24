"""
dental_synthetic_generator.py
══════════════════════════════════════════════════════════════════════════
Synthetic Dental Pathology Generator
Carves / extrudes STL jaw meshes to simulate:
  • Caries (dental decay)          — cavity indentations on crown surfaces
  • Bone Resorption                — gradual bone-level lowering around roots
  • Enamel Erosion                 — surface roughening on occlusal faces
  • Periapical Lesion              — apical bone rarefaction (coming soon)

Pipeline:
  clean_jaw.stl  →  add_pathology()  →  augment()  →  labelled_jaw.stl + label.json

Dependencies:
  pip install trimesh numpy scipy open3d scikit-learn

Author: DentaAI Synthetic Data Team
══════════════════════════════════════════════════════════════════════════
"""

from __future__ import annotations

import json
import logging
import random
from dataclasses import dataclass, field, asdict
from enum import Enum
from pathlib import Path
from typing import List, Optional, Tuple

import numpy as np
import trimesh
from scipy.spatial import cKDTree

# Optional — open3d used for richer normal estimation if available
try:
    import open3d as o3d
    HAS_O3D = True
except ImportError:
    HAS_O3D = False

logging.basicConfig(level=logging.INFO, format="%(levelname)s │ %(message)s")
log = logging.getLogger("DentaGen")


# ═══════════════════════════════════════════════════════════════════════════════
# 1. Enums & Config
# ═══════════════════════════════════════════════════════════════════════════════

class PathologyType(str, Enum):
    CARIES           = "caries"
    BONE_RESORPTION  = "bone_resorption"
    ENAMEL_EROSION   = "enamel_erosion"
    HEALTHY          = "healthy"


@dataclass
class PathologyParams:
    """Tunable hyper-parameters per pathology type."""

    # ── Caries ──────────────────────────────────────────────────────────────
    caries_depth:        float = 0.8     # mm of cavity depth
    caries_radius:       float = 1.5     # mm of cavity radius at surface
    caries_noise_std:    float = 0.15    # surface roughness inside cavity
    caries_count:        Tuple[int,int] = (1, 3)   # (min, max) lesions

    # ── Bone Resorption ─────────────────────────────────────────────────────
    resorption_height:   float = 2.5     # mm of bone-level drop
    resorption_taper:    float = 0.6     # 0=straight cut, 1=fully tapered
    resorption_noise:    float = 0.25    # crestal irregularity

    # ── Enamel Erosion ───────────────────────────────────────────────────────
    erosion_depth:       float = 0.3     # mm of surface recession
    erosion_wavelength:  float = 2.0     # mm of erosion wave pattern


@dataclass
class Annotation:
    """Ground-truth label attached to each synthetic lesion."""
    pathology:   str
    severity:    str           # "low" | "medium" | "high"
    center_xyz:  List[float]
    radius_mm:   float
    affected_vertices: List[int] = field(default_factory=list)


@dataclass
class SyntheticRecord:
    """Full record written alongside each generated STL."""
    source_file:   str
    output_file:   str
    pathologies:   List[Annotation] = field(default_factory=list)
    augmentation:  dict = field(default_factory=dict)


# ═══════════════════════════════════════════════════════════════════════════════
# 2. Core Mesh Utilities
# ═══════════════════════════════════════════════════════════════════════════════

def load_mesh(path: str | Path) -> trimesh.Trimesh:
    """Load and preprocess an STL jaw mesh."""
    path = Path(path)
    log.info(f"Loading mesh: {path}")
    mesh = trimesh.load(str(path), force="mesh")

    # Ensure watertight-ish mesh
    trimesh.repair.fix_normals(mesh)
    trimesh.repair.fix_winding(mesh)
    mesh.remove_duplicate_faces()
    mesh.remove_unreferenced_vertices()

    log.info(
        f"Mesh loaded │ vertices={len(mesh.vertices):,} "
        f"│ faces={len(mesh.faces):,} │ watertight={mesh.is_watertight}"
    )
    return mesh


def sample_lesion_center(
    mesh: trimesh.Trimesh,
    surface_region: str = "crown",   # "crown" | "root" | "crestal"
) -> Tuple[np.ndarray, np.ndarray]:
    """
    Pick a random vertex on the mesh and return (center_xyz, inward_normal).
    surface_region biases sampling toward anatomically correct zones.
    """
    verts = mesh.vertex_normals  # shape (N,3)
    yz    = mesh.vertices

    if surface_region == "crown":
        # Prefer vertices near the top (high Y in dental orientation)
        y_threshold = np.percentile(yz[:, 1], 70)
        mask = yz[:, 1] >= y_threshold
    elif surface_region == "root":
        y_threshold = np.percentile(yz[:, 1], 30)
        mask = yz[:, 1] <= y_threshold
    else:  # crestal — mid-height
        lo = np.percentile(yz[:, 1], 35)
        hi = np.percentile(yz[:, 1], 60)
        mask = (yz[:, 1] >= lo) & (yz[:, 1] <= hi)

    candidate_ids = np.where(mask)[0]
    if len(candidate_ids) == 0:
        candidate_ids = np.arange(len(mesh.vertices))

    idx    = int(np.random.choice(candidate_ids))
    center = mesh.vertices[idx].copy()
    normal = mesh.vertex_normals[idx].copy()  # points outward

    return center, normal


def find_nearby_vertices(
    mesh: trimesh.Trimesh,
    center: np.ndarray,
    radius: float,
) -> np.ndarray:
    """Return indices of all vertices within `radius` mm of `center`."""
    tree    = cKDTree(mesh.vertices)
    indices = tree.query_ball_point(center, radius)
    return np.array(indices, dtype=int)


def gaussian_falloff(distances: np.ndarray, radius: float) -> np.ndarray:
    """Smooth Gaussian weight that is 1.0 at center, ~0 at edge."""
    sigma = radius / 2.5
    return np.exp(-(distances ** 2) / (2 * sigma ** 2))


# ═══════════════════════════════════════════════════════════════════════════════
# 3. Pathology Carvers
# ═══════════════════════════════════════════════════════════════════════════════

def carve_caries(
    mesh: trimesh.Trimesh,
    params: PathologyParams,
    rng: np.random.Generator,
) -> List[Annotation]:
    """
    Simulate dental caries by indenting crown vertices inward along their
    surface normals with Gaussian falloff and stochastic roughness.
    """
    annotations = []
    n_lesions = int(rng.integers(*params.caries_count))

    for _ in range(n_lesions):
        center, outward_normal = sample_lesion_center(mesh, "crown")
        inward = -outward_normal  # direction of carving

        radius    = params.caries_radius * rng.uniform(0.8, 1.3)
        depth     = params.caries_depth  * rng.uniform(0.7, 1.4)
        nearby    = find_nearby_vertices(mesh, center, radius)

        if len(nearby) < 5:
            continue

        distances = np.linalg.norm(mesh.vertices[nearby] - center, axis=1)
        weights   = gaussian_falloff(distances, radius)

        # Carve: displace inward scaled by weight
        for local_i, global_i in enumerate(nearby):
            w = weights[local_i]
            noise = rng.normal(0, params.caries_noise_std, size=3)
            displacement = inward * depth * w + noise * w
            mesh.vertices[global_i] += displacement

        severity = (
            "high"   if depth > 1.0 else
            "medium" if depth > 0.5 else
            "low"
        )
        annotations.append(Annotation(
            pathology="caries",
            severity=severity,
            center_xyz=center.tolist(),
            radius_mm=float(radius),
            affected_vertices=nearby.tolist(),
        ))
        log.info(f"  ↳ Caries carved │ depth={depth:.2f} mm │ vertices={len(nearby)}")

    return annotations


def carve_bone_resorption(
    mesh: trimesh.Trimesh,
    params: PathologyParams,
    rng: np.random.Generator,
) -> List[Annotation]:
    """
    Simulate horizontal / vertical bone resorption by lowering mid-height
    vertices (the crestal bone region), tapering toward the root.
    """
    annotations = []
    yz = mesh.vertices

    lo = np.percentile(yz[:, 1], 30)
    hi = np.percentile(yz[:, 1], 60)
    crestal_mask = (yz[:, 1] >= lo) & (yz[:, 1] <= hi)
    crestal_ids  = np.where(crestal_mask)[0]

    if len(crestal_ids) < 10:
        log.warning("Not enough crestal vertices for bone resorption.")
        return annotations

    center = mesh.vertices[crestal_ids].mean(axis=0)

    for idx in crestal_ids:
        v   = mesh.vertices[idx]
        rel = (v[1] - lo) / (hi - lo)             # 0=low crestal, 1=high crestal
        drop = params.resorption_height * (1.0 - rel * params.resorption_taper)
        noise = rng.normal(0, params.resorption_noise)
        mesh.vertices[idx][1] -= (drop + noise)   # lower along Y (bone axis)

    annotations.append(Annotation(
        pathology="bone_resorption",
        severity="medium" if params.resorption_height < 2.0 else "high",
        center_xyz=center.tolist(),
        radius_mm=float(np.ptp(mesh.vertices[crestal_ids], axis=0).max() / 2),
        affected_vertices=crestal_ids.tolist(),
    ))
    log.info(
        f"  ↳ Bone resorption │ drop={params.resorption_height:.2f} mm "
        f"│ vertices={len(crestal_ids)}"
    )
    return annotations


def erode_enamel(
    mesh: trimesh.Trimesh,
    params: PathologyParams,
    rng: np.random.Generator,
) -> List[Annotation]:
    """
    Simulate enamel erosion via Perlin-like wave displacement on occlusal
    (top) faces — producing the characteristic 'cupping' appearance.
    """
    annotations = []
    yz = mesh.vertices

    top_threshold = np.percentile(yz[:, 1], 80)
    top_ids = np.where(yz[:, 1] >= top_threshold)[0]

    if len(top_ids) < 5:
        return annotations

    center = mesh.vertices[top_ids].mean(axis=0)

    for idx in top_ids:
        v       = mesh.vertices[idx]
        phase_x = v[0] / params.erosion_wavelength
        phase_z = v[2] / params.erosion_wavelength
        wave    = (np.sin(phase_x * np.pi) * np.cos(phase_z * np.pi)) * 0.5 + 0.5
        mesh.vertices[idx][1] -= params.erosion_depth * wave

    annotations.append(Annotation(
        pathology="enamel_erosion",
        severity="low",
        center_xyz=center.tolist(),
        radius_mm=3.0,
        affected_vertices=top_ids.tolist(),
    ))
    log.info(f"  ↳ Enamel erosion │ depth={params.erosion_depth:.2f} mm │ vertices={len(top_ids)}")
    return annotations


# ═══════════════════════════════════════════════════════════════════════════════
# 4. Augmentation
# ═══════════════════════════════════════════════════════════════════════════════

def augment_mesh(
    mesh: trimesh.Trimesh,
    rng: np.random.Generator,
) -> dict:
    """
    Apply random rigid + surface augmentations to improve model generalisation.
    Returns a dict of applied transforms for logging.
    """
    applied = {}

    # Random rotation
    angle_deg = rng.uniform(-15, 15)
    axis      = rng.choice(["x", "y", "z"])
    rot_mat   = trimesh.transformations.rotation_matrix(
        np.radians(angle_deg),
        {"x": [1,0,0], "y": [0,1,0], "z": [0,0,1]}[axis],
    )
    mesh.apply_transform(rot_mat)
    applied["rotation_deg"] = round(float(angle_deg), 2)
    applied["rotation_axis"] = axis

    # Random uniform scale ±5 %
    scale = rng.uniform(0.95, 1.05)
    mesh.apply_scale(scale)
    applied["scale"] = round(float(scale), 4)

    # Micro surface noise (simulate scan artefacts)
    noise_std = rng.uniform(0.01, 0.05)
    mesh.vertices += rng.normal(0, noise_std, mesh.vertices.shape)
    applied["surface_noise_std"] = round(float(noise_std), 4)

    log.info(f"  ↳ Augmented │ {applied}")
    return applied


# ═══════════════════════════════════════════════════════════════════════════════
# 5. Main Pipeline
# ═══════════════════════════════════════════════════════════════════════════════

def generate_sample(
    source_path:      str | Path,
    output_dir:       str | Path,
    pathology_types:  Optional[List[PathologyType]] = None,
    params:           Optional[PathologyParams]      = None,
    apply_augment:    bool = True,
    seed:             Optional[int] = None,
) -> SyntheticRecord:
    """
    Full pipeline: load → pathology → augment → save.

    Args:
        source_path:     Path to the clean reference jaw STL.
        output_dir:      Directory to write the synthetic STL + JSON label.
        pathology_types: Which pathologies to apply. Defaults to all.
        params:          PathologyParams config. Uses defaults if None.
        apply_augment:   Whether to apply geometric augmentations.
        seed:            RNG seed for reproducibility.

    Returns:
        SyntheticRecord with all annotation metadata.
    """
    source_path = Path(source_path)
    output_dir  = Path(output_dir)
    output_dir.mkdir(parents=True, exist_ok=True)

    rng    = np.random.default_rng(seed)
    params = params or PathologyParams()

    if pathology_types is None:
        pathology_types = [
            PathologyType.CARIES,
            PathologyType.BONE_RESORPTION,
            PathologyType.ENAMEL_EROSION,
        ]

    # ── 1. Load ───────────────────────────────────────────────────────────────
    mesh = load_mesh(source_path)

    all_annotations: List[Annotation] = []

    # ── 2. Apply pathologies ─────────────────────────────────────────────────
    for ptype in pathology_types:
        log.info(f"Applying pathology: {ptype.value}")
        if ptype == PathologyType.CARIES:
            all_annotations += carve_caries(mesh, params, rng)
        elif ptype == PathologyType.BONE_RESORPTION:
            all_annotations += carve_bone_resorption(mesh, params, rng)
        elif ptype == PathologyType.ENAMEL_EROSION:
            all_annotations += erode_enamel(mesh, params, rng)
        elif ptype == PathologyType.HEALTHY:
            log.info("  ↳ No pathology — healthy sample.")

    # ── 3. Augment ────────────────────────────────────────────────────────────
    aug_info = {}
    if apply_augment:
        aug_info = augment_mesh(mesh, rng)

    # ── 4. Recompute normals ──────────────────────────────────────────────────
    mesh.vertex_normals   # triggers recompute

    # ── 5. Save STL ───────────────────────────────────────────────────────────
    stem      = source_path.stem
    suffix    = "_".join(p.value for p in pathology_types)
    out_stl   = output_dir / f"{stem}_{suffix}_{seed or 'rnd'}.stl"
    mesh.export(str(out_stl))
    log.info(f"Saved STL: {out_stl}")

    # ── 6. Save label JSON ────────────────────────────────────────────────────
    record = SyntheticRecord(
        source_file  = str(source_path),
        output_file  = str(out_stl),
        pathologies  = all_annotations,
        augmentation = aug_info,
    )
    out_json = out_stl.with_suffix(".json")
    with open(out_json, "w") as f:
        # Convert dataclasses to dicts
        raw = asdict(record)
        json.dump(raw, f, indent=2)
    log.info(f"Saved label: {out_json}\n")

    return record


def generate_dataset(
    source_path:  str | Path,
    output_dir:   str | Path,
    n_samples:    int = 100,
    healthy_ratio: float = 0.2,
    params:       Optional[PathologyParams] = None,
) -> None:
    """
    Generate an entire synthetic dataset with class balance control.

    Args:
        source_path:   Clean reference STL.
        output_dir:    Root output directory.
        n_samples:     Total samples to generate.
        healthy_ratio: Fraction of healthy (non-pathological) samples.
        params:        Shared PathologyParams config.
    """
    log.info(f"═══ Dataset Generation: {n_samples} samples ═══")
    pathology_combos = [
        [PathologyType.CARIES],
        [PathologyType.BONE_RESORPTION],
        [PathologyType.ENAMEL_EROSION],
        [PathologyType.CARIES, PathologyType.BONE_RESORPTION],
        [PathologyType.CARIES, PathologyType.ENAMEL_EROSION],
    ]

    n_healthy = int(n_samples * healthy_ratio)
    n_sick    = n_samples - n_healthy

    for i in range(n_healthy):
        generate_sample(
            source_path     = source_path,
            output_dir      = Path(output_dir) / "healthy",
            pathology_types = [PathologyType.HEALTHY],
            params          = params,
            seed            = i,
        )

    for i in range(n_sick):
        combo = pathology_combos[i % len(pathology_combos)]
        generate_sample(
            source_path     = source_path,
            output_dir      = Path(output_dir) / "pathological",
            pathology_types = combo,
            params          = params,
            seed            = 1000 + i,
        )

    log.info(f"═══ Done. {n_samples} samples written to {output_dir} ═══")


# ═══════════════════════════════════════════════════════════════════════════════
# 6. CLI Entry Point
# ═══════════════════════════════════════════════════════════════════════════════

if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser(description="DentaAI Synthetic Pathology Generator")
    parser.add_argument("--source",    required=True,          help="Path to clean jaw STL")
    parser.add_argument("--output",    default="./synthetic",  help="Output directory")
    parser.add_argument("--n",         type=int, default=50,   help="Number of samples")
    parser.add_argument("--seed",      type=int, default=None, help="RNG seed")
    parser.add_argument(
        "--pathology",
        nargs="+",
        choices=[p.value for p in PathologyType],
        default=None,
        help="Specific pathologies (default: all). E.g. --pathology caries bone_resorption",
    )
    parser.add_argument("--no-augment", action="store_true", help="Skip augmentation")
    args = parser.parse_args()

    ptypes = [PathologyType(p) for p in args.pathology] if args.pathology else None

    if args.n == 1:
        generate_sample(
            source_path     = args.source,
            output_dir      = args.output,
            pathology_types = ptypes,
            apply_augment   = not args.no_augment,
            seed            = args.seed,
        )
    else:
        generate_dataset(
            source_path = args.source,
            output_dir  = args.output,
            n_samples   = args.n,
        )
