// The room around the tree: a painted back wall with two arched windows onto a
// Kuala Lumpur night skyline, curtains, a wooden floor, a rug and gifts.
import * as THREE from 'three';
import { createRandom } from './tree.js';

const PX = 100; // canvas pixels per world unit
const WALL_W = 24;
const WALL_H = 13;
const FLOOR_Y = -0.25;

function wallTexture() {
  const rand = createRandom(7);
  const c = document.createElement('canvas');
  c.width = WALL_W * PX;
  c.height = WALL_H * PX;
  const g = c.getContext('2d');
  const toY = (y) => (FLOOR_Y + WALL_H - y) * PX;
  const toX = (x) => (x + WALL_W / 2) * PX;

  const wall = g.createLinearGradient(0, 0, 0, c.height);
  wall.addColorStop(0, '#0B1020');
  wall.addColorStop(0.6, '#11182B');
  wall.addColorStop(1, '#151D33');
  g.fillStyle = wall;
  g.fillRect(0, 0, c.width, c.height);

  // Wainscot rail.
  g.fillStyle = '#1D2640';
  g.fillRect(0, toY(1.55), c.width, 8);
  g.fillStyle = '#0D1323';
  g.fillRect(0, toY(1.55) + 8, c.width, toY(FLOOR_Y) - toY(1.55) - 8);

  const windows = [
    { cx: -3.3, kind: 'tower' },
    { cx: 3.3, kind: 'twins' }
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
    sky.addColorStop(0, '#0A1230');
    sky.addColorStop(1, '#2A3C8E');
    g.fillStyle = sky;
    g.fillRect(left, top, right - left, bottom - top);
    for (let i = 0; i < 70; i++) {
      g.fillStyle = `rgba(255,255,255,${0.4 + rand() * 0.6})`;
      g.beginPath();
      g.arc(left + rand() * (right - left), top + rand() * (bottom - top) * 0.6, rand() * 1.8 + 0.4, 0, Math.PI * 2);
      g.fill();
    }
    if (w.kind === 'twins') {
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
    if (w.kind === 'tower') {
      const tx = left + (right - left) * 0.62;
      g.strokeStyle = '#8FA3E0';
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(tx, baseY - 300);
      g.lineTo(tx, baseY - 400);
      g.stroke();
      g.fillStyle = '#FF5A5A';
      g.beginPath();
      g.arc(tx, baseY - 402, 4, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#1A2350';
      g.fillRect(tx - 7, baseY - 300, 14, 300);
      g.fillStyle = '#2E3F86';
      g.beginPath();
      g.ellipse(tx, baseY - 300, 30, 18, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = 'rgba(246,213,138,0.9)';
      g.fillRect(tx - 30, baseY - 302, 60, 4);
      block(left, baseY - 130, 60);
      block(left + 55, baseY - 190, 46, '#18204A');
      block(left + 100, baseY - 110, 50);
      block(tx + 18, baseY - 150, 40, '#18204A');
      block(tx + 56, baseY - 100, right - tx - 56);
    } else {
      const tower = (cx) => {
        const s = [[-24, 0], [-24, -330], [-19, -350], [-19, -390], [-13, -410], [-13, -440], [0, -470]];
        g.fillStyle = '#1E2A63';
        g.beginPath();
        g.moveTo(cx + s[0][0], baseY + s[0][1]);
        for (const [x, y] of s) g.lineTo(cx + x, baseY + y);
        for (let i = s.length - 1; i >= 0; i--) g.lineTo(cx - s[i][0], baseY + s[i][1]);
        g.closePath();
        g.fill();
        g.save();
        g.clip();
        lit(cx - 24, baseY - 470, 48, 470);
        g.restore();
        g.strokeStyle = '#C8D2F2';
        g.lineWidth = 2.5;
        g.beginPath();
        g.moveTo(cx, baseY - 470);
        g.lineTo(cx, baseY - 540);
        g.stroke();
      };
      const c1 = left + (right - left) * 0.36;
      const c2 = left + (right - left) * 0.6;
      tower(c1);
      tower(c2);
      g.fillStyle = '#C8D2F2';
      g.fillRect(c1 + 24, baseY - 240, c2 - c1 - 48, 6);
      block(left, baseY - 120, 50);
      block(c2 + 30, baseY - 170, 44, '#18204A');
      block(c2 + 72, baseY - 100, right - c2 - 72);
    }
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

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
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

export function buildRoom() {
  const group = new THREE.Group();
  const wall = new THREE.Mesh(
    new THREE.PlaneGeometry(WALL_W, WALL_H),
    new THREE.MeshBasicMaterial({ map: wallTexture(), toneMapped: false })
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
  return group;
}
