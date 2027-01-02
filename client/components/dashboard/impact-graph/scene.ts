import {
  AdditiveBlending, BufferAttribute, BufferGeometry, CanvasTexture, Color, DoubleSide, DynamicDrawUsage, IcosahedronGeometry,
  InstancedBufferAttribute, InstancedBufferGeometry, LineDashedMaterial, LineLoop, Mesh, MeshBasicMaterial, OctahedronGeometry,
  PerspectiveCamera, RingGeometry, Scene, ShaderMaterial, Sprite, SpriteMaterial, Vector2, Vector3, WebGLRenderer,
} from 'three';
import { COLOR } from '@/components/brand/tokens';
import { pathTo, reachOf, type Layout, type PlacedNode } from './layout';

export interface SceneOptions {
  canvas: HTMLCanvasElement;
  labels: HTMLElement;
  /** Buttons lying over the graph, which names keep clear of. */
  controls: HTMLElement[];
  layout: Layout;
  motion: boolean;
  onSelect: (id: string | null) => void;
  /** The browser took the graphics away. */
  onLost: () => void;
}

/** What is shown: how far out, and whether tests are. */
export interface Filter {
  steps: number;
  tests: boolean;
}

const STEP_COLOR = [COLOR.lilac, COLOR.bone, '#a3ab99', '#737a6a'];
const SEGMENTS = 22;
const FOV = 36;
const PITCH = 0.42;
type LabelKind = 'name' | 'step';

type Box = [left: number, top: number, right: number, bottom: number];
const overlaps = (a: Box, b: Box) => a[0] < b[2] + 5 && a[2] > b[0] - 5 && a[1] < b[3] + 2 && a[3] > b[1] - 2;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const easeOut = (t: number) => 1 - (1 - t) ** 3;
const short = (name: string) => (name.length > 30 ? `${name.slice(0, 29)}…` : name);

const NODE_VERTEX = /* glsl */ `
  attribute vec3 aOffset; attribute vec3 aColor; attribute float aScale; attribute float aLight;
  varying vec3 vNormal; varying vec3 vView; varying vec3 vColor; varying float vLight; varying float vDepth;
  void main() {
    vec4 p = modelViewMatrix * vec4(aOffset + position * aScale, 1.0);
    vNormal = normalize(normalMatrix * normal); vView = normalize(-p.xyz); vColor = aColor; vLight = aLight; vDepth = -p.z;
    gl_Position = projectionMatrix * p;
  }`;
const NODE_FRAGMENT = /* glsl */ `
  uniform vec3 uBack; uniform vec2 uFog;
  varying vec3 vNormal; varying vec3 vView; varying vec3 vColor; varying float vLight; varying float vDepth;
  void main() {
    vec3 n = normalize(vNormal), v = normalize(vView), l = normalize(vec3(-.45, .8, .55));
    float lit = .30 + .70 * smoothstep(-.35, 1.0, dot(n, l));
    float rim = pow(1.0 - max(dot(n, v), 0.0), 2.6);
    float shine = pow(max(dot(n, normalize(l + v)), 0.0), 46.0);
    vec3 c = vColor * lit + vColor * rim * .42 + vec3(1.0) * shine * .28;
    c = mix(c, uBack, smoothstep(uFog.x, uFog.y, vDepth) * .68);
    gl_FragColor = vec4(mix(uBack * 1.35, c, vLight), 1.0);
    #include <colorspace_fragment>
  }`;

const LINK_VERTEX = /* glsl */ `
  attribute vec3 aNext; attribute float aSide; attribute float aT; attribute float aSeed; attribute float aCertain;
  attribute float aShow; attribute float aLight;
  uniform vec2 uSize; uniform float uWidth;
  varying float vT; varying float vSeed; varying float vCertain; varying float vShow; varying float vLight; varying float vDepth;
  void main() {
    vec4 a = modelViewMatrix * vec4(position, 1.0), b = modelViewMatrix * vec4(aNext, 1.0);
    vec4 p = projectionMatrix * a, q = projectionMatrix * b;
    vec2 dir = (q.xy / q.w - p.xy / p.w) * uSize;
    dir = length(dir) < .0001 ? vec2(1.0, 0.0) : normalize(dir);
    float px = uWidth * (1.0 + max(aLight - 1.0, 0.0) * 1.1);
    p.xy += vec2(-dir.y, dir.x) * aSide * px / uSize * p.w;
    vT = aT; vSeed = aSeed; vCertain = aCertain; vShow = aShow; vLight = aLight; vDepth = -a.z;
    gl_Position = p;
  }`;
const LINK_FRAGMENT = /* glsl */ `
  uniform vec3 uLine; uniform vec3 uPulse; uniform vec2 uFog; uniform float uTime; uniform float uMotion;
  varying float vT; varying float vSeed; varying float vCertain; varying float vShow; varying float vLight; varying float vDepth;
  void main() {
    if (vT > vShow) discard;
    if (vCertain < .5 && fract(vT * 13.0) > .52) discard;
    float on = clamp(vLight - 1.0, 0.0, 1.0);
    float head = fract(uTime * .2 + vSeed) * 1.5 - .25;
    float tail = smoothstep(head - .26, head, vT) * (1.0 - smoothstep(head, head + .015, vT)) * uMotion;
    float fog = 1.0 - smoothstep(uFog.x, uFog.y, vDepth) * .8;
    float alpha = mix(.36 * min(vLight, 1.0), .95, on) * mix(fog, 1.0, on) + tail * .6 * fog * min(vLight, 1.0);
    gl_FragColor = vec4(mix(uLine, uPulse, max(on, tail)), alpha);
    #include <colorspace_fragment>
  }`;

/**
 * Draws one impact graph and lets people turn it. Knows nothing about React: it reports what was
 * picked, and is told what to show.
 */
export class ImpactScene {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(FOV, 1, 1, 2000);
  private readonly nodes: PlacedNode[];
  private readonly index: Map<string, number>;
  private readonly outer: number;
  /** One function in the middle, rather than all that a pull request changed. */
  private readonly single: boolean;
  private readonly fog = { value: new Vector2(100, 400) };
  private readonly size = { value: new Vector2(1, 1) };
  private readonly time = { value: 0 };
  private readonly moving = { value: 1 };
  private readonly width = { value: 0.55 };

  /** Per node: how present it is (0 to 1), and how lit (0 dimmed, 1 normal). `goal` is where each is heading. */
  private readonly show: Float32Array;
  private readonly light: Float32Array;
  private readonly goalShow: Float32Array;
  private readonly goalLight: Float32Array;
  private readonly delay: Float32Array;
  private readonly bodies: Array<{ mesh: Mesh<InstancedBufferGeometry>; members: number[] }> = [];
  private linkGeometry = new BufferGeometry();
  private readonly linkEnds: Array<[number, number]> = [];
  private readonly linkLight: Float32Array;
  private readonly goalLink: Float32Array;

  private readonly halo: Sprite;
  private readonly focus: Mesh;
  private readonly wave: Mesh;
  private readonly rings: Array<{ line: LineLoop; radius: number; step: number; label: HTMLElement }> = [];
  private readonly tags = new Map<number, HTMLElement>();
  private readonly screen: Array<{ x: number; y: number; r: number; depth: number }>;
  /** Where each name sits round its node: below, right, left or above. */
  private labelled = new Map<number, number>();

  private yaw = -0.5;
  private pitch = PITCH;
  private zoomBy = 1;
  private readonly view = { yaw: -0.5, pitch: PITCH, distance: 0, x: 0, y: 0, z: 0 };
  private readonly spin = { yaw: 0, pitch: 0 };
  private readonly pointers = new Map<number, { x: number; y: number }>();
  private dragged = 0;
  private pinch = 0;
  private quietUntil = 0;

  private filter: Filter = { steps: 3, tests: true };
  private selected: number | null = null;
  private hovered: number | null = null;
  private motion: boolean;
  private visible = true;
  private frame = 0;
  private born = 0;
  private last = 0;
  private ticks = 0;
  private restless = 0;
  private readonly abort = new AbortController();
  private readonly watchers: Array<{ disconnect: () => void }> = [];
  private readonly trash: Array<{ dispose: () => void }> = [];

  constructor(private readonly options: SceneOptions) {
    const { canvas, layout } = options;
    this.motion = options.motion;
    this.moving.value = options.motion ? 1 : 0;
    this.nodes = layout.nodes;
    this.index = new Map(layout.nodes.map((n, i) => [n.id, i]));
    this.single = layout.nodes.filter((n) => n.hop === 0).length === 1;
    this.outer = Math.max(...layout.rings, 20) * 1.06;
    this.renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
    this.renderer.setClearColor(0, 0);

    const n = this.nodes.length;
    this.show = new Float32Array(n);
    this.light = new Float32Array(n).fill(1);
    this.goalShow = new Float32Array(n).fill(1);
    this.goalLight = new Float32Array(n).fill(1);
    this.delay = Float32Array.from(this.nodes, (node, i) => (node.hop === 0 ? 0 : 0.15 + (node.hop - 1) * 0.42 + ((i * 7919) % 100) / 260));
    this.screen = this.nodes.map(() => ({ x: 0, y: 0, r: 0, depth: 0 }));

    this.addRings(layout.rings);
    const linkCount = this.addLinks();
    this.linkLight = new Float32Array(linkCount).fill(1);
    this.goalLink = new Float32Array(linkCount).fill(1);
    this.addBodies();
    this.halo = this.addHalo();
    this.focus = this.addRing(COLOR.bone, 0.9, 1.45, 1.6);
    this.wave = this.addRing(COLOR.lilac, 0, 0.985, 1);
    this.wave.rotation.x = -Math.PI / 2;

    if (!options.motion) this.show.fill(1);
    this.listen();
    this.resize();
    this.view.distance = this.distance() * (options.motion ? 1.25 : 1);
    this.wake();
  }

  /* ── what the page asks for ─────────────────────────────────────── */

  setFilter(filter: Filter) {
    this.filter = filter;
    this.nodes.forEach((node, i) => (this.goalShow[i] = this.allowed(node) ? 1 : 0));
    this.relight();
  }

  select(id: string | null) {
    const at = id === null ? null : this.index.get(id) ?? null;
    if (at === this.selected) return;
    this.selected = at;
    this.quietUntil = performance.now() + 9000;
    if (at !== null && this.nodes[at]!.hop > 0) {
      // Bring it round to the front, by the shorter way.
      const node = this.nodes[at]!;
      const turn = Math.atan2(node.x, node.z) - this.yaw;
      this.yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * 0.8;
      this.spin.yaw = this.spin.pitch = 0;
    }
    this.relight();
  }

  setMotion(on: boolean) {
    this.motion = on;
    this.moving.value = on ? 1 : 0;
    this.wake();
  }

  zoom(factor: number) {
    this.zoomBy = clamp(this.zoomBy * factor, 0.35, 1.7);
    this.quietUntil = performance.now() + 6000;
    this.wake();
  }

  turn(yaw: number, pitch: number) {
    this.yaw += yaw;
    this.pitch = clamp(this.pitch + pitch, -0.35, 1.35);
    this.quietUntil = performance.now() + 6000;
    this.wake();
  }

  reset() {
    this.zoomBy = 1;
    this.pitch = PITCH;
    this.wake();
  }

  dispose() {
    cancelAnimationFrame(this.frame);
    this.abort.abort();
    this.watchers.forEach((w) => w.disconnect());
    this.trash.forEach((t) => t.dispose());
    this.options.labels.replaceChildren();
    this.renderer.dispose();
  }

  /* ── building ───────────────────────────────────────────────────── */

  private keep<T extends { dispose: () => void }>(thing: T): T {
    this.trash.push(thing);
    return thing;
  }

  private tag(kind: LabelKind, text: string): HTMLElement {
    const el = document.createElement('span');
    el.dataset.kind = kind;
    el.textContent = text;
    this.options.labels.append(el);
    return el;
  }

  private addRings(radii: Layout['rings']) {
    radii.forEach((radius, i) => {
      if (!radius) return;
      const points = Array.from({ length: 128 }, (_, k) => new Vector3(Math.cos((k / 128) * Math.PI * 2) * radius, 0, Math.sin((k / 128) * Math.PI * 2) * radius));
      const geometry = this.keep(new BufferGeometry().setFromPoints(points));
      const line = new LineLoop(geometry, this.keep(new LineDashedMaterial({ color: COLOR.sage, transparent: true, opacity: 0.3, dashSize: 0.7, gapSize: 1.3, depthWrite: false })));
      line.computeLineDistances();
      this.scene.add(line);
      this.rings.push({ line, radius, step: i + 1, label: this.tag('step', i === 0 ? '1 step' : `${i + 1} steps`) });
    });
  }

  private addLinks(): number {
    const links = this.options.layout.links.filter((l) => this.index.has(l.from) && this.index.has(l.to));
    const per = (SEGMENTS + 1) * 2;
    const data = { position: 3, aNext: 3, aSide: 1, aT: 1, aSeed: 1, aCertain: 1, aShow: 1, aLight: 1 };
    const arrays = Object.fromEntries(Object.entries(data).map(([name, width]) => [name, new Float32Array(links.length * per * width)])) as Record<keyof typeof data, Float32Array>;
    const faces: number[] = [];
    const at = new Vector3(), next = new Vector3(), bend = new Vector3();
    links.forEach((link, i) => {
      const from = this.index.get(link.from)!, to = this.index.get(link.to)!;
      this.linkEnds.push([from, to]);
      // Drawn from the change outwards, the way its effect travels.
      const a = this.nodes[to]!, b = this.nodes[from]!;
      const length = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
      bend.set((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2).multiplyScalar(1.08);
      bend.y += length * 0.13;
      const point = (t: number, out: Vector3) => {
        const u = 1 - t;
        return out.set(
          u * u * a.x + 2 * u * t * bend.x + t * t * b.x,
          u * u * a.y + 2 * u * t * bend.y + t * t * b.y,
          u * u * a.z + 2 * u * t * bend.z + t * t * b.z,
        );
      };
      const seed = ((i * 2654435761) % 1000) / 1000;
      for (let s = 0; s <= SEGMENTS; s++) {
        const t = s / SEGMENTS;
        point(t, at);
        point(t + 0.01, next);
        for (let side = 0; side < 2; side++) {
          const v = i * per + s * 2 + side;
          arrays.position.set([at.x, at.y, at.z], v * 3);
          arrays.aNext.set([next.x, next.y, next.z], v * 3);
          arrays.aSide[v] = side ? 1 : -1;
          arrays.aT[v] = t;
          arrays.aSeed[v] = seed;
          arrays.aCertain[v] = link.certain ? 1 : 0;
          arrays.aLight[v] = 1;
        }
        if (s < SEGMENTS) {
          const v = i * per + s * 2;
          faces.push(v, v + 1, v + 2, v + 1, v + 3, v + 2);
        }
      }
    });
    const geometry = this.keep(new BufferGeometry());
    for (const [name, width] of Object.entries(data)) geometry.setAttribute(name, new BufferAttribute(arrays[name as keyof typeof data], width));
    (geometry.getAttribute('aShow') as BufferAttribute).setUsage(DynamicDrawUsage);
    (geometry.getAttribute('aLight') as BufferAttribute).setUsage(DynamicDrawUsage);
    geometry.setIndex(faces);
    this.linkGeometry = geometry;
    const mesh = new Mesh(geometry, this.keep(new ShaderMaterial({
      vertexShader: LINK_VERTEX, fragmentShader: LINK_FRAGMENT, transparent: true, depthWrite: false, side: DoubleSide,
      uniforms: {
        uLine: { value: new Color(COLOR.dim) }, uPulse: { value: new Color(COLOR.lilac) },
        uFog: this.fog, uSize: this.size, uWidth: this.width, uTime: this.time, uMotion: this.moving,
      },
    })));
    mesh.frustumCulled = false;
    this.scene.add(mesh);
    return links.length;
  }

  private addBodies() {
    const material = this.keep(new ShaderMaterial({
      vertexShader: NODE_VERTEX, fragmentShader: NODE_FRAGMENT, uniforms: { uBack: { value: new Color(COLOR.deep) }, uFog: this.fog },
    }));
    // Tests are diamonds as well as green, so colour isn't the only sign.
    for (const tests of [false, true]) {
      const members = this.nodes.flatMap((n, i) => (n.isTest === tests ? [i] : []));
      if (members.length === 0) continue;
      const shape = tests ? new OctahedronGeometry(1.25) : new IcosahedronGeometry(1, 5);
      const geometry = this.keep(new InstancedBufferGeometry());
      geometry.setAttribute('position', shape.getAttribute('position'));
      geometry.setAttribute('normal', shape.getAttribute('normal'));
      geometry.setIndex(shape.index);
      shape.dispose();
      geometry.instanceCount = members.length;
      const offset = new Float32Array(members.length * 3), colour = new Float32Array(members.length * 3);
      const c = new Color();
      members.forEach((at, i) => {
        const node = this.nodes[at]!;
        offset.set([node.x, node.y, node.z], i * 3);
        c.set(tests ? COLOR.low : STEP_COLOR[node.hop]!).toArray(colour, i * 3);
      });
      geometry.setAttribute('aOffset', new InstancedBufferAttribute(offset, 3));
      geometry.setAttribute('aColor', new InstancedBufferAttribute(colour, 3));
      geometry.setAttribute('aScale', new InstancedBufferAttribute(new Float32Array(members.length), 1).setUsage(DynamicDrawUsage));
      geometry.setAttribute('aLight', new InstancedBufferAttribute(new Float32Array(members.length).fill(1), 1).setUsage(DynamicDrawUsage));
      const mesh = new Mesh(geometry, material);
      mesh.frustumCulled = false;
      this.scene.add(mesh);
      this.bodies.push({ mesh, members });
    }
  }

  private addHalo(): Sprite {
    const art = document.createElement('canvas');
    art.width = art.height = 128;
    const g = art.getContext('2d')!;
    const glow = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    glow.addColorStop(0, 'rgba(205, 180, 245, .85)');
    glow.addColorStop(0.28, 'rgba(205, 180, 245, .28)');
    glow.addColorStop(1, 'rgba(205, 180, 245, 0)');
    g.fillStyle = glow;
    g.fillRect(0, 0, 128, 128);
    const halo = new Sprite(this.keep(new SpriteMaterial({ map: this.keep(new CanvasTexture(art)), blending: AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.55 })));
    halo.scale.setScalar(26 + this.options.layout.core * 2.4);
    this.scene.add(halo);
    return halo;
  }

  private addRing(color: string, opacity: number, inner: number, outer: number): Mesh {
    const ring = new Mesh(
      this.keep(new RingGeometry(inner, outer, 96)),
      this.keep(new MeshBasicMaterial({ color, transparent: true, opacity, side: DoubleSide, depthWrite: false })),
    );
    ring.visible = false;
    this.scene.add(ring);
    return ring;
  }

  /* ── hands ──────────────────────────────────────────────────────── */

  private listen() {
    const { canvas } = this.options;
    const signal = this.abort.signal;
    const spot = (e: PointerEvent) => ({ x: e.clientX, y: e.clientY });
    const local = (e: PointerEvent) => {
      const box = canvas.getBoundingClientRect();
      return this.pick(e.clientX - box.left, e.clientY - box.top, e.pointerType === 'mouse' ? 9 : 20);
    };
    canvas.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      this.pointers.set(e.pointerId, spot(e));
      if (this.pointers.size === 1) this.dragged = 0;
      this.pinch = 0;
      this.spin.yaw = this.spin.pitch = 0;
      try { canvas.setPointerCapture(e.pointerId); } catch { /* The pointer is already gone. */ }
    }, { signal });
    canvas.addEventListener('pointermove', (e) => {
      const before = this.pointers.get(e.pointerId);
      if (!before) {
        if (e.pointerType === 'mouse') this.hover(local(e));
        return;
      }
      const now = spot(e);
      this.pointers.set(e.pointerId, now);
      if (this.pointers.size === 2) {
        const [a, b] = [...this.pointers.values()] as [typeof now, typeof now];
        const gap = Math.hypot(a.x - b.x, a.y - b.y);
        if (this.pinch) this.zoom(this.pinch / gap);
        this.pinch = gap;
        this.dragged = 99;
        return;
      }
      const dx = now.x - before.x, dy = now.y - before.y;
      this.dragged += Math.abs(dx) + Math.abs(dy);
      if (this.dragged < 5) return;
      this.hover(null);
      canvas.dataset.dragging = '';
      this.spin.yaw = -dx * 0.0055;
      this.spin.pitch = dy * 0.0045;
      this.turn(this.spin.yaw, this.spin.pitch);
    }, { signal });
    const release = (e: PointerEvent) => {
      if (!this.pointers.delete(e.pointerId)) return;
      delete canvas.dataset.dragging;
      this.pinch = 0;
      if (e.type === 'pointerup' && this.dragged < 5) {
        const at = local(e);
        this.options.onSelect(at === null ? null : this.nodes[at]!.id);
      }
      this.wake();
    };
    canvas.addEventListener('pointerup', release, { signal });
    canvas.addEventListener('pointercancel', release, { signal });
    canvas.addEventListener('pointerleave', () => this.hover(null), { signal });
    canvas.addEventListener('wheel', (e) => {
      // Plain scrolling stays with the page, unless the graph fills the screen.
      if (!e.ctrlKey && !e.metaKey && !document.fullscreenElement) return;
      e.preventDefault();
      this.zoom(Math.exp(clamp(e.deltaY, -60, 60) * (e.ctrlKey ? 0.006 : 0.0025)));
    }, { signal, passive: false });
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      cancelAnimationFrame(this.frame);
      this.options.onLost();
    }, { signal });
    document.addEventListener('visibilitychange', () => this.wake(), { signal });

    const size = new ResizeObserver(() => this.resize());
    size.observe(canvas.parentElement!);
    const sight = new IntersectionObserver(([entry]) => {
      this.visible = entry!.isIntersecting;
      if (this.visible) this.wake();
    });
    sight.observe(canvas);
    this.watchers.push(size, sight);
  }

  /** The node under a point, the nearest one where several overlap. */
  private pick(x: number, y: number, slack: number): number | null {
    let best: number | null = null, score = Infinity;
    this.screen.forEach((s, i) => {
      if (this.show[i]! < 0.5) return;
      const far = Math.hypot(s.x - x, s.y - y) - s.r;
      if (far > slack) return;
      const value = Math.max(far, 0) * 40 + s.depth;
      if (value < score) { score = value; best = i; }
    });
    return best;
  }

  private hover(at: number | null) {
    if (at === this.hovered) return;
    this.hovered = at;
    this.options.canvas.style.cursor = at === null ? '' : 'pointer';
    this.relight();
  }

  private allowed(node: PlacedNode) {
    return node.hop <= this.filter.steps && (this.filter.tests || !node.isTest);
  }

  /** Lights the way from the middle to the node being looked at, and dims what has nothing to do with it. */
  private relight() {
    const at = this.hovered ?? this.selected;
    const node = at === null ? null : this.nodes[at]!;
    const idle = node === null || (node.hop === 0 && this.single);
    const path = node === null || idle ? [] : pathTo(node.id, this.options.layout).map((id) => this.index.get(id)!);
    // One of several changes lights everything it reaches. Anything else lights what uses it directly.
    const reach = node && !idle && node.hop === 0 ? new Set([...reachOf(node.id, this.options.layout)].map((id) => this.index.get(id)!)) : null;
    const bright = new Set(reach ?? path);
    this.linkEnds.forEach(([from, to], i) => {
      const onPath = path.some((n, k) => k > 0 && n === from && path[k - 1] === to);
      const beyond = !idle && (reach ? reach.has(to) && reach.has(from) : to === at);
      if (beyond) bright.add(from);
      const present = this.goalShow[from]! > 0 && this.goalShow[to]! > 0;
      this.goalLink[i] = !present ? 0 : idle ? 1 : onPath ? 2 : beyond ? 1.25 : 0.16;
    });
    this.nodes.forEach((_, i) => (this.goalLight[i] = idle || bright.has(i) ? 1 : 0.2));
    this.chooseLabels(idle ? null : path, idle ? null : bright);
    this.wake();
  }

  /* ── drawing ────────────────────────────────────────────────────── */

  private distance() {
    const half = Math.tan((FOV * Math.PI) / 360);
    const reach = Math.max(20, ...this.rings.filter((r) => r.step <= this.filter.steps).map((r) => r.radius)) * 1.06;
    // On a phone the far sides run off the screen, rather than everything being tiny.
    const across = reach * (this.camera.aspect < 1 ? 0.74 : 1.02);
    return Math.max(across / (half * this.camera.aspect), (reach * 0.84) / half) * this.zoomBy + reach * 0.3;
  }

  private resize() {
    const { clientWidth: w, clientHeight: h } = this.options.canvas.parentElement!;
    if (!w || !h) return;
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.setSize(w, h, false);
    this.size.value.set(w, h);
    this.width.value = 1;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.wake();
  }

  /** Starts drawing if it had stopped. Without motion, it stops again once nothing changes. */
  private wake() {
    this.restless = 3;
    if (!this.frame) {
      this.last = 0;
      this.frame = requestAnimationFrame(this.draw);
    }
  }

  private readonly draw = (now: number) => {
    this.frame = 0;
    if (!this.visible || document.hidden) return;
    const dt = this.last ? Math.min(0.05, (now - this.last) / 1000) : 1 / 60;
    this.last = now;
    this.born += dt;
    this.ticks += 1;
    const jump = !this.options.motion;
    let busy = this.pointers.size > 0;

    if (this.motion) {
      this.time.value += dt;
      if (this.pointers.size === 0 && this.hovered === null && this.selected === null && now > this.quietUntil) this.yaw += dt * 0.07;
    }
    if (this.pointers.size === 0 && Math.abs(this.spin.yaw) + Math.abs(this.spin.pitch) > 0.0004) {
      this.spin.yaw *= 0.93;
      this.spin.pitch *= 0.93;
      if (!jump) {
        this.yaw += this.spin.yaw;
        this.pitch = clamp(this.pitch + this.spin.pitch, -0.35, 1.35);
        busy = true;
      }
    }

    const ease = jump ? 1 : 1 - Math.exp(-dt * 7);
    const near = (from: number, to: number, by = ease) => {
      const next = from + (to - from) * by;
      if (Math.abs(to - next) < 0.0015) return to;
      busy = true;
      return next;
    };
    for (let i = 0; i < this.nodes.length; i++) {
      const arrived = jump || this.born > this.delay[i]!;
      this.show[i] = near(this.show[i]!, arrived ? this.goalShow[i]! : 0);
      if (!arrived) busy = true;
      this.light[i] = near(this.light[i]!, this.goalLight[i]!);
    }
    this.linkLight.forEach((value, i) => (this.linkLight[i] = near(value, this.goalLink[i]!)));

    const v = this.view, target = this.selected === null ? null : this.nodes[this.selected]!;
    v.yaw = near(v.yaw, this.yaw, jump ? 1 : 1 - Math.exp(-dt * 11));
    v.pitch = near(v.pitch, this.pitch, jump ? 1 : 1 - Math.exp(-dt * 11));
    v.distance = near(v.distance, this.distance(), jump ? 1 : 1 - Math.exp(-dt * 4));
    v.x = near(v.x, (target?.x ?? 0) * 0.3);
    v.y = near(v.y, (target?.y ?? 0) * 0.3);
    v.z = near(v.z, (target?.z ?? 0) * 0.3);
    this.camera.position.set(
      v.x + Math.sin(v.yaw) * Math.cos(v.pitch) * v.distance,
      v.y + Math.sin(v.pitch) * v.distance,
      v.z + Math.cos(v.yaw) * Math.cos(v.pitch) * v.distance,
    );
    this.camera.lookAt(v.x, v.y, v.z);
    this.camera.updateMatrixWorld();
    this.fog.value.set(v.distance - this.outer * 0.15, v.distance + this.outer * 1.15);

    // While it only turns, the card already has everything.
    if (busy || this.restless > 0) this.upload();
    this.dress(now);
    this.project();
    this.placeLabels();
    this.renderer.render(this.scene, this.camera);

    this.restless = busy ? 3 : Math.max(0, this.restless - 1);
    if (this.motion || this.restless > 0) this.frame = requestAnimationFrame(this.draw);
  };

  private upload() {
    for (const { mesh, members } of this.bodies) {
      const scale = mesh.geometry.getAttribute('aScale') as InstancedBufferAttribute, light = mesh.geometry.getAttribute('aLight') as InstancedBufferAttribute;
      members.forEach((at, i) => {
        scale.array[i] = this.nodes[at]!.size * easeOut(this.show[at]!) * (at === this.hovered ? 1.18 : 1);
        light.array[i] = this.light[at]!;
      });
      scale.needsUpdate = light.needsUpdate = true;
    }
    const show = this.linkGeometry.getAttribute('aShow') as BufferAttribute, light = this.linkGeometry.getAttribute('aLight') as BufferAttribute;
    const per = (SEGMENTS + 1) * 2;
    this.linkEnds.forEach(([from, to], i) => {
      const reach = Math.min(this.show[from]!, this.show[to]!) * 1.02;
      show.array.fill(reach, i * per, (i + 1) * per);
      light.array.fill(this.linkLight[i]!, i * per, (i + 1) * per);
    });
    show.needsUpdate = light.needsUpdate = true;
  }

  /** The glow, the ring round the selected node, and the wave that runs outwards. */
  private dress(now: number) {
    this.halo.material.opacity = (this.motion ? 0.5 + Math.sin(now / 900) * 0.08 : 0.5) * (0.35 + (this.single ? this.light[0]! : 1) * 0.65);
    const at = this.selected;
    this.focus.visible = at !== null && !(this.single && at === 0) && this.show[at]! > 0.5;
    if (this.focus.visible) {
      const node = this.nodes[at!]!;
      this.focus.position.set(node.x, node.y, node.z);
      this.focus.scale.setScalar(node.size);
      this.focus.quaternion.copy(this.camera.quaternion);
    }
    const reach = Math.max(...this.rings.filter((r) => r.step <= this.filter.steps).map((r) => r.radius), 0);
    const t = (this.time.value % 5.2) / 3.4;
    this.wave.visible = this.motion && reach > 0 && t < 1;
    if (this.wave.visible) {
      this.wave.scale.setScalar(Math.max(0.01, easeOut(t) * reach * 1.04));
      (this.wave.material as MeshBasicMaterial).opacity = (1 - t) ** 1.5 * 0.34;
    }
    for (const ring of this.rings) ring.line.visible = ring.step <= this.filter.steps;
  }

  private readonly scratch = new Vector3();

  private toScreen(x: number, y: number, z: number) {
    const p = this.scratch.set(x, y, z).project(this.camera);
    return { x: ((p.x + 1) / 2) * this.size.value.x, y: ((1 - p.y) / 2) * this.size.value.y };
  }

  private project() {
    const focal = this.size.value.y / (2 * Math.tan((FOV * Math.PI) / 360));
    this.nodes.forEach((node, i) => {
      const depth = Math.hypot(node.x - this.camera.position.x, node.y - this.camera.position.y, node.z - this.camera.position.z);
      const s = this.screen[i]!;
      const at = this.toScreen(node.x, node.y, node.z);
      s.x = at.x; s.y = at.y; s.depth = depth; s.r = (node.size * focal) / depth;
    });
  }

  /* ── names ──────────────────────────────────────────────────────── */

  /** Which nodes may show a name, in order of importance. Placing decides which of them have room. */
  private wanted: number[] = [];

  private chooseLabels(path: number[] | null, bright: Set<number> | null) {
    if (path && bright) this.wanted = [path.at(-1)!, ...path.slice(0, -1).reverse(), ...[...bright].filter((i) => !path.includes(i))];
    else {
      this.wanted = this.nodes
        .map((n, i) => ({ i, n }))
        .filter(({ n }) => this.allowed(n))
        .sort((a, b) => a.n.hop - b.n.hop || Number(a.n.isTest) - Number(b.n.isTest) || b.n.dependents - a.n.dependents)
        .map(({ i }) => i);
    }
    this.ticks = 0;
  }

  /** The box a name would fill at one of four sides of its node. */
  private boxOf(i: number, side: number): Box {
    const { x, y, r } = this.screen[i]!;
    const width = Math.min(30, this.nodes[i]!.name.length) * 7.3 + 12, height = 20;
    const left = side === 1 ? x + r + 3 : side === 2 ? x - r - 3 - width : x - width / 2;
    const top = side === 0 ? y + r + 3 : side === 3 ? y - r - 3 - height : y - height / 2;
    return [left, top, left + width, top + height];
  }

  private placeLabels() {
    const { x: w, y: h } = this.size.value;
    const active = this.hovered ?? this.selected;
    // Which names fit is settled a few times a second, so they don't flicker while the graph turns.
    if (this.ticks % 14 === 0 || this.ticks < 2) {
      const limit = w < 560 ? 6 : 16;
      const taken = this.options.controls.map((el): Box => [el.offsetLeft, el.offsetTop, el.offsetLeft + el.offsetWidth, el.offsetTop + el.offsetHeight]);
      const chosen = new Map<number, number>();
      const order = new Set([...this.wanted.filter((i) => (this.single && i === 0) || i === active), ...[...this.labelled.keys()].filter((i) => this.wanted.includes(i)), ...this.wanted]);
      const nodeUnder = (box: Box, own: number) => this.screen.some((s, i) =>
        i !== own && this.show[i]! > 0.5 && this.light[i]! > 0.6
        && s.x + s.r > box[0] && s.x - s.r < box[2] && s.y + s.r > box[1] && s.y - s.r < box[3]);
      for (const i of order) {
        if (chosen.size >= limit) break;
        if (this.show[i]! < 0.8) continue;
        const must = (this.single && i === 0) || i === active;
        // The far side would only add noise.
        if (!must && this.screen[i]!.depth > this.view.distance + this.outer * 0.35) continue;
        const before = this.labelled.get(i);
        const sides = before === undefined ? [0, 1, 2, 3] : [before, ...[0, 1, 2, 3].filter((side) => side !== before)];
        const side = sides.find((at) => {
          const box = this.boxOf(i, at);
          return box[0] > 4 && box[2] < w - 4 && box[1] > 4 && box[3] < h - 4 && !taken.some((t) => overlaps(box, t)) && !nodeUnder(box, i);
        });
        if (side === undefined && !must) continue;
        taken.push(this.boxOf(i, side ?? 0));
        chosen.set(i, side ?? 0);
      }
      this.labelled = chosen;
      for (const [i, el] of this.tags) if (!chosen.has(i)) el.dataset.on = 'false';
      for (const i of chosen.keys()) {
        let el = this.tags.get(i);
        if (!el) this.tags.set(i, (el = this.tag('name', short(this.nodes[i]!.name))));
        el.dataset.on = 'true';
        el.dataset.tone = i === active && !(this.single && i === 0) ? 'active' : this.nodes[i]!.hop === 0 ? 'root' : '';
      }
    }
    for (const [i, side] of this.labelled) {
      const el = this.tags.get(i)!;
      const box = this.boxOf(i, side);
      el.style.width = `${(box[2] - box[0]).toFixed(0)}px`;
      el.style.transform = `translate(${clamp(box[0], 4, Math.max(4, w - 4 - (box[2] - box[0]))).toFixed(1)}px, ${clamp(box[1], 4, h - 24).toFixed(1)}px)`;
    }
    let free = -Infinity;
    for (const ring of this.rings) {
      // At the side of its ring, where the fewest names are.
      const side = this.view.yaw + Math.PI / 2 - 0.35;
      const s = this.toScreen(Math.sin(side) * ring.radius, 0, Math.cos(side) * ring.radius);
      const width = ring.label.offsetWidth, left = s.x - width / 2;
      const fits = ring.step <= this.filter.steps && left > free && left + width < w - 2;
      if (fits) free = left + width + 8;
      ring.label.dataset.on = String(fits && this.born > ring.step * 0.4);
      ring.label.style.transform = `translate(${left.toFixed(1)}px, ${(s.y - 10).toFixed(1)}px)`;
    }
  }
}
