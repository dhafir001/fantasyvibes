import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { MEDIA_CONFIG } from './config.js';

// ============================================================================
// DOM Elements
// ============================================================================
const canvas = document.getElementById('world');
const entryOverlay = document.getElementById('entryOverlay');
const enterBtn = document.getElementById('enterBtn');
const lightbox = document.getElementById('lightbox');
const lightboxClose = document.getElementById('lightboxClose');
const lightboxContent = document.getElementById('lightboxContent');
const bgmAudio = document.getElementById('bgmAudio');
const letterModal = document.getElementById('letterModal');
const letterClose = document.getElementById('letterClose');
const letterTitle = document.getElementById('letterTitle');
const letterBody = document.getElementById('letterBody');
const letterSign = document.getElementById('letterSign');
bgmAudio.src = MEDIA_CONFIG.bgm;

// ============================================================================
// Deterministic PRNG & Math Helpers
// ============================================================================
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(20261219);
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const smoothstep = (e0, e1, x) => {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};
const smootherstep = (e0, e1, x) => {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * t * (t * (t * 6 - 15) + 10);
};

// Combined media pool (foto1..10.png & video1..6.mp4)
let photoCursor = 0;
let videoCursor = 0;
let dropSequence = 0;
function nextMediaDescriptor() {
  dropSequence++;
  // Every 4th card is a video so videos stay light, smooth & special
  if (dropSequence % 4 === 0) {
    const v = MEDIA_CONFIG.videos[videoCursor % MEDIA_CONFIG.videos.length];
    videoCursor++;
    return { type: 'video', ...v };
  }
  const p = MEDIA_CONFIG.photos[photoCursor % MEDIA_CONFIG.photos.length];
  photoCursor++;
  return { type: 'photo', ...p };
}

// ============================================================================
// Audio (assets/bgm.mp3) + Gentle Audio Reactivity
// ============================================================================
let audioCtx = null;
let analyser = null;
let freqData = null;
let isMuted = false;
const bgmBaseVolume = 0.65;
let bgmTargetVolume = bgmBaseVolume;

function initAudioGraph() {
  if (audioCtx) return;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    audioCtx = new AC();
    const src = audioCtx.createMediaElementSource(bgmAudio);
    analyser = audioCtx.createAnalyser();
    analyser.fftSize = 128;
    analyser.smoothingTimeConstant = 0.85;
    src.connect(analyser);
    analyser.connect(audioCtx.destination);
    freqData = new Uint8Array(analyser.frequencyBinCount);
  } catch {
    analyser = null;
  }
}

function getBeatLevel() {
  if (!analyser || !freqData || bgmAudio.paused || isMuted) return 0;
  analyser.getByteFrequencyData(freqData);
  let sum = 0;
  const bins = Math.min(10, freqData.length);
  for (let i = 0; i < bins; i++) sum += freqData[i];
  return sum / (bins * 255);
}


// Gentle ethereal chime played when a bench memory vanishes into dust as player nears
function playDissolveChime(freq = 587.33) {
  if (!audioCtx || isMuted) return;
  try {
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const osc2 = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sine';
    osc2.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    osc2.frequency.setValueAtTime(freq * 1.5, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.055, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 2.8);
    osc.connect(gain);
    osc2.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now);
    osc2.start(now);
    osc.stop(now + 2.9);
    osc2.stop(now + 2.9);
  } catch {}
}


let ambientGain = null;
function initAmbientLayer() {
  if (!audioCtx || ambientGain) return;
  try {
    const bufSize = audioCtx.sampleRate * 2;
    const buf = audioCtx.createBuffer(1, bufSize, audioCtx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < bufSize; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (last + 0.02 * white) / 1.02;
      last = data[i];
      data[i] *= 2.4;
    }
    const noise = audioCtx.createBufferSource();
    noise.buffer = buf;
    noise.loop = true;
    const filter = audioCtx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 340;
    ambientGain = audioCtx.createGain();
    ambientGain.gain.value = 0.018;
    noise.connect(filter);
    filter.connect(ambientGain);
    ambientGain.connect(audioCtx.destination);
    noise.start();
  } catch {}
}


// Delicate crystalline glass wind chime (furin) sound
function playFurinChime(freq = 1760) {
  if (!audioCtx || isMuted) return;
  try {
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const osc2 = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sine';
    osc2.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    osc2.frequency.setValueAtTime(freq * 2.756, now); // metallic-glass overtone
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.032, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.9);
    osc.connect(gain); osc2.connect(gain); gain.connect(audioCtx.destination);
    osc.start(now); osc2.start(now); osc.stop(now + 2.0); osc2.stop(now + 2.0);
  } catch {}
}

function startBGM() {
  bgmAudio.volume = bgmBaseVolume;
  initAudioGraph();
  initAmbientLayer();
  if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
  bgmAudio.play().catch(() => {});
}

// ============================================================================
// Scene, Camera, Renderer, Selective Bloom
// ============================================================================
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x040812);
scene.fog = new THREE.FogExp2(0x060c18, 0.0125);

const camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.1, 180);
const PLAYER_EYE_H = 1.72;
const playerPos = new THREE.Vector3(0, PLAYER_EYE_H, 11.4);
camera.position.copy(playerPos);

let yaw = 0;
let pitch = 0.14;
camera.rotation.order = 'YXZ';

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setSize(window.innerWidth, window.innerHeight);
const isTouchDevice = window.matchMedia('(pointer: coarse)').matches || ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
renderer.setPixelRatio(Math.min(window.devicePixelRatio, isTouchDevice ? 1.5 : 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.06;

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  0.46, 0.62, 0.33
);
composer.addPass(bloomPass);
composer.addPass(new OutputPass());

// ============================================================================
// Twilight Aurora Sky Dome & Twinkling Stars
// ============================================================================
const skyUniforms = { uTime: { value: 0 } };
scene.add(new THREE.Mesh(
  new THREE.SphereGeometry(96, 32, 20),
  new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: skyUniforms,
    vertexShader: /* glsl */ `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float uTime; varying vec3 vDir;
      void main() {
        float h = clamp(vDir.y, 0.0, 1.0);
        vec3 col = mix(vec3(0.14,0.09,0.19), vec3(0.05,0.07,0.16), smoothstep(0.0,0.28,h));
        col = mix(col, vec3(0.02,0.04,0.10), smoothstep(0.24,0.85,h));
        float aurora = sin(vDir.x * 3.8 + uTime * 0.18) * cos(vDir.z * 3.2 - uTime * 0.14);
        float band = smoothstep(0.04,0.25,h) * smoothstep(0.58,0.18,h);
        col += mix(vec3(0.06,0.22,0.24), vec3(0.24,0.10,0.20), 0.5 + 0.5 * aurora) * band * 0.36;
        gl_FragColor = vec4(col, 1.0);
      }
    `
  })
));

const starPos = new Float32Array(720 * 3);
for (let i = 0; i < 720; i++) {
  const th = rand() * Math.PI * 2, ph = Math.acos(0.12 + rand() * 0.88), r = 68 + rand() * 20;
  starPos[i * 3] = Math.sin(ph) * Math.cos(th) * r;
  starPos[i * 3 + 1] = Math.cos(ph) * r;
  starPos[i * 3 + 2] = Math.sin(ph) * Math.sin(th) * r;
}
const starGeo = new THREE.BufferGeometry();
starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xf6f0ff, size: 0.42, transparent: true, opacity: 0.8, depthWrite: false })));

// ============================================================================

// Soft ethereal ground mist drifting across the reflective garden floor
const mistRingMat = new THREE.MeshBasicMaterial({
  color: 0x3b2848, transparent: true, opacity: 0.10, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false
});
const mistRings = [];
for (let i = 0; i < 4; i++) {
  const m = new THREE.Mesh(new THREE.RingGeometry(4.5 + i * 3.2, 6.2 + i * 3.6, 64), mistRingMat.clone());
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.08 + i * 0.04;
  m.material.color.setHex(i % 2 === 0 ? 0x264852 : 0x4b243d);
  scene.add(m);
  mistRings.push({ mesh: m, phase: i * 1.6, baseOp: 0.08 + i * 0.015 });
}

// Luminous celestial halo moon subtly diffused behind the sakura canopy
const moonHalo = new THREE.Mesh(
  new THREE.PlaneGeometry(52, 52),
  new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        float r = length((vUv - 0.5) * 2.0);
        float glow = exp(-r * r * 3.8) * 0.32;
        vec3 col = mix(vec3(0.45, 0.16, 0.28), vec3(0.95, 0.65, 0.78), smoothstep(0.6, 0.0, r));
        gl_FragColor = vec4(col * glow, glow);
      }
    `
  })
);
moonHalo.position.set(0, 14.5, -52);
scene.add(moonHalo);


// ============================================================================
// Expanded World: Tranquil Pond, Self-Assembling Arched Bridge,
// Self-Assembling Crimson Torii Gate & 2 Self-Assembling Garden Gazebos!
// ============================================================================

// Reflective dark pond spanning underneath the north bridge (z = -17.5)
const pondMat = new THREE.MeshStandardMaterial({
  color: 0x071422,
  roughness: 0.12,
  metalness: 0.88,
  emissive: 0x160916,
  transparent: true,
  opacity: 0.92
});
const pondMesh = new THREE.Mesh(new THREE.CircleGeometry(11.5, 64), pondMat);
pondMesh.rotation.x = -Math.PI / 2;
pondMesh.scale.set(1.55, 0.62, 1);
pondMesh.position.set(0, 0.025, -17.5);
scene.add(pondMesh);

// Subtle cyan ripple rings on the pond
const pondRing = new THREE.Mesh(
  new THREE.RingGeometry(2.6, 2.75, 48),
  new THREE.MeshBasicMaterial({ color: 0x3ef2c8, transparent: true, opacity: 0.25, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false })
);
pondRing.rotation.x = -Math.PI / 2;
pondRing.position.set(0, 0.04, -17.5);
scene.add(pondRing);

// Helper: self-assembling piece (starts invisible/floating below, fades & lifts into place!)
const bridgePieces = [];
const BRIDGE_START_Z = -10.5;
const BRIDGE_END_Z = -24.5;
const BRIDGE_LEN = Math.abs(BRIDGE_END_Z - BRIDGE_START_Z);
const PLANK_COUNT = 22;

for (let i = 0; i < PLANK_COUNT; i++) {
  const t = i / (PLANK_COUNT - 1);
  const z = THREE.MathUtils.lerp(BRIDGE_START_Z, BRIDGE_END_Z, t);
  const archY = Math.sin(t * Math.PI) * 1.65;

  const pieceGroup = new THREE.Group();
  const woodM = new THREE.MeshStandardMaterial({ color: 0x5c362c, roughness: 0.78, emissive: 0x16242a, transparent: true, opacity: 0 });
  const railM = new THREE.MeshStandardMaterial({ color: 0x8f242e, roughness: 0.65, emissive: 0x1c0a0e, transparent: true, opacity: 0 });
  const wireM = new THREE.MeshBasicMaterial({ color: 0x4ef5d2, wireframe: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending });

  const plank = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.14, 0.56), woodM);
  const plankWire = new THREE.Mesh(new THREE.BoxGeometry(3.42, 0.16, 0.58), wireM);
  pieceGroup.add(plank, plankWire);

  // Arched side railings & posts on every piece
  [-1.62, 1.62].forEach((rx) => {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, i % 5 === 0 ? 1.05 : 0.82, 0.14), railM);
    post.position.set(rx, i % 5 === 0 ? 0.52 : 0.41, 0);
    pieceGroup.add(post);

    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.10, 0.72), railM);
    bar.position.set(rx, 0.78, 0);
    pieceGroup.add(bar);

    // Glowing lantern cap every 5th post
    if (i % 5 === 0) {
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 10), new THREE.MeshBasicMaterial({ color: 0xffd292, transparent: true, opacity: 0 }));
      cap.position.set(rx, 1.12, 0);
      cap.userData.isLanternCap = true;
      pieceGroup.add(cap);
    }
  });

  pieceGroup.position.set(0, archY, z);
  pieceGroup.visible = false;
  scene.add(pieceGroup);

  bridgePieces.push({ group: pieceGroup, baseY: archY, z, woodM, railM, wireM, progress: 0 });
}

// Self-Assembling Giant Crimson Torii Gate right across the bridge (z = -28)
const toriiGroup = new THREE.Group();
toriiGroup.position.set(0, 0, -28.0);
const toriiMat = new THREE.MeshStandardMaterial({ color: 0xa81f2a, roughness: 0.52, emissive: 0x260609, transparent: true, opacity: 0 });
const toriiDarkMat = new THREE.MeshStandardMaterial({ color: 0x1e181d, roughness: 0.65, transparent: true, opacity: 0 });
const toriiWireMat = new THREE.MeshBasicMaterial({ color: 0xff6e8e, wireframe: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending });
const toriiParts = [];

function addToriiPart(geo, mat, pos, order) {
  const m = new THREE.Mesh(geo, mat);
  const w = new THREE.Mesh(geo, toriiWireMat);
  m.position.copy(pos); w.position.copy(pos);
  m.visible = false; w.visible = false;
  toriiGroup.add(m, w);
  toriiParts.push({ mesh: m, wire: w, baseY: pos.y, order, p: 0 });
}

addToriiPart(new THREE.CylinderGeometry(0.38, 0.46, 7.6, 14), toriiMat, new THREE.Vector3(-3.4, 3.8, 0), 0.0);
addToriiPart(new THREE.CylinderGeometry(0.38, 0.46, 7.6, 14), toriiMat, new THREE.Vector3( 3.4, 3.8, 0), 0.12);
addToriiPart(new THREE.BoxGeometry(9.2, 0.52, 0.46), toriiMat, new THREE.Vector3(0, 6.2, 0), 0.35);
addToriiPart(new THREE.BoxGeometry(10.8, 0.62, 0.72), toriiMat, new THREE.Vector3(0, 7.65, 0), 0.55);
addToriiPart(new THREE.BoxGeometry(11.4, 0.36, 0.86), toriiDarkMat, new THREE.Vector3(0, 8.08, 0), 0.70);
addToriiPart(new THREE.BoxGeometry(1.05, 1.35, 0.28), toriiDarkMat, new THREE.Vector3(0, 6.9, 0.18), 0.82);

// Glowing shrine altar lantern beyond the Torii gate
const shrineLight = new THREE.PointLight(0xff4c6e, 0, 14, 1.6);
shrineLight.position.set(0, 3.8, -28.0);
scene.add(shrineLight);
scene.add(toriiGroup);

// 2 Self-Assembling Open-Air Garden Gazebos (East & West)
const gazebos = [];
function createGazebo(x, z) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  const gWood = new THREE.MeshStandardMaterial({ color: 0x4f342b, roughness: 0.82, transparent: true, opacity: 0 });
  const gRoof = new THREE.MeshStandardMaterial({ color: 0x262130, roughness: 0.7, transparent: true, opacity: 0 });
  const gGlow = new THREE.PointLight(0xffb8dc, 0, 10, 1.8);
  gGlow.position.set(0, 2.4, 0);

  const floor = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.8, 0.22, 6), gWood); floor.position.y = 0.11;
  g.add(floor, gGlow);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 3.1, 8), gWood);
    col.position.set(Math.cos(a) * 2.1, 1.65, Math.sin(a) * 2.1);
    g.add(col);
  }
  const roof = new THREE.Mesh(new THREE.ConeGeometry(3.5, 1.7, 6), gRoof);
  roof.position.y = 3.95;
  g.add(roof);
  g.visible = false;
  scene.add(g);
  gazebos.push({ group: g, x, z, gWood, gRoof, gGlow, p: 0 });
}
createGazebo(19.5, -1.0);
createGazebo(-19.5, -1.0);


// ============================================================================
// Versi 15 Rich Environment: Mountain Horizon, Perimeter Sakura Grove,
// Bamboo Clusters, Garden Bushes, Toro Nagashi Water Lanterns, Shrine Altar & Footsteps
// ============================================================================

// 1) 3-Layer Mystical Sumi-e Misty Mountain Ranges (continuous smooth GLSL ridges fading into twilight fog!)
const mountainLayers = [
  { r: 47, h: 14, baseCol: 'vec3(0.05, 0.06, 0.13)', mistCol: 'vec3(0.14, 0.10, 0.22)', rimCol: 'vec3(0.55, 0.32, 0.48)', seed: 1.2, alpha: 0.92, amp: 0.38 },
  { r: 58, h: 20, baseCol: 'vec3(0.07, 0.08, 0.17)', mistCol: 'vec3(0.18, 0.13, 0.26)', rimCol: 'vec3(0.68, 0.42, 0.58)', seed: 3.7, alpha: 0.72, amp: 0.46 },
  { r: 69, h: 27, baseCol: 'vec3(0.10, 0.11, 0.23)', mistCol: 'vec3(0.22, 0.16, 0.30)', rimCol: 'vec3(0.78, 0.54, 0.68)', seed: 6.4, alpha: 0.48, amp: 0.52 }
];
mountainLayers.forEach((ml) => {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        float a = vUv.x * 6.2831853 + ${ml.seed.toFixed(2)};
        // Smooth organic rolling Japanese mountain silhouette (no sharp triangles!)
        float ridge = 0.26
          + 0.16 * sin(a * 3.0 + ${ml.seed.toFixed(2)})
          + 0.11 * sin(a * 7.0 - ${(ml.seed * 0.8).toFixed(2)})
          + 0.06 * cos(a * 13.0 + ${(ml.seed * 1.4).toFixed(2)})
          + 0.03 * sin(a * 23.0);
        ridge *= ${(ml.amp / 0.46).toFixed(2)};
        float h = vUv.y;
        if (h > ridge + 0.04) discard;
        // Soft atmospheric edge dissolve along the crest
        float edge = smoothstep(ridge + 0.03, ridge - 0.06, h);
        // Thick mist rising softly around the foot of the mountains
        float mistBand = smoothstep(ridge, 0.0, h);
        vec3 col = mix(${ml.baseCol}, ${ml.mistCol}, pow(mistBand, 1.35));
        // Subtle moonlight & sakura-rose rim glow kissing the upper ridges
        float rim = smoothstep(ridge - 0.07, ridge, h) * 0.38;
        col += ${ml.rimCol} * rim;
        // Seamless bottom fade so mountains emerge out of ground fog
        float footFade = smoothstep(0.0, 0.14, h);
        gl_FragColor = vec4(col, edge * footFade * ${ml.alpha.toFixed(2)});
      }
    `,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `
  });
  const cyl = new THREE.Mesh(new THREE.CylinderGeometry(ml.r, ml.r, ml.h, 96, 1, true), mat);
  cyl.position.y = ml.h * 0.5 - 1.5;
  scene.add(cyl);
});

// 2) 14 Secondary perimeter sakura trees with soft misty blossom-cloud sprites (matches hero sakura!)
const secTrunkMat = new THREE.MeshStandardMaterial({ color: 0x3b2620, roughness: 0.9 });
const secBlossomPositions = [];
const secBlossomColors = [];
const secPalette = [new THREE.Color(0xffb8d9), new THREE.Color(0xff8ec2), new THREE.Color(0xffe6f2)];
for (let i = 0; i < 14; i++) {
  const ang = (i / 14) * Math.PI * 2 + (rand() - 0.5) * 0.22;
  const tx = Math.cos(ang) * (27 + rand() * 8.5);
  const tz = Math.sin(ang) * (27 + rand() * 8.5);
  if (Math.abs(tx) < 8.5 && tz < -9) continue;
  if (Math.hypot(tx - 23.5, tz - (-10.5)) < 6.8) continue;

  const tGroup = new THREE.Group();
  tGroup.position.set(tx, 0, tz);
  const th = 3.0 + rand() * 2.0;
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.32, th, 7), secTrunkMat);
  trunk.position.y = th * 0.5;
  trunk.rotation.z = (rand() - 0.5) * 0.14;
  tGroup.add(trunk);

  // Subtle forked branches
  for (let b = 0; b < 3; b++) {
    const ba = (b / 3) * Math.PI * 2 + rand() * 0.6;
    const limb = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.12, 1.8, 6), secTrunkMat);
    limb.position.set(Math.cos(ba) * 0.55, th + 0.35, Math.sin(ba) * 0.55);
    limb.rotation.z = -Math.cos(ba) * 0.72;
    limb.rotation.x = Math.sin(ba) * 0.72;
    tGroup.add(limb);
  }
  scene.add(tGroup);

  // Soft feathery blossom cluster particles matching hero sakura aesthetic
  for (let k = 0; k < 58; k++) {
    const rr = Math.pow(rand(), 0.65) * (2.6 + rand() * 0.8);
    const thA = rand() * Math.PI * 2;
    const phA = rand() * Math.PI;
    secBlossomPositions.push(
      tx + Math.sin(phA) * Math.cos(thA) * rr,
      th + 0.75 + Math.cos(phA) * rr * 0.44,
      tz + Math.sin(phA) * Math.sin(thA) * rr
    );
    const col = secPalette[Math.floor(rand() * secPalette.length)];
    secBlossomColors.push(col.r, col.g, col.b);
  }
}
const secBGeo = new THREE.BufferGeometry();
secBGeo.setAttribute('position', new THREE.Float32BufferAttribute(secBlossomPositions, 3));
secBGeo.setAttribute('color', new THREE.Float32BufferAttribute(secBlossomColors, 3));
scene.add(new THREE.Points(secBGeo, new THREE.PointsMaterial({
  size: 1.55,
  vertexColors: true,
  transparent: true,
  opacity: 0.76,
  alphaTest: 0.08,
  depthWrite: false
})));

// 3) Dark graceful bamboo groves near the pond edges & gazebos
const bambooMat = new THREE.MeshStandardMaterial({ color: 0x16342c, roughness: 0.75 });
const bambooSpots = [
  [-22.5, -13.5], [-25.0, -9.0], [-24.5, -3.5], [-23.0, 4.5],
  [26.5, -2.5], [27.0, 5.5], [-19.5, 13.5], [19.5, 14.5]
];
bambooSpots.forEach(([bx, bz]) => {
  for (let s = 0; s < 5; s++) {
    const h = 4.5 + rand() * 3.8;
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, h, 6), bambooMat);
    stalk.position.set(bx + (rand() - 0.5) * 2.4, h * 0.5, bz + (rand() - 0.5) * 2.4);
    stalk.rotation.z = (rand() - 0.5) * 0.08;
    scene.add(stalk);
  }
});

// 4) Low sculpted Japanese garden shrubs around rocks & lanterns
const bushMat = new THREE.MeshStandardMaterial({ color: 0x1a3029, roughness: 0.92, flatShading: true });
for (let i = 0; i < 24; i++) {
  const ang = (i / 24) * Math.PI * 2 + rand() * 0.2;
  const dist = 7.8 + rand() * 9.5;
  const bx = Math.cos(ang) * dist;
  const bz = Math.sin(ang) * dist;
  // Keep clear of bridge pond
  if (Math.abs(bx) < 6.0 && bz < -9.5 && bz > -25.5) continue;
  const r = 0.45 + rand() * 0.42;
  const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), bushMat);
  bush.position.set(bx, r * 0.42, bz);
  bush.scale.set(1.25 + rand() * 0.4, 0.65, 1.1 + rand() * 0.4);
  scene.add(bush);
}

// 5) 18 Floating Water Lanterns (Toro Nagashi) gently drifting on the pond under the bridge!
const waterLanterns = [];
const wlBaseMat = new THREE.MeshStandardMaterial({ color: 0x3b261c, roughness: 0.85 });
const wlPaperMat = new THREE.MeshBasicMaterial({ color: 0xffd28a, transparent: true, opacity: 0.92 });
for (let i = 0; i < 18; i++) {
  const wg = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.06, 0.42), wlBaseMat);
  const paper = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.34, 0.28), wlPaperMat);
  paper.position.y = 0.20;
  wg.add(base, paper);
  const bx = (rand() - 0.5) * 26.0;
  const bz = -17.5 + (rand() - 0.5) * 9.0;
  wg.position.set(bx, 0.06, bz);
  scene.add(wg);
  waterLanterns.push({ group: wg, bx, bz, speed: 0.22 + rand() * 0.24, phase: rand() * Math.PI * 2 });
}

// 6) Shrine Memory Altar right beyond the Crimson Torii Gate (z = -31.5)
const altarGroup = new THREE.Group();
altarGroup.position.set(0, 0, -31.5);
const altarBase = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.6, 0.55, 8), new THREE.MeshStandardMaterial({ color: 0x262430, roughness: 0.6, metalness: 0.3 }));
altarBase.position.y = 0.28;
const altarBeam = new THREE.Mesh(
  new THREE.CylinderGeometry(0.35, 1.15, 14, 16, 1, true),
  new THREE.MeshBasicMaterial({ color: 0xff9ec8, transparent: true, opacity: 0.14, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false })
);
altarBeam.position.y = 7.0;
const altarOrb = new THREE.Mesh(
  new THREE.OctahedronGeometry(0.48, 0),
  new THREE.MeshBasicMaterial({ color: 0xffe4f0 })
);
altarOrb.position.y = 1.9;
const altarShards = [];
for (let i = 0; i < 3; i++) {
  const sh = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0x62f8dc : 0xffa6d2 }));
  altarGroup.add(sh);
  altarShards.push({ mesh: sh, phase: (i / 3) * Math.PI * 2 });
}
altarGroup.add(altarBase, altarBeam, altarOrb);
scene.add(altarGroup);

// 7) Glowing Footstep Ripples beneath player feet as they stroll
const stepRipples = [];
let stepCooldown = 0;
function spawnFootstepRipple(x, y, z) {
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.12, 0.22, 24),
    new THREE.MeshBasicMaterial({ color: z < -10 ? 0x62f8dc : 0xffa6d2, transparent: true, opacity: 0.55, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(x, y + 0.05, z);
  scene.add(ring);
  stepRipples.push({ mesh: ring, age: 0 });
}


// ============================================================================
// Versi 17 Folklore Magic: Sky Lanterns, Furin Chimes, Fairy Rings,
// Spirit Koi Fish in the Pond & Shooting Stars (Meteor Shower)
// ============================================================================

// 1) 26 Floating Sky Lanterns ascending gracefully into the starry sky
const skyLanterns = [];
const slMat = new THREE.MeshBasicMaterial({ color: 0xffc878, transparent: true, opacity: 0.88 });
const slTopMat = new THREE.MeshBasicMaterial({ color: 0xff9248, transparent: true, opacity: 0.72 });
for (let i = 0; i < 26; i++) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.16, 0.44, 8), slMat);
  const rim = new THREE.Mesh(new THREE.SphereGeometry(0.20, 8, 8), slTopMat);
  rim.position.y = 0.22; rim.scale.set(1, 0.45, 1);
  g.add(body, rim);
  const ang = rand() * Math.PI * 2;
  const dist = 12 + rand() * 32;
  g.position.set(Math.cos(ang) * dist, 1.5 + rand() * 24, Math.sin(ang) * dist);
  scene.add(g);
  skyLanterns.push({
    group: g,
    speedY: 0.35 + rand() * 0.42,
    sway: 0.4 + rand() * 0.5,
    phase: rand() * Math.PI * 2,
    baseX: g.position.x,
    baseZ: g.position.z
  });
}

// 2) Hanging Glass Wind Chimes (Furin) at Torii Gate & both Gazebos
const furinChimes = [];
function createFurin(x, y, z, freq) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.55, 4), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  cord.position.y = -0.27;
  const bell = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 12), new THREE.MeshBasicMaterial({ color: 0xb6fff0, transparent: true, opacity: 0.78 }));
  bell.position.y = -0.58;
  const paper = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.42), new THREE.MeshBasicMaterial({ color: 0xffb8d8, side: THREE.DoubleSide, transparent: true, opacity: 0.85 }));
  paper.position.y = -0.96;
  g.add(cord, bell, paper);
  scene.add(g);
  furinChimes.push({ group: g, x, z, freq, cooldown: 2.0 + rand() * 4.0, phase: rand() * Math.PI * 2 });
}
createFurin(-2.2, 6.0, -27.8, 1760);
createFurin( 2.2, 6.0, -27.8, 1975);
createFurin(19.5, 3.3, -1.0, 2093);
createFurin(-19.5, 3.3, -1.0, 1568);

// 3) 2 Hidden Glowing Fairy Rings of Mushrooms + Swirling Vortex inside!
const fairyRings = [];
const mushCapMats = [
  new THREE.MeshBasicMaterial({ color: 0x7efce8 }),
  new THREE.MeshBasicMaterial({ color: 0xd09cff })
];
const mushStemMat = new THREE.MeshStandardMaterial({ color: 0xd8f0f0, emissive: 0x162c32 });
function createFairyRing(cx, cz) {
  const rg = new THREE.Group();
  rg.position.set(cx, 0, cz);
  const count = 14;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    const rad = 2.0 + (rand() - 0.5) * 0.35;
    const mg = new THREE.Group();
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.24, 6), mushStemMat);
    stem.position.y = 0.12;
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), mushCapMats[i % 2]);
    cap.position.y = 0.22;
    mg.add(stem, cap);
    mg.position.set(Math.cos(a) * rad, 0, Math.sin(a) * rad);
    mg.scale.setScalar(0.85 + rand() * 0.5);
    rg.add(mg);
  }
  const glowFloor = new THREE.Mesh(
    new THREE.CircleGeometry(2.15, 32),
    new THREE.MeshBasicMaterial({ color: 0x62f8dc, transparent: true, opacity: 0.11, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  glowFloor.rotation.x = -Math.PI / 2; glowFloor.position.y = 0.03;
  rg.add(glowFloor);

  // Swirling magic vortex particles when player steps inside!
  const vCount = 90;
  const vPos = new Float32Array(vCount * 3);
  const vData = [];
  for (let i = 0; i < vCount; i++) {
    const ang = rand() * Math.PI * 2;
    const rr = 0.8 + rand() * 1.4;
    const yy = rand() * 2.6;
    vPos[i * 3] = Math.cos(ang) * rr; vPos[i * 3 + 1] = yy; vPos[i * 3 + 2] = Math.sin(ang) * rr;
    vData.push({ ang, rr, yy, sp: 1.2 + rand() * 1.4 });
  }
  const vGeo = new THREE.BufferGeometry();
  vGeo.setAttribute('position', new THREE.BufferAttribute(vPos, 3));
  const vMat = new THREE.PointsMaterial({ color: 0xffc8ec, size: 0.13, transparent: true, opacity: 0.18, depthWrite: false, blending: THREE.AdditiveBlending });
  rg.add(new THREE.Points(vGeo, vMat));

  scene.add(rg);
  fairyRings.push({ cx, cz, glowFloor, vGeo, vData, vMat, boost: 0 });
}
createFairyRing(-21.5, -6.5);
createFairyRing( 20.5,  9.5);

// 4) 6 Spirit Koi Fish swimming smoothly inside the pond beneath the bridge!
const koiFish = [];
const koiColors = [0xffffff, 0xffd27a, 0xff9ec8, 0xffffff, 0xffb866, 0xff82b4];
for (let i = 0; i < 6; i++) {
  const fg = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color: koiColors[i], transparent: true, opacity: 0.88 });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), mat);
  body.scale.set(0.75, 0.45, 2.3);
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.36, 4), mat);
  tail.rotation.x = Math.PI / 2;
  tail.position.z = -0.44;
  tail.scale.set(0.35, 1, 1);
  fg.add(body, tail);
  fg.position.set(0, 0.06, -17.5);
  scene.add(fg);
  koiFish.push({
    group: fg, tail,
    rx: 5.5 + rand() * 6.5,
    rz: 2.0 + rand() * 2.4,
    speed: (i % 2 === 0 ? 1 : -1) * (0.28 + rand() * 0.22),
    phase: rand() * Math.PI * 2
  });
}

// 5) Rare Shooting Stars / Meteor Shower streaking behind the crimson eyes!
const meteors = [];
let meteorTimer = 7.0;
function spawnMeteor() {
  const geo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(7.5, 3.2, 0)
  ]);
  const mat = new THREE.LineBasicMaterial({
    color: rand() < 0.5 ? 0xffd2ec : 0x8efae8,
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending
  });
  const line = new THREE.Line(geo, mat);
  const startX = 16 + rand() * 24;
  const startY = 20 + rand() * 14;
  const startZ = -48 - rand() * 8;
  line.position.set(startX, startY, startZ);
  scene.add(line);
  meteors.push({ line, mat, vx: -18 - rand() * 10, vy: -7.5 - rand() * 4, life: 0, maxLife: 1.55 + rand() * 0.6 });
}

// Lighting
// ============================================================================
scene.add(new THREE.AmbientLight(0xd9e8f5, 0.50));
scene.add(new THREE.HemisphereLight(0xffd7ea, 0x121c29, 0.90));
const keyLight = new THREE.DirectionalLight(0xffe8f2, 1.35);
keyLight.position.set(10, 16, 10);
scene.add(keyLight);
const rimLight = new THREE.DirectionalLight(0x38f2c8, 0.82);
rimLight.position.set(-10, 8, -8);
scene.add(rimLight);
const baseLight = new THREE.PointLight(0x34f5c5, 4.2, 18, 1.45);
baseLight.position.set(0, 1.0, 0);
scene.add(baseLight);
const canopyLight = new THREE.PointLight(0xff99cc, 0, 22, 1.4);
canopyLight.position.set(0, 5.2, 0.4);
scene.add(canopyLight);

// ============================================================================
// Ground, Stepping-Stone Paths, Reflective Halo & 6 Japanese Stone Lanterns (Toro)
// ============================================================================
// Procedural moss/pebble/wet-specular textures so the floor feels rich & alive instead of flat black
function createGroundTextures() {
  const size = 512;
  const colC = document.createElement('canvas'); colC.width = size; colC.height = size;
  const colCtx = colC.getContext('2d');
  colCtx.fillStyle = '#1d1c34';
  colCtx.fillRect(0, 0, size, size);

  const roughC = document.createElement('canvas'); roughC.width = size; roughC.height = size;
  const roughCtx = roughC.getContext('2d');
  roughCtx.fillStyle = '#a8a8a8';
  roughCtx.fillRect(0, 0, size, size);

  // Soft mossy/indigo soil patches & wet mirror spots
  for (let i = 0; i < 65; i++) {
    const x = rand() * size, y = rand() * size, r = 24 + rand() * 58;
    const isWet = rand() < 0.32;
    const cg = colCtx.createRadialGradient(x, y, 2, x, y, r);
    if (isWet) {
      cg.addColorStop(0, 'rgba(34, 42, 72, 0.55)');
      cg.addColorStop(1, 'rgba(29, 28, 52, 0)');
    } else {
      cg.addColorStop(0, rand() < 0.5 ? 'rgba(36, 48, 54, 0.48)' : 'rgba(46, 30, 62, 0.42)');
      cg.addColorStop(1, 'rgba(29, 28, 52, 0)');
    }
    colCtx.fillStyle = cg; colCtx.fillRect(0, 0, size, size);

    const rg = roughCtx.createRadialGradient(x, y, 2, x, y, r);
    rg.addColorStop(0, isWet ? 'rgba(48,48,48,0.85)' : 'rgba(218,218,218,0.65)');
    rg.addColorStop(1, 'rgba(168,168,168,0)');
    roughCtx.fillStyle = rg; roughCtx.fillRect(0, 0, size, size);
  }

  // Fine stone & moss grain speckles
  for (let i = 0; i < 2600; i++) {
    const x = rand() * size, y = rand() * size;
    const rad = 0.8 + rand() * 2.1;
    const pick = rand();
    colCtx.fillStyle = pick < 0.4
      ? 'rgba(72, 62, 108, 0.28)'
      : pick < 0.78
        ? 'rgba(44, 78, 82, 0.26)'
        : 'rgba(128, 92, 134, 0.20)';
    colCtx.beginPath(); colCtx.arc(x, y, rad, 0, Math.PI * 2); colCtx.fill();
  }

  const colorTex = new THREE.CanvasTexture(colC);
  colorTex.colorSpace = THREE.SRGBColorSpace;
  colorTex.wrapS = colorTex.wrapT = THREE.RepeatWrapping;
  colorTex.repeat.set(12, 12);

  const roughTex = new THREE.CanvasTexture(roughC);
  roughTex.wrapS = roughTex.wrapT = THREE.RepeatWrapping;
  roughTex.repeat.set(12, 12);

  return { colorTex, roughTex };
}
const { colorTex: groundColorTex, roughTex: groundRoughTex } = createGroundTextures();

const ground = new THREE.Mesh(
  new THREE.CircleGeometry(74, 96),
  new THREE.MeshStandardMaterial({
    map: groundColorTex,
    roughnessMap: groundRoughTex,
    bumpMap: groundRoughTex,
    bumpScale: 0.08,
    color: 0xffffff,
    roughness: 0.72,
    metalness: 0.28
  })
);
ground.rotation.x = -Math.PI / 2;
scene.add(ground);

// Mystical radial GLSL floor veil: warm sakura rose center -> twilight plum -> misty mountain indigo + twinkling dew
const groundMistUniforms = { uTime: { value: 0 }, uBeat: { value: 0 } };
const groundMistVeil = new THREE.Mesh(
  new THREE.CircleGeometry(72, 96),
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: groundMistUniforms,
    vertexShader: `
      varying vec2 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uBeat;
      varying vec2 vWorldPos;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
      void main() {
        float d = length(vWorldPos);
        float normD = clamp(d / 64.0, 0.0, 1.0);
        // Subtle radial color harmony matching hero tree & distant mountain fog
        vec3 colCenter = vec3(0.45, 0.16, 0.34);
        vec3 colMid    = vec3(0.18, 0.11, 0.32);
        vec3 colOuter  = vec3(0.14, 0.18, 0.34);
        vec3 col = mix(colCenter, colMid, smoothstep(0.06, 0.36, normD));
        col = mix(col, colOuter, smoothstep(0.32, 0.85, normD));

        // Gentle concentric energy whisper ripples
        float ripple = sin(d * 0.52 - uTime * 0.55) * 0.5 + 0.5;
        float rimFade = smoothstep(0.0, 0.12, normD) * smoothstep(1.0, 0.72, normD);
        float outerGlow = smoothstep(0.42, 0.92, normD) * 0.24;

        // Subtle stardust dew specks twinkling across the garden floor
        vec2 cell = floor(vWorldPos * 1.45);
        vec2 f = fract(vWorldPos * 1.45) - 0.5;
        float h = hash(cell);
        float star = 0.0;
        if (h > 0.92) {
          float tw = pow(0.5 + 0.5 * sin(uTime * 1.8 + h * 40.0), 3.0);
          star = smoothstep(0.18, 0.02, length(f)) * tw * 0.85;
        }
        vec3 starCol = mix(vec3(0.55, 0.96, 0.90), vec3(1.0, 0.72, 0.88), fract(h * 13.7));
        float alpha = (0.14 + ripple * 0.04 + uBeat * 0.04) * rimFade + outerGlow + star;
        gl_FragColor = vec4(col + starCol * star, clamp(alpha, 0.0, 0.58));
      }
    `
  })
);
groundMistVeil.rotation.x = -Math.PI / 2;
groundMistVeil.position.y = 0.008;
scene.add(groundMistVeil);

// 900 Slender Instanced Night Grass Blades swaying softly in the breeze
const grassCount = 900;
const bladeGeo = new THREE.ConeGeometry(0.042, 0.42, 3);
bladeGeo.translate(0, 0.21, 0);
const grassMat = new THREE.MeshStandardMaterial({
  color: 0xffffff,
  roughness: 0.72,
  metalness: 0.12,
  emissive: 0x0f1c2b,
  emissiveIntensity: 0.45
});
const grassMesh = new THREE.InstancedMesh(bladeGeo, grassMat, grassCount);
const grassDummy = new THREE.Object3D();
const grassMeta = [];
const grassCol = new THREE.Color();
let gIdx = 0;
for (let attempt = 0; attempt < 2600 && gIdx < grassCount; attempt++) {
  const a = rand() * Math.PI * 2;
  const r = 6.2 + Math.pow(rand(), 0.78) * 32.0;
  const gx = Math.cos(a) * r;
  const gz = Math.sin(a) * r;
  // Keep pond, bridge, center viewing deck & Torii corridor clear
  if (Math.hypot(gx, gz - (-17.5)) < 11.8 && gz < -9.5) continue;
  if (Math.abs(gx) < 3.6 && gz > 9.5 && gz < 18.0) continue;
  if (Math.abs(gx) < 2.8 && gz < -24.0) continue;
  if (Math.hypot(gx - 23.5, gz - (-10.5)) < 3.2) continue;

  const hScale = 0.55 + rand() * 0.95;
  const rx = (rand() - 0.5) * 0.28;
  const rz = (rand() - 0.5) * 0.28;
  const ry = rand() * Math.PI * 2;
  grassDummy.position.set(gx, 0, gz);
  grassDummy.rotation.set(rx, ry, rz);
  grassDummy.scale.set(0.8 + rand() * 0.6, hScale, 0.8 + rand() * 0.6);
  grassDummy.updateMatrix();
  grassMesh.setMatrixAt(gIdx, grassDummy.matrix);

  const tone = rand();
  if (tone < 0.55) grassCol.setHex(0x284e58);
  else if (tone < 0.85) grassCol.setHex(0x3a325c);
  else grassCol.setHex(0x6e3a66);
  grassMesh.setColorAt(gIdx, grassCol);
  grassMeta.push({ x: gx, z: gz, rx, ry, rz, hs: hScale, ph: rand() * Math.PI * 2 });
  gIdx++;
}
grassMesh.count = gIdx;
grassMesh.instanceMatrix.needsUpdate = true;
if (grassMesh.instanceColor) grassMesh.instanceColor.needsUpdate = true;
scene.add(grassMesh);

// 160 Small Dark Flat Garden Pebbles for tactile ground depth
const pebbleCount = 160;
const pebbleGeo = new THREE.DodecahedronGeometry(0.18, 0);
const pebbleMat = new THREE.MeshStandardMaterial({ color: 0x383a52, roughness: 0.78, metalness: 0.16 });
const pebbleMesh = new THREE.InstancedMesh(pebbleGeo, pebbleMat, pebbleCount);
let pIdx = 0;
for (let attempt = 0; attempt < 500 && pIdx < pebbleCount; attempt++) {
  const a = rand() * Math.PI * 2;
  const r = 5.4 + rand() * 29.0;
  const px = Math.cos(a) * r;
  const pz = Math.sin(a) * r;
  if (Math.hypot(px, pz - (-17.5)) < 11.2 && pz < -9.8) continue;
  grassDummy.position.set(px, 0.03, pz);
  grassDummy.rotation.set(rand() * 0.3, rand() * Math.PI, rand() * 0.3);
  const ps = 0.65 + rand() * 1.15;
  grassDummy.scale.set(ps * 1.35, ps * 0.42, ps);
  grassDummy.updateMatrix();
  pebbleMesh.setMatrixAt(pIdx, grassDummy.matrix);
  pIdx++;
}
pebbleMesh.count = pIdx;
pebbleMesh.instanceMatrix.needsUpdate = true;
scene.add(pebbleMesh);

const paverMat = new THREE.MeshStandardMaterial({ color: 0x3b424f, roughness: 0.82, metalness: 0.08 });
for (let i = 0; i < 20; i++) {
  const ang = (i / 20) * Math.PI * 2;
  const stone = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, 0.06, 7), paverMat);
  stone.position.set(Math.cos(ang) * 4.9, 0.03, Math.sin(ang) * 4.9);
  stone.rotation.y = ang + rand() * 0.4; stone.scale.set(1.15, 1, 0.82);
  scene.add(stone);
}
for (let dir = 0; dir < 4; dir++) {
  const ang = (dir * Math.PI) / 2;
  for (let s = 1; s <= 7; s++) {
    const dist = 5.6 + s * 1.45, wobble = (rand() - 0.5) * 0.28;
    const stone = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.52, 0.06, 8), paverMat);
    stone.position.set(Math.cos(ang) * dist - Math.sin(ang) * wobble, 0.03, Math.sin(ang) * dist + Math.cos(ang) * wobble);
    stone.rotation.y = rand() * Math.PI; stone.scale.set(1.2, 1, 0.85);
    scene.add(stone);
  }
}

const lanternLights = [];
const lanternStoneMat = new THREE.MeshStandardMaterial({ color: 0x4f5560, roughness: 0.88, flatShading: true });
const lanternGlowMat = new THREE.MeshBasicMaterial({ color: 0xffd28a });
for (let i = 0; i < 6; i++) {
  const ang = (i / 6) * Math.PI * 2 + Math.PI / 6;
  const dist = 7.4;
  const g = new THREE.Group();
  g.position.set(Math.cos(ang) * dist, 0, Math.sin(ang) * dist);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 0.26, 6), lanternStoneMat); base.position.y = 0.13;
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.92, 6), lanternStoneMat); post.position.y = 0.72;
  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.28, 6), lanternGlowMat); core.position.y = 1.32;
  const roof = new THREE.Mesh(new THREE.ConeGeometry(0.48, 0.34, 6), lanternStoneMat); roof.position.y = 1.62;
  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), lanternStoneMat); finial.position.y = 1.82;
  g.add(base, post, core, roof, finial);
  scene.add(g);
  const pLight = new THREE.PointLight(0xffb866, 1.35, 9.5, 1.8);
  pLight.position.set(g.position.x, 1.38, g.position.z);
  scene.add(pLight);
  lanternLights.push({ light: pLight, phase: rand() * Math.PI * 2 });
}

const groundGlowUniforms = { uTime: { value: 0 }, uColor: { value: new THREE.Color(0x38f2c8) }, uIntensity: { value: 0.85 } };
const groundGlow = new THREE.Mesh(
  new THREE.PlaneGeometry(17, 17),
  new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: groundGlowUniforms,
    vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform vec3 uColor; uniform float uIntensity; varying vec2 vUv;
      void main() {
        float r = length((vUv - 0.5) * 2.0);
        float soft = exp(-r * r * 2.6);
        gl_FragColor = vec4(uColor * soft * (0.9 + 0.1 * sin(uTime * 1.4 - r * 5.2)) * uIntensity, soft * uIntensity * 0.55);
      }
    `
  })
);
groundGlow.rotation.x = -Math.PI / 2; groundGlow.position.y = 0.015;
scene.add(groundGlow);

const holoRingUniforms = { uTime: { value: 0 }, uOpacity: { value: 1.0 } };
const holoDisc = new THREE.Mesh(
  new THREE.PlaneGeometry(8.6, 8.6),
  new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: holoRingUniforms,
    vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform float uOpacity; varying vec2 vUv;
      void main() {
        vec2 p = (vUv - 0.5) * 2.0; float r = length(p); float ang = atan(p.y, p.x);
        float ringOuter = smoothstep(0.018,0.0,abs(r-0.88));
        float ringMid   = smoothstep(0.014,0.0,abs(r-0.72));
        float ringInner = smoothstep(0.012,0.0,abs(r-0.52));
        float tickRing  = smoothstep(0.024,0.0,abs(r-0.80)) * step(0.3, sin(ang * 48.0 + uTime * 0.5));
        float dashRing  = smoothstep(0.016,0.0,abs(r-0.62)) * step(0.0, sin(ang * 14.0 - uTime * 0.9));
        float waveR = fract(uTime * 0.35) * 0.95;
        float wave = smoothstep(0.08,0.0,abs(r-waveR)) * (1.0 - waveR);
        float innerDisc = smoothstep(0.55,0.05,r) * (0.14 + 0.1 * sin(ang * 24.0 + uTime * 1.4));
        float val = ringOuter*1.1 + ringMid*0.75 + ringInner*0.6 + tickRing*0.75 + dashRing*0.65 + wave*0.8 + innerDisc;
        gl_FragColor = vec4(mix(vec3(0.14,0.88,0.78), vec3(0.62,1.0,0.92), clamp(ringOuter+wave,0.0,1.0)) * val * uOpacity, clamp(val * uOpacity, 0.0, 1.0));
      }
    `
  })
);
holoDisc.rotation.x = -Math.PI / 2; holoDisc.position.y = 0.03;
scene.add(holoDisc);

const gridHelper = new THREE.GridHelper(12, 24, 0x2de8c4, 0x103c3a);
gridHelper.position.y = 0.012;
gridHelper.material.transparent = true; gridHelper.material.opacity = 0.42;
scene.add(gridHelper);

// ============================================================================
// Procedural Textures
// ============================================================================
function createBarkTexture() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 512;
  const ctx = c.getContext('2d'); ctx.fillStyle = '#4e3529'; ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 420; i++) {
    const s = rand();
    ctx.fillStyle = s < 0.35 ? 'rgba(26,15,11,0.58)' : s < 0.72 ? 'rgba(104,72,56,0.42)' : 'rgba(148,108,86,0.25)';
    ctx.fillRect(rand() * 512, 0, 1 + rand() * 5, 512);
  }
  for (let i = 0; i < 160; i++) {
    ctx.fillStyle = rand() < 0.5 ? 'rgba(176,134,112,0.32)' : 'rgba(30,18,14,0.38)';
    ctx.fillRect(rand() * 512, rand() * 512, 14 + rand() * 44, 1.5 + rand() * 1.5);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping; tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBlossomSpriteTexture() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 128;
  const ctx = c.getContext('2d'); ctx.translate(64, 64);
  for (let i = 0; i < 5; i++) {
    ctx.save(); ctx.rotate((i * Math.PI * 2) / 5);
    const g = ctx.createRadialGradient(0, -24, 3, 0, -24, 28);
    g.addColorStop(0.0, 'rgba(255,255,255,1.0)'); g.addColorStop(0.55, 'rgba(255,224,238,0.96)'); g.addColorStop(1.0, 'rgba(255,175,210,0.0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(0, -4);
    ctx.bezierCurveTo(-18, -14, -22, -40, -6, -48); ctx.lineTo(0, -41); ctx.lineTo(6, -48);
    ctx.bezierCurveTo(22, -40, 18, -14, 0, -4); ctx.closePath(); ctx.fill(); ctx.restore();
  }
  const cg = ctx.createRadialGradient(0, 0, 1, 0, 0, 14);
  cg.addColorStop(0.0, 'rgba(255,250,240,0.95)'); cg.addColorStop(0.5, 'rgba(255,140,185,0.65)'); cg.addColorStop(1.0, 'rgba(255,140,185,0.0)');
  ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(0, 0, 14, 0, Math.PI * 2); ctx.fill();
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; return tex;
}

function createSinglePetalTexture() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 64;
  const ctx = c.getContext('2d'); ctx.translate(32, 34);
  const g = ctx.createLinearGradient(0, 20, 0, -24);
  g.addColorStop(0, 'rgba(255,140,192,0.9)'); g.addColorStop(0.55, 'rgba(255,210,230,1)'); g.addColorStop(1, 'rgba(255,248,252,0.95)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(0, 18);
  ctx.bezierCurveTo(-16, 4, -18, -18, -5, -24); ctx.lineTo(0, -19); ctx.lineTo(5, -24);
  ctx.bezierCurveTo(18, -18, 16, 4, 0, 18); ctx.closePath(); ctx.fill();
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; return tex;
}

function createCodeStreamTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 512;
  const ctx = c.getContext('2d'); ctx.font = '13px monospace';
  const lines = ['01011001 10110010', 'vec3(0.0, 2.02, 0.0)', 'for (d = 0; d < 5; d++)', 'smoothstep(0.0, 1.0, t)', '0x3EF2C8  0xFF99CC', 'NODE[048] (1.4, 4.8)', 'mix(wire, bark, w)', 'emit(MEMORY_DROP)'];
  for (let i = 0; i < 32; i++) {
    ctx.fillStyle = `rgba(110,255,224,${(0.25 + rand() * 0.72).toFixed(2)})`;
    ctx.fillText(lines[Math.floor(rand() * lines.length)], 8 + rand() * 32, 16 + i * 16);
  }
  const tex = new THREE.CanvasTexture(c); tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping; return tex;
}

const barkTexture = createBarkTexture();
const blossomTexture = createBlossomSpriteTexture();
  // Apply delicate 5-petal sakura texture to perimeter trees too
  scene.traverse((obj) => { if (obj.isPoints && obj.material && obj.material.size === 1.55) { obj.material.map = blossomTexture; obj.material.needsUpdate = true; } });
const singlePetalTexture = createSinglePetalTexture();
const codeStreamTexture = createCodeStreamTexture();

// Code cylinder & god rays
const codeCurtainUniforms = { uTime: { value: 0 }, uOpacity: { value: 1.0 }, uTex: { value: codeStreamTexture } };
const codeCylinder = new THREE.Mesh(
  new THREE.CylinderGeometry(2.6, 2.6, 3.8, 48, 1, true),
  new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: codeCurtainUniforms,
    vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform float uOpacity; uniform sampler2D uTex; varying vec2 vUv;
      void main() {
        vec4 tex = texture2D(uTex, vec2(vUv.x * 3.0, vUv.y * 1.15 - uTime * 0.14));
        float vFade = smoothstep(0.0,0.18,vUv.y) * smoothstep(1.0,0.12,vUv.y);
        float beam = (1.0 - vUv.y) * 0.14;
        gl_FragColor = vec4(vec3(0.28,0.96,0.85) * (tex.a*0.9 + beam), (tex.a*0.85 + beam*0.65) * vFade * uOpacity);
      }
    `
  })
);
codeCylinder.position.y = 1.9; scene.add(codeCylinder);

const godRayUniforms = { uTime: { value: 0 }, uOpacity: { value: 0 }, uColor: { value: new THREE.Color(0xffcce6) } };
const godRayCone = new THREE.Mesh(
  new THREE.CylinderGeometry(1.9, 6.4, 10.8, 48, 1, true),
  new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: godRayUniforms,
    vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform float uOpacity; uniform vec3 uColor; varying vec2 vUv;
      void main() {
        float vFade = smoothstep(0.0,0.35,vUv.y) * smoothstep(1.0,0.65,vUv.y);
        float streaks = pow(0.5 + 0.5 * sin(vUv.x * 28.0 + sin(uTime * 0.45) * 1.4), 3.0);
        float soft = 0.08 + 0.22 * streaks;
        gl_FragColor = vec4(uColor * soft * vFade * uOpacity, soft * vFade * uOpacity);
      }
    `
  })
);
godRayCone.position.y = 5.3; scene.add(godRayCone);

// Rocks & Moss
const rockGroup = new THREE.Group();
const rockMat = new THREE.MeshStandardMaterial({ color: 0x4b515c, roughness: 0.88, flatShading: true, transparent: true, opacity: 0 });
const mossMat = new THREE.MeshStandardMaterial({ color: 0x264438, roughness: 0.94, flatShading: true, transparent: true, opacity: 0 });
for (let i = 0; i < 15; i++) {
  const angle = (i / 15) * Math.PI * 2 + (rand() - 0.5) * 0.35, dist = 1.3 + rand() * 1.85, size = 0.16 + rand() * 0.28;
  const geo = new THREE.DodecahedronGeometry(size, 1);
  const pos = geo.attributes.position;
  for (let v = 0; v < pos.count; v++) { const n = 0.84 + rand() * 0.32; pos.setXYZ(v, pos.getX(v) * n, pos.getY(v) * n * 0.62, pos.getZ(v) * n); }
  geo.computeVertexNormals();
  const rock = new THREE.Mesh(geo, rockMat);
  rock.position.set(Math.cos(angle) * dist, size * 0.22, Math.sin(angle) * dist);
  rock.rotation.set(rand() * 0.4, rand() * Math.PI * 2, rand() * 0.4);
  rock.scale.set(1.1 + rand() * 0.6, 0.72 + rand() * 0.45, 0.9 + rand() * 0.5);
  rockGroup.add(rock);
  if (rand() < 0.75) {
    const mSize = 0.11 + rand() * 0.12;
    const moss = new THREE.Mesh(new THREE.DodecahedronGeometry(mSize, 1), mossMat);
    moss.position.set(Math.cos(angle + 0.12) * (dist - 0.1), mSize * 0.24, Math.sin(angle + 0.12) * (dist - 0.1));
    moss.scale.set(1.4 + rand() * 0.6, 0.42 + rand() * 0.2, 1.2 + rand() * 0.5);
    rockGroup.add(moss);
  }
}
scene.add(rockGroup);

// ============================================================================
// Procedural Sakura Tree
// ============================================================================
function createTaperedTube(points, rStart, rEnd, tubularSegments, radialSegments) {
  const curve = new THREE.CatmullRomCurve3(points);
  const geo = new THREE.TubeGeometry(curve, tubularSegments, 1, radialSegments, false);
  const pos = geo.attributes.position;
  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments, center = curve.getPointAt(t);
    const radius = THREE.MathUtils.lerp(rStart, rEnd, Math.pow(t, 0.86));
    for (let j = 0; j <= radialSegments; j++) {
      const idx = i * (radialSegments + 1) + j;
      pos.setXYZ(idx, center.x + (pos.getX(idx) - center.x) * radius, center.y + (pos.getY(idx) - center.y) * radius, center.z + (pos.getZ(idx) - center.z) * radius);
    }
  }
  geo.computeVertexNormals();
  return { geo, tubularSegments, radialSegments, totalIndices: tubularSegments * radialSegments * 6 };
}

const woodUniforms = {
  uTime: { value: 0 }, uTex: { value: barkTexture }, uMatProgress: { value: 0 },
  uCanopyTint: { value: 0 }, uRimColor: { value: new THREE.Color(0x38f2c8) },
  uLightDir: { value: new THREE.Vector3(0.55, 0.72, 0.42).normalize() }
};
const woodMat = new THREE.ShaderMaterial({
  uniforms: woodUniforms, transparent: true,
  vertexShader: /* glsl */ `varying vec2 vUv; varying vec3 vNormal; varying vec3 vWorldPos; void main(){ vUv=uv; vec4 wp=modelMatrix*vec4(position,1.0); vWorldPos=wp.xyz; vNormal=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*wp; }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D uTex; uniform float uMatProgress; uniform float uCanopyTint; uniform vec3 uRimColor; uniform vec3 uLightDir;
    varying vec2 vUv; varying vec3 vNormal; varying vec3 vWorldPos;
    void main() {
      float hNorm = clamp((vWorldPos.y + 0.15) / 7.5, 0.0, 1.0);
      float wave = uMatProgress * 1.28 - 0.14;
      float solidMask = smoothstep(wave + 0.09, wave - 0.09, hNorm);
      float seamMask = exp(-pow((hNorm - wave) / 0.085, 2.0)) * smoothstep(0.0, 0.12, uMatProgress) * (1.0 - smoothstep(0.88, 1.0, uMatProgress));
      if (solidMask < 0.01 && seamMask < 0.01) discard;
      vec3 tex = texture2D(uTex, vec2(vUv.y * 1.6, vUv.x * 2.2)).rgb;
      vec3 N = normalize(vNormal);
      float ndl = max(dot(N, uLightDir), 0.0), hemi = N.y * 0.5 + 0.5;
      float fres = pow(1.0 - max(dot(N, normalize(cameraPosition - vWorldPos)), 0.0), 2.8);
      vec3 col = tex * (mix(vec3(0.14,0.11,0.11), vec3(0.36,0.28,0.25), hemi) * 1.55 + vec3(1.0,0.89,0.84) * ndl * 0.95);
      col += vec3(1.0,0.62,0.82) * hemi * 0.30 * uCanopyTint + uRimColor * fres * (1.0 - uCanopyTint * 0.72) * 0.38 + vec3(1.0,0.7,0.86) * fres * uCanopyTint * 0.40 + vec3(0.28,1.0,0.84) * seamMask * 1.5;
      gl_FragColor = vec4(col, clamp(max(solidMask, seamMask * 0.9), 0.0, 1.0));
    }
  `
});

const wireUniforms = { uTime: { value: 0 }, uOpacity: { value: 1.0 }, uMatProgress: { value: 0 } };
const wireMat = new THREE.ShaderMaterial({
  uniforms: wireUniforms, wireframe: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  vertexShader: /* glsl */ `varying vec3 vWorldPos; void main(){ vec4 wp=modelMatrix*vec4(position,1.0); vWorldPos=wp.xyz; gl_Position=projectionMatrix*viewMatrix*wp; }`,
  fragmentShader: /* glsl */ `
    uniform float uTime; uniform float uOpacity; uniform float uMatProgress; varying vec3 vWorldPos;
    void main() {
      float hNorm = clamp((vWorldPos.y + 0.15) / 7.5, 0.0, 1.0);
      float wave = uMatProgress * 1.28 - 0.14;
      float a = uOpacity * max(smoothstep(wave - 0.08, wave + 0.12, hNorm), 0.0) * (0.85 + 0.15 * sin(uTime * 3.0 - vWorldPos.y * 1.8));
      if (a < 0.01) discard;
      gl_FragColor = vec4(mix(vec3(0.16,0.88,0.76), vec3(0.45,1.0,0.9), hNorm) * 1.25, a);
    }
  `
});

const branchSegments = [];
const nodePositions = [];
const blossomAnchors = [];
const skeletonGroup = new THREE.Group();
const woodGroup = new THREE.Group();
scene.add(skeletonGroup, woodGroup);

function addSegment(points, rStart, rEnd, depth, startFrac, endFrac) {
  const tubSeg = depth === 0 ? 22 : depth === 1 ? 14 : depth === 2 ? 10 : 7;
  const radSeg = depth === 0 ? 12 : depth === 1 ? 8 : depth === 2 ? 6 : 5;
  const { geo, radialSegments, totalIndices } = createTaperedTube(points, rStart, rEnd, tubSeg, radSeg);
  const wireMesh = new THREE.Mesh(geo, wireMat), woodMesh = new THREE.Mesh(geo, woodMat);
  skeletonGroup.add(wireMesh); woodGroup.add(woodMesh);
  branchSegments.push({ geo, wireMesh, woodMesh, radialSegments, tubularSegments: tubSeg, totalIndices, startFrac, endFrac });
}

for (let i = 0; i < 7; i++) {
  const ang = (i / 7) * Math.PI * 2 + (rand() - 0.5) * 0.28, reach = 1.65 + rand() * 0.8;
  addSegment([
    new THREE.Vector3(Math.cos(ang) * 0.14, 0.90, Math.sin(ang) * 0.14),
    new THREE.Vector3(Math.cos(ang + 0.08) * reach * 0.36, 0.36, Math.sin(ang + 0.08) * reach * 0.36),
    new THREE.Vector3(Math.cos(ang - 0.06) * reach * 0.72, 0.12, Math.sin(ang - 0.06) * reach * 0.72),
    new THREE.Vector3(Math.cos(ang) * reach, -0.05, Math.sin(ang) * reach)
  ], 0.27, 0.055, 0, 0.08, 0.18);
}

const trunkPts = [new THREE.Vector3(0, -0.06, 0), new THREE.Vector3(0.24, 0.65, 0.08), new THREE.Vector3(0.05, 1.38, -0.10), new THREE.Vector3(-0.14, 2.02, 0.04)];
addSegment(trunkPts, 0.62, 0.36, 0, 0.06, 0.17);
const trunkTop = trunkPts[trunkPts.length - 1], upVec = new THREE.Vector3(0, 1, 0);

function growBranch(startPos, dir, len, rStart, depth, baseYaw, startFrac) {
  const rEnd = rStart * (depth === 0 ? 0.62 : 0.66), endFrac = startFrac + 0.052 + (depth === 0 ? 0.015 : 0);
  const j = depth === 0 ? 0.34 : depth === 1 ? 0.25 : 0.16;
  const mid1 = startPos.clone().addScaledVector(dir, len * 0.36); mid1.x += (rand() - 0.5) * j; mid1.y += (rand() - 0.25) * j * 0.72; mid1.z += (rand() - 0.5) * j;
  const mid2 = startPos.clone().addScaledVector(dir, len * 0.74); mid2.x += (rand() - 0.5) * j * 0.7; mid2.y += (rand() - 0.35) * j * 0.6; mid2.z += (rand() - 0.5) * j * 0.7;
  const endPos = startPos.clone().addScaledVector(dir, len); if (depth >= 3) endPos.y -= 0.06 + rand() * 0.08;
  addSegment([startPos, mid1, mid2, endPos], rStart, rEnd, depth + 1, startFrac, endFrac);
  if (depth <= 2 || rand() < 0.45) nodePositions.push({ pos: endPos.clone(), delay: endFrac });
  if (depth >= 2) blossomAnchors.push({ pos: mid2.clone(), depth }, { pos: endPos.clone(), depth });
  if (depth >= 4) return;
  const children = depth <= 1 ? 3 : depth === 2 ? (rand() < 0.5 ? 3 : 2) : 2;
  for (let i = 0; i < children; i++) {
    const fan = depth === 0 ? 0.95 : depth === 1 ? 0.85 : 0.72 - depth * 0.08;
    const yawSpread = baseYaw + (i - (children - 1) / 2) * fan + (rand() - 0.5) * 0.42;
    const radial = new THREE.Vector3(Math.cos(yawSpread), 0, Math.sin(yawSpread));
    const outW = depth === 0 ? 1.12 : depth === 1 ? 1.05 : depth === 2 ? 0.96 : 0.86;
    const upW = depth === 0 ? 0.48 : depth === 1 ? 0.36 : depth === 2 ? 0.24 : 0.14 + rand() * 0.2;
    const childDir = new THREE.Vector3().addScaledVector(radial, outW).addScaledVector(upVec, upW).addScaledVector(dir, depth === 0 ? 0.2 : 0.46).normalize();
    growBranch(endPos, childDir, len * (depth === 0 ? 0.80 : 0.76 + rand() * 0.12), rEnd, depth + 1, yawSpread, endFrac - 0.012);
  }
}

for (let i = 0; i < 6; i++) {
  const yawB = (i / 6) * Math.PI * 2 + (rand() - 0.5) * 0.24;
  growBranch(trunkTop, new THREE.Vector3(Math.cos(yawB) * (0.94 + rand() * 0.18), 0.5 + rand() * 0.22, Math.sin(yawB) * (0.94 + rand() * 0.18)).normalize(), 1.95 + rand() * 0.42, 0.27, 0, yawB, 0.16);
}

// Node glows
const nPos = new Float32Array(nodePositions.length * 3), nDel = new Float32Array(nodePositions.length);
nodePositions.forEach((n, i) => { nPos[i * 3] = n.pos.x; nPos[i * 3 + 1] = n.pos.y; nPos[i * 3 + 2] = n.pos.z; nDel[i] = n.delay; });
const nodeGeo = new THREE.BufferGeometry(); nodeGeo.setAttribute('position', new THREE.BufferAttribute(nPos, 3)); nodeGeo.setAttribute('aDelay', new THREE.BufferAttribute(nDel, 1));
const nodeUniforms = { uTime: { value: 0 }, uTimeline: { value: 0 }, uGlobalFade: { value: 1.0 } };
const nodePoints = new THREE.Points(nodeGeo, new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: nodeUniforms,
  vertexShader: /* glsl */ `attribute float aDelay; uniform float uTime; uniform float uTimeline; uniform float uGlobalFade; varying float vAlpha; void main(){ float ap=smoothstep(aDelay-0.02,aDelay+0.04,uTimeline); vAlpha=ap*uGlobalFade*(0.8+0.2*sin(uTime*5.0+aDelay*30.0)); vec4 mv=modelViewMatrix*vec4(position,1.0); gl_PointSize=(22.0+14.0*ap)*(10.0/max(1.0,-mv.z)); gl_Position=projectionMatrix*mv; }`,
  fragmentShader: /* glsl */ `varying float vAlpha; void main(){ float d=length(gl_PointCoord-0.5); float c=exp(-d*d*26.0); float h=exp(-d*d*6.5)*0.55; gl_FragColor=vec4(mix(vec3(0.18,0.96,0.84),vec3(0.92,1.0,1.0),c)*(c+h)*vAlpha,(c+h)*vAlpha); }`
}));
scene.add(nodePoints);

// Blossom Canopy
let maxDist = 0.1; for (const a of blossomAnchors) maxDist = Math.max(maxDist, Math.hypot(a.pos.x, a.pos.z));
const perAnchor = 8, bCount = blossomAnchors.length * perAnchor;
const bPos = new Float32Array(bCount * 3), bDel = new Float32Array(bCount), bSize = new Float32Array(bCount), bShade = new Float32Array(bCount), bPhase = new Float32Array(bCount);
let bi = 0;
for (const a of blossomAnchors) {
  const rn = clamp01(Math.hypot(a.pos.x, a.pos.z) / maxDist), hn = clamp01((a.pos.y - 2.3) / 4.8);
  for (let j = 0; j < perAnchor; j++) {
    const r = Math.pow(rand(), 0.68) * (a.depth >= 4 ? 0.54 : a.depth === 3 ? 0.70 : 0.78), th = rand() * Math.PI * 2, ph = rand() * Math.PI;
    bPos[bi * 3] = a.pos.x + Math.sin(ph) * Math.cos(th) * r; bPos[bi * 3 + 1] = a.pos.y + Math.cos(ph) * r * 0.52; bPos[bi * 3 + 2] = a.pos.z + Math.sin(ph) * Math.sin(th) * r;
    bDel[bi] = clamp01(rn * 0.45 + hn * 0.35 + rand() * 0.2); bSize[bi] = (0.35 + rand() * 0.39) * (1.12 - rn * 0.22); bShade[bi] = clamp01(hn * 0.48 + (rand() - 0.15) * 0.58); bPhase[bi] = rand() * Math.PI * 2; bi++;
  }
}
const blossomGeo = new THREE.BufferGeometry();
blossomGeo.setAttribute('position', new THREE.BufferAttribute(bPos, 3)); blossomGeo.setAttribute('aDelay', new THREE.BufferAttribute(bDel, 1)); blossomGeo.setAttribute('aSize', new THREE.BufferAttribute(bSize, 1)); blossomGeo.setAttribute('aShade', new THREE.BufferAttribute(bShade, 1)); blossomGeo.setAttribute('aPhase', new THREE.BufferAttribute(bPhase, 1));
const blossomUniforms = { uTime: { value: 0 }, uTimeline: { value: 0 }, uGust: { value: 0 }, uTex: { value: blossomTexture }, uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) } };
scene.add(new THREE.Points(blossomGeo, new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, uniforms: blossomUniforms,
  vertexShader: /* glsl */ `
    attribute float aDelay; attribute float aSize; attribute float aShade; attribute float aPhase;
    uniform float uTime; uniform float uTimeline; uniform float uGust; uniform float uPixelRatio;
    varying float vBloom; varying float vIgnite; varying float vSpark; varying float vShade;
    float es(float e0,float e1,float x){ float t=clamp((x-e0)/(e1-e0),0.0,1.0); return t*t*(3.0-2.0*t); }
    void main() {
      float st=0.50+aDelay*0.18, budP=es(st,st+0.09,uTimeline), bloomP=es(st+0.07,st+0.23,uTimeline);
      vIgnite=sin(clamp((uTimeline-(st+0.06))/0.16,0.0,1.0)*3.14159)*smoothstep(0.0,0.05,bloomP);
      vSpark=smoothstep(0.0,0.2,budP)*(1.0-smoothstep(0.25,0.75,budP)); vBloom=bloomP; vShade=aShade;
      vec3 p=position; float sway=(0.045+0.04*bloomP)+uGust*0.18;
      p.x+=sin(uTime*(1.15+uGust)+aPhase+p.y*0.35)*sway+uGust*0.12; p.y+=cos(uTime*0.9+aPhase*1.3)*sway*0.5; p.z+=sin(uTime*0.95+aPhase*0.8+p.x*0.3)*sway;
      vec4 mv=modelViewMatrix*vec4(p,1.0); gl_PointSize=aSize*(mix(0.0,0.34,budP)+bloomP*0.84+vIgnite*0.26)*48.0*uPixelRatio*(11.5/max(1.0,-mv.z)); gl_Position=projectionMatrix*mv;
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D uTex; varying float vBloom; varying float vIgnite; varying float vSpark; varying float vShade;
    void main() {
      vec4 tex=texture2D(uTex,gl_PointCoord); if(tex.a<0.06) discard;
      vec3 fullCol=mix(mix(vec3(0.92,0.44,0.66),vec3(1.0,0.70,0.84),smoothstep(0.0,0.6,vShade)),vec3(1.0,0.90,0.95),smoothstep(0.55,1.0,vShade));
      vec3 col=mix(vec3(0.88,0.28,0.56),fullCol,vBloom); col=mix(col,vec3(0.45,1.0,0.92),vSpark*0.55)+vec3(0.55,0.26,0.42)*vIgnite;
      gl_FragColor=vec4(col,tex.a*(0.28+0.7*max(vBloom,vSpark*0.8)));
    }
  `
})));

// Fireflies & Petals
const flyCount = 95, flyPos = new Float32Array(flyCount * 3), flyData = [];
for (let i = 0; i < flyCount; i++) {
  const a = rand() * Math.PI * 2, r = 2.2 + rand() * 14;
  flyPos[i * 3] = Math.cos(a) * r; flyPos[i * 3 + 1] = 0.6 + rand() * 4.5; flyPos[i * 3 + 2] = Math.sin(a) * r;
  flyData.push({ bx: flyPos[i * 3], by: flyPos[i * 3 + 1], bz: flyPos[i * 3 + 2], p: rand() * Math.PI * 2, sp: 0.4 + rand() * 0.7 });
}
const flyGeo = new THREE.BufferGeometry(); flyGeo.setAttribute('position', new THREE.BufferAttribute(flyPos, 3));
scene.add(new THREE.Points(flyGeo, new THREE.PointsMaterial({ color: 0xffe49e, size: 0.14, transparent: true, opacity: 0.72, depthWrite: false, blending: THREE.AdditiveBlending })));

const petalCount = 600, petalPositions = new Float32Array(petalCount * 3), petalMeta = [];
for (let i = 0; i < petalCount; i++) {
  const ang = rand() * Math.PI * 2, r = 0.8 + rand() * 12;
  petalPositions[i * 3] = Math.cos(ang) * r; petalPositions[i * 3 + 1] = 0.4 + rand() * 9; petalPositions[i * 3 + 2] = Math.sin(ang) * r;
  petalMeta.push({ vy: 0.5 + rand() * 0.7, dx: 0.25 + rand() * 0.45, ph: rand() * Math.PI * 2, sw: 0.4 + rand() * 0.55 });
}
const petalGeo = new THREE.BufferGeometry(); petalGeo.setAttribute('position', new THREE.BufferAttribute(petalPositions, 3));
const petalMat = new THREE.PointsMaterial({ size: 0.26, map: singlePetalTexture, color: 0xffcce6, transparent: true, opacity: 0, alphaTest: 0.08, depthWrite: false });
scene.add(new THREE.Points(petalGeo, petalMat));

const gpPos = new Float32Array(440 * 3);
for (let i = 0; i < 440; i++) {
  const ang = rand() * Math.PI * 2, r = 1.05 + Math.pow(rand(), 0.78) * 9.5;
  gpPos[i * 3] = Math.cos(ang) * r; gpPos[i * 3 + 1] = 0.03 + rand() * 0.015; gpPos[i * 3 + 2] = Math.sin(ang) * r;
}
const gpGeo = new THREE.BufferGeometry(); gpGeo.setAttribute('position', new THREE.BufferAttribute(gpPos, 3));
const gpMat = new THREE.PointsMaterial({ size: 0.21, map: singlePetalTexture, color: 0xffb8db, transparent: true, opacity: 0, alphaTest: 0.06, depthWrite: false });
scene.add(new THREE.Points(gpGeo, gpMat));

// ============================================================================
// Media Card Factory (PNG & MP4 with graceful glowing placeholder fallback)
// ============================================================================
const textureLoader = new THREE.TextureLoader();
const clickableMeshes = [];

function createPlaceholderTexture(label, isVideo) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 360;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 512, 360);
  if (isVideo) { g.addColorStop(0, '#0a222b'); g.addColorStop(1, '#102e3a'); }
  else { g.addColorStop(0, '#2a1222'); g.addColorStop(1, '#1e162e'); }
  ctx.fillStyle = g; ctx.fillRect(0, 0, 512, 360);
  ctx.strokeStyle = isVideo ? 'rgba(92,245,212,0.75)' : 'rgba(255,168,210,0.75)';
  ctx.lineWidth = 4; ctx.strokeRect(18, 18, 476, 324);
  ctx.fillStyle = '#fff5fa'; ctx.font = '600 34px sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(label.toUpperCase(), 256, 165);
  ctx.font = '18px monospace'; ctx.fillStyle = isVideo ? '#8efae2' : '#ffc8e2';
  ctx.fillText(isVideo ? `assets/${label.toLowerCase().replace(' ', '')}.mp4` : `assets/${label.toLowerCase().replace(' ', '')}.png`, 256, 214);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildMediaCard(descriptor, scaleFactor = 1.0) {
  const isVideo = descriptor.type === 'video';
  const group = new THREE.Group();
  group.rotation.order = 'YXZ';
  const w = (isVideo ? 2.15 : 1.72) * scaleFactor;
  const h = (isVideo ? 1.28 : 1.28) * scaleFactor;

  const frameMat = new THREE.MeshBasicMaterial({
    color: isVideo ? 0x4ef5d2 : 0xffa6d2, transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending
  });
  const frame = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.1 * scaleFactor, h + 0.1 * scaleFactor), frameMat);
  frame.position.z = -0.02;
  group.add(frame);

  const contentMat = new THREE.MeshBasicMaterial({ map: createPlaceholderTexture(descriptor.label, isVideo), side: THREE.DoubleSide, transparent: true, opacity: 1 });
  const contentMesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), contentMat);
  group.add(contentMesh);

  let sharedVideoEntry = null;
  if (!isVideo) {
    textureLoader.load(
      descriptor.src,
      (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        const aspect = tex.image.width / Math.max(1, tex.image.height);
        const newH = 1.34 * scaleFactor;
        const newW = Math.min(2.35, Math.max(0.95, newH * aspect)) * (aspect > 1 ? 1 : 0.96);
        contentMesh.geometry.dispose(); contentMesh.geometry = new THREE.PlaneGeometry(newW, newH);
        frame.geometry.dispose(); frame.geometry = new THREE.PlaneGeometry(newW + 0.09 * scaleFactor, newH + 0.09 * scaleFactor);
        contentMat.map = tex; contentMat.needsUpdate = true;
      },
      undefined,
      () => {}
    );
  } else {
    sharedVideoEntry = getSharedVideo(descriptor.src);
    sharedVideoEntry.users++;
    const applyVideoTex = () => {
      if (!sharedVideoEntry.ready) return;
      contentMat.map = sharedVideoEntry.texture;
      contentMat.needsUpdate = true;
      if (sharedVideoEntry.video.paused) {
        sharedVideoEntry.video.play().catch(() => {});
      }
    };
    if (sharedVideoEntry.ready) {
      applyVideoTex();
    } else {
      sharedVideoEntry.listeners.add(applyVideoTex);
    }
  }

  const cardObj = { ...descriptor, group, contentMesh, frameMat, contentMat, sharedVideoEntry };
  contentMesh.userData.mediaItem = cardObj;
  clickableMeshes.push(contentMesh);
  return cardObj;
}

const sharedVideoPool = new Map();
function getSharedVideo(src) {
  if (sharedVideoPool.has(src)) return sharedVideoPool.get(src);
  const video = document.createElement('video');
  video.src = src;
  video.muted = true;
  video.defaultMuted = true;
  video.loop = true;
  video.playsInline = true;
  video.preload = 'auto';
  video.crossOrigin = 'anonymous';
  video.setAttribute('playsinline', '');
  video.setAttribute('muted', '');

  const texture = new THREE.VideoTexture(video);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false; // prevents per-frame GPU stutter!

  const entry = { video, texture, ready: false, users: 0, listeners: new Set() };
  const onReady = () => {
    if (entry.ready) return;
    entry.ready = true;
    video.play().catch(() => {});
    for (const fn of entry.listeners) fn();
    entry.listeners.clear();
  };
  video.addEventListener('canplay', onReady, { once: true });
  video.addEventListener('loadeddata', onReady, { once: true });
  video.load();
  sharedVideoPool.set(src, entry);
  return entry;
}

// Smooth Video Pool Manager: max 2 active background decoders, pause unused immediately
function syncVideoPool() {
  if (!entered || !lightbox.classList.contains('hidden')) {
    for (const entry of sharedVideoPool.values()) {
      if (!entry.video.paused) entry.video.pause();
    }
    return;
  }
  let playingCount = 0;
  for (const entry of sharedVideoPool.values()) {
    if (!entry.ready) continue;
    if (entry.users > 0 && playingCount < 2) {
      playingCount++;
      if (entry.video.paused) entry.video.play().catch(() => {});
    } else {
      if (!entry.video.paused) entry.video.pause();
    }
  }
}
setInterval(syncVideoPool, 1500);

function disposeCard(card) {
  if (card.sharedVideoEntry) {
    card.sharedVideoEntry.users = Math.max(0, card.sharedVideoEntry.users - 1);
    if (card.sharedVideoEntry.users <= 0 && !card.sharedVideoEntry.video.paused) {
      card.sharedVideoEntry.video.pause();
    }
  }
  const idx = clickableMeshes.indexOf(card.contentMesh);
  if (idx !== -1) clickableMeshes.splice(idx, 1);
  if (card.group.parent) card.group.parent.remove(card.group);
}

// ============================================================================
// 3 Mysterious Dark Shadow Figures Carrying Memory Photos/Videos!
// ============================================================================
const shadowFigures = [];

// Procedural haunting glowing crimson eyes + mystical crescent smile texture revealed when approached
function createEntitySmileTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);

  // Soft eerie crimson inner-hood glow
  const hg = ctx.createRadialGradient(128, 124, 12, 128, 124, 96);
  hg.addColorStop(0, 'rgba(255, 28, 62, 0.34)');
  hg.addColorStop(0.55, 'rgba(130, 10, 48, 0.18)');
  hg.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = hg; ctx.fillRect(0, 0, 256, 256);

  // Glowing slanted crimson eyes
  ctx.save();
  ctx.shadowColor = '#ff1744';
  ctx.shadowBlur = 22;
  ctx.fillStyle = '#ff224a';
  ctx.beginPath(); ctx.ellipse(86, 106, 22, 9.5, 0.24, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(170, 106, 22, 9.5, -0.24, 0, Math.PI * 2); ctx.fill();
  // Razor bright core glint
  ctx.fillStyle = '#ffd6de';
  ctx.beginPath(); ctx.ellipse(88, 105, 8, 3.2, 0.24, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(168, 105, 8, 3.2, -0.24, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  // Wide delicate mystical smiling crescent
  ctx.save();
  ctx.shadowColor = '#ff2d60';
  ctx.shadowBlur = 20;
  ctx.strokeStyle = '#ff547d';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(64, 152);
  ctx.quadraticCurveTo(128, 212, 192, 152);
  ctx.stroke();

  ctx.strokeStyle = '#ffe6ee';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(74, 156);
  ctx.quadraticCurveTo(128, 204, 182, 156);
  ctx.stroke();
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
const entitySmileTex = createEntitySmileTexture();

function createShadowFigure(radius, speed, startAngle, eyeColor, appearStart) {
  const fig = new THREE.Group();
  const cloakMatLocal = new THREE.MeshStandardMaterial({ color: 0x07060d, roughness: 0.72, metalness: 0.16, transparent: true, opacity: 0 });
  const robeMatLocal = new THREE.MeshStandardMaterial({ color: 0x05040a, roughness: 0.78, side: THREE.DoubleSide, transparent: true, opacity: 0 });
  const eyeMatLocal = new THREE.MeshBasicMaterial({ color: eyeColor, transparent: true, opacity: 0, blending: THREE.AdditiveBlending });
  const auraMatLocal = new THREE.MeshBasicMaterial({ color: eyeColor, transparent: true, opacity: 0, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false });
  const crimsonAuraMat = new THREE.MeshBasicMaterial({ color: 0xff1c4a, transparent: true, opacity: 0, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false });
  const smileMat = new THREE.MeshBasicMaterial({ map: entitySmileTex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });

  const robe = new THREE.Mesh(new THREE.ConeGeometry(0.50, 1.88, 18, 1, true), robeMatLocal);
  robe.position.y = 0.94;
  const mantle = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.44, 0.34, 14), cloakMatLocal);
  mantle.position.y = 1.66;
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 0.78, 12), cloakMatLocal);
  torso.position.y = 1.40;

  // Articulated head pivot so it can subtly turn toward the player when close
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 1.98, 0);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.23, 14, 14), cloakMatLocal);
  const hood = new THREE.Mesh(new THREE.ConeGeometry(0.31, 0.50, 14), cloakMatLocal);
  hood.position.set(0, 0.12, -0.07); hood.rotation.x = -0.34;
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), eyeMatLocal); eyeL.position.set(-0.07, 0.01, 0.19);
  const eyeR = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), eyeMatLocal); eyeR.position.set( 0.07, 0.01, 0.19);
  // Haunting glowing crimson face mask (eyes + crescent smile) that fades in when approached
  const smilePlane = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.46), smileMat);
  smilePlane.position.set(0, -0.01, 0.24);
  headPivot.add(head, hood, eyeL, eyeR, smilePlane);

  // Mystical dual counter-rotating aura rings & crimson point light
  const footAura = new THREE.Mesh(new THREE.RingGeometry(0.28, 0.78, 32), auraMatLocal);
  footAura.rotation.x = -Math.PI / 2; footAura.position.y = 0.04;
  const outerRuneRing = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.022, 6, 36), crimsonAuraMat);
  outerRuneRing.rotation.x = Math.PI / 2; outerRuneRing.position.y = 0.08;
  const entityGlow = new THREE.PointLight(0xff1e4d, 0, 6.2);
  entityGlow.position.set(0, 1.85, 0.35);

  // Rising mystic ember motes around each entity
  const emCount = 24;
  const emPos = new Float32Array(emCount * 3);
  const emData = [];
  for (let i = 0; i < emCount; i++) {
    const a = rand() * Math.PI * 2;
    const r = 0.38 + rand() * 0.45;
    emPos[i * 3] = Math.cos(a) * r;
    emPos[i * 3 + 1] = rand() * 2.2;
    emPos[i * 3 + 2] = Math.sin(a) * r;
    emData.push({ a, r, y: emPos[i * 3 + 1], sp: 0.45 + rand() * 0.55 });
  }
  const emGeo = new THREE.BufferGeometry();
  emGeo.setAttribute('position', new THREE.BufferAttribute(emPos, 3));
  const emMat = new THREE.PointsMaterial({ color: 0xff3b6e, size: 0.075, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const emPts = new THREE.Points(emGeo, emMat);

  fig.add(robe, mantle, torso, headPivot, footAura, outerRuneRing, entityGlow, emPts);
  fig.visible = false;

  const card = buildMediaCard(nextMediaDescriptor(), 0.72);
  card.group.position.set(0, 1.52, 0.92);
  card.contentMat.opacity = 0;
  card.frameMat.opacity = 0;
  fig.add(card.group);

  scene.add(fig);
  return {
    group: fig, headPivot, eyeL, eyeR, outerRuneRing, entityGlow,
    emGeo, emData, emMat,
    radius, speed, angle: startAngle, phase: rand() * Math.PI * 2,
    card, swapTimer: 22 + rand() * 10, appearStart,
    cloakMat: cloakMatLocal, robeMat: robeMatLocal, eyeMat: eyeMatLocal,
    baseEyeColor: new THREE.Color(eyeColor), crimsonColor: new THREE.Color(0xff143c),
    auraMat: auraMatLocal, crimsonAuraMat, smileMat,
    alpha: 0, reveal: 0, whisperCooldown: 0
  };
}

shadowFigures.push(
  createShadowFigure(5.6, 0.052, 0.6, 0xffb8dc, 0.72),
  createShadowFigure(7.0, -0.042, 2.8, 0xaefce8, 0.77),
  createShadowFigure(8.5, 0.034, 4.9, 0xffb8dc, 0.82)
);

// ============================================================================
// Autonomous Falling Memory Rain (some float in breeze, some LAND FLAT on ground!)
// ============================================================================
const fallingMemories = [];
const MAX_FALLING = 10;
let dropTimer = 5.5;

function spawnFallingMemory() {
  if (fallingMemories.length >= MAX_FALLING) {
    const oldest = fallingMemories.shift();
    disposeCard(oldest.card);
  }
  const desc = nextMediaDescriptor();
  const mode = rand() < 0.52 ? 'ground' : 'float'; // Over half genuinely drop all the way to the ground!
  const card = buildMediaCard(desc, mode === 'ground' ? 0.85 : 0.95);
  const ang = rand() * Math.PI * 2;
  const dist = mode === 'ground' ? 2.6 + rand() * 8.2 : 3.2 + rand() * 6.5;
  const tx = Math.cos(ang) * dist;
  const tz = Math.sin(ang) * dist;

  const startY = 8.4 + rand() * 2.2;
  card.group.position.set(tx + (rand() - 0.5) * 1.2, startY, tz + (rand() - 0.5) * 1.2);
  card.contentMat.opacity = 0;
  card.frameMat.opacity = 0;
  card.group.scale.setScalar(0.86);
  scene.add(card.group);

  fallingMemories.push({
    card,
    mode,
    startY,
    targetY: mode === 'ground' ? 0.08 + rand() * 0.04 : 1.72 + rand() * 1.48,
    baseX: tx,
    baseZ: tz,
    landed: false,
    fadeIn: 0,
    vy: 0.38 + rand() * 0.16,
    phase: rand() * Math.PI * 2,
    groundYaw: rand() * Math.PI * 2,
    groundTilt: (rand() - 0.5) * 0.14
  });
}

// ============================================================================

// ============================================================================
// Pair of Colossal Crimson-Red Watching Eyes in the Sky!
// ============================================================================
const eyeUniforms = {
  uTime: { value: 0 },
  uBlink: { value: 0 },
  uLook: { value: new THREE.Vector2(0, 0) },
  uOpacity: { value: 0.88 },
  uPupil: { value: 0.145 },
  uBeat: { value: 0.0 }
};
const eyeShaderMat = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  uniforms: eyeUniforms,
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform float uTime;
    uniform float uBlink;
    uniform vec2 uLook;
    uniform float uOpacity;
    uniform float uPupil;
    uniform float uBeat;
    varying vec2 vUv;

    void main() {
      vec2 p = (vUv - 0.5) * 2.0;
      // Organic flowing smoke wobble so eyelids melt into night mist (zero sticker edges)
      float smoke = sin(p.x * 5.2 + uTime * 0.85) * 0.032 + sin(p.x * 11.4 - uTime * 1.35) * 0.016;
      float openH = mix(0.58, 0.015, uBlink);
      float curve = pow(max(0.0, 1.0 - pow(abs(p.x) / 0.88, 1.78)), 1.05);
      float eyeShapeY = openH * curve + smoke * smoothstep(0.0, 0.5, curve);
      float distEdge = eyeShapeY - abs(p.y);

      // Soft sweeping mist halo / smoky brow aura above & below eye
      float mistWave = 0.5 + 0.5 * sin(p.x * 4.0 - uTime * 0.65 + p.y * 3.0);
      float outerHalo = exp(-pow(abs(p.y - sign(p.y) * eyeShapeY) * 2.55, 2.0)) * smoothstep(1.12, 0.42, abs(p.x)) * (0.42 + uBeat * 0.16);
      float browAura = exp(-pow((p.y - (eyeShapeY + 0.22 + sin(p.x * 2.6 + uTime * 0.4) * 0.04)) * 5.2, 2.0)) * smoothstep(0.95, 0.25, abs(p.x)) * 0.28;
      vec3 crimsonGlow = mix(vec3(0.58, 0.04, 0.14), vec3(0.98, 0.20, 0.30), mistWave * 0.7 + uBeat * 0.3);

      // Soft feather dissolving horizontally near corners into night sky
      float cornerFade = smoothstep(0.98, 0.48, abs(p.x));
      if (distEdge < -0.09) {
        float mAlpha = (outerHalo * 0.75 + browAura) * cornerFade * uOpacity;
        gl_FragColor = vec4(crimsonGlow * (outerHalo + browAura * 1.15), mAlpha);
        return;
      }

      float insideMask = smoothstep(-0.08, 0.14, distEdge) * cornerFade;
      // Deeper shadowy plum-crimson sclera so the iris glows from within the sky
      vec3 sclera = mix(vec3(0.05, 0.01, 0.03), vec3(0.24, 0.035, 0.065), smoothstep(0.0, 0.65, 1.0 - length(p * vec2(0.92, 1.38))));

      vec2 lookP = p - uLook * vec2(0.26, 0.12);
      float ir = length(lookP * vec2(1.0, 1.68));
      float ang = atan(lookP.y * 1.68, lookP.x);

      float irisMask = smoothstep(0.41, 0.29, ir);
      float pupilMask = smoothstep(uPupil + 0.055, max(0.02, uPupil - 0.025), ir);

      // Layered ruby iris fibers swirling gently with music beat
      float fibers = 0.5 + 0.5 * sin(ang * 26.0 + sin(ir * 19.0 - uTime * 1.35) * 2.1);
      float fibers2 = 0.5 + 0.5 * cos(ang * 14.0 - uTime * 0.9 + ir * 11.0);
      vec3 irisCol = mix(vec3(0.30, 0.01, 0.04), vec3(1.0, 0.14, 0.20), (fibers * 0.68 + fibers2 * 0.32) * smoothstep(0.41, 0.10, ir));
      irisCol += vec3(1.0, 0.48, 0.32) * smoothstep(0.045, 0.0, abs(ir - (0.31 + uBeat * 0.025))) * (0.72 + uBeat * 0.35);
      // Soft dual catchlight glint
      float glint1 = exp(-pow(length(lookP - vec2(-0.085, 0.065)) * 18.0, 2.0)) * 1.15;
      float glint2 = exp(-pow(length(lookP - vec2(0.07, -0.04)) * 28.0, 2.0)) * 0.45;

      vec3 col = mix(sclera, irisCol, irisMask);
      col = mix(col, vec3(0.015, 0.0, 0.01), pupilMask);
      col += vec3(1.0, 0.88, 0.86) * (glint1 + glint2);
      float softLid = smoothstep(0.11, 0.0, abs(distEdge)) * 0.58;
      col += crimsonGlow * softLid;

      float alpha = clamp(insideMask * 0.86 + outerHalo * 0.55 + browAura * 0.7 + softLid * 0.35, 0.0, 1.0) * cornerFade * uOpacity;
      gl_FragColor = vec4(col + crimsonGlow * (outerHalo * 0.48 + browAura * 0.6), alpha);
    }
  `
});

const giantEyesGroup = new THREE.Group();
giantEyesGroup.position.set(0, 17.6, -46);
const eyeLeft = new THREE.Mesh(new THREE.PlaneGeometry(21, 10.5), eyeShaderMat);
eyeLeft.position.set(-12.5, 0, 0);
eyeLeft.rotation.z = -0.07; // subtly dramatic gaze
const eyeRight = new THREE.Mesh(new THREE.PlaneGeometry(21, 10.5), eyeShaderMat);
eyeRight.position.set(12.5, 0, 0);
eyeRight.rotation.z = 0.07;
giantEyesGroup.add(eyeLeft, eyeRight);
scene.add(giantEyesGroup);

let blinkTimer = 3.2;
let blinkProgress = 0; // 0 = idle open, >0 = blinking animation
let isBlinking = false;

// ============================================================================
// Enchanted Sakura Spirit Fox (Kitsune) Bringing a Letter to the Player!
// ============================================================================
const foxGroup = new THREE.Group();
const foxFurMat = new THREE.MeshStandardMaterial({ color: 0xfff2f7, roughness: 0.65, metalness: 0.05, transparent: true, opacity: 0 });
const foxAccentMat = new THREE.MeshStandardMaterial({ color: 0xff9ec8, roughness: 0.6, emissive: 0x441428, transparent: true, opacity: 0 });
const foxEyeMat = new THREE.MeshBasicMaterial({ color: 0x3ef2c8, transparent: true, opacity: 0 });
const envMat = new THREE.MeshStandardMaterial({ color: 0xfff8f2, roughness: 0.55, emissive: 0x2b1620, transparent: true, opacity: 0 });
const sealMat = new THREE.MeshBasicMaterial({ color: 0xe63c78, transparent: true, opacity: 0 });

const foxBody = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.32, 0.78), foxFurMat);
foxBody.position.y = 0.46;
const foxChest = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 12), foxFurMat);
foxChest.position.set(0, 0.50, 0.34);
const foxHead = new THREE.Group();
foxHead.position.set(0, 0.70, 0.48);
const headCore = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, 0.34), foxFurMat);
const snout = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.28, 6), foxFurMat);
snout.rotation.x = Math.PI / 2; snout.position.set(0, -0.04, 0.26);
const earL = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.24, 4), foxAccentMat);
earL.position.set(-0.11, 0.20, -0.02); earL.rotation.z = 0.22;
const earR = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.24, 4), foxAccentMat);
earR.position.set(0.11, 0.20, -0.02); earR.rotation.z = -0.22;
const fEyeL = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 8), foxEyeMat); fEyeL.position.set(-0.09, 0.04, 0.16);
const fEyeR = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 8), foxEyeMat); fEyeR.position.set(0.09, 0.04, 0.16);

// Sealed glowing letter envelope held gently in the fox's mouth!
const letterMesh = new THREE.Group();
letterMesh.position.set(0, -0.09, 0.38);
const envBody = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.22, 0.03), envMat);
const envSeal = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 10), sealMat);
envSeal.position.set(0, 0, 0.02);
const envHit = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.50, 0.30), new THREE.MeshBasicMaterial({ visible: false }));
letterMesh.add(envBody, envSeal, envHit);
foxHead.add(headCore, snout, earL, earR, fEyeL, fEyeR, letterMesh);

// Fluffy tail with glowing sakura tip
const foxTail = new THREE.Group();
foxTail.position.set(0, 0.54, -0.38);
const tailBase = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.68, 8), foxFurMat);
tailBase.rotation.x = -0.95; tailBase.position.set(0, 0.16, -0.24);
const tailTip = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), foxAccentMat);
tailTip.position.set(0, 0.32, -0.44);
foxTail.add(tailBase, tailTip);

// 4 legs
const foxLegs = [];
[[-0.14, 0.26], [0.14, 0.26], [-0.14, -0.26], [0.14, -0.26]].forEach(([lx, lz]) => {
  const leg = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.32, 0.10), foxFurMat);
  leg.position.set(lx, 0.16, lz);
  foxLegs.push(leg);
  foxGroup.add(leg);
});

const foxGlowLight = new THREE.PointLight(0xffb8dc, 0, 5.5, 1.8);
foxGlowLight.position.set(0, 0.8, 0.5);
foxGroup.add(foxBody, foxChest, foxHead, foxTail, foxGlowLight);
foxGroup.position.set(6.5, 0, 5.5);
foxGroup.visible = false;
scene.add(foxGroup);

let letterIdx = 0;
let foxAlpha = 0;
let foxState = 'approach'; // 'approach' | 'wait' | 'roam'
let foxRoamTimer = 0;
let foxRoamAngle = 0.6;
const foxTarget = new THREE.Vector3();

envHit.userData.isFoxLetter = true;
clickableMeshes.push(envHit);

function openLetterModal() {
  const data = MEDIA_CONFIG.letters[letterIdx % MEDIA_CONFIG.letters.length];
  letterIdx++;
  letterTitle.textContent = data.title;
  letterBody.textContent = data.body;
  letterSign.textContent = data.sign;
  letterModal.classList.remove('hidden');
  foxState = 'roam';
  foxRoamTimer = 18.0;
}
letterClose.addEventListener('click', () => letterModal.classList.add('hidden'));
letterModal.addEventListener('click', (e) => {
  if (e.target === letterModal) letterModal.classList.add('hidden');
});

// ============================================================================

// ============================================================================
// Additional Roaming Spirit Animals (Golden Fox, 2 Spirit Deer, 2 Rabbits)
// ============================================================================
const roamingAnimals = [];

function createRoamingFox(radius, speed, angle) {
  const g = new THREE.Group();
  const fur = new THREE.MeshStandardMaterial({ color: 0xffe4b8, roughness: 0.65, emissive: 0x2e1e0a });
  const tip = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x443620 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.30, 0.72), fur); body.position.y = 0.44;
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.25, 0.30), fur); head.position.set(0, 0.66, 0.42);
  const snout = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.24, 6), fur); snout.rotation.x = Math.PI / 2; snout.position.set(0, 0.62, 0.66);
  const eL = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.20, 4), fur); eL.position.set(-0.09, 0.85, 0.40);
  const eR = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.20, 4), fur); eR.position.set(0.09, 0.85, 0.40);
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.62, 8), tip); tail.rotation.x = -0.95; tail.position.set(0, 0.62, -0.58);
  const legs = [];
  [[-0.12, 0.24], [0.12, 0.24], [-0.12, -0.24], [0.12, -0.24]].forEach(([x, z]) => {
    const l = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.30, 0.09), fur); l.position.set(x, 0.15, z); legs.push(l); g.add(l);
  });
  g.add(body, head, snout, eL, eR, tail);
  scene.add(g);
  roamingAnimals.push({ kind: 'fox', group: g, legs, tail, radius, speed, angle, phase: rand() * Math.PI * 2 });
}

function createSpiritDeer(radius, speed, angle) {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xe6f6f2, roughness: 0.62, emissive: 0x0f2624 });
  const antlerMat = new THREE.MeshBasicMaterial({ color: 0x8afce2 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.48, 1.15), bodyMat); body.position.y = 1.02;
  const neck = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.56, 0.26), bodyMat); neck.position.set(0, 1.44, 0.48); neck.rotation.x = -0.25;
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.24, 0.40), bodyMat); head.position.set(0, 1.72, 0.66);
  const aL = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.48, 5), antlerMat); aL.position.set(-0.14, 2.02, 0.56); aL.rotation.z = 0.35;
  const aR = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.48, 5), antlerMat); aR.position.set(0.14, 2.02, 0.56); aR.rotation.z = -0.35;
  const legs = [];
  [[-0.17, 0.40], [0.17, 0.40], [-0.17, -0.40], [0.17, -0.40]].forEach(([x, z]) => {
    const l = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.78, 0.10), bodyMat); l.position.set(x, 0.39, z); legs.push(l); g.add(l);
  });
  g.add(body, neck, head, aL, aR);
  scene.add(g);
  roamingAnimals.push({ kind: 'deer', group: g, legs, radius, speed, angle, phase: rand() * Math.PI * 2 });
}

function createSpiritRabbit(radius, speed, angle) {
  const g = new THREE.Group();
  const fur = new THREE.MeshStandardMaterial({ color: 0xfff0f6, roughness: 0.7, emissive: 0x2b1622 });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.20, 10, 10), fur); body.position.y = 0.20; body.scale.set(0.9, 0.85, 1.25);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 10), fur); head.position.set(0, 0.34, 0.18);
  const eL = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.22, 6), fur); eL.position.set(-0.06, 0.50, 0.14); eL.rotation.x = -0.2;
  const eR = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.22, 6), fur); eR.position.set(0.06, 0.50, 0.14); eR.rotation.x = -0.2;
  const tail = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8), fur); tail.position.set(0, 0.18, -0.25);
  g.add(body, head, eL, eR, tail);
  scene.add(g);
  roamingAnimals.push({ kind: 'rabbit', group: g, legs: [], radius, speed, angle, phase: rand() * Math.PI * 2 });
}

createRoamingFox(10.8, -0.055, 1.8);
createSpiritDeer(12.6, 0.032, 0.5);
createSpiritDeer(14.0, -0.028, 3.6);
createSpiritRabbit(6.2, 0.085, 1.2);
createSpiritRabbit(7.9, -0.072, 4.4);

// ============================================================================
// 4 Scenic Park Bench Vignettes (Romance, Argument, Farewell, Reconciliation)
// Each scene plays out emotionally, then dissolves into rising glowing dust!
// ============================================================================
const benchVignettes = [];
const benchWoodMat = new THREE.MeshStandardMaterial({ color: 0x4b3328, roughness: 0.84 });
const benchIronMat = new THREE.MeshStandardMaterial({ color: 0x1e222b, roughness: 0.65, metalness: 0.45 });

function buildParkBench() {
  const b = new THREE.Group();
  const seat = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.09, 0.62), benchWoodMat); seat.position.y = 0.52;
  const back = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.56, 0.08), benchWoodMat); back.position.set(0, 0.90, -0.27); back.rotation.x = -0.14;
  [-0.88, 0.88].forEach((x) => {
    const legF = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.52, 0.09), benchIronMat); legF.position.set(x, 0.26, 0.22);
    const legB = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.88, 0.09), benchIronMat); legB.position.set(x, 0.44, -0.22);
    b.add(legF, legB);
  });
  b.add(seat, back);
  return b;
}

function buildSilhouettePerson(mat, variant = 'A') {
  const p = new THREE.Group();
  // Softly sculpted anatomical torso (pelvis/hips -> tapered waist -> chest/shoulders)
  const hips = new THREE.Mesh(new THREE.SphereGeometry(0.19, 12, 10), mat);
  hips.scale.set(1.08, 0.65, 0.92); hips.position.set(0, 0.08, 0.02);
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(variant === 'A' ? 0.165 : 0.19, variant === 'A' ? 0.13 : 0.16, 0.56, 12), mat);
  torso.position.set(0, 0.36, -0.02);
  const chest = new THREE.Mesh(new THREE.SphereGeometry(variant === 'A' ? 0.175 : 0.20, 12, 10), mat);
  chest.scale.set(1.18, 0.72, 0.82); chest.position.set(0, 0.56, -0.01);
  // Subtle flowing coat/scarf collar silhouette
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.045, 7, 16), mat);
  collar.rotation.x = Math.PI / 2 - 0.18; collar.position.set(0, 0.66, 0.0);
  // Graceful neck
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.068, 0.14, 10), mat);
  neck.position.set(0, 0.72, 0.0);

  // Sculpted head + stylized hair silhouette (differentiated for person A vs B)
  const head = new THREE.Group();
  head.position.set(0, 0.89, 0.02);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.148, 16, 14), mat);
  skull.scale.set(0.92, 1.06, 0.98);
  head.add(skull);
  if (variant === 'A') {
    // Soft flowing longer hair silhouette
    const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.158, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.62), mat);
    hairCap.position.set(0, 0.02, -0.02);
    const hairBack = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.17, 0.34, 10), mat);
    hairBack.position.set(0, -0.14, -0.09); hairBack.rotation.x = 0.14;
    head.add(hairCap, hairBack);
  } else {
    // Styled layered short hair silhouette
    const hairTop = new THREE.Mesh(new THREE.SphereGeometry(0.156, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.54), mat);
    hairTop.position.set(0, 0.03, -0.01); hairTop.scale.set(1.02, 1.0, 1.08);
    head.add(hairTop);
  }

  // Natural articulated seated legs (thighs resting on bench -> knees -> calves -> shoes!)
  [-0.105, 0.105].forEach((lx) => {
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.28, 6, 10), mat);
    thigh.rotation.x = Math.PI / 2 - 0.06;
    thigh.position.set(lx, 0.05, 0.18);
    const calf = new THREE.Mesh(new THREE.CapsuleGeometry(0.054, 0.34, 6, 10), mat);
    calf.position.set(lx, -0.18, 0.34);
    const shoe = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), mat);
    shoe.scale.set(0.95, 0.58, 1.55);
    shoe.position.set(lx, -0.40, 0.39);
    p.add(thigh, calf, shoe);
  });

  // Rounded articulated arms (preserving armL / armR pivots for all bench story animations)
  const armL = new THREE.Group();
  armL.position.set(variant === 'A' ? -0.21 : -0.24, 0.57, 0.0);
  const shL = new THREE.Mesh(new THREE.SphereGeometry(0.064, 8, 8), mat);
  const upL = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.22, 6, 8), mat);
  upL.position.set(0, -0.14, 0.05); upL.rotation.x = -0.35;
  const foL = new THREE.Mesh(new THREE.CapsuleGeometry(0.044, 0.20, 6, 8), mat);
  foL.position.set(0.04, -0.27, 0.18); foL.rotation.x = -1.25;
  armL.add(shL, upL, foL);

  const armR = new THREE.Group();
  armR.position.set(variant === 'A' ? 0.21 : 0.24, 0.57, 0.0);
  const shR = new THREE.Mesh(new THREE.SphereGeometry(0.064, 8, 8), mat);
  const upR = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.22, 6, 8), mat);
  upR.position.set(0, -0.14, 0.05); upR.rotation.x = -0.35;
  const foR = new THREE.Mesh(new THREE.CapsuleGeometry(0.044, 0.20, 6, 8), mat);
  foR.position.set(-0.04, -0.27, 0.18); foR.rotation.x = -1.25;
  armR.add(shR, upR, foR);

  p.add(hips, torso, chest, collar, neck, head, armL, armR);
  return { group: p, head, armL, armR, torso };
}

function createBenchVignette(x, z, rotY, type, colorA, colorB, dustColor, cycleOffset) {
  const root = new THREE.Group();
  root.position.set(x, 0, z);
  root.rotation.y = rotY;
  root.add(buildParkBench());

  // Soft warm spotlight pool beneath each bench
  const pool = new THREE.Mesh(
    new THREE.CircleGeometry(2.1, 32),
    new THREE.MeshBasicMaterial({ color: dustColor, transparent: true, opacity: 0.11, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  pool.rotation.x = -Math.PI / 2; pool.position.y = 0.02;
  root.add(pool);

  const matA = new THREE.MeshStandardMaterial({ color: colorA, emissive: colorA, emissiveIntensity: 0.35, roughness: 0.55, transparent: true, opacity: 0 });
  const matB = new THREE.MeshStandardMaterial({ color: colorB, emissive: colorB, emissiveIntensity: 0.35, roughness: 0.55, transparent: true, opacity: 0 });
  const pA = buildSilhouettePerson(matA, 'A');
  const pB = buildSilhouettePerson(matB, 'B');
  pA.group.position.set(-0.44, 0.52, 0.03);
  pB.group.position.set(0.44, 0.52, 0.03);
  root.add(pA.group, pB.group);

  // Swirling dust particle cloud when the scene dissolves away
  const dustCount = 180;
  const dPos = new Float32Array(dustCount * 3);
  const dVel = [];
  for (let i = 0; i < dustCount; i++) {
    dPos[i * 3] = (rand() - 0.5) * 1.4;
    dPos[i * 3 + 1] = 0.55 + rand() * 1.1;
    dPos[i * 3 + 2] = (rand() - 0.5) * 0.6;
    dVel.push({ vx: (rand() - 0.5) * 0.42, vy: 0.42 + rand() * 0.72, vz: (rand() - 0.5) * 0.42, bx: dPos[i * 3], by: dPos[i * 3 + 1], bz: dPos[i * 3 + 2] });
  }
  const dGeo = new THREE.BufferGeometry();
  dGeo.setAttribute('position', new THREE.BufferAttribute(dPos, 3));
  const dMat = new THREE.PointsMaterial({ color: dustColor, size: 0.085, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  const dustPoints = new THREE.Points(dGeo, dMat);
  root.add(dustPoints);

  scene.add(root);
  benchVignettes.push({
    x, z, type, pA, pB, matA, matB, dGeo, dVel, dMat,
    state: 'idle', // 'idle' | 'fadeIn' | 'active' | 'dissolve'
    stateTimer: 4.0 + cycleOffset * 2.2,
    dustProgress: 0,
    chimeFreq: type === 'romance' ? 587.33 : type === 'argue' ? 392.0 : type === 'farewell' ? 523.25 : 659.25
  });
}

createBenchVignette(-8.8, -5.8,  0.65, 'romance',   0xffa6d0, 0xffe0ee, 0xffb8dc, 0.0);
createBenchVignette( 9.6, -1.2, -1.45, 'argue',     0xff6464, 0xffae70, 0xff6e6e, 5.5);
createBenchVignette(-9.2,  6.2,  2.25, 'farewell',  0x80f2dc, 0xd9e8ff, 0x9efce8, 11.0);
createBenchVignette( 8.2,  6.8, -2.35, 'reconcile', 0xffd29a, 0xffb2d8, 0xffe2aa, 16.5);

// Glowing Spirit Butterflies fluttering softly near the blossoms & lanterns
// ============================================================================
const butterflies = [];
const bfWingGeo = new THREE.PlaneGeometry(0.14, 0.09);
bfWingGeo.translate(0.07, 0, 0);
for (let i = 0; i < 8; i++) {
  const g = new THREE.Group();
  const col = i % 2 === 0 ? 0xffb8e0 : 0x8efae6;
  const wMat = new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending });
  const wl = new THREE.Mesh(bfWingGeo, wMat);
  const wr = new THREE.Mesh(bfWingGeo, wMat);
  wr.rotation.y = Math.PI;
  g.add(wl, wr);
  scene.add(g);
  butterflies.push({
    group: g, wl, wr,
    radius: 3.4 + rand() * 5.2,
    height: 1.5 + rand() * 3.0,
    angle: rand() * Math.PI * 2,
    speed: 0.22 + rand() * 0.22,
    phase: rand() * Math.PI * 2
  });
}

// Lightbox Focus Viewer (ducks bgm.mp3 for videos)
// ============================================================================
let activeVideoEl = null;
function openLightbox(item) {
  lightboxContent.innerHTML = '';
  if (item.type === 'photo') {
    const img = document.createElement('img'); img.src = item.src; img.alt = item.label;
    img.onerror = () => { lightboxContent.innerHTML = `<div class="lightbox-fallback"><strong>${item.label}</strong><br/>Letakkan file <code>${item.src}</code> di dalam folder <code>assets/</code>.</div>`; };
    lightboxContent.appendChild(img);
  } else {
    bgmTargetVolume = 0.08;
    const vid = document.createElement('video'); vid.src = item.src; vid.controls = true; vid.autoplay = true; vid.playsInline = true;
    vid.onerror = () => { bgmTargetVolume = bgmBaseVolume; lightboxContent.innerHTML = `<div class="lightbox-fallback"><strong>${item.label}</strong><br/>Letakkan file <code>${item.src}</code> di dalam folder <code>assets/</code>.</div>`; };
    activeVideoEl = vid; lightboxContent.appendChild(vid);
  }
  lightbox.classList.remove('hidden');
  syncVideoPool();
}
function closeLightbox() {
  if (activeVideoEl) { activeVideoEl.pause(); activeVideoEl = null; }
  bgmTargetVolume = bgmBaseVolume;
  lightbox.classList.add('hidden'); lightboxContent.innerHTML = '';
  syncVideoPool();
}
lightboxClose.addEventListener('click', closeLightbox);
lightbox.addEventListener('click', (e) => { if (e.target === lightbox) closeLightbox(); });

// ============================================================================
// First-Person Controls (Zero Visible UI Buttons!)
// ============================================================================
const keys = {};
let isDragging = false, dragMoved = 0, lastMouseX = 0, lastMouseY = 0;
const velocity = new THREE.Vector3();
const raycaster = new THREE.Raycaster(), ptr = new THREE.Vector2();

window.addEventListener('keydown', (e) => {
  keys[e.code] = true;
  if (e.key === 'r' || e.key === 'R') timeline = 0;
  if (e.key === 'm' || e.key === 'M') { isMuted = !isMuted; bgmAudio.muted = isMuted; }
  if (e.key === 'Escape') { closeLightbox(); letterModal.classList.add('hidden'); }
});
window.addEventListener('keyup', (e) => { keys[e.code] = false; });

let lookPointerId = null;
const joyEl = document.getElementById('mobileJoy');
const joyKnobEl = document.getElementById('mobileJoyKnob');
const joyVec = { x: 0, y: 0 };
let joyPointerId = null;
let joyCenter = { x: 0, y: 0 };

if (joyEl) {
  const JOY_MAX = 36;
  const updateJoy = (clientX, clientY) => {
    let dx = clientX - joyCenter.x;
    let dy = clientY - joyCenter.y;
    const len = Math.hypot(dx, dy);
    if (len > JOY_MAX) { dx = (dx / len) * JOY_MAX; dy = (dy / len) * JOY_MAX; }
    joyVec.x = dx / JOY_MAX;
    joyVec.y = dy / JOY_MAX;
    if (joyKnobEl) joyKnobEl.style.transform = `translate(${dx}px, ${dy}px)`;
  };
  joyEl.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    joyPointerId = e.pointerId;
    const rect = joyEl.getBoundingClientRect();
    joyCenter = { x: rect.left + rect.width * 0.5, y: rect.top + rect.height * 0.5 };
    joyEl.setPointerCapture?.(e.pointerId);
    updateJoy(e.clientX, e.clientY);
  });
  window.addEventListener('pointermove', (e) => {
    if (joyPointerId !== null && e.pointerId === joyPointerId) {
      updateJoy(e.clientX, e.clientY);
    }
  });
  const resetJoy = (e) => {
    if (joyPointerId !== null && (!e || e.pointerId === joyPointerId)) {
      joyPointerId = null;
      joyVec.x = 0; joyVec.y = 0;
      if (joyKnobEl) joyKnobEl.style.transform = 'translate(0px, 0px)';
    }
  };
  window.addEventListener('pointerup', resetJoy);
  window.addEventListener('pointercancel', resetJoy);
}

canvas.addEventListener('pointerdown', (e) => {
  if (lookPointerId !== null) return;
  lookPointerId = e.pointerId;
  isDragging = true; dragMoved = 0; lastMouseX = e.clientX; lastMouseY = e.clientY;
});
window.addEventListener('pointermove', (e) => {
  if (!isDragging || !entered || e.pointerId !== lookPointerId) return;
  const dx = e.clientX - lastMouseX, dy = e.clientY - lastMouseY;
  dragMoved += Math.abs(dx) + Math.abs(dy); lastMouseX = e.clientX; lastMouseY = e.clientY;
  const sens = isTouchDevice ? 0.0054 : 0.0042;
  yaw -= dx * sens; pitch = Math.max(-0.55, Math.min(0.88, pitch - dy * (sens * 0.9)));
});
window.addEventListener('pointerup', (e) => {
  if (e.pointerId !== lookPointerId) return;
  const tapThresh = isTouchDevice ? 14 : 6;
  if (isDragging && dragMoved < tapThresh && entered && clickableMeshes.length > 0) {
    ptr.x = (e.clientX / window.innerWidth) * 2 - 1; ptr.y = -(e.clientY / window.innerHeight) * 2 + 1;
    raycaster.setFromCamera(ptr, camera);
    const hits = raycaster.intersectObjects(clickableMeshes, false);
    if (hits.length > 0) {
      if (hits[0].object.userData.isFoxLetter) openLetterModal();
      else if (hits[0].object.userData.mediaItem) openLightbox(hits[0].object.userData.mediaItem);
    }
  }
  isDragging = false;
  lookPointerId = null;
});
window.addEventListener('pointercancel', (e) => {
  if (e.pointerId === lookPointerId) { isDragging = false; lookPointerId = null; }
});


// ============================================================================
// VERSI 18: Surreal Mind-Bending Fantasy Additions
// 1. Floating Islands with Light/Petal Waterfalls
// 2. Giant Translucent Spirit Whale swimming across the twilight sky
// 3. Self-Assembling Ascending Light Stairway + Sky Platform behind Altar
// 4. Rare Reverse-Gravity / Time-Freeze Wave
// 5. Standing Dimension Door / Sky Mirror Portal with GLSL Galaxy Vortex
// ============================================================================

// ============================================================================
// VERSI 19: 4-Zone Connectors (Stepping Stones, South Viewing Deck, Higanbana)
// ============================================================================
const stepStoneMat = new THREE.MeshStandardMaterial({ color: 0x2c2440, emissive: 0x1a383a, emissiveIntensity: 0.45, roughness: 0.85 });
const stepEdgeMat = new THREE.MeshBasicMaterial({ color: 0x7efbe8, transparent: true, opacity: 0.38, blending: THREE.AdditiveBlending });
function addSteppingPath(x1, z1, x2, z2, count) {
  for (let i = 0; i < count; i++) {
    const t = i / Math.max(1, count - 1);
    const sx = THREE.MathUtils.lerp(x1, x2, t) + Math.sin(t * Math.PI * 2) * 0.45;
    const sz = THREE.MathUtils.lerp(z1, z2, t) + Math.cos(t * Math.PI * 1.5) * 0.35;
    const st = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.64, 0.08, 7), stepStoneMat);
    st.position.set(sx, 0.03, sz);
    st.rotation.y = rand() * Math.PI;
    scene.add(st);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.60, 0.025, 5, 14), stepEdgeMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(sx, 0.075, sz);
    scene.add(rim);
  }
}
// Radiating paths from center Sanctuary to East Portal, West Grove, and South Viewing Deck
addSteppingPath(5.5, -2.5, 21.0, -9.8, 12);
addSteppingPath(-5.5, -1.8, -19.5, -5.8, 10);
addSteppingPath(0.0, 5.2, 0.0, 12.2, 6);

// Southern Entrance Viewing Deck (Dermaga Pandang) framing the hero sakura tree
const deckGroup = new THREE.Group();
deckGroup.position.set(0, 0, 14.5);
const deckWoodMat = new THREE.MeshStandardMaterial({ color: 0x3b232a, roughness: 0.8 });
const deckSlab = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.16, 4.2), deckWoodMat);
deckSlab.position.y = 0.08; deckGroup.add(deckSlab);
const railMat = new THREE.MeshStandardMaterial({ color: 0x5c2432, roughness: 0.65 });
const lPost = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.05, 0.18), railMat); lPost.position.set(-2.9, 0.55, -1.8); deckGroup.add(lPost);
const rPost = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.05, 0.18), railMat); rPost.position.set( 2.9, 0.55, -1.8); deckGroup.add(rPost);
const lampOrbMat = new THREE.MeshBasicMaterial({ color: 0xffd8a8, blending: THREE.AdditiveBlending });
const lOrb = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 10), lampOrbMat); lOrb.position.set(-2.9, 1.22, -1.8); deckGroup.add(lOrb);
const rOrb = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 10), lampOrbMat); rOrb.position.set( 2.9, 1.22, -1.8); deckGroup.add(rOrb);
const deckGlowL = new THREE.PointLight(0xffb580, 1.35, 9); deckGlowL.position.set(-2.9, 1.35, -1.8); deckGroup.add(deckGlowL);
const deckGlowR = new THREE.PointLight(0xffb580, 1.35, 9); deckGlowR.position.set( 2.9, 1.35, -1.8); deckGroup.add(deckGlowR);
scene.add(deckGroup);

// Crimson Higanbana (Red Spider Lilies) scattered along outer dark foreground & flanks
const higaStemMat = new THREE.MeshBasicMaterial({ color: 0x26382b });
const higaFlowerMat = new THREE.MeshBasicMaterial({ color: 0xff3b5c, transparent: true, opacity: 0.88, blending: THREE.AdditiveBlending });
const higaZones = [
  [-12, 11], [12, 11], [-18, 2], [18, 2], [-15, 16], [15, 16], [26, -15], [-26, -14], [9, 17], [-9, 17]
];
higaZones.forEach(([zx, zz]) => {
  for (let i = 0; i < 6; i++) {
    const px = zx + (rand() - 0.5) * 4.5;
    const pz = zz + (rand() - 0.5) * 4.5;
    const h = 0.42 + rand() * 0.28;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.02, h, 4), higaStemMat);
    stem.position.set(px, h * 0.5, pz);
    scene.add(stem);
    const bloom = new THREE.Mesh(new THREE.OctahedronGeometry(0.11 + rand() * 0.06, 0), higaFlowerMat);
    bloom.position.set(px, h + 0.04, pz);
    bloom.scale.set(1.3, 0.65, 1.3);
    scene.add(bloom);
  }
});

const portalFlashEl = document.getElementById('portalFlash');
let portalCooldown = 0;
let isTeleporting = false;

function triggerPortalTeleport(destX, destY, destZ, destYaw) {
  if (isTeleporting || portalCooldown > 0) return;
  isTeleporting = true;
  portalCooldown = 4.5;
  playFurinChime(1320);
  setTimeout(() => playFurinChime(1760), 140);
  if (portalFlashEl) portalFlashEl.classList.add('active');
  setTimeout(() => {
    playerPos.set(destX, PLAYER_EYE_H + destY, destZ);
    velocity.set(0, 0, 0);
    if (typeof destYaw === 'number') yaw = destYaw;
    if (portalFlashEl) portalFlashEl.classList.remove('active');
    setTimeout(() => { isTeleporting = false; }, 650);
  }, 620);
}

// --- 1) Floating Islands with Light/Petal Waterfalls ---
const floatingIslands = [];
const islandConfigs = [
  { x: -34, y: 17.5, z: -42, s: 1.35, wfH: 15.5, ph: 0.2 },
  { x: -16, y: 20.5, z: -56, s: 1.05, wfH: 17.5, ph: 1.7 },
  { x:  20, y: 19.0, z: -53, s: 1.25, wfH: 16.5, ph: 2.9 },
  { x:  38, y: 16.8, z: -38, s: 1.15, wfH: 14.8, ph: 4.1 },
  { x:   2, y: 24.5, z: -64, s: 1.55, wfH: 20.0, ph: 5.0 },
];
const islandRockMat = new THREE.MeshStandardMaterial({ color: 0x201835, roughness: 0.9, metalness: 0.15 });
const islandMossMat = new THREE.MeshStandardMaterial({ color: 0x3b2c5c, emissive: 0x261a44, emissiveIntensity: 0.55, roughness: 0.85 });
const islandVeinMat = new THREE.MeshBasicMaterial({ color: 0x5af2df, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending });
const waterfallUniforms = { uTime: { value: 0 } };
const waterfallMat = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  side: THREE.DoubleSide,
  blending: THREE.AdditiveBlending,
  uniforms: waterfallUniforms,
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform float uTime;
    varying vec2 vUv;
    void main() {
      float flow1 = sin(vUv.y * 28.0 + uTime * 3.8 + sin(vUv.x * 14.0)) * 0.5 + 0.5;
      float flow2 = sin(vUv.y * 46.0 + uTime * 6.2 - vUv.x * 18.0) * 0.5 + 0.5;
      float edge = smoothstep(0.0, 0.25, vUv.x) * smoothstep(1.0, 0.75, vUv.x);
      float topFade = smoothstep(1.0, 0.82, vUv.y);
      float botFade = smoothstep(0.0, 0.38, vUv.y);
      vec3 col = mix(vec3(0.42, 0.98, 0.88), vec3(1.0, 0.65, 0.88), vUv.y * 0.65 + flow1 * 0.25);
      float alpha = edge * topFade * botFade * (0.18 + flow1 * 0.24 + flow2 * 0.14);
      gl_FragColor = vec4(col, alpha);
    }
  `
});

// Soft glowing blossom sprite texture for miniature island sakura trees
function makeIslandBlossomTex() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 64;
  const ctx = c.getContext('2d');
  const gr = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  gr.addColorStop(0, 'rgba(255, 225, 240, 0.95)');
  gr.addColorStop(0.45, 'rgba(255, 148, 204, 0.68)');
  gr.addColorStop(1, 'rgba(255, 148, 204, 0)');
  ctx.fillStyle = gr; ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
const islandBlossomTex = makeIslandBlossomTex();

for (const cfg of islandConfigs) {
  const ig = new THREE.Group();
  ig.position.set(cfg.x, cfg.y, cfg.z);

  // Layered jagged rocky cliff tiers (organic floating island underside)
  const rock1 = new THREE.Mesh(new THREE.CylinderGeometry(4.1 * cfg.s, 2.75 * cfg.s, 2.2 * cfg.s, 9), islandRockMat);
  rock1.position.y = -1.2 * cfg.s; ig.add(rock1);
  const rock2 = new THREE.Mesh(new THREE.CylinderGeometry(2.6 * cfg.s, 1.4 * cfg.s, 2.1 * cfg.s, 8), islandRockMat);
  rock2.position.set(0.28 * cfg.s, -3.0 * cfg.s, -0.15 * cfg.s); ig.add(rock2);
  const rock3 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.35 * cfg.s, 0), islandRockMat);
  rock3.scale.set(0.85, 1.55, 0.85);
  rock3.position.set(-0.22 * cfg.s, -4.55 * cfg.s, 0.1 * cfg.s); ig.add(rock3);
  // Subtle hanging glowing lantern under cliff lip
  const lanCord = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.6 * cfg.s, 4), new THREE.MeshBasicMaterial({ color: 0x3b2a4a }));
  lanCord.position.set(-2.3 * cfg.s, -0.95 * cfg.s, 1.9 * cfg.s); ig.add(lanCord);
  const lanOrb = new THREE.Mesh(new THREE.SphereGeometry(0.22 * cfg.s, 8, 8), new THREE.MeshBasicMaterial({ color: 0xffc896, blending: THREE.AdditiveBlending }));
  lanOrb.position.set(-2.3 * cfg.s, -1.85 * cfg.s, 1.9 * cfg.s); ig.add(lanOrb);
  // Soft cloud puffs cradling the floating cliff
  for (let c = 0; c < 4; c++) {
    const ca = (c / 4) * Math.PI * 2 + cfg.ph;
    const puff = new THREE.Sprite(new THREE.SpriteMaterial({ map: islandBlossomTex, color: 0xc2b6ee, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.24 }));
    puff.position.set(Math.cos(ca) * 2.9 * cfg.s, -2.5 * cfg.s, Math.sin(ca) * 2.4 * cfg.s);
    puff.scale.set(6.2 * cfg.s, 2.3 * cfg.s, 1);
    ig.add(puff);
  }

  const cap = new THREE.Mesh(new THREE.CylinderGeometry(4.35 * cfg.s, 4.15 * cfg.s, 0.55 * cfg.s, 7), islandMossMat);
  cap.position.y = 0.0;
  ig.add(cap);

  const ring = new THREE.Mesh(new THREE.TorusGeometry(4.28 * cfg.s, 0.06 * cfg.s, 6, 14), islandVeinMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.02;
  ig.add(ring);

  // Miniature glowing sakura crown on top of the island
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18 * cfg.s, 0.28 * cfg.s, 2.2 * cfg.s, 6), new THREE.MeshBasicMaterial({ color: 0x3a2648 }));
  trunk.position.set(-0.6 * cfg.s, 1.15 * cfg.s, 0);
  ig.add(trunk);
  for (let i = 0; i < 6; i++) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: islandBlossomTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.86 }));
    const ang = (i / 6) * Math.PI * 2;
    sp.position.set((-0.6 + Math.cos(ang) * 0.9) * cfg.s, (2.3 + (i % 2) * 0.45) * cfg.s, Math.sin(ang) * 0.7 * cfg.s);
    const sz = (2.1 + (i % 3) * 0.45) * cfg.s;
    sp.scale.set(sz, sz, 1);
    ig.add(sp);
  }

  // Cascading light waterfall pouring down toward the mist
  const wf = new THREE.Mesh(new THREE.PlaneGeometry(1.5 * cfg.s, cfg.wfH), waterfallMat);
  wf.position.set(1.8 * cfg.s, -cfg.wfH * 0.5 - 0.1, 2.3 * cfg.s);
  ig.add(wf);

  // Glowing mist pool sprite at waterfall tip
  const wfGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: islandBlossomTex, color: 0x7efbe8, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.45 }));
  wfGlow.position.set(1.8 * cfg.s, -cfg.wfH + 0.6, 2.3 * cfg.s);
  wfGlow.scale.set(4.5 * cfg.s, 2.4 * cfg.s, 1);
  ig.add(wfGlow);

  scene.add(ig);
  floatingIslands.push({ group: ig, baseY: cfg.y, phase: cfg.ph });
}

// --- 2) Giant Translucent Spirit Whale (Paus Roh) ---
const whaleGroup = new THREE.Group();
const whaleBodyMat = new THREE.MeshBasicMaterial({
  color: 0x5be8e2, transparent: true, opacity: 0.44, blending: THREE.AdditiveBlending, depthWrite: false
});
const whaleWireMat = new THREE.MeshBasicMaterial({
  color: 0xffa6dc, transparent: true, opacity: 0.14, wireframe: true, blending: THREE.AdditiveBlending, depthWrite: false
});
const whaleBodyGeo = new THREE.SphereGeometry(2.3, 18, 12);
whaleBodyGeo.scale(1.0, 0.78, 2.9);
whaleGroup.add(new THREE.Mesh(whaleBodyGeo, whaleBodyMat));
whaleGroup.add(new THREE.Mesh(whaleBodyGeo, whaleWireMat));

const whaleBellyGeo = new THREE.SphereGeometry(1.85, 14, 10);
whaleBellyGeo.scale(0.85, 0.55, 2.35);
const whaleBelly = new THREE.Mesh(whaleBellyGeo, new THREE.MeshBasicMaterial({
  color: 0xffb3de, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false
}));
whaleBelly.position.set(0, -0.75, 0.2);
whaleGroup.add(whaleBelly);

// Sweeping pectoral fins
const finGeo = new THREE.ConeGeometry(0.95, 5.2, 6);
finGeo.scale(0.26, 1.0, 1.0);
const finL = new THREE.Mesh(finGeo, whaleBodyMat);
finL.position.set(-2.9, -0.5, 1.3);
finL.rotation.z = 1.18; finL.rotation.y = 0.28;
whaleGroup.add(finL);
const finR = new THREE.Mesh(finGeo, whaleBodyMat);
finR.position.set(2.9, -0.5, 1.3);
finR.rotation.z = -1.18; finR.rotation.y = -0.28;
whaleGroup.add(finR);

// Articulated tail pivot for smooth undulating swimming
const whaleTailPivot = new THREE.Group();
whaleTailPivot.position.set(0, 0, -5.8);
const tailStem = new THREE.Mesh(new THREE.ConeGeometry(1.25, 4.4, 8), whaleBodyMat);
tailStem.rotation.x = -Math.PI / 2;
tailStem.position.set(0, 0, -2.0);
whaleTailPivot.add(tailStem);
const flukeGeo = new THREE.ConeGeometry(1.3, 4.8, 6);
flukeGeo.scale(0.24, 1.0, 1.0);
const flukeL = new THREE.Mesh(flukeGeo, whaleWireMat);
flukeL.position.set(-1.9, 0, -4.1); flukeL.rotation.z = Math.PI / 2 + 0.18;
whaleTailPivot.add(flukeL);
const flukeR = new THREE.Mesh(flukeGeo, whaleWireMat);
flukeR.position.set(1.9, 0, -4.1); flukeR.rotation.z = -Math.PI / 2 - 0.18;
whaleTailPivot.add(flukeR);
whaleGroup.add(whaleTailPivot);

// Glowing spirit eyes on whale
const wEyeMat = new THREE.MeshBasicMaterial({ color: 0xfff5ff, blending: THREE.AdditiveBlending });
const wEyeL = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), wEyeMat);
wEyeL.position.set(-1.55, 0.25, 4.1); whaleGroup.add(wEyeL);
const wEyeR = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), wEyeMat);
wEyeR.position.set(1.55, 0.25, 4.1); whaleGroup.add(wEyeR);

whaleGroup.scale.setScalar(1.18);
scene.add(whaleGroup);

// Stardust wake behind the Spirit Whale
const whaleTrailCount = 70;
const whaleTrailPos = new Float32Array(whaleTrailCount * 3);
const whaleTrailData = [];
for (let i = 0; i < whaleTrailCount; i++) {
  whaleTrailPos[i * 3 + 1] = -20;
  whaleTrailData.push({ age: (i / whaleTrailCount) * 3.5, maxAge: 3.5, ox: (rand() - 0.5) * 3.6, oy: (rand() - 0.5) * 1.8 });
}
const whaleTrailGeo = new THREE.BufferGeometry();
whaleTrailGeo.setAttribute('position', new THREE.BufferAttribute(whaleTrailPos, 3));
const whaleTrailPts = new THREE.Points(whaleTrailGeo, new THREE.PointsMaterial({
  size: 0.42, color: 0x9effef, transparent: true, opacity: 0.65, blending: THREE.AdditiveBlending, depthWrite: false
}));
scene.add(whaleTrailPts);
let whaleAngle = 0.25;

// --- 3) Self-Assembling Ascending Light Stairway + Sky Platform ---
const SKY_STAIR_Z_START = -33.0;
const SKY_STAIR_Z_END = -54.0;
const SKY_STAIR_TOP_Y = 12.6;
const SKY_STEP_COUNT = 28;
const skyStairSteps = [];
const skyStepMat = new THREE.MeshBasicMaterial({ color: 0x7efbe8, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false });
const skyStepEdgeMat = new THREE.MeshBasicMaterial({ color: 0xffa8da, transparent: true, opacity: 0.0, wireframe: true, blending: THREE.AdditiveBlending, depthWrite: false });
for (let i = 0; i < SKY_STEP_COUNT; i++) {
  const t = i / (SKY_STEP_COUNT - 1);
  const sz = THREE.MathUtils.lerp(SKY_STAIR_Z_START, SKY_STAIR_Z_END, t);
  const sy = t * SKY_STAIR_TOP_Y;
  const g = new THREE.Group();
  const mat1 = skyStepMat.clone();
  const mat2 = skyStepEdgeMat.clone();
  const slab = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.16, 0.72), mat1);
  const wire = new THREE.Mesh(new THREE.BoxGeometry(3.48, 0.19, 0.76), mat2);
  g.add(slab); g.add(wire);
  // Subtle vertical aura pillar under every 4th step
  if (i % 4 === 0) {
    const pil = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.22, 1.8, 6), mat1);
    pil.position.y = -0.95;
    g.add(pil);
  }
  g.position.set(0, sy - 1.5, sz);
  g.visible = false;
  scene.add(g);
  skyStairSteps.push({ group: g, baseY: sy, z: sz, t, mat1, mat2, p: 0 });
}

// Sky Platform at the top of the ascending stairway
const skyPlatformGroup = new THREE.Group();
skyPlatformGroup.position.set(0, SKY_STAIR_TOP_Y, -57.2);
const spMat = new THREE.MeshBasicMaterial({ color: 0x3b285c, transparent: true, opacity: 0.85 });
const spDisk = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 3.8, 0.42, 20), spMat);
spDisk.position.y = -0.22;
skyPlatformGroup.add(spDisk);
const spRing = new THREE.Mesh(new THREE.TorusGeometry(4.6, 0.08, 8, 40), new THREE.MeshBasicMaterial({ color: 0x6efbe8, transparent: true, opacity: 0.78, blending: THREE.AdditiveBlending }));
spRing.rotation.x = Math.PI / 2;
skyPlatformGroup.add(spRing);

// Return glow ring on Sky Platform to teleport gently back to the garden pond
const returnRingMesh = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.06, 8, 28), new THREE.MeshBasicMaterial({ color: 0xff9ed6, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending }));
returnRingMesh.rotation.x = Math.PI / 2;
returnRingMesh.position.set(3.0, 0.08, 0.0);
skyPlatformGroup.add(returnRingMesh);
const returnOrb = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), new THREE.MeshBasicMaterial({ color: 0xffcbe8, transparent: true, opacity: 0.88, blending: THREE.AdditiveBlending }));
returnOrb.position.set(3.0, 1.15, 0.0);
skyPlatformGroup.add(returnOrb);
scene.add(skyPlatformGroup);

// --- 4) Standing Dimension Door / Sky Mirror Portal ---
const PORTAL_POS = new THREE.Vector3(23.5, 0, -10.5);
const portalGroup = new THREE.Group();
portalGroup.position.copy(PORTAL_POS);
portalGroup.rotation.y = -Math.PI * 0.32;

const portalFrameMat = new THREE.MeshStandardMaterial({ color: 0x1b1128, roughness: 0.35, metalness: 0.65 });
const portalGlowMat = new THREE.MeshBasicMaterial({ color: 0x64f7e4, transparent: true, opacity: 0.88, blending: THREE.AdditiveBlending });
const pBase = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.35, 0.22, 16), portalFrameMat);
pBase.position.y = 0.11; portalGroup.add(pBase);
const pPillarL = new THREE.Mesh(new THREE.BoxGeometry(0.32, 4.3, 0.32), portalFrameMat);
pPillarL.position.set(-1.35, 2.25, 0); portalGroup.add(pPillarL);
const pPillarR = new THREE.Mesh(new THREE.BoxGeometry(0.32, 4.3, 0.32), portalFrameMat);
pPillarR.position.set(1.35, 2.25, 0); portalGroup.add(pPillarR);
const pTop = new THREE.Mesh(new THREE.BoxGeometry(3.45, 0.34, 0.44), portalFrameMat);
pTop.position.set(0, 4.45, 0); portalGroup.add(pTop);
const pTrim = new THREE.Mesh(new THREE.BoxGeometry(3.65, 0.08, 0.48), portalGlowMat);
pTrim.position.set(0, 4.66, 0); portalGroup.add(pTrim);

const portalUniforms = { uTime: { value: 0 } };
const portalSurfaceMat = new THREE.ShaderMaterial({
  transparent: true,
  side: THREE.DoubleSide,
  uniforms: portalUniforms,
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform float uTime;
    varying vec2 vUv;
    void main() {
      vec2 p = vUv * 2.0 - 1.0;
      float r = length(p);
      float a = atan(p.y, p.x);
      float swirl = sin(a * 4.0 + r * 9.0 - uTime * 2.6) * 0.5 + 0.5;
      float swirl2 = sin(a * 6.0 - r * 12.0 + uTime * 1.9) * 0.5 + 0.5;
      float core = exp(-r * 2.6);
      vec3 c1 = vec3(0.11, 0.05, 0.24);
      vec3 c2 = vec3(0.32, 0.96, 0.88);
      vec3 c3 = vec3(1.0, 0.48, 0.82);
      vec3 col = mix(c1, c2, swirl * 0.65);
      col = mix(col, c3, swirl2 * 0.55 + core * 0.4);
      float edge = smoothstep(1.02, 0.82, max(abs(p.x), abs(p.y)));
      float twinkle = pow(sin(p.x * 24.0 + uTime * 3.0) * sin(p.y * 24.0 - uTime * 2.2) * 0.5 + 0.5, 6.0) * 0.7;
      gl_FragColor = vec4(col + vec3(twinkle), edge * 0.92);
    }
  `
});
const portalMirror = new THREE.Mesh(new THREE.PlaneGeometry(2.42, 4.12), portalSurfaceMat);
portalMirror.position.set(0, 2.26, 0);
portalGroup.add(portalMirror);
const portalLight = new THREE.PointLight(0x70f5e8, 2.1, 11);
portalLight.position.set(0, 2.2, 0.8);
portalGroup.add(portalLight);
scene.add(portalGroup);

// --- 5) Rare Reverse-Gravity / Time-Freeze State ---

// ============================================================================
// VERSI 20: Aurora Ribbons, Rolling Cloud Sea, Blooming Lotus, Sky Star Ring
// ============================================================================
// 1) Audio-Reactive Aurora Borealis Ribbons behind the crimson eyes
const auroraUniforms = { uTime: { value: 0 }, uBeat: { value: 0 } };
const auroraMat = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  side: THREE.DoubleSide,
  blending: THREE.AdditiveBlending,
  uniforms: auroraUniforms,
  vertexShader: `
    uniform float uTime;
    varying vec2 vUv;
    void main() {
      vUv = uv;
      vec3 pos = position;
      pos.z += sin(pos.x * 0.065 + uTime * 0.38) * 3.8;
      pos.y += cos(pos.x * 0.05 - uTime * 0.26) * 1.4;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
    }
  `,
  fragmentShader: `
    uniform float uTime;
    uniform float uBeat;
    varying vec2 vUv;
    void main() {
      float wave = sin(vUv.x * 16.0 + uTime * 0.65) * 0.5 + 0.5;
      float band = sin(vUv.x * 28.0 - uTime * 0.45) * 0.5 + 0.5;
      float vFade = smoothstep(0.0, 0.36, vUv.y) * smoothstep(1.0, 0.32, vUv.y);
      float hFade = smoothstep(0.0, 0.16, vUv.x) * smoothstep(1.0, 0.84, vUv.x);
      vec3 c1 = vec3(0.24, 0.96, 0.88);
      vec3 c2 = vec3(0.68, 0.36, 0.96);
      vec3 c3 = vec3(1.0, 0.44, 0.78);
      vec3 col = mix(c1, c2, wave);
      col = mix(col, c3, band * 0.45 + vUv.y * 0.25);
      float alpha = vFade * hFade * (0.09 + wave * 0.08 + uBeat * 0.09);
      gl_FragColor = vec4(col, alpha);
    }
  `
});
const aurora1 = new THREE.Mesh(new THREE.PlaneGeometry(118, 17, 48, 4), auroraMat);
aurora1.position.set(0, 29.5, -62);
scene.add(aurora1);
const aurora2 = new THREE.Mesh(new THREE.PlaneGeometry(98, 13, 40, 4), auroraMat);
aurora2.position.set(-14, 26.5, -68);
aurora2.rotation.y = 0.22;
scene.add(aurora2);

// 2) Rolling Cloud / Mist Sea at mountain base
const cloudSeaPuffs = [];
for (let i = 0; i < 34; i++) {
  const ang = (i / 34) * Math.PI * 2;
  const rad = 45 + (i % 3) * 6.5 + rand() * 3.0;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({
    map: islandBlossomTex,
    color: i % 2 === 0 ? 0xa694d8 : 0x7ab8c8,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    opacity: 0.13 + rand() * 0.08
  }));
  const sx = 18 + rand() * 11;
  const sy = 4.6 + rand() * 2.2;
  sp.scale.set(sx, sy, 1);
  sp.position.set(Math.cos(ang) * rad, 2.2 + rand() * 2.4, Math.sin(ang) * rad);
  scene.add(sp);
  cloudSeaPuffs.push({ sp, ang, rad, speed: (0.012 + rand() * 0.012) * (i % 2 === 0 ? 1 : -1), baseY: sp.position.y, ph: rand() * Math.PI * 2 });
}

// 3) 9 Blooming Glowing Lotus Flowers on the pond under the arched bridge
const lotusFlowers = [];
const lotusLeafMat = new THREE.MeshStandardMaterial({ color: 0x164234, roughness: 0.78 });
const lotusPetalMat = new THREE.MeshBasicMaterial({ color: 0xffa6d6, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
const lotusCoreMat = new THREE.MeshBasicMaterial({ color: 0xfff1a8, blending: THREE.AdditiveBlending });
const lotusSpots = [
  [-5.2, -13.0], [-7.8, -16.5], [-4.4, -20.2], [-9.2, -19.2],
  [ 5.2, -13.2], [ 7.5, -17.0], [ 4.6, -20.8], [ 9.4, -18.5], [-6.4, -22.2]
];
lotusSpots.forEach(([lx, lz], idx) => {
  const lg = new THREE.Group();
  lg.position.set(lx, 0.045, lz);
  const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.02, 12), lotusLeafMat);
  lg.add(pad);
  const petals = [];
  for (let pIdx = 0; pIdx < 6; pIdx++) {
    const a = (pIdx / 6) * Math.PI * 2;
    const piv = new THREE.Group();
    piv.rotation.y = a;
    const pet = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.36, 4), lotusPetalMat);
    pet.position.set(0, 0.16, 0.12);
    pet.scale.set(0.9, 1.0, 0.35);
    piv.add(pet);
    lg.add(piv);
    petals.push(piv);
  }
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), lotusCoreMat);
  core.position.y = 0.08; lg.add(core);
  scene.add(lg);
  lotusFlowers.push({ group: lg, petals, x: lx, z: lz, bloom: 0.25, phase: idx * 0.9 });
});

// 4) Orbiting Golden Starlight Ring around Sky Platform
const skyStarCount = 96;
const skyStarPos = new Float32Array(skyStarCount * 3);
const skyStarMeta = [];
for (let i = 0; i < skyStarCount; i++) {
  const a = (i / skyStarCount) * Math.PI * 2;
  const r = 4.9 + rand() * 2.8;
  const y = 12.6 + (rand() - 0.3) * 3.8;
  skyStarPos[i * 3] = Math.cos(a) * r;
  skyStarPos[i * 3 + 1] = y;
  skyStarPos[i * 3 + 2] = -57.2 + Math.sin(a) * r;
  skyStarMeta.push({ a, r, y, sp: 0.28 + rand() * 0.24, ph: rand() * Math.PI * 2 });
}
const skyStarGeo = new THREE.BufferGeometry();
skyStarGeo.setAttribute('position', new THREE.BufferAttribute(skyStarPos, 3));
const skyStarPts = new THREE.Points(skyStarGeo, new THREE.PointsMaterial({
  size: 0.24, color: 0xffe2a8, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false
}));
scene.add(skyStarPts);


// ============================================================================
// VERSI 22: Mythical Sky Creatures (Dragon, Phoenix, Jellyfish, Cranes)
// ============================================================================
// 1) Celestial Eastern Spirit Dragon (Naga Langit Timur) - 18 undulating segments!
const dragonSegCount = 18;
const dragonSegs = [];
const dragonScaleMat = new THREE.MeshBasicMaterial({ color: 0x4ef5e2, transparent: true, opacity: 0.62, blending: THREE.AdditiveBlending, depthWrite: false });
const dragonGoldMat = new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending });
const dragonManeMat = new THREE.MeshBasicMaterial({ color: 0xff7cc8, transparent: true, opacity: 0.68, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });

for (let i = 0; i < dragonSegCount; i++) {
  const t = i / (dragonSegCount - 1);
  const g = new THREE.Group();
  const r = i === 0 ? 0.92 : THREE.MathUtils.lerp(0.78, 0.18, t);
  const body = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), i % 3 === 0 ? dragonGoldMat : dragonScaleMat);
  body.scale.set(1.0, 0.88, 1.55);
  g.add(body);

  if (i === 0) {
    // Dragon crowned head, golden antlers, eyes & flowing whiskers
    const snout = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.85, 6), dragonScaleMat);
    snout.rotation.x = Math.PI / 2; snout.position.set(0, -0.05, 1.35); g.add(snout);
    const hL = new THREE.Mesh(new THREE.ConeGeometry(0.11, 1.9, 5), dragonGoldMat);
    hL.position.set(-0.55, 0.95, -0.4); hL.rotation.set(-0.55, 0, 0.42); g.add(hL);
    const hR = new THREE.Mesh(new THREE.ConeGeometry(0.11, 1.9, 5), dragonGoldMat);
    hR.position.set( 0.55, 0.95, -0.4); hR.rotation.set(-0.55, 0, -0.42); g.add(hR);
    const eMat = new THREE.MeshBasicMaterial({ color: 0xff2f55, blending: THREE.AdditiveBlending });
    const eL = new THREE.Mesh(new THREE.SphereGeometry(0.16, 6, 6), eMat); eL.position.set(-0.52, 0.25, 0.72); g.add(eL);
    const eR = new THREE.Mesh(new THREE.SphereGeometry(0.16, 6, 6), eMat); eR.position.set( 0.52, 0.25, 0.72); g.add(eR);
    // Flowing glowing whiskers
    const wGeo = new THREE.CylinderGeometry(0.025, 0.04, 2.8, 4);
    const wL = new THREE.Mesh(wGeo, dragonGoldMat); wL.position.set(-0.9, -0.15, 0.9); wL.rotation.z = 1.25; wL.rotation.y = 0.5; g.add(wL);
    const wR = new THREE.Mesh(wGeo, dragonGoldMat); wR.position.set( 0.9, -0.15, 0.9); wR.rotation.z = -1.25; wR.rotation.y = -0.5; g.add(wR);
  } else if (i < 15 && i % 2 === 1) {
    // Glowing dorsal fin ridge
    const fin = new THREE.Mesh(new THREE.ConeGeometry(0.28 * (1 - t * 0.5), 1.15 * (1 - t * 0.5), 4), dragonManeMat);
    fin.position.set(0, r + 0.35, 0); fin.rotation.x = -0.45; g.add(fin);
  } else if (i === dragonSegCount - 1) {
    // Radiant tail plume
    const plume = new THREE.Mesh(new THREE.ConeGeometry(0.55, 2.8, 6), dragonManeMat);
    plume.rotation.x = -Math.PI / 2; plume.position.set(0, 0, -1.2); g.add(plume);
  }
  scene.add(g);
  dragonSegs.push(g);
}
let dragonTime = 0.4;
function dragonPathPos(u) {
  const x = Math.sin(u) * 42.0 + Math.cos(u * 2.0) * 8.0;
  const y = 24.5 + Math.sin(u * 3.0) * 4.2;
  const z = -26.0 + Math.cos(u) * 26.0;
  return new THREE.Vector3(x, y, z);
}

// 2) Radiant Phoenix / Suzaku Spirit Bird soaring with sweeping wings
const phoenixGroup = new THREE.Group();
const phCoreMat = new THREE.MeshBasicMaterial({ color: 0xffb347, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending });
const phWingMat = new THREE.MeshBasicMaterial({ color: 0xff456e, transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
const phBody = new THREE.Mesh(new THREE.ConeGeometry(0.45, 2.8, 7), phCoreMat);
phBody.rotation.x = Math.PI / 2; phoenixGroup.add(phBody);
const phWingGeo = new THREE.ConeGeometry(1.15, 5.2, 4);
phWingGeo.scale(1.0, 1.0, 0.14);
const phWingL = new THREE.Mesh(phWingGeo, phWingMat); phWingL.position.set(-2.5, 0.1, 0); phWingL.rotation.z = Math.PI / 2;
const phWingR = new THREE.Mesh(phWingGeo, phWingMat); phWingR.position.set( 2.5, 0.1, 0); phWingR.rotation.z = -Math.PI / 2;
const phWingLPiv = new THREE.Group(); phWingLPiv.add(phWingL); phoenixGroup.add(phWingLPiv);
const phWingRPiv = new THREE.Group(); phWingRPiv.add(phWingR); phoenixGroup.add(phWingRPiv);
const phTailRibbons = [];
for (let k = -1; k <= 1; k++) {
  const rb = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 5.8), phWingMat);
  rb.rotation.x = Math.PI / 2;
  rb.position.set(k * 0.42, -0.1, -3.9);
  phoenixGroup.add(rb);
  phTailRibbons.push(rb);
}
phoenixGroup.scale.setScalar(1.22);
scene.add(phoenixGroup);
let phoenixAngle = 1.9;

// 3) 6 Bioluminescent Sky Jellyfish drifting softly near floating islands & outer horizon
const skyJellyfish = [];
const jfPositions = [
  [-28, 12.5, -24], [-18, 14.2, -38], [22, 13.8, -32],
  [30, 11.8, -14], [-34, 15.0, -8], [8, 16.5, -48]
];
jfPositions.forEach(([jx, jy, jz], idx) => {
  const jg = new THREE.Group();
  const domeMat = new THREE.MeshBasicMaterial({
    color: idx % 2 === 0 ? 0x70f8eb : 0xda9cff,
    transparent: true, opacity: 0.48, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1.15, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.6), domeMat);
  jg.add(dome);
  const inner = new THREE.Mesh(new THREE.SphereGeometry(0.42, 8, 8), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending }));
  inner.position.y = 0.25; jg.add(inner);
  const tents = [];
  for (let t = 0; t < 5; t++) {
    const a = (t / 5) * Math.PI * 2;
    const tn = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.015, 3.2, 4), domeMat);
    tn.position.set(Math.cos(a) * 0.55, -1.6, Math.sin(a) * 0.55);
    jg.add(tn); tents.push(tn);
  }
  jg.position.set(jx, jy, jz);
  scene.add(jg);
  skyJellyfish.push({ group: jg, baseY: jy, bx: jx, bz: jz, tents, ph: idx * 1.15 });
});

// 4) 7 Spirit Origami Cranes gliding in a serene V-formation high over the hero tree
const spiritCranes = [];
const craneMat = new THREE.MeshBasicMaterial({ color: 0xffeaf6, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
for (let i = 0; i < 7; i++) {
  const cg = new THREE.Group();
  const cBody = new THREE.Mesh(new THREE.ConeGeometry(0.18, 1.1, 4), craneMat);
  cBody.rotation.x = Math.PI / 2; cg.add(cBody);
  const wL = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 0.42), craneMat);
  wL.rotation.x = Math.PI / 2; wL.position.set(-0.55, 0, 0);
  const wR = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 0.42), craneMat);
  wR.rotation.x = Math.PI / 2; wR.position.set( 0.55, 0, 0);
  const pL = new THREE.Group(); pL.add(wL);
  const pR = new THREE.Group(); pR.add(wR);
  cg.add(pL, pR);
  scene.add(cg);
  const side = i === 0 ? 0 : (i % 2 === 1 ? -1 : 1);
  const rank = Math.ceil(i / 2);
  spiritCranes.push({ group: cg, pL, pR, offX: side * rank * 1.85, offZ: -rank * 1.65, ph: i * 0.7 });
}
let craneAngle = 0.0;

let revGravTimer = 28.0; // first surreal moment appears ~28s after entering!
let revGravActive = false;
let revGravElapsed = 0.0;
const REV_GRAV_DURATION = 7.6;
let currentGravFactor = 1.0;

let entered = false, timeline = 0.0;
const TOTAL_DURATION = 19.0;
enterBtn.addEventListener('click', () => {
  entered = true; timeline = 0.0; startBGM(); syncVideoPool();
  entryOverlay.classList.add('hidden');
  if (isTouchDevice && joyEl) { joyEl.classList.remove('hidden'); joyEl.classList.add('show'); }
});

// ============================================================================
// Main Loop
// ============================================================================
let animTime = 0;
const clock = new THREE.Clock();
const colCyan = new THREE.Color(0x36f2c8), colPink = new THREE.Color(0xff99cc);

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  animTime += dt;

  if (!isMuted && Math.abs(bgmAudio.volume - bgmTargetVolume) > 0.005) {
    bgmAudio.volume += (bgmTargetVolume - bgmAudio.volume) * Math.min(1, dt * 4.5);
  }
  const beat = getBeatLevel();

  // First-person movement
  if (entered && lightbox.classList.contains('hidden')) {
    const speed = (keys['ShiftLeft'] || keys['ShiftRight']) ? 4.1 : 2.35;
    const forward = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
    const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    const wish = new THREE.Vector3();
    if (keys['KeyW'] || keys['ArrowUp']) wish.add(forward);
    if (keys['KeyS'] || keys['ArrowDown']) wish.sub(forward);
    if (keys['KeyD'] || keys['ArrowRight']) wish.add(right);
    if (keys['KeyA'] || keys['ArrowLeft']) wish.sub(right);
    if (Math.abs(joyVec.y) > 0.08) wish.addScaledVector(forward, -joyVec.y);
    if (Math.abs(joyVec.x) > 0.08) wish.addScaledVector(right, joyVec.x);
    if (wish.lengthSq() > 0) wish.normalize().multiplyScalar(speed);
    velocity.lerp(wish, Math.min(1, dt * 5.2));
    playerPos.addScaledVector(velocity, dt);
    const onSkyStair = Math.abs(playerPos.x) < 2.1 && playerPos.z <= SKY_STAIR_Z_START + 0.5 && playerPos.z >= SKY_STAIR_Z_END - 0.5;
    const onSkyPlatform = Math.hypot(playerPos.x, playerPos.z - (-57.2)) < 4.35;
    const dist = Math.hypot(playerPos.x, playerPos.z);
    if (!onSkyStair && !onSkyPlatform) {
      if (dist > 44) { playerPos.x = (playerPos.x / dist) * 44; playerPos.z = (playerPos.z / dist) * 44; }
      else if (dist < 1.9) { const k = 1.9 / (dist || 0.001); playerPos.x *= k; playerPos.z *= k; }
    }
    const moveMag = Math.hypot(velocity.x, velocity.z);
    let groundY = 0;
    // Smoothly climb onto the arched wooden bridge (x in [-2.1..2.1], z in [-24.5..-10.5])
    if (Math.abs(playerPos.x) < 2.1 && playerPos.z <= -10.5 && playerPos.z >= -24.5) {
      const bt = clamp01((-playerPos.z - 10.5) / 14.0);
      groundY = Math.sin(bt * Math.PI) * 1.65;
    } else if (onSkyStair) {
      const st = clamp01((SKY_STAIR_Z_START - playerPos.z) / (SKY_STAIR_Z_START - SKY_STAIR_Z_END));
      groundY = st * SKY_STAIR_TOP_Y;
    } else if (onSkyPlatform) {
      groundY = SKY_STAIR_TOP_Y;
    }
    playerPos.y = THREE.MathUtils.lerp(playerPos.y, PLAYER_EYE_H + groundY, Math.min(1, dt * 8));
    camera.position.set(playerPos.x, playerPos.y + (moveMag > 0.18 ? Math.sin(animTime * 6.2) * 0.022 * clamp01(moveMag / 2.35) : 0), playerPos.z);
    camera.rotation.set(pitch, yaw, 0);
  } else if (!entered) {
    camera.position.set(Math.sin(animTime * 0.14) * 1.4, 2.4, 12.2);
    camera.lookAt(0, 3.3, 0);
  }

  if (entered && timeline < 1.0) timeline = Math.min(1.0, timeline + dt / TOTAL_DURATION);
  const p = entered ? timeline : 0.88;

  // Gentle, unhurried memory drops — never crowded!
  if (entered && p > 0.68) {
    dropTimer -= dt;
    const activeInAir = fallingMemories.reduce((acc, m) => acc + (m.landed ? 0 : 1), 0);
    if (dropTimer <= 0 && activeInAir < 2) {
      spawnFallingMemory();
      dropTimer = 8.5 + rand() * 4.5;
    }
  }

  // Shadow figures gradually materialize out of mist once sakura blossoms have formed!
  for (const sf of shadowFigures) {
    const targetAlpha = entered ? smootherstep(sf.appearStart, sf.appearStart + 0.18, p) : 0;
    sf.alpha += (targetAlpha - sf.alpha) * Math.min(1, dt * 2.6);
    if (sf.alpha < 0.008) {
      sf.group.visible = false;
      continue;
    }
    sf.group.visible = true;
    sf.angle += sf.speed * dt;
    const x = Math.cos(sf.angle) * sf.radius;
    const z = Math.sin(sf.angle) * sf.radius;
    // Gently rises slightly as it materializes
    sf.group.position.set(x, (1 - sf.alpha) * -0.45 + Math.sin(animTime * 1.45 + sf.phase) * 0.07, z);
    const tangentDir = sf.speed > 0 ? 1 : -1;
    const bodyYaw = Math.atan2(-Math.sin(sf.angle) * tangentDir, Math.cos(sf.angle) * tangentDir);
    sf.group.rotation.y = bodyYaw;

    // Proximity reaction: reveal blazing crimson eyes, glowing smiling face & swirling mystic aura!
    const distToPlayer = Math.hypot(playerPos.x - x, playerPos.z - z);
    const targetReveal = entered ? smoothstep(8.2, 4.4, distToPlayer) : 0;
    sf.reveal += (targetReveal - sf.reveal) * Math.min(1, dt * 3.0);

    sf.whisperCooldown -= dt;
    if (entered && sf.reveal > 0.48 && sf.whisperCooldown <= 0) {
      playFurinChime(329.63); // deep eerie E4 whisper tone
      sf.whisperCooldown = 14.0;
    }

    sf.cloakMat.opacity = sf.alpha;
    sf.robeMat.opacity = sf.alpha * 0.96;
    sf.eyeMat.color.copy(sf.baseEyeColor).lerp(sf.crimsonColor, sf.reveal);
    sf.eyeMat.opacity = sf.alpha * THREE.MathUtils.lerp(0.88, 1.0, sf.reveal);
    const eyeScale = THREE.MathUtils.lerp(1.0, 1.55, sf.reveal) * (1.0 + Math.sin(animTime * 4.2 + sf.phase) * 0.08 * sf.reveal);
    sf.eyeL.scale.setScalar(eyeScale);
    sf.eyeR.scale.setScalar(eyeScale);

    // Smoothly fade in haunting glowing crimson smile & eyes inside hood
    sf.smileMat.opacity = sf.alpha * sf.reveal * (0.86 + Math.sin(animTime * 3.2 + sf.phase) * 0.14);
    sf.auraMat.color.copy(sf.baseEyeColor).lerp(sf.crimsonColor, sf.reveal * 0.85);
    sf.auraMat.opacity = sf.alpha * THREE.MathUtils.lerp(0.24, 0.56, sf.reveal);
    sf.crimsonAuraMat.opacity = sf.alpha * sf.reveal * 0.78;
    sf.outerRuneRing.rotation.z = -animTime * (0.8 + sf.reveal * 1.6);
    sf.outerRuneRing.scale.setScalar(1.0 + sf.reveal * 0.35 + Math.sin(animTime * 2.5 + sf.phase) * 0.06);
    sf.entityGlow.intensity = sf.alpha * sf.reveal * 2.4;

    // Head subtly turns to watch the player as they approach
    const angToPlayer = Math.atan2(playerPos.x - x, playerPos.z - z);
    let relYaw = angToPlayer - bodyYaw;
    while (relYaw > Math.PI) relYaw -= Math.PI * 2;
    while (relYaw < -Math.PI) relYaw += Math.PI * 2;
    relYaw = Math.max(-0.85, Math.min(0.85, relYaw));
    sf.headPivot.rotation.y = THREE.MathUtils.lerp(sf.headPivot.rotation.y, relYaw * sf.reveal, dt * 3.5);
    sf.headPivot.rotation.x = THREE.MathUtils.lerp(sf.headPivot.rotation.x, -0.06 * sf.reveal, dt * 3.0);

    // Rising mystical crimson embers around the shadow figure
    sf.emMat.opacity = sf.alpha * (0.14 + sf.reveal * 0.76);
    const eAttr = sf.emGeo.getAttribute('position');
    for (let i = 0; i < sf.emData.length; i++) {
      const ed = sf.emData[i];
      ed.a += dt * (0.55 + sf.reveal * 1.45);
      ed.y += dt * ed.sp * (0.55 + sf.reveal * 1.3);
      if (ed.y > 2.55) ed.y = 0.08;
      eAttr.setXYZ(i, Math.cos(ed.a) * (ed.r + sf.reveal * 0.16), ed.y, Math.sin(ed.a) * (ed.r + sf.reveal * 0.16));
    }
    eAttr.needsUpdate = true;

    sf.card.contentMat.opacity = sf.alpha;
    sf.card.frameMat.opacity = sf.alpha * 0.72;

    sf.swapTimer -= dt;
    if (sf.swapTimer <= 0 && sf.alpha > 0.85) {
      sf.swapTimer = 22 + rand() * 10;
      sf.group.remove(sf.card.group);
      disposeCard(sf.card);
      sf.card = buildMediaCard(nextMediaDescriptor(), 0.72);
      sf.card.group.position.set(0, 1.52, 0.92);
      sf.group.add(sf.card.group);
    }
    sf.card.group.position.y = 1.52 + Math.sin(animTime * 1.9 + sf.phase) * 0.05;
  }

  // Ultra-smooth velocity-damped falling & landing memories
  for (const fm of fallingMemories) {
    const g = fm.card.group;
    fm.fadeIn = Math.min(1, fm.fadeIn + dt * 0.95);
    const fadeEase = smoothstep(0, 1, fm.fadeIn);
    fm.card.contentMat.opacity = fadeEase;
    fm.card.frameMat.opacity = fadeEase * 0.72;
    g.scale.setScalar(THREE.MathUtils.lerp(0.86, 1.0, fadeEase));

    if (!fm.landed) {
      const rem = Math.max(0, g.position.y - fm.targetY);
      const totalSpan = Math.max(0.5, fm.startY - fm.targetY);
      const heightRatio = clamp01(rem / totalSpan);
      // Graceful air resistance slows card smoothly right before touching ground / settling
      const easedSpeed = Math.max(0.16, fm.vy * (0.28 + 0.92 * smoothstep(0.0, 0.65, heightRatio)));
      g.position.y -= easedSpeed * dt;

      // Smooth damped horizontal leaf sway fading down to zero as it lands
      const swayAmp = 0.58 * smoothstep(0.0, 0.35, heightRatio);
      g.position.x = THREE.MathUtils.lerp(g.position.x, fm.baseX + Math.sin(animTime * 1.15 + fm.phase) * swayAmp, dt * 1.8);
      g.position.z = THREE.MathUtils.lerp(g.position.z, fm.baseZ + Math.cos(animTime * 0.92 + fm.phase) * swayAmp * 0.65, dt * 1.8);

      if (fm.mode === 'ground') {
        const tiltProgress = 1 - smoothstep(0.0, 0.55, heightRatio);
        g.rotation.x = THREE.MathUtils.lerp(g.rotation.x, -Math.PI / 2 + fm.groundTilt, dt * (1.2 + tiltProgress * 2.5));
        g.rotation.y = THREE.MathUtils.lerp(g.rotation.y, fm.groundYaw, dt * 1.6);
        g.rotation.z = THREE.MathUtils.lerp(g.rotation.z, Math.sin(animTime * 1.3 + fm.phase) * 0.14 * heightRatio, dt * 3.0);
      } else {
        g.rotation.order = 'YXZ';
        const yawToCam = Math.atan2(camera.position.x - g.position.x, camera.position.z - g.position.z);
        g.rotation.set(0, yawToCam, Math.sin(animTime * 1.25 + fm.phase) * 0.11 * (0.35 + heightRatio));
      }

      if (g.position.y <= fm.targetY + 0.015) {
        g.position.y = fm.targetY;
        fm.landed = true;
      }
    } else if (fm.mode === 'ground') {
      // Settle smoothly into exact resting orientation on the floor
      g.rotation.x = THREE.MathUtils.lerp(g.rotation.x, -Math.PI / 2 + fm.groundTilt, dt * 3.2);
      g.rotation.y = THREE.MathUtils.lerp(g.rotation.y, fm.groundYaw, dt * 2.5);
      g.rotation.z = THREE.MathUtils.lerp(g.rotation.z, 0, dt * 3.2);
    } else {
      g.position.y = fm.targetY + Math.sin(animTime * 0.95 + fm.phase) * 0.08;
      g.rotation.order = 'YXZ';
      const yawToCam = Math.atan2(camera.position.x - g.position.x, camera.position.z - g.position.z);
      g.rotation.set(0, yawToCam, Math.sin(animTime * 0.8 + fm.phase) * 0.035);
    }
  }

  // Update sakura tree & environment
  const gust = Math.pow(Math.max(0, Math.sin(animTime * 0.42) * Math.sin(animTime * 0.19 + 1.1)), 3.0) * 0.85;
  const codeCurtainFade = (1 - smootherstep(0.14, 0.34, p)) * smoothstep(0.0, 0.04, p);
  const holoRingFade = 1 - smootherstep(0.32, 0.62, p) * 0.82;
  const woodProgress = smootherstep(0.30, 0.56, p);
  const wireOpacity = (1 - smootherstep(0.46, 0.64, p)) * 0.92;
  const rockOpacity = smootherstep(0.32, 0.50, p);
  const nodeGlobalFade = 1 - smootherstep(0.44, 0.66, p);
  const canopyGlowP = smootherstep(0.62, 0.88, p);
  const petalFade = smootherstep(0.80, 0.97, p);
  const groundPetalFade = smootherstep(0.84, 1.0, p);

  skyUniforms.uTime.value = animTime;
  holoRingUniforms.uTime.value = animTime; holoRingUniforms.uOpacity.value = holoRingFade + beat * 0.25;
  gridHelper.material.opacity = 0.04 + 0.38 * (1 - smootherstep(0.30, 0.58, p));
  codeCurtainUniforms.uTime.value = animTime; codeCurtainUniforms.uOpacity.value = codeCurtainFade; codeCylinder.visible = codeCurtainFade > 0.01;
  godRayUniforms.uTime.value = animTime; godRayUniforms.uOpacity.value = canopyGlowP * (0.52 + beat * 0.22); godRayCone.visible = canopyGlowP > 0.02;
  woodUniforms.uTime.value = animTime; woodUniforms.uMatProgress.value = woodProgress; woodUniforms.uCanopyTint.value = canopyGlowP;
  wireUniforms.uTime.value = animTime; wireUniforms.uOpacity.value = wireOpacity; wireUniforms.uMatProgress.value = woodProgress;
  nodeUniforms.uTime.value = animTime; nodeUniforms.uTimeline.value = p; nodeUniforms.uGlobalFade.value = nodeGlobalFade; nodePoints.visible = nodeGlobalFade > 0.01 && p > 0.08;
  rockMat.opacity = rockOpacity; mossMat.opacity = rockOpacity * 0.95;

  groundGlowUniforms.uTime.value = animTime; groundGlowUniforms.uColor.value.copy(colCyan).lerp(colPink, canopyGlowP);
  groundGlowUniforms.uIntensity.value = 0.85 * (1 - smootherstep(0.28, 0.52, p)) + 0.62 * canopyGlowP + beat * 0.45 + 0.14;
  baseLight.color.copy(colCyan).lerp(colPink, canopyGlowP); baseLight.intensity = 4.0 * (1 - smootherstep(0.28, 0.55, p)) + 1.4 * canopyGlowP + beat * 1.4;
  canopyLight.intensity = 3.0 * canopyGlowP + beat * 1.2;
  lanternLights.forEach((l) => { l.light.intensity = 1.25 + 0.22 * Math.sin(animTime * 3.8 + l.phase) + beat * 0.35; });

  for (let i = 0; i < branchSegments.length; i++) {
    const seg = branchSegments[i], grow = smootherstep(seg.startFrac, seg.endFrac, p);
    if (grow <= 0.001) { seg.wireMesh.visible = false; seg.woodMesh.visible = false; continue; }
    seg.geo.setDrawRange(0, Math.min(seg.totalIndices, Math.ceil(grow * seg.tubularSegments) * seg.radialSegments * 6));
    seg.wireMesh.visible = wireOpacity > 0.01; seg.woodMesh.visible = woodProgress > 0.01;
  }

  blossomUniforms.uTime.value = animTime; blossomUniforms.uTimeline.value = p; blossomUniforms.uGust.value = gust;

  const fAttr = flyGeo.getAttribute('position');
  for (let i = 0; i < flyCount; i++) {
    const d = flyData[i];
    fAttr.setXYZ(i, d.bx + Math.sin(animTime * d.sp + d.p) * 0.65, d.by + Math.cos(animTime * d.sp * 0.8 + d.p) * 0.35, d.bz + Math.sin(animTime * d.sp * 0.6 + d.p * 1.4) * 0.65);
  }
  fAttr.needsUpdate = true;

  petalMat.opacity = petalFade * 0.95; gpMat.opacity = groundPetalFade * 0.8;
  const ptAttr = petalGeo.getAttribute('position');
  const timeScale = Math.abs(currentGravFactor) < 0.15 ? 0.12 : 1.0;
  for (let i = 0; i < petalCount; i++) {
    const m = petalMeta[i];
    let x = ptAttr.getX(i) + (Math.sin(animTime * 1.15 + m.ph) * m.sw + m.dx * (0.35 + gust * 1.5)) * dt * timeScale;
    let y = ptAttr.getY(i) - m.vy * currentGravFactor * (1.0 - gust * 0.16) * dt;
    let z = ptAttr.getZ(i) + Math.cos(animTime * 0.92 + m.ph) * m.sw * 0.55 * dt * timeScale;
    if (y < 0.04) { const a = rand() * Math.PI * 2, r = 0.8 + rand() * 11; x = Math.cos(a) * r; y = 4.8 + rand() * 4.2; z = Math.sin(a) * r; }
    else if (y > 16.5 && currentGravFactor < 0) { const a = rand() * Math.PI * 2, r = 1.0 + rand() * 12; x = Math.cos(a) * r; y = 0.18 + rand() * 1.2; z = Math.sin(a) * r; }
    ptAttr.setXYZ(i, x, y, z);
  }
  ptAttr.needsUpdate = true;

  // Update Giant Watching Sky Eyes (organic micro-saccades, reactive pupil, natural blink, parallax!)
  eyeUniforms.uTime.value = animTime;
  eyeUniforms.uBeat.value = THREE.MathUtils.lerp(eyeUniforms.uBeat.value, beat, Math.min(1, dt * 6.0));
  const saccX = Math.sin(animTime * 0.92) * 0.045 + Math.sin(animTime * 2.35) * 0.02;
  const saccY = Math.cos(animTime * 0.78) * 0.028;
  const lookTargetX = clamp01((playerPos.x + 18) / 36) * 2 - 1 + saccX;
  const lookTargetY = clamp01((playerPos.y - 0.5) / 14) * 2 - 1 + saccY;
  eyeUniforms.uLook.value.x = THREE.MathUtils.lerp(eyeUniforms.uLook.value.x, lookTargetX, dt * 1.6);
  eyeUniforms.uLook.value.y = THREE.MathUtils.lerp(eyeUniforms.uLook.value.y, -0.12 + lookTargetY * 0.38, dt * 1.6);

  // Pupil gently narrows when player walks closer to the Torii / Sky Stairway
  const distToEyes = Math.hypot(playerPos.x, playerPos.z - (-46));
  const targetPupil = THREE.MathUtils.lerp(0.085, 0.165, smoothstep(14, 58, distToEyes));
  eyeUniforms.uPupil.value = THREE.MathUtils.lerp(eyeUniforms.uPupil.value, targetPupil, dt * 2.2);

  // Gentle misty breathing opacity & subtle parallax turn facing player
  const eyeBreath = 0.78 + Math.sin(animTime * 0.32) * 0.12;
  eyeUniforms.uOpacity.value = THREE.MathUtils.lerp(eyeUniforms.uOpacity.value, eyeBreath, dt * 1.4);
  giantEyesGroup.rotation.y = THREE.MathUtils.lerp(giantEyesGroup.rotation.y, Math.atan2(playerPos.x * 0.38, 46) * 0.75, dt * 1.2);

  if (!isBlinking) {
    blinkTimer -= dt;
    if (blinkTimer <= 0) {
      isBlinking = true;
      blinkProgress = 0;
    }
  } else {
    blinkProgress += dt * (rand() < 0.03 ? 4.4 : 2.8);
    const bVal = Math.sin(Math.min(1, blinkProgress) * Math.PI);
    eyeUniforms.uBlink.value = Math.pow(bVal, 0.72);
    if (blinkProgress >= 1) {
      isBlinking = false;
      eyeUniforms.uBlink.value = 0;
      blinkTimer = rand() < 0.24 ? (0.35 + rand() * 0.22) : (4.0 + rand() * 4.2);
    }
  }

  // Update Sakura Spirit Fox delivering the letter
  const foxTargetAlpha = entered ? smootherstep(0.70, 0.88, p) : 0;
  foxAlpha += (foxTargetAlpha - foxAlpha) * Math.min(1, dt * 2.2);
  if (foxAlpha > 0.01) {
    foxGroup.visible = true;
    foxFurMat.opacity = foxAlpha;
    foxAccentMat.opacity = foxAlpha;
    foxEyeMat.opacity = foxAlpha;
    envMat.opacity = foxAlpha;
    sealMat.opacity = foxAlpha;
    foxGlowLight.intensity = foxAlpha * 1.15;

    let foxMoving = false;
    if (foxState === 'approach') {
      const fwd = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
      foxTarget.set(playerPos.x + fwd.x * 3.1, 0, playerPos.z + fwd.z * 3.1);
      const dx = foxTarget.x - foxGroup.position.x;
      const dz = foxTarget.z - foxGroup.position.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.45) {
        foxMoving = true;
        const step = Math.min(d, dt * 1.55);
        foxGroup.position.x += (dx / d) * step;
        foxGroup.position.z += (dz / d) * step;
        foxGroup.rotation.y = Math.atan2(dx, dz);
      } else {
        foxState = 'wait';
      }
    } else if (foxState === 'wait') {
      // Gently face the player and wait patiently with the letter
      const toPlayerYaw = Math.atan2(playerPos.x - foxGroup.position.x, playerPos.z - foxGroup.position.z);
      foxGroup.rotation.y = THREE.MathUtils.lerp(foxGroup.rotation.y, toPlayerYaw, dt * 2.5);
      foxHead.rotation.z = Math.sin(animTime * 1.5) * 0.09;
      if (Math.hypot(playerPos.x - foxGroup.position.x, playerPos.z - foxGroup.position.z) > 6.5) {
        foxState = 'approach';
      }
    } else if (foxState === 'roam') {
      foxMoving = true;
      foxRoamAngle += dt * 0.22;
      const rx = Math.cos(foxRoamAngle) * 6.2;
      const rz = Math.sin(foxRoamAngle) * 6.2;
      const dx = rx - foxGroup.position.x;
      const dz = rz - foxGroup.position.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.05) {
        foxGroup.position.x += (dx / d) * dt * 1.4;
        foxGroup.position.z += (dz / d) * dt * 1.4;
        foxGroup.rotation.y = Math.atan2(dx, dz);
      }
      foxRoamTimer -= dt;
      if (foxRoamTimer <= 0) foxState = 'approach';
    }

    // Leg trot & fluffy tail wag
    foxLegs.forEach((leg, idx) => {
      leg.rotation.x = foxMoving ? Math.sin(animTime * 8.5 + (idx % 2 === 0 ? 0 : Math.PI) + (idx >= 2 ? 0.5 : 0)) * 0.42 : 0;
    });
    foxTail.rotation.y = Math.sin(animTime * (foxMoving ? 5.5 : 3.2)) * 0.35;
    letterMesh.visible = foxState !== 'roam';
    letterMesh.position.y = -0.09 + Math.sin(animTime * 3.0) * 0.015;
  } else {
    foxGroup.visible = false;
  }

  // Update additional roaming spirit animals
  for (const a of roamingAnimals) {
    a.angle += a.speed * dt;
    const x = Math.cos(a.angle) * a.radius;
    const z = Math.sin(a.angle) * a.radius;
    const hop = a.kind === 'rabbit' ? Math.abs(Math.sin(animTime * 4.8 + a.phase)) * 0.28 : 0;
    a.group.position.set(x, hop, z);
    const dirSign = a.speed > 0 ? 1 : -1;
    a.group.rotation.y = Math.atan2(-Math.sin(a.angle) * dirSign, Math.cos(a.angle) * dirSign);
    if (a.legs.length === 4) {
      const freq = a.kind === 'deer' ? 4.2 : 7.8;
      a.legs.forEach((leg, idx) => {
        leg.rotation.x = Math.sin(animTime * freq + a.phase + (idx % 2 === 0 ? 0 : Math.PI) + (idx >= 2 ? 0.5 : 0)) * (a.kind === 'deer' ? 0.28 : 0.38);
      });
    }
    if (a.tail) a.tail.rotation.y = Math.sin(animTime * 4.6 + a.phase) * 0.3;
  }

  // Gently animate drifting mystical ground mist rings
  for (const mr of mistRings) {
    mr.mesh.material.opacity = mr.baseOp * (0.75 + 0.25 * Math.sin(animTime * 0.45 + mr.phase));
    mr.mesh.rotation.z = animTime * 0.018 * (mr.phase % 2 < 1 ? 1 : -1);
  }

  // Update 4 rare occasional bench vignettes — VANISH INTO DUST whenever player gets close!
  for (const bv of benchVignettes) {
    const distToPlayer = Math.hypot(playerPos.x - bv.x, playerPos.z - bv.z);
    let bodyAlpha = 0;
    let dustAlpha = 0;
    let sceneClock = 0;

    if (bv.state === 'idle') {
      bv.stateTimer -= dt;
      bv.dustProgress = 0;
      if (entered && p > 0.72 && bv.stateTimer <= 0 && distToPlayer > 7.2) {
        bv.state = 'fadeIn';
        bv.stateTimer = 0;
      }
    } else if (bv.state === 'fadeIn') {
      bv.stateTimer += dt;
      bodyAlpha = smoothstep(0.0, 3.2, bv.stateTimer);
      dustAlpha = (1 - bodyAlpha) * 0.42;
      if (distToPlayer < 6.2) {
        bv.state = 'dissolve';
        bv.stateTimer = 0;
        bv.dustProgress = 0;
        playDissolveChime(bv.chimeFreq);
      } else if (bv.stateTimer >= 3.2) {
        bv.state = 'active';
        bv.stateTimer = 0;
      }
    } else if (bv.state === 'active') {
      bv.stateTimer += dt;
      sceneClock = bv.stateTimer;
      bodyAlpha = 1.0;
      // Trigger poetic disappearance into flying dust as soon as player approaches!
      if (distToPlayer < 6.2 || bv.stateTimer >= 16.0) {
        bv.state = 'dissolve';
        bv.stateTimer = 0;
        bv.dustProgress = 0;
        if (distToPlayer < 6.2) playDissolveChime(bv.chimeFreq);
      }
    } else if (bv.state === 'dissolve') {
      bv.stateTimer += dt;
      bv.dustProgress = clamp01(bv.stateTimer / 4.4);
      bodyAlpha = 1 - smoothstep(0.0, 0.58, bv.dustProgress);
      dustAlpha = Math.sin(bv.dustProgress * Math.PI) * 1.0;
      if (bv.dustProgress >= 1.0) {
        bv.state = 'idle';
        bv.stateTimer = 22.0 + rand() * 14.0; // long quiet pause so every appearance feels rare & meaningful
        bv.dustProgress = 0;
      }
    }

    bv.matA.opacity = bodyAlpha * 0.92;
    bv.matB.opacity = bodyAlpha * 0.92;
    bv.dMat.opacity = dustAlpha;

    if (bv.type === 'romance') {
      bv.pA.group.position.x = -0.27;
      bv.pB.group.position.x = 0.27;
      bv.pA.group.rotation.z = -0.14 + Math.sin(animTime * 1.1) * 0.03;
      bv.pB.group.rotation.z = 0.08;
      bv.pA.head.rotation.z = -0.22;
      bv.pA.armR.rotation.z = 0.55;
    } else if (bv.type === 'argue') {
      const tense = Math.sin(animTime * 5.2);
      bv.pA.group.position.x = -0.52;
      bv.pB.group.position.x = 0.52;
      bv.pA.group.rotation.y = 0.5;
      bv.pB.group.rotation.y = -0.5;
      bv.pA.armR.rotation.x = -0.8 + tense * 0.65;
      bv.pB.armL.rotation.x = -0.8 - tense * 0.65;
      bv.pA.head.rotation.z = tense * 0.14;
      bv.pB.head.rotation.z = -tense * 0.14;
    } else if (bv.type === 'farewell') {
      const standP = smoothstep(3.0, 9.0, sceneClock);
      bv.pA.group.position.set(-0.52, 0.54 + standP * 0.36, standP * 0.48);
      bv.pA.armR.rotation.x = -0.9 * standP;
      bv.pB.group.position.set(0.45, 0.54, 0.04);
      bv.pB.head.rotation.y = -0.35;
      bv.matB.opacity = bodyAlpha * (1 - smoothstep(9.0, 14.5, sceneClock)) * 0.92;
    } else if (bv.type === 'reconcile') {
      const closeP = smoothstep(3.0, 10.0, sceneClock);
      bv.pA.group.position.x = THREE.MathUtils.lerp(-0.58, -0.26, closeP);
      bv.pB.group.position.x = THREE.MathUtils.lerp( 0.58,  0.26, closeP);
      bv.pA.group.rotation.y = THREE.MathUtils.lerp(-0.5, 0.32, closeP);
      bv.pB.group.rotation.y = THREE.MathUtils.lerp( 0.5, -0.32, closeP);
      bv.pA.armR.rotation.z = 0.45 * closeP;
      bv.pB.armL.rotation.z = -0.45 * closeP;
    }

    const posAttr = bv.dGeo.getAttribute('position');
    for (let i = 0; i < bv.dVel.length; i++) {
      const d = bv.dVel[i];
      if (bv.dustProgress > 0) {
        posAttr.setXYZ(
          i,
          d.bx + d.vx * bv.dustProgress * 4.8 + Math.sin(animTime * 1.4 + i) * 0.16 * bv.dustProgress,
          d.by + d.vy * bv.dustProgress * 5.8,
          d.bz + d.vz * bv.dustProgress * 4.8 + Math.cos(animTime * 1.2 + i) * 0.16 * bv.dustProgress
        );
      } else {
        posAttr.setXYZ(i, d.bx, d.by, d.bz);
      }
    }
    posAttr.needsUpdate = true;
  }

  // Update fluttering glowing butterflies
  for (const bf of butterflies) {
    bf.angle += bf.speed * dt;
    bf.group.position.set(
      Math.cos(bf.angle) * bf.radius + Math.sin(animTime * 0.9 + bf.phase) * 0.4,
      bf.height + Math.sin(animTime * 1.8 + bf.phase) * 0.45,
      Math.sin(bf.angle) * bf.radius + Math.cos(animTime * 0.8 + bf.phase) * 0.4
    );
    bf.group.rotation.y = -bf.angle;
    const flap = Math.sin(animTime * 14.0 + bf.phase) * 0.85;
    bf.wl.rotation.z = flap;
    bf.wr.rotation.z = -flap;
  }

  // Pond ripple gently pulsing
  pondRing.scale.setScalar(1.0 + 0.12 * Math.sin(animTime * 1.1));
  pondRing.material.opacity = 0.16 + 0.1 * Math.sin(animTime * 1.1);

  // Self-assembling arched wooden bridge: planks materialize one-by-one as you walk near!
  for (let i = 0; i < bridgePieces.length; i++) {
    const bp = bridgePieces[i];
    const dist = Math.hypot(playerPos.x, playerPos.z - bp.z);
    // Once player enters proximity (< 10.5m from plank), it smoothly assembles & stays solid nearby
    const targetP = entered ? smoothstep(11.5, 5.2, dist) : 0;
    bp.progress = Math.max(bp.progress, 0);
    // Gentle smooth lerp up & slower graceful dissolve if player walks far away
    const rate = targetP > bp.progress ? 2.4 : 0.45;
    bp.progress += (targetP - bp.progress) * Math.min(1, dt * rate);

    if (bp.progress < 0.01) {
      bp.group.visible = false;
      continue;
    }
    bp.group.visible = true;
    const e = smoothstep(0, 1, bp.progress);
    bp.group.position.y = bp.baseY - (1 - e) * 0.85;
    bp.woodM.opacity = e * 0.96;
    bp.railM.opacity = e * 0.96;
    bp.wireM.opacity = Math.sin(e * Math.PI) * 0.85;
    bp.group.children.forEach((ch) => {
      if (ch.userData && ch.userData.isLanternCap) ch.material.opacity = e * 0.95;
    });
  }

  // Self-assembling Giant Crimson Torii Gate as you cross the bridge!
  const toriiDist = Math.hypot(playerPos.x, playerPos.z - (-28.0));
  const toriiGlobalP = entered ? smoothstep(26.0, 11.0, toriiDist) : 0;
  shrineLight.intensity = toriiGlobalP * 2.8;
  for (const tp of toriiParts) {
    const localTarget = smoothstep(tp.order * 0.55, tp.order * 0.55 + 0.45, toriiGlobalP);
    tp.p += (localTarget - tp.p) * Math.min(1, dt * (localTarget > tp.p ? 2.2 : 0.4));
    if (tp.p < 0.01) { tp.mesh.visible = false; tp.wire.visible = false; continue; }
    tp.mesh.visible = true; tp.wire.visible = true;
    tp.mesh.position.y = tp.baseY - (1 - tp.p) * 1.4;
    tp.wire.position.y = tp.mesh.position.y;
    toriiMat.opacity = Math.max(toriiMat.opacity * 0.98, tp.p * 0.95);
    toriiDarkMat.opacity = Math.max(toriiDarkMat.opacity * 0.98, tp.p * 0.95);
    toriiWireMat.opacity = Math.sin(tp.p * Math.PI) * 0.8;
  }
  toriiMat.opacity = smoothstep(0.05, 0.7, toriiGlobalP) * 0.96;
  toriiDarkMat.opacity = smoothstep(0.25, 0.85, toriiGlobalP) * 0.96;

  // 2 Self-assembling East & West Garden Gazebos
  for (const gz of gazebos) {
    const d = Math.hypot(playerPos.x - gz.x, playerPos.z - gz.z);
    const target = entered ? smoothstep(18.5, 9.0, d) : 0;
    gz.p += (target - gz.p) * Math.min(1, dt * (target > gz.p ? 1.8 : 0.4));
    if (gz.p < 0.01) { gz.group.visible = false; continue; }
    gz.group.visible = true;
    gz.group.position.y = -(1 - gz.p) * 1.2;
    gz.gWood.opacity = gz.p * 0.94;
    gz.gRoof.opacity = gz.p * 0.94;
    gz.gGlow.intensity = gz.p * 1.8;
  }

  // Floating Toro Nagashi water lanterns
  for (const wl of waterLanterns) {
    let nx = wl.group.position.x + wl.speed * dt;
    if (nx > 14.5) nx = -14.5;
    wl.group.position.set(
      nx,
      0.06 + Math.sin(animTime * 1.4 + wl.phase) * 0.025,
      wl.bz + Math.sin(animTime * 0.7 + wl.phase) * 0.22
    );
    wl.group.rotation.y = Math.sin(animTime * 0.6 + wl.phase) * 0.2;
  }

  // Shrine Memory Altar beyond Torii Gate
  altarOrb.position.y = 1.9 + Math.sin(animTime * 1.5) * 0.16;
  altarOrb.rotation.y = animTime * 0.8;
  altarOrb.rotation.x = animTime * 0.4;
  for (const sh of altarShards) {
    const a = animTime * 1.1 + sh.phase;
    sh.mesh.position.set(Math.cos(a) * 1.15, 1.9 + Math.sin(a * 1.5) * 0.25, Math.sin(a) * 1.15);
    sh.mesh.rotation.y = a * 2;
  }

  // Glowing footstep ripples as player walks
  if (entered && Math.hypot(velocity.x, velocity.z) > 0.65) {
    stepCooldown -= dt;
    if (stepCooldown <= 0) {
      spawnFootstepRipple(playerPos.x, playerPos.y - PLAYER_EYE_H, playerPos.z);
      stepCooldown = 0.58;
    }
  }
  for (let i = stepRipples.length - 1; i >= 0; i--) {
    const sr = stepRipples[i];
    sr.age += dt;
    if (sr.age > 1.4) {
      scene.remove(sr.mesh);
      sr.mesh.geometry.dispose();
      sr.mesh.material.dispose();
      stepRipples.splice(i, 1);
      continue;
    }
    const k = sr.age / 1.4;
    sr.mesh.scale.setScalar(1 + k * 3.4);
    sr.mesh.material.opacity = (1 - k) * 0.52;
  }

  // Subtle ambient breeze/water layer swells softly when standing near pond/bridge
  if (ambientGain && audioCtx) {
    const nearPond = playerPos.z < -8 && playerPos.z > -26 ? 0.042 : 0.016;
    const targetG = isMuted ? 0 : nearPond;
    ambientGain.gain.setTargetAtTime(targetG, audioCtx.currentTime, 0.35);
  }

  // 1) Floating Sky Lanterns ascending gently
  for (const sl of skyLanterns) {
    sl.group.position.y += sl.speedY * dt;
    sl.group.position.x = sl.baseX + Math.sin(animTime * 0.5 + sl.phase) * sl.sway;
    sl.group.position.z = sl.baseZ + Math.cos(animTime * 0.4 + sl.phase) * sl.sway * 0.7;
    if (sl.group.position.y > 32) {
      sl.group.position.y = 0.8 + rand() * 2.5;
    }
  }

  // 2) Furin glass wind chimes swaying & singing gently
  for (const fc of furinChimes) {
    const d = Math.hypot(playerPos.x - fc.x, playerPos.z - fc.z);
    const windBoost = d < 6.5 ? 0.24 : 0.08;
    fc.group.rotation.z = Math.sin(animTime * 2.2 + fc.phase) * windBoost;
    fc.group.rotation.x = Math.cos(animTime * 1.6 + fc.phase) * windBoost * 0.5;
    fc.cooldown -= dt;
    if (entered && d < 7.2 && fc.cooldown <= 0) {
      playFurinChime(fc.freq);
      fc.cooldown = 4.5 + rand() * 5.0;
    }
  }

  // 3) Fairy mushroom rings: swirl upward when player steps inside!
  for (const fr of fairyRings) {
    const inside = Math.hypot(playerPos.x - fr.cx, playerPos.z - fr.cz) < 2.8;
    fr.boost += ((inside ? 1.0 : 0.0) - fr.boost) * Math.min(1, dt * 3.0);
    fr.glowFloor.material.opacity = 0.10 + fr.boost * 0.28;
    fr.vMat.opacity = 0.18 + fr.boost * 0.78;
    const pArr = fr.vGeo.getAttribute('position');
    for (let i = 0; i < fr.vData.length; i++) {
      const vd = fr.vData[i];
      vd.ang += dt * vd.sp * (0.45 + fr.boost * 2.2);
      vd.yy += dt * (0.28 + fr.boost * 1.45);
      if (vd.yy > 3.2) vd.yy = 0.1;
      pArr.setXYZ(i, Math.cos(vd.ang) * vd.rr, vd.yy, Math.sin(vd.ang) * vd.rr);
    }
    pArr.needsUpdate = true;
  }

  // 4) Spirit Koi Fish swimming smoothly under the bridge
  for (const kf of koiFish) {
    kf.phase += kf.speed * dt;
    const nx = Math.cos(kf.phase) * kf.rx;
    const nz = -17.5 + Math.sin(kf.phase * 2.0) * kf.rz * 0.55;
    const dx = -Math.sin(kf.phase) * kf.rx * kf.speed;
    const dz = Math.cos(kf.phase * 2.0) * 2.0 * kf.rz * 0.55 * kf.speed;
    kf.group.position.set(nx, 0.055, nz);
    kf.group.rotation.y = Math.atan2(dx, dz);
    kf.tail.rotation.y = Math.sin(animTime * 7.5 + kf.phase) * 0.42;
  }

  // 5) Rare Shooting Stars streaking across the twilight sky
  meteorTimer -= dt;
  if (meteorTimer <= 0) {
    spawnMeteor();
    if (rand() < 0.35) spawnMeteor();
    meteorTimer = 14.0 + rand() * 14.0;
  }
  for (let i = meteors.length - 1; i >= 0; i--) {
    const m = meteors[i];
    m.life += dt;
    m.line.position.x += m.vx * dt;
    m.line.position.y += m.vy * dt;
    m.mat.opacity = Math.sin(clamp01(m.life / m.maxLife) * Math.PI) * 0.95;
    if (m.life >= m.maxLife) {
      scene.remove(m.line);
      m.line.geometry.dispose();
      m.mat.dispose();
      meteors.splice(i, 1);
    }
  }


  // ========================================================================
  // VERSI 18 UPDATES: Islands, Spirit Whale, Sky Stairway, Portal, Rev-Grav
  // ========================================================================



  // --- VERSI 22: MYTHICAL SKY CREATURES ANIMATION ---
  dragonTime += dt * 0.14;
  for (let i = 0; i < dragonSegCount; i++) {
    const u = dragonTime - i * 0.048;
    const pos = dragonPathPos(u);
    const nextPos = dragonPathPos(u + 0.03);
    dragonSegs[i].position.copy(pos);
    dragonSegs[i].lookAt(nextPos);
  }

  phoenixAngle += dt * 0.21;
  const px = Math.cos(phoenixAngle) * 32.0;
  const pz = -14.0 + Math.sin(phoenixAngle) * 24.0;
  const py = 18.8 + Math.sin(animTime * 0.7) * 2.1;
  const pdx = -Math.sin(phoenixAngle) * 32.0;
  const pdz = Math.cos(phoenixAngle) * 24.0;
  phoenixGroup.position.set(px, py, pz);
  phoenixGroup.rotation.y = Math.atan2(pdx, pdz);
  const flap = Math.sin(animTime * 4.2) * 0.52;
  phWingLPiv.rotation.z = flap;
  phWingRPiv.rotation.z = -flap;
  phTailRibbons.forEach((rb, k) => {
    rb.rotation.z = Math.sin(animTime * 3.1 + k * 0.9) * 0.16;
  });

  for (const jf of skyJellyfish) {
    const pulse = Math.sin(animTime * 1.45 + jf.ph);
    jf.group.position.set(
      jf.bx + Math.sin(animTime * 0.25 + jf.ph) * 2.2,
      jf.baseY + pulse * 0.85,
      jf.bz + Math.cos(animTime * 0.2 + jf.ph) * 1.8
    );
    jf.group.scale.set(1 + pulse * 0.07, 1 - pulse * 0.06, 1 + pulse * 0.07);
    jf.tents.forEach((tn, idx) => {
      tn.rotation.z = Math.sin(animTime * 1.7 + jf.ph + idx) * 0.16;
    });
  }

  craneAngle += dt * 0.16;
  const fcx = Math.cos(craneAngle) * 22.0;
  const fcz = -4.0 + Math.sin(craneAngle) * 18.0;
  const fcdx = -Math.sin(craneAngle) * 22.0;
  const fcdz = Math.cos(craneAngle) * 18.0;
  const flockYaw = Math.atan2(fcdx, fcdz);
  for (const sc of spiritCranes) {
    const rx = sc.offX * Math.cos(flockYaw) + sc.offZ * Math.sin(flockYaw);
    const rz = -sc.offX * Math.sin(flockYaw) + sc.offZ * Math.cos(flockYaw);
    sc.group.position.set(fcx + rx, 13.8 + Math.sin(animTime * 1.1 + sc.ph) * 0.55, fcz + rz);
    sc.group.rotation.y = flockYaw;
    const cf = Math.sin(animTime * 5.2 + sc.ph) * 0.48;
    sc.pL.rotation.z = cf;
    sc.pR.rotation.z = -cf;
  }

  // --- VERSI 21 GROUND ANIMATIONS ---
  groundMistUniforms.uTime.value = animTime;
  groundMistUniforms.uBeat.value = THREE.MathUtils.lerp(groundMistUniforms.uBeat.value, beat, Math.min(1, dt * 4.5));

  // --- VERSI 20 ANIMATIONS ---
  auroraUniforms.uTime.value = animTime;
  auroraUniforms.uBeat.value = THREE.MathUtils.lerp(auroraUniforms.uBeat.value, beat, Math.min(1, dt * 5.0));

  for (const cp of cloudSeaPuffs) {
    cp.ang += cp.speed * dt;
    cp.sp.position.set(
      Math.cos(cp.ang) * cp.rad,
      cp.baseY + Math.sin(animTime * 0.35 + cp.ph) * 0.45,
      Math.sin(cp.ang) * cp.rad
    );
  }

  for (const lf of lotusFlowers) {
    const d = Math.hypot(playerPos.x - lf.x, playerPos.z - lf.z);
    const targetB = d < 9.5 ? 1.0 : 0.22;
    lf.bloom += (targetB - lf.bloom) * Math.min(1, dt * 1.8);
    lf.group.position.y = 0.045 + Math.sin(animTime * 1.1 + lf.phase) * 0.015;
    for (const piv of lf.petals) {
      piv.children[0].rotation.x = THREE.MathUtils.lerp(0.18, 0.92, lf.bloom);
    }
  }

  const ssAttr = skyStarGeo.getAttribute('position');
  for (let i = 0; i < skyStarCount; i++) {
    const m = skyStarMeta[i];
    m.a += m.sp * dt;
    ssAttr.setXYZ(i, Math.cos(m.a) * m.r, m.y + Math.sin(animTime * 1.3 + m.ph) * 0.42, -57.2 + Math.sin(m.a) * m.r);
  }
  ssAttr.needsUpdate = true;

  waterfallUniforms.uTime.value = animTime;
  for (const fi of floatingIslands) {
    fi.group.position.y = fi.baseY + Math.sin(animTime * 0.42 + fi.phase) * 0.65;
  }

  // Giant translucent Spirit Whale gliding smoothly across the twilight sky
  whaleAngle += dt * 0.088;
  const wx = Math.cos(whaleAngle) * 39.0;
  const wz = -41.0 + Math.sin(whaleAngle * 1.0) * 13.0;
  const wy = 26.2 + Math.sin(animTime * 0.48) * 1.65;
  const wdx = -Math.sin(whaleAngle) * 39.0;
  const wdz = Math.cos(whaleAngle) * 13.0;
  whaleGroup.position.set(wx, wy, wz);
  whaleGroup.rotation.y = Math.atan2(wdx, wdz);
  whaleGroup.rotation.z = Math.sin(animTime * 0.38) * 0.06;
  whaleGroup.rotation.x = Math.cos(animTime * 0.45) * -0.05;
  whaleTailPivot.rotation.x = Math.sin(animTime * 1.85) * 0.28;

  // Stardust wake trail following the whale's tail
  const wtAttr = whaleTrailGeo.getAttribute('position');
  for (let i = 0; i < whaleTrailCount; i++) {
    const d = whaleTrailData[i];
    d.age += dt;
    if (d.age >= d.maxAge) {
      d.age = 0;
      const tailBack = new THREE.Vector3(0, 0, -7.8).applyQuaternion(whaleGroup.quaternion).add(whaleGroup.position);
      wtAttr.setXYZ(i, tailBack.x + d.ox, tailBack.y + d.oy, tailBack.z + d.ox * 0.4);
    } else {
      wtAttr.setY(i, wtAttr.getY(i) + Math.sin(animTime + i) * 0.12 * dt);
    }
  }
  wtAttr.needsUpdate = true;

  // Self-assembling ascending Light Stairway behind Torii Altar
  const stairTarget = entered ? smoothstep(-23.0, -33.5, playerPos.z) : 0;
  for (const st of skyStairSteps) {
    const stepDelay = st.t * 0.45;
    const localTarget = clamp01((stairTarget - stepDelay) / 0.55);
    st.p += (localTarget - st.p) * Math.min(1, dt * (localTarget > st.p ? 2.1 : 0.45));
    if (st.p < 0.01) {
      st.group.visible = false;
      continue;
    }
    st.group.visible = true;
    st.group.position.y = st.baseY - (1 - st.p) * 1.6;
    st.mat1.opacity = st.p * 0.34;
    st.mat2.opacity = st.p * 0.72;
  }

  // Return orb spin on Sky Platform
  returnOrb.rotation.y = animTime * 1.25;
  returnOrb.position.y = 1.15 + Math.sin(animTime * 2.0) * 0.16;

  // Standing Dimension Door / Sky Mirror Portal animation & teleport
  portalUniforms.uTime.value = animTime;
  if (portalCooldown > 0) portalCooldown -= dt;
  if (entered && !isTeleporting && portalCooldown <= 0) {
    const dPortal = Math.hypot(playerPos.x - PORTAL_POS.x, playerPos.z - PORTAL_POS.z);
    if (dPortal < 2.25 && playerPos.y < PLAYER_EYE_H + 3.0) {
      triggerPortalTeleport(0, SKY_STAIR_TOP_Y, -55.0, 0);
    }
    const dReturn = Math.hypot(playerPos.x - 3.0, playerPos.z - (-57.2));
    if (dReturn < 1.35 && playerPos.y > PLAYER_EYE_H + SKY_STAIR_TOP_Y - 2.0) {
      triggerPortalTeleport(0, 0, -9.2, 0);
    }
  }

  // Rare Reverse-Gravity / Time-Freeze phenomenon
  if (entered && p > 0.85) {
    if (!revGravActive) {
      revGravTimer -= dt;
      currentGravFactor = THREE.MathUtils.lerp(currentGravFactor, 1.0, Math.min(1, dt * 2.5));
      bloomPass.strength = THREE.MathUtils.lerp(bloomPass.strength, 0.46, Math.min(1, dt * 1.6));
      if (revGravTimer <= 0) {
        revGravActive = true;
        revGravElapsed = 0;
        playFurinChime(1046.5);
      }
    } else {
      revGravElapsed += dt;
      if (revGravElapsed < 1.5) {
        // Phase 1: Time Freeze pause
        currentGravFactor = THREE.MathUtils.lerp(currentGravFactor, 0.0, Math.min(1, dt * 3.8));
        bloomPass.strength = THREE.MathUtils.lerp(bloomPass.strength, 0.56, Math.min(1, dt * 2.0));
      } else if (revGravElapsed < 5.6) {
        // Phase 2: Reverse Gravity — petals rise softly toward the sky eyes!
        currentGravFactor = THREE.MathUtils.lerp(currentGravFactor, -1.65, Math.min(1, dt * 2.2));
        bloomPass.strength = THREE.MathUtils.lerp(bloomPass.strength, 0.64, Math.min(1, dt * 1.8));
      } else if (revGravElapsed < REV_GRAV_DURATION) {
        // Phase 3: Gentle release back to normal gravity
        currentGravFactor = THREE.MathUtils.lerp(currentGravFactor, 1.0, Math.min(1, dt * 1.8));
        bloomPass.strength = THREE.MathUtils.lerp(bloomPass.strength, 0.46, Math.min(1, dt * 1.8));
      } else {
        revGravActive = false;
        revGravTimer = 42.0 + rand() * 16.0;
      }
    }
  }

  // Pause heavy 3D bloom render while lightbox video plays fullscreen so playback stays buttery smooth
  if (lightbox.classList.contains('hidden')) {
    composer.render();
  }
}

window.addEventListener('resize', () => {
  const w = window.innerWidth, h = window.innerHeight;
  camera.aspect = w / h; camera.updateProjectionMatrix();
  renderer.setSize(w, h); composer.setSize(w, h); bloomPass.resolution.set(w, h);
  blossomUniforms.uPixelRatio.value = Math.min(window.devicePixelRatio, 2);
});

animate();
