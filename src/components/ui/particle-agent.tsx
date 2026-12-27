"use client";

/*
 * Particle Agent: a faceless figure made of particles that reflects what an AI
 * agent is doing (idle, listening, thinking, and additional shader states).
 *
 * Adapted from the 21st.dev component by @movin (MIT License):
 * https://21st.dev/@movin/components/particle-agent
 *
 * Adaptations for unrendered. Phase 1:
 * - Warm yellow-cream (#FBF2D5) / indigo (#353D6A) theme with subtle rust-orange
 *   (#D25E28) warmth strictly on active cursor/thinking accents.
 * - Transparent WebGL canvas (zero rectangular frame) with calibrated alpha so
 *   overlapping dark grains sculpt a calm, airy silhouette rather than a blob.
 * - Always `pointer-events-none` with passive window pointer tracking while
 *   idle so clicking, scrolling, and typing are never blocked.
 * - Full WebGL buffer/shader/program cleanup, `webglcontextlost` handling, and
 *   an editorial static stipple-bust SVG fallback when WebGL is unavailable.
 *
 * MIT License
 * Copyright (c) @movin (21st.dev)
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in
 * all copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */

import { useEffect, useRef, useState, useSyncExternalStore, type RefObject } from "react";

/* ───────────────────────────── Shapes ───────────────────────────── */

interface Shape {
  pos: Float32Array;
  nor: Float32Array;
}

type Vec3 = [number, number, number];

/** Seeded PRNG so every visit draws the same figure. */
function mulberry(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

function smooth(a: number, b: number, x: number) {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}

function smoothMax(a: number, b: number, k: number) {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.max(a, b) + h * h * k * 0.25;
}

function normalize(v: Vec3): Vec3 {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}

function collect(count: number, each: (i: number) => [Vec3, Vec3]): Shape {
  const pos = new Float32Array(count * 3);
  const nor = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const [p, n] = each(i);
    pos.set(p, i * 3);
    nor.set(n, i * 3);
  }
  return { pos, nor };
}

const BUST_TOP = 1;
const BUST_BOTTOM = -1.1;
const BUST_LIFT = 0.05;

const NECK = 0.16;
const SHOULDER = 1.0;
const COLLAR = -0.1;

function section(y: number) {
  const t = (y - 0.5) / 0.5;
  let hx = 0;
  let hz = 0;
  if (Math.abs(t) < 1) {
    const c = Math.sqrt(1 - t * t);
    hx = 0.37 * c * (1 + 0.3 * t);
    hz = 0.42 * c * (1 + 0.2 * t);
  }

  let bx = 0;
  let bz = 0;
  if (y < 0.3) {
    const slope = NECK + (COLLAR - y) * 1.9;
    bx = -smoothMax(-smoothMax(NECK, slope, 0.16), -SHOULDER, 0.3);
    bz = NECK + 0.14 * smooth(COLLAR, COLLAR - 0.5, y);
  }

  return {
    rx: smoothMax(hx, bx, 0.03),
    rz: smoothMax(hz, bz, 0.03),
    cz: -0.03 + 0.07 * smooth(-0.1, 0.25, y),
    n: 2 + 0.6 * smooth(COLLAR - 0.05, COLLAR - 0.55, y),
  };
}

function bustPoint(y: number, theta: number): Vec3 {
  const { rx, rz, cz, n } = section(y);
  const c = Math.cos(theta);
  const s = Math.sin(theta);
  const e = 2 / n;
  return [
    rx * Math.sign(c) * Math.abs(c) ** e,
    y,
    cz + rz * Math.sign(s) * Math.abs(s) ** e,
  ];
}

function buildBust(count: number): Shape {
  const rand = mulberry(7);
  const STEPS = 600;
  const dy = (BUST_TOP - BUST_BOTTOM) / STEPS;
  const cdf = new Float32Array(STEPS);
  let total = 0;
  for (let i = 0; i < STEPS; i++) {
    const a = section(BUST_TOP - i * dy);
    const b = section(BUST_TOP - (i + 1) * dy);
    const girth = a.rx + a.rz + b.rx + b.rz;
    const slope = Math.hypot(dy, (b.rx + b.rz - a.rx - a.rz) / 2);
    total += girth * slope;
    cdf[i] = total;
  }

  const EPS = 0.004;

  return collect(count, () => {
    const pick = rand() * total;
    let lo = 0;
    let hi = STEPS - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if ((cdf[mid] ?? 0) < pick) lo = mid + 1;
      else hi = mid;
    }
    const y = BUST_TOP - (lo + rand()) * dy;

    const { rx, rz } = section(y);
    const big = Math.max(rx, rz) || 1;
    let theta = 0;
    for (let tries = 0; tries < 12; tries++) {
      theta = rand() * Math.PI * 2;
      const speed = Math.hypot(rx * Math.sin(theta), rz * Math.cos(theta));
      if (rand() * big <= speed) break;
    }

    const p = bustPoint(y, theta);

    const a = bustPoint(y, theta + EPS);
    const b = bustPoint(y, theta - EPS);
    const c = bustPoint(y + EPS, theta);
    const d = bustPoint(y - EPS, theta);
    const tu: Vec3 = [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
    const tv: Vec3 = [c[0] - d[0], c[1] - d[1], c[2] - d[2]];
    let n = normalize([
      tu[1] * tv[2] - tu[2] * tv[1],
      tu[2] * tv[0] - tu[0] * tv[2],
      tu[0] * tv[1] - tu[1] * tv[0],
    ]);
    const out =
      p[0] * n[0] +
      (Math.max(0, y - 0.5) + 0.05) * n[1] +
      (p[2] - section(y).cz) * n[2];
    if (out < 0) n = [-n[0], -n[1], -n[2]];

    p[1] += BUST_LIFT;
    return [p, n];
  });
}

const EYE = {
  x: 0.15,
  y: BUST_LIFT + 0.47,
  halfWidth: 0.066,
  halfHeight: 0.02,
};

function buildEyes(count: number): Shape {
  const rand = mulberry(83);
  return collect(count, (i) => {
    const side = i % 2 === 0 ? 1 : -1;
    let u = 0;
    let v = 0;
    do {
      u = rand() * 2 - 1;
      v = rand() * 2 - 1;
    } while (Math.abs(v) > (1 - u * u) ** 0.7);

    const x = side * (EYE.x + u * EYE.halfWidth);
    const y = EYE.y + v * EYE.halfHeight + 0.012 * u;

    const { rx, rz, cz, n } = section(y - BUST_LIFT);
    const fx = Math.min(0.999, Math.abs(x) / rx);
    const depth = (1 - fx ** n) ** (1 / n);
    const z = cz + rz * depth + 0.006;

    return [[x, y, z], normalize([x / (rx * rx), 0, (rz * depth) / (rz * rz)])];
  });
}

/* ───────────────────────────── Engine ───────────────────────────── */

type FigureState =
  | "idle"
  | "listening"
  | "thinking"
  | "research"
  | "review"
  | "analyse"
  | "voice"
  | "reading"
  | "halo"
  | "speaking"
  | "error"
  | "asleep"
  | "streaming";

const HUG_CUT = -0.72;
const HUG_GAIN = 1;

const VERT = `
attribute vec3 aPos;
attribute vec3 aNor;
attribute vec3 aSeed;
attribute float aKind;
attribute vec3 aArm;

uniform vec2 uCenter;
uniform vec2 uScale;
uniform float uSize;
uniform float uTime;

uniform vec2 uBody;
uniform vec2 uHead;
uniform float uRoll;
uniform vec3 uPointer;
uniform vec2 uRipple;

uniform float uListen;
uniform float uThink;
uniform float uGrid;
uniform float uRows;
uniform float uBars;
uniform float uVoice;
uniform float uEyes;
uniform float uHalo;
uniform float uHaloStyle;
uniform float uSpeak;
uniform float uGlitch;
uniform float uSleep;
uniform float uShed;
uniform float uLevel;
uniform vec2 uMouth;

uniform vec4 uArmA0;
uniform vec4 uArmA1;
uniform vec4 uArmB0;
uniform vec4 uArmB1;
uniform vec4 uArmC0;
uniform vec4 uArmC1;
uniform vec4 uRect0;
uniform vec4 uRect1;
uniform vec4 uOcc;
uniform vec2 uOccOn;
uniform vec4 uHug;
uniform vec3 uHugOn;
uniform vec3 uHugFlow;
uniform float uPx;
uniform float uDpr;
uniform float uDensity;
uniform float uLightTheme;  // 1.0 = dark graphite-sage on warm ivory, 0.0 = white on black
uniform float uIntro;       // 1.0 during cinematic full-screen arrival -> 0.0 at rest

varying float vAlpha;
varying vec3 vColor;

const float CAMERA = 5.0;
const float CHIN = ${BUST_LIFT.toFixed(3)};
const float HUG_CUT = ${HUG_CUT.toFixed(3)};
const float HUG_SINK = 0.3;
uniform float uHugGain;
const vec2 EYE = vec2(${EYE.x.toFixed(3)}, ${EYE.y.toFixed(3)});
const vec2 EYE_HALF = vec2(${EYE.halfWidth.toFixed(3)}, ${EYE.halfHeight.toFixed(3)});

const vec3 INK_INDIGO = vec3(0.2078, 0.2392, 0.4157); // #353D6A
const vec3 INK_ACCENT = vec3(0.8235, 0.3686, 0.1569); // #D25E28

float hash(float n) {
  return fract(sin(n * 12.9898) * 43758.5453);
}

vec2 roundRect(float s, vec4 r, float k) {
  vec2 c = vec2(r.x + r.z, r.y + r.w) * 0.5;
  vec2 h = max(vec2(r.z - r.x, r.y - r.w) * 0.5, vec2(0.0001));
  k = min(k, min(h.x, h.y));
  float sx = h.x - k;
  float sy = h.y - k;
  float arc = 1.5708 * k;
  float total = 4.0 * sx + 4.0 * sy + 4.0 * arc;
  float d = fract(s) * total;
  float e1 = sy;
  float e2 = e1 + arc;
  float e3 = e2 + 2.0 * sx;
  float e4 = e3 + arc;
  float e5 = e4 + 2.0 * sy;
  float e6 = e5 + arc;
  float e7 = e6 + 2.0 * sx;
  float e8 = e7 + arc;
  vec2 q = vec2(-h.x, -sy + d - e8);
  if (d < e1) q = vec2(-h.x, d);
  else if (d < e2) q = vec2(-sx, sy) + k * vec2(cos(3.1416 - (d - e1) / k), sin(3.1416 - (d - e1) / k));
  else if (d < e3) q = vec2(-sx + d - e2, h.y);
  else if (d < e4) q = vec2(sx, sy) + k * vec2(cos(1.5708 - (d - e3) / k), sin(1.5708 - (d - e3) / k));
  else if (d < e5) q = vec2(h.x, sy - (d - e4));
  else if (d < e6) q = vec2(sx, -sy) + k * vec2(cos(-(d - e5) / k), sin(-(d - e5) / k));
  else if (d < e7) q = vec2(sx - (d - e6), -h.y);
  else if (d < e8) q = vec2(-sx, -sy) + k * vec2(cos(-1.5708 - (d - e7) / k), sin(-1.5708 - (d - e7) / k));
  return c + q;
}

vec3 turn(vec3 v, vec2 by) {
  float cy = cos(by.x);
  float sy = sin(by.x);
  float cp = cos(by.y);
  float sp = sin(by.y);
  vec3 a = vec3(cy * v.x + sy * v.z, v.y, -sy * v.x + cy * v.z);
  return vec3(a.x, cp * a.y - sp * a.z, sp * a.y + cp * a.z);
}

void main() {
  vec3 n0 = normalize(aNor + 0.0001);

  float surface = 1.0 - step(0.5, aKind);
  float isEye = step(0.5, aKind) * (1.0 - step(1.5, aKind));
  float isRing = step(1.5, aKind) * (1.0 - step(2.5, aKind));
  float isTube = step(2.5, aKind) * (1.0 - step(3.5, aKind));
  float isHand = step(3.5, aKind);
  float isLimb = isTube + isHand;

  float hy = aPos.y - CHIN;
  float head = smoothstep(0.08, 0.26, hy);
  float front = smoothstep(0.0, 0.6, n0.z);
  float around = atan(aPos.x, aPos.z);

  float glow = 0.0;
  float lift = 0.0;

  // LISTENING — the face gently deepens in density as it leans toward the prompt.
  glow += uListen * head * front * 0.14;

  // RIPPLE — ring spreading from the middle of the face.
  float reach = distance(aPos, vec3(0.0, CHIN + 0.5, 0.35));
  float ring = exp(-pow((reach - uRipple.x * 1.7) * 8.0, 2.0)) * exp(-uRipple.x * 2.2) * uRipple.y;
  glow += ring * 0.7;
  lift += ring * 0.05;

  // THINKING — horizontal bands travel around the head; waves climb the shoulders.
  float band = floor(hy * 10.0);
  float speed = (hash(band) - 0.5) * 5.0;
  float streak = pow(0.5 + 0.5 * sin(around * 2.0 + uTime * speed + hash(band + 7.0) * 6.283), 5.0);
  float climb = pow(0.5 + 0.5 * sin(aPos.y * 7.0 - uTime * 4.5), 10.0);
  float thinkGlow = mix(climb * 0.44, streak * 0.88, head);
  glow += uThink * thinkGlow;
  lift += uThink * head * streak * 0.032 * (0.5 + aSeed.z);

  // RESEARCH
  float lat = smoothstep(0.9, 1.0, abs(sin(hy * 22.0)));
  float lon = smoothstep(0.9, 1.0, abs(sin(around * 4.0 + uTime * 0.5)));
  glow += uGrid * max(lat, lon) * mix(0.35, 1.0, head) * 0.85;

  // REVIEW
  float row = floor(aPos.y * 14.0);
  float inked = step(fract(aPos.y * 14.0), 0.3) * step(0.12, hash(row + 3.0));
  float belowChin = CHIN - aPos.y;
  float pageHalf = max(
    0.4 * smoothstep(0.1, -0.05, belowChin),
    clamp(0.16 + (belowChin - 0.1) * 1.9, 0.2, 1.0)
  );
  float across = mix(aPos.x / (pageHalf * 1.8), around / 3.7, head) + 0.5;
  float text = inked * step(0.0, across) * step(across, 0.7 + 0.3 * hash(row));
  float page = mix(front, smoothstep(-0.45, 0.0, n0.z), head);
  float pass = min(fract(uTime * 0.28) / 0.6, 1.0);
  float beamY = 1.15 - pass * 2.4;
  float beam = exp(-pow((aPos.y - beamY) * 14.0, 2.0));
  float ink = mix(0.62, 0.34, head);
  glow += uRows * page * (text * smoothstep(beamY, beamY + 0.05, aPos.y) * ink + beam * 0.5);

  // ANALYSE
  float cell = aPos.x * 8.0 + 0.5;
  float level = -1.0 + (0.45 + 0.55 * (0.5 + 0.5 * sin(uTime * 1.6 + hash(floor(cell)) * 6.283))) * 2.0;
  float inColumn = step(0.18, fract(cell));
  float cap = exp(-pow((aPos.y - level) * 18.0, 2.0));
  glow += uBars * front * inColumn * (step(aPos.y, level) * 0.4 + cap * 0.9);

  // VOICE
  float heard = distance(vec3(abs(aPos.x), aPos.yz), vec3(0.34, CHIN + 0.5, 0.0));
  float spread = pow(0.5 + 0.5 * sin(heard * 26.0 - uTime * 6.0), 4.0) * exp(-heard * 0.9);
  float entry = exp(-heard * heard * 40.0);
  glow += uVoice * (spread * (1.1 + uLevel * 1.5) + entry * (0.4 + uLevel * 0.9));
  lift += uVoice * spread * uLevel * 0.08;

  // READING (eyes)
  float blinkAt = fract(uTime * 0.23);
  float shut = smoothstep(0.0, 0.03, blinkAt) * (1.0 - smoothstep(0.03, 0.09, blinkAt));
  float open = uEyes * (1.0 - 0.93 * shut);
  float stop = floor(fract(uTime * 0.42) * 5.0) / 4.0;
  float gaze = (stop - 0.5) * 0.05 * uEyes;
  vec3 home = aPos;
  if (isEye > 0.5) {
    home.y = EYE.y + (home.y - EYE.y) * open;
    home.x += gaze;
  }
  float eyeSide = sign(aPos.x - gaze + 0.0001);
  vec2 fromEye = vec2(abs(aPos.x - gaze) - EYE.x, aPos.y - EYE.y);
  vec2 eyeSq = EYE_HALF * EYE_HALF;
  float halo = exp(-(fromEye.x * fromEye.x / (3.2 * eyeSq.x) + fromEye.y * fromEye.y / (10.0 * eyeSq.y)));
  float drawn = open * exp(-(fromEye.x * fromEye.x / (2.0 * eyeSq.x) + fromEye.y * fromEye.y / (4.4 * eyeSq.y))) * front * head * surface;
  float lineX = clamp(fromEye.x, -EYE_HALF.x * 0.8, EYE_HALF.x * 0.8);
  float outer = smoothstep(EYE.x - 1.7 * EYE_HALF.x, EYE.x - 0.9 * EYE_HALF.x, abs(aPos.x - gaze));
  float bridge = exp(-(aPos.x * aPos.x / (0.5 * EYE.x * EYE.x) + fromEye.y * fromEye.y / (14.0 * eyeSq.y)));
  home.x += eyeSide * (lineX - fromEye.x) * drawn * 0.55 * outer;
  home.y -= fromEye.y * drawn * 0.55 * outer;
  glow += drawn * 0.7 + open * (halo * 0.45 + bridge * 0.22) * front * head * surface;
  lift -= open * halo * outer * front * head * 0.03;
  vec2 inEye = vec2(abs(aPos.x) - EYE.x, aPos.y - EYE.y) / EYE_HALF;
  float core = exp(-(inEye.x * inEye.x * 1.1 + inEye.y * inEye.y * 2.6));

  // SPEAKING
  float spoken = step(0.0, uMouth.x);
  float babble = abs(sin(uTime * 7.0) * sin(uTime * 2.3 + 1.0)) * (0.6 + 0.4 * sin(uTime * 13.0));
  float mouthHalf = mix(0.21, 0.085 * mix(1.0, uMouth.y, 0.35), spoken);
  float mouthX = aPos.x / mouthHalf;
  float lips = max(0.0, 1.0 - abs(mouthX));
  float waveform = (0.01 + 0.075 * babble * abs(sin(aPos.x * 46.0 + uTime * 9.0))) * lips;
  float slit = (0.005 + 0.024 * max(uMouth.x, 0.0)) * max(0.0, 1.0 - mouthX * mouthX);
  float wave = mix(waveform, slit, spoken);
  float mouthY = abs(aPos.y - (CHIN + 0.3));
  glow += uSpeak * step(mouthY, wave) * front * surface * mix(1.3, 0.6, spoken);

  // ERROR
  float slice = floor(aPos.y * 16.0);
  float beat = floor(uTime * 7.0);
  float slip = (hash(slice + beat * 1.7) - 0.5) * step(0.72, hash(slice * 3.1 + beat));
  home.x += uGlitch * slip * 0.22 * surface;
  glow += uGlitch * abs(slip) * 0.9;

  // ASLEEP
  home *= 1.0 + uSleep * 0.012 * sin(uTime * 1.2);

  // STREAMING
  float leaving = uShed * step(aSeed.x, 0.32) * head * surface * smoothstep(0.1, 0.3, abs(aPos.x));
  float trip = fract(uTime * 0.25 + aSeed.y);
  home += leaving * 0.9 * vec3(
    sign(aPos.x) * trip * (0.5 + aSeed.z),
    trip * trip * 0.35 + (aSeed.z - 0.5) * trip * 0.3,
    (aSeed.x - 0.16) * trip
  );
  glow += leaving * (1.0 - trip) * 0.6;
  float fade = 1.0 - leaving * trip;

  // HALO
  float isDisc = step(0.5, uHaloStyle) * step(uHaloStyle, 1.5);
  float isComet = step(1.5, uHaloStyle) * step(uHaloStyle, 2.5);
  float isCrown = step(2.5, uHaloStyle);
  float ringTip = 0.22 - 0.02 * isDisc - 0.14 * isCrown;
  float ringSwing = uTime * (0.45 - 0.15 * isDisc - 0.2 * isComet - 0.15 * isCrown);
  vec3 ringAxis = vec3(sin(ringTip) * cos(ringSwing), cos(ringTip), sin(ringTip) * sin(ringSwing));
  vec3 ringU = normalize(cross(vec3(0.0, 1.0, 0.0), ringAxis));
  vec3 ringV = cross(ringAxis, ringU);
  vec3 ringC = vec3(0.0, CHIN + 1.17 + 0.04 * isDisc + 0.03 * isCrown + 0.015 * sin(uTime * 0.9), 0.0);
  float ringR = uHalo * (0.42 + 0.08 * isDisc - 0.15 * isCrown);
  float ringHalf = 0.016 + 0.08 * isDisc - 0.004 * isCrown;
  float cometSpeed = 0.32;
  vec3 fromRing = aPos - ringC;
  float off = dot(fromRing, ringAxis);
  vec3 inPlane = fromRing - off * ringAxis;
  float gap = max(abs(length(inPlane) - ringR) - ringHalf, 0.0);
  float shine = exp(-(gap * gap + off * off) / 0.03);
  float castTail = pow(fract(atan(dot(inPlane, ringV), dot(inPlane, ringU)) / 6.283 - uTime * cometSpeed), 2.5);
  glow += uHalo * surface * shine * mix(0.45, 1.3 * castTail, isComet);

  float trail = 0.0;
  if (isRing > 0.5) {
    float angle = aSeed.x * 6.283;
    float across = aSeed.y * 2.0 - 1.0;
    float run = fract(aSeed.x - uTime * cometSpeed);
    float tail = pow(run, 2.5);
    float width = ringHalf * mix(1.0, (0.25 + 1.5 * tail) * sqrt(smoothstep(1.0, 0.965, run)), isComet);
    float radius = ringR + uHalo * across * width;
    home = ringC
      + radius * (cos(angle) * ringU + sin(angle) * ringV)
      + ringAxis * (aSeed.z - 0.5) * 0.008;

    float body = 1.0 - across * across;
    float bandRing = body * (0.7 + 0.2 * sin(angle - uTime * 1.1));
    float groove = smoothstep(-0.2, 0.3, sin(across * 11.0 + 1.0));
    float disc = (0.05 + 0.17 * groove) * (1.0 - 0.45 * aSeed.y) * smoothstep(1.0, 0.8, abs(across));
    float comet = body * (0.04 + 1.5 * tail);
    float crown = body * (0.8 + 0.15 * sin(uTime * 1.6));
    trail = uHalo * mix(mix(mix(bandRing, disc, isDisc), comet, isComet), crown, isCrown);

    vec2 inHead = vec2(home.x / 0.48, (home.y - CHIN - 0.52) / 0.56);
    float hidden = smoothstep(0.02, -0.06, home.z) * smoothstep(1.0, 0.86, dot(inHead, inHead));
    trail *= (1.0 - hidden) * mix(0.55, 1.0, smoothstep(-0.3, 0.2, home.z));
  }

  // LIMBS
  float side = aArm.z;
  float sx = 1.0 - 2.0 * side;
  vec4 armA = mix(uArmA0, uArmA1, side);
  vec4 armB = mix(uArmB0, uArmB1, side);
  vec4 armC = mix(uArmC0, uArmC1, side);
  vec4 armR = mix(uRect0, uRect1, side);
  vec2 shoulder = turn(vec3(sx * 0.8, CHIN - 0.66, 0.0), uBody).xy;
  vec2 restHand = shoulder + vec2(sx * 0.12, -1.1);
  vec2 hand = mix(restHand, armA.xy, armA.z);
  vec2 limb = hand - shoulder;
  float reachLen = max(length(limb), 0.0001);
  vec2 outward = vec2(-limb.y, limb.x) / reachLen * sx;
  vec2 elbow = (shoulder + hand) * 0.5 + outward * mix(0.06, armA.w, armA.z) * reachLen;
  float along = aArm.x;
  vec2 spine = mix(mix(shoulder, elbow, along), mix(elbow, hand, along), along);
  vec2 heading = normalize(mix(elbow - shoulder, hand - elbow, along) + 0.00001);
  vec2 sideways = vec2(-heading.y, heading.x);
  float phi = aArm.y * 6.283;
  float girth = mix(0.075, 0.05, along);
  vec3 tubeP = vec3(spine + sideways * cos(phi) * girth, 0.05 + sin(phi) * girth);
  vec3 tubeN = vec3(sideways * cos(phi), sin(phi));

  vec3 knotDir = normalize(aSeed - 0.5 + 0.0001);
  vec3 knot = knotDir * 0.05 * pow(aArm.y, 0.33);
  vec2 handP = hand + knot.xy;
  float dusty = step(0.45, aSeed.x) * armC.x;
  float lineW = smoothstep(along * 0.5, along * 0.5 + 0.5, armB.z) * (1.0 - dusty);
  vec2 run = armB.xy - hand;
  vec2 runN = vec2(-run.y, run.x) / max(length(run), 0.0001);
  float glowGrain = step(aSeed.z, 0.25);
  vec2 lineP = hand + run * along + runN * (aArm.y - 0.5) * uPx * mix(2.2, 16.0, glowGrain);
  float ringW = smoothstep(along * 0.6, along * 0.6 + 0.4, armB.w);
  vec2 ringP = roundRect(along + 0.01 * sin(uTime * 0.6), armR, 10.0 * uPx)
    + (vec2(aArm.y, aSeed.z) - 0.5) * uPx * 4.0;
  float age = fract(uTime * 1.3 + aSeed.y * 5.0);
  vec2 puff = (vec2(aSeed.z, aArm.y) - 0.5) * 2.0;
  vec2 dustP = hand + (puff * 14.0 + vec2(-22.0, 12.0) * age) * age * uPx;
  vec2 extP = mix(mix(handP, lineP, lineW), ringP, ringW);
  extP = mix(extP, dustP, dusty);

  // Subtle idle drift so the particle figure feels quietly alive.
  vec3 drift = vec3(
    sin(uTime * (0.5 + aSeed.x) + aSeed.y * 6.283),
    cos(uTime * (0.4 + aSeed.y) + aSeed.z * 6.283),
    sin(uTime * (0.45 + aSeed.z) + aSeed.x * 6.283)
  );
  vec3 p = home + (drift * 0.007 + n0 * lift) * surface;

  float bend = smoothstep(-0.05, 0.3, hy);
  vec3 pivot = vec3(0.0, CHIN + 0.02, 0.0);
  p = turn(p - pivot, uHead * bend);
  vec3 n = turn(n0, uHead * bend);
  float cr = cos(uRoll * bend);
  float sr = sin(uRoll * bend);
  p = vec3(cr * p.x - sr * p.y, sr * p.x + cr * p.y, p.z) + pivot;
  n = vec3(cr * n.x - sr * n.y, sr * n.x + cr * n.y, n.z);
  p = turn(p, uBody);
  n = turn(n, uBody);

  vec3 limbP = mix(tubeP + vec3(drift.xy * 0.004, 0.0), vec3(extP, knot.z * (1.0 - max(lineW, ringW))), isHand) + aPos;
  p = mix(p, limbP, isLimb);
  n = mix(n, mix(tubeN, knotDir, isHand), isLimb);

  const float FILLET_X = 0.4;
  const float FILLET_Y = 0.26;
  const float BUST_HALF = 1.1;
  float filletU = clamp(1.0 - (p.y - HUG_CUT) / FILLET_Y, 0.0, 1.0);
  float flare = FILLET_X * (1.0 - sqrt(1.0 - filletU * filletU));
  p.x *= 1.0 + flare / BUST_HALF * surface * (1.0 - isLimb) * uHugOn.x;

  float persp = CAMERA / (CAMERA - p.z);
  vec2 screen = p.xy * persp;

  // THE HUG (inactive without a rig)
  float hugPick = fract(aSeed.x * 17.3 + aSeed.y * 5.1);
  float hugGrain = surface * max(step(aPos.y, HUG_CUT - HUG_SINK), step(hugPick, 0.26));
  vec2 hugMid = vec2(uHug.x + uHug.z, uHug.y + uHug.w) * 0.5;
  vec2 hugHalf = max(vec2(uHug.z - uHug.x, uHug.y - uHug.w) * 0.5, vec2(0.0001));
  float hugK = min(uHugFlow.z, min(hugHalf.x, hugHalf.y));
  float hugPer = 4.0 * (hugHalf.x - hugK) + 4.0 * (hugHalf.y - hugK) + 6.2832 * hugK;
  float hugTop = ((hugHalf.y - hugK) + 1.5708 * hugK + (hugHalf.x - hugK)) / hugPer;
  float hugTurn = fract(aSeed.y * 3.7 + aSeed.z);
  float hugGo = clamp(uHugOn.x * 1.6 - hugTurn * 0.6, 0.0, 1.0);
  float hugSide = mix(-1.0, 1.0, step(0.0, aPos.x));
  float hugFrom = clamp(abs(aPos.x) / (hugPer * 0.5), 0.0, 1.0);
  float hugTo = fract(abs(aSeed.x - 0.5) * 2.0 + uHugFlow.y * 0.016);
  float hugFar = mix(hugFrom, hugTo, smoothstep(0.25, 1.0, hugGo));
  float hugW = hugGrain * smoothstep(0.0, 0.3, hugGo);
  float hugSoft = step(aSeed.z, 0.4);
  vec2 hugJit = vec2(sin(aSeed.y * 91.7), cos(aSeed.y * 57.3)) * fract(aSeed.z * 7.31);
  vec2 hugP = roundRect(hugTop + hugSide * hugFar * 0.5, uHug, uHugFlow.z);
  vec2 hugQ = (hugP - hugMid) / hugHalf;
  float hugUpright = step(abs(hugQ.y), abs(hugQ.x));
  vec2 hugIn = -mix(vec2(0.0, sign(hugQ.y)), vec2(sign(hugQ.x), 0.0), hugUpright);
  hugIn *= mix(1.0, 0.0, (1.0 - hugUpright) * step(0.0, hugQ.y));
  float hugDeep = fract(aSeed.z * 23.7);
  hugDeep *= hugDeep;
  hugP += (hugJit * mix(1.4, mix(3.5, 7.0, uHugFlow.x), hugSoft) + drift.xy * 1.2 * uHugFlow.x
    + hugIn * hugSoft * hugDeep * mix(16.0, 24.0, uHugFlow.x)) * uPx;
  float scanW = uHugOn.y * step(0.84, aSeed.z);
  float scanWake = step(aSeed.y, 0.45) * fract(aSeed.y * 13.7);
  vec2 scanP = vec2(mix(uHug.x, uHug.z, fract(aSeed.x * 3.0 + aSeed.y)), uHugOn.z)
    + vec2(0.0, (hugJit.y * 1.2 + scanWake * 30.0) * uPx);
  hugP = mix(hugP, scanP, scanW);
  screen = mix(screen, hugP, hugW);

  // POINTER — particles part softly around the cursor and subtly accentuate.
  vec2 away = screen - uPointer.xy;
  float near = exp(-dot(away, away) * 14.0) * uPointer.z * (1.0 - isLimb);
  screen += normalize(away + 0.0001) * near * 0.085;

  gl_Position = vec4(uCenter + screen * uScale, 0.0, 1.0);

  // LIGHTING — sculptural stipple shading adapted for warm ivory paper:
  // airy interior face, richer rim contour where the form turns away, gentle
  // upper-left modeling and chin bounce so head, jaw, neck, and shoulders read
  // clearly in dark graphite-sage without collapsing into a flat dark blob.
  vec3 toCamera = normalize(vec3(-p.xy, CAMERA - p.z));
  float facing = dot(n, toCamera);
  float rim = pow(1.0 - clamp(abs(facing), 0.0, 1.0), 2.25);
  float key = max(dot(n, normalize(vec3(-0.52, 0.78, 0.56))), 0.0);
  float bounce = max(dot(n, normalize(vec3(0.0, -0.85, 0.5))), 0.0);

  float darkBase = 0.07 + 0.45 * key * key + 1.1 * rim + 0.7 * pow(bounce, 3.0);
  float lightBase = 0.075 + 0.36 * key * key + 0.90 * rim + 0.56 * pow(bounce, 3.0);
  float light = mix(darkBase, lightBase, uLightTheme);

  light *= 1.0 - 0.3 * max(max(uGrid, uRows), max(uBars, max(uThink, max(uVoice, uEyes))));
  light += glow + near * mix(0.45, 0.28, uLightTheme);
  light = mix(light, 0.8 * open * core, isEye);
  light *= mix(1.0, 0.3 + 0.14 * sin(uTime * 1.2), uSleep);
  light *= fade;
  light *= mix(mix(0.08, 1.0, smoothstep(-0.2, 0.15, facing)), 1.0, uIntro * 0.72 * surface);
  light = mix(light, max(light, 0.42), uIntro * 0.65 * surface);

  // Hem dissolve: chest fades effortlessly into #FBF2D5 before the mesh stops.
  float hemY = mix(aPos.y, mix(tubeP.y, hand.y, isHand), isLimb);
  float hem = smoothstep(-0.98, -0.26, hemY);
  hem = mix(hem, smoothstep(-0.92, -0.62, hemY), uRows);
  hem = mix(hem, 1.0, uIntro * 0.92);
  float heldDepth = (HUG_CUT - p.y) / HUG_SINK;
  float heldOval = length(vec2(p.x / (BUST_HALF + FILLET_X), max(heldDepth, 0.0)));
  float heldHem = mix(mix(0.6, 1.0, smoothstep(HUG_CUT, HUG_CUT + 0.3, hemY)),
    0.6 * (1.0 - smoothstep(0.15, 1.0, heldOval)), step(0.0, heldDepth));
  hem = mix(hem, max(hem * step(heldDepth, 0.0), heldHem), uHugOn.x * surface);
  float reaching = smoothstep(0.0, 0.25, armA.z);
  light *= mix(hem, mix(hem, 1.0, armA.z) * reaching, isLimb);
  light *= 0.86 + 0.14 * sin(uTime * 1.3 + aSeed.x * 40.0);
  light = mix(light, trail, isRing);

  // Calibrate per-grain opacity for overlapping dark ink on ivory.
  light *= mix(uDensity, uDensity * mix(1.0, 0.82, uLightTheme), surface);

  float lineLight = mix(0.85, 0.16, glowGrain);
  float ringLight = 0.42 + 0.2 * sin(uTime * 2.2 + along * 18.0);
  float handLight = mix(light * 0.22, mix(lineLight, ringLight, ringW), max(lineW, ringW));
  handLight = mix(handLight, (1.0 - age) * 0.75, dusty);
  light = mix(light, handLight, isHand);

  float hugDense = clamp(hugPer / uPx / 2400.0, 0.3, 1.8) * uHugGain;
  float hugLight = (0.3 + 0.18 * uHugFlow.x * sin(hugFar * 16.0 - uHugFlow.y * 2.2)) * mix(1.0, 0.3 * (1.0 - hugDeep), hugSoft) * hugDense;
  hugLight *= mix(1.0, smoothstep(0.0, 0.05, hugTo) * smoothstep(1.0, 0.95, hugTo), uHugFlow.x);
  hugLight = mix(0.5, hugLight, smoothstep(0.5, 1.0, hugGo));
  hugLight = mix(hugLight, mix(0.5, 0.16 * (1.0 - scanWake), step(0.001, scanWake)), scanW);
  float hugUnder = (1.0 - hugUpright) * step(0.0, hugQ.y)
    * smoothstep(BUST_HALF + FILLET_X + 0.1, BUST_HALF - 0.1, abs(hugP.x)) * (1.0 - scanW);
  hugLight *= 1.0 - 0.85 * hugUnder;
  light = mix(light, hugLight, hugW);

  float inside = step(uOcc.x, screen.x) * step(screen.x, uOcc.z) * step(uOcc.w, screen.y) * step(screen.y, uOcc.y);
  vec4 core4 = uOcc + vec4(uOccOn.y, -uOccOn.y, -uOccOn.y, uOccOn.y);
  float deep = step(core4.x, screen.x) * step(screen.x, core4.z) * step(core4.w, screen.y) * step(screen.y, core4.y);
  light *= 1.0 - mix(inside * uOccOn.x * (1.0 - hugW), deep * armC.z, isLimb);

  // Light theme: pure indigo #353D6A at rest; a faint #D25E28 accent warmth
  // only along active thinking streak peaks or close cursor proximity.
  float accentMix = clamp(uThink * thinkGlow * 0.42 + near * 0.18, 0.0, 0.36);
  vec3 lightInk = mix(INK_INDIGO, INK_ACCENT, accentMix);
  vec3 darkInk = mix(vec3(1.0), vec3(1.0, 0.72, 0.44), armC.y * isHand);
  vColor = mix(darkInk, lightInk, uLightTheme);

  float sizeScale = mix(0.0052, 0.0064, uLightTheme);
  float bodySize = max(1.0, uSize * sizeScale * (0.82 + 0.62 * light) * persp * (0.72 + 0.52 * aSeed.y) * (1.0 + isRing * (1.0 + 3.0 * isDisc)));
  float fxSize = uDpr * (1.0 + 0.8 * aSeed.y);
  gl_PointSize = mix(bodySize, max(bodySize, fxSize), isHand * max(max(lineW, ringW), dusty));
  gl_PointSize = mix(gl_PointSize, fxSize, hugW);
  vAlpha = clamp(light, 0.0, mix(1.0, 0.92, uLightTheme));
}
`;

const FRAG = `
precision mediump float;
varying float vAlpha;
varying vec3 vColor;

void main() {
  float d = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.22, d) * vAlpha;
  gl_FragColor = vec4(vColor * a, a);
}
`;

const PATTERNS = {
  listening: "uListen",
  thinking: "uThink",
  research: "uGrid",
  review: "uRows",
  analyse: "uBars",
  voice: "uVoice",
  reading: "uEyes",
  halo: "uHalo",
  speaking: "uSpeak",
  error: "uGlitch",
  asleep: "uSleep",
  streaming: "uShed",
} as const;

type PatternState = keyof typeof PATTERNS;

const POSE: Partial<
  Record<FigureState, { yaw: number; pitch: number; roll: number; follow: number }>
> = {
  listening: { yaw: 0, pitch: 0.16, roll: 0, follow: 0.5 },
  thinking: { yaw: 0.34, pitch: -0.16, roll: 0, follow: 0.15 },
  voice: { yaw: 0, pitch: 0.05, roll: 0.12, follow: 0.2 },
  reading: { yaw: 0, pitch: 0.1, roll: 0, follow: 0.45 },
  halo: { yaw: 0, pitch: -0.06, roll: 0, follow: 0.6 },
  error: { yaw: 0, pitch: 0.04, roll: -0.1, follow: 0.3 },
  asleep: { yaw: 0, pitch: 0.34, roll: 0.1, follow: 0 },
  streaming: { yaw: 0.25, pitch: -0.04, roll: 0, follow: 0.3 },
};
const REST = { yaw: 0, pitch: 0, roll: 0, follow: 1 };

interface FigureEngine {
  setState(state: FigureState): void;
  ripple(strength: number): void;
  setHaloStyle(index: number): void;
  pulse(): void;
  refresh(): void;
  setFrame(width: number, height: number, cx: number, cy: number, unit: number): void;
  destroy(): void;
}

interface PointerState {
  x: number;
  y: number;
  on: boolean;
}

interface Rig {
  x: number;
  y: number;
  u: number;
  yaw: number;
  pitch: number;
  roll: number;
  occL: number;
  occT: number;
  occR: number;
  occB: number;
  occOn: number;
  occInset: number;
  hug: number;
  hugL: number;
  hugT: number;
  hugR: number;
  hugB: number;
  hugScan: number;
  hugScanY: number;
  hugFlow: number;
  hugRad: number;
  rReach: number;
  rHx: number;
  rHy: number;
  rBend: number;
  rEx: number;
  rEy: number;
  rLine: number;
  rRing: number;
  rRectL: number;
  rRectT: number;
  rRectR: number;
  rRectB: number;
  rDust: number;
  rWarm: number;
  rOcclude: number;
  lReach: number;
  lHx: number;
  lHy: number;
  lBend: number;
  lEx: number;
  lEy: number;
  lLine: number;
  lRing: number;
  lRectL: number;
  lRectT: number;
  lRectR: number;
  lRectB: number;
  lDust: number;
  lWarm: number;
  lOcclude: number;
}

interface MouthShape {
  open: number;
  wide: number;
}

interface Options {
  reduced: boolean;
  theme: "light" | "dark";
  pointer: { readonly current: PointerState };
  level: { readonly current: number };
  mouth?: { readonly current: MouthShape | null };
  rig?: { readonly current: Rig | null };
}

function compile(gl: WebGLRenderingContext, type: number, source: string) {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

function createFigure(
  canvas: HTMLCanvasElement,
  { reduced, theme, pointer, level, rig, mouth }: Options,
): FigureEngine | null {
  let gl: WebGLRenderingContext | null = null;
  try {
    gl = canvas.getContext("webgl", {
      alpha: true,
      antialias: false,
      premultipliedAlpha: true,
    });
  } catch {
    return null;
  }
  if (!gl) return null;

  const vert = compile(gl, gl.VERTEX_SHADER, VERT);
  const frag = compile(gl, gl.FRAGMENT_SHADER, FRAG);
  if (!vert || !frag) {
    if (vert) gl.deleteShader(vert);
    if (frag) gl.deleteShader(frag);
    return null;
  }

  const program = gl.createProgram();
  if (!program) {
    gl.deleteShader(vert);
    gl.deleteShader(frag);
    return null;
  }
  gl.attachShader(program, vert);
  gl.attachShader(program, frag);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    gl.deleteShader(vert);
    gl.deleteShader(frag);
    return null;
  }
  gl.useProgram(program);

  const surface = window.innerWidth < 640 ? 30000 : 65000;
  const eyes = 2400;
  const rings = 18000;
  const tube = 3600;
  const handGrains = 5000;
  const limbs = 2 * (tube + handGrains);
  const count = surface + eyes + rings + limbs;
  const limbStart = surface + eyes + rings;

  const bust = buildBust(surface);
  const eyeShape = buildEyes(eyes);
  const target = {
    pos: new Float32Array(count * 3),
    nor: new Float32Array(count * 3),
  };
  target.pos.set(bust.pos);
  target.pos.set(eyeShape.pos, surface * 3);
  target.nor.set(bust.nor);
  target.nor.set(eyeShape.nor, surface * 3);
  for (let i = surface + eyes; i < limbStart; i++) {
    target.pos[i * 3 + 1] = BUST_LIFT + 0.86;
    target.nor[i * 3 + 1] = 1;
  }

  const kind = new Float32Array(count);
  kind.fill(1, surface, surface + eyes);
  kind.fill(2, surface + eyes, limbStart);

  const arm = new Float32Array(count * 3);
  for (let side = 0; side < 2; side++) {
    const base = limbStart + side * (tube + handGrains);
    for (let i = 0; i < tube + handGrains; i++) {
      const at = base + i;
      const isHand = i >= tube;
      kind[at] = isHand ? 4 : 3;
      arm[at * 3] = isHand ? (i - tube + Math.random()) / handGrains : Math.random();
      arm[at * 3 + 1] = Math.random();
      arm[at * 3 + 2] = side;
      const a = Math.random() * Math.PI * 2;
      target.nor[at * 3] = Math.cos(a);
      target.nor[at * 3 + 1] = Math.sin(a);
    }
  }

  const pos = new Float32Array(count * 3);
  const nor = new Float32Array(count * 3);
  const vel = new Float32Array(count * 3);
  const stiff = new Float32Array(count);
  const introStiff = new Float32Array(count);
  const introDelay = new Float32Array(count);
  const seed = new Float32Array(count * 3);

  for (let i = 0; i < count; i++) {
    stiff[i] = 14 + Math.random() * 26;
    introStiff[i] = 6 + Math.pow(Math.random(), 1.35) * 18;
    for (let k = 0; k < 3; k++) seed[i * 3 + k] = Math.random();
  }

  nor.set(target.nor);
  let introTime = reduced ? 10 : 0;
  let introWeight = reduced ? 0 : 1;

  if (reduced) {
    pos.set(target.pos);
  } else {
    // Cinematic full-screen scatter with polar-elliptical feathering + Gaussian depth
    // and tangential swirl velocity so particles sweep gracefully from every corner
    // of the viewport into the sculpted humanoid (zero box edges or flat ceilings).
    const gauss = () => {
      const u = Math.max(1e-6, Math.random());
      const v = Math.random();
      return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
    };
    for (let i = 0; i < count; i++) {
      const j = i * 3;
      let dx: number;
      let dy: number;
      let dz: number;
      if (Math.random() < 0.7) {
        const theta = Math.random() * Math.PI * 2;
        const rx = 2.4 + Math.random() * 5.2;
        const ry = 1.6 + Math.random() * 3.4;
        dx = Math.cos(theta) * rx + gauss() * 0.75;
        dy = Math.sin(theta) * ry + gauss() * 0.55;
        dz = clamp(gauss() * 1.2, -2.2, 2.2);
      } else {
        const spread = 0.65 + Math.random() * 2.2;
        dx = gauss() * spread * 1.4;
        dy = gauss() * spread * 0.95;
        dz = clamp(gauss() * 1.0, -2.0, 2.0);
      }
      pos[j] = (target.pos[j] ?? 0) + dx;
      pos[j + 1] = (target.pos[j + 1] ?? 0) + dy;
      pos[j + 2] = (target.pos[j + 2] ?? 0) + dz;

      const dist = Math.hypot(dx, dy) + 0.001;
      const swirlDir = Math.random() < 0.65 ? 1 : -1;
      const swirlSpeed = 0.45 + Math.random() * 1.15;
      vel[j] = (-dy / dist) * swirlSpeed * swirlDir + gauss() * 0.35;
      vel[j + 1] = (dx / dist) * swirlSpeed * swirlDir + gauss() * 0.25;
      vel[j + 2] = gauss() * 0.38;

      const distNorm = Math.min(1, Math.hypot(dx / 5.5, dy / 3.5));
      introDelay[i] = Math.random() * 0.42 + distNorm * (0.22 + Math.random() * 0.52);
    }
  }

  const createdBuffers: WebGLBuffer[] = [];
  const attribute = (name: string, data: Float32Array, usage: number, size = 3) => {
    const buffer = gl!.createBuffer();
    if (!buffer) return null;
    createdBuffers.push(buffer);
    const location = gl!.getAttribLocation(program, name);
    gl!.bindBuffer(gl!.ARRAY_BUFFER, buffer);
    gl!.bufferData(gl!.ARRAY_BUFFER, data, usage);
    gl!.enableVertexAttribArray(location);
    gl!.vertexAttribPointer(location, size, gl!.FLOAT, false, 0, 0);
    return buffer;
  };

  const posBuffer = attribute("aPos", pos, gl.DYNAMIC_DRAW);
  attribute("aNor", nor, gl.STATIC_DRAW);
  attribute("aSeed", seed, gl.STATIC_DRAW);
  attribute("aKind", kind, gl.STATIC_DRAW, 1);
  attribute("aArm", arm, gl.STATIC_DRAW);

  const uniform = (name: string) => gl!.getUniformLocation(program, name);
  const uCenter = uniform("uCenter");
  const uScale = uniform("uScale");
  const uSize = uniform("uSize");
  const uTime = uniform("uTime");
  const uBody = uniform("uBody");
  const uHead = uniform("uHead");
  const uRoll = uniform("uRoll");
  const uPointer = uniform("uPointer");
  const uRipple = uniform("uRipple");
  const uLevel = uniform("uLevel");
  const uMouth = uniform("uMouth");
  const uHaloStyle = uniform("uHaloStyle");
  const uArm = [
    "uArmA0",
    "uArmA1",
    "uArmB0",
    "uArmB1",
    "uArmC0",
    "uArmC1",
    "uRect0",
    "uRect1",
  ].map(uniform);
  const uOcc = uniform("uOcc");
  const uOccOn = uniform("uOccOn");
  const uHug = uniform("uHug");
  const uHugOn = uniform("uHugOn");
  const uHugFlow = uniform("uHugFlow");
  const uHugGain = uniform("uHugGain");
  const uPx = uniform("uPx");
  const uDpr = uniform("uDpr");
  const uDensity = uniform("uDensity");
  const uLightTheme = uniform("uLightTheme");
  const uIntro = uniform("uIntro");
  const patternNames = Object.keys(PATTERNS) as PatternState[];
  const patternUniforms = patternNames.map((name) => uniform(PATTERNS[name]));
  const weights = patternNames.map(() => 0);

  let hugPhase = 0;

  gl.disable(gl.DEPTH_TEST);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.clearColor(0, 0, 0, 0);
  gl.uniform1f(uLightTheme, theme === "light" ? 1 : 0);
  gl.uniform1f(uIntro, introWeight);

  let state: FigureState = "idle";
  let frame = { width: 0, height: 0, cx: 0, cy: 0, unit: 100 };
  let dpr = 1;
  let time = 0;

  let headYaw = 0;
  let headPitch = 0;
  let headRoll = 0;
  let follow = 1;
  let lookX = 0;
  let lookY = 0;
  let pointerX = 0;
  let pointerY = 0;
  let presence = 0;
  let rippleAge = 100;
  let rippleStrength = 0;
  let loud = 0;
  let positionsDirty = false;

  const step = (dt: number) => {
    const inIntro = introTime < 3.8;
    if (inIntro) {
      introTime += dt;
      const p = clamp((introTime - 0.5) / 2.5, 0, 1);
      introWeight = 1 - p * p * (3 - 2 * p);
    } else {
      introWeight = 0;
    }

    const settleDamp = Math.exp(-dt * 7);
    const introDamp = Math.exp(-dt * 4.6);
    const driftDamp = Math.exp(-dt * 1.35);
    const tp = target.pos;
    for (let i = 0; i < count; i++) {
      let k: number;
      let damp: number;
      if (!inIntro) {
        k = (stiff[i] ?? 0) * dt;
        damp = settleDamp;
      } else if (introTime < (introDelay[i] ?? 0)) {
        k = (introStiff[i] ?? 0) * 0.08 * dt;
        damp = driftDamp;
      } else {
        k = (introStiff[i] ?? 0) * dt;
        damp = introDamp;
      }
      for (let j = i * 3, end = j + 3; j < end; j++) {
        const curPos = pos[j] ?? 0;
        const v = ((vel[j] ?? 0) + ((tp[j] ?? 0) - curPos) * k) * damp;
        vel[j] = v;
        const next = Math.fround(curPos + v * dt);
        positionsDirty ||= next !== curPos;
        pos[j] = next;
      }
    }

    const ease = Math.min(1, dt * 2.6);
    patternNames.forEach((name, i) => {
      const w = weights[i] ?? 0;
      weights[i] = w + ((state === name ? 1 : 0) - w) * ease;
    });
    const pose = POSE[state] ?? REST;
    headYaw += (pose.yaw - headYaw) * ease;
    headPitch += (pose.pitch - headPitch) * ease;
    headRoll += (pose.roll - headRoll) * ease;
    follow += (pose.follow - follow) * ease;

    const heard = state === "voice" ? clamp(level.current, 0, 1) : 0;
    loud += (heard - loud) * Math.min(1, dt * (heard > loud ? 20 : 6));

    const { x, y, on } = pointer.current;
    const rect = on ? canvas.getBoundingClientRect() : undefined;
    const ux = rect ? (x - rect.left - frame.cx) / frame.unit : 0;
    const uy = rect ? -(y - rect.top - frame.cy) / frame.unit : 0;
    presence += ((on ? 1 : 0) - presence) * Math.min(1, dt * 5);
    if (on) {
      const quick = Math.min(1, dt * 12);
      pointerX += (ux - pointerX) * quick;
      pointerY += (uy - pointerY) * quick;
    }
    const lazy = Math.min(1, dt * 3);
    lookX += ((on ? clamp(ux / 3.5, -1, 1) : 0) - lookX) * lazy;
    lookY += ((on ? clamp(-uy / 3, -1, 1) : 0) - lookY) * lazy;

    rippleAge += dt;
  };

  const place = () => {
    const r = rig?.current;
    if (r) {
      frame.cx = r.x;
      frame.cy = r.y;
      frame.unit = Math.max(1, r.u);
    }
    const { width, height, cx, cy, unit } = frame;
    gl!.uniform2f(uCenter, (cx / width) * 2 - 1, 1 - (cy / height) * 2);
    gl!.uniform2f(uScale, (unit * 2) / width, (unit * 2) / height);
    // Keep unit * dpr here; vertex shader applies light/dark grain size ratio cleanly.
    gl!.uniform1f(uSize, Math.max(1, unit) * dpr);
    gl!.uniform1f(uPx, 1 / unit);
    gl!.uniform1f(uDpr, dpr);
    gl!.uniform1f(uDensity, clamp((unit / 150) ** 0.9, 0.22, 1));

    const ux = (px: number) => (px - cx) / unit;
    const uy = (py: number) => -(py - cy) / unit;
    if (!r) {
      for (const location of uArm) gl!.uniform4f(location, 0, 0, 0, 0);
      gl!.uniform2f(uOccOn, 0, 0);
      gl!.uniform3f(uHugOn, 0, 0, 0);
      gl!.uniform3f(uHugFlow, 0, 0, 14 / unit);
      return;
    }
    (["r", "l"] as const).forEach((p, i) => {
      const v = (k: string) => (r as unknown as Record<string, number>)[p + k] ?? 0;
      gl!.uniform4f(uArm[i] ?? null, ux(v("Hx")), uy(v("Hy")), v("Reach"), v("Bend"));
      gl!.uniform4f(uArm[2 + i] ?? null, ux(v("Ex")), uy(v("Ey")), v("Line"), v("Ring"));
      gl!.uniform4f(uArm[4 + i] ?? null, v("Dust"), v("Warm"), v("Occlude"), 0);
      gl!.uniform4f(
        uArm[6 + i] ?? null,
        ux(v("RectL")),
        uy(v("RectT")),
        ux(v("RectR")),
        uy(v("RectB")),
      );
    });
    gl!.uniform4f(uOcc, ux(r.occL), uy(r.occT), ux(r.occR), uy(r.occB));
    gl!.uniform2f(uOccOn, r.occOn, r.occInset / unit);
    gl!.uniform4f(uHug, ux(r.hugL), uy(r.hugT), ux(r.hugR), uy(r.hugB));
    gl!.uniform3f(uHugOn, r.hug, r.hugScan, uy(r.hugScanY));
    gl!.uniform3f(uHugFlow, r.hugFlow ?? 0, hugPhase, (r.hugRad ?? 14) / unit);
    gl!.uniform1f(uHugGain, HUG_GAIN);
  };

  let destroyed = false;

  const draw = () => {
    if (destroyed || !frame.width || gl!.isContextLost()) return;
    gl!.clear(gl!.COLOR_BUFFER_BIT);
    place();
    gl!.uniform1f(uTime, time);
    gl!.uniform1f(uIntro, introWeight);
    const r = rig?.current;
    gl!.uniform2f(
      uHead,
      headYaw + lookX * 0.5 * follow + (r?.yaw ?? 0),
      headPitch + lookY * 0.24 * follow + (r?.pitch ?? 0),
    );
    gl!.uniform2f(
      uBody,
      lookX * 0.12 * follow + Math.sin(time * 0.4) * 0.05,
      lookY * 0.05 * follow + Math.sin(time * 0.31) * 0.02,
    );
    gl!.uniform1f(uRoll, headRoll + (r?.roll ?? 0));
    gl!.uniform1f(uLevel, loud);
    const lipsNow = mouth?.current;
    gl!.uniform2f(
      uMouth,
      lipsNow ? clamp(lipsNow.open, 0, 1) : -1,
      lipsNow ? lipsNow.wide : 1,
    );
    gl!.uniform3f(uPointer, pointerX, pointerY, presence);
    gl!.uniform2f(uRipple, rippleAge, rippleStrength);
    patternUniforms.forEach((location, i) =>
      gl!.uniform1f(location, weights[i] ?? 0),
    );
    if (posBuffer && positionsDirty) {
      gl!.bindBuffer(gl!.ARRAY_BUFFER, posBuffer);
      gl!.bufferSubData(gl!.ARRAY_BUFFER, 0, pos);
      positionsDirty = false;
    }
    gl!.drawArrays(gl!.POINTS, 0, count);
  };

  let raf = 0;
  let last = 0;
  const tick = (now: number) => {
    if (destroyed) return;
    const dt = Math.min(0.033, Math.max(0.001, (now - last) / 1000));
    last = now;
    time += dt;
    hugPhase += dt * clamp(rig?.current?.hugFlow ?? 0, 0, 1);
    step(dt);
    draw();
    raf = requestAnimationFrame(tick);
  };
  const start = () => {
    if (destroyed || raf || reduced) return;
    last = performance.now();
    raf = requestAnimationFrame(tick);
  };
  const stop = () => {
    if (raf) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
  };
  let onScreen = true;
  let tabVisible = typeof document === "undefined" ? true : document.visibilityState === "visible";
  const syncLoop = () => {
    if (onScreen && tabVisible) start();
    else stop();
  };
  const watcher = new IntersectionObserver(([entry]) => {
    onScreen = Boolean(entry?.isIntersecting);
    syncLoop();
  });
  watcher.observe(canvas);
  const handleVisibilityChange = () => {
    tabVisible = document.visibilityState === "visible";
    syncLoop();
  };
  document.addEventListener("visibilitychange", handleVisibilityChange);

  return {
    setState(next) {
      state = next;
      if (!reduced) return;
      patternNames.forEach((name, i) => (weights[i] = next === name ? 1 : 0));
      const pose = POSE[next] ?? REST;
      headYaw = pose.yaw;
      headPitch = pose.pitch;
      headRoll = pose.roll;
      draw();
    },

    setHaloStyle(index) {
      if (destroyed || gl!.isContextLost()) return;
      gl!.uniform1f(uHaloStyle, index);
      if (reduced) draw();
    },

    ripple(strength) {
      if (reduced) return;
      rippleAge = 0;
      rippleStrength = strength;
    },

    refresh() {
      draw();
    },

    pulse() {
      if (reduced) return;
      const tn = target.nor;
      for (let i = 0; i < count; i++) {
        const kick = 0.5 + Math.random() * 1.1;
        for (let j = i * 3, end = j + 3; j < end; j++) {
          vel[j] = (vel[j] ?? 0) + (tn[j] ?? 0) * kick;
        }
      }
    },

    setFrame(width, height, cx, cy, unit) {
      if (destroyed) return;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, Math.round(width * dpr));
      const h = Math.max(1, Math.round(height * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        gl!.viewport(0, 0, w, h);
      }
      frame = { width, height, cx, cy, unit };
      draw();
    },

    destroy() {
      destroyed = true;
      stop();
      watcher.disconnect();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      if (!gl!.isContextLost()) {
        createdBuffers.forEach((buffer) => gl!.deleteBuffer(buffer));
        gl!.deleteProgram(program);
        gl!.deleteShader(vert);
        gl!.deleteShader(frag);
      }
    },
  };
}

/* ───────────────────────── Static Fallback ───────────────────────── */

/**
 * Deterministic stippled SVG silhouette shown when WebGL is unavailable or its
 * context is lost, preserving the serene indigo presence on #FBF2D5.
 */
function StaticBustFallback() {
  const dots: Array<{ cx: number; cy: number; r: number; opacity: number }> = [];
  const rand = mulberry(42);
  for (let i = 0; i < 620; i++) {
    const y = BUST_BOTTOM + 0.15 + rand() * (BUST_TOP - BUST_BOTTOM - 0.15);
    const { rx } = section(y);
    if (rx <= 0.01) continue;
    // Bias density gently toward the outer contour to echo the WebGL rim shading.
    const u = Math.pow(rand(), 0.45) * (rand() < 0.5 ? -1 : 1);
    const x = u * rx;
    const edgeBoost = 0.25 + 0.75 * Math.abs(u);
    const hemFade = smooth(-0.98, -0.25, y);
    const opacity = clamp01(edgeBoost * hemFade * (0.28 + rand() * 0.45));
    if (opacity < 0.05) continue;
    dots.push({
      cx: 120 + x * 90,
      cy: 124 - (y + BUST_LIFT) * 90,
      r: 0.7 + rand() * 0.85,
      opacity: Number(opacity.toFixed(2)),
    });
  }

  return (
    <svg
      viewBox="0 0 240 240"
      fill="none"
      aria-hidden="true"
      data-testid="particle-agent-fallback"
      className="h-full w-auto max-w-full select-none"
    >
      <defs>
        <linearGradient id="unrendered-bust-fade" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#353D6A" stopOpacity="0.92" />
          <stop offset="68%" stopColor="#353D6A" stopOpacity="0.72" />
          <stop offset="100%" stopColor="#353D6A" stopOpacity="0" />
        </linearGradient>
      </defs>
      <g fill="url(#unrendered-bust-fade)">
        {dots.map((dot, idx) => (
          <circle
            key={idx}
            cx={dot.cx.toFixed(1)}
            cy={dot.cy.toFixed(1)}
            r={dot.r.toFixed(2)}
            fillOpacity={dot.opacity}
          />
        ))}
      </g>
    </svg>
  );
}

/* ───────────────────────────── React ───────────────────────────── */

const REDUCED_QUERY = "(prefers-reduced-motion: reduce)";

function subscribeReduced(onChange: () => void) {
  const query = window.matchMedia(REDUCED_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

function useReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeReduced,
    () => window.matchMedia(REDUCED_QUERY).matches,
    () => false,
  );
}

export type ParticleAgentState = Exclude<FigureState, "halo">;

export const PARTICLE_AGENT_STATES: {
  id: ParticleAgentState;
  label: string;
  note: string;
}[] = [
  { id: "idle", label: "Idle", note: "At rest. Looks at the cursor; particles part around it." },
  { id: "listening", label: "Listening", note: "Head dips forward and the face deepens gently." },
  { id: "thinking", label: "Thinking", note: "Looks up and away. Bands sweep across the figure." },
  { id: "voice", label: "Voice", note: "Rings spread from both ears, pulsing with the voice." },
  { id: "research", label: "Research", note: "A turning grid of latitude and longitude." },
  { id: "review", label: "Review", note: "A beam sweeps down the face, leaving lines behind it." },
  { id: "analyse", label: "Analyse", note: "Columns rise and fall through the chest." },
  { id: "reading", label: "Reading", note: "Two eyes open, blink, and scan." },
  { id: "speaking", label: "Speaking", note: "A voice line opens into a waveform." },
  { id: "streaming", label: "Streaming", note: "Particles drift from both sides of the head." },
  { id: "error", label: "Error", note: "Slices of the figure slip sideways." },
  { id: "asleep", label: "Asleep", note: "Head dropped, dimmed, breathing slowly." },
];

const UNITS_PER_SLOT = 2.25;

export interface ParticleAgentProps {
  /** Real application-driven agent state. Changes cross-fade smoothly. */
  state?: ParticleAgentState;
  /** Color theme; defaults to "light" (#353D6A indigo on warm parchment). */
  theme?: "light" | "dark";
  /** Loudness 0..1 for the "voice" state. */
  level?: number;
  /** Turn the head gently toward the cursor while idle. Default true. */
  followCursor?: boolean;
  /** Layout classes for the non-interactive outer stage. */
  className?: string;
  /** Optional class controlling the inner figure framing slot. */
  slotClassName?: string;
  /** Optional external anchor element to position the bust inside a full-viewport canvas. */
  anchorRef?: RefObject<HTMLElement | null>;
  /** Testing hook to verify the static fallback when WebGL is unavailable. */
  forceFallback?: boolean;
}

export function ParticleAgent({
  state = "idle",
  theme = "light",
  level,
  followCursor = true,
  className,
  slotClassName = "h-[82%] w-full",
  anchorRef,
  forceFallback = false,
}: ParticleAgentProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const slot = useRef<HTMLDivElement>(null);
  const engine = useRef<FigureEngine | null>(null);
  const pointer = useRef<PointerState>({ x: 0, y: 0, on: false });
  const loudness = useRef(0);
  const reduced = useReducedMotion();
  const [webglUnavailable, setWebglUnavailable] = useState(false);

  const showFallback = forceFallback || webglUnavailable;

  useEffect(() => {
    if (forceFallback) return;
    const el = canvas.current;
    const home = anchorRef?.current ?? slot.current;
    if (!el || !home) return;

    const handleContextLost = (event: Event) => {
      event.preventDefault();
      setWebglUnavailable(true);
    };
    const handleContextRestored = () => {
      setWebglUnavailable(false);
    };
    el.addEventListener("webglcontextlost", handleContextLost);
    el.addEventListener("webglcontextrestored", handleContextRestored);

    const figure = createFigure(el, {
      reduced,
      theme,
      pointer,
      level: loudness,
    });
    if (!figure) {
      queueMicrotask(() => setWebglUnavailable(true));
      return () => {
        el.removeEventListener("webglcontextlost", handleContextLost);
        el.removeEventListener("webglcontextrestored", handleContextRestored);
      };
    }

    engine.current = figure;
    queueMicrotask(() => setWebglUnavailable((prev) => (prev ? false : prev)));

    const measure = () => {
      const c = el.getBoundingClientRect();
      const targetEl = anchorRef?.current ?? slot.current;
      if (!targetEl) return;
      const s = targetEl.getBoundingClientRect();
      if (!c.width || !c.height || !s.height) return;
      figure.setFrame(
        c.width,
        c.height,
        s.left - c.left + s.width / 2,
        s.top - c.top + s.height / 2,
        Math.max(1, s.height / UNITS_PER_SLOT),
      );
    };
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    observer.observe(home);
    measure();

    return () => {
      observer.disconnect();
      el.removeEventListener("webglcontextlost", handleContextLost);
      el.removeEventListener("webglcontextrestored", handleContextRestored);
      figure.destroy();
      engine.current = null;
    };
  }, [anchorRef, forceFallback, reduced, theme]);

  useEffect(() => {
    engine.current?.setState(state);
  }, [state, reduced, webglUnavailable]);

  useEffect(() => {
    if (state !== "voice") {
      loudness.current = 0;
      return;
    }
    if (level !== undefined) {
      loudness.current = level;
      return;
    }
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = (now - start) / 1000;
      const phrase = Math.max(0, Math.sin(t * 1.3)) ** 0.4;
      const syllable = 0.5 + 0.5 * Math.sin(t * 17 + Math.sin(t * 5.3) * 2);
      loudness.current = 0.12 + 0.55 * phrase * syllable;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [state, level]);

  const resting = followCursor && state === "idle";
  useEffect(() => {
    if (!resting) {
      pointer.current = { ...pointer.current, on: false };
      return;
    }
    const handlePointerMove = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      pointer.current = { x: event.clientX, y: event.clientY, on: true };
    };
    const handlePointerLeave = () => {
      pointer.current = { ...pointer.current, on: false };
    };
    window.addEventListener("pointermove", handlePointerMove, { passive: true });
    document.documentElement.addEventListener("pointerleave", handlePointerLeave);
    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      document.documentElement.removeEventListener("pointerleave", handlePointerLeave);
    };
  }, [resting]);

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none select-none overflow-hidden bg-transparent ${className ?? "relative h-[440px] w-full"}`}
    >
      <div className="relative h-full w-full">
        {!showFallback ? (
          <canvas
            ref={canvas}
            data-testid="particle-agent-canvas"
            data-agent-state={state}
            data-reduced-motion={reduced ? "true" : "false"}
            className="pointer-events-none absolute inset-0 h-full w-full"
          />
        ) : null}
        <div className="absolute inset-0 grid place-items-center">
          <div ref={slot} className={`${slotClassName} flex items-center justify-center`}>
            {showFallback ? <StaticBustFallback /> : null}
          </div>
        </div>
      </div>
    </div>
  );
}
