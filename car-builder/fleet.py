"""The cars. Original designs, no brand is copied."""
from builder import *


def sample(points, ys):
    """Read a line given as (y, x, z) points at the stations ys, with a smooth curve."""
    p = np.array(sorted(points), float)
    out = []
    for c in (1, 2):
        s, v = p[:, 0], p[:, c]
        h = np.diff(s)
        d = np.diff(v) / h
        m = np.zeros(len(s))
        for i in range(1, len(s) - 1):  # monotone slopes: no overshoot between points
            m[i] = 0 if d[i - 1] * d[i] <= 0 else (h[i - 1] + h[i]) * 3 / ((2 * h[i] + h[i - 1]) / d[i - 1] + (h[i] + 2 * h[i - 1]) / d[i])
        m[0], m[-1] = d[0], d[-1]
        i = np.clip(np.searchsorted(s, ys) - 1, 0, len(s) - 2)
        t = (ys - s[i]) / h[i]
        out.append((2 * t**3 - 3 * t**2 + 1) * v[i] + (t**3 - 2 * t**2 + t) * h[i] * m[i] + (-2 * t**3 + 3 * t**2) * v[i + 1] + (t**3 - t**2) * h[i] * m[i + 1])
    return np.stack(out, -1)


def cage(ys, lines, nose, tail, bonnet=None, pinch=.016):
    """Rows for Car(): top centre, inner, rail, belt, shoulder, waist, sill, corner, inner, inner, centre.
    nose, tail: how far each of the 11 points of the last ring sits back from the end (y), so the ends curve."""
    ys = np.array(ys, float)
    top, rail, belt, shoulder, waist, sill, corner = (sample(lines[k], ys) for k in ('top', 'rail', 'belt', 'shoulder', 'waist', 'sill', 'corner'))
    inner = np.stack([rail[:, 0] * .55, top[:, 1] * .72 + rail[:, 1] * .28], -1)
    # raised creases on the bonnet, and doors drawn in a little between the wheels
    if bonnet:
        t = np.clip((ys - bonnet[0]) / (bonnet[1] - bonnet[0]), 0, 1)
        inner[:, 1] += .016 * np.sin(t * math.pi) ** .6
        top[:, 1] -= .008 * np.sin(t * math.pi) ** .6
    waist[:, 0] -= pinch * np.exp(-((ys + .05) / .85) ** 4)
    f1 = corner * (.66, 1) + (0, -.006)
    f2 = corner * (.33, 1) + (0, -.008)
    f3 = corner * (0, 1) + (0, -.008)
    R = np.stack([top, inner, rail, belt, shoulder, waist, sill, corner, f1, f2, f3], 1)
    dy = np.zeros(R.shape[:2])
    for k, end, w in ((len(ys) - 1, nose, (1, .42, .12)), (0, tail, (1, .42, .12))):
        for i, f in enumerate(w):
            dy[k - i if k else i] += np.array(end) * f
    return np.concatenate([R, dy[..., None]], -1)


class Fit:
    """Stretches a drawing to another size. Doors and cabin grow, wheels and lamps keep their shape.
    longer: metres added between the wheels, wide and high: factors."""

    def __init__(self, longer=0, wide=1, high=1, a=-.95, b=.15, base=.20):
        self.longer, self.wide, self.high, self.a, self.b, self.base = longer, wide, high, a, b, base

    def y(self, y):
        return y + self.longer * (np.clip((np.asarray(y, float) - self.a) / (self.b - self.a), 0, 1) - .5)

    def x(self, x):
        return np.asarray(x, float) * self.wide

    def z(self, z):
        return self.base + (np.asarray(z, float) - self.base) * self.high

    def lines(self, d):
        return {k: [(float(self.y(y)), float(self.x(x)), float(self.z(z))) for y, x, z in v] for k, v in d.items()}

    def side(self, pts):
        return [(float(self.y(p[0])), float(self.z(p[1])), *p[2:]) for p in pts]

    def front(self, pts):
        return [(float(self.x(p[0])), float(self.z(p[1])), *p[2:]) for p in pts]

    def top(self, pts):
        return [(float(self.x(p[0])), float(self.y(p[1])), *p[2:]) for p in pts]


# ------------------------------------------------------------------ 1 and 2. saloon, executive saloon
def saloon(name='saloon', executive=False):
    q = Fit(.17, 1.025, 1.015) if executive else Fit()
    #      tail                        boot   rear glass     roof          windscreen    bonnet             nose
    ys = q.y([-2.44, -2.30, -2.02, -1.72, -1.41, -1.04, -.62, -.15, .20, .56, .94, 1.20, 1.50, 1.86, 2.16, 2.36])
    lines = q.lines(dict(
        top=[(-2.44, 0, 1.030), (-2.30, 0, 1.066), (-2.02, 0, 1.088), (-1.72, 0, 1.108), (-1.41, 0, 1.232), (-1.04, 0, 1.378), (-.62, 0, 1.438), (-.15, 0, 1.450), (.20, 0, 1.405), (.56, 0, 1.232), (.94, 0, 1.018), (1.20, 0, .985), (1.50, 0, .945), (1.86, 0, .876), (2.16, 0, .792), (2.36, 0, .705)],
        rail=[(-2.44, .580, 1.020), (-2.30, .600, 1.054), (-2.02, .625, 1.072), (-1.72, .628, 1.088), (-1.41, .600, 1.200), (-1.04, .575, 1.336), (-.62, .580, 1.392), (-.15, .585, 1.402), (.20, .592, 1.358), (.56, .650, 1.190), (.94, .720, .996), (1.20, .705, .968), (1.50, .675, .930), (1.86, .620, .864), (2.16, .555, .780), (2.36, .490, .696)],
        belt=[(-2.44, .740, .985), (-2.30, .772, 1.008), (-2.02, .800, 1.014), (-1.72, .812, 1.010), (-1.41, .818, 1.000), (-.62, .822, .976), (.20, .824, .956), (.94, .818, .936), (1.50, .800, .886), (1.86, .776, .828), (2.16, .738, .754), (2.36, .690, .674)],
        shoulder=[(-2.44, .805, .925), (-2.30, .848, .938), (-2.02, .884, .940), (-1.41, .910, .930), (-.62, .904, .908), (.20, .902, .890), (.94, .906, .870), (1.50, .912, .824), (1.86, .892, .766), (2.16, .848, .696), (2.36, .785, .622)],
        waist=[(-2.44, .812, .745), (-2.30, .860, .752), (-2.02, .897, .752), (-1.41, .918, .744), (-.62, .908, .722), (.20, .905, .706), (.94, .909, .690), (1.50, .918, .655), (1.86, .906, .606), (2.16, .870, .552), (2.36, .815, .500)],
        sill=[(-2.44, .795, .430), (-2.30, .850, .400), (-2.02, .884, .372), (-1.41, .905, .345), (-.62, .900, .308), (.20, .898, .300), (.94, .900, .304), (1.50, .908, .325), (1.86, .900, .330), (2.16, .862, .328), (2.36, .800, .330)],
        corner=[(-2.44, .740, .310), (-2.30, .795, .275), (-2.02, .830, .245), (-1.41, .850, .205), (-.62, .856, .185), (.94, .856, .185), (1.50, .856, .190), (1.86, .850, .195), (2.16, .815, .205), (2.36, .755, .222)]))
    nose = [-.02, -.035, -.085, -.200, -.190, -.150, -.130, -.170, -.070, -.010, 0]
    tail = [.00, .010, .040, .120, .110, .080, .070, .140, .080, .045, .04]
    car = Car(ys, cage(ys, lines, nose, tail, (float(q.y(.90)), float(q.y(2.45)))), crease=[('row', 1, .45), ('row', 2, .25), ('row', 3, .35), ('row', 4, .55), ('row', 5, .35), ('row', 6, .55)])

    F, B_, R = float(q.y(1.41)), float(q.y(-1.41)), .364 if executive else .352
    for y in (F, B_):
        car.arch(y, R, R + .021)
        wheel(car, float(q.x(.916)), y, R, .235, rim=.278 if executive else .262, spokes=10 if executive else 5, style='wide' if executive else 'fork')

    # glass
    car.window('top', q.top([(0, .925), (.665, .925), (.545, .235), (0, .235)]), .05, only=lambda V: V[:, 2] > .9)
    car.window('top', q.top([(0, -1.075), (.535, -1.075), (.555, -1.655), (0, -1.655)]), .05, only=lambda V: V[:, 2] > 1.0)
    side = [(.735, .972), (-1.420, 1.030), (-1.300, 1.110), (-.985, 1.292), (-.60, 1.358), (-.15, 1.366), (.150, 1.330), (.455, 1.170)]
    post = lambda y, w: (*q.side([(y, .9), (y - .012, 1.42)]), w)
    car.window('side', q.side(side), .028, trim=.008, only=lambda V: (V[:, 2] > .93) & (V[:, 0] > .4), posts=[post(-.33, .030), post(-1.085, .014), post(.42, .010)])
    wiper(car, *q.top([(.10, .93), (.52, .74)]))

    # front
    if executive:
        grille = [(0, .420), (.375, .420), (.430, .560), (.415, .735), (0, .748)]
        car.pocket('front', q.front(grille), .03, .07, lip=.018)
        for x in np.arange(.022, .40, .044):
            car.strip('front', q.front([(x, .432), (x, .735)]), .012, 'chrome', -.010, n=10)
        lamp = [(.455, .640), (.690, .628), (.790, .650), (.800, .715), (.600, .738), (.460, .735)]
        car.pocket('front', q.front(lamp), .016, .055, cover='cover')
        for x in (.530, .605, .680):
            lamp_eye(car, float(q.x(x)), float(q.z(.672)), .019)
        car.strip('front', q.front([(.470, .724), (.600, .726), (.780, .706)]), .008, 'light', -.010)
        car.pocket('front', q.front([(.480, .275), (.745, .310), (.752, .430), (.500, .400)]), .02, .06)
        car.strip('front', q.front([(.50, .345), (.735, .375)]), .012, 'chrome', -.008)
        car.pocket('front', q.front([(0, .245), (.40, .255), (.42, .330), (0, .330)]), .015, .05)
        number_plate(car, .375)
    else:
        car.pocket('front', [(0, .575), (.455, .588), (.500, .690), (0, .708)], .018, .07, lip=.010)
        for z in (.605, .630, .655, .680):
            car.strip('front', [(0, z), (.462, z + .002)], .009, 'trim', -.012)
        car.pocket('front', [(.525, .615), (.700, .622), (.790, .655), (.800, .720), (.640, .722), (.535, .690)], .016, .055, cover='cover')
        lamp_eye(car, .592, .655, .020)
        lamp_eye(car, .675, .664, .020)
        car.strip('front', [(.545, .688), (.640, .712), (.780, .712)], .007, 'light', -.010)
        car.pocket('front', [(0, .245), (.545, .255), (.610, .400), (0, .395)], .02, .08)
        for z in (.285, .322, .358):
            car.strip('front', [(0, z), (.535, z)], .010, 'trim', -.012)
        car.pocket('front', [(.665, .300), (.745, .320), (.750, .410), (.680, .400)], .015, .03)
        number_plate(car, .480)

    # back
    if executive:
        lens = car.cut('back', q.front([(0, .885), (.55, .885), (.62, .820), (.805, .820), (.810, .945), (0, .945)]), .014)
    else:
        lens = car.cut('back', [(.420, .830), (.800, .815), (.815, .945), (.420, .955)], .022)
        car.strip('back', [(0, .905), (.420, .905)], .016, 'chrome', .004)
    car.add('red', lens.moved(.0015), lens.moved(.0015).wall(.010))
    car.strip('back', q.front([(.0, .915), (.79, .915)] if executive else [(.440, .868), (.785, .860)]), .010, 'light', .0022, .003)
    car.pocket('back', q.front([(0, .325), (.560, .335), (.590, .420), (0, .420)]), .015, .04)
    number_plate(car, float(q.z(.760)), 'back')
    car.add('red', car.cut('back', q.front([(.600, .52), (.720, .52), (.720, .548), (.600, .548)]), .01))
    if True:
        for x in ((.40, .47) if executive else (.47,)):
            car.strip('back', q.front([(x - .03, .375), (x + .03, .375)]), .045, 'chrome', .006, .05, 8)

    # shut lines
    car.seam('side', q.side([(.770, .955), (.790, .60, .10), (.700, .325, .10), (-.330, .325, .04), (-.340, .975)]), only=lambda V: V[:, 2] < q.z(.985))
    car.seam('side', q.side([(-.340, .975), (-.330, .325, .04), (-.860, .325, .12), (-1.010, .60, .22), (-1.330, .83, .12), (-1.420, 1.02)]), only=lambda V: V[:, 2] < q.z(1.01))
    car.seam('top', q.top([(.745, .955), (.735, 1.50, .3), (.660, 2.02, .12), (.40, 2.18, .3), (0, 2.225)]), only=lambda V: V[:, 2] > .66)
    car.seam('top', q.top([(.600, -1.70), (.655, -1.86, .1), (.650, -2.32, .1), (.640, -2.60)]), only=lambda V: V[:, 2] > .98)
    car.seam('back', q.front([(0, .660), (.62, .660, .05), (.655, .82)]), only=lambda V: V[:, 1] < -2.2)
    if executive:
        car.strip('side', q.side([(.90, .385), (-.95, .385)]), .016, 'chrome', .002, .006, 40)
    car.lower([(-3, .30), (-1.9, .285), (-1.2, .262), (1.2, .262), (1.9, .255), (3, .250)])
    mirror_pod(car, float(q.y(.585)), float(q.z(.945)))
    for y, z in ((-.180, .815), (-1.045, .835)):
        door_pull(car, float(q.y(y)), float(q.z(z)), mat='chrome' if executive else 'paint')
    cabin(car, float(q.y(.78)), .94, [(float(q.y(.02)), .56, (.37,), .50), (float(q.y(-.74)), .56, (0, .44), .45)], back=float(q.y(-1.25)))
    badge(car, float(q.z(.600 if executive else .648)), float(q.z(.985)) - .02)
    fin(car, float(q.y(-.92)))
    return car.build(name)


# ------------------------------------------------------------------ 3 and 4. SUV, large 7-seat SUV
def suv(name='suv', large=False):
    q = Fit(.26, 1.045, 1.09, base=.22) if large else Fit()
    ys = q.y([-2.32, -2.27, -2.20, -2.06, -1.86, -1.36, -.80, -.25, .14, .52, .98, 1.24, 1.54, 1.86, 2.10, 2.27])
    lines = q.lines(dict(
        top=[(-2.32, 0, 1.060), (-2.27, 0, 1.150), (-2.20, 0, 1.340), (-2.06, 0, 1.600), (-1.86, 0, 1.665), (-1.36, 0, 1.700), (-.80, 0, 1.715), (-.25, 0, 1.712), (.14, 0, 1.660), (.52, 0, 1.460), (.98, 0, 1.165), (1.24, 0, 1.128), (1.54, 0, 1.095), (1.86, 0, 1.045), (2.10, 0, .980), (2.27, 0, .880)],
        rail=[(-2.32, .660, 1.050), (-2.27, .665, 1.140), (-2.20, .655, 1.320), (-2.06, .640, 1.560), (-1.86, .640, 1.625), (-1.36, .650, 1.658), (-.80, .655, 1.670), (-.25, .655, 1.665), (.14, .662, 1.612), (.52, .710, 1.412), (.98, .770, 1.140), (1.24, .755, 1.108), (1.54, .735, 1.078), (1.86, .690, 1.028), (2.10, .630, .962), (2.27, .560, .868)],
        belt=[(-2.32, .800, 1.020), (-2.27, .830, 1.080), (-2.20, .845, 1.110), (-2.06, .858, 1.118), (-1.36, .872, 1.105), (-.25, .876, 1.080), (.52, .874, 1.066), (.98, .868, 1.056), (1.54, .855, 1.020), (1.86, .830, .975), (2.10, .785, .910), (2.27, .720, .830)],
        shoulder=[(-2.32, .860, .970), (-2.27, .895, 1.000), (-2.20, .915, 1.015), (-2.06, .932, 1.022), (-1.36, .945, 1.015), (-.25, .936, .985), (.52, .934, .975), (.98, .940, .965), (1.54, .946, .930), (1.86, .928, .885), (2.10, .885, .825), (2.27, .815, .755)],
        waist=[(-2.32, .870, .780), (-2.27, .905, .790), (-2.06, .938, .798), (-1.36, .948, .800), (-.25, .936, .780), (.52, .934, .770), (.98, .938, .760), (1.54, .946, .735), (1.86, .932, .700), (2.10, .895, .655), (2.27, .835, .610)],
        sill=[(-2.32, .850, .480), (-2.27, .888, .470), (-2.06, .920, .455), (-1.36, .938, .430), (-.25, .928, .400), (.98, .930, .400), (1.54, .938, .415), (1.86, .925, .420), (2.10, .885, .425), (2.27, .820, .430)],
        corner=[(-2.32, .790, .350), (-2.27, .830, .325), (-2.06, .865, .295), (-1.36, .885, .265), (-.25, .885, .250), (.98, .885, .250), (1.54, .885, .258), (1.86, .870, .270), (2.10, .835, .290), (2.27, .770, .315)]))
    nose = [-.01, -.020, -.060, -.170, -.165, -.130, -.115, -.150, -.060, -.010, 0]
    tail = [.00, .004, .015, .075, .075, .060, .050, .100, .060, .035, .03]
    car = Car(ys, cage(ys, lines, nose, tail, (float(q.y(.95)), float(q.y(2.35)))), crease=[('row', 1, .45), ('row', 2, .35), ('row', 3, .40), ('row', 4, .60), ('row', 5, .40), ('row', 6, .55), ('ring', 2, .1)])
    F, B_, R = float(q.y(1.36)), float(q.y(-1.36)), .412 if large else .388
    for y in (F, B_):
        car.arch(y, R, R + .026)
        wheel(car, float(q.x(.940)), y, R, .25, rim=.300 if large else .280, spokes=6 if large else 5, style='fork' if large else 'wide')

    # glass
    car.window('top', q.top([(0, .955), (.715, .955), (.610, .175), (0, .175)]), .05, only=lambda V: V[:, 2] > q.z(1.08))
    car.window('back', q.front([(0, 1.195), (.665, 1.195), (.590, 1.560), (0, 1.575)]), .06, only=lambda V: V[:, 1] < q.y(-1.9))
    side = [(.760, 1.098), (-1.900, 1.150), (-1.960, 1.200), (-1.780, 1.500), (-1.640, 1.592), (-.80, 1.628), (-.25, 1.624), (.120, 1.580), (.470, 1.370)]
    post = lambda y, w, lean=0: (*q.side([(y, 1.0), (y + lean, 1.7)]), w)
    car.window('side', q.side(side), .035, trim=.009 if large else .006, only=lambda V: (V[:, 2] > q.z(1.06)) & (V[:, 0] > .4), posts=[post(-.36, .032), post(-1.290, .040, -.05), post(.42, .012)])
    wiper(car, *q.top([(.10, .965), (.56, .78)]))

    # front
    if large:
        car.pocket('front', q.front([(0, .610), (.500, .620), (.545, .760), (.520, .880), (0, .892)]), .03, .08, lip=.016)
        for z in (.650, .705, .760, .815):
            car.strip('front', q.front([(0, z), (.505, z + .004)]), .022, 'chrome', -.010)
        car.pocket('front', q.front([(.565, .700), (.800, .705), (.815, .845), (.570, .870)]), .02, .06, cover='cover')
        for z in (.750, .812):
            lamp_eye(car, float(q.x(.650)), float(q.z(z)), .024)
        car.strip('front', q.front([(.735, .725), (.745, .835)]), .010, 'light', -.008, n=8)
        car.strip('front', q.front([(.585, .853), (.735, .840)]), .009, 'light', -.008, n=10)
        car.pocket('front', q.front([(0, .375), (.60, .385), (.66, .490), (0, .490)]), .02, .08)
        number_plate(car, float(q.z(.548)))
    else:
        car.pocket('front', q.front([(0, .640), (.405, .650), (.520, .800), (.500, .845), (0, .855)]), .025, .08, lip=.008)
        for z in (.680, .720, .760, .800):
            car.strip('front', [(0, z), (.36 + (z - .65) * .75, z + .003)], .012, 'trim', -.012)
        car.pocket('front', [(.540, .775), (.700, .768), (.800, .785), (.805, .845), (.545, .850)], .012, .04, cover='cover')
        car.strip('front', [(.560, .824), (.790, .822)], .009, 'light', -.008)
        for x in (.610, .675, .740):
            lamp_eye(car, x, .797, .0145)
        car.pocket('front', [(.600, .560), (.780, .575), (.770, .690), (.620, .680)], .02, .05)
        lamp_eye(car, .690, .628, .032, .030)
        car.pocket('front', [(0, .395), (.57, .405), (.63, .500), (0, .500)], .02, .08)
        number_plate(car, .570)
    for z in (.420, .452):
        car.strip('front', q.front([(0, z), (.57, z)]), .010, 'trim', -.012)

    # back
    if large:
        lens = car.cut('back', q.front([(.690, .760), (.845, .770), (.835, 1.070), (.700, 1.080)]), .018)
        car.strip('back', q.front([(0, 1.010), (.68, 1.010)]), .030, 'chrome', .009)
    else:
        lens = car.cut('back', [(0, .985), (.55, .985), (.60, .930), (.850, .925), (.855, 1.045), (0, 1.045)], .014)
    car.add('red', lens.moved(.0015), lens.moved(.0015).wall(.010))
    car.strip('back', q.front([(.770, .79), (.768, 1.04)] if large else [(0, 1.015), (.83, 1.012)]), .010, 'light', .0022, .003)
    number_plate(car, float(q.z(.860)), 'back')
    car.add('red', car.cut('back', q.front([(.640, .555), (.760, .560), (.760, .588), (.640, .583)]), .01))
    car.strip('back', q.front([(0, .420), (.45, .425)]), .050, 'alloy', .004, .012)

    # shut lines
    car.seam('side', q.side([(.800, 1.075), (.820, .70, .10), (.760, .440, .10), (-.355, .440, .04), (-.365, 1.10)]), only=lambda V: V[:, 2] < q.z(1.105))
    car.seam('side', q.side([(-.365, 1.10), (-.355, .440, .04), (-.850, .440, .12), (-.985, .70, .22), (-1.270, .90, .12), (-1.320, 1.12)]), only=lambda V: V[:, 2] < q.z(1.12))
    car.seam('top', q.top([(.800, 1.00), (.795, 1.50, .3), (.730, 1.98, .12), (.42, 2.13, .3), (0, 2.165)]), only=lambda V: V[:, 2] > q.z(.80))
    car.seam('back', q.front([(0, .640), (.68, .640, .05), (.700, 1.16)]), only=lambda V: V[:, 1] < q.y(-2.1))

    # black lower body and wheel arches, roof rails
    car.lower([(-3, .52), (-2.0, .50), (-1.9, .47), (-.9, .425), (.9, .425), (1.8, .43), (1.95, .37), (3, .36)])
    for y in (F, B_):
        trim_arch(car, y, R, R + .026, .055)
    S, N = car.along('top', q.top([(.590, .02), (.585, -1.72)]), 0, 26)
    k = np.sin(np.linspace(0, math.pi, 26)) ** .35
    car.add('chrome' if large else 'trim', rod(S + N * (.006 + .042 * k)[:, None], .013))
    if large:
        car.strip('side', q.side([(.86, .475), (-.90, .475)]), .020, 'chrome', .002, .006, 40)
        for z in (.20,):
            car.add('trim', soft_box((.93, 0, .335), (.17, 1.75, .045), .3, n=40))
    mirror_pod(car, float(q.y(.640)), float(q.z(1.065)), .21, .16)
    for y, z in ((-.200, .905), (-1.020, .920)):
        door_pull(car, float(q.y(y)), float(q.z(z)), .20, 'chrome' if large else 'paint')
    rows = [(float(q.y(.04)), .80, (.38,), .52), (float(q.y(-.82)), .80, (0, .46), .46)]
    if large:
        rows.append((float(q.y(-1.45)), .84, (0, .46), .46))
    cabin(car, float(q.y(.82)), float(q.z(1.06)), rows, floor=.48, half=.74, back=float(q.y(-1.95)))
    badge(car, float(q.z(.755)), float(q.z(1.010 if large else .955)))
    fin(car, float(q.y(-1.70)))
    return car.build(name)


def badge(car, front, back=None, r=.044):
    """A plain round badge on the grille and the boot."""
    for end, z, k in (('front', front, 1), ('back', back, .8)):
        p, _ = car.hit(end, 0, z)
        s = 1 if end == 'front' else -1
        o, d = p + np.array([0, s * .004, 0]), np.array([0, s, 0.0])
        car.add('chrome', lathe(o, d, [(r * k, -.03), (r * k, .003), (r * k * .93, .007), (r * k * .80, .004)], 40), mirror=False)
        car.add('trim', lathe(o, d, [(r * k * .80, .003), (0, .003)], 32), mirror=False)
        car.add('chrome', plate(o + d * .005, r * k * .22, r * k * 1.1, .006, .002), mirror=False)


def fin(car, y):
    """The small aerial at the back of the roof."""
    p, _ = car.hit('top', 0, y)
    rows = []
    for t in np.linspace(0, 1, 6):
        a = np.linspace(0, 2 * math.pi, 16, endpoint=False)
        rows.append(np.stack([np.cos(a) * .022 * (1 - t) ** .6 + 0 * a, y + np.sin(a) * .075 * (1 - t * .75) - .05 * t, 0 * a + p[2] - .006 + t * .062], -1))
    car.add('paint', tube_sheet(np.array(rows)), mirror=False)


def trim_arch(car, y, z, r, w):
    """A black band on the skin round a wheel opening."""
    P, ok = car.view(car.skin, 'side')
    f = np.where(ok & (car.skin.V[:, 0] > .5), np.hypot(P[:, 0] - y, P[:, 1] - z) - r - w, .5)
    band, car.skin = car.skin.split(f)
    car.add('trim', band.moved(.004), band.moved(.004).wall(.008))


# ------------------------------------------------------------------ 5. minibus
def minibus(name='minibus'):
    ys = [-2.66, -2.62, -2.56, -2.46, -2.26, -1.58, -.85, -.05, .72, 1.16, 1.56, 1.92, 2.14, 2.34, 2.52, 2.64]
    lines = dict(
        top=[(-2.66, 0, 1.090), (-2.62, 0, 1.300), (-2.56, 0, 1.700), (-2.46, 0, 2.020), (-2.26, 0, 2.105), (-1.58, 0, 2.140), (-.85, 0, 2.150), (-.05, 0, 2.150), (.72, 0, 2.130), (1.16, 0, 2.070), (1.56, 0, 1.840), (1.92, 0, 1.530), (2.14, 0, 1.320), (2.34, 0, 1.205), (2.52, 0, 1.110), (2.64, 0, .960)],
        rail=[(-2.66, .760, 1.080), (-2.62, .755, 1.290), (-2.56, .740, 1.680), (-2.46, .730, 1.975), (-2.26, .735, 2.050), (-1.58, .745, 2.080), (-.05, .750, 2.090), (.72, .750, 2.070), (1.16, .755, 2.010), (1.56, .775, 1.790), (1.92, .795, 1.490), (2.14, .800, 1.290), (2.34, .770, 1.178), (2.52, .690, 1.082), (2.64, .600, .945)],
        belt=[(-2.66, .845, 1.060), (-2.62, .870, 1.180), (-2.56, .884, 1.235), (-2.26, .898, 1.240), (-.05, .904, 1.235), (1.16, .902, 1.225), (1.92, .892, 1.195), (2.14, .880, 1.165), (2.34, .845, 1.105), (2.52, .775, 1.020), (2.64, .690, .900)],
        shoulder=[(-2.66, .880, 1.000), (-2.62, .910, 1.080), (-2.56, .928, 1.110), (-2.26, .945, 1.118), (-.05, .950, 1.115), (1.16, .948, 1.105), (1.92, .940, 1.070), (2.14, .928, 1.035), (2.34, .892, .975), (2.52, .825, .895), (2.64, .745, .800)],
        waist=[(-2.66, .885, .800), (-2.62, .915, .805), (-2.26, .948, .810), (-.05, .953, .805), (1.16, .952, .800), (1.92, .945, .780), (2.14, .934, .755), (2.34, .900, .715), (2.52, .838, .665), (2.64, .765, .620)],
        sill=[(-2.66, .865, .460), (-2.62, .895, .450), (-2.26, .930, .420), (-.05, .940, .380), (1.16, .940, .378), (1.92, .930, .380), (2.14, .918, .385), (2.34, .885, .392), (2.52, .825, .402), (2.64, .755, .415)],
        corner=[(-2.66, .800, .340), (-2.62, .835, .315), (-2.26, .870, .275), (-.05, .890, .240), (1.16, .890, .240), (1.92, .875, .250), (2.14, .860, .258), (2.34, .830, .270), (2.52, .775, .285), (2.64, .710, .305)])
    nose = [0, -.010, -.050, -.150, -.150, -.115, -.100, -.130, -.050, -.010, 0]
    tail = [.00, .002, .010, .050, .055, .045, .040, .080, .050, .030, .03]
    car = Car(ys, cage(np.array(ys), lines, nose, tail), crease=[('row', 2, .30), ('row', 3, .35), ('row', 4, .50), ('row', 5, .35), ('row', 6, .50)])
    F, B_, R = 1.66, -1.50, .356
    for y in (F, B_):
        car.arch(y, R, R + .024)
        wheel(car, .940, y, R, .225, rim=.245, spokes=8, style='wide')

    # glass
    car.window('top', [(0, 2.115), (.745, 2.095), (.695, 1.215), (0, 1.215)], .06, only=lambda V: V[:, 2] > 1.2)
    car.window('back', [(0, 1.320), (.740, 1.320), (.690, 1.930), (0, 1.940)], .07, only=lambda V: V[:, 1] < -2.3)
    side = [(1.985, 1.262), (-2.470, 1.300), (-2.440, 1.900), (-2.300, 1.985), (.72, 2.000), (1.060, 1.955), (1.500, 1.730)]
    post = lambda y, w: ((y, 1.1), (y, 2.2), w)
    car.window('side', side, .045, only=lambda V: (V[:, 2] > 1.2) & (V[:, 0] > .4), posts=[post(.86, .040), post(-.25, .030), post(-1.36, .030), post(1.62, .012)])
    wiper(car, (.10, 2.10), (.58, 1.88))

    # front
    car.pocket('front', [(0, .800), (.470, .812), (.520, .905), (0, .925)], .02, .07, lip=.010)
    for z in (.835, .868, .898):
        car.strip('front', [(0, z), (.480, z)], .014, 'chrome', -.010)
    car.pocket('front', [(.545, .790), (.760, .800), (.800, .960), (.700, .975), (.560, .915)], .022, .06, cover='cover')
    lamp_eye(car, .632, .855, .028)
    lamp_eye(car, .715, .885, .024)
    car.strip('front', [(.570, .905), (.700, .955), (.785, .945)], .008, 'light', -.008)
    car.pocket('front', [(0, .420), (.560, .430), (.620, .585), (0, .585)], .025, .08)
    for z in (.460, .500, .540):
        car.strip('front', [(0, z), (.560, z)], .012, 'trim', -.012)
    car.pocket('front', [(.655, .470), (.745, .485), (.745, .575), (.665, .565)], .02, .03)
    lamp_eye(car, .703, .522, .026, .022)
    number_plate(car, .690)

    # back
    lens = car.cut('back', [(.775, .820), (.878, .825), (.860, 1.240), (.790, 1.240)], .02)
    car.add('red', lens.moved(.0015), lens.moved(.0015).wall(.010))
    car.strip('back', [(.825, 1.080), (.822, 1.210)], .040, 'amber', .002, .003, 8)
    number_plate(car, .930, 'back')
    car.strip('back', [(0, 1.080), (.50, 1.080)], .026, 'chrome', .004)
    car.add('red', car.cut('back', [(.640, .500), (.760, .505), (.760, .533), (.640, .528)], .01))

    # shut lines: front door, sliding door with its rail, tailgate, bonnet
    car.seam('side', [(1.905, 1.25), (1.930, 1.05, .1), (1.300, .80, .25), (1.230, .420, .08), (.850, .420, .05), (.845, 1.26)], only=lambda V: V[:, 2] < 1.27)
    car.seam('side', [(.845, 1.26), (.850, .420, .05), (-.300, .420, .05), (-.305, 1.27)], only=lambda V: V[:, 2] < 1.28)
    car.seam('side', [(-.305, 1.130), (-2.05, 1.135)], .006, .012)
    car.seam('back', [(0, .600), (.700, .600, .06), (.745, .80, .05), (.750, 1.30)], only=lambda V: V[:, 1] < -2.4)
    car.seam('top', [(.800, 2.13), (.760, 2.38, .1), (.50, 2.545, .2), (0, 2.590)], only=lambda V: V[:, 2] > .93)
    car.lower([(-3, .47), (-2.0, .40), (-1.0, .335), (1.2, .335), (2.0, .34), (3, .345)])
    mirror_pod(car, 1.93, 1.235, .20, .24)
    door_pull(car, .985, 1.020)
    door_pull(car, .690, 1.020)
    rows = [(1.08, .92, (.42,), .52)] + [(y, .90, (.08, .60), .44) for y in (.12, -.68, -1.48)]
    cabin(car, 1.86, 1.20, rows, floor=.55, half=.80, back=-2.35, wheel_y=1.55)
    badge(car, .868, 1.02)
    return car.build(name)


CARS = {
    'saloon': saloon,
    'executive': lambda: saloon('executive', True),
    'suv': suv,
    'large': lambda: suv('large', True),
    'minibus': minibus,
}
