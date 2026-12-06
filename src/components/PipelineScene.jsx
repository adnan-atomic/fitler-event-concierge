// Live 3D view of the pipeline: a miniature of Fitler Club's event spaces, with each
// event shown as a glowing orb that arcs into its suggested space (colour = stage).
// Loaded lazily; pauses off-screen; static for reduced-motion users.
import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { CSS2DRenderer, CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js';

// Fitler Club's Event Complex, laid out from the floor plan Fitler shared (rotated to fit the
// screen), plus the Level 2 event rooms on a raised deck behind it. Units are scene metres.
const ROOMS = [
  { id: 'ballroom', name: 'The Ballroom', x: -1.23, z: -1.04, w: 3.1, d: 1.94, h: 0.55 },
  { id: 'trophy', name: 'The Trophy Room', x: -0.93, z: 0.38, w: 3.22, d: 0.9, h: 0.5 },
  { id: 'mezzanine', name: 'Mezzanine', x: -0.27, z: 1.48, w: 2.05, d: 1.13, h: 0.22, y0: 0.5, minor: true },
  { id: 'foyer', name: 'Foyer', x: 1.23, z: -0.05, w: 1.09, d: 1.62, h: 0.16, minor: true },
  { id: 'restrooms', name: '', x: 0.86, z: -1.55, w: 1.03, d: 0.95, h: 0.16, minor: true },
  { id: 'boardroom', name: 'Boardroom', x: 1.6, z: -1.55, w: 0.4, d: 0.95, h: 0.3, minor: true },
  { id: 'vestibule', name: 'Vestibule', x: 1.37, z: 1.27, w: 0.8, d: 0.89, h: 0.16, minor: true },
  { id: 'garden', name: 'The Garden', x: 2.29, z: -0.15, w: 0.98, d: 3.8, h: 0.05, garden: true },
  // Level 2, on a raised deck beside the Event Complex
  { id: 'founders', name: 'Founders Room', x: -4.0, z: -1.90, w: 0.9, d: 0.6, h: 0.3, y0: 1.0 },
  { id: 'chefs', name: "Chef's Table", x: -4.0, z: -1.14, w: 0.9, d: 0.6, h: 0.3, y0: 1.0 },
  { id: 'screening', name: 'Screening Room', x: -4.0, z: -0.38, w: 0.9, d: 0.6, h: 0.3, y0: 1.0 },
  { id: 'backbar', name: 'Back Bar', x: -4.0, z: 0.38, w: 0.9, d: 0.6, h: 0.3, y0: 1.0 },
  { id: 'gallery', name: 'Gallery', x: -4.0, z: 1.14, w: 0.9, d: 0.6, h: 0.3, y0: 1.0 },
  { id: 'terrace', name: 'Terrace & Balcony', x: -4.0, z: 1.90, w: 0.9, d: 0.6, h: 0.3, y0: 1.0 },
];
const BOOKABLE = ROOMS.filter((r) => !r.minor);

const STAGE_COLOR = {
  inquiry: 0x101B28, replied: 0x101B28, proposal_sent: 0xD98D31,
  concierge_sent: 0x5290A9, intake_complete: 0x5290A9, in_review: 0x5290A9,
  guide_shared: 0x86977F,
};

function glowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.25, 'rgba(255,255,255,.55)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export default function PipelineScene({ events = [] }) {
  const ref = useRef(null);
  const key = events.map((e) => `${e.id}:${e.status}:${e.space || ''}`).join('|');

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
    } catch {
      return undefined;
    }
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;
    el.appendChild(renderer.domElement);
    const labels = new CSS2DRenderer();
    labels.domElement.className = 'scene-labels';
    el.appendChild(labels.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
    scene.add(new THREE.HemisphereLight(0xFFFFFF, 0xD8D2CB, 1.3));
    const key = new THREE.DirectionalLight(0xffffff, 0.9);
    key.position.set(3, 6, 4);
    scene.add(key);
    const emberLight = new THREE.PointLight(0xFFF1E0, 2, 10);
    emberLight.position.set(-3, 2, 2);
    scene.add(emberLight);

    const world = new THREE.Group();
    scene.add(world);

    // Event Complex floor slab and the raised Level 2 deck, in the deck's ink-on-white palette.
    const slab = (w, d, y, z) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.1, d), new THREE.MeshStandardMaterial({ color: 0xF0EBDB, roughness: 0.9 }));
      m.position.set(0, y - 0.05, z);
      const e = new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry), new THREE.LineBasicMaterial({ color: 0x101B28, transparent: true, opacity: 0.8 }));
      e.position.copy(m.position);
      world.add(m, e);
    };
    slab(5.95, 4.4, 0, 0);
    { const m = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.08, 4.75), new THREE.MeshStandardMaterial({ color: 0xF0EBDB, roughness: 0.9 })); m.position.set(-4.0, 0.96, 0); const e = new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry), new THREE.LineBasicMaterial({ color: 0x101B28, transparent: true, opacity: 0.8 })); e.position.copy(m.position); world.add(m, e); }
    const grid = new THREE.GridHelper(5.8, 29, 0xDDD3B9, 0xE8E1CC);
    grid.position.y = 0.002;
    grid.scale.z = 4.3 / 5.8;
    world.add(grid);
    const tag = (text, cls, pos) => { const d = document.createElement('div'); d.className = cls; d.textContent = text; const o = new CSS2DObject(d); o.position.copy(pos); world.add(o); };
    tag('Level 2', 'level-label', new THREE.Vector3(-4.0, 1.05, 2.75));
    tag('Event Complex', 'level-label', new THREE.Vector3(0, 0.02, 2.6));

    // Rooms: translucent glass blocks with glowing edges and a lit roof.
    const rooms = {};
    for (const r of ROOMS) {
      const y0 = r.y0 || 0;
      const geo = new THREE.BoxGeometry(r.w - 0.06, r.h, r.d - 0.06);
      const mat = r.garden
        ? new THREE.MeshStandardMaterial({ color: 0xC9D3C3, roughness: 0.9 })
        : new THREE.MeshPhysicalMaterial({ color: r.minor ? 0xF7F4F0 : 0xFFFFFF, roughness: 0.5, transparent: true, opacity: r.minor ? 0.65 : 0.82 });
      const box = new THREE.Mesh(geo, mat);
      box.position.set(r.x, y0 + r.h / 2, r.z);
      const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color: r.garden ? 0x86977F : 0x101B28, transparent: true, opacity: r.minor ? 0.35 : 0.85 }));
      edges.position.copy(box.position);
      const roofMat = new THREE.MeshBasicMaterial({ color: 0x101B28, transparent: true, opacity: 0.0, depthWrite: false });
      const roof = new THREE.Mesh(new THREE.PlaneGeometry(r.w - 0.1, r.d - 0.1), roofMat);
      roof.rotation.x = -Math.PI / 2;
      roof.position.set(r.x, y0 + r.h + 0.004, r.z);
      world.add(box, edges, roof);
      if (r.name) {
        const div = document.createElement('div');
        div.className = r.minor ? 'room-label minor' : 'room-label';
        div.textContent = r.name;
        const label = new CSS2DObject(div);
        label.position.set(r.x, y0 + r.h + (r.minor ? 0.08 : 0.2), r.z);
        world.add(label);
      }
      // Soft column of colour that rises when an event lands in the room.
      const beamMat = new THREE.MeshBasicMaterial({ color: 0x101B28, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.2, 0.9, 20, 1, true), beamMat);
      beam.position.set(r.x, y0 + r.h + 0.45, r.z);
      world.add(beam);
      rooms[r.id] = { ...r, y0, roofMat, beamMat, edgeMat: edges.material, baseEdge: r.minor ? 0.35 : 0.85, pulse: 0 };
    }

    // One orb per event (or a few ambient ones when the pipeline is empty).
    const glow = glowTexture();
    const real = events.slice(0, 14);
    const stages = ['inquiry', 'concierge_sent', 'guide_shared'];
    const ambient = Array.from({ length: Math.max(0, 9 - real.length) }, (_, i) => ({ id: `a${i}`, status: stages[i % 3], space: BOOKABLE[(i * 2 + 1) % BOOKABLE.length].id, ambient: true }));
    const list = [...real, ...ambient];
    const orbs = list.map((ev, i) => {
      const color = new THREE.Color(STAGE_COLOR[ev.status] || 0x101B28);
      const core = new THREE.Mesh(new THREE.SphereGeometry(ev.ambient ? 0.05 : 0.075, 16, 16), new THREE.MeshBasicMaterial({ color }));
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color, transparent: true, opacity: 0.35, depthWrite: false }));
      halo.scale.setScalar(ev.ambient ? 0.42 : 0.62);
      core.add(halo);
      const trailN = 18;
      const trailGeo = new THREE.BufferGeometry();
      trailGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(trailN * 3), 3));
      const trail = new THREE.Line(trailGeo, new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.5 }));
      world.add(core, trail);
      const room = rooms[ev.space] || rooms[BOOKABLE[i % BOOKABLE.length].id];
      return { core, halo, trail, trailN, history: [], room, home: room, ambient: !!ev.ambient, color, phase: i / list.length + Math.random() * 0.12, curve: null, cycle: -1 };
    });

    const newCurve = (o) => {
      if (o.ambient) o.room = rooms[BOOKABLE[Math.floor(Math.random() * BOOKABLE.length)].id];
      const a = Math.random() * Math.PI * 2;
      const start = new THREE.Vector3(-0.6 + Math.cos(a) * 3.8, 1.4 + Math.random() * 0.6, Math.sin(a) * 2.6);
      const end = new THREE.Vector3(o.room.x, o.room.y0 + o.room.h + 0.07, o.room.z);
      const mid = start.clone().lerp(end, 0.5);
      mid.y = Math.max(2.1, end.y + 0.8) + Math.random() * 0.4;
      o.curve = new THREE.QuadraticBezierCurve3(start, mid, end);
      o.history = [];
    };

    // Ambient dust.
    const dustN = 140;
    const dustPos = new Float32Array(dustN * 3);
    for (let i = 0; i < dustN; i++) dustPos.set([(Math.random() - 0.5) * 8, Math.random() * 3.2, (Math.random() - 0.5) * 6], i * 3);
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
    const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ size: 0.025, color: 0x101B28, transparent: true, opacity: 0.16, depthWrite: false }));
    scene.add(dust);

    // Pull the camera back until every room label, at both ends of the plan's gentle swing,
    // sits inside the frame with room for the label text (labels are centred on their room).
    const TARGET = new THREE.Vector3(-0.8, 0.25, -0.1);
    const VIEW_WIDE = new THREE.Vector3(0, 6.4, 8.3).normalize();
    const VIEW_NARROW = new THREE.Vector3(0, 9.5, 3.2).normalize(); // more top-down, so stacked rooms spread out on phones
    const FIT_POINTS = [
      ...ROOMS.map((r) => new THREE.Vector3(r.x, (r.y0 || 0) + r.h + 0.2, r.z)),
      new THREE.Vector3(-4.6, 1.0, -2.4), new THREE.Vector3(-4.6, 1.0, 2.4), new THREE.Vector3(-4.0, 1.05, 2.75),
      new THREE.Vector3(3.0, 0, -2.2), new THREE.Vector3(3.0, 0, 2.2), new THREE.Vector3(-3.0, 0, 2.6),
    ];
    const SWING = [-0.18, 0, 0.18].map((a) => new THREE.Matrix4().makeRotationY(a));
    const fitCamera = (w, h) => {
      const narrow = w < 600;
      el.classList.toggle('scene-narrow', narrow);
      const dir = narrow ? VIEW_NARROW : VIEW_WIDE;
      const mx = narrow ? Math.min(58, w * 0.2) : Math.min(78, w * 0.24); // half the widest label, plus a little air
      const my = 22;
      for (let dist = 7; dist <= 40; dist += 0.25) {
        camera.position.copy(TARGET).addScaledVector(dir, dist);
        camera.lookAt(TARGET);
        camera.updateProjectionMatrix();
        camera.updateMatrixWorld();
        const fits = SWING.every((rot) => FIT_POINTS.every((p) => {
          const v = p.clone().applyMatrix4(rot).project(camera);
          const sx = ((v.x + 1) / 2) * w; const sy = ((1 - v.y) / 2) * h;
          return sx >= mx && sx <= w - mx && sy >= my && sy <= h - my;
        }));
        if (fits) return;
      }
    };

    const resize = () => {
      const w = el.clientWidth || 1;
      const h = el.clientHeight || 1;
      renderer.setSize(w, h, false);
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      labels.setSize(w, h);
      camera.aspect = w / h;
      fitCamera(w, h);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(el);
    let visible = true;
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; });
    io.observe(el);

    const CYCLE = 4.2; // seconds per orb journey (flight + rest)
    const FLIGHT = 0.62; // fraction of the cycle spent flying
    const clock = new THREE.Clock();
    let raf = 0;
    const step = (t, dt) => {
      world.rotation.y = Math.sin(t * 0.18) * 0.18;
      emberLight.position.x = Math.cos(t * 0.5) * 3;
      for (const o of orbs) {
        const local = t / CYCLE + o.phase;
        const cycle = Math.floor(local);
        const u = local - cycle;
        if (cycle !== o.cycle) { o.cycle = cycle; newCurve(o); }
        if (u < FLIGHT) {
          const p = o.curve.getPoint(THREE.MathUtils.smootherstep(u / FLIGHT, 0, 1));
          o.core.position.copy(p);
          o.core.visible = true;
          o.halo.material.opacity = 0.35;
          o.history.unshift(p.clone());
          if (o.history.length > o.trailN) o.history.pop();
          if (u / FLIGHT > 0.97 && o.room.pulse < 0.9) { o.room.pulse = 1; o.room.roofMat.color.copy(o.color); o.room.beamMat.color.copy(o.color); }
        } else {
          const fade = 1 - (u - FLIGHT) / (1 - FLIGHT);
          o.halo.material.opacity = Math.max(0, fade * 0.3);
          o.core.visible = fade > 0.15;
          o.history.shift();
        }
        const arr = o.trail.geometry.attributes.position.array;
        for (let i = 0; i < o.trailN; i++) {
          const p = o.history[Math.min(i, o.history.length - 1)] || o.core.position;
          arr[i * 3] = p.x; arr[i * 3 + 1] = p.y; arr[i * 3 + 2] = p.z;
        }
        o.trail.geometry.attributes.position.needsUpdate = true;
        o.trail.visible = o.history.length > 1;
      }
      for (const r of Object.values(rooms)) {
        r.pulse = Math.max(0, r.pulse - dt * 0.9);
        r.roofMat.opacity = r.pulse * 0.45;
        r.beamMat.opacity = r.pulse * r.pulse * 0.18;
        r.edgeMat.opacity = r.baseEdge + r.pulse * (1 - r.baseEdge);
      }
      dust.rotation.y = t * 0.02;
    };
    const frame = () => {
      raf = requestAnimationFrame(frame);
      if (!visible) { clock.getDelta(); return; }
      const dt = Math.min(clock.getDelta(), 0.05);
      step(clock.elapsedTime, dt);
      renderer.render(scene, camera);
      labels.render(scene, camera);
    };
    if (reduced) {
      step(CYCLE * 0.4, 0.016);
      renderer.render(scene, camera);
      labels.render(scene, camera);
    } else frame();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      scene.traverse((o) => {
        o.geometry?.dispose?.();
        (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m?.dispose?.());
      });
      glow.dispose();
      renderer.dispose();
      renderer.domElement.remove();
      labels.domElement.remove();
    };
  }, [key]);

  return <div className="pipeline3d" ref={ref} aria-hidden="true" />;
}
