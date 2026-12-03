import numpy as np, sys
from PIL import Image
T = np.load('m31_lin.npy').astype(np.float32)
old = np.asarray(Image.open('m31face.png').convert('RGB')).astype(np.float32) / 255
ol = old.mean(2); S0 = ol.shape[0]
yy, xx = np.mgrid[:S0, :S0]; ro = np.hypot(xx - S0 / 2, yy - S0 / 2) / (S0 / 2)
print('old pct', [round(float(np.percentile(ol[ro < 0.6], q)), 3) for q in (50, 90, 99, 99.9)])
k = float(sys.argv[1]) if len(sys.argv) > 1 else 1.0
g = float(sys.argv[2]) if len(sys.argv) > 2 else 2.2
# compress luminance only (keeps the bulge cream instead of clipping it to white), then gamma
Lm = (T * [0.3, 0.55, 0.15]).sum(2, keepdims=True)
Lc = 1 - np.exp(-k * Lm)
o = T * Lc / np.maximum(Lm, 1e-7)
o = o / np.maximum(o.max(2, keepdims=True), 1.0)
out = np.clip(o, 0, 1) ** (1 / g)
S = T.shape[0]; yy, xx = np.mgrid[:S, :S]; rn = np.hypot(xx - S / 2, yy - S / 2) / (S / 2)
print('new pct', [round(float(np.percentile(out.mean(2)[rn < 0.6], q)), 3) for q in (50, 90, 99, 99.9)])
img = Image.fromarray((out * 255 + 0.5).astype(np.uint8))
img.save('m31_4k.png')
img.resize((1024, 1024), Image.LANCZOS).save('m31_prev.png')
# what the shader shows: saturation 1.25, 1-exp(-c*1.9)
c = np.asarray(img.resize((1024, 1024), Image.LANCZOS)).astype(np.float32) / 255
lp = (c * [0.3, 0.55, 0.15]).sum(2, keepdims=True)
c = np.maximum(lp + (c - lp) * 1.25, 0); c = 1 - np.exp(-c * 1.9)
Image.fromarray((np.clip(c, 0, 1) * 255).astype(np.uint8)).save('m31_shader.png')
