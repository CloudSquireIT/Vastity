# Deproject the PHAT mosaic (heic1502a, 10k) onto M31's disk plane, face-on.
# Output frame: S x S, x right = SW along the major axis, y down = SE along the minor axis.
import numpy as np, math
from PIL import Image
from scipy import ndimage
Image.MAX_IMAGE_PIXELS = None
S = 4096
R_KPC = 110000 / 3.26156 / 1000          # catalogue radius (kpc)
HW = 1.12 * R_KPC                        # texture half-width (kpc)
INC = math.radians(77.0)
PC_AS = 2537000 / 3.26156 * math.pi / 180 / 3600   # pc per arcsec
im = Image.open('h10k.tif').convert('RGB')
W, H = im.size
SC = 57.98 * 60 / W                      # arcsec per px
# WCS: centre of the image, north 123.5 deg clockwise from up
ra0, de0 = 11.15413, 41.59273
ra, de = 10.68458, 41.2692
dE = (ra - ra0) * math.cos(math.radians((de + de0) / 2)) * 3600
dN = (de - de0) * 3600
aN, aE = math.radians(-33.5474801648934), math.radians(56.4525198351066)
ox = dN * math.cos(aN) + dE * math.cos(aE); oy = dN * math.sin(aN) + dE * math.sin(aE)
nx, ny = W / 2 + ox / SC, H / 2 - oy / SC
print('nucleus guess', nx, ny)
a = (np.asarray(im).astype(np.float32) / 255) ** 2.2
del im
# foreground stars: only sources far brighter than the local median
def med_up(ch):
    small = ch[: ch.shape[0] // 4 * 4, : ch.shape[1] // 4 * 4].reshape(ch.shape[0] // 4, 4, ch.shape[1] // 4, 4).mean((1, 3))
    md = ndimage.median_filter(small, size=9)
    up = ndimage.zoom(md, 4, order=1)
    out = np.empty_like(ch); out[:] = up[-1:, :][:, :1].mean()
    out[:up.shape[0], :up.shape[1]] = up[:ch.shape[0], :ch.shape[1]]
    return out
Lb = ndimage.gaussian_filter(a.mean(2), 1.2)
bg = med_up(a.mean(2))
m = Lb > bg * 4.0 + 0.03
m = ndimage.binary_dilation(m, iterations=5)
print('phat star mask', m.mean())
for c in range(3):
    a[..., c] = np.where(m, med_up(a[..., c]), a[..., c])
del Lb, bg, m
L = ndimage.gaussian_filter(a.mean(2), 25)
W, H = a.shape[1], a.shape[0]
x0, y0 = int(nx), int(ny)
win = L[max(0, y0 - 300):y0 + 300, max(0, x0 - 300):x0 + 300]
py, px = np.unravel_index(np.argmax(win), win.shape)
print('peak', max(0, x0 - 300) + px, max(0, y0 - 300) + py, 'inside', win.shape)
np.save('nuc.npy', np.array([nx, ny, max(0, x0 - 300) + px, max(0, y0 - 300) + py]))
# directions in image coords (y down)
pa = math.radians(38.0)
thNE = aN + pa                            # angle (y up) of NE major axis
thSE = aN + pa + math.pi / 2              # SE side of the minor axis
eNE = np.array([math.cos(thNE), -math.sin(thNE)]); eSE = np.array([math.cos(thSE), -math.sin(thSE)])
print('NE dir', eNE, 'SE dir', eSE)
# output grid -> input pixels
xs = (np.arange(S) + 0.5) / S * 2 - 1
U, V = np.meshgrid(xs * HW, xs * HW)      # U: SW (kpc), V: SE (kpc, in plane)
A_as = -U * 1000 / PC_AS                  # along NE, arcsec
B_as = V * math.cos(INC) * 1000 / PC_AS   # along SE (projected), arcsec
X = nx + (A_as * eNE[0] + B_as * eSE[0]) / SC
Y = ny + (A_as * eNE[1] + B_as * eSE[1]) / SC
# anti-alias: pre-blur anisotropically along the major axis (~14x decimation) and minor (~3x)
dec_major = (HW * 2 / S * 1000 / PC_AS) / SC
dec_minor = dec_major * math.cos(INC)
print('decimation major/minor', dec_major, dec_minor)
out = np.zeros((S, S, 3), np.float32)
# rotate-free approximation: the major axis is 4.5 deg from horizontal
for c in range(3):
    ch = ndimage.gaussian_filter(a[..., c], (0.45 * dec_minor, 0.45 * dec_major))
    out[..., c] = ndimage.map_coordinates(ch, [Y, X], order=1, mode='constant', cval=0)
valid = ndimage.map_coordinates(np.ones((H, W), np.float32), [Y, X], order=1, mode='constant', cval=0)
np.save('phat_face.npy', out.astype(np.float16)); np.save('phat_valid.npy', valid.astype(np.float16))
Image.fromarray((np.clip(out * 2, 0, 1) ** (1/2.2) * 255).astype(np.uint8)).resize((1024, 1024), Image.LANCZOS).save('phat_face_prev.png')
