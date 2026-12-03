import numpy as np, math
from PIL import Image
from scipy import ndimage
from common import *
S = 4096
kpc_px = 2 * HW / S
_, _, U, V = face_grid(S)
r = np.hypot(U, V)
g = lambda x, s: np.stack([ndimage.gaussian_filter(x[..., c], s) for c in range(3)], -1)
D = np.load('dss_face.npy').astype(np.float32)
# DSS resolution along the minor axis is ~5x worse after deprojection: soften along the major axis too (no streaks)
D = np.stack([ndimage.gaussian_filter1d(D[..., c], 1.8, axis=1) for c in range(3)], -1)
P = np.load('phat_face.npy').astype(np.float32)
va = np.load('phat_valid.npy').astype(np.float32)
pv = ndimage.binary_erosion(va > 0.999, iterations=10)
wP = np.clip(ndimage.gaussian_filter(pv.astype(np.float32), 22) * 2 - 1, 0, 1) * pv     # soft inside the footprint
# --- DSS: remove the remaining star streaks (vertical after deprojection)
Ld = D.mean(2)
opv = ndimage.grey_opening(Ld, footprint=np.ones((31, 7), bool))
opv = ndimage.uniform_filter(opv, 9)
ms = ndimage.binary_dilation((Ld - opv) > np.maximum(0.003, 0.35 * opv), iterations=3)
D = np.where(ms[..., None], g(np.where(ms[..., None], 0, D), 6) / np.maximum(ndimage.gaussian_filter((~ms).astype(np.float32), 6), 1e-3)[..., None], D)
print('dss streaks', ms.mean())
SL = 25
Dl = g(D, SL); Pl = g(P, SL)
# --- radial colour/brightness correction of DSS toward Hubble (overlap annuli)
edges = np.arange(3.0, 13.5, 1.0)
gains = []
for a0 in edges:
    sel = pv & (r >= a0) & (r < a0 + 1)
    gains.append([np.median(Pl[..., c][sel]) / max(np.median(Dl[..., c][sel]), 1e-6) for c in range(3)])
gains = np.array(gains); print('gains', np.round(gains, 3))
rc = edges + 0.5
G = np.stack([np.interp(r, rc, gains[:, c]) for c in range(3)], -1)
base = Dl * G
# --- bulge: round, from Hubble's major-axis profile (not stretched by the deprojection)
# smooth radial profile: median of Hubble within +-12 deg of the NE major axis, smoothed in radius
ang = np.degrees(np.arctan2(V, -U))                 # 0 along NE
selb = pv & (np.abs(ang) < 12) & (r < 7.5)
Pg = g(P, 4)
nb = 160; rb = np.linspace(0, 7.5, nb + 1); rcen = 0.5 * (rb[1:] + rb[:-1])
prof = np.zeros((nb, 3))
for i in range(nb):
    m = selb & (r >= rb[i]) & (r < rb[i + 1])
    prof[i] = np.median(Pg[m], axis=0) if m.sum() > 5 else np.nan
okb = ~np.isnan(prof[:, 0])
prof = np.stack([np.interp(rcen, rcen[okb], prof[okb, c]) for c in range(3)], -1)
lp = np.log(np.maximum(prof, 1e-6))
lp = np.stack([ndimage.gaussian_filter1d(lp[:, c], 4, mode='nearest') for c in range(3)], -1)
Sc = np.stack([np.interp(r, rcen, np.exp(lp[:, c])) for c in range(3)], -1)
# the 3D bulge, flattened only to q_b on the sky, is smeared along the minor axis by the deprojection: remove the
# smeared copy and put it back round. Bulge = major-axis profile minus an exponential disk.
QB = 0.68
i6 = np.searchsorted(rcen, 6.0)
diskp = prof[i6] * np.exp(-(rcen - 6.0) / 5.3)[:, None]
fb = np.maximum(np.exp(lp) - diskp, 0)
fb *= np.clip((7.0 - rcen) / 2.0, 0, 1)[:, None]
r_str = np.hypot(U, V * math.cos(INC) / QB)
fr_ = lambda rr: np.stack([np.interp(rr, rcen, fb[:, c], right=0) for c in range(3)], -1)
# DSS outside the saturated bulge: remove the smeared bulge, put it back round
# data-driven: the smooth light of the disk is close to axisymmetric, so the minor-axis excess over the major-axis
# profile, smoothed on kpc scales, is the smeared bulge; divide it out inside the smear zone
lumB = base.mean(2)
angM = np.degrees(np.arctan2(np.abs(V), np.abs(U)))     # 0 on the major axis
selA = (angM < 15) & (r < 20)
nbA = 200; rbA = np.linspace(0, 20, nbA + 1); rcA = 0.5 * (rbA[1:] + rbA[:-1])
A = np.array([np.median(lumB[selA & (r >= rbA[i]) & (r < rbA[i + 1])]) if (selA & (r >= rbA[i]) & (r < rbA[i + 1])).sum() > 3 else np.nan for i in range(nbA)])
okA = ~np.isnan(A); A = ndimage.gaussian_filter1d(np.interp(rcA, rcA[okA], A[okA]), 3)
Ar = np.interp(r, rcA, A)
E = ndimage.gaussian_filter(lumB / np.maximum(Ar, 1e-6), 1.5 / kpc_px)
zone = np.maximum(np.clip((4.2 - r_str) / 1.2, 0, 1), np.clip((r - 12.0) / 4.0, 0, 1))   # bulge smear + stellar halo smear
baseD = base / (np.maximum(E, 1.0) ** zone)[..., None]
# inside (saturated in DSS): round model from Hubble's major-axis profile; Hubble supplies the detail
k = np.clip((r_str - 1.9) / 0.9, 0, 1); k = (k * k * (3 - 2 * k))[..., None]
base = Sc * (1 - k) + baseD * k
# outer disk: DSS colours are too cyan; take Hubble's outer-disk tint, keep DSS brightness
sel = pv & (r > 10) & (r < 13)
tint = np.array([np.median(Pl[..., c][sel]) for c in range(3)]); tint /= tint.mean()
lumb = base.mean(2, keepdims=True)
kt = np.clip((r - 9) / 4, 0, 1)[..., None] * 0.75
base = base * (1 - kt) + lumb * tint * kt
# --- detail
dP = np.clip(P / np.maximum(Pl, 1e-6), 0.25, 3.5)
def rot_avg(x):
    acc = np.zeros_like(x); w = np.zeros((S, S), np.float32)
    for q in (1, 2, 3):
        wq = np.rot90(wP, q); acc += np.rot90(x, q) * wq[..., None]; w += wq
    return np.where(w[..., None] > 1e-3, acc / np.maximum(w, 1e-3)[..., None], 1), np.clip(w, 0, 1)
dRot, wRot = rot_avg(dP)
fine = np.clip(P / np.maximum(g(P, 5), 1e-6), 0.3, 3)
fRot, _ = rot_avg(fine)
dD = np.clip(D / np.maximum(Dl, 1e-6), 0.25, 3.5)
# outside Hubble: DSS structure (+ Hubble grain), in the saturated bulge the rotated Hubble structure
inner = np.clip((4.5 - r) / 1.5, 0, 1)[..., None] * wRot[..., None]
grain = 1 + (fRot - 1) * (wRot * np.clip((15 - r) / 3, 0, 1))[..., None]
dOut = (dD * grain) * (1 - inner) + dRot * inner
det = dP * wP[..., None] + dOut * (1 - wP[..., None])
T = base * det
# outliers in the outer disk (leftovers of M32, M110, bright stars, holes): limit to the 2-fold symmetric partner
wo = np.clip((r - 5) / 3, 0, 1)[..., None]
for mode in ('hi', 'lo'):
    Tl = g(T, 10); Trl = Tl[::-1, ::-1]
    fix = (np.minimum(Tl, 1.5 * Trl) if mode == 'hi' else np.maximum(Tl, 0.6 * Trl)) / np.maximum(Tl, 1e-7)
    T = T * (1 + (fix - 1) * wo)
# soft highlight compression: the bulge stays a warm glow, not a white disc
T = T / (1 + T / 2.5)
X = U / HW; Y = V / HW; rn = np.hypot(X, Y)
T *= (np.clip((1.0 - rn) / 0.3, 0, 1) ** 1.6)[..., None]
np.save('m31_lin.npy', T.astype(np.float16))
