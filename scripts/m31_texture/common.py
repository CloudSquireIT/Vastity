import numpy as np, math
from scipy import ndimage
R_KPC = 110000 / 3.26156 / 1000
HW = 1.12 * R_KPC
INC = math.radians(77.0); PA = math.radians(38.0)
PC_AS = 2537000 / 3.26156 * math.pi / 180 / 3600
RA0, DE0 = 10.68458, 41.2692
def offset_as(ra, de):
    """(east, north) arcsec of a sky position from M31's nucleus"""
    return ((ra - RA0) * math.cos(math.radians((de + DE0) / 2)) * 3600, (de - DE0) * 3600)
def to_ab(e, n):
    """sky offset -> (a along NE major, b along SE minor) arcsec"""
    # NE unit (east, north) = (sin PA, cos PA); SE = (cos PA, -sin PA)
    return e * math.sin(PA) + n * math.cos(PA), e * math.cos(PA) - n * math.sin(PA)
def rot_frame(img, nuc, sc, aN, a_rng, b_rng, step):
    """resample a sky image into the (a, b) frame: rows = b (SE down), cols = a (NE right)"""
    thNE = aN + PA; thSE = thNE + math.pi / 2
    eNE = (math.cos(thNE), -math.sin(thNE)); eSE = (math.cos(thSE), -math.sin(thSE))
    A = np.arange(a_rng[0], a_rng[1], step); B = np.arange(b_rng[0], b_rng[1], step)
    AA, BB = np.meshgrid(A, B)
    X = nuc[0] + (AA * eNE[0] + BB * eSE[0]) / sc
    Y = nuc[1] + (AA * eNE[1] + BB * eSE[1]) / sc
    out = np.stack([ndimage.map_coordinates(img[..., c], [Y, X], order=1, cval=np.nan) for c in range(img.shape[2])], -1)
    return out, A, B
def face_grid(S):
    xs = (np.arange(S) + 0.5) / S * 2 - 1
    U, V = np.meshgrid(xs * HW, xs * HW)     # U toward SW (kpc), V toward SE in plane (kpc)
    a = -U * 1000 / PC_AS; b = V * math.cos(INC) * 1000 / PC_AS
    return a, b, U, V
def destar(L, size, thr):
    """bright compact sources: grey opening, mask where the excess is above thr"""
    op = ndimage.grey_opening(np.nan_to_num(L), size=(size, size))
    op = ndimage.uniform_filter(op, size)
    ex = L - op
    m = ex > thr
    m = ndimage.binary_dilation(m, iterations=max(1, size // 5))
    return m, op
