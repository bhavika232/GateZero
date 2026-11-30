// The homepage's live scene: a 3D zero that works as a gate.
//
// Calls (blue) stream toward the zero. Most pass through the opening and turn green.
// The rest strike the ring, turn pink and scatter. It is an illustration, not real traffic.
//
// How the 3D works, with no library:
//   1. Every point has (x, y, z) coordinates in the gate's own space. The ring lies in the
//      x/y plane and its opening faces along z, the direction the calls travel.
//   2. Each frame we rotate all points (yaw around the vertical axis, then a little pitch).
//   3. We project to the screen with perspective: things nearer the camera are drawn larger.
//   4. Dots are drawn with additive blending, so overlapping light adds up to a glow.

import { useEffect, useRef } from 'react';

const BLUE = [61, 155, 255];
const GREEN = [43, 240, 160];
const PINK = [255, 61, 154];

const RING_X = 1.12; // half-width of the zero
const RING_Y = 1.58; // half-height of the zero
const TUBE = 0.2; // thickness of the stroke
const RING_POINTS = 3800;
const COLOUR_BANDS = 48;

const CAMERA = 7.5; // distance from the camera to the centre of the gate
const TRAVEL = 7; // how far before and after the gate the calls are visible
const BASE_YAW = 0.82; // the gate is turned so calls cross the screen left to right
const BASE_PITCH = -0.08;
const SPAWN_PER_SECOND = 26;
const BLOCKED_SHARE = 0.3;

const mix = (a, b, t) => a + (b - a) * t;
const smooth = (t) => t * t * (3 - 2 * t);

function mixColour(from, to, t) {
  return [mix(from[0], to[0], t), mix(from[1], to[1], t), mix(from[2], to[2], t)];
}

const rgb = (c) => `rgb(${c[0] | 0}, ${c[1] | 0}, ${c[2] | 0})`;

/** Blue to pink to green and back to blue, as `t` goes from 0 to 1. */
function paletteAt(t) {
  const wrapped = ((t % 1) + 1) % 1;
  const scaled = wrapped * 3;
  const stops = [BLUE, PINK, GREEN, BLUE];
  const index = Math.floor(scaled);
  return mixColour(stops[index], stops[index + 1], smooth(scaled - index));
}

function buildRing() {
  const points = [];
  for (let i = 0; i < RING_POINTS; i += 1) {
    const u = Math.random() * Math.PI * 2; // position around the zero
    const v = Math.random() * Math.PI * 2; // position around the stroke
    const cx = RING_X * Math.cos(u);
    const cy = RING_Y * Math.sin(u);
    // Outward direction of an ellipse at angle u.
    let nx = RING_Y * Math.cos(u);
    let ny = RING_X * Math.sin(u);
    const length = Math.hypot(nx, ny);
    nx /= length;
    ny /= length;
    points.push({
      x: cx + TUBE * Math.cos(v) * nx,
      y: cy + TUBE * Math.cos(v) * ny,
      z: TUBE * Math.sin(v),
      band: Math.floor((u / (Math.PI * 2)) * COLOUR_BANDS),
      size: 0.55 + Math.random() * 0.8,
    });
  }
  return points;
}

function spawnCall() {
  const blocked = Math.random() < BLOCKED_SHARE;
  const startAngle = Math.random() * Math.PI * 2;
  const startRadius = 0.4 + Math.random() * 2.4;
  const targetAngle = Math.random() * Math.PI * 2;
  // Allowed calls aim inside the opening. Blocked calls aim at the ring itself.
  const reach = blocked ? 1 : 0.62 * Math.sqrt(Math.random());
  const inner = blocked ? 0 : TUBE;
  return {
    blocked,
    state: 'incoming', // incoming -> through | hit
    z: -TRAVEL,
    speed: 2.3 + Math.random() * 1.4,
    sx: Math.cos(startAngle) * startRadius,
    sy: Math.sin(startAngle) * startRadius * 0.8,
    tx: Math.cos(targetAngle) * (RING_X - inner) * reach,
    ty: Math.sin(targetAngle) * (RING_Y - inner) * reach,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    life: 1,
    px: null,
    py: null,
  };
}

export default function ZeroGate({ className = '' }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas.getContext('2d');
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const ring = buildRing();
    let calls = [];
    let width = 0;
    let height = 0;
    let centreX = 0;
    let centreY = 0;
    let unit = 1; // pixels per scene unit at the gate's distance
    let frame = 0;
    let visible = true;
    let lastTime = 0;
    let clock = 0;
    let spawnDebt = 0;
    let flash = 0; // brightens the ring briefly when a call is blocked
    const pointer = { x: 0, y: 0, easedX: 0, easedY: 0 };

    function resize() {
      const box = canvas.getBoundingClientRect();
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      width = box.width;
      height = box.height;
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      const wide = width > 900;
      centreX = wide ? width * 0.7 : width * 0.5;
      centreY = wide ? height * 0.5 : height * 0.3;
      unit = wide ? Math.min(height * 0.2, width * 0.13) : Math.min(height * 0.13, width * 0.2);
      if (reduced) draw();
    }

    function project(x, y, z, yaw, pitch) {
      const cosYaw = Math.cos(yaw);
      const sinYaw = Math.sin(yaw);
      const x1 = x * cosYaw + z * sinYaw;
      const z1 = -x * sinYaw + z * cosYaw;
      const cosPitch = Math.cos(pitch);
      const sinPitch = Math.sin(pitch);
      const y2 = y * cosPitch - z1 * sinPitch;
      const z2 = y * sinPitch + z1 * cosPitch;
      const depth = CAMERA - z2;
      if (depth < 0.6) return null; // behind or too close to the camera
      const scale = CAMERA / depth;
      return { sx: centreX + x1 * unit * scale, sy: centreY - y2 * unit * scale, scale, depth };
    }

    function step(dt) {
      clock += dt;
      flash = Math.max(0, flash - dt * 2.5);
      pointer.easedX += (pointer.x - pointer.easedX) * Math.min(1, dt * 3);
      pointer.easedY += (pointer.y - pointer.easedY) * Math.min(1, dt * 3);

      spawnDebt += dt * SPAWN_PER_SECOND;
      while (spawnDebt >= 1) {
        calls.push(spawnCall());
        spawnDebt -= 1;
      }

      for (const call of calls) {
        if (call.state === 'hit') {
          call.x += call.vx * dt;
          call.y += call.vy * dt;
          call.z += call.vz * dt;
          call.vx *= 0.94;
          call.vy *= 0.94;
          call.vz *= 0.94;
          call.life -= dt * 1.1;
          continue;
        }
        call.z += call.speed * dt;
        if (call.z < 0) {
          const approach = smooth((call.z + TRAVEL) / TRAVEL);
          call.x = mix(call.sx, call.tx, approach);
          call.y = mix(call.sy, call.ty, approach);
        } else if (call.blocked) {
          // Struck the ring: stop, then scatter outward and back the way it came.
          call.state = 'hit';
          call.z = 0;
          call.x = call.tx;
          call.y = call.ty;
          const away = Math.hypot(call.tx, call.ty) || 1;
          const push = 0.5 + Math.random() * 0.9;
          call.vx = (call.tx / away) * push + (Math.random() - 0.5) * 0.5;
          call.vy = (call.ty / away) * push + (Math.random() - 0.5) * 0.5;
          call.vz = -(0.5 + Math.random() * 1.2);
          flash = Math.min(1, flash + 0.35);
        } else {
          call.state = 'through';
          const spread = 1 + call.z * 0.16;
          call.x = call.tx * spread;
          call.y = call.ty * spread;
          call.life = 1 - smooth(Math.min(1, call.z / TRAVEL));
        }
      }
      calls = calls.filter((call) => call.life > 0.02 && call.z < TRAVEL);
    }

    function draw() {
      const yaw = BASE_YAW + Math.sin(clock * 0.25) * 0.07 + pointer.easedX * 0.22;
      const pitch = BASE_PITCH + Math.cos(clock * 0.2) * 0.03 + pointer.easedY * 0.12;

      context.globalCompositeOperation = 'source-over';
      context.globalAlpha = 1;
      context.clearRect(0, 0, width, height);

      // A faint pool of light behind the gate so it doesn't float on pure black.
      const glowRadius = unit * 4.2;
      const glow = context.createRadialGradient(centreX, centreY, 0, centreX, centreY, glowRadius);
      glow.addColorStop(0, `rgba(61, 155, 255, ${0.1 + flash * 0.04})`);
      glow.addColorStop(0.5, 'rgba(255, 61, 154, 0.035)');
      glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      context.fillStyle = glow;
      context.fillRect(centreX - glowRadius, centreY - glowRadius, glowRadius * 2, glowRadius * 2);

      context.globalCompositeOperation = 'lighter';

      // The zero. Colour flows slowly around the ring.
      const bandColours = [];
      for (let band = 0; band < COLOUR_BANDS; band += 1) {
        bandColours.push(rgb(paletteAt(band / COLOUR_BANDS + clock * 0.03)));
      }
      for (const point of ring) {
        const p = project(point.x, point.y, point.z, yaw, pitch);
        if (!p) continue;
        const nearness = Math.min(1, Math.max(0, (CAMERA + 1.6 - p.depth) / 3.2));
        context.globalAlpha = Math.min(1, 0.18 + nearness * 0.6 + flash * 0.2);
        context.fillStyle = bandColours[point.band];
        const size = point.size * p.scale * (unit / 110 + 0.75);
        context.fillRect(p.sx - size / 2, p.sy - size / 2, size, size);
      }

      // The calls, each drawn as a short streak from where it was last frame.
      context.lineCap = 'round';
      for (const call of calls) {
        const p = project(call.x, call.y, call.z, yaw, pitch);
        if (!p) {
          call.px = null;
          continue;
        }
        let colour = BLUE;
        let alpha;
        if (call.state === 'hit') {
          colour = PINK;
          alpha = call.life;
        } else if (call.state === 'through') {
          colour = mixColour(BLUE, GREEN, smooth(Math.min(1, call.z / 0.7)));
          alpha = call.life;
        } else {
          alpha = smooth(Math.min(1, (call.z + TRAVEL) / 1.5)) * 0.85; // fade in at the start
        }
        const size = (call.state === 'hit' ? 2.2 + call.life * 2.4 : 2.1) * p.scale;
        context.globalAlpha = Math.max(0, Math.min(1, alpha));
        context.strokeStyle = rgb(colour);
        context.fillStyle = rgb(colour);
        const moved = call.px !== null && Math.hypot(p.sx - call.px, p.sy - call.py) > 0.5;
        if (moved && call.state !== 'hit') {
          context.lineWidth = size;
          context.beginPath();
          // Stretch the streak a little so fast calls read as lines of light.
          context.moveTo(p.sx - (p.sx - call.px) * 3, p.sy - (p.sy - call.py) * 3);
          context.lineTo(p.sx, p.sy);
          context.stroke();
        } else {
          context.beginPath();
          context.arc(p.sx, p.sy, size / 2, 0, Math.PI * 2);
          context.fill();
        }
        call.px = p.sx;
        call.py = p.sy;
      }
      context.globalAlpha = 1;
    }

    function loop(now) {
      const dt = Math.min(0.05, (now - lastTime) / 1000 || 0);
      lastTime = now;
      step(dt);
      draw();
      frame = requestAnimationFrame(loop);
    }

    function start() {
      if (frame || reduced) return;
      lastTime = performance.now();
      frame = requestAnimationFrame(loop);
    }

    function stop() {
      cancelAnimationFrame(frame);
      frame = 0;
    }

    function onPointerMove(event) {
      pointer.x = (event.clientX / window.innerWidth) * 2 - 1;
      pointer.y = (event.clientY / window.innerHeight) * 2 - 1;
    }

    // Fill the stream before the first frame so the scene never starts empty.
    for (let i = 0; i < 180; i += 1) step(1 / 30);

    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(canvas);
    resize();

    // Don't spend battery when the scene is scrolled away or the tab is hidden.
    const viewObserver = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible && !document.hidden) start();
      else stop();
    });
    viewObserver.observe(canvas);
    const onVisibility = () => {
      if (visible && !document.hidden) start();
      else stop();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pointermove', onPointerMove, { passive: true });

    if (reduced) draw();
    else start();

    return () => {
      stop();
      resizeObserver.disconnect();
      viewObserver.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pointermove', onPointerMove);
    };
  }, []);

  return <canvas ref={canvasRef} className={className} aria-hidden="true" />;
}
