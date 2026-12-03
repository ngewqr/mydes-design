// The room around the tree: a painted back wall with two arched windows onto a
// Melbourne night view (the CBD or Docklands), curtains, a wooden floor, a rug and gifts.
import * as THREE from 'three';
import { createRandom } from './tree.js';

const PX = 100; // canvas pixels per world unit
const WALL_W = 24;
const WALL_H = 13;
const FLOOR_Y = -0.25;
const SCALE = 1.5; // the wall is drawn at 1.5x for a sharper view through the windows

// Window views, all of Melbourne at night.
export const VIEWS = [
  ['city', 'Melbourne CBD'],
  ['docklands', 'Docklands']
];

const WINDOWS = {
  city: { kinds: ['eureka', 'rialto'], sky: ['#0A0F2C', '#2B2A6A', '#6A4A6E'] },
  docklands: { kinds: ['wheel', 'bolte'], sky: ['#080D28', '#22306A', '#5A4670'] }
};

function drawWall(c, city) {
  const rand = createRandom(7);
  const g = c.getContext('2d');
  g.setTransform(SCALE, 0, 0, SCALE, 0, 0);
  const cfg = WINDOWS[city] || WINDOWS.city;
  const toY = (y) => (FLOOR_Y + WALL_H - y) * PX;
  const toX = (x) => (x + WALL_W / 2) * PX;

  const wall = g.createLinearGradient(0, 0, 0, WALL_H * PX);
  wall.addColorStop(0, '#0B1020');
  wall.addColorStop(0.6, '#11182B');
  wall.addColorStop(1, '#151D33');
  g.fillStyle = wall;
  g.fillRect(0, 0, WALL_W * PX, WALL_H * PX);
  const cw0 = WALL_W * PX;

  // Wainscot rail.
  g.fillStyle = '#1D2640';
  g.fillRect(0, toY(1.55), cw0, 8);
  g.fillStyle = '#0D1323';
  g.fillRect(0, toY(1.55) + 8, cw0, toY(FLOOR_Y) - toY(1.55) - 8);

  const windows = [
    { cx: -3.3, kind: cfg.kinds[0] },
    { cx: 3.3, kind: cfg.kinds[1] }
  ];
  for (const w of windows) {
    const left = toX(w.cx - 1.2);
    const right = toX(w.cx + 1.2);
    const top = toY(5.9);
    const bottom = toY(1.0);
    const r = (right - left) / 2;
    const arch = () => {
      g.beginPath();
      g.moveTo(left, bottom);
      g.lineTo(left, top + r);
      g.arc(left + r, top + r, r, Math.PI, 0);
      g.lineTo(right, bottom);
      g.closePath();
    };
    g.save();
    arch();
    g.clip();
    const sky = g.createLinearGradient(0, top, 0, bottom);
    sky.addColorStop(0, cfg.sky[0]);
    sky.addColorStop(0.7, cfg.sky[1]);
    sky.addColorStop(1, cfg.sky[2]);
    g.fillStyle = sky;
    g.fillRect(left, top, right - left, bottom - top);
    for (let i = 0; i < 70; i++) {
      g.fillStyle = `rgba(255,255,255,${0.4 + rand() * 0.6})`;
      g.beginPath();
      g.arc(left + rand() * (right - left), top + rand() * (bottom - top) * 0.6, rand() * 1.8 + 0.4, 0, Math.PI * 2);
      g.fill();
    }
    if (w.kind === 'rialto' || w.kind === 'bolte') {
      g.fillStyle = '#F4EFD9';
      g.beginPath();
      g.arc(right - 60, top + 120, 22, 0, Math.PI * 2);
      g.fill();
    }
    const lit = (x, y, wd, ht) => {
      for (let yy = y + 6; yy < y + ht - 4; yy += 9) {
        for (let xx = x + 4; xx < x + wd - 4; xx += 7) {
          if (rand() < 0.55) {
            g.fillStyle = `rgba(246,213,138,${0.5 + rand() * 0.5})`;
            g.fillRect(xx, yy, 3, 4);
          }
        }
      }
    };
    const block = (x, y, wd, color = '#141B3D') => {
      g.fillStyle = color;
      g.fillRect(x, y, wd, bottom - y);
      lit(x, y, wd, bottom - y);
    };
    const baseY = bottom;
    drawMelbourne(g, w.kind, { left, right, baseY, rand, lit, block });
    g.restore();

    // Frame and mullions.
    g.strokeStyle = '#C9B99A';
    g.lineWidth = 14;
    arch();
    g.stroke();
    g.lineWidth = 8;
    g.beginPath();
    g.moveTo((left + right) / 2, top);
    g.lineTo((left + right) / 2, bottom);
    for (const yy of [top + r, top + r + (bottom - top - r) / 2]) {
      g.moveTo(left, yy);
      g.lineTo(right, yy);
    }
    g.stroke();
    g.fillStyle = '#D8CBAE';
    g.fillRect(left - 20, bottom, right - left + 40, 16);

    // Curtains and rod.
    g.fillStyle = '#B8975A';
    g.fillRect(left - 70, top - 30, right - left + 140, 8);
    for (const cx of [left - 40, right + 40]) {
      const cw = 60;
      const grad = g.createLinearGradient(cx - cw / 2, 0, cx + cw / 2, 0);
      for (let i = 0; i <= 6; i++) grad.addColorStop(i / 6, i % 2 ? '#7A1A23' : '#4E0D14');
      g.fillStyle = grad;
      g.fillRect(cx - cw / 2, top - 22, cw, toY(FLOOR_Y) - top + 22);
    }
  }

}

// Melbourne at night. Left window: Eureka Tower with its gold crown, Australia 108 and the
// Arts Centre spire over the Yarra. Right window: Rialto Towers, 101 Collins and
// Flinders Street Station.
function drawMelbourne(g, kind, { left, right, baseY, rand, lit, block }) {
  const W = right - left;
  const poly = (pts, fill) => {
    g.fillStyle = fill;
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.closePath();
    g.fill();
  };
  const litIn = (pts, x, y, wd, ht) => {
    g.save();
    g.beginPath();
    pts.forEach(([px, py], i) => (i ? g.lineTo(px, py) : g.moveTo(px, py)));
    g.closePath();
    g.clip();
    lit(x, y, wd, ht);
    g.restore();
  };
  // Warm city glow along the horizon.
  const glow = g.createLinearGradient(0, baseY - 160, 0, baseY);
  glow.addColorStop(0, 'rgba(255,150,90,0)');
  glow.addColorStop(1, 'rgba(255,150,90,0.28)');
  g.fillStyle = glow;
  g.fillRect(left, baseY - 160, W, 160);

  const water = (y) => {
    g.fillStyle = '#0B1230';
    g.fillRect(left, y, W, baseY - y);
    for (let i = 0; i < 46; i++) {
      g.fillStyle = rand() < 0.3 ? 'rgba(255,214,130,0.55)' : 'rgba(170,190,255,0.35)';
      g.fillRect(left + rand() * W, y + 3 + rand() * (baseY - y - 6), 6 + rand() * 14, 1.6);
    }
  };

  if (kind === 'wheel') {
    // Melbourne Star observation wheel over the harbour.
    const wy = baseY - 40;
    block(left, wy - 120, 50, '#151B3C');
    block(left + W * 0.82, wy - 150, W * 0.18, '#151B3C');
    const cx = left + W * 0.5;
    const cy = wy - 190;
    const R = 92;
    g.strokeStyle = 'rgba(200,215,255,0.9)';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(cx - 50, wy);
    g.lineTo(cx, cy);
    g.lineTo(cx + 50, wy);
    g.stroke();
    g.lineWidth = 1.2;
    g.strokeStyle = 'rgba(170,200,255,0.75)';
    g.beginPath();
    for (let i = 0; i < 21; i++) {
      const a = (i / 21) * Math.PI * 2;
      g.moveTo(cx, cy);
      g.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R);
    }
    g.stroke();
    g.lineWidth = 4;
    g.strokeStyle = '#9FC3FF';
    g.beginPath();
    g.arc(cx, cy, R, 0, Math.PI * 2);
    g.stroke();
    g.lineWidth = 1.5;
    g.beginPath();
    g.arc(cx, cy, R * 0.9, 0, Math.PI * 2);
    g.stroke();
    for (let i = 0; i < 21; i++) {
      const a = (i / 21) * Math.PI * 2;
      g.fillStyle = i % 3 ? '#FFE3A0' : '#FFFFFF';
      g.beginPath();
      g.arc(cx + Math.cos(a) * (R + 7), cy + Math.sin(a) * (R + 7), 4.5, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = '#FFFFFF';
    g.beginPath();
    g.arc(cx, cy, 6, 0, Math.PI * 2);
    g.fill();
    water(wy);
  } else if (kind === 'bolte') {
    // Bolte Bridge: two tall pylons and a lit deck over the water, Docklands towers behind.
    const wy = baseY - 46;
    block(left + 10, wy - 230, 40, '#151B3C');
    block(left + W * 0.68, wy - 260, 46, '#18204A');
    block(left + W * 0.86, wy - 180, W * 0.14, '#151B3C');
    const deckY = wy - 46;
    for (const px of [left + W * 0.36, left + W * 0.52]) {
      const pylon = [[px - 7, wy], [px - 5, wy - 330], [px, wy - 345], [px + 5, wy - 330], [px + 7, wy]];
      poly(pylon, '#AEB8D6');
      g.fillStyle = 'rgba(255,255,255,0.9)';
      g.fillRect(px - 1, wy - 345, 2, 345);
      g.fillStyle = '#FF5A5A';
      g.beginPath();
      g.arc(px, wy - 348, 3, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = '#2A3466';
    g.fillRect(left, deckY, W, 12);
    for (let x = left + 6; x < right; x += 16) {
      g.fillStyle = 'rgba(255,214,140,0.95)';
      g.fillRect(x, deckY - 3, 4, 3);
    }
    g.fillStyle = '#1A2149';
    for (let x = left + 30; x < right; x += 70) g.fillRect(x, deckY + 12, 8, wy - deckY - 12);
    water(wy);
  } else if (kind === 'eureka') {
    const riverY = baseY - 34;
    // Background blocks.
    block(left, riverY - 150, 44, '#151B3C');
    block(left + W * 0.78, riverY - 170, 40, '#151B3C');
    // Australia 108: slim tower that flares out near the top.
    const ax = left + W * 0.3;
    const a108 = [
      [ax - 20, riverY], [ax - 20, riverY - 330], [ax - 30, riverY - 372], [ax - 14, riverY - 418],
      [ax - 6, riverY - 440], [ax + 6, riverY - 440], [ax + 14, riverY - 418], [ax + 26, riverY - 372],
      [ax + 20, riverY - 330], [ax + 20, riverY]
    ];
    poly(a108, '#1A2149');
    litIn(a108, ax - 30, riverY - 440, 60, 440);
    g.fillStyle = 'rgba(190,210,255,0.85)';
    g.fillRect(ax - 29, riverY - 373, 55, 3);
    // Eureka Tower: tall, with a lit gold crown and its red stripe.
    const ex = left + W * 0.58;
    const eureka = [[ex - 25, riverY], [ex - 25, riverY - 400], [ex - 14, riverY - 432], [ex + 25, riverY - 432], [ex + 25, riverY]];
    poly(eureka, '#1D2552');
    litIn(eureka, ex - 25, riverY - 400, 50, 400);
    const crown = g.createLinearGradient(0, riverY - 432, 0, riverY - 360);
    crown.addColorStop(0, '#FFE39A');
    crown.addColorStop(1, '#C9922E');
    g.fillStyle = crown;
    g.beginPath();
    g.moveTo(ex - 25, riverY - 362);
    g.lineTo(ex - 25, riverY - 400);
    g.lineTo(ex - 14, riverY - 432);
    g.lineTo(ex + 25, riverY - 432);
    g.lineTo(ex + 25, riverY - 362);
    g.closePath();
    g.fill();
    g.fillStyle = '#D8343C';
    g.fillRect(ex + 12, riverY - 362, 4, 362);
    // Arts Centre spire: a lattice cone with a long needle.
    const sx = left + W * 0.14;
    const sb = riverY - 70;
    block(sx - 36, sb, 72, '#20284F');
    g.strokeStyle = 'rgba(170,200,255,0.95)';
    g.lineWidth = 1.6;
    g.beginPath();
    g.moveTo(sx - 30, sb);
    g.lineTo(sx, sb - 190);
    g.lineTo(sx + 30, sb);
    for (let i = 1; i < 9; i++) {
      const t = i / 9;
      const y = sb - 190 * t;
      const hw = 30 * (1 - t);
      g.moveTo(sx - hw, y);
      g.lineTo(sx + hw, y);
      g.moveTo(sx - hw, y);
      g.lineTo(sx + 30 * (1 - t - 1 / 9), y - 190 / 9);
    }
    g.moveTo(sx, sb - 190);
    g.lineTo(sx, sb - 290);
    g.stroke();
    g.fillStyle = '#FFFFFF';
    g.beginPath();
    g.arc(sx, sb - 290, 2.5, 0, Math.PI * 2);
    g.fill();
    // The Yarra, with the lights reflected in it.
    g.fillStyle = '#0B1230';
    g.fillRect(left, riverY, W, baseY - riverY);
    for (let i = 0; i < 46; i++) {
      const x = left + rand() * W;
      g.fillStyle = rand() < 0.3 ? 'rgba(255,214,130,0.55)' : 'rgba(170,190,255,0.35)';
      g.fillRect(x, riverY + 3 + rand() * 24, 6 + rand() * 14, 1.6);
    }
  } else {
    // Rialto Towers: two joined blue-glass blocks.
    const rx = left + W * 0.22;
    const r1 = [[rx - 34, baseY], [rx - 34, baseY - 360], [rx + 6, baseY - 360], [rx + 6, baseY]];
    const r2 = [[rx + 6, baseY], [rx + 6, baseY - 400], [rx + 40, baseY - 400], [rx + 40, baseY]];
    poly(r1, '#1C2C63');
    poly(r2, '#22357A');
    litIn(r1, rx - 34, baseY - 360, 40, 360);
    litIn(r2, rx + 6, baseY - 400, 34, 400);
    g.strokeStyle = '#C8D2F2';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(rx + 23, baseY - 400);
    g.lineTo(rx + 23, baseY - 430);
    g.stroke();
    // 101 Collins with its lit crown.
    const cx = left + W * 0.62;
    const c101 = [[cx - 24, baseY], [cx - 24, baseY - 320], [cx, baseY - 352], [cx + 24, baseY - 320], [cx + 24, baseY]];
    poly(c101, '#191F47');
    litIn(c101, cx - 24, baseY - 352, 48, 352);
    g.fillStyle = 'rgba(255,226,150,0.95)';
    g.beginPath();
    g.moveTo(cx - 24, baseY - 320);
    g.lineTo(cx, baseY - 352);
    g.lineTo(cx + 24, baseY - 320);
    g.lineTo(cx + 24, baseY - 312);
    g.lineTo(cx, baseY - 342);
    g.lineTo(cx - 24, baseY - 312);
    g.closePath();
    g.fill();
    block(left + W * 0.8, baseY - 210, W * 0.2, '#151B3C');
    // Flinders Street Station: warm sandstone front, copper dome and clock arches.
    const fy = baseY - 62;
    g.fillStyle = '#C98A3E';
    g.fillRect(left, fy, W, 62);
    g.fillStyle = '#E3B062';
    g.fillRect(left, fy, W, 6);
    const dx = left + W * 0.42;
    g.fillStyle = '#C98A3E';
    g.fillRect(dx - 26, fy - 26, 52, 26);
    g.fillStyle = '#4E8A78';
    g.beginPath();
    g.ellipse(dx, fy - 26, 24, 30, 0, Math.PI, 0);
    g.fill();
    g.fillStyle = '#F2D48A';
    g.fillRect(dx - 1.5, fy - 66, 3, 12);
    for (let i = 0; i < 7; i++) {
      const ax = left + 12 + i * ((W - 24) / 7);
      g.fillStyle = 'rgba(255,214,140,0.95)';
      g.beginPath();
      g.moveTo(ax, fy + 56);
      g.lineTo(ax, fy + 30);
      g.arc(ax + 10, fy + 30, 10, Math.PI, 0);
      g.lineTo(ax + 20, fy + 56);
      g.closePath();
      g.fill();
    }
    g.fillStyle = '#FFF4D6';
    for (let i = 0; i < 3; i++) {
      g.beginPath();
      g.arc(dx - 18 + i * 18, fy + 16, 4.5, 0, Math.PI * 2);
      g.fill();
    }
  }
}

function wallTexture(city) {
  const c = document.createElement('canvas');
  c.width = WALL_W * PX * SCALE;
  c.height = WALL_H * PX * SCALE;
  drawWall(c, city);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return {
    texture: t,
    setCity(next) {
      drawWall(c, next);
      t.needsUpdate = true;
    }
  };
}

function floorTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const g = c.getContext('2d');
  const rand = createRandom(11);
  for (let i = 0; i < 8; i++) {
    const l = 15 + rand() * 6;
    g.fillStyle = `hsl(24 38% ${l}%)`;
    g.fillRect(i * 64, 0, 64, 512);
    g.fillStyle = 'rgba(0,0,0,0.35)';
    g.fillRect(i * 64, 0, 2, 512);
    g.fillRect(i * 64, rand() * 512, 64, 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(8, 6);
  return t;
}

export function buildRoom(city = 'city') {
  const group = new THREE.Group();
  const wallTex = wallTexture(city);
  const wall = new THREE.Mesh(
    new THREE.PlaneGeometry(WALL_W, WALL_H),
    new THREE.MeshBasicMaterial({ map: wallTex.texture, toneMapped: false })
  );
  wall.position.set(0, FLOOR_Y + WALL_H / 2, -5);
  group.add(wall);

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(WALL_W, 16),
    new THREE.MeshStandardMaterial({ map: floorTexture(), roughness: 0.85 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, FLOOR_Y, 3);
  group.add(floor);

  const rug = new THREE.Mesh(new THREE.CircleGeometry(2.9, 64), new THREE.MeshStandardMaterial({ color: 0x5a1a22, roughness: 1 }));
  rug.rotation.x = -Math.PI / 2;
  rug.position.y = FLOOR_Y + 0.005;
  group.add(rug);
  const rugEdge = new THREE.Mesh(new THREE.RingGeometry(2.72, 2.8, 64), new THREE.MeshStandardMaterial({ color: 0x8a6a3a, roughness: 0.8 }));
  rugEdge.rotation.x = -Math.PI / 2;
  rugEdge.position.y = FLOOR_Y + 0.008;
  group.add(rugEdge);

  const gold = new THREE.MeshPhysicalMaterial({ color: 0xd9b45e, metalness: 1, roughness: 0.3 });
  const gifts = [
    [-1.45, 1.2, 0.62, 0.46, 0xa8262e, 0.3],
    [-0.75, 1.75, 0.46, 0.34, 0x24563c, -0.4],
    [-2.0, 0.4, 0.5, 0.6, 0x1e2a5a, 0.2],
    [1.2, 1.35, 0.58, 0.44, 0x1e2a5a, -0.2],
    [1.85, 0.55, 0.42, 0.32, 0xede6d6, 0.5],
    [0.45, 1.95, 0.4, 0.28, 0x5a2350, 0.1]
  ];
  for (const [x, z, w, h, c, ry] of gifts) {
    const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), new THREE.MeshStandardMaterial({ color: c, roughness: 0.55 }));
    box.position.set(x, FLOOR_Y + h / 2, z);
    box.rotation.y = ry;
    const r1 = new THREE.Mesh(new THREE.BoxGeometry(w + 0.01, h + 0.01, 0.07), gold);
    const r2 = new THREE.Mesh(new THREE.BoxGeometry(0.07, h + 0.01, w + 0.01), gold);
    const bow = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.02, 8, 20), gold);
    bow.position.y = h / 2 + 0.03;
    bow.rotation.x = Math.PI / 2.4;
    box.add(r1, r2, bow);
    group.add(box);
  }
  group.traverse((o) => (o.raycast = () => {}));
  return { group, setCity: wallTex.setCity };
}
