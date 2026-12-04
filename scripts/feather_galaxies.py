#!/usr/bin/env python3
"""Sfuma i bordi delle texture fotografiche delle galassie (public/textures/{1k,2k,4k}/gal_*.webp).

Alcune foto non coprono tutta la galassia o hanno un fondo cielo non del tutto nero: dove finiva il fotogramma
originale l'alone tenue si interrompe con un taglio dritto, e nel render 3D la galassia sembra "incollata".
Qui si trova il bordo tra il contenuto e il nero (qualunque forma abbia) e lo si sfuma con una rampa morbida
larga ~9% della texture: i tagli diventano dissolvenze, le galassie che già sfumano da sole quasi non cambiano.

Uso: python3 scripts/feather_galaxies.py [id ...]   (senza argomenti: tutte tranne la Via Lattea)
Richiede: Pillow, numpy, scipy. Da eseguire una volta sola dopo galaxy_photos.py (rieseguirlo sfuma di nuovo).
"""
import glob, os, sys
import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
SKIP = {'mw', 'm31g'}  # Andromeda: la foto sfuma già da sé, la rampa le mangiava l'alone esterno


def feather(im: Image.Image, width=0.09, work=512):
    a = np.asarray(im.convert('RGB')).astype(np.float32) / 255
    H, W = a.shape[:2]
    s = work / max(W, H)
    w, h = max(8, round(W * s)), max(8, round(H * s))
    small = np.asarray(Image.fromarray((a.max(2) * 255).astype(np.uint8)).resize((w, h), Image.BILINEAR)).astype(np.float32) / 255
    small = ndimage.gaussian_filter(small, 1.5)
    mask = ndimage.binary_fill_holes(small > 1.5 / 255)
    # distanza dal nero (e dal bordo dell'immagine: oltre il quadrato la texture non esiste)
    mask[0, :] = mask[-1, :] = False
    mask[:, 0] = mask[:, -1] = False
    dist = ndimage.distance_transform_edt(mask)
    t = np.clip(dist / (width * max(w, h)), 0, 1)
    soft = t * t * (3 - 2 * t)
    soft = np.asarray(Image.fromarray((soft * 255).astype(np.uint8)).resize((W, H), Image.BICUBIC)).astype(np.float32) / 255
    return Image.fromarray((np.clip(a * soft[..., None], 0, 1) * 255 + 0.5).astype(np.uint8))


def main():
    only = set(sys.argv[1:])
    for f in sorted(glob.glob(os.path.join(ROOT, 'public/textures/*/gal_*.webp'))):
        gid = os.path.basename(f)[4:-5]
        if gid in SKIP or (only and gid not in only): continue
        feather(Image.open(f)).save(f, quality=90, method=6)
        print('sfumata', os.path.relpath(f, ROOT))


if __name__ == '__main__':
    main()
