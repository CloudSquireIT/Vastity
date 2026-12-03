import numpy as np, math
from PIL import Image
from scipy import ndimage
from common import *
Image.MAX_IMAGE_PIXELS = None
S = 4096
a_out, b_out, U, V = face_grid(S)
r_kpc = np.hypot(U, V)

# ---------- DSS (whole galaxy) ----------
fr = np.load('dss_rot.npy').astype(np.float32)
a0, b0, SCd, na, nb = np.load('dss_ax.npy')
fr = np.nan_to_num(fr)
L = fr.mean(2)
# M32 and M110 are separate objects: fill them with the point-reflected disk
for ra, de, rad in ((10.6743, 40.8652, 360), (10.0920, 41.6853, 1150)):
    e, n = offset_as(ra, de); aa, bb = to_ab(e, n)
    ci, ri = (aa - a0) / SCd, (bb - b0) / SCd
    yy, xx = np.ogrid[:fr.shape[0], :fr.shape[1]]
    d = np.hypot(xx - ci, (yy - ri))
    w = np.clip((rad / SCd - d) / (0.35 * rad / SCd), 0, 1)[..., None]
    # fill: smooth surroundings (normalized convolution) + texture of the point-reflected disk
    keep = (w[..., 0] < 0.01).astype(np.float32)
    sg = rad / SCd * 0.6
    num = np.stack([ndimage.gaussian_filter(fr[..., c] * keep, sg) for c in range(3)], -1)
    den = ndimage.gaussian_filter(keep, sg)[..., None] + 1e-6
    base = num / den
    refl = fr[::-1, ::-1]
    rb = np.stack([ndimage.gaussian_filter(refl[..., c], sg) for c in range(3)], -1)
    fill = base * np.clip(refl / np.maximum(rb, 1e-5), 0.3, 3)
    fr = fr * (1 - w) + fill * w
    print('filled', ci, ri)
# foreground stars
L = fr.mean(2)
op9 = ndimage.uniform_filter(ndimage.grey_opening(L, size=(9, 9)), 9)
m = ndimage.binary_dilation((L - op9) > np.maximum(0.0012, 0.22 * op9), iterations=2)
smooth = np.stack([ndimage.gaussian_filter(ndimage.grey_opening(fr[..., c], size=(9, 9)), 3) for c in range(3)], -1)
fr = np.where(m[..., None], smooth, fr)
L2 = fr.mean(2); op21 = ndimage.uniform_filter(ndimage.grey_opening(L2, size=(21, 21)), 21)
m2 = ndimage.binary_dilation((L2 - op21) > np.maximum(0.004, 0.3 * op21), iterations=4)        # bigger halos of bright stars
smooth2 = np.stack([ndimage.gaussian_filter(ndimage.grey_opening(fr[..., c], size=(21, 21)), 6) for c in range(3)], -1)
fr = np.where(m2[..., None], smooth2, fr)
L3 = fr.mean(2); op41 = ndimage.uniform_filter(ndimage.grey_opening(L3, size=(41, 41)), 41)
m3 = ndimage.binary_dilation((L3 - op41) > np.maximum(0.01, 0.5 * op41), iterations=8)
smooth3 = np.stack([ndimage.gaussian_filter(ndimage.grey_opening(fr[..., c], size=(41, 41)), 10) for c in range(3)], -1)
fr = np.where(m3[..., None], smooth3, fr); del smooth3
print('stars masked', m.mean(), m2.mean())
sky = np.percentile(fr.reshape(-1, 3), 20, axis=0)
fr = np.clip(fr - sky, 0, None)
# anisotropic pre-filter (output pixel = 4.9" along a, 1.1" along b)
dec_a = (2 * HW / S * 1000 / PC_AS) / SCd
fr = np.stack([ndimage.gaussian_filter(fr[..., c], (0.3, 0.45 * dec_a)) for c in range(3)], -1)
ci = (a_out - a0) / SCd; ri = (b_out - b0) / SCd
dss = np.stack([ndimage.map_coordinates(fr[..., c], [ri, ci], order=1, cval=0) for c in range(3)], -1)
del fr, smooth, smooth2
np.save('dss_face.npy', dss.astype(np.float16))
Image.fromarray((np.clip(dss * 3, 0, 1) ** (1 / 2.2) * 255).astype(np.uint8)).resize((1024, 1024), Image.LANCZOS).save('dss_face_prev.png')
