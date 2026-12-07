import json
import struct
import sys
from pathlib import Path

import numpy as np
import texture2ddecoder as decoder
from PIL import Image

SIZE = 1024
DXGI = {71: "bc1", 72: "bc1", 74: "bc2", 75: "bc2", 77: "bc3", 78: "bc3", 80: "bc4", 81: "bc4", 83: "bc5", 84: "bc5", 98: "bc7", 99: "bc7"}
FOURCC = {b"DXT1": "bc1", b"DXT3": "bc2", b"DXT5": "bc3", b"ATI1": "bc4", b"BC4U": "bc4", b"ATI2": "bc5", b"BC5U": "bc5"}
DECODE = {"bc1": decoder.decode_bc1, "bc3": decoder.decode_bc3, "bc4": decoder.decode_bc4, "bc5": decoder.decode_bc5, "bc7": decoder.decode_bc7}


def channel(path, default):
    if path is None:
        return np.full((SIZE, SIZE), default, dtype=np.uint8)
    data = Path(path).read_bytes()
    height, width = struct.unpack_from("<II", data, 12)
    fourcc = data[84:88]
    if fourcc == b"DX10":
        kind, offset = DXGI[struct.unpack_from("<I", data, 128)[0]], 148
    else:
        kind, offset = FOURCC[fourcc], 128
    pixels = DECODE[kind](data[offset:], width, height)
    bgra = np.frombuffer(pixels, dtype=np.uint8).reshape(height, width, 4)
    plane = bgra[:, :, 2] if kind == "bc4" else bgra[:, :, 1:4].astype(np.float32).mean(axis=2).astype(np.uint8)
    return np.asarray(Image.fromarray(plane).resize((SIZE, SIZE), Image.LANCZOS))


def main(manifest_path, out_dir):
    manifest = json.loads(Path(manifest_path).read_text())
    out = Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)
    for entry in manifest:
        planes = [
            channel(entry["albedo"], 128),
            channel(entry["material"], 0),
            channel(entry["roughness"], 200),
            channel(entry["glow"], 0),
        ]
        image = Image.fromarray(np.dstack(planes), "RGBA")
        image.save(out / f"{entry['name']}.webp", "WEBP", quality=70, method=6, exact=True)
        print(entry["name"], flush=True)


main(sys.argv[1], sys.argv[2])
