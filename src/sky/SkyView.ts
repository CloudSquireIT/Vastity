import { SurfaceTerrain } from './terrain';
import { SkyOverlay } from './skyOverlay';
import { CORNERS_HTML } from '../ui/marker';
// Vista "Cielo": planetario in tempo reale dalla Terra o da altri mondi.
import * as THREE from 'three';
import { Background } from '../render/background';
import { BodySprite } from '../render/bodies';
import { Place, SkyFrame, V3, bodyAxes, bodyById, horToEqj, placeById, skyFrame, v3 } from '../astro/astro';
import { inView, managedTexture, setViewCamera, texNeed } from '../core/textures';
import { deepForMessier, deepObjects } from '../data/deep';
import { LOOKS, bodySphere, needPlanet, planetMaterial, ringMaterial } from '../render/planet';
import { damp, smoothstep } from '../core/motion';
import { magvar } from 'magvar';
import { Motion, MotionSample, native } from '../core/native';

/** Campo visivo minimo: circa 30″, abbastanza per vedere gli anelli di Saturno. */
const MIN_FOV = 0.008;
/** Punti dell'orbita della ISS sul cielo: ±15 minuti, uno ogni 15 secondi. */
const ISS_ORBIT_N = 60, ISS_ORBIT_STEP = 15e3;
/** Distanza (in unità della scena) a cui si disegna il modello della ISS: vicina, per una buona precisione di profondità. */
const ISS_D = 2;
/** Zoom minimo (campo più ampio): da qui parte sempre la vista. */
const MAX_FOV = 75;
const TEXTURED = new Set(['sun', 'mercury', 'venus', 'earth', 'moon', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune']);
import { constellations, messier, messierName, radecToVec, starAppMag, starName, stars } from '../data/catalog';
import { ObjRef, SMALL_LOCAL, refDirection, sameRef } from '../features/objects';
import { smallBodies, smallName, smallState } from '../data/smallbodies';
import { MoonFeature, moonFeatures } from '../features/moonAtlas';
import { IssLook, issLook, loadISS, satLook } from '../features/iss';
import { buildModel, craftModel } from '../space/smallBodies';
import { CRAFT, leoSatrecs } from '../data/ephem';
import { bus, saveSettings, simDate, state } from '../state';
import { LabelLayer } from '../ui/labels';
import { tx } from '../i18n';
import { PointerHandlers } from '../ui/pointer';
import { focusObj } from '../ui/dom';

const D2R = Math.PI / 180;

const domeVert = /* glsl */ `
varying vec3 vDir;
void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;
const domeFrag = /* glsl */ `
uniform vec3 uSun;
uniform float uSunAlt;
uniform vec3 uDay;
uniform float uHasAtm;
uniform float uPollution;
varying vec3 vDir;
void main() {
  vec3 v = normalize(vDir);
  float h = uSunAlt;
  float day = smoothstep(-8.0, 12.0, h);
  float tw = exp(-pow((h + 3.0) / 7.0, 2.0));
  float up = max(v.y, 0.0);
  float hor = pow(1.0 - up, 4.0);
  // sotto l'orizzonte è notte: sfumatura dal colore dell'orizzonte al blu notte
  float under = smoothstep(0.03, -0.22, v.y);
  float cosS = dot(v, uSun);
  vec3 night = vec3(0.026, 0.04, 0.095);
  vec3 zen = mix(night, uDay * 0.55, day);
  vec3 horizon = mix(night * 1.7, mix(uDay, vec3(1.0), 0.45) * 0.95, day);
  vec3 c = mix(zen, horizon, hor);
  float sunSide = pow(max(cosS, 0.0), 3.0);
  c += vec3(1.0, 0.45, 0.18) * tw * (0.15 + 0.85 * sunSide) * hor * 0.9;
  c += vec3(0.25, 0.15, 0.35) * tw * 0.12 * (1.0 - hor);
  // cintura di Venere: fascia rosata dal lato opposto al Sole, sopra l'ombra della Terra
  float anti = pow(max(-cosS, 0.0), 1.5);
  c += vec3(0.6, 0.32, 0.45) * tw * anti * smoothstep(0.02, 0.12, up) * (1.0 - smoothstep(0.12, 0.35, up)) * 0.5;
  c = mix(c, c * vec3(0.55, 0.6, 0.85), tw * anti * (1.0 - smoothstep(0.0, 0.08, up)) * 0.6);
  // alone dorato attorno al Sole basso sull'orizzonte
  c += vec3(1.0, 0.55, 0.22) * tw * pow(max(cosS, 0.0), 10.0) * 0.55;
  c += vec3(1.0, 0.9, 0.75) * pow(max(cosS, 0.0), 64.0) * (day * 0.6 + tw * 0.4);
  c += vec3(0.09, 0.07, 0.05) * uPollution * hor * (1.0 - day);
  vec3 nightBelow = night * 0.85 + vec3(0.02, 0.025, 0.05) * exp(v.y * 14.0);
  c = mix(c, nightBelow, under);
  gl_FragColor = vec4(c * uHasAtm, 1.0);
}
`;
const groundFrag = /* glsl */ `
uniform vec3 uColor;
uniform float uLight;
uniform float uAlpha;
varying vec3 vDir;
void main() {
  vec3 v = normalize(vDir);
  float d = -v.y;
  // velo trasparente: si intuisce il suolo, ma sotto continua il cielo
  vec3 tint = mix(vec3(0.01, 0.016, 0.04), uColor * 0.35, 0.35);
  float a = uAlpha * (0.25 + 0.55 * smoothstep(0.0, 0.9, d));
  float rim = exp(-d * 90.0);
  vec3 c = tint * a + vec3(0.35, 0.5, 0.8) * rim * (0.3 - uLight * 0.15);
  gl_FragColor = vec4(c, a);
}
`;

export interface CenterHit { ref: ObjRef; sep: number }

export class SkyView {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(60, 1, 0.1, 5000);
  celestial = new THREE.Group();
  frame!: SkyFrame;
  place: Place = placeById('earth');
  selected: ObjRef | null = null;
  ar = false;
  /** Video della fotocamera (realtà aumentata): il campo visivo del cielo deve combaciare con l'obiettivo. */
  arVideo: HTMLVideoElement | null = null;
  /** Campo visivo verticale (gradi) che coincide con la fotocamera mostrata a tutto schermo (object-fit: cover).
   *  Obiettivo principale degli smartphone: circa 26 mm equivalenti, cioè ~67° sul lato lungo del sensore 4:3. */
  private arFov() {
    const v = this.arVideo, w = Math.max(1, this.w), hh = Math.max(1, this.h);
    const LONG = 67 * D2R;
    let vw = v?.videoWidth || 0, vh = v?.videoHeight || 0;
    if (!vw || !vh) { vw = w >= hh ? 4 : 3; vh = w >= hh ? 3 : 4; }
    const k = Math.tan(LONG / 2) / (Math.max(vw, vh) / 2); // tangente per pixel del video
    const scale = Math.max(w / vw, hh / vh); // object-fit: cover
    return 2 * Math.atan(k * (hh / scale) / 2) / D2R;
  }

  private sprites = new Map<string, BodySprite>();
  /** Modelli 3D (sfere con texture, anelli) per i corpi abbastanza grandi sullo schermo. */
  private meshes = new Map<string, { mesh: THREE.Mesh; mat: THREE.ShaderMaterial; ring?: THREE.Mesh }>();
  private sphereGeo = bodySphere(192);
  private m4 = new THREE.Matrix4();
  private vA = new THREE.Vector3();
  private vB = new THREE.Vector3();
  private vC = new THREE.Vector3();
  private vD = new THREE.Vector3();
  private issSprite = new BodySprite(3);
  /** ISS in 3D (lo stesso modello NASA della navicella), in scala e orientamento reali; compare zoomando. */
  private issHolder = new THREE.Group();
  private issModel: THREE.Object3D | null = null;
  private issModelLoading = false;
  private issSun = new THREE.DirectionalLight(0xffffff, 2.6);
  private issAmb = new THREE.AmbientLight(0x8a9ac0, 0.3);
  /** Luce riflessa dalla Terra: dal basso (cioè dal lato di chi guarda), illumina la pancia dei satelliti. */
  private earthShine = new THREE.DirectionalLight(0x9fb8e0, 0);
  private issL: IssLook | null = null;
  private issVel: V3 = [0, 0, 1];
  /** Orbita della ISS sul cielo (±15 minuti): visibile solo zoomando abbastanza. */
  private issOrbit: THREE.Line;
  private issOrbitAt = 0;
  private issOrbitReal = 0;
  /** Dimensione apparente della ISS in px CSS (per tocchi e anello di selezione). */
  private issPx = 0;
  /**
   * Gli altri satelliti in orbita bassa (Tiangong, Hubble): come la ISS, da puntino a modello 3D in scala e
   * assetto reali quando lo zoom li ingrandisce abbastanza. Il punto e il nome restano quelli del cielo 2D.
   */
  private leo = CRAFT.filter((c) => c.kind === 'leo' && c.id !== 'iss').map((c) => ({
    id: c.id, sizeKm: c.sizeKm, holder: new THREE.Group(), model: null as THREE.Object3D | null, loading: false,
    look: null as IssLook | null, dir: null as V3 | null, vel: [0, 0, 1] as V3, px: 0,
  }));
  private dome: THREE.Mesh;
  private ground: THREE.Mesh;
  private domeMat: THREE.ShaderMaterial;
  private groundMat: THREE.ShaderMaterial;
  private labels: LabelLayer<ObjRef>;
  private ring: HTMLDivElement;
  private arrow: HTMLDivElement;
  private yaw = 0;      // azimut (rad) da Nord verso Est
  private pitch = 0.5;  // altezza (rad)
  private fov = 75;
  private vYaw = 0;
  private vPitch = 0;
  /** Obiettivi verso cui la camera si muove in modo morbido. */
  private tYaw = 0;
  private tPitch = 0.5;
  private tFov = MAX_FOV;
  private slewing = false;
  /** Oggetto inseguito durante lo spostamento (si aggiorna se il tempo scorre). */
  private trackRef: ObjRef | null = null;
  /** Selezione "agganciata": dopo uno zoom la vista resta centrata sull'oggetto selezionato e lo segue. */
  private lockSel = false;
  private groundAlpha = 0.78;
  skyOverlay!: SkyOverlay;
  terrain = new SurfaceTerrain();
  private gyroQ = new THREE.Quaternion();
  private gyroHas = false;
  private alphaOffset: number | null = null;
  private brightNamed: number[] = [];
  private consCenters: { id: string; name: string; dir: V3 }[] = [];
  private issDir: V3 | null = null;
  private w = 1;
  private h = 1;
  private tmp = new THREE.Vector3();
  private tmp2 = new THREE.Vector3();
  private tmp3 = new THREE.Vector3();
  private tm4 = new THREE.Matrix4();
  private obsV = new THREE.Vector3();
  private zeroV = new THREE.Vector3();
  private m3 = new THREE.Matrix3();
  private m3b = new THREE.Matrix3();
  private time = 0;

  constructor(private bg: Background, overlay: HTMLElement) {
    this.camera.rotation.order = 'YXZ';
    this.celestial.matrixAutoUpdate = false;
    this.scene.add(this.celestial);
    this.scene.add(this.camera);

    this.domeMat = new THREE.ShaderMaterial({
      vertexShader: domeVert, fragmentShader: domeFrag, side: THREE.BackSide, depthTest: false, depthWrite: false,
      uniforms: { uSun: { value: new THREE.Vector3() }, uSunAlt: { value: -30 }, uDay: { value: new THREE.Color() }, uHasAtm: { value: 1 }, uPollution: { value: 0 } },
    });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1500, 48, 32), this.domeMat);
    this.dome.renderOrder = -10;
    this.dome.frustumCulled = false;
    this.scene.add(this.dome);

    this.groundMat = new THREE.ShaderMaterial({
      vertexShader: domeVert, fragmentShader: groundFrag, side: THREE.BackSide, depthTest: false, depthWrite: false, transparent: true,
      uniforms: { uColor: { value: new THREE.Color() }, uLight: { value: 0 }, uAlpha: { value: 1 } },
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    });
    this.ground = new THREE.Mesh(new THREE.SphereGeometry(800, 48, 16, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), this.groundMat);
    this.ground.renderOrder = 10;
    this.ground.frustumCulled = false;
    this.scene.add(this.ground);
    this.scene.add(this.terrain.mesh, this.terrain.far.mesh);

    this.issSprite.mesh.visible = false;
    this.celestial.add(this.issSprite.mesh);
    this.issHolder.visible = false;
    this.issHolder.renderOrder = 5;
    this.celestial.add(this.issHolder, this.issSun, this.issSun.target, this.issAmb, this.earthShine, this.earthShine.target);
    for (const c of this.leo) { c.holder.visible = false; c.holder.renderOrder = 5; this.celestial.add(c.holder); }
    {
      const n = ISS_ORBIT_N * 2 + 1;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
      geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
      this.issOrbit = new THREE.Line(geo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: true }));
      this.issOrbit.frustumCulled = false;
      this.issOrbit.renderOrder = 3;
      this.issOrbit.visible = false;
      this.celestial.add(this.issOrbit);
    }
    loadISS().catch(() => undefined);

    this.labels = new LabelLayer<ObjRef>(overlay);
    this.labels.onPick = (r) => this.select(r);
    this.skyOverlay = new SkyOverlay(overlay);
    this.skyOverlay.onPick = (r) => this.select(r);
    this.ring = document.createElement('div');
    this.ring.className = 'sel-ring ticks';
    this.ring.innerHTML = CORNERS_HTML;
    this.arrow = document.createElement('div');
    this.arrow.className = 'sel-arrow';
    this.arrow.innerHTML = '<svg viewBox="0 0 24 24"><path d="M12 3l7 12h-14z"/></svg><span></span>';
    overlay.append(this.ring, this.arrow);

    this.setPlace(state.placeId);
    bus.on('settings', () => this.refreshLists());
  }

  attach() { this.celestial.add(this.bg.group); this.labels.el.style.display = ''; }
  detach() { this.skyOverlay.clear(); this.skyOverlay.svg.style.display = 'none'; this.labels.clear(); this.labels.el.style.display = 'none'; this.ring.style.display = 'none'; this.arrow.style.display = 'none'; }

  setPlace(id: string, at?: { lat: number; lon: number; sub?: string }) {
    const base = placeById(id);
    // atterraggio dalla navicella: stesso mondo, ma nel punto esatto sotto la navicella
    this.place = at ? { ...base, lat: at.lat, lon: at.lon, sub: at.sub ?? base.sub } : base;
    state.placeId = this.place.id;
    const world = this.place.world ?? this.place.id;
    this.terrain.setWorld(this.place.exo ? (this.place.id.startsWith('trappist') ? 'trappist' : 'proxima') : world,
      Math.round(((this.place.lat ?? 0) + 91) * 1000 + ((this.place.lon ?? 0) + 181) * 7),
      this.place.lat != null && this.place.lon != null && !this.place.exo ? { lat: this.place.lat, lon: this.place.lon } : undefined);
    this.frame = skyFrame(this.place, simDate());
    this.refreshLists();
    bus.emit('place');
  }

  private refreshLists() {
    const obs = this.frame.observerPc;
    const cand: { i: number; m: number }[] = [];
    for (let i = 0; i < stars.count; i++) {
      const ni = stars.name[i];
      if (ni < 0 || !stars.names[ni][0]) continue;
      const dx = stars.pos[i * 3] - obs[0], dy = stars.pos[i * 3 + 1] - obs[1], dz = stars.pos[i * 3 + 2] - obs[2];
      const d = Math.hypot(dx, dy, dz);
      if (d < 0.01) continue;
      cand.push({ i, m: stars.absmag[i] + 5 * Math.log10(d) - 5 });
    }
    cand.sort((a, b) => a.m - b.m);
    this.brightNamed = cand.slice(0, 60).map((c) => c.i);
    this.consCenters = constellations.map((c) => {
      const ids = this.bg.lineStars.get(c.id) ?? [];
      let s: V3 = [0, 0, 0];
      for (const i of ids) s = v3.add(s, v3.norm([stars.pos[i * 3] - obs[0], stars.pos[i * 3 + 1] - obs[1], stars.pos[i * 3 + 2] - obs[2]]));
      const dir = ids.length ? v3.norm(s) : radecToVec(c.c[0], c.c[1]);
      return { id: c.id, name: c.name, dir };
    });
  }

  resize(w: number, h: number) {
    this.w = w; this.h = h;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  // --- orientamento ---------------------------------------------------------
  get zoomFov() { return this.fov; }
  /** Zoom 0 (campo più ampio) … 1 (massimo ingrandimento), scala logaritmica. */
  /**
   * Zoom massimo: con un pianeta o la Luna selezionati si arriva fino a quando riempie quasi lo schermo
   * (Urano, Nettuno, Marte… da vicino), altrimenti il limite del telescopio.
   */
  private minFov() {
    const sel = this.selected;
    if (sel?.kind === 'body') {
      const b = this.frame.bodies.find((x) => x.id === sel.id);
      if (b && !b.isStar) return Math.min(MIN_FOV, Math.max(0.0004, (b.angRadius * 2 * 1.25) / D2R));
    }
    // la ISS è piccola ma vicina: si ingrandisce fino a riempire metà dello schermo
    if (sel?.kind === 'iss' && this.issL) return Math.min(MIN_FOV * 4, Math.max(0.002, (0.109 / this.issL.rangeKm) * 2 / D2R));
    // Tiangong e Hubble: lo stesso, fino a riempire metà dello schermo
    const lc = sel?.kind === 'craft' ? this.leo.find((c) => c.id === sel.id && c.look) : undefined;
    if (lc?.look) return Math.min(MIN_FOV * 4, Math.max(0.0003, (lc.sizeKm / lc.look.rangeKm) * 2 / D2R));
    return MIN_FOV;
  }
  get zoom() { return Math.log(this.tFov / MAX_FOV) / Math.log(this.minFov() / MAX_FOV); }
  set zoom(z: number) {
    const f = MAX_FOV * Math.pow(this.minFov() / MAX_FOV, Math.max(0, Math.min(1, z)));
    if (f < this.tFov - 1e-6) this.aimSelection();
    this.slewing = false; this.tFov = f;
  }
  /** Ingrandendo con un oggetto selezionato non serve mirare: la vista si centra da sola su di lui. */
  private aimSelection() {
    if (this.selected && !state.gyro && this.dirOf(this.selected)) this.lockSel = true;
  }
  get magnification() { return 60 / this.fov; }
  get viewAz() { return ((this.yaw / D2R) % 360 + 360) % 360; }
  get viewAlt() { return this.pitch / D2R; }

  /** Direzione EQJ al centro dello schermo. */
  viewDirEqj(): V3 {
    const f = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);
    const m = this.celestial.matrix.clone().invert();
    f.applyMatrix4(m).normalize();
    return [f.x, f.y, f.z];
  }

  lookAtEqj(dir: V3, animate = true, fov?: number) {
    const v = new THREE.Vector3(...dir).applyMatrix4(this.celestial.matrix).normalize();
    const alt = Math.asin(v.y);
    let az = Math.atan2(v.x, -v.z);
    const y0 = this.yaw;
    while (az - y0 > Math.PI) az -= 2 * Math.PI;
    while (az - y0 < -Math.PI) az += 2 * Math.PI;
    this.tYaw = az; this.tPitch = alt; if (fov) this.tFov = fov;
    if (animate) this.slewing = true;
    else { this.yaw = az; this.pitch = alt; if (fov) this.fov = fov; }
  }

  /** Atterraggio su un nuovo mondo: la vista parte dal basso e sale verso il cielo. */
  landIn() { this.slewing = true; this.pitch = Math.max(-1.2, this.tPitch - 1.0); this.fov = Math.min(110, this.fov * 1.35); }

  /** Inquadratura attuale (per riprendere dopo il background). */
  viewState() { return { yaw: this.tYaw, pitch: this.tPitch, fov: this.tFov }; }
  restoreView(v: { yaw: number; pitch: number; fov: number }) {
    this.yaw = this.tYaw = v.yaw; this.pitch = this.tPitch = v.pitch; this.fov = this.tFov = v.fov;
  }

  setView(azDeg: number, altDeg: number, fov: number) {
    this.yaw = this.tYaw = azDeg * D2R; this.pitch = this.tPitch = altDeg * D2R; this.fov = this.tFov = fov;
  }

  centerOn(ref: ObjRef) {
    this.frame = skyFrame(this.place, simDate());
    this.applyFrame();
    const d = this.dirOf(ref);
    if (!d) return;
    this.trackRef = ref;
    // si parte sempre dallo zoom minimo: l'utente ingrandisce con lo slider
    this.lookAtEqj(d, true, MAX_FOV);
  }

  select(ref: ObjRef | null) {
    this.selected = ref;
    if (!ref) this.lockSel = false;
    bus.emit('select', ref);
  }

  // --- giroscopio -----------------------------------------------------------
  // Si usano direttamente gli eventi del browser/WebView (anche nell'app nativa): solo così
  // iOS dà la bussola vera (webkitCompassHeading) e Android l'orientamento assoluto.
  /** Ultimo problema dei sensori: 'denied' (permesso negato), 'blocked' (anteprima incorporata), 'none'. */
  gyroError: 'denied' | 'blocked' | 'none' | '' = '';
  private gyroEvents = 0;
  private absSeen = false;
  private offSamples: number[] = [];
  get gyroLive() { return this.gyroHas; }
  private onOrientAbs = (e: DeviceOrientationEvent) => { if (this.nativeOk) return; if (e.alpha != null) { this.absSeen = true; this.onOrient(e, true); } };
  private onOrientRel = (e: DeviceOrientationEvent) => { if (this.nativeOk) return; if (!this.absSeen) this.onOrient(e, !!e.absolute); };
  /** Sensori nativi di iOS (Core Motion, nord geografico già corretto): più stabili e precisi degli eventi web. */
  private nativeOk = false;
  private nativeSub: { remove: () => void } | null = null;
  /** Qualità della bussola: 'good', 'fair', 'poor' (serve la calibrazione a 8) o '' se sconosciuta. */
  compassQuality: 'good' | 'fair' | 'poor' | '' = '';
  /** true se la direzione è agganciata al nord (si può allineare su un astro). */
  get compassAbsolute() { return this.nativeOk || this.absSeen || this.alphaOffset != null; }
  private setQuality(q: 'good' | 'fair' | 'poor') {
    if (q === this.compassQuality) return;
    const was = this.compassQuality;
    this.compassQuality = q;
    if (q === 'poor' && was !== 'poor') bus.emit('compass-poor');
  }
  /** Declinazione magnetica del luogo (gradi, + = nord magnetico a est del nord vero), modello WMM2025. */
  private declKey = '';
  private declVal = 0;
  get declination() {
    const l = state.location, k = `${l.lat.toFixed(1)},${l.lon.toFixed(1)}`;
    if (k !== this.declKey) {
      this.declKey = k;
      try { this.declVal = magvar(l.lat, l.lon, Math.max(0, (l.height || 0) / 1000)); } catch { this.declVal = 0; }
      if (!isFinite(this.declVal)) this.declVal = 0;
    }
    return this.declVal;
  }
  private onNative = (d: MotionSample) => {
    if (!state.gyro) return;
    this.nativeOk = true;
    this.gyroEvents++;
    // righe: est, nord, alto espressi nel sistema del telefono = matrice telefono → terra (W3C);
    // da lì gli angoli alpha/beta/gamma con la stessa convenzione degli eventi del browser
    const R = [d.e, d.n, d.u];
    const alpha = Math.atan2(-R[0][1], R[1][1]) / D2R;
    const beta = Math.asin(Math.max(-1, Math.min(1, R[2][1]))) / D2R;
    const gamma = Math.atan2(-R[2][0], R[2][2]) / D2R;
    this.setQuality(d.cal >= 2 ? 'good' : d.cal === 1 ? 'fair' : 'poor');
    this.applyOrient({ alpha, beta, gamma } as DeviceOrientationEvent, alpha, 'true');
  };
  private onOrient(e: DeviceOrientationEvent, absolute: boolean) {
    if (e.alpha == null || e.beta == null || e.gamma == null) return;
    this.gyroEvents++;
    const alpha = e.alpha;
    if (absolute) {
      // Android: orientamento assoluto riferito al nord magnetico
      return this.applyOrient(e, alpha, 'mag');
    }
    const heading = (e as any).webkitCompassHeading as number | undefined;
    const acc = (e as any).webkitCompassAccuracy as number | undefined;
    if (heading != null && !isNaN(heading)) {
      if (acc != null && acc >= 0) this.setQuality(acc <= 12 ? 'good' : acc <= 30 ? 'fair' : 'poor');
      // iOS: alpha è relativo al punto di partenza; lo agganciamo al nord della bussola con un
      // offset filtrato (mediana di più letture, poi correzioni lente; scarta i salti di gimbal).
      // Direzione della fotocamera posteriore dagli angoli relativi (esempio delle specifiche W3C):
      // webkitCompassHeading è il nord di quella stessa direzione, comunque si tenga il telefono.
      const b = e.beta * D2R, g = e.gamma * D2R, z = alpha * D2R;
      const vx = -Math.cos(z) * Math.sin(g) - Math.sin(z) * Math.sin(b) * Math.cos(g);
      const vy = -Math.sin(z) * Math.sin(g) + Math.cos(z) * Math.sin(b) * Math.cos(g);
      const usable = Math.hypot(vx, vy) >= 0.3; // fotocamera quasi verticale: bussola inaffidabile
      const good = acc == null || acc < 0 || acc <= 30;
      if (usable && good) {
        const relHeading = Math.atan2(vx, vy) / D2R;
        const off = wrap180(relHeading - heading);
        if (this.alphaOffset == null) {
          this.offSamples.push(off);
          if (this.offSamples.length >= 12) this.alphaOffset = circMedian(this.offSamples);
        } else {
          const d = wrap180(off - this.alphaOffset);
          // correzioni lente e solo con una bussola affidabile
          if (Math.abs(d) < 25 && (acc == null || acc < 0 || acc <= 20)) this.alphaOffset = wrap180(this.alphaOffset + d * 0.03);
        }
      }
    }
    this.applyOrient(e, alpha, this.alphaOffset != null ? 'mag' : 'rel');
  }
  /** frame: 'rel' = direzione arbitraria, 'mag' = nord magnetico, 'true' = nord geografico. */
  private applyOrient(e: DeviceOrientationEvent, alpha: number, frame: 'rel' | 'mag' | 'true') {
    if (frame === 'mag') {
      if (this.alphaOffset != null && !this.absSeen) alpha += this.alphaOffset;
      // alpha cresce in senso antiorario: il nord vero è "declinazione" gradi a ovest di quello magnetico
      alpha -= this.declination;
    }
    if (frame !== 'rel') alpha += state.settings.compassTrim ?? 0;
    const orient = ((screen.orientation?.angle ?? (window as any).orientation ?? 0) * D2R);
    const euler = new THREE.Euler(e.beta! * D2R, alpha * D2R, -e.gamma! * D2R, 'YXZ');
    const q = new THREE.Quaternion().setFromEuler(euler);
    q.multiply(new THREE.Quaternion(-Math.sqrt(0.5), 0, 0, Math.sqrt(0.5)));
    q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -orient));
    // primo campione: salta direttamente lì invece di ruotare da lontano
    if (!this.gyroHas) this.camera.quaternion.copy(q);
    this.gyroQ.copy(q);
    this.gyroHas = true;
  }

  /** Descrizione della vista per i lettori di schermo: direzione, altezza e oggetti visibili. */
  describe(): string {
    const az = ((this.yaw / D2R) % 360 + 360) % 360, alt = Math.round(this.pitch / D2R);
    const pts = [tx('nord', 'north', 'nord', 'norte', 'Norden'), tx('nord-est', 'north-east', 'nord-est', 'noreste', 'Nordosten'), tx('est', 'east', 'est', 'este', 'Osten'), tx('sud-est', 'south-east', 'sud-est', 'sureste', 'Südosten'),
      tx('sud', 'south', 'sud', 'sur', 'Süden'), tx('sud-ovest', 'south-west', 'sud-ouest', 'suroeste', 'Südwesten'), tx('ovest', 'west', 'ouest', 'oeste', 'Westen'), tx('nord-ovest', 'north-west', 'nord-ouest', 'noroeste', 'Nordwesten')];
    const dir = pts[Math.round(az / 45) % 8];
    const names = this.labels.visibleNames(8);
    const where = alt > 80 ? tx('verso lo zenit', 'towards the zenith', 'vers le zénith', 'hacia el cénit', 'Richtung Zenit')
      : tx(`verso ${dir}, ${alt}° sopra l'orizzonte`, `towards the ${dir}, ${alt}° above the horizon`, `vers le ${dir}, ${alt}° au-dessus de l'horizon`, `hacia el ${dir}, ${alt}° sobre el horizonte`, `Richtung ${dir}, ${alt}° über dem Horizont`);
    return tx(`Cielo ${where}.`, `Sky ${where}.`, `Ciel ${where}.`, `Cielo ${where}.`, `Himmel ${where}.`) + (names.length ? ' ' + tx('Visibili: ', 'Visible: ', 'Visibles : ', 'Visibles: ', 'Sichtbar: ') + names.join(', ') + '.' : '');
  }

  /** Allineamento manuale: l'utente ha centrato davvero `ref` nel mirino; la differenza tra dove
   *  l'astro è e dove il telefono crede di guardare diventa la correzione della bussola. */
  alignOn(ref: ObjRef): number | null {
    const d = this.dirOf(ref);
    if (!d || !this.gyroHas) return null;
    const v = new THREE.Vector3(...d).applyMatrix4(this.celestial.matrix).normalize();
    const az = Math.atan2(v.x, -v.z) / D2R;
    const f = new THREE.Vector3(0, 0, -1).applyQuaternion(this.gyroQ);
    const cur = Math.atan2(f.x, -f.z) / D2R;
    const delta = wrap180(cur - az);
    // una differenza enorme vuol dire quasi sempre che si è inquadrato l'astro sbagliato
    if (Math.abs(delta) > 60) return NaN;
    state.settings.compassTrim = wrap180((state.settings.compassTrim ?? 0) + delta);
    saveSettings();
    return delta;
  }

  /** Accende/spegne "punta il telefono". La richiesta di permesso di iOS deve essere la prima
   *  cosa fatta dentro il tocco dell'utente, quindi niente await prima. */
  /** Chiede soltanto il permesso dei sensori (iOS), senza accendere la bussola. */
  async requestMotion(): Promise<boolean> {
    const DOE = (window as any).DeviceOrientationEvent;
    if (!DOE) return false;
    if (typeof DOE.requestPermission !== 'function') return true;
    try { return (await DOE.requestPermission()) === 'granted'; } catch { return false; }
  }

  async setGyro(on: boolean): Promise<boolean> {
    const w: any = window;
    if (on) {
      this.gyroError = '';
      const DOE = w.DeviceOrientationEvent;
      if (!DOE) { this.gyroError = 'none'; return false; }
      if (typeof DOE.requestPermission === 'function') {
        let r = 'denied';
        try { r = await DOE.requestPermission(); } catch { r = 'error'; }
        if (r !== 'granted') { this.gyroError = window.top !== window && r === 'error' ? 'blocked' : 'denied'; return false; }
      }
      this.alphaOffset = null;
      this.offSamples = [];
      this.gyroHas = false;
      this.absSeen = false;
      this.gyroEvents = 0;
      this.nativeOk = false;
      this.compassQuality = '';
      w.addEventListener('deviceorientationabsolute', this.onOrientAbs);
      w.addEventListener('deviceorientation', this.onOrientRel);
      state.gyro = true;
      if (native.isNative && native.platform === 'ios' && !this.nativeSub) {
        Motion.start().then(async (r) => {
          if (!r?.ok || !state.gyro) return;
          this.nativeSub = await Motion.addListener('motion', this.onNative);
        }).catch(() => { /* app senza il plugin: restano gli eventi del browser */ });
      }
      // nessun dato dopo 2,5 s: sensori assenti o bloccati (es. anteprima dentro un riquadro)
      setTimeout(() => {
        if (state.gyro && this.gyroEvents === 0) {
          this.gyroError = window.top !== window ? 'blocked' : 'none';
          this.setGyro(false);
          bus.emit('gyroFail', this.gyroError);
        }
      }, 2500);
    } else {
      w.removeEventListener('deviceorientationabsolute', this.onOrientAbs);
      w.removeEventListener('deviceorientation', this.onOrientRel);
      state.gyro = false;
      this.nativeSub?.remove(); this.nativeSub = null; this.nativeOk = false;
      if (native.isNative && native.platform === 'ios') Motion.stop().catch(() => {});
    }
    bus.emit('gyro');
    return true;
  }

  // --- input ----------------------------------------------------------------
  handlers(): PointerHandlers {
    const radPerPx = () => (this.fov * D2R) / this.h;
    return {
      down: () => { this.vYaw = this.vPitch = 0; this.slewing = false; this.trackRef = null; this.lockSel = false; this.tYaw = this.yaw; this.tPitch = this.pitch; },
      drag: (dx, dy) => {
        if (state.gyro) return;
        this.tYaw -= dx * radPerPx();
        this.tPitch = Math.max(-Math.PI / 2 + 0.01, Math.min(Math.PI / 2 - 0.01, this.tPitch + dy * radPerPx()));
      },
      dragEnd: (vx, vy) => { this.vYaw = -vx * radPerPx() * 60; this.vPitch = vy * radPerPx() * 60; },
      pinch: (s) => { if (s > 1) this.aimSelection(); this.slewing = false; this.tFov = Math.max(this.minFov(), Math.min(MAX_FOV, this.tFov / s)); },
      wheel: (d) => { if (d < 0) this.aimSelection(); this.slewing = false; this.tFov = Math.max(this.minFov(), Math.min(MAX_FOV, this.tFov * Math.exp(d * 0.0012))); },
      // la selezione resta finché non si ritocca lo stesso oggetto (toccare il vuoto non la toglie)
      tap: (x, y) => {
        const p = this.pick(x, y);
        if (!p) { bus.emit('tap-empty'); return; }
        if (this.selected && sameRef(p, this.selected)) this.select(null);
        else this.select(p);
      },
      doubleTap: (x, y) => {
        const p = this.pick(x, y);
        if (p) { this.select(p); this.centerOn(p); }
        else this.tFov = Math.max(this.minFov(), this.tFov / 2.5);
      },
    };
  }

  // --- proiezioni -----------------------------------------------------------
  /** Proietta una direzione EQJ sullo schermo (px CSS). */
  /** Posizione sullo schermo (px CSS) e raggio apparente di un oggetto, per la cartolina da condividere. */
  screenOf(ref: ObjRef): { x: number; y: number; r: number } | null {
    const d = this.dirOf(ref);
    if (!d) return null;
    const p = this.project(d);
    if (!p.front || p.x < 0 || p.y < 0 || p.x > this.w || p.y > this.h) return null;
    const b = ref.kind === 'body' ? this.frame.bodies.find((x) => x.id === ref.id) : undefined;
    const pxPerRad = this.h / (2 * Math.tan((this.fov * D2R) / 2));
    return { x: p.x, y: p.y, r: b ? b.angRadius * pxPerRad : 0 };
  }
  project(dir: V3): { x: number; y: number; front: boolean; alt: number } {
    const v = this.tmp.set(dir[0], dir[1], dir[2]).applyMatrix4(this.celestial.matrix);
    const alt = Math.asin(Math.max(-1, Math.min(1, v.y))) / D2R;
    v.multiplyScalar(1000).project(this.camera);
    return { x: (v.x * 0.5 + 0.5) * this.w, y: (-v.y * 0.5 + 0.5) * this.h, front: v.z < 1, alt };
  }

  private starDir(i: number): V3 {
    const o = this.frame.observerPc;
    return v3.norm([stars.pos[i * 3] - o[0], stars.pos[i * 3 + 1] - o[1], stars.pos[i * 3 + 2] - o[2]]);
  }

  private visibleAlt(_alt: number) { return true; }
  private groundOn() { return state.settings.ground && !this.ar; }

  pick(x: number, y: number): ObjRef | null {
    // gerarchia dei tocchi: con il campo largo i pianeti, la Luna e le stelle brillanti hanno
    // un'area di tocco più ampia; gli oggetti deboli diventano facili da toccare zoomando
    // lune e satelliti disegnati sopra il cielo: un tocco preciso su di loro vince
    for (const k of this.skyOverlay.hits) if (Math.hypot(k.x - x, k.y - y) < 14) return k.ref;
    let best: ObjRef | null = null;
    let bs = 30;
    const wide = Math.max(0, Math.min(1, (this.fov - 20) / 60));
    const consider = (ref: ObjRef, dir: V3, bonus: number, discPx = 0) => {
      const p = this.project(dir);
      if (!p.front || !this.visibleAlt(p.alt)) return;
      const dist = Math.hypot(p.x - x, p.y - y);
      const d = dist - Math.min(discPx, dist + discPx * 0.25) - bonus;
      if (d < bs) { bs = d; best = ref; }
    };
    const pxPerRad = this.h / (2 * Math.tan((this.fov * D2R) / 2));
    for (const b of this.frame.bodies) {
      if (b.id.startsWith('exo') || b.id === 'host') continue;
      // il disco intero è toccabile, non solo il centro
      consider({ kind: 'body', id: b.id }, b.dir, 12 + 14 * wide, b.angRadius * pxPerRad);
    }
    if (this.issDir) consider({ kind: 'iss' }, this.issDir, 8, this.issPx / 2);
    for (const c of this.leo) if (c.dir && c.px > 4) consider({ kind: 'craft', id: c.id }, c.dir, 6, c.px / 2);
    const lim = Math.max(this.magLimit(), this.dayFactor() > 0.3 ? 2.0 : -99);
    const o = this.frame.observerPc;
    for (let i = 0; i < stars.count; i++) {
      const dx = stars.pos[i * 3] - o[0], dy = stars.pos[i * 3 + 1] - o[1], dz = stars.pos[i * 3 + 2] - o[2];
      const d = Math.hypot(dx, dy, dz);
      const m = stars.absmag[i] + 5 * Math.log10(d) - 5;
      if (m > lim || d < 0.001) continue;
      consider({ kind: 'star', index: i }, [dx / d, dy / d, dz / d], (3 - m) * (1.5 + 3.5 * wide));
    }
    if (this.fov < 50) {
      for (const m of messier) if (!deepForMessier(m.id)) consider({ kind: 'messier', id: m.id }, radecToVec(m.ra, m.dec), -6 * wide);
      for (const ob of deepObjects()) {
        const r: ObjRef = { kind: 'deep', id: ob.id };
        const d = refDirection(r, this.frame);
        if (d) consider(r, d, ob.type === 'galaxy' ? 4 : 0, ob.id === 'milkyway' ? 0 : Math.min(200, (ob.radiusLy / ob.ly) * pxPerRad));
      }
    }
    if (!best && state.settings.constellations) {
      bs = 140;
      for (const c of this.consCenters) consider({ kind: 'constellation', id: c.id }, c.dir, 0);
    }
    return best;
  }

  /** Oggetti vicini al centro dello schermo (per le missioni). */
  centerHits(maxDeg = 3): CenterHit[] {
    const c = this.viewDirEqj();
    const hits: CenterHit[] = [];
    const check = (ref: ObjRef, d: V3 | null, lim = maxDeg) => {
      if (!d) return;
      const sep = Math.acos(Math.max(-1, Math.min(1, v3.dot(c, d)))) / D2R;
      if (sep < lim) hits.push({ ref, sep });
    };
    for (const b of this.frame.bodies) check({ kind: 'body', id: b.id }, b.dir);
    check({ kind: 'iss' }, this.issDir, 5);
    for (const i of this.brightNamed) check({ kind: 'star', index: i }, this.starDir(i));
    for (const k of this.consCenters) check({ kind: 'constellation', id: k.id }, k.dir, 12);
    for (const m of messier) if (m.mag < 7) check({ kind: 'messier', id: m.id }, radecToVec(m.ra, m.dec));
    return hits.sort((a, b) => a.sep - b.sep);
  }

  // --- aggiornamento --------------------------------------------------------
  dayFactor() {
    if (!this.hasAtmosphere()) return 0;
    const h = this.frame.sunAlt;
    // le nane rosse illuminano poco: il cielo degli esopianeti resta scuro e stellato
    return Math.max(0, Math.min(1, (h + 14) / 18)) * (this.place.exo ? 0.25 : 1);
  }
  hasAtmosphere() {
    const s = this.place.sky;
    return state.settings.atmosphere && !this.ar && s[0] + s[1] + s[2] > 0;
  }

  /** Magnitudine limite a occhio nudo (senza zoom): quella scelta con lo slider, o quella del cielo del luogo. */
  baseMagLimit() {
    const st = state.settings;
    if (st.magLimit != null && isFinite(st.magLimit)) return st.magLimit;
    const B = [7.6, 7.1, 6.6, 6.1, 5.6, 5.1, 4.6, 4.1, 3.6];
    return this.place.id === 'earth' && st.realisticSky ? B[Math.max(0, Math.min(8, st.bortle - 1))] : 6.9;
  }
  magLimit(dayOverride?: number) {
    let lim = this.baseMagLimit();
    lim += Math.max(0, Math.min(3, 2.2 * Math.log10(60 / this.fov)));
    const day = dayOverride ?? this.dayFactor();
    return lim * (1 - day) + -4 * day;
  }

  update(dt: number) {
    this.time += dt;
    const date = simDate();
    this.frame = skyFrame(this.place, date);
    this.applyFrame();
    this.computeISS(date);
    if (this.lockSel && (!this.selected || state.gyro)) this.lockSel = false;
    const follow = this.lockSel ? this.selected : this.slewing ? this.trackRef : null;
    if (follow) {
      const d = this.dirOf(follow);
      if (d) {
        const v = this.tmp.set(...d).applyMatrix4(this.celestial.matrix).normalize();
        let az = Math.atan2(v.x, -v.z);
        while (az - this.yaw > Math.PI) az -= 2 * Math.PI;
        while (az - this.yaw < -Math.PI) az += 2 * Math.PI;
        this.tYaw = az;
        this.tPitch = Math.asin(v.y);
      }
    }

    // camera
    // camera morbida: lo sguardo insegue il dito (o l'oggetto da centrare) con smorzamento
    if (!state.gyro) {
      this.tYaw += this.vYaw * dt;
      this.tPitch = Math.max(-Math.PI / 2 + 0.01, Math.min(Math.PI / 2 - 0.01, this.tPitch + this.vPitch * dt));
      const k = Math.exp(-3.2 * dt);
      this.vYaw *= k; this.vPitch *= k;
      const lam = this.slewing ? 4.2 : this.lockSel ? 7 : 22;
      this.yaw = damp(this.yaw, this.tYaw, lam, dt);
      this.pitch = damp(this.pitch, this.tPitch, lam, dt);
      // la ISS attraversa il cielo fino a 1°/s: agganciata, la vista la segue senza ritardo (altrimenti esce dallo zoom)
      if (this.lockSel && this.isLeoSel() && Math.abs(this.yaw - this.tYaw) + Math.abs(this.pitch - this.tPitch) < Math.max(0.02, this.fov * D2R)) {
        this.yaw = this.tYaw; this.pitch = this.tPitch;
      }
      if (this.slewing && Math.abs(this.yaw - this.tYaw) + Math.abs(this.pitch - this.tPitch) < 1e-4) { this.slewing = false; this.trackRef = null; }
    }
    // deselezionando un pianeta mentre si è oltre il limite del telescopio, si torna al limite
    if (this.tFov < this.minFov()) this.tFov = this.minFov();
    if (this.ar) this.tFov = this.arFov();
    this.fov = Math.exp(damp(Math.log(this.fov), Math.log(this.tFov), this.slewing ? 3.5 : 11, dt));
    if (state.gyro && this.gyroHas) {
      this.camera.quaternion.slerp(this.gyroQ, 1 - Math.pow(0.001, dt));
      const f = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);
      this.pitch = this.tPitch = Math.asin(f.y);
      this.yaw = this.tYaw = Math.atan2(f.x, -f.z);
    } else {
      this.camera.rotation.set(this.pitch, -this.yaw, 0, 'YXZ');
    }
    this.camera.fov = this.fov;
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
    setViewCamera(this.camera);

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pixPerRad = (this.h * dpr) / (2 * Math.tan((this.fov * D2R) / 2));
    const day = this.dayFactor();
    const st = state.settings;

    // atmosfera e terreno
    const sunH = new THREE.Vector3(...this.frame.sunDir).applyMatrix4(this.celestial.matrix).normalize();
    const du = this.domeMat.uniforms;
    du.uSun.value.copy(sunH);
    du.uSunAlt.value = this.frame.sunAlt;
    du.uDay.value.setRGB(...this.place.sky);
    du.uHasAtm.value = this.hasAtmosphere() ? 1 : 0;
    du.uPollution.value = this.place.id === 'earth' ? (st.bortle - 1) / 8 : 0;
    this.dome.visible = !this.ar;
    // sui mondi solidi c'è il terreno vero al posto del velo trasparente
    this.terrain.setSun(sunH, Math.max(0, Math.min(1, (this.frame.sunAlt + 6) / 16)));
    this.terrain.mesh.visible = this.groundOn() && this.terrain.hasWorld();
    this.terrain.far.mesh.visible = this.terrain.mesh.visible && this.terrain.far.ready;
    this.ground.visible = this.groundOn() && !this.terrain.mesh.visible;
    this.groundMat.uniforms.uColor.value.setRGB(...this.place.ground);
    this.groundMat.uniforms.uLight.value = Math.max(0, Math.min(1, (this.frame.sunAlt + 8) / 20));
    // terreno semitrasparente quando guardi un oggetto sotto l'orizzonte
    const selDir = this.selected ? this.dirOf(this.selected) : null;
    const selBelow = !!selDir && this.tmp.set(...selDir).applyMatrix4(this.celestial.matrix).y < 0 && this.pitch < 0.05;
    this.groundAlpha = damp(this.groundAlpha, selBelow ? 0.35 : (this.pitch < -0.05 ? 0.6 : 0.8), 5, dt);
    this.groundMat.uniforms.uAlpha.value = this.groundAlpha;

    // stelle e Via Lattea
    let galNight = st.milkyWay ? 1 : 0;
    if (this.place.id === 'earth' && st.realisticSky) galNight *= Math.max(0, Math.min(1, (8 - st.bortle) / 4));
    if (this.ar) galNight *= 0.6;
    const galDim = galNight * (1 - day);
    // sotto l'orizzonte: il cielo notturno dell'altra parte del pianeta (un po' attenuato)
    const below = this.groundOn() && !this.ar
      ? { mag: this.magLimit(0) - 0.6, galaxyDim: galNight * 0.7, lines: st.constellations ? 0.2 : 0 }
      : undefined;
    this.bg.update({
      obsPc: this.obsV.set(...this.frame.observerPc), beta: this.zeroV, magLimit: this.magLimit(), spikes: this.hasAtmosphere() ? 0.45 : 0.9,
      pixelScale: dpr * Math.pow(Math.max(1, 60 / this.fov), 0.12), pixPerRad, dim: 1, galaxyDim: galDim,
      linesOpacity: st.constellations ? Math.max(0.28 * (1 - day) * (1 - day), 0.09 * day) : 0,
      twinkle: this.hasAtmosphere() ? 1 : 0, time: this.time, nearCutPc: 0.002, below, twilight: 4 * day * (1 - day),
    });

    // corpi del Sistema Solare
    this.updateBodies(pixPerRad, dpr, day);
    this.updateISS(date, pixPerRad, dpr, day);
    this.updateLeo(pixPerRad, dpr, day);
  }

  private applyFrame() {
    const r = this.frame.rows;
    this.celestial.matrix.set(
      r[0][0], r[0][1], r[0][2], 0,
      r[1][0], r[1][1], r[1][2], 0,
      r[2][0], r[2][1], r[2][2], 0,
      0, 0, 0, 1,
    );
    this.celestial.matrixWorldNeedsUpdate = true;
  }

  private viewRot = new THREE.Matrix4();
  private sunWarm = new THREE.Color(1, 0.62, 0.34);
  private updateBodies(pixPerRad: number, dpr: number, day: number) {
    const seen = new Set<string>();
    const sorted = [...this.frame.bodies].sort((a, b) => b.distKm - a.distKm);
    this.viewRot.multiplyMatrices(this.camera.matrixWorldInverse, this.celestial.matrix);
    // vista → EQJ (la trasposta della rotazione)
    const viewToEqj = this.m3.setFromMatrix4(this.viewRot).transpose();
    const date = simDate();
    sorted.forEach((b, k) => {
      seen.add(b.id);
      let sp = this.sprites.get(b.id);
      if (!sp) {
        sp = new BodySprite(b.id.length * 7.3 + k, TEXTURED.has(b.id) ? managedTexture(b.id) : undefined);
        this.sprites.set(b.id, sp);
        this.celestial.add(sp.mesh);
      }
      sp.mesh.visible = true;
      sp.mesh.renderOrder = 3 + k * 0.01;
      sp.mesh.position.set(b.dir[0] * 900, b.dir[1] * 900, b.dir[2] * 900);
      const u = sp.mat.uniforms;
      const disc = b.angRadius * pixPerRad;
      let glowPx: number, glow: number;
      if (b.isStar) {
        glowPx = Math.max(disc * 4, 22 * dpr);
        glow = 0.9;
        const T = b.temp ?? 5772;
        const c = T > 5000 ? [1, 0.96, 0.88] : T > 3500 ? [1, 0.72, 0.45] : [1, 0.5, 0.3];
        u.uColor.value.setRGB(c[0], c[1], c[2]);
      } else {
        const s = 6.9 - b.mag;
        glowPx = Math.max(2, Math.min(13, 1.6 + s * 0.95)) * dpr;
        glow = Math.max(0.25, Math.min(1.4, 0.3 + s * 0.12)) / (1 + disc / 5);
        u.uColor.value.setRGB(...b.color);
      }
      const quadPx = Math.max(disc * 1.2, glowPx * 2.4);
      u.uQuad.value = (quadPx / pixPerRad) * 900;
      u.uQuadPx.value = quadPx;
      // il Sole ingrandito diventa la sfera 3D con la sua superficie (granuli, macchie, bordo più scuro)
      const use3d = LOOKS[b.id] !== undefined && (b.isStar ? b.id === 'sun' && disc > 6 : disc > 3);
      // Sole: passaggio continuo dal punto bianco al modello 3D. Il disco bianco-caldo resta disegnato sopra la
      // sfera e si dissolve mentre cresce (6→40 px), l'alone si scalda e si spegne del tutto entro 60 px
      const sunFade = b.id === 'sun' ? smoothstep(6, 40, disc) : 0;
      if (b.id === 'sun') {
        glow = 0.9 * (1 - smoothstep(6, 34, disc));
        u.uColor.value.lerp(this.sunWarm, smoothstep(6, 40, disc) * 0.6);
      } else if (use3d && b.isStar) glow = 0.9 / (1 + disc / 25);
      u.uDiscPx.value = use3d && b.id !== 'sun' ? 0 : disc;
      u.uDiscA.value = use3d && b.id === 'sun' ? 1 - sunFade : 1;
      if (b.id === 'sun' && use3d) sp.mesh.renderOrder = 3.55;
      // mappa alla risoluzione che serve, solo se il corpo è nell'inquadratura
      const texels = TEXTURED.has(b.id) && inView(this.vD.set(...b.dir).applyMatrix4(this.celestial.matrix).normalize(), b.angRadius) ? disc * 7 : 0;
      if (TEXTURED.has(b.id)) u.uMap.value = texNeed(u.uMap.value, texels);
      this.updateMesh(b, use3d, disc, date, day, texels);
      // il Sole 3D nasce bianco-caldo come il punto da cui proviene e prende i suoi colori ingrandendo
      if (b.id === 'sun' && use3d) { const sm = this.meshes.get('sun'); if (sm) sm.mat.uniforms.uBright.value = 1 + 2.2 * (1 - smoothstep(8, 90, disc)); }
      // con il disco 3D già grande, l'alone non serve: il suo quadrato coprirebbe tutto lo schermo a ogni fotogramma
      if (use3d && disc > 60 && (b.id !== 'sun' || sunFade >= 1)) { sp.mesh.visible = false; return; }
      u.uGlowPx.value = glowPx;
      u.uGlow.value = glow;
      u.uStar.value = b.isStar ? 1 : 0;
      u.uDim.value = b.isStar || b.id === 'moon' ? 1 : Math.max(0.15, 1 - day * 0.85);
      u.uLight.value.set(...b.lightDir).transformDirection(this.viewRot);
      // orientamento reale del corpo (mari della Luna, macchia di Giove...)
      const info = bodyById(b.id);
      if (info?.body && TEXTURED.has(b.id) && disc > 5) {
        try {
          const ax = bodyAxes(info.body, date);
          this.m3b.set(ax.X[0], ax.X[1], ax.X[2], ax.Y[0], ax.Y[1], ax.Y[2], ax.Z[0], ax.Z[1], ax.Z[2]);
          u.uViewToBody.value.multiplyMatrices(this.m3b, viewToEqj);
        } catch { u.uViewToBody.value.copy(viewToEqj); }
      } else u.uViewToBody.value.copy(viewToEqj);
    });
    for (const [id, sp] of this.sprites) if (!seen.has(id)) sp.mesh.visible = false;
  }

  /** Pianeti e Luna come vere sfere 3D orientate e illuminate, con gli anelli per Saturno. */
  private updateMesh(b: SkyFrame['bodies'][number], show: boolean, disc: number, date: Date, day: number, texels: number) {
    let m = this.meshes.get(b.id);
    if (!show) { if (m) { m.mesh.visible = false; if (m.ring) m.ring.visible = false; } return; }
    if (!m) {
      const mat = planetMaterial(LOOKS[b.id], true);
      mat.transparent = true;
      const mesh = new THREE.Mesh(this.sphereGeo, mat);
      mesh.renderOrder = 3.5;
      mesh.frustumCulled = false;
      this.celestial.add(mesh);
      m = { mesh, mat };
      if (bodyById(b.id)?.rings) {
        const ring = new THREE.Mesh(new THREE.RingGeometry(74500, 140220, 160, 1), ringMaterial(74500, 140220));
        ring.renderOrder = 3.6;
        ring.frustumCulled = false;
        this.celestial.add(ring);
        m.ring = ring;
      }
      this.meshes.set(b.id, m);
    }
    const D = 600;
    const R = D * Math.tan(b.angRadius);
    m.mesh.visible = true;
    m.mesh.position.set(b.dir[0] * D, b.dir[1] * D, b.dir[2] * D);
    m.mesh.scale.setScalar(R);
    const info = bodyById(b.id);
    if (info?.body) {
      try {
        const ax = bodyAxes(info.body, date);
        this.m4.makeBasis(this.vA.set(...ax.X), this.vB.set(...ax.Y), this.vC.set(...ax.Z));
        m.mesh.quaternion.setFromRotationMatrix(this.m4);
      } catch { /* */ }
    }
    const L = this.vA.set(...b.lightDir).transformDirection(this.viewRot);
    m.mat.uniforms.uLight.value.copy(L);
    m.mat.uniforms.uTime.value = this.time;
    m.mat.uniforms.uBright.value = 1;
    needPlanet(m.mat, texels);
    // il rilievo dipende dalla scala del modello: nel cielo la sfera misura pochi "metri", nella navicella
    // il raggio vero in km. Si riporta il rilievo alla stessa intensità della navicella, altrimenti a forte
    // ingrandimento diventa un rumore granuloso
    const worldPerKm = Math.min(1, R / Math.max(1, info?.radiusKm ?? 1));
    m.mat.uniforms.uBump.value = (LOOKS[b.id]?.bump ?? 0) * worldPerKm;
    m.mat.uniforms.uBumpH.value = (LOOKS[b.id]?.height?.km ?? 0) * 3 * worldPerKm;
    void disc; void day;
    if (m.ring) {
      m.ring.visible = true;
      m.ring.position.copy(m.mesh.position);
      m.ring.quaternion.copy(m.mesh.quaternion);
      m.ring.scale.setScalar(R / (info?.radiusKm ?? 1));
      const ru = (m.ring.material as THREE.ShaderMaterial).uniforms;
      ru.uPlanetV.value.copy(m.mesh.position).applyMatrix4(this.viewRot);
      ru.uPlanetR.value = R;
      ru.uLight.value.copy(L);
      ru.uLit.value = 0.25 + 0.75 * Math.abs(this.vC.dot(this.vB.set(...b.lightDir)));
      ru.uTime.value = this.time;
    }
  }

  /** Posizione della ISS adesso (prima di inseguirla con la vista, così non resta indietro di un fotogramma). */
  private computeISS(date: Date) {
    this.issDir = null;
    this.issL = null;
    for (const c of this.leo) { c.look = null; c.dir = null; }
    if (this.place.id !== 'earth') return;
    // Tiangong e Hubble, con gli stessi elementi orbitali della navicella
    for (const c of this.leo) {
      for (const r of leoSatrecs(c.id)) {
        const l = satLook(r, date);
        if (!l) continue;
        c.look = l;
        c.dir = horToEqj(l.alt, l.az, date);
        const l2 = satLook(r, new Date(date.getTime() + 1000));
        if (l2) c.vel = v3.sub(l2.eci, l.eci);
        break;
      }
    }
    const l = issLook(date);
    if (!l) return;
    this.issL = l;
    this.issDir = horToEqj(l.alt, l.az, date);
    const l2 = issLook(new Date(date.getTime() + 1000));
    if (l2) this.issVel = v3.sub(l2.eci, l.eci);
  }

  private updateISS(date: Date, pixPerRad: number, dpr: number, day: number) {
    const sp = this.issSprite;
    sp.mesh.visible = false;
    this.issHolder.visible = false;
    this.issPx = 0;
    const l = this.issL, dir = this.issDir;
    if (!l || !dir) { this.issOrbit.visible = false; return; }
    this.updateIssOrbit(date);
    // sotto l'orizzonte si vede solo se selezionata (il terreno diventa trasparente)
    if (l.alt < -1 && this.selected?.kind !== 'iss') return;
    // dimensione apparente reale (109 m alla sua distanza): da puntino luminoso a modello 3D
    const ang = 0.109 / l.rangeKm;
    const px = ang * pixPerRad;
    this.issPx = px / dpr;
    const model = Math.max(0, Math.min(1, (px - 3) / 6));
    if (px > 2 && !this.issModel && !this.issModelLoading) {
      this.issModelLoading = true;
      craftModel('iss')?.then((m) => { this.issModel = m; this.issHolder.add(m); }).catch(() => { this.issModelLoading = false; });
    }
    sp.mesh.visible = model < 1 || !this.issModel;
    sp.mesh.position.set(dir[0] * 900, dir[1] * 900, dir[2] * 900);
    const u = sp.mat.uniforms;
    const glowPx = (l.sunlit ? 6 : 3) * dpr;
    u.uQuadPx.value = glowPx * 2.4;
    u.uQuad.value = (glowPx * 2.4 / pixPerRad) * 900;
    u.uDiscPx.value = 0;
    u.uGlowPx.value = glowPx;
    u.uGlow.value = (l.sunlit ? 1.2 : 0.35) * (this.issModel ? 1 - model : 1);
    u.uColor.value.setRGB(0.9, 0.95, 1);
    u.uDim.value = 1 - day * 0.7;
    sp.mesh.renderOrder = 4;
    if (this.issModel && px > 2) {
      const H = this.issHolder;
      H.visible = true;
      H.position.set(dir[0] * ISS_D, dir[1] * ISS_D, dir[2] * ISS_D);
      H.scale.setScalar(ISS_D / l.rangeKm);
      // assetto reale: moduli lungo la direzione del moto, traliccio dei pannelli perpendicolare all'orbita,
      // sotto la Terra (gli assi equatoriali del TEME coincidono con il cielo a meno della precessione)
      const nadir = v3.norm(v3.scale(l.eci, -1));
      const vel = v3.norm(v3.sub(this.issVel, v3.scale(nadir, v3.dot(this.issVel, nadir))));
      const nrm = v3.cross(vel, nadir);
      this.tm4.makeBasis(this.tmp.set(...nrm), this.tmp2.set(...vel), this.tmp3.set(...nadir));
      H.quaternion.setFromRotationMatrix(this.tm4);
      this.orientIssModel();
      // luce del Sole (spenta nell'ombra della Terra) e un po' di luce riflessa dalla Terra
      const sd = this.frame.sunDir;
      this.issSun.position.set(H.position.x + sd[0], H.position.y + sd[1], H.position.z + sd[2]);
      this.issSun.target.position.copy(H.position);
      this.issSun.intensity = l.sunlit ? 2.8 : 0;
      this.issAmb.intensity = l.sunlit ? 0.35 : 0.12;
      this.setEarthShine(H.position, l.sunlit, day);
    }
  }

  /** Direzione di un oggetto dal luogo (ISS, Tiangong e Hubble compresi, con la loro parallasse). */
  dirOf(ref: ObjRef): V3 | null { return this.leoDir(ref) ?? refDirection(ref, this.frame, this.issDir); }

  /** Selezionato un satellite in orbita bassa (ISS, Tiangong, Hubble): si muove veloce e la vista lo insegue. */
  private isLeoSel() {
    const s = this.selected;
    return s?.kind === 'iss' || (s?.kind === 'craft' && this.leo.some((c) => c.id === s.id));
  }

  /** Direzione di Tiangong e Hubble vista dal luogo (con la parallasse vera: sono a poche centinaia di km). */
  private leoDir(ref: ObjRef | null | undefined): V3 | null {
    if (ref?.kind !== 'craft') return null;
    return this.leo.find((c) => c.id === ref.id)?.dir ?? null;
  }

  /** Tiangong e Hubble in 3D: compaiono quando lo zoom li ingrandisce abbastanza (sotto, resta il punto del cielo). */
  private updateLeo(pixPerRad: number, dpr: number, day: number) {
    let lit: { pos: THREE.Vector3; sunlit: boolean } | null = null;
    for (const c of this.leo) {
      const H = c.holder;
      H.visible = false;
      c.px = 0;
      const l = c.look, dir = c.dir;
      if (!l || !dir) continue;
      const sel = this.selected?.kind === 'craft' && this.selected.id === c.id;
      if (l.alt < -1 && !sel) continue;
      const px = (c.sizeKm / l.rangeKm) * pixPerRad;
      c.px = px / dpr;
      if (px > 2 && !c.model && !c.loading) {
        c.loading = true;
        const p = craftModel(c.id) ?? Promise.resolve(buildModel(c.id) as THREE.Object3D);
        p.then((m) => { c.model = m; H.add(m); }).catch(() => { c.model = buildModel(c.id); H.add(c.model); });
      }
      if (!c.model || px <= 2) continue;
      H.visible = true;
      H.position.set(dir[0] * ISS_D, dir[1] * ISS_D, dir[2] * ISS_D);
      H.scale.setScalar(ISS_D / l.rangeKm);
      // assetto: asse lungo il moto, la parte inferiore verso la Terra
      const nadir = v3.norm(v3.scale(l.eci, -1));
      const vel = v3.norm(v3.sub(c.vel, v3.scale(nadir, v3.dot(c.vel, nadir))));
      const nrm = v3.cross(vel, nadir);
      this.tm4.makeBasis(this.tmp.set(...nrm), this.tmp2.set(...vel), this.tmp3.set(...nadir));
      H.quaternion.setFromRotationMatrix(this.tm4);
      if (!lit || sel) lit = { pos: H.position, sunlit: l.sunlit };
    }
    // la luce del Sole è una sola: se la ISS non è in vista illumina il satellite inquadrato
    if (lit && !this.issHolder.visible) {
      const sd = this.frame.sunDir;
      this.issSun.position.set(lit.pos.x + sd[0], lit.pos.y + sd[1], lit.pos.z + sd[2]);
      this.issSun.target.position.copy(lit.pos);
      this.issSun.intensity = lit.sunlit ? 2.8 : 0;
      this.issAmb.intensity = lit.sunlit ? 0.35 : 0.12;
      this.setEarthShine(lit.pos, lit.sunlit, day);
    }
  }

  /** La Terra sotto il satellite riflette la luce del Sole: forte se qui è giorno, debole di notte. */
  private setEarthShine(at: THREE.Vector3, sunlit: boolean, day: number) {
    this.earthShine.position.set(0, 0, 0);
    this.earthShine.target.position.copy(at);
    this.earthShine.intensity = sunlit ? 0.25 + 1.1 * day : 0.06;
  }

  /**
   * Assi del modello NASA: traliccio lungo Z, moduli e pannelli lungo Y, spessore lungo X. Il supporto vuole
   * il traliccio sulla normale all'orbita (X), i moduli lungo il moto (Y) e la parte inferiore verso la Terra (Z).
   */
  private orientIssModel() {
    const m = this.issModel;
    if (!m || m.userData.oriented) return;
    m.userData.oriented = true;
    const M = new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-1, 0, 0));
    const pivot = new THREE.Group();
    pivot.quaternion.setFromRotationMatrix(M).invert();
    this.issHolder.remove(m);
    pivot.add(m);
    this.issHolder.add(pivot);
  }

  /** Orbita sul cielo: dove passerà (e dove è passata) la ISS nel quarto d'ora prima e dopo, tra le stelle. */
  private updateIssOrbit(date: Date) {
    const show = Math.max(0, Math.min(1, (30 - this.fov) / 14));
    const o = this.issOrbit;
    o.visible = show > 0;
    (o.material as THREE.LineBasicMaterial).opacity = show * 0.85;
    if (!o.visible) return;
    const t = date.getTime(), now = performance.now();
    if (Math.abs(t - this.issOrbitAt) < 5e3 && now - this.issOrbitReal < 4000) return;
    this.issOrbitAt = t; this.issOrbitReal = now;
    const pos = o.geometry.getAttribute('position') as THREE.BufferAttribute;
    const col = o.geometry.getAttribute('color') as THREE.BufferAttribute;
    for (let k = -ISS_ORBIT_N; k <= ISS_ORBIT_N; k++) {
      const i = k + ISS_ORBIT_N;
      const d = new Date(t + k * ISS_ORBIT_STEP);
      const l = issLook(d);
      if (!l) { pos.setXYZ(i, 0, 0, 0); col.setXYZ(i, 0, 0, 0); continue; }
      const p = horToEqj(l.alt, l.az, d);
      pos.setXYZ(i, p[0] * 880, p[1] * 880, p[2] * 880);
      // sotto l'orizzonte non si disegna; il tratto futuro è più luminoso di quello già percorso
      const up = Math.max(0, Math.min(1, (l.alt + 1) / 3));
      const f = up * (k >= 0 ? 0.95 - 0.5 * (k / ISS_ORBIT_N) : 0.55 * (1 + k / ISS_ORBIT_N) + 0.1) * (l.sunlit ? 1 : 0.55);
      col.setXYZ(i, 0.62 * f, 0.82 * f, 1 * f);
    }
    pos.needsUpdate = true;
    col.needsUpdate = true;
  }

  /** Etichette, anello di selezione e freccia verso l'oggetto selezionato. */
  updateOverlay() {
    const L = this.labels;
    L.begin();
    const st = state.settings;
    const day = this.dayFactor();
    const pxPerRad = this.h / (2 * Math.tan((this.fov * D2R) / 2));
    // densità delle etichette: le secondarie (stelle, costellazioni, oggetti del profondo cielo) hanno un tetto
    // e, tranne in modalità Astronomo, quelle lontane dal centro della vista sfumano via
    const dens = st.labelDensity ?? 'explorer';
    const cap = dens === 'essential' ? { star: 5, cons: 4, dso: 2 } : dens === 'explorer' ? { star: 14, cons: 10, dso: 8 } : { star: 999, cons: 999, dso: 999 };
    const used: Record<string, number> = { star: 0, cons: 0, dso: 0 };
    const focusR = dens === 'astronomer' ? 9 : dens === 'explorer' ? 0.62 : 0.42;
    const put = (dir: V3, text: string, cls: string, force = false, ref?: ObjRef, offset = 0) => {
      const p = this.project(dir);
      if (!p.front || p.x < -50 || p.x > this.w + 50 || p.y < -20 || p.y > this.h + 20) return;
      if (!force && !(ref && sameRef(ref, this.selected))) {
        const kind = cls.startsWith('cons') ? 'cons' : cls.startsWith('dso') ? 'dso' : 'star';
        if (used[kind] >= cap[kind]) return;
        const r = Math.hypot(p.x - this.w / 2, p.y - this.h / 2) / Math.hypot(this.w / 2, this.h / 2);
        if (r > focusR) return;
        used[kind]++;
      }
      const below = this.groundOn() && p.alt < -0.3;
      // sui mondi con il terreno vero, ciò che sta sotto il suolo non ha etichetta (salvo il selezionato)
      if (below && this.terrain.mesh.visible && (!force || (ref && !sameRef(ref, this.selected)))) return;
      L.add(p.x, p.y, text, below ? cls + ' below' : cls, force, ref, Math.min(this.h * 0.32, offset));
    };
    // punti cardinali
    if (this.groundOn() || this.ar) {
      const card: [number, string][] = [[0, 'N'], [90, tx('E', 'E', 'E', 'E', 'O')], [180, 'S'], [270, tx('O', 'W', 'O', 'O', 'W')]];
      for (const [az, t] of card) {
        const h: V3 = [Math.sin(az * D2R), 0.0, -Math.cos(az * D2R)];
        const p = this.tmp.set(...h).multiplyScalar(1000).project(this.camera);
        if (p.z < 1) L.add((p.x * 0.5 + 0.5) * this.w, (-p.y * 0.5 + 0.5) * this.h, t, 'cardinal', true);
      }
    }
    if (st.labels) {
      for (const b of this.frame.bodies) {
        const ref: ObjRef | undefined = b.id.startsWith('exo') || b.id === 'host' ? undefined : { kind: 'body', id: b.id };
        put(b.dir, b.name, 'pill' + (b.isStar ? ' star' : ''), true, ref, b.angRadius * pxPerRad);
      }
      // da vicino il modello 3D si riconosce da solo: l'etichetta lo coprirebbe
      if (this.issDir && this.issPx < 24) put(this.issDir, 'ISS', 'pill iss', true, { kind: 'iss' });
      // atlante della Luna: con la Luna ingrandita compaiono mari, crateri e siti Apollo
      const moonB = this.frame.bodies.find((b) => b.id === 'moon');
      const moonPx = moonB ? moonB.angRadius * pxPerRad / Math.min(this.w, this.h) : 0;
      if (moonB && this.place.id === 'earth' && moonPx > 0.15) {
        // prima quelli lungo il terminatore, poi i siti Apollo e i crateri illuminati; i nomi che si sovrappongono si saltano
        const rank = (f: MoonFeature) => (f.terminator ? 0 : 4) + (f.lit ? 0 : 2) + (f.kind === 'mare' ? 1 : 0);
        const boxes: [number, number, number, number][] = [];
        for (const f of moonFeatures(this.frame, new Date(state.time)).sort((a, b) => rank(a) - rank(b))) {
          if (moonPx < 0.3 && f.kind !== 'mare' && f.kind !== 'site') continue; // Luna ancora piccola: solo mari e siti
          const p = this.project(f.dir);
          if (!p.front) continue;
          const w = f.name.length * 6 + 14, h = 15;
          const x0 = f.kind === 'site' ? p.x - 5 : p.x - w / 2;
          const bx: [number, number, number, number] = [x0, p.y - h / 2, x0 + w, p.y + h / 2];
          if (boxes.some((o) => bx[0] < o[2] && bx[2] > o[0] && bx[1] < o[3] && bx[3] > o[1])) continue;
          boxes.push(bx);
          put(f.dir, f.name, `moonf ${f.kind}${f.lit ? '' : ' dark'}${f.terminator ? ' term' : ''}`, true);
        }
      }
      // comete e asteroidi abbastanza luminosi per il binocolo (o il telescopio, con «Astronomo»)
      if (this.place.id === 'earth') {
        const smLim = dens === 'astronomer' ? 12 : dens === 'explorer' ? 9 : 7;
        for (const b of smallBodies()) {
          if (smallState(b, state.time).mag > smLim) continue;
          const r: ObjRef = { kind: 'small', id: b.id };
          const d = refDirection(r, this.frame);
          if (d) put(d, smallName(b, SMALL_LOCAL), 'pill small' + (b.comet ? ' comet' : ''), true, r);
        }
      }
      if (this.place.exo) put(v3.norm(v3.scale(this.frame.observerPc, -1)), tx('Sole ☉', 'Sun ☉', 'Soleil ☉', 'Sol ☉', 'Sonne ☉'), 'body sun-far', true, { kind: 'body', id: 'sun' });
      // di notte: tutto con la sua luce; di giorno: solo i nomi (tenui) degli oggetti più famosi, comunque toccabili
      const daytime = day >= 0.7;
      const dc = daytime ? ' day' : '';
      const lim = daytime ? 1.6 : this.magLimit();
      for (const i of this.brightNamed) {
        if (starAppMag(i) > (dens === 'essential' ? Math.min(lim, 1.2) : lim)) continue;
        put(this.starDir(i), starName(i), 'star' + dc, false, { kind: 'star', index: i });
      }
      if (st.constellations) for (const c of this.consCenters) put(c.dir, c.name.toUpperCase(), 'cons' + dc, false, { kind: 'constellation', id: c.id });
      const fovLim = (daytime ? 70 : 35) * (dens === 'essential' ? 0.35 : dens === 'explorer' ? 0.8 : 1);
      if (this.fov < fovLim) for (const m of messier) if (m.mag < (daytime ? 6 : 7.5) && !deepForMessier(m.id)) put(radecToVec(m.ra, m.dec), messierName(m), 'dso' + dc, false, { kind: 'messier', id: m.id });
      if (this.fov < fovLim) for (const o of deepObjects()) {
        if (o.id === 'milkyway') continue;
        if (daytime && !((messier.find((m) => m.id === o.messier)?.mag ?? 99) < 6 || ['lmc', 'smc', 'omegacen', 'sgra'].includes(o.id))) continue;
        const r: ObjRef = { kind: 'deep', id: o.id }; const d = refDirection(r, this.frame);
        if (d) put(d, o.name, 'dso' + dc, false, r, (o.radiusLy / o.ly) * pxPerRad * (o.type === 'galaxy' ? 0.55 : 1));
      }
    }
    L.end();

    this.skyOverlay.svg.style.display = '';
    this.skyOverlay.update({ proj: (d) => this.project(d), w: this.w, h: this.h, fov: this.fov, observerPc: this.frame.observerPc, showGround: this.groundOn(), earth: this.place.id === 'earth', selected: this.selected });
    // selezione
    const sel = this.selected;
    const dir = sel ? this.dirOf(sel) : null;
    focusObj.r = 0;
    if (!sel || !dir) { this.ring.style.display = 'none'; this.arrow.style.display = 'none'; return; }
    const p = this.project(dir);
    const onScreen = p.front && p.x > 0 && p.x < this.w && p.y > 0 && p.y < this.h;
    if (onScreen) {
      const big = sel.kind === 'constellation' ? 0 : 1;
      this.ring.style.display = big ? '' : 'none';
      this.ring.style.transform = `translate3d(${p.x}px, ${p.y}px, 0)`;
      // le lineette stanno appena fuori dal disco (pianeti, Luna, Sole) o attorno al punto
      const body = sel.kind === 'body' ? this.frame.bodies.find((b) => b.id === sel.id) : null;
      const pxr = this.h / (2 * Math.tan((this.fov * D2R) / 2));
      const discPx = body ? body.angRadius * pxr * 2 : sel.kind === 'iss' ? this.issPx : sel.kind === 'craft' ? (this.leo.find((c) => c.id === sel.id)?.px ?? 0) : 0;
      this.ring.style.setProperty('--s', `${Math.round(Math.max(34, Math.min(this.h * 0.9, discPx + 22)))}px`);
      if (big) { focusObj.x = p.x; focusObj.y = p.y; focusObj.r = Math.max(22, discPx / 2 + 10); }
      this.arrow.style.display = 'none';
    } else {
      this.ring.style.display = 'none';
      // freccia sul bordo verso l'oggetto
      const v = this.tmp.set(...dir).applyMatrix4(this.celestial.matrix).applyMatrix4(this.camera.matrixWorldInverse);
      let ax = v.x, ay = -v.y;
      const l = Math.hypot(ax, ay) || 1;
      ax /= l; ay /= l;
      const cx = this.w / 2, cy = this.h / 2;
      const m = 46;
      const t = Math.min((cx - m) / Math.abs(ax || 1e-6), (cy - m) / Math.abs(ay || 1e-6));
      const x = cx + ax * t, y = cy + ay * t;
      const ang = Math.atan2(ay, ax) * 180 / Math.PI + 90;
      this.arrow.style.display = '';
      this.arrow.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      (this.arrow.firstElementChild as HTMLElement).style.transform = `rotate(${ang}deg)`;
      const span = this.arrow.lastElementChild as HTMLElement;
      const below = p.alt < 0 && this.groundOn() ? ' · ' + tx('sotto l\'orizzonte', 'below the horizon', 'sous l\'horizon', 'bajo el horizonte', 'unter dem Horizont') : '';
      span.textContent = (sel.kind === 'iss' ? 'ISS' : '') + below;
    }
  }

  isSelected(ref: ObjRef) { return sameRef(ref, this.selected); }

  render(renderer: THREE.WebGLRenderer) {
    renderer.render(this.scene, this.camera);
  }
}

function wrap180(a: number) { return ((a + 540) % 360) - 180; }
function circMedian(v: number[]) {
  const x = v.reduce((s, a) => s + Math.cos(a * D2R), 0), y = v.reduce((s, a) => s + Math.sin(a * D2R), 0);
  const mean = Math.atan2(y, x) / D2R;
  const d = v.map((a) => wrap180(a - mean)).sort((p, q) => p - q);
  return wrap180(mean + d[d.length >> 1]);
}
