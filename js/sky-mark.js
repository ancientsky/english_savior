/* ===== Sky Citadel — landmarks =====
   One big, recognisable silhouette per island, standing on its own small floating rock beyond the rim so it
   is seen from far away and never stands in the way (no colliders, nothing to reach there).
   js/sky-art.js buildIsland() calls build() with its Batch: everything static merges into the island's props
   mesh (no extra draw call); a moving part (M) is one small mesh of the same material.
   P(geo, x, y, z, sx, sy, sz, colour, {rx, ry, rz, glow, sway}) — local frame: y 0 = rock top, +z faces the island.
*/
const SkyMark = (() => {
  const { PI, sin, cos } = Math;
  const ring = (n, fn) => { for (let i = 0; i < n; i++) fn(i / n * PI * 2, i); };
  const GL = (glow, o) => Object.assign({ glow }, o);
  // small shared pieces
  const tower = (P, x, z, r, h, wall, roof, win) => {
    P('cyl', x, 0, z, r, h, r, wall); P('cyl', x, h - .3, z, r * 1.2, .7, r * 1.2, wall);
    P('tier', x, h + .3, z, r * 1.45, r * 2.8, r * 1.45, roof); P('sphereLo', x, h + .3 + r * 2.8, z, .16, .22, .16, 0xffd86a, GL(1));
    [.35, .7].forEach(k => P('rboxS', x, h * k, z + r * .93, r * .38, r * .8, .3, win || 0xffd28a, GL(1.3)));
  };
  const flag = (P, x, y, z, c) => { P('cyl6', x, y, z, .06, 2, .06, 0xe8e0d0); P('prism', x + .65, y + 1.35, z, .12, 1.3, .8, c, { rz: 0, rx: 0, ry: PI / 2, sway: .5 }); };
  const book = (P, x, y, z, w, h, d, c, ry) => { P('rbox', x, y + h / 2, z, w, h, d, c, { ry }); P('rbox', x, y + h / 2, z, w * .97, h * .72, d * 1.03, 0xfff4dc, { ry }); };
  const volcano = (P, rock, hot) => {
    P('trunk', 0, 0, 0, 4.6, 6.4, 4.6, rock); P('trunk', .8, 0, 1.4, 3, 3, 3, rock);
    P('disc', 0, 6.25, 0, 2.5, .25, 2.5, hot, GL(2.4)); ring(7, a => P('rock1', cos(a) * 2.7, 6.2, sin(a) * 2.7, .9, .8, .9, rock));
    [[0, 1], [.9, .8], [-1.1, .65], [2.6, .7]].forEach(([a, k]) => { for (let i = 0; i < 6; i++) { const y = 6 - i * 1.05 * k, r = 2.9 + (6.4 - y) * .285; P('sphereLo', sin(a + i * .07) * r, y, cos(a + i * .07) * r, .42 + i * .05, .8, .3, hot, GL(1.1)); } });
  };
  const smoke = (M, c, y) => M(0, y, 0, P => { for (let i = 0; i < 5; i++) P('sphereLo', sin(i * 2) * .5 * i * .5, i * 1.25, cos(i * 1.4) * .4 * i * .5, .8 + i * .33, .7 + i * .28, .8 + i * .33, c); }, (m, t) => { m.rotation.y = t * .22; m.scale.setScalar(1 + sin(t * .9) * .06); });
  const skeleton = (P, c, eye) => {
    P('sphere', 0, 3.1, 3.2, 1.7, 1.4, 1.9, c); P('rbox', 0, 2.5, 5.2, 1.7, .9, 2.4, c); P('rbox', 0, 1.6, 4.8, 1.5, .5, 2.4, c, { rx: .25 });
    [-1, 1].forEach(s => { P('sphereLo', s * .85, 3.5, 4.5, .45, .5, .4, eye, GL(2.2)); P('crystal', s * .9, 4.1, 2.4, .7, 3, .7, c, { rx: -.9, rz: -s * .35 }); for (let i = 0; i < 4; i++) P('crystal', s * .66, 2.2, 4.4 + i * .52, .24, .6, .24, 0xffffff, { rx: PI }); });
    for (let i = 0; i < 6; i++) { const z = 1.2 - i * 1.25, k = 2.4 - Math.abs(i - 2) * .28; P('torusHalf', 0, .2, z, k * .85, k * 1.35, 1.3, c); P('crystal', 0, k * 1.3, z, .5, 1.1, .5, c); }
    P('cyl', 0, 3, -5.4, .24, 7.4, .24, c, { rx: PI / 2 });
  };
  const gyro = (M, y, r, c1, c2) => {
    M(0, y, 0, P => { P('torus', 0, 0, 0, r, r, r, c1, GL(.2)); ring(4, a => P('gem', cos(a) * r, sin(a) * r, 0, .4, .4, .4, c2, GL(1.2))); }, (m, t) => m.rotation.set(t * .5, t * .3, 0));
    M(0, y, 0, P => P('torus', 0, 0, 0, r * .74, r * .74, r * .74, c2, GL(.5)), (m, t) => m.rotation.set(-t * .4, 0, t * .7));
  };
  const rocket = (P, body, trim) => {
    P('cyl', 0, 1.6, 0, 1.3, 5, 1.3, body); P('tier', 0, 6.6, 0, 1.36, 2.6, 1.36, trim); P('trunk', 0, .7, 0, 1.1, 1, 1.1, 0x55586a);
    ring(3, a => { P('prism', sin(a) * 1.6, .1, cos(a) * 1.6, .25, 3, 2, trim, { ry: a }); });
    P('sphere', 0, 5, 1.05, .62, .62, .4, 0x8fe4ff, GL(1.3)); P('torus', 0, 5, 1.2, .66, .66, .7, trim); P('cyl', 0, 3, 0, 1.35, .3, 1.35, trim); P('disc', 0, .5, 0, .8, .2, .8, 0xff9a3c, GL(2));
  };

  const MARK = {
    // the citadel itself: the first thing a child sees
    isle_dawn(P, M) {
      const w = 0xfdf6ea, r = 0x3f7fe0;
      P('cyl', 0, 0, 0, 4.4, 1.2, 4.4, 0xd9cfc0); P('rbox', 0, 2.6, 0, 5, 3.8, 4.6, w); tower(P, 0, -1, 1.7, 8.6, w, r);
      [[-2.9, 2.1, 1, 4.8], [2.9, 2.1, 1, 4.8], [-2.9, -2.1, 1.1, 6.4], [2.9, -2.1, 1.1, 6]].forEach(t => tower(P, t[0], t[1], t[2], t[3], w, r));
      P('rbox', 0, 1.9, 2.35, 1.7, 2.6, .3, 0x7a4a2a); P('torusHalf', 0, 3, 2.4, .85, .85, 1, 0xffd86a); for (let i = 0; i < 6; i++) P('rbox', -2.1 + i * .84, 4.7, 2.2, .45, .6, .5, w);
      flag(P, 0, 13.4, -1, 0xff6a5a); flag(P, -2.9, 9.4, -2.1, 0xffc23c); flag(P, 2.9, 9, -2.1, 0xffc23c);
    },
    isle_meadow(P, M) {   // windmill
      P('trunk', 0, 0, 0, 2.6, 7, 2.6, 0xfff3dc); P('cyl', 0, 2.4, 0, 2.35, .3, 2.35, 0xc98a4e); P('tier', 0, 6.8, 0, 2.2, 2.4, 2.2, 0xd8523c); P('rbox', 0, 1.2, 2.35, 1.1, 2.1, .4, 0x8a5a34);
      [[0, 4.2]].forEach(([x, y]) => P('rbox', x, y, 1.95, .8, .9, .3, 0xffd28a, GL(1.1))); ring(5, a => P('sphere', cos(a) * 3.6, .3, sin(a) * 3.6, .8, .6, .8, 0x5cb34c));
      M(0, 6.3, 2.2, Q => { Q('sphereLo', 0, 0, .1, .4, .4, .4, 0x8a5a34); ring(4, a => { Q('rbox', -sin(a) * 2.2, cos(a) * 2.2, 0, .18, 4.4, .18, 0x8a5a34, { rz: a }); Q('rbox', -sin(a) * 2.6 + cos(a) * .55, cos(a) * 2.6 + sin(a) * .55, .02, 1, 3.4, .08, 0xfffaf0, { rz: a }); }); }, (m, t) => { m.rotation.z = -t * .7; });
    },
    isle_forest(P) {      // the oldest tree, with a house in it
      P('trunk', 0, 0, 0, 1.9, 6.5, 1.9, 0x6b4a34); ring(6, a => P('trunk', cos(a) * 1.3, -.2, sin(a) * 1.3, .7, 2.2, .7, 0x6b4a34, { rx: -sin(a) * .8, rz: cos(a) * .8 }));
      [[0, 8.6, 0, 3.6], [2.6, 7.6, 1, 2.4], [-2.6, 7.8, -.6, 2.5], [.4, 7.4, -2.6, 2.3], [-.6, 10.6, .3, 2.5]].forEach((b, i) => P('sphere', b[0], b[1], b[2], b[3], b[3] * .78, b[3], [0x3f8a4c, 0x4b9a55, 0x377d46][i % 3], { sway: .3 }));
      P('disc', 0, 4, 0, 2.9, .3, 2.9, 0xb07a48); P('rbox', 0, 5.2, 1.5, 2, 1.8, 1.7, 0xc9905a); P('tier', 0, 6, 1.5, 1.9, 1.5, 1.8, 0x9a4a3a); P('sphereLo', -.45, 5.2, 2.38, .3, .32, .12, 0xffd86a, GL(2)); P('sphereLo', .45, 5.2, 2.38, .3, .32, .12, 0xffd86a, GL(2));
      for (let i = 0; i < 6; i++) P('rbox', 1.7, .5 + i * .62, 1.2, .9, .12, .3, 0xb07a48);
      [[-2.7, 5.4, 1.6], [2.8, 5.1, 1.4], [0, 4.7, -3]].forEach(p => P('sphere', p[0], p[1], p[2], .3, .4, .3, 0xffc65a, GL(2.4)));
    },
    isle_falls(P, M) {    // water mill
      P('rbox', -1.2, 1.9, 0, 3.6, 3.8, 3.8, 0xe8dcc6); P('prism', -1.2, 3.7, 0, 4.2, 2.6, 4.8, 0x2f8fa8); P('rbox', -1.2, 1.1, 1.95, 1, 2, .2, 0x7a4a2a); [-2.3, -.1].forEach(x => P('rbox', x, 2.4, 1.95, .7, .7, .2, 0xffd28a, GL(1.2)));
      P('rbox', 2.2, 5.4, 0, 1.4, .3, 6, 0x9a6a3e); [-2.4, 2.4].forEach(z => P('cyl6', 2.2, 0, z, .2, 5.4, .2, 0x8a5a34)); P('rbox', 2.2, 5.6, 0, 1, .2, 6, 0x7fe0ff, GL(.7)); P('cyl', 2.2, 0, 3, .45, 5.6, .3, 0x9fe8ff, GL(.7));
      M(1.6, 2.4, .2, Q => { ring(2, (a, i) => Q('torus', i ? .5 : -.5, 0, 0, 2.3, 2.3, 1, 0x8a5a34, { ry: PI / 2 })); ring(10, a => { Q('rbox', 0, cos(a) * 2.2, sin(a) * 2.2, 1.5, .9, .14, 0xb07a48, { rx: a }); Q('rbox', 0, cos(a) * 1.1, sin(a) * 1.1, .16, 2.2, .16, 0x8a5a34, { rx: a }); }); }, (m, t) => { m.rotation.x = t * .8; });
    },
    isle_flower(P) {      // three giant blooms
      [[0, 8, 0, 0xff7ab0, 1.25], [-2.8, 5.4, 1, 0xffc44a, .95], [2.7, 6.2, .6, 0xb98aff, 1]].forEach(([x, h, z, c, s]) => {
        P('cyl6', x, 0, z, .3, h, .3, 0x4f9e48); [-1, 1].forEach(k => P('sphere', x + k * 1.1, h * .4, z, 1.2, .18, .5, 0x5cb34c, { rz: k * .5, sway: .3 }));
        ring(7, a => P('sphere', x + sin(a) * 1.5 * s, h + cos(a) * 1.5 * s, z + .1, .75 * s, 1.05 * s, .32, c, { rz: -a, sway: .3 }));
        P('sphere', x, h, z + .3, .95 * s, .95 * s, .5, 0xffe27a, { glow: .5, sway: .3 });
      });
      ring(6, a => P('sphere', cos(a) * 3.2, .3, sin(a) * 3.2, .9, .6, .9, 0x6cc054));
    },
    isle_mushroom(P) {    // mushroom cottage
      P('trunk', 0, 0, 0, 2.3, 4.6, 2.3, 0xfff0da); P('cap', 0, 4.2, 0, 4.6, 5.4, 4.6, 0xe5485a); [[0, 6.4, 2.6, .8], [2.6, 5.8, 1.6, .65], [-2.6, 5.9, 1.4, .7], [.6, 7.2, .6, .6], [-1.6, 6.8, -1.8, .6]].forEach(d => P('sphereLo', d[0], d[1], d[2], d[3], d[3] * .5, d[3], 0xfff6e6));
      P('rboxS', 0, 1.3, 1.85, 1.3, 2.4, .5, 0x8a5a34); [-1.2, 1.2].forEach(x => P('sphereLo', x, 2.9, 1.45, .45, .5, .25, 0xffd86a, GL(2))); P('cyl', 2.4, 5.6, -1, .4, 2, .4, 0xb08a70);
      P('trunk', -3.6, 0, 1.4, .6, 1.8, .6, 0xfff0da); P('cap', -3.6, 1.6, 1.4, 1.3, 1.5, 1.3, 0x8a6bff); P('trunk', 3.6, 0, 1, .5, 1.3, .5, 0xfff0da); P('cap', 3.6, 1.1, 1, 1, 1.2, 1, 0xffa24a);
    },
    isle_ruins(P) {       // stepped pyramid with an eye of gold
      for (let i = 0; i < 5; i++) P('rbox', 0, .8 + i * 1.5, 0, 8.4 - i * 1.55, 1.6, 8.4 - i * 1.55, [0xd9c08a, 0xc9ae78][i % 2]);
      for (let i = 0; i < 9; i++) P('rbox', 0, .4 + i * .8, 4.6 - i * .42, 1.8, .8, .9, 0xe8d3a2); P('rbox', 0, 8.5, 0, 2.2, 1.8, 2.2, 0xd9c08a); P('rbox', 0, 8.3, 1.05, 1, 1.4, .3, 0x4a3a2a);
      P('gem', 0, 10.8, 0, .9, 1.3, .9, 0xffd23c, GL(2.4)); [-3.3, 3.3].forEach(x => { P('cyl', x, 0, 4, .4, 3.4, .4, 0xd9c08a); P('sphereLo', x, 3.8, 4, .5, .6, .5, 0xff9a3c, GL(2.4)); }); [[-3.6, 1.8, 2], [3.4, 3.2, -1]].forEach(p => P('sphere', p[0], p[1], p[2], 1, .4, 1, 0x6fae5a));
    },
    isle_crystal(P, M) {  // the spire
      ring(7, (a, i) => P('crystal', cos(a) * 2.1, -.3, sin(a) * 2.1, 1.5, 4 + (i % 3) * 1.6, 1.5, [0xb48cff, 0x7fd8ff, 0xff9ae0][i % 3], { rx: sin(a) * .35, rz: -cos(a) * .35, glow: .9 }));
      P('crystal', 0, 0, 0, 2.6, 11, 2.6, 0x9fb4ff, GL(1.1));
      M(0, 7, 0, Q => ring(6, a => Q('gem', cos(a) * 3.6, sin(a * 2) * .7, sin(a) * 3.6, .35, .7, .35, 0xffffff, GL(1.6))), (m, t) => { m.rotation.y = t * .4; });
    },
    isle_cloud(P) {       // the ranch's great cloud sheep
      const w = 0xffffff; [[0, 4, 0, 3.1], [2, 3.7, -1.4, 2.1], [-2, 3.7, -1.4, 2.1], [0, 5.4, -1.2, 2.2], [1.8, 4.6, 1, 1.8], [-1.8, 4.6, 1, 1.8], [0, 3.4, -2.8, 1.9]].forEach(b => P('sphere', b[0], b[1], b[2], b[3], b[3] * .85, b[3], w));
      [[-1.4, 1.2], [1.4, 1.2], [-1.4, -2], [1.4, -2]].forEach(p => P('cyl', p[0], 0, p[1], .42, 2.4, .42, 0x5a4a5a)); P('sphere', 0, 4.8, 3.3, 1.25, 1.45, 1.1, 0xf6d9c8); P('sphere', 0, 6, 2.9, 1.2, .8, 1, w);
      [-1, 1].forEach(s => { P('sphere', s * 1.5, 5.1, 3, .7, .3, .4, 0xf6d9c8, { rz: -s * .5 }); P('sphereLo', s * .48, 5, 4.3, .17, .24, .1, 0x2a2030); P('sphereLo', s * .75, 4.5, 4.12, .25, .15, .1, 0xff9ab0); P('torus', s * 1.5, 5.9, 2.6, .55, .55, 1.6, 0xe0b070, { ry: s * .7 }); });
      P('sphereLo', 0, 4.4, 4.38, .16, .12, .1, 0x9a5a5a); P('sphere', 0, 3.3, 3.5, .42, .42, .42, 0xffd23c, GL(.8));
    },
    isle_library(P, M) {  // a tower of giant books, one open on top
      [[5.6, 1.5, 4.2, 0xb8423c, .1], [5, 1.3, 4, 0x2f6fb0, -.18], [5.3, 1.6, 3.8, 0x3f8a5a, .22], [4.6, 1.2, 3.6, 0xc98a2e, -.1], [4.9, 1.5, 3.7, 0x7a4aa8, .14]].reduce((y, [w, h, d, c, r]) => { book(P, 0, y, 0, w, h, d, c, r); [-.3, .3].forEach(k => P('rbox', k * w, y + h / 2, d / 2 * cos(r) + .04 - k * w * sin(r) * 0, .24, h * .98, .2, 0xffd86a, { ry: r })); return y + h; }, 0);
      [-1, 1].forEach(s => { P('rbox', s * 1.5, 7.75, .3, 3, .2, 3.6, 0x7a3a2a, { rz: s * .28, rx: .3 }); P('rbox', s * 1.4, 7.98, .3, 2.7, .34, 3.3, 0xfff6e0, { rz: s * .28, rx: .3, glow: .35 }); });
      P('cyl6', 3.2, 0, 2.6, .12, 3.4, .12, 0x5a4634); P('sphere', 3.2, 3.6, 2.6, .45, .55, .45, 0xffc65a, GL(2.4));
      M(0, 10.6, 0, Q => ring(5, (a, i) => { const c = [0xe05a5a, 0x4a9fe0, 0xffc23c, 0x5fc07a, 0xb98aff][i]; const x = cos(a) * 3.4, z = sin(a) * 3.4, y = sin(a * 2) * .9; [-1, 1].forEach(s => { Q('rbox', x + s * .5 * cos(a), y + .12, z + s * .5 * sin(a), 1.1, .1, 1.3, c, { rz: s * .35 * cos(a), rx: -s * .35 * sin(a), ry: 0 }); }); Q('rbox', x, y + .24, z, 1.5, .08, 1.1, 0xfff6e0, GL(.6)); }), (m, t) => { m.rotation.y = t * .3; m.position.y = m.userData.y + sin(t * 1.1) * .35; });
    },
    isle_market(P, M) {   // hot-air balloon over a stall tower
      P('rbox', 0, 1.4, 0, 4.4, 2.8, 3.4, 0xffe6bc); ring(4, (a, i) => P('rbox', -1.8 + i * 1.2, 3, 1.4, 1.2, .25, 2.4, i % 2 ? 0xffffff : 0xff6a5a, { rx: .35 })); P('rbox', 0, 1.3, 1.75, 2.8, 1.2, .3, 0x9a6a3e); [-1.6, -.5, .6, 1.7].forEach((x, i) => P('sphereLo', x, 2.1, 1.95, .28, .28, .28, [0xff5a5a, 0xffc23c, 0x6cc054, 0xff9f5a][i]));
      [-2.6, 2.6].forEach(x => { P('cyl6', x, 0, 2.2, .1, 3.6, .1, 0x8a5a34); P('sphere', x, 3.6, 2.2, .42, .52, .42, 0xff7a4a, GL(2)); });
      M(.4, 8.6, -.4, Q => { Q('sphere', 0, 2.2, 0, 2.7, 2.9, 2.7, 0xff6a5a); [.25, .75].forEach(k => Q('torus', 0, 2.2, 0, 2.72, 2.92, 4, 0xffe066, { ry: k * PI })); Q('torus', 0, 2.2, 0, 2.74, 2.74, 3, 0xffffff, { rx: PI / 2 }); Q('trunk', 0, -.9, 0, 1.2, 1, 1.2, 0xffe066, { rx: 0 }); ring(4, a => Q('cyl6', cos(a) * .7, -2.6, sin(a) * .7, .05, 2, .05, 0x8a5a34)); Q('rbox', 0, -3, 0, 1.6, 1, 1.6, 0xb07a48); Q('sphereLo', 0, -1.2, 0, .3, .4, .3, 0xffa53c, GL(3)); }, (m, t) => { m.position.y = m.userData.y + sin(t * .7) * .5; m.rotation.y = sin(t * .2) * .8; });
    },
    isle_ice(P) {         // palace of ice
      const w = 0xd6f0ff, r = 0x6fc4f4; tower(P, 0, -.6, 1.6, 8.4, w, r, 0xb8f4ff); [[-2.7, .8, 1.05, 5.6], [2.7, .8, 1.05, 5.2], [-1.6, -2.4, .9, 6.6], [1.7, -2.4, .9, 6.2]].forEach(t => tower(P, t[0], t[1], t[2], t[3], w, r, 0xb8f4ff));
      P('rbox', 0, 1.6, .6, 4.6, 3.2, 3, w); P('torusHalf', 0, .4, 2.15, .95, 1.8, 1.4, 0xffffff); P('rbox', 0, .9, 2.05, 1.5, 1.8, .2, 0x4a9fe0, GL(.8)); ring(9, a => P('crystal', cos(a) * 4, -.2, sin(a) * 4, .9, 1.6 + sin(a * 5) * .7, .9, 0xbfeaff, { rz: -cos(a) * .4, rx: sin(a) * .4, glow: .5 }));
    },
    isle_lava(P, M) { volcano(P, 0x5a4242, 0xff4a0a); smoke(M, 0x6a5656, 7.4); },
    isle_wind(P, M) {     // three pinwheels
      [[0, 9, 0, 1.5], [-3, 6.4, 1, 1.05], [3, 7.2, .6, 1.15]].forEach(([x, h, z, s], n) => {
        P('trunk', x, 0, z, .35, h, .35, 0xfaf6ea);
        M(x, h, z + .5, Q => { Q('sphereLo', 0, 0, .15, .35 * s, .35 * s, .35, 0xffd86a); ring(6, (a, i) => Q('prism', -sin(a) * .5 * s, cos(a) * .5 * s, 0, .12, 2 * s, 1.5 * s, [0x5ad1ff, 0xff8fb8, 0xffe066, 0x7fe0a0, 0xb98aff, 0xffa24a][i], { rz: a, ry: PI / 2 * 0 + .0 })); }, (m, t) => { m.rotation.z = -t * (1.5 + n * .5); });
      });
    },
    isle_dragon(P) { skeleton(P, 0xf2e8d0, 0xff9a3c); },
    isle_storm(P, M) {    // lightning tower
      P('trunk', 0, 0, 0, 2.4, 9.4, 2.4, 0x4a5072); [2.4, 5, 7.4].forEach((y, i) => P('torus', 0, y, 0, 2.5 - i * .42, 2.5 - i * .42, 2.4, 0xc88a4a, { rx: PI / 2 })); P('cyl6', 0, 9, 0, .2, 2.4, .2, 0xc88a4a); P('sphere', 0, 11.8, 0, 1.15, 1.15, 1.15, 0x9fdcff, GL(2.4));
      ring(4, a => { P('cyl6', cos(a) * 3.3, 0, sin(a) * 3.3, .2, 5, .2, 0x8a94b8); P('sphereLo', cos(a) * 3.3, 5.2, sin(a) * 3.3, .45, .45, .45, 0x7fc4ff, GL(2)); }); [3.4, 5.6].forEach(y => P('rboxS', 0, y, 2, .8, 1.2, .5, 0x9fdcff, GL(1.8)));
      M(0, 11.8, 0, Q => { Q('torus', 0, 0, 0, 2.1, 2.1, 1, 0xc88a4a, { rx: PI / 2 }); ring(5, a => Q('gem', cos(a) * 2.1, 0, sin(a) * 2.1, .3, .5, .3, 0xffffff, GL(2.4))); }, (m, t) => m.rotation.set(sin(t * .8) * .4, t * 1.3, 0));
    },

    // ---- galaxy ----
    isle_gx_hub(P, M) {   // star gate
      P('rbox', 0, .4, 0, 6, .8, 3, 0x8a86b8); for (let i = 0; i < 3; i++) P('rbox', 0, .2 + i * .25, 2 - i * .4, 3 - i * .4, .4, .8, 0xa8a4d8);
      M(0, 5.2, 0, Q => { Q('torus', 0, 0, 0, 4.1, 4.1, 3.4, 0xb8b4e8); ring(8, a => Q('gem', cos(a) * 4.1, sin(a) * 4.1, .3, .5, .5, .5, 0x7fe8ff, GL(2.4))); }, (m, t) => { m.rotation.z = t * .25; });
      M(0, 5.2, 0, Q => { [3.3, 2.4, 1.5, .7].forEach((r, i) => Q('torus', 0, 0, -i * .15, r, r, 1.6, [0x5a7aff, 0x8a6bff, 0xc48cff, 0xffffff][i], GL(1.5))); }, (m, t) => { m.rotation.z = -t; const k = 1 + sin(t * 2) * .05; m.scale.set(k, k, 1); });
    },
    isle_gx_nebula(P, M) { // observatory
      P('cyl', 0, 0, 0, 3.2, 3.4, 3.2, 0xe4dcff); P('cyl', 0, 3.2, 0, 3.4, .4, 3.4, 0xffd86a); P('hemi', 0, 3.6, 0, 3.1, 3, 3.1, 0x7a5ad8); P('rboxS', 0, 1.4, 3.05, 1.2, 2.2, .4, 0xffc0f0, GL(1.1)); [-1, 1].forEach(s => P('sphereLo', s * 1.9, 2.1, 2.5, .4, .45, .3, 0xffd28a, GL(1.8)));
      M(0, 5, 0, Q => { Q('cyl', 0, 0, .6, .75, 4.6, .75, 0xfff6e8, { rx: .85 }); Q('cyl', 0, 2.7, 3.7, .95, .8, .95, 0xffd86a, { rx: .85 }); Q('disc', 0, 3.2, 4.3, .8, .1, .8, 0x8fe4ff, GL(1.8, { rx: .85 })); }, (m, t) => { m.rotation.y = sin(t * .25) * .9; });
    },
    isle_gx_moon(P) {     // lunar lander
      P('rbox', 0, 2.8, 0, 3.6, 1.8, 3.6, 0xffc65a); P('rboxS', 0, 4.9, 0, 2.9, 2.6, 2.7, 0xf2f2fa); P('sphere', 0, 5.2, 1.3, .7, .7, .4, 0x8fe4ff, GL(1.4)); P('trunk', 0, .9, 0, 1, 1.2, 1, 0x6a6a7a);
      ring(4, a => { const b = a + PI / 4; P('cyl6', cos(b) * 2, 2.6, sin(b) * 2, .16, 3.6, .16, 0xc8c8d8, { rx: PI - sin(b) * .7, rz: cos(b) * .7 }); P('disc', cos(b) * 3.5, 0, sin(b) * 3.5, .7, .2, .7, 0xc8c8d8); });
      P('cyl6', .8, 6, 0, .07, 2.2, .07, 0xffffff); P('sphere', .8, 8.3, 0, .9, .35, .9, 0xffffff, { rz: -.6 }); flag(P, -3.4, 0, 1.6, 0xff6a5a); P('cyl6', -3.4, 0, 1.6, .06, 2.2, .06, 0xffffff);
    },
    isle_gx_comet(P, M) { // a caught comet
      ring(5, a => P('crystal', cos(a) * 1.7, 0, sin(a) * 1.7, 1, 3.4, 1, 0x4a5aa8, { rz: cos(a) * .5, rx: -sin(a) * .5 }));
      M(0, 6.4, 0, Q => { Q('sphere', 0, 0, 0, 1.7, 1.7, 1.7, 0xbff4ff, GL(2.2)); [[.95, 5, 0x7fd8ff], [.65, 7.4, 0x5aa0ff], [.4, 9, 0xb48cff]].forEach(([r, l, c], i) => { [-1, 0, 1].forEach(k => Q('tier', -.6, .4 + i * .15, k * .75, r, l, r, c, GL(1.3, { rz: 1.15 + i * .05, rx: k * .1 }))); }); }, (m, t) => { m.rotation.y = t * .35; m.position.y = m.userData.y + sin(t) * .4; });
    },
    isle_gx_aurora(P, M) { // aurora harp
      [-1, 1].forEach(s => { P('trunk', s * 3.2, 0, 0, .7, 9, .7, 0xd8fff0, { rz: s * .22 }); P('sphere', s * 5.1, 8.9, 0, .7, .7, .7, 0x7fffc4, GL(2)); }); P('torusHalf', 0, .6, 0, 3, -2, 2, 0xd8fff0);
      for (let i = 0; i < 9; i++) P('cyl6', -3 + i * .75, .2, 0, .06, 7.6 - Math.abs(i - 4) * .3, .06, [0x7fffc4, 0x7fe8ff, 0xb48cff][i % 3], GL(2.2)); P('rbox', 0, 8.2, 0, 8, .5, .7, 0xd8fff0);
      M(0, 10.6, 0, Q => { Q('gem', 0, 0, 0, .9, 1.4, .9, 0xffffff, GL(2)); ring(4, a => Q('gem', cos(a) * 1.8, 0, sin(a) * 1.8, .3, .6, .3, 0x7fffc4, GL(2))); }, (m, t) => { m.rotation.y = t * .8; });
    },
    isle_gx_alien(P, M) { // visiting saucer
      P('disc', 0, 0, 0, 3.4, .3, 3.4, 0x8a94a8); ring(8, a => P('sphereLo', cos(a) * 3, .4, sin(a) * 3, .25, .25, .25, 0x8aff7a, GL(2.2))); P('trunk', 0, .3, 0, 2.4, 5.4, 2.4, 0x8affa0, GL(.55));
      M(0, 7.4, 0, Q => { Q('sphere', 0, 0, 0, 4, 1, 4, 0xc8d0e8); Q('hemi', 0, .5, 0, 1.9, 1.9, 1.9, 0x8affd0, GL(.8)); Q('torus', 0, -.1, 0, 3.9, 3.9, 1.8, 0x8a5ae0, { rx: PI / 2 }); ring(10, (a, i) => Q('sphereLo', cos(a) * 3.3, -.55, sin(a) * 3.3, .3, .25, .3, i % 2 ? 0xffe066 : 0xff7ad0, GL(2.4))); Q('sphere', 0, .95, 0, .6, .75, .55, 0x6adf5a); [-.25, .25].forEach(x => Q('sphereLo', x, 1.15, .5, .17, .22, .1, 0x1a1a2a)); }, (m, t) => { m.rotation.y = t * .9; m.position.y = m.userData.y + sin(t * 1.3) * .45; });
    },
    isle_gx_ring(P, M) {  // a planet on a stand
      P('trunk', 0, 0, 0, 1.4, 2.6, 1.4, 0x8a86b8); P('torusHalf', 0, 5.8, 0, 3.4, -3.4, 1.6, 0xffd86a);
      M(0, 5.8, 0, Q => { Q('sphere', 0, 0, 0, 2.6, 2.6, 2.6, 0xffb07a); [-.9, .1, 1].forEach((y, i) => Q('cyl', 0, y, 0, Math.sqrt(6.9 - y * y) + .02, .42, Math.sqrt(6.9 - y * y) + .02, [0xff8a6a, 0xffd8a8, 0xe87a8a][i])); }, (m, t) => m.rotation.set(0, t * .5, .3));
      M(0, 5.8, 0, Q => { [4.4, 5, 5.5].forEach((r, i) => Q('torus', 0, 0, 0, r, r, .8, [0xffe0a8, 0xc48cff, 0x7fd8ff][i], GL(1, { rx: PI / 2 }))); }, (m, t) => m.rotation.set(.35, t * .2, .3));
    },
    isle_gx_dust(P) { rocket(P, 0xf6f2ff, 0xe8586a); ring(5, a => P('sphere', cos(a) * 3, .2, sin(a) * 3, 1, .5, 1, 0xc8b8d8)); },
    isle_gx_twin(P, M) {  // two suns circling
      P('trunk', 0, 0, 0, 1.6, 3, 1.6, 0x6a5ab0); P('torus', 0, 3.2, 0, 1.5, 1.5, 2, 0xffd86a, { rx: PI / 2 });
      M(0, 6.6, 0, Q => { Q('sphere', 2.2, 0, 0, 1.5, 1.5, 1.5, 0xff9ad8, GL(.5)); Q('sphere', -2.2, 0, 0, 1.5, 1.5, 1.5, 0x7fb8ff, GL(.5)); for (let i = 0; i < 9; i++) Q('gem', (i - 4) * .5, sin(i * .8) * .6, 0, .16, .16, .16, 0xffffff, GL(2.4)); }, (m, t) => m.rotation.set(0, t * .6, sin(t * .4) * .3));
    },
    isle_gx_void(P, M) {  // the black hole
      ring(6, a => P('crystal', cos(a) * 2.8, -.2, sin(a) * 2.8, .9, 2.6, .9, 0x3a2f6a, { rz: cos(a) * .6, rx: -sin(a) * .6 }));
      M(0, 6.4, 0, Q => { Q('sphere', 0, 0, 0, 1.7, 1.7, 1.7, 0x05030c); [2.3, 2.9, 3.5, 4.2].forEach((r, i) => Q('torus', 0, 0, 0, r, r, .7, [0xffffff, 0xffc27a, 0xff7a9a, 0x7a4ae0][i], GL(2.2 - i * .4, { rx: PI / 2 }))); ring(7, (a, i) => Q('gem', cos(a) * (3 + i * .2), .1, sin(a) * (3 + i * .2), .2, .2, .2, 0xffe0b0, GL(2.4))); Q('torus', 0, 0, 0, 1.95, 1.95, .7, 0xffd8a0, GL(2)); }, (m, t) => m.rotation.set(.28, t * .9, .12));
    },
    isle_gx_crown(P, M) { // floating crown
      P('cyl', 0, 0, 0, 2.6, .8, 2.6, 0xe8f4ff); P('cyl', 0, .8, 0, 2, .7, 2, 0xffffff); P('sphere', 0, 2, 0, 2, .9, 2, 0x8a3ad0);
      M(0, 5.4, 0, Q => { Q('torus', 0, -.6, 0, 3, 3, 5, 0xffc83c, { rx: PI / 2, glow: .35 }); ring(8, (a, i) => { Q('crystal', cos(a) * 3, -.6, sin(a) * 3, 1.3, 3.6 + (i % 2) * 1.2, .8, 0xffd45a, { ry: -a + PI / 2, glow: .4 }); Q('gem', cos(a) * 3.15, .1, sin(a) * 3.15, .4, .5, .4, [0xff5a7a, 0x5ad1ff, 0x7aff9a, 0xc48cff][i % 4], GL(2)); Q('sphereLo', cos(a) * 3, 3.2 + (i % 2) * 1.2, sin(a) * 3, .3, .3, .3, 0xffffff, GL(1.6)); }); }, (m, t) => { m.rotation.y = t * .3; m.position.y = m.userData.y + sin(t * .9) * .3; });
    },
    isle_gx_dragon(P) {   // the nest and its egg
      ring(14, (a, i) => P('cyl6', cos(a) * 3.3, .1 + (i % 3) * .5, sin(a) * 3.3, .35, 3.6, .35, [0x4a3a5a, 0x5a4a6e][i % 2], { ry: -a, rx: PI / 2 + .12 })); ring(8, a => P('crystal', cos(a) * 4, 0, sin(a) * 4, .8, 3.6, .8, 0x2a1f44, { rz: -cos(a) * .55, rx: sin(a) * .55 }));
      P('sphere', 0, 4.2, 0, 2.4, 3.3, 2.4, 0x7a3ad0); [[1.2, 5.6, 1.6], [-1.3, 4.4, 1.8], [.2, 3.6, 2.3], [-.4, 6.6, 1], [1.7, 3.8, 1.5]].forEach(p => P('sphereLo', p[0], p[1], p[2], .55, .6, .4, 0xff7af0, GL(1.8)));
    },

    // ---- secret islands ----
    isle_sc_cave(P) {     // split geode
      P('hemi', 0, 3.9, .4, 4.4, 4.2, 4.1, 0x6a6a86, { rx: -PI / 2 }); P('torus', 0, 3.9, .4, 4.05, 3.8, 5, 0x8a86a8); P('sphere', 0, 3.9, .2, 3.9, 3.6, .6, 0x4a2f9a, GL(.35)); ring(9, (a, i) => P('crystal', cos(a) * 1.2, 3.9 + sin(a) * 1.1, .5, .7, 2 + (i % 3) * .6, .7, [0xb48cff, 0xff9ae8, 0x7fe8ff][i % 3], { rx: PI / 2 - sin(a) * .5, rz: -cos(a) * .5, glow: .8 }));
      ring(12, (a, i) => P('crystal', cos(a) * 3.2, 3.9 + sin(a) * 3, .5, .8, 1.9, .8, [0x7fe8ff, 0xb48cff, 0xff9ae8][i % 3], { rz: a + PI / 2, rx: 0, glow: .9 }));
    },
    isle_sc_lake(P) {     // crescent moon and swan
      for (let i = 0; i <= 14; i++) { const a = -2.1 + i / 14 * 4.2, k = sin(i / 14 * PI); P('sphere', -cos(a) * 3.8 + .6, 6.2 + sin(a) * 3.8, -1, .35 + k * .85, .35 + k * .85, .5 + k * .3, 0xfff2c0, GL(.9)); }
      P('sphere', .8, 1.4, 1.4, 2, 1.2, 1.3, 0xffffff); [-1, 1].forEach(s => P('sphere', 1.2, 2, 1.4 + s * .9, 1.6, .9, .35, 0xf0f6ff, { rz: .35 })); for (let i = 0; i < 7; i++) P('sphere', -.9 - sin(i * .5) * .65, 1.7 + i * .52, 1.4, .4, .45, .4, 0xffffff); P('sphere', -1.25, 5.3, 1.4, .6, .48, .45, 0xffffff); P('tier', -1.8, 5.25, 1.4, .24, .9, .24, 0xff9a3c, { rz: PI / 2 }); P('sphereLo', -1.45, 5.45, 1.8, .1, .1, .1, 0x1a1a2a); P('gem', -1.1, 5.95, 1.4, .3, .35, .3, 0xffd23c, GL(1.4));
    },
    isle_sc_mist(P) {     // a line of red gates
      [[3.2, 5.4, 1], [.4, 4.6, .85], [-2.2, 3.9, .72]].forEach(([z, h, s]) => { [-1, 1].forEach(k => { P('cyl', k * 2.2 * s, 0, z, .32 * s, h, .32 * s, 0xd8402e); P('cyl', k * 2.2 * s, 0, z, .45 * s, .7, .45 * s, 0x2a2a32); }); P('rbox', 0, h * .78, z, 5 * s, .4, .4, 0xd8402e); P('rbox', 0, h + .1, z, 6.6 * s, .5, .7, 0xd8402e); P('rbox', 0, h + .45, z, 7 * s, .3, .9, 0x2a2a32); });
      [-3.4, 3.4].forEach(x => { P('rbox', x, .8, 3.8, .7, 1.6, .7, 0x9aa0a8); P('rbox', x, 1.9, 3.8, 1, .8, 1, 0xffd28a, GL(1.6)); P('tier', x, 2.3, 3.8, .95, .8, .95, 0x7a808a); });
    },
    isle_sc_temple(P, M) { // the eclipse
      [-1, 1].forEach(s => { P('trunk', s * 2.8, 0, 0, .8, 6, .8, 0x4a3f72); P('gem', s * 2.8, 6.9, 0, .5, .9, .5, 0xc48cff, GL(2)); }); for (let i = 0; i < 3; i++) P('cyl', 0, i * .5, 0, 3 - i * .6, .5, 3 - i * .6, 0x5a4e88);
      M(0, 6.8, 0, Q => { Q('sphere', 0, 0, 0, 2.5, 2.5, 1.2, 0x0a0716); Q('torus', 0, 0, 0, 2.8, 2.8, 1.6, 0xffc870, GL(.9)); ring(16, (a, i) => Q('crystal', cos(a) * 3, sin(a) * 3, 0, .5, i % 2 ? 1.3 : 2.4, .3, 0xffc86a, { rz: a - PI / 2, glow: .7 })); }, (m, t) => { m.rotation.z = t * .15; });
    },
    isle_sc_garden(P) {   // birdcage greenhouse
      P('cyl', 0, 0, 0, 3.6, .7, 3.6, 0xf4ece0); ring(10, a => P('cyl6', cos(a) * 3.2, .6, sin(a) * 3.2, .12, 4.4, .12, 0xffffff)); [0, 1, 2, 3, 4].forEach(i => P('torusHalf', 0, 5, 0, 3.2, 3.2, .6, 0xffffff, { ry: i / 5 * PI })); [2.6, 5].forEach(y => P('torus', 0, y, 0, 3.2, 3.2, .9, 0xffffff, { rx: PI / 2 })); P('sphere', 0, 8.6, 0, .4, .6, .4, 0xffd86a, GL(1));
      P('trunk', 0, .6, 0, .5, 2.6, .5, 0x7a5a4a); [[0, 4.4, 0, 1.7], [1.2, 3.8, .4, 1.1], [-1.2, 3.9, -.2, 1.2]].forEach(b => P('sphere', b[0], b[1], b[2], b[3], b[3] * .85, b[3], 0xffa8cc, { sway: .2 })); ring(8, (a, i) => { P('sphere', cos(a) * 3.3, .9, sin(a) * 3.3, .6, .5, .6, 0x5cb34c); P('sphereLo', cos(a) * 3.5, 1.35, sin(a) * 3.5, .28, .28, .28, [0xff7aa2, 0xffd166, 0xc49aff][i % 3]); });
    },
    isle_sc_vault(P) {    // the giants' anvil
      P('rbox', 0, .7, 0, 4.4, 1.4, 3.2, 0x4a4650); P('trunk', 0, 1.2, 0, 1.7, 1.8, 1.4, 0x5a5662); P('rbox', 0, 3.6, 0, 6, 1.4, 2.6, 0x6a6674); P('tier', -3, 3.6, 0, 1, 2.8, 1, 0x6a6674, { rz: PI / 2 }); P('rbox', .6, 4.45, 0, 3.6, .3, .9, 0xff7a2a, GL(2.6));
      P('cyl', 2.6, 4.9, .2, .3, 6, .3, 0x8a5a34, { rz: .55 }); P('rbox', -.5, 10, .2, 3.6, 2, 2, 0x8a8698, { rz: .55 }); [-1.4, 1.4].forEach(k => P('rbox', -.5 + k * .85, 10 + k * .52, .2, .4, 2.2, 2.2, 0xffb24a, { rz: .55, glow: .5 }));
    },
    isle_sc_tree(P, M) {  // the tree's glowing heart
      ring(6, a => { for (let i = 0; i < 6; i++) { const k = i / 5, r = 3.6 * sin(k * PI) + .4 + (1 - k) * .8; P('trunk', cos(a + k) * r, k * 7.6 - .2, sin(a + k) * r, .62 - k * .3, 2, .62 - k * .3, 0x7a5a3e, { rx: sin(a + k) * (k - .5) * -1.6, rz: cos(a + k) * (k - .5) * 1.6 }); } });
      ring(5, (a, i) => P('sphere', cos(a) * 1.9, 8.6 + (i % 2) * .7, sin(a) * 1.9, 1.9, 1.3, 1.9, [0x4fa860, 0x62bb6c][i % 2], { sway: .3 }));
      M(0, 4.2, 0, Q => { [-1, 1].forEach(s => Q('sphere', s * .75, .5, 0, 1.05, 1.05, .8, 0xffd86a, GL(2.2))); Q('tier', 0, .5, 0, 1.6, -2.4, .8, 0xffd86a, GL(2.2)); }, (m, t) => { const b = Math.pow(Math.max(0, sin(t * 2.4)), 6) + Math.pow(Math.max(0, sin(t * 2.4 - .7)), 6) * .6; m.scale.setScalar(1 + b * .13); m.rotation.y = sin(t * .4) * .5; });
    },
    isle_sc_relic(P) {    // a stone giant's raised hand, holding light
      P('trunk', 0, -.2, 0, 1.9, 4, 1.7, 0xc8c0a8); P('rboxS', 0, 5, 0, 4, 3.2, 1.9, 0xc8c0a8); [[-1.5, 3, -.12], [-.5, 3.6, -.04], [.5, 3.5, .05], [1.5, 2.8, .14]].forEach(([x, l, r]) => { P('rboxS', x, 6.2 + l * .3, .1, .92, l * .75, 1.1, 0xd4ccb4, { rz: -r }); P('rboxS', x + r * 3, 6.4 + l * .75, .5, .82, l * .55, 1, 0xc8c0a8, { rx: .5, rz: -r }); }); P('rboxS', -2.5, 5.3, .6, 1, 2.6, 1.1, 0xd4ccb4, { rz: .7, rx: .3 });
      P('gem', 0, 7, 2.6, .9, 1.3, .9, 0x8fe4ff, GL(2.4)); P('torus', 0, 2.6, 0, 1.85, 1.75, 2.4, 0xffd86a, { rx: PI / 2 }); [[1.9, 3.8, .9], [-1.8, 6.4, .8], [1, 1, 1.6]].forEach(p => P('sphere', p[0], p[1], p[2], .7, .35, .5, 0x6fae5a));
    },

    // ---- underground ----
    isle_und_hub(P, M) {  // drilling machine
      P('rboxS', 0, 3, -1.2, 4.2, 3.6, 5, 0xffb42e, GL(.22)); P('rboxS', 0, 4.6, -.6, 3, 2, 2.4, 0xffd86a, GL(.22)); P('rboxS', 0, 4.8, .7, 2.4, 1.2, .4, 0x9fe8ff, GL(1.1)); [-1, 1].forEach(s => { P('rboxS', s * 2.3, 1.1, -1.2, 1.2, 2, 5.6, 0x3a3640); [-2.4, -.8, .8].forEach(z => P('cyl', s * 2.95, 1.1, z - .4, .6, .3, .6, 0x8a8698, { rz: PI / 2 })); P('sphere', s * 1.4, 3, 1.45, .45, .45, .3, 0xfff0b0, GL(2.6)); }); P('cyl', 1.3, 5, -2.8, .3, 2, .3, 0x5a5662);
      M(0, 2.9, 1.6, Q => { Q('tier', 0, 0, 0, 1.8, 4.2, 1.8, 0xa8a4b4, { rx: PI / 2 }); for (let i = 0; i < 12; i++) { const k = i / 12, r = 1.7 * (1 - k * .85); Q('rbox', cos(i * .9) * r, sin(i * .9) * r, .3 + k * 3.6, .5, .5, .5, 0x6a6674, { rz: i * .9 }); } }, (m, t) => { m.rotation.z = t * 2; });
    },
    isle_und_cavern(P, M) { // crystal jellyfish
      ring(6, (a, i) => P('crystal', cos(a) * 2.6, -.2, sin(a) * 2.6, 1.2, 2.6 + (i % 2) * 1.4, 1.2, [0x4ad8ff, 0x7a8aff][i % 2], { rz: -cos(a) * .4, rx: sin(a) * .4, glow: 1.2 }));
      M(0, 7.2, 0, Q => { Q('hemi', 0, 0, 0, 3, 2.6, 3, 0x6ae0ff, GL(1.1)); Q('torus', 0, 0, 0, 2.95, 2.95, 1.6, 0xd8f8ff, GL(1.6, { rx: PI / 2 })); ring(9, (a, i) => { for (let k = 0; k < 5; k++) Q('sphereLo', cos(a) * (2.1 + sin(k * 1.3 + i) * .3), -.6 - k * .85, sin(a) * (2.1 + sin(k * 1.3 + i) * .3), .24 - k * .03, .5, .24 - k * .03, 0xb48cff, GL(1.6)); }); [-.8, .8].forEach(x => Q('sphereLo', x, 1, 2.6, .28, .36, .2, 0x10203a)); }, (m, t) => { const k = 1 + sin(t * 1.6) * .06; m.scale.set(k, 2 - k, k); m.position.y = m.userData.y + sin(t * .8) * .6; m.rotation.y = sin(t * .3) * .4; });
    },
    isle_und_magma(P, M) { volcano(P, 0x5a3a36, 0xff4406); smoke(M, 0x4a3030, 7.4); },
    isle_und_bones(P) { skeleton(P, 0xe8d4b0, 0x7affc4); },
    isle_und_core(P, M) {  // the planet's core
      ring(4, a => { P('trunk', cos(a) * 3.4, 0, sin(a) * 3.4, .7, 4.6, .7, 0x5a3a28, { rz: cos(a) * .35, rx: -sin(a) * .35 }); P('gem', cos(a) * 2, 4.9, sin(a) * 2, .4, .7, .4, 0xffd23c, GL(2.4)); }); P('cyl', 0, 0, 0, 2.4, .8, 2.4, 0x7a4a2e);
      P('sphere', 0, 6.8, 0, 1.7, 1.7, 1.7, 0xff8a1e, GL(1.3)); gyro(M, 6.8, 3.3, 0xa86a3a, 0xffd06a);
    },
  };

  // c = { B, geo, isle, st, col, tint, angle, batch, propMat, group } → [{mesh, tick}]
  function build(c) {
    const def = MARK[c.isle.id];
    if (!def) return [];
    const { B, geo, isle, st, angle, col } = c, s = isle.r >= 17 ? 1.12 : 1;
    const D = isle.r + 10.5, x = cos(angle) * D, z = sin(angle) * D, y = isle.underground ? 1.5 : 3, ry = Math.atan2(-cos(angle), -sin(angle));
    B.at(x, y, z, ry, s); B.swayH = 14;
    const P = (g, px, py, pz, sx, sy, sz, cl, o) => B.part(geo(g), px, py, pz, sx, sy, sz, cl, o);
    // the rock it stands on
    const g0 = st.grass || st.top || st.rock[0], top = typeof g0 === 'number' ? g0 : Array.isArray(g0) ? g0[0] : st.rock[0];
    P('puck', 0, 0, 0, 5.4, 1.1, 5.4, top);
    P('tier', 0, -.35, 0, 5.1, -6.4, 5.1, col(st.rock[0])); P('rockHi0', 1.2, -2, .8, 3.2, 2.2, 3, col(st.rock[0]).multiplyScalar(.88)); P('rockHi1', -1.4, -2.4, -.6, 2.8, 2.4, 2.8, col(st.rock[1] || st.rock[0]).multiplyScalar(.92));
    const movers = [];
    const M = (mx, my, mz, fn, tick) => {
      const Q = new c.Batch(); Q.at(0, 0, 0, 0, 1);
      fn((g, px, py, pz, sx, sy, sz, cl, o) => Q.part(geo(g), px, py, pz, sx, sy, sz, cl, o));
      const m = Q.mesh(c.propMat, false);
      m.receiveShadow = false;
      m.matrixAutoUpdate = true;
      const w = new THREE.Group();
      w.position.set(x, y, z); w.rotation.y = ry; w.scale.setScalar(s);
      m.position.set(mx, my, mz); m.userData.y = my;
      w.add(m); c.group.add(w);
      movers.push({ mesh: m, tick, root: w });
    };
    def(P, M);
    return movers;
  }
  return { build, MARK };
})();
