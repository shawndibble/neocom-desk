import io
import json
import struct
import sys
from pathlib import Path

import numpy as np
import texture2ddecoder as decoder
from PIL import Image

LIMIT = 2048
DXGI = {71: "bc1", 72: "bc1", 74: "bc2", 75: "bc2", 77: "bc3", 78: "bc3", 80: "bc4", 81: "bc4", 83: "bc5", 84: "bc5", 98: "bc7", 99: "bc7"}
FOURCC = {b"DXT1": "bc1", b"DXT3": "bc2", b"DXT5": "bc3", b"ATI1": "bc4", b"BC4U": "bc4", b"ATI2": "bc5", b"BC5U": "bc5"}
DECODE = {"bc1": decoder.decode_bc1, "bc3": decoder.decode_bc3, "bc4": decoder.decode_bc4, "bc5": decoder.decode_bc5, "bc7": decoder.decode_bc7}


def header(data):
    return struct.unpack_from("<II", data, 12)


PNG = b"\x89PNG"


def decode(data):
    if data[:4] == PNG:
        rgba = np.asarray(Image.open(io.BytesIO(data)).convert("RGBA"))
        return "png", np.ascontiguousarray(rgba[:, :, [2, 1, 0, 3]])
    height, width = header(data)
    fourcc = data[84:88]
    if fourcc == b"DX10":
        kind, offset = DXGI[struct.unpack_from("<I", data, 128)[0]], 148
    else:
        kind, offset = FOURCC[fourcc], 128
    pixels = DECODE[kind](data[offset:], width, height)
    return kind, np.frombuffer(pixels, dtype=np.uint8).reshape(height, width, 4)


def resized(plane, size):
    return np.asarray(Image.fromarray(plane).resize(size, Image.LANCZOS))


def channel(path, default, size):
    if path is None:
        return np.full((size[1], size[0]), default, dtype=np.uint8)
    _, bgra = decode(Path(path).read_bytes())
    return resized(bgra[:, :, 2], size)


BEVEL_BLUR = 0.8
BEVEL_GAIN = 2.0


def softened(plane):
    reach = int(np.ceil(BEVEL_BLUR * 3))
    taps = np.exp(-np.arange(-reach, reach + 1) ** 2 / (2 * BEVEL_BLUR**2))
    taps /= taps.sum()
    tilt = plane.astype(np.float32) - 128
    for axis in (0, 1):
        padded = np.pad(tilt, [(reach, reach) if a == axis else (0, 0) for a in (0, 1)], mode="edge")
        tilt = sum(w * np.take(padded, np.arange(i, i + tilt.shape[axis]), axis=axis) for i, w in enumerate(taps))
    return np.clip(128 + tilt * BEVEL_GAIN, 0, 255).astype(np.uint8)


def normal(path, size):
    kind, bgra = decode(Path(path).read_bytes())
    if kind != "bc5":
        return None
    flat = np.dstack([softened(bgra[:, :, 2]), softened(bgra[:, :, 1]), np.full(bgra.shape[:2], 128, dtype=np.uint8)])
    return np.asarray(Image.fromarray(flat, "RGB").resize(size, Image.LANCZOS))


def sizeof(path):
    data = Path(path).read_bytes()
    height, width = decode(data)[1].shape[:2] if data[:4] == PNG else header(data)
    scale = min(1, LIMIT / max(width, height))
    return (max(1, round(width * scale)), max(1, round(height * scale)))


CELL = 256
MID_GREY = 128


def albedo(path, size):
    return colour(path, size) if path else np.full((size[1], size[0], 3), MID_GREY, dtype=np.uint8)


def colour(path, size):
    kind, bgra = decode(Path(path).read_bytes())
    rgb = np.dstack([bgra[:, :, 2]] * 3) if kind == "bc4" else bgra[:, :, [2, 1, 0]]
    return np.asarray(Image.fromarray(rgb, "RGB").resize(size, Image.LANCZOS))


PLAIN_FRESNEL = 56


def decal_cell(item, size):
    paint = np.dstack([colour(item["albedo"], size), red_plane(item["mask"], size)])
    shine = colour(item["fresnel"], size) if item.get("fresnel") else np.full((size[1], size[0], 3), PLAIN_FRESNEL, dtype=np.uint8)
    return np.hstack([paint, np.dstack([shine, np.full((size[1], size[0]), 255, dtype=np.uint8)])])


def red_plane(path, size):
    _, bgra = decode(Path(path).read_bytes())
    return resized(bgra[:, :, 2], size)


def decals(manifest_path, out_dir):
    manifest = json.loads(Path(manifest_path).read_text())
    out = Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)
    for entry in manifest:
        try:
            size = (CELL, CELL)
            cells = [decal_cell(item, size) for item in entry["items"]]
            Image.fromarray(np.vstack(cells), "RGBA").save(
                out / f"{entry['name']}.webp", "WEBP", lossless=True, quality=80, method=4, exact=True
            )
        except Exception as error:
            print(f"decals {entry['name']}: {error}", file=sys.stderr, flush=True)
            continue
        print(entry["name"], flush=True)


def planes(manifest_path, out_dir, kind):
    manifest = json.loads(Path(manifest_path).read_text())
    out = Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)
    for entry in manifest:
        try:
            layer = colour(entry["file"], sizeof(entry["file"]))
            Image.fromarray(layer, "RGB").save(out / f"{entry['name']}.webp", "WEBP", lossless=True, quality=80, method=4)
        except Exception as error:
            print(f"{kind} {entry['name']}: {error}", file=sys.stderr, flush=True)
            continue
        print(entry["name"], flush=True)


def main(manifest_path, out_dir):
    manifest = json.loads(Path(manifest_path).read_text())
    out = Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)
    for entry in manifest:
        first = next((entry[key] for key in ("albedo", "material", "roughness", "glow", "paint", "dirt", "normal") if entry.get(key)), None)
        if first is None:
            continue
        size = sizeof(first)
        paint = np.dstack([albedo(entry["albedo"], size), channel(entry["material"], 0, size)])
        Image.fromarray(paint, "RGBA").save(out / f"{entry['name']}.webp", "WEBP", quality=82, method=6, exact=True)
        surface = np.dstack([
            channel(entry["roughness"], 200, size),
            channel(entry["paint"], 0, size),
            channel(entry["dirt"], 0, size),
            channel(entry["glow"], 0, size),
        ])
        Image.fromarray(surface, "RGBA").save(out / f"{entry['name']}.s.webp", "WEBP", lossless=True, quality=80, method=4, exact=True)
        flat = normal(entry["normal"], size) if entry.get("normal") else None
        if flat is not None:
            Image.fromarray(flat, "RGB").save(out / f"{entry['name']}.n.webp", "WEBP", lossless=True, quality=80, method=4)
        print(entry["name"], flush=True)


def occlusion(manifest_path, out_dir):
    manifest = json.loads(Path(manifest_path).read_text())
    out = Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)
    for entry in manifest:
        try:
            rows = np.frombuffer(Path(entry["file"]).read_bytes(), dtype=np.uint8).reshape(entry["high"], entry["wide"])
            Image.fromarray(np.dstack([rows] * 3), "RGB").save(out / f"{entry['name']}.webp", "WEBP", lossless=True, quality=80, method=4)
        except Exception as error:
            print(f"occlusion {entry['name']}: {error}", file=sys.stderr, flush=True)
            continue
        print(entry["name"], flush=True)


HULL_NORMAL_LIMIT = 512
BC5_FOURCC = {b"ATI2", b"BC5U"}
BC5_DXGI = {83, 84}
FLAT_NORMAL = np.array([[[127, 127, 255]]], dtype=np.uint8)


def hull_normal(data):
    height, width = header(data)
    fourcc = data[84:88]
    if fourcc == b"DX10" and struct.unpack_from("<I", data, 128)[0] in BC5_DXGI:
        offset = 148
    elif fourcc in BC5_FOURCC:
        offset = 128
    else:
        return FLAT_NORMAL
    levels = struct.unpack_from("<I", data, 28)[0]
    while max(width, height) > HULL_NORMAL_LIMIT and levels > 1:
        offset += width * height
        width, height, levels = width // 2, height // 2, levels - 1
    bgra = np.frombuffer(decoder.decode_bc5(data[offset:offset + width * height], width, height), dtype=np.uint8).reshape(height, width, 4)
    return np.ascontiguousarray(np.dstack([bgra[:, :, 2], bgra[:, :, 1], np.full((height, width), 255, dtype=np.uint8)]))


def hull_normals(manifest_path, out_dir):
    manifest = json.loads(Path(manifest_path).read_text())
    out = Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)
    for entry in manifest:
        try:
            rgb = hull_normal(Path(entry["file"]).read_bytes())
            Image.fromarray(rgb, "RGB").save(out / f"{entry['name']}.webp", "WEBP", quality=75, method=6)
        except Exception as error:
            print(f"hull normal map {entry['name']}: {error}", file=sys.stderr, flush=True)
            continue
        print(entry["name"], flush=True)


main(sys.argv[1], sys.argv[2])
if len(sys.argv) > 4:
    decals(sys.argv[3], sys.argv[4])
if len(sys.argv) > 6:
    planes(sys.argv[5], sys.argv[6], "plane")
if len(sys.argv) > 8:
    planes(sys.argv[7], sys.argv[8], "effect texture")
if len(sys.argv) > 10:
    occlusion(sys.argv[9], sys.argv[10])
if len(sys.argv) > 12:
    hull_normals(sys.argv[11], sys.argv[12])
