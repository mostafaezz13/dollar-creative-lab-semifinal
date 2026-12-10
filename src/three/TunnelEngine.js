import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js';
import { DOLLAR_GLYPH_PATH } from './dollarGlyph.js';
import { mediaStartTime } from '../utils/mediaPlayback.js';
import { mediaUrl } from '../utils/content.js';
import { tunnelPreviewUrl } from '../data/tunnel-previews.js';

// The WebGL tunnel keeps the CSS tunnel's choreography (same pixel units, the
// same perspective and the same per-card convergence, focus and exit maths), so
// scroll distances, the About roll-in and the projected click targets match.
// Everything else is new: real card rotation, camera parallax, defocus by
// depth, video textures, dust, projector light, a floor grid and the chrome
// studio "$" waiting at the end of the tunnel.

const EXIT_DIRS = [{ x: -1, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 1 }, { x: -0.7, y: 0.7 }, { x: 0.7, y: 0.7 }];
const EXIT_ORDER = [1, 0, 4, 1, 3, 0, 2, 1, 0, 3, 1, 4, 0];
const GREEN = new THREE.Color('#20D13A');
const LIME = new THREE.Color('#B7FF5A');
const SOFT_WHITE = new THREE.Color('#F5F3F7');
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const damp = (current, target, rate, dt) => current + (target - current) * (1 - Math.exp(-rate * dt));
const easeOutExpo = t => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));


function perspectiveFor(vw) {
  if (vw <= 420) return 1000;
  if (vw <= 800) return 1200;
  return 2200;
}

/* ───────────────────────── shaders ───────────────────────── */

const CARD_VERTEX = /* glsl */`
  uniform float uBend;
  uniform float uHover;
  uniform float uTime;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec3 p = position;
    float nx = (uv.x - .5) * 2.;
    // Scroll speed curves the frame like film running through a gate.
    p.z -= uBend * nx * nx;
    // A hovered frame breathes very slightly toward the viewer.
    p.z += uHover * (1. - nx * nx) * 14.;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
  }
`;

const CARD_FRAGMENT = /* glsl */`
  uniform sampler2D uPoster;
  uniform sampler2D uVideo;
  uniform sampler2D uLabel;
  uniform sampler2D uPlay;
  uniform vec2 uPosterScale;
  uniform vec2 uVideoScale;
  uniform float uVideoMix;
  uniform float uOpacity;
  uniform float uHover;
  uniform float uSplit;
  uniform float uBlur;
  uniform float uTime;
  uniform float uRadius;
  uniform vec2 uSize;
  uniform vec2 uPointer;
  varying vec2 vUv;

  float roundedBox(vec2 p, vec2 b, float r) {
    vec2 q = abs(p) - b + r;
    return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r;
  }
  vec2 cover(vec2 uv, vec2 s) { return (uv - .5) * s + .5; }
  vec3 media(vec2 uv) {
    vec3 a = texture2D(uPoster, cover(uv, uPosterScale)).rgb;
    if (uVideoMix <= 0.001) return a;
    vec3 b = texture2D(uVideo, cover(uv, uVideoScale)).rgb;
    return mix(a, b, uVideoMix);
  }

  void main() {
    vec2 uv = vUv;
    float aspect = uSize.x / uSize.y;

    // Hover: a lens ripple from the pointer and a slow push-in.
    vec2 d = uv - uPointer;
    float dist = length(d * vec2(aspect, 1.));
    float ripple = sin(dist * 34. - uTime * 6.) * exp(-dist * 6.) * uHover * .0065;
    uv += normalize(d + 1e-5) * ripple;
    uv = (uv - .5) * (1. - .06 * uHover) + .5;

    vec3 col;
    if (uBlur > .02) {
      // Depth of field: a small disc of taps, radius from the focus distance.
      vec2 r = vec2(uBlur * .012 / aspect, uBlur * .012);
      col  = media(uv) * .2;
      col += media(uv + r * vec2( 1.,  0.)) * .1;
      col += media(uv + r * vec2(-1.,  0.)) * .1;
      col += media(uv + r * vec2( 0.,  1.)) * .1;
      col += media(uv + r * vec2( 0., -1.)) * .1;
      col += media(uv + r * vec2( .7,  .7)) * .1;
      col += media(uv + r * vec2(-.7,  .7)) * .1;
      col += media(uv + r * vec2( .7, -.7)) * .1;
      col += media(uv + r * vec2(-.7, -.7)) * .1;
    } else if (uSplit > .0004) {
      vec2 s = vec2(uSplit, 0.);
      col = vec3(media(uv + s).r, media(uv).g, media(uv - s).b);
    } else {
      col = media(uv);
    }

    // Labels sit on the frame (the play label only while hovered).
    vec4 label = texture2D(uLabel, vUv);
    col = mix(col, label.rgb, label.a * (1. - uBlur * .6));
    vec4 play = texture2D(uPlay, vUv + vec2(0., (1. - uHover) * -.02));
    col = mix(col, play.rgb, play.a * uHover);

    // Rounded frame, a hairline border and its hover light.
    vec2 p = (vUv - .5) * uSize;
    float sdf = roundedBox(p, uSize * .5, uRadius);
    float aa = fwidth(sdf) * 1.2 + .001;
    float alpha = 1. - smoothstep(-aa, aa, sdf);
    float edge = 1. - smoothstep(0., 1.4 + aa, abs(sdf + 1.));
    col = mix(col, vec3(.96, .95, .97), edge * (.16 + .6 * uHover));
    col += vec3(.125, .82, .23) * edge * uHover * .45;

    gl_FragColor = vec4(col, alpha * uOpacity);
    #include <colorspace_fragment>
  }
`;

const DUST_VERTEX = /* glsl */`
  attribute float aSeed;
  uniform float uTime;
  uniform float uPixel;
  uniform float uPerspective;
  uniform float uFade;
  uniform float uDrift;
  varying float vAlpha;
  varying float vTint;
  void main() {
    vec3 p = position;
    p.x += sin(uTime * .21 * uDrift + aSeed * 6.283) * 22. * uDrift;
    p.y += cos(uTime * .17 * uDrift + aSeed * 12.7) * 16. * uDrift;
    vec4 mv = modelViewMatrix * vec4(p, 1.);
    float depth = -mv.z;
    float size = (1.4 + fract(aSeed * 13.1) * 3.2) * uPixel * (uPerspective / max(depth, 1.));
    // Never draw a point below two pixels: tiny points shimmer as they cross pixels.
    gl_PointSize = max(size, 2.);
    vAlpha = smoothstep(10500., 2200., depth) * smoothstep(40., 700., depth) * (.3 + .7 * fract(aSeed * 7.3)) * uFade * min(size / 2., 1.);
    vTint = step(.82, fract(aSeed * 3.7));
    gl_Position = projectionMatrix * mv;
  }
`;

const DUST_FRAGMENT = /* glsl */`
  uniform vec3 uWhite;
  uniform vec3 uGreen;
  varying float vAlpha;
  varying float vTint;
  void main() {
    float r = length(gl_PointCoord - .5);
    float a = smoothstep(.5, 0., r);
    gl_FragColor = vec4(mix(uWhite, uGreen, vTint), a * a * vAlpha * .7);
  }
`;

const STREAK_VERTEX = /* glsl */`
  attribute float aEnd;
  attribute float aSeed;
  uniform float uLength;
  uniform float uAmount;
  varying float vAlpha;
  void main() {
    vec3 p = position;
    p.z -= aEnd * uLength * (.5 + aSeed);
    vec4 mv = modelViewMatrix * vec4(p, 1.);
    float depth = -mv.z;
    vAlpha = uAmount * smoothstep(7000., 1200., depth) * smoothstep(80., 600., depth) * (1. - aEnd * .9);
    gl_Position = projectionMatrix * mv;
  }
`;

const STREAK_FRAGMENT = /* glsl */`
  uniform vec3 uColor;
  varying float vAlpha;
  void main() { gl_FragColor = vec4(uColor, vAlpha * .55); }
`;

const BEAM_VERTEX = /* glsl */`
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }
`;

const HALO_FRAGMENT = /* glsl */`
  uniform vec3 uColor;
  uniform float uTime;
  uniform float uIntensity;
  varying vec2 vUv;
  void main() {
    float r = length(vUv - .5) * 2.;
    float glow = exp(-r * r * 5.);
    float ring = exp(-pow((r - .42) * 14., 2.)) * .18;
    gl_FragColor = vec4(uColor, (glow + ring) * uIntensity);
  }
`;

const FLOOR_VERTEX = /* glsl */`
  varying vec3 vWorld;
  varying float vDepth;
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.);
    vWorld = position;
    vec4 mv = viewMatrix * world;
    vDepth = -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`;

const FLOOR_FRAGMENT = /* glsl */`
  uniform vec3 uColor;
  uniform float uFade;
  uniform float uCell;
  varying vec3 vWorld;
  varying float vDepth;
  void main() {
    vec2 coord = vWorld.xy / uCell;
    vec2 fw = fwidth(coord);
    vec2 grid = abs(fract(coord - .5) - .5) / fw;
    float line = 1. - min(min(grid.x, grid.y), 1.);
    // Cells approaching pixel size alias; fade them before they shimmer.
    line *= 1. - smoothstep(.08, .25, max(fw.x, fw.y));
    // Far lines converge below a pixel and shimmer, so they fade out early.
    float distanceFade = smoothstep(5200., 1400., vDepth) * smoothstep(200., 900., vDepth);
    float sideFade = smoothstep(1., .25, abs(vWorld.x) / 4200.);
    gl_FragColor = vec4(uColor, line * distanceFade * sideFade * .3 * uFade);
  }
`;

const FILM_SHADER = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uVelocity: { value: 0 },
    uResolution: { value: new THREE.Vector2(1, 1) }
  },
  vertexShader: /* glsl */`
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }
  `,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uVelocity;
    uniform vec2 uResolution;
    varying vec2 vUv;
    void main() {
      vec2 c = vUv - .5;
      // Lens fringing only while moving: a still frame stays clean.
      float ca = uVelocity * .008;
      vec3 col = vec3(
        texture2D(tDiffuse, vUv + c * ca).r,
        texture2D(tDiffuse, vUv).g,
        texture2D(tDiffuse, vUv - c * ca).b
      );
      gl_FragColor = vec4(col, 1.);
    }
  `
};

/* ───────────────────────── helpers ───────────────────────── */

function blankTexture() {
  const texture = new THREE.DataTexture(new Uint8Array([8, 8, 11, 255]), 1, 1);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

function coverScale(planeAspect, textureAspect) {
  if (!textureAspect || !Number.isFinite(textureAspect)) return new THREE.Vector2(1, 1);
  return textureAspect > planeAspect
    ? new THREE.Vector2(planeAspect / textureAspect, 1)
    : new THREE.Vector2(1, textureAspect / planeAspect);
}

function fitText(ctx, text, maxWidth) {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let value = text;
  while (value.length > 1 && ctx.measureText(`${value}…`).width > maxWidth) value = value.slice(0, -1);
  return `${value.trimEnd()}…`;
}

const MONO = 'ltsuperiormono_medium, monospace';

function drawLabels(card, width, height, mobile) {
  const k = clamp(1150 / width, 1.5, 3);
  const make = () => {
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(width * k);
    canvas.height = Math.round(height * k);
    const ctx = canvas.getContext('2d');
    ctx.scale(k, k);
    return { canvas, ctx };
  };
  const base = make();
  const { ctx } = base;
  const pad = mobile ? 12 : 18;
  const top = mobile ? 8 : 12;
  const side = mobile ? 10 : 14;

  const gradient = ctx.createLinearGradient(0, height * .5, 0, height);
  gradient.addColorStop(0, 'rgba(8,8,11,0)');
  gradient.addColorStop(1, 'rgba(8,8,11,.82)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, height * .5, width, height * .5);

  ctx.textBaseline = 'top';
  ctx.letterSpacing = '1px';
  ctx.font = `${mobile ? 7 : 8}px ${MONO}`;
  ctx.fillStyle = 'rgba(245,243,247,.9)';
  ctx.fillText(card.idx, side, top);

  const tag = String(card.tag || '').toUpperCase();
  ctx.font = `${mobile ? 6 : 7}px ${MONO}`;
  ctx.letterSpacing = '1.5px';
  const tagText = fitText(ctx, tag, width * .55);
  const tagW = ctx.measureText(tagText).width + (mobile ? 12 : 16);
  const tagH = mobile ? 12 : 14;
  const tagX = width - side - tagW;
  ctx.fillStyle = 'rgba(8,8,11,.3)';
  ctx.fillRect(tagX, top - 2, tagW, tagH);
  ctx.strokeStyle = 'rgba(245,243,247,.32)';
  ctx.lineWidth = 1;
  ctx.strokeRect(tagX + .5, top - 1.5, tagW - 1, tagH - 1);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(tagText, tagX + (mobile ? 6 : 8), top + (mobile ? 1 : 1.5));

  ctx.textBaseline = 'alphabetic';
  ctx.letterSpacing = '0.08em';
  ctx.font = `${mobile ? 8 : 12}px ${MONO}`;
  ctx.fillStyle = '#ffffff';
  const titleY = height - pad - (mobile ? 12 : 16);
  ctx.fillText(fitText(ctx, String(card.title || '').toUpperCase(), width - pad * 2 - 70), pad, titleY);
  ctx.letterSpacing = '1.5px';
  ctx.font = `${mobile ? 7 : 9}px ${MONO}`;
  ctx.fillStyle = '#dddddd';
  ctx.fillText(fitText(ctx, String(card.sub || '').toUpperCase(), width - pad * 2 - 70), pad, height - pad);

  const play = make();
  play.ctx.letterSpacing = '0.12em';
  play.ctx.font = `${mobile ? 7 : 8}px ${MONO}`;
  play.ctx.fillStyle = '#20D13A';
  play.ctx.textAlign = 'right';
  play.ctx.fillText('PLAY FILM ↗', width - pad, height - pad);

  const toTexture = canvas => {
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    return texture;
  };
  return { label: toTexture(base.canvas), play: toTexture(play.canvas) };
}

function dollarGeometry(mobile) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg"><path d="${DOLLAR_GLYPH_PATH}"/></svg>`;
  const data = new SVGLoader().parse(svg);
  // Font outlines: the clockwise outer contour is solid, the counters are holes.
  const shapes = data.paths.flatMap(path => path.toShapes(false));
  const geometry = new THREE.ExtrudeGeometry(shapes, {
    depth: 110,
    bevelEnabled: true,
    bevelThickness: 18,
    bevelSize: 9,
    bevelSegments: mobile ? 2 : 6,
    curveSegments: mobile ? 10 : 28
  });
  geometry.center();
  geometry.computeVertexNormals();
  return geometry;
}

/* ───────────────────────── engine ───────────────────────── */

export default class TunnelEngine {
  constructor(canvas, { mobile = false, reducedMotion = false, onLayout, onContextLost } = {}) {
    this.canvas = canvas;
    this.mobile = mobile;
    this.reducedMotion = reducedMotion;
    this.onLayout = onLayout;
    this.onContextLost = onContextLost;
    this.state = { cameraZ: 0, maxZ: 1000, paused: true, covered: false, ready: false };
    this.cards = [];
    this.items = [];
    this.pointer = new THREE.Vector2();
    this.pointerSmooth = new THREE.Vector2();
    this.velocity = 0;
    this.velocityNorm = 0;
    this.lastCameraZ = 0;
    this.time = 0;
    this.introStart = -1;
    this.intro = reducedMotion ? 1 : 0;
    this.pageVisible = !document.hidden;
    this.quality = mobile ? 0 : 2; // 2: bloom + film, 1: film only, 0: direct
    this.frameSamples = [];
    this.disposed = false;
    this.textureLoader = new THREE.TextureLoader();
    this.textureLoader.setCrossOrigin('anonymous');
    this.blank = blankTexture();
    this.lastVideoPass = 0;
    this.mobileCandidate = -1;
    this.mobileCandidateSince = 0;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
      stencil: false
    });
    this.renderer.setClearColor(0x000000, 1);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(50, 1, 1, 30000);
    this.world = new THREE.Group();
    this.scene.add(this.world);
    this.cardGroup = new THREE.Group();
    this.scene.add(this.cardGroup);

    this.lostHandler = event => { event.preventDefault(); this.onContextLost?.(); };
    canvas.addEventListener('webglcontextlost', this.lostHandler);
    this.visibilityHandler = () => { this.pageVisible = !document.hidden; };
    document.addEventListener('visibilitychange', this.visibilityHandler);

    this.buildAtmosphere();
    this.buildFinale();
    this.resize();
    this.buildComposer();
    this.loop = this.loop.bind(this);
    this.raf = requestAnimationFrame(this.loop);
  }

  /* ── scene construction ── */

  buildAtmosphere() {
    const mobile = this.mobile;
    // Dust in the projector light.
    const count = mobile ? 520 : 2000;
    const positions = new Float32Array(count * 3);
    const seeds = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() * 2 - 1) * 2600;
      positions[i * 3 + 1] = (Math.random() * 2 - 1) * 1500;
      positions[i * 3 + 2] = 1400 - Math.random() * 13500;
      seeds[i] = Math.random();
    }
    const dustGeometry = new THREE.BufferGeometry();
    dustGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    dustGeometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
    this.dustMaterial = new THREE.ShaderMaterial({
      vertexShader: DUST_VERTEX,
      fragmentShader: DUST_FRAGMENT,
      uniforms: {
        uTime: { value: 0 }, uPixel: { value: 1 }, uPerspective: { value: 2200 }, uFade: { value: 0 },
        uDrift: { value: this.reducedMotion ? 0 : 1 },
        uWhite: { value: SOFT_WHITE.clone() }, uGreen: { value: LIME.clone() }
      },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
    });
    this.dust = new THREE.Points(dustGeometry, this.dustMaterial);
    this.dust.frustumCulled = false;
    this.world.add(this.dust);

    // Speed streaks: only drawn while the visitor is moving fast.
    if (!mobile && !this.reducedMotion) {
      const streaks = 420;
      const linePositions = new Float32Array(streaks * 6);
      const ends = new Float32Array(streaks * 2);
      const streakSeeds = new Float32Array(streaks * 2);
      for (let i = 0; i < streaks; i++) {
        const angle = Math.random() * Math.PI * 2;
        const radius = 700 + Math.random() * 2200;
        const x = Math.cos(angle) * radius;
        const y = Math.sin(angle) * radius * .7;
        const z = 1200 - Math.random() * 12000;
        linePositions.set([x, y, z, x, y, z], i * 6);
        ends.set([0, 1], i * 2);
        const seed = Math.random();
        streakSeeds.set([seed, seed], i * 2);
      }
      const streakGeometry = new THREE.BufferGeometry();
      streakGeometry.setAttribute('position', new THREE.BufferAttribute(linePositions, 3));
      streakGeometry.setAttribute('aEnd', new THREE.BufferAttribute(ends, 1));
      streakGeometry.setAttribute('aSeed', new THREE.BufferAttribute(streakSeeds, 1));
      this.streakMaterial = new THREE.ShaderMaterial({
        vertexShader: STREAK_VERTEX,
        fragmentShader: STREAK_FRAGMENT,
        uniforms: { uLength: { value: 0 }, uAmount: { value: 0 }, uColor: { value: SOFT_WHITE.clone().lerp(LIME, .25) } },
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
      });
      this.streaks = new THREE.LineSegments(streakGeometry, this.streakMaterial);
      this.streaks.frustumCulled = false;
      this.world.add(this.streaks);
    }

    // Floor grid (the CSS tunnel's depth grid, now true geometry).
    if (!mobile) {
      this.floorMaterial = new THREE.ShaderMaterial({
        vertexShader: FLOOR_VERTEX,
        fragmentShader: FLOOR_FRAGMENT,
        uniforms: { uColor: { value: GREEN.clone() }, uFade: { value: 0 }, uCell: { value: 220 } },
        transparent: true, depthWrite: false
      });
      this.floor = new THREE.Mesh(new THREE.PlaneGeometry(9000, 16000, 1, 1), this.floorMaterial);
      this.floor.rotation.x = -Math.PI / 2;
      this.floor.position.set(0, -1050, -5500);
      this.floor.frustumCulled = false;
      this.world.add(this.floor);
    }
  }

  buildFinale() {
    const mobile = this.mobile;
    this.finale = new THREE.Group();
    this.world.add(this.finale);

    // The chrome reflects an environment made from the studio's own frames.
    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envScene = new THREE.Scene();
    // A studio sky: bright overhead, a green-black horizon, dark floor.
    const sky = new THREE.SphereGeometry(40, 32, 16);
    const skyColors = [];
    const top = new THREE.Color('#ffffff').multiplyScalar(1.4);
    const horizon = new THREE.Color('#2c3a31');
    const bottom = new THREE.Color('#030504');
    const position = sky.getAttribute('position');
    for (let i = 0; i < position.count; i++) {
      const h = position.getY(i) / 40;
      const c = h > 0 ? horizon.clone().lerp(top, Math.pow(h, 1.6)) : horizon.clone().lerp(bottom, Math.pow(-h, .6));
      skyColors.push(c.r, c.g, c.b);
    }
    sky.setAttribute('color', new THREE.Float32BufferAttribute(skyColors, 3));
    this.envScene.add(new THREE.Mesh(sky, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
    const strip = new THREE.MeshBasicMaterial({ color: GREEN.clone().multiplyScalar(2.2) });
    const lime = new THREE.MeshBasicMaterial({ color: LIME.clone().multiplyScalar(1.6) });
    const white = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffffff').multiplyScalar(2.6) });
    [[-9, 6, strip], [9, -4, lime], [0, 10, white], [2, -10, strip]].forEach(([x, y, material]) => {
      const bar = new THREE.Mesh(new THREE.PlaneGeometry(14, 1.2), material);
      bar.position.set(x, y, -6);
      bar.lookAt(0, 0, 0);
      this.envScene.add(bar);
    });
    const softbox = new THREE.Mesh(new THREE.PlaneGeometry(12, 6), white);
    softbox.position.set(-6, 4, 9);
    softbox.lookAt(0, 0, 0);
    this.envScene.add(softbox);
    this.envFrames = [];
    for (let i = 0; i < 6; i++) {
      const material = new THREE.MeshBasicMaterial({ color: 0x222222 });
      const frame = new THREE.Mesh(new THREE.PlaneGeometry(7, 4), material);
      const angle = (i / 6) * Math.PI * 2;
      frame.position.set(Math.cos(angle) * 10, (i % 2 ? -2.5 : 2.5), Math.sin(angle) * 10);
      frame.lookAt(0, 0, 0);
      this.envScene.add(frame);
      this.envFrames.push(frame);
    }
    this.refreshEnvironment();

    this.chrome = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#e4e8e6'),
      metalness: 1,
      roughness: mobile ? .22 : .12,
      clearcoat: mobile ? 0 : .8,
      clearcoatRoughness: .08,
      envMapIntensity: 1.35,
      envMap: this.envTarget.texture
    });
    this.dollar = new THREE.Mesh(dollarGeometry(mobile), this.chrome);
    this.dollar.scale.setScalar(1.45);
    this.finale.add(this.dollar);

    this.rings = [];
    const ringMaterial = this.chrome;
    const ringSpecs = [
      { radius: 940, tube: 9, tilt: [1.15, 0.2, 0], speed: .22 },
      { radius: 1120, tube: 7, tilt: [0.4, 1.05, .3], speed: -.16 },
      { radius: 800, tube: 6, tilt: [1.9, -.5, .8], speed: .3, glow: true }
    ];
    ringSpecs.forEach(spec => {
      const material = spec.glow ? new THREE.MeshBasicMaterial({ color: GREEN.clone().multiplyScalar(1.8) }) : ringMaterial;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(spec.radius, spec.tube, mobile ? 8 : 16, mobile ? 90 : 220), material);
      ring.rotation.set(...spec.tilt);
      ring.userData = spec;
      this.finale.add(ring);
      this.rings.push(ring);
    });
    this.satellite = new THREE.Mesh(
      new THREE.SphereGeometry(16, 20, 20),
      new THREE.MeshBasicMaterial({ color: LIME.clone().multiplyScalar(2) })
    );
    this.finale.add(this.satellite);

    this.keyLight = new THREE.PointLight(GREEN, 6, 0, 0);
    this.keyLight.position.set(-900, 600, 700);
    this.rimLight = new THREE.PointLight(LIME, 3, 0, 0);
    this.rimLight.position.set(1000, -500, -300);
    this.finale.add(this.keyLight, this.rimLight, new THREE.AmbientLight(0xffffff, .25));

    // A soft green light behind the "$": the light at the end of the tunnel.
    this.haloMaterial = new THREE.ShaderMaterial({
      vertexShader: BEAM_VERTEX,
      fragmentShader: HALO_FRAGMENT,
      uniforms: { uColor: { value: GREEN.clone() }, uTime: { value: 0 }, uIntensity: { value: 0 } },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
    });
    this.halo = new THREE.Mesh(new THREE.PlaneGeometry(4400, 4400), this.haloMaterial);
    this.halo.position.z = -700;
    this.finale.add(this.halo);
  }

  refreshEnvironment() {
    if (this.disposed) return;
    const next = this.pmrem.fromScene(this.envScene, .035);
    this.envTarget?.dispose();
    this.envTarget = next;
    if (this.chrome) { this.chrome.envMap = next.texture; this.chrome.needsUpdate = true; }
  }

  buildComposer() {
    this.composer?.dispose();
    this.composer = null;
    this.film = null;
    this.bloom = null;
    if (this.quality === 0) return;
    const { width, height } = this.size;
    // Multisampled target: without it the composer renders aliased edges that
    // crawl and flicker on the chrome and rings as they move.
    const target = new THREE.WebGLRenderTarget(width * this.pixelRatio, height * this.pixelRatio, { type: THREE.HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(this.renderer, target);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    if (this.quality >= 2) {
      this.bloom = new UnrealBloomPass(new THREE.Vector2(width, height), .38, .45, .86);
      this.composer.addPass(this.bloom);
    } else {
      this.bloom = null;
    }
    this.film = new ShaderPass(FILM_SHADER);
    this.composer.addPass(this.film);
    this.composer.addPass(new OutputPass());
    this.composer.setPixelRatio(this.pixelRatio);
    this.composer.setSize(width, height);
  }

  /* ── cards ── */

  setCards(cards) {
    this.clearCards();
    this.cards = cards;
    const vw = this.size?.width || innerWidth;
    const isMobile = vw < 768;
    cards.forEach((card, index) => {
      const w = isMobile ? Math.round(card.w * .55) : card.w;
      const h = isMobile ? Math.round(card.h * .55) : card.h;
      const { label, play } = drawLabels(card, w, h, isMobile);
      const uniforms = {
        uPoster: { value: this.blank }, uVideo: { value: this.blank }, uLabel: { value: label }, uPlay: { value: play },
        uPosterScale: { value: new THREE.Vector2(1, 1) }, uVideoScale: { value: new THREE.Vector2(1, 1) },
        uVideoMix: { value: 0 }, uOpacity: { value: 0 }, uHover: { value: 0 }, uSplit: { value: 0 },
        uBlur: { value: 0 }, uTime: { value: 0 }, uRadius: { value: isMobile ? 8 : 12 },
        uSize: { value: new THREE.Vector2(w, h) }, uPointer: { value: new THREE.Vector2(.5, .5) }, uBend: { value: 0 }
      };
      const material = new THREE.ShaderMaterial({
        vertexShader: CARD_VERTEX, fragmentShader: CARD_FRAGMENT, uniforms,
        transparent: true, depthWrite: true
      });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 24, 1), material);
      mesh.frustumCulled = false;
      // Fixed draw order (far to near): sorting by distance alone flips
      // overlapping transparent frames from one frame to the next.
      mesh.renderOrder = cards.length - index;
      this.cardGroup.add(mesh);
      const item = {
        card, index, mesh, uniforms, w, h, label, play,
        hover: 0, hoverTarget: 0, pointerTarget: new THREE.Vector2(.5, .5),
        video: null, videoTexture: null, videoState: 'none', videoUrl: tunnelPreviewUrl(card.project),
        layout: null
      };
      const poster = mediaUrl(card.project?.poster || '');
      if (poster) {
        this.textureLoader.load(poster, texture => {
          if (this.disposed || !this.items.includes(item)) { texture.dispose(); return; }
          texture.colorSpace = THREE.SRGBColorSpace;
          texture.anisotropy = this.renderer.capabilities.getMaxAnisotropy() >= 4 ? 4 : 1;
          uniforms.uPoster.value = texture;
          uniforms.uPosterScale.value = coverScale(w / h, texture.image.width / texture.image.height);
          item.posterTexture = texture;
          if (index < this.envFrames.length) {
            const frame = this.envFrames[index];
            frame.material.dispose();
            frame.material = new THREE.MeshBasicMaterial({ map: texture });
            clearTimeout(this.envTimer);
            this.envTimer = setTimeout(() => this.refreshEnvironment(), 120);
          }
        });
      }
      this.items.push(item);
    });
    // Redraw labels once the studio mono face is available.
    if (document.fonts?.load) {
      document.fonts.load(`12px ${MONO}`).then(() => {
        if (this.disposed || this.cards !== cards) return;
        this.items.forEach(item => {
          const next = drawLabels(item.card, item.w, item.h, isMobile);
          item.label.dispose(); item.play.dispose();
          item.label = next.label; item.play = next.play;
          item.uniforms.uLabel.value = next.label;
          item.uniforms.uPlay.value = next.play;
        });
      }).catch(() => {});
    }
  }

  clearCards() {
    this.items.forEach(item => {
      this.releaseVideo(item);
      item.mesh.geometry.dispose();
      item.mesh.material.dispose();
      item.label.dispose();
      item.play.dispose();
      item.posterTexture?.dispose();
      this.cardGroup.remove(item.mesh);
    });
    this.items = [];
  }

  /* ── video loops ── */

  ensureVideo(item) {
    if (item.video || !item.videoUrl || item.videoState === 'failed') return;
    const url = mediaUrl(item.videoUrl);
    if (!url) { item.videoState = 'failed'; return; }
    const video = document.createElement('video');
    video.crossOrigin = 'anonymous';
    video.muted = true;
    video.defaultMuted = true;
    video.loop = true;
    video.playsInline = true;
    video.preload = 'auto';
    video.setAttribute('muted', '');
    video.setAttribute('playsinline', '');
    video.setAttribute('webkit-playsinline', '');
    item.videoState = 'loading';
    video.addEventListener('loadedmetadata', () => {
      const start = mediaStartTime(video.duration, .5);
      if (start > 0) video.currentTime = start;
      item.uniforms.uVideoScale.value = coverScale(item.w / item.h, video.videoWidth / video.videoHeight);
    }, { once: true });
    video.addEventListener('playing', () => { if (item.video === video) item.videoState = 'playing'; });
    video.addEventListener('error', () => {
      if (item.video !== video) return;
      // Usually a CDN without CORS headers. Keep the poster; do not retry.
      this.releaseVideo(item);
      item.videoState = 'failed';
    });
    video.src = url;
    const texture = new THREE.VideoTexture(video);
    texture.colorSpace = THREE.SRGBColorSpace;
    // Mipmaps keep small, distant frames from sparkling while the video plays.
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.generateMipmaps = true;
    item.video = video;
    item.videoTexture = texture;
    item.uniforms.uVideo.value = texture;
  }

  releaseVideo(item) {
    const { video, videoTexture } = item;
    item.video = null;
    item.videoTexture = null;
    if (item.videoState !== 'failed') item.videoState = 'none';
    item.uniforms.uVideo.value = this.blank;
    item.uniforms.uVideoMix.value = 0;
    if (video) {
      video.pause();
      video.removeAttribute('src');
      video.load();
    }
    videoTexture?.dispose();
  }

  updateVideos(now, playable) {
    if (now - this.lastVideoPass < 250) return;
    this.lastVideoPass = now;
    const maxPlaying = this.mobile ? 1 : 4;
    const maxLoaded = this.mobile ? 1 : 6;
    const candidates = this.items
      .filter(item => item.videoUrl && item.videoState !== 'failed' && item.layout?.visible
        && item.layout.effectiveZ > (this.mobile ? -1800 : -2600) && item.layout.effectiveZ < 1250)
      .sort((a, b) => Math.abs(a.layout.effectiveZ - 300) - Math.abs(b.layout.effectiveZ - 300));
    let wanted = playable ? candidates.slice(0, maxPlaying) : [];

    // Phones: only the nearest card, once the swipe has settled for 240 ms.
    if (this.mobile && wanted.length) {
      const nearest = wanted[0].index;
      if (nearest !== this.mobileCandidate) { this.mobileCandidate = nearest; this.mobileCandidateSince = now; }
      if (now - this.mobileCandidateSince < 240) wanted = [];
    }

    const wantedSet = new Set(wanted);
    wanted.forEach(item => {
      this.ensureVideo(item);
      if (item.video && item.video.paused) item.video.play().catch(() => {});
    });
    const loaded = this.items.filter(item => item.video);
    loaded.forEach(item => {
      if (wantedSet.has(item)) return;
      item.video.pause();
      if (item.videoState === 'playing') item.videoState = 'paused';
    });
    // Release decoders that are far away or over the budget.
    const keep = new Set(candidates.slice(0, maxLoaded));
    loaded.forEach(item => { if (!wantedSet.has(item) && !keep.has(item)) this.releaseVideo(item); });
    if (this.mobile) loaded.forEach(item => { if (!wantedSet.has(item)) this.releaseVideo(item); });
  }

  /* ── input ── */

  setState(next) {
    const wasReady = this.state.ready;
    Object.assign(this.state, next);
    if (!wasReady && this.state.ready && this.introStart < 0) this.introStart = performance.now();
  }

  setPointer(x, y) {
    this.pointer.set(x, y);
  }

  setHover(index, active, u = .5, v = .5) {
    const item = this.items[index];
    if (!item) return;
    item.hoverTarget = active ? 1 : 0;
    item.pointerTarget.set(u, 1 - v);
  }

  resize() {
    const width = this.canvas.clientWidth || innerWidth;
    const height = this.canvas.clientHeight || innerHeight;
    const crossedBreakpoint = this.size && (this.size.width < 768) !== (width < 768);
    this.size = { width, height };
    const dpr = window.devicePixelRatio || 1;
    this.pixelRatio = Math.min(dpr, this.mobile ? 1.25 : (this.quality === 2 ? 1.5 : 1.25));
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(width, height, false);
    this.perspective = perspectiveFor(width);
    this.baseFov = THREE.MathUtils.radToDeg(2 * Math.atan((height / 2) / this.perspective));
    this.camera.aspect = width / height;
    this.camera.fov = this.baseFov;
    this.camera.updateProjectionMatrix();
    this.dustMaterial.uniforms.uPixel.value = this.pixelRatio;
    this.dustMaterial.uniforms.uPerspective.value = this.perspective;
    if (this.composer) {
      this.composer.setPixelRatio(this.pixelRatio);
      this.composer.setSize(width, height);
      this.bloom?.setSize(width, height);
    }
    if (this.film) this.film.uniforms.uResolution.value.set(width * this.pixelRatio, height * this.pixelRatio);
    if (crossedBreakpoint && this.cards.length) this.setCards(this.cards);
  }

  /* ── per-frame layout (mirrors CardTunnel) ── */

  layoutCards(cameraZ, clampedCameraZ, dt) {
    const { width: vw, height: vh } = this.size;
    const isMobile = vw < 768;
    const spread = isMobile ? 1.2 : 1.6;
    const spreadY = isMobile ? 2.4 : spread;
    const zStretch = isMobile ? 1.4 : 1;
    const convergeStart = -2000;
    const exitStart = 650;
    const focusZ = 450;
    const reduced = this.reducedMotion;
    const speed = clamp(Math.abs(this.velocity) / 5000, 0, 1);

    this.items.forEach((item, i) => {
      const { card, uniforms, mesh, w: cardW, h: cardH } = item;
      const z = card.z * zStretch;
      const effectiveZ = z + cameraZ;
      let cf = 0;
      if (effectiveZ >= 0) cf = 1;
      else if (effectiveZ > convergeStart) cf = (effectiveZ - convergeStart) / -convergeStart;
      const curX = card.x * spread * (1 - cf);
      const curY = card.y * spreadY * (1 - cf);

      const targetFocusW = isMobile ? vw * .7 : vw * .42;
      const scaleByW = targetFocusW / cardW;
      const scaleByH = (vh * .45) / cardH;
      const fullScale = isMobile ? Math.min(scaleByW, scaleByH) : scaleByW;

      let ep = 0, exitX = 0, exitY = 0, exitShrink = 1;
      if (effectiveZ > exitStart) {
        ep = clamp((effectiveZ - exitStart) / 700, 0, 1);
        const easeOut = ep * ep;
        const dir = EXIT_DIRS[EXIT_ORDER[i % EXIT_ORDER.length]];
        exitX = dir.x * easeOut * vw * .9;
        exitY = dir.y * easeOut * vh * .9;
        exitShrink = 1 - ep;
      }
      let holdScale = 1;
      if (effectiveZ > 0) {
        const persp = isMobile ? 1200 : 2200;
        const perspMag = persp / Math.max(persp - effectiveZ, 100);
        const target = effectiveZ < focusZ ? 1 + (effectiveZ / focusZ) * (fullScale - 1) : fullScale;
        holdScale = Math.max((target / perspMag) * exitShrink, .02);
      }
      const visible = ep < 1;
      // Frames stay solid longer on their way out, then clear quickly.
      const opacity = clamp(1 - Math.pow(ep, 2.2), 0, 1);

      item.hover = damp(item.hover, item.hoverTarget, item.hoverTarget ? 9 : 6, dt);
      uniforms.uPointer.value.lerp(item.pointerTarget, 1 - Math.exp(-12 * dt));

      // Real 3D: the layout's tilt, released as each frame comes into focus,
      // plus a hover tilt toward the pointer.
      const tiltRelease = 1 - cf;
      const deg = THREE.MathUtils.degToRad;
      const hoverTiltX = reduced ? 0 : (uniforms.uPointer.value.y - .5) * .16 * item.hover;
      const hoverTiltY = reduced ? 0 : (uniforms.uPointer.value.x - .5) * -.2 * item.hover;
      // Click targets follow the frame without its hover motion, so the
      // target never slides out from under the pointer (hover on/off flicker).
      mesh.rotation.set(deg(card.rx * 2.4) * tiltRelease, deg(card.ry * 2.4) * tiltRelease, 0);
      mesh.position.set((curX / 100) * vw + exitX, -((curY / 100) * vh + exitY), z + clampedCameraZ);
      mesh.scale.set(cardW * holdScale, cardH * holdScale, 1);
      mesh.visible = visible;
      mesh.updateMatrixWorld();
      item.hitMatrix = (item.hitMatrix || new THREE.Matrix4()).copy(mesh.matrixWorld);
      mesh.rotation.x += hoverTiltX;
      mesh.rotation.y -= hoverTiltY;
      mesh.position.z += item.hover * 30;

      // Defocus: sharp at the focus plane, soft far behind (desktop only).
      const focusDistance = Math.abs(effectiveZ - 380);
      const blur = this.mobile || reduced ? 0 : clamp((focusDistance - 900) / 2600, 0, 1) * .85;
      uniforms.uBlur.value = effectiveZ > 380 ? 0 : blur * (1 - item.hover);
      uniforms.uOpacity.value = opacity * this.intro;
      uniforms.uHover.value = item.hover;
      uniforms.uSplit.value = reduced ? 0 : speed * .004 + item.hover * .0008;
      uniforms.uBend.value = reduced ? 0 : this.velocityNorm * 70 * holdScale;
      uniforms.uTime.value = this.time;
      const mixTarget = item.videoState === 'playing' && item.video && !item.video.paused ? 1 : 0;
      uniforms.uVideoMix.value = damp(uniforms.uVideoMix.value, mixTarget, 4, dt);

      item.layout = { effectiveZ, visible, holdScale, focused: effectiveZ > 300 && ep < .4 };
    });
  }

  projectHitTargets() {
    const { width, height } = this.size;
    const corners = [new THREE.Vector3(-.5, .5, 0), new THREE.Vector3(.5, .5, 0), new THREE.Vector3(.5, -.5, 0), new THREE.Vector3(-.5, -.5, 0)];
    const out = this.items.map(item => {
      if (!item.mesh.visible || !item.hitMatrix || item.uniforms.uOpacity.value < .05) return null;
      const points = corners.map(corner => {
        const p = corner.clone().applyMatrix4(item.hitMatrix).project(this.camera);
        return { x: (p.x * .5 + .5) * width, y: (-p.y * .5 + .5) * height, behind: p.z > 1 };
      });
      if (points.some(p => p.behind)) return null;
      const left = Math.min(...points.map(p => p.x));
      const top = Math.min(...points.map(p => p.y));
      const right = Math.max(...points.map(p => p.x));
      const bottom = Math.max(...points.map(p => p.y));
      const w = right - left, h = bottom - top;
      if (w < 10 || h < 10 || right < 0 || bottom < 0 || left > width || top > height) return null;
      return {
        left, top, width: w, height: h,
        polygon: points.map(p => `${((p.x - left) / w * 100).toFixed(2)}% ${((p.y - top) / h * 100).toFixed(2)}%`).join(',')
      };
    });
    this.onLayout?.(out);
  }

  /* ── loop ── */

  loop(now) {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    const dt = this.lastFrame ? Math.min(.064, (now - this.lastFrame) / 1000) : 1 / 60;
    this.lastFrame = now;
    const { cameraZ, maxZ, paused, covered, ready } = this.state;
    const { height: vh } = this.size;

    // Nothing to draw once About fully covers the tunnel, while a film, menu
    // or another page covers it, or behind the loader: the last frame stays.
    const onScreen = this.pageVisible && cameraZ < maxZ + vh;
    if (!onScreen || ((covered || !ready) && this.renderedOnce)) {
      this.updateVideos(now, false);
      return;
    }
    this.time += dt;
    const clampedCameraZ = Math.min(cameraZ, maxZ);

    const rawVelocity = (cameraZ - this.lastCameraZ) / Math.max(dt, .001);
    this.lastCameraZ = cameraZ;
    this.velocity = damp(this.velocity, this.reducedMotion ? 0 : rawVelocity, 6, dt);
    this.velocityNorm = clamp(this.velocity / 5000, -1, 1);
    const speed = Math.abs(this.velocityNorm);

    if (ready && this.introStart >= 0 && !this.reducedMotion) {
      this.intro = easeOutExpo(clamp((now - this.introStart - 350) / 2600, 0, 1));
    } else if (ready) {
      this.intro = 1;
    }

    // Camera: an intro dolly, pointer parallax and a speed kick on the FOV.
    this.pointerSmooth.lerp(this.pointer, 1 - Math.exp(-3 * dt));
    const sway = this.reducedMotion || this.mobile ? 0 : 1;
    const drift = sway ? Math.sin(this.time * .23) * 14 : 0;
    this.camera.position.set(
      this.pointerSmooth.x * 70 * sway + drift,
      this.pointerSmooth.y * 45 * sway + (sway ? Math.cos(this.time * .19) * 9 : 0),
      this.perspective + (1 - this.intro) * 2400
    );
    this.camera.lookAt(this.pointerSmooth.x * 18 * sway, this.pointerSmooth.y * 12 * sway, -600);
    this.camera.rotation.z += (1 - this.intro) * .08 + (sway ? this.velocityNorm * -.012 : 0);
    this.camera.fov = this.baseFov * (1 + speed * .085 + (1 - this.intro) * .25);
    this.camera.updateProjectionMatrix();

    this.world.position.z = clampedCameraZ;
    this.layoutCards(cameraZ, clampedCameraZ, dt);

    // Atmosphere and the chrome "$" at the far end of the tunnel.
    const fade = this.intro;
    this.dustMaterial.uniforms.uTime.value = this.time;
    this.dustMaterial.uniforms.uFade.value = fade;
    if (this.streakMaterial) {
      this.streakMaterial.uniforms.uLength.value = speed * 1400;
      this.streakMaterial.uniforms.uAmount.value = clamp((speed - .08) * 1.6, 0, 1) * fade;
    }
    if (this.floorMaterial) this.floorMaterial.uniforms.uFade.value = fade;
    const finaleZ = -(maxZ + 1500);
    this.finale.position.z = finaleZ;
    const approach = clamp((clampedCameraZ - (maxZ - 2600)) / 2600, 0, 1);
    this.finale.visible = true;
    this.haloMaterial.uniforms.uTime.value = this.time;
    this.haloMaterial.uniforms.uIntensity.value = (.045 + approach * .075) * fade;
    const spin = this.reducedMotion ? 0 : this.time;
    this.dollar.rotation.y = this.reducedMotion ? .35 : Math.sin(spin * .42) * .55 + this.pointerSmooth.x * .35;
    this.dollar.rotation.x = this.pointerSmooth.y * -.18;
    this.dollar.position.y = this.reducedMotion ? 0 : Math.sin(spin * .8) * 18;
    this.rings.forEach((ring, i) => {
      const { tilt, speed: ringSpeed } = ring.userData;
      ring.rotation.x = tilt[0] + spin * ringSpeed * .4;
      ring.rotation.y = tilt[1] + spin * ringSpeed;
      ring.rotation.z = tilt[2] + i * .2;
    });
    this.satellite.position.set(Math.cos(spin * .9) * 760, Math.sin(spin * .9) * 260, Math.sin(spin * .9) * 520);
    this.finale.scale.setScalar(.9 + approach * .1);

    if (this.film) {
      this.film.uniforms.uTime.value = this.time;
      this.film.uniforms.uVelocity.value = speed;
    }
    if (this.bloom) this.bloom.strength = .34 + approach * .18;

    const start = performance.now();
    if (this.composer) this.composer.render(dt);
    else this.renderer.render(this.scene, this.camera);
    this.renderedOnce = true;
    this.trackPerformance(performance.now() - start, dt);

    this.projectHitTargets();
    this.updateVideos(now, ready && !paused && cameraZ < maxZ - 200);
  }

  // Step down when the device cannot hold the frame rate: bloom first, then
  // the film pass and resolution.
  trackPerformance(cpuMs, dt) {
    if (this.mobile || this.intro < 1) return;
    this.frameSamples.push(dt * 1000);
    if (this.frameSamples.length < 90) return;
    const average = this.frameSamples.reduce((a, b) => a + b, 0) / this.frameSamples.length;
    this.frameSamples = [];
    if (average > 24 && this.quality > 0) {
      this.quality -= 1;
      this.resize();
      this.buildComposer();
    }
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    clearTimeout(this.envTimer);
    this.canvas.removeEventListener('webglcontextlost', this.lostHandler);
    document.removeEventListener('visibilitychange', this.visibilityHandler);
    this.clearCards();
    this.scene.traverse(object => {
      object.geometry?.dispose();
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      materials.forEach(material => material?.dispose());
    });
    this.envScene.traverse(object => { object.geometry?.dispose(); object.material?.dispose(); });
    this.envTarget?.dispose();
    this.pmrem.dispose();
    this.composer?.dispose();
    this.blank.dispose();
    this.renderer.dispose();
  }
}
