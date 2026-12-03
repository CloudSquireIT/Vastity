import numpy as np, math
from PIL import Image
from common import *
Image.MAX_IMAGE_PIXELS = None
im = Image.open('blarge.jpg')
W, H = im.size
SC = 362.0 * 60 / W
aN = math.radians(91.9)
c_ra, c_de = 10.75225, 41.26087
e, n = offset_as(c_ra, c_de)        # image centre relative to nucleus
# nucleus = centre - offset (in image coords)
vx = -n * math.cos(aN) - e * math.cos(aN + math.pi / 2); vy = -n * math.sin(aN) - e * math.sin(aN + math.pi / 2)
nuc = (W / 2 + vx / SC, H / 2 - vy / SC)
print('nucleus', nuc, 'scale', SC)
# crop around the galaxy to save memory
cx, cy = int(nuc[0]), int(nuc[1]); hw = 9800
box = (max(0, cx - hw), max(0, cy - hw), min(W, cx + hw), min(H, cy + hw))
cr = im.crop(box); del im
cr = cr.resize((cr.size[0] // 2, cr.size[1] // 2), Image.LANCZOS)
SC *= 2
lin = (np.asarray(cr).astype(np.float32) / 255) ** 2.2
del cr
nuc2 = ((nuc[0] - box[0]) / 2, (nuc[1] - box[1]) / 2)
amax = R_KPC * 1.15 * 1000 / PC_AS; bmax = amax * 0.42
fr, A, B = rot_frame(lin, nuc2, SC, aN, (-amax, amax), (-bmax, bmax), SC)
print('frame', fr.shape)
np.save('dss_rot.npy', fr.astype(np.float16)); np.save('dss_ax.npy', np.array([A[0], B[0], SC, len(A), len(B)]))
p = np.nan_to_num(fr) ** (1 / 2.2)
Image.fromarray((np.clip(p, 0, 1) * 255).astype(np.uint8)).resize((2400, round(2400 * fr.shape[0] / fr.shape[1]))).save('dss_rot_prev.jpg')
