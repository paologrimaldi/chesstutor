// Draws the pieces, the board and the room behind the glass. Our own models, rendered with three.js (MIT).
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

const lathe = (pts, seg = 96) => {
  // Points are [radius, height]; "s" marks a smooth curve through neighbours, otherwise the edge is crisp.
  const out = [];
  for (const run of pts) {
    const v = run.map(([x, y]) => new THREE.Vector2(x, y));
    out.push(...(v.length > 2 ? new THREE.SplineCurve(v).getPoints(v.length * 8) : v));
  }
  const g = new THREE.LatheGeometry(out, seg);
  g.computeVertexNormals();
  return g;
};
const base = (r) => [[[0, 0], [r, 0]], [[r, 0], [r * 1.03, .05], [r, .13]], [[r * .95, .14], [r * .95, .19]], [[r * .95, .19], [r * .88, .3], [r * .72, .37]], [[r * .74, .38], [r * .74, .43]]];
const MODELS = {
  p: () => [lathe([...base(.42), [[.3, .43], [.2, .6], [.15, .82]], [[.27, .84], [.29, .88], [.25, .93]], [[.13, .94], [.13, .96]]]), [new THREE.SphereGeometry(.25, 64, 48), [0, 1.14, 0]]],
  // Each outline is exaggerated a little, so that it reads at a glance: a broad tower, a pointed mitre, a wide crown, a tall cross.
  r: () => {
    const parts = [lathe([...base(.5), [[.4, .43], [.34, .58], [.33, .92]], [[.46, .96], [.49, 1.0], [.48, 1.06]], [[.48, 1.06], [.48, 1.16]], [[.48, 1.16], [.3, 1.16]], [[.3, 1.16], [.3, 1.08]], [[.3, 1.08], [0, 1.08]]])];
    for (let i = 0; i < 5; i++) {
      const s = new THREE.Shape(); const a = .4;
      s.absarc(0, 0, .48, -a, a, false); s.absarc(0, 0, .3, a, -a, true);
      const g = new THREE.ExtrudeGeometry(s, { depth: .2, bevelEnabled: true, bevelSize: .008, bevelThickness: .008, bevelSegments: 2, curveSegments: 12 });
      g.rotateX(-Math.PI / 2); g.rotateY((i * Math.PI * 2) / 5 + Math.PI / 2);
      parts.push([g, [0, 1.14, 0]]);
    }
    return parts;
  },
  b: () => {
    const parts = [lathe([...base(.42), [[.27, .43], [.16, .58], [.13, .78]], [[.29, .8], [.31, .84], [.27, .89]], [[.15, .9], [.15, .93]], [[.15, .93], [.32, 1.12], [.27, 1.38], [.05, 1.68]]]), [new THREE.SphereGeometry(.085, 32, 24), [0, 1.73, 0]]];
    // The cut in the mitre: a thin dark band on its front.
    const slit = new THREE.BoxGeometry(.34, .05, .12); slit.rotateZ(.95);
    parts.push([slit, [.1, 1.32, .25], "slit"]);
    return parts;
  },
  q: () => {
    const parts = [lathe([...base(.5), [[.34, .43], [.2, .66], [.15, .98]], [[.3, 1.0], [.32, 1.04], [.28, 1.09]], [[.17, 1.1], [.17, 1.13]], [[.17, 1.13], [.26, 1.3], [.5, 1.52]], [[.5, 1.52], [.42, 1.53]], [[.42, 1.53], [.2, 1.56], [0, 1.6]]]), [new THREE.SphereGeometry(.09, 32, 24), [0, 1.64, 0]]];
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + Math.PI / 2, x = Math.cos(a), z = Math.sin(a), spike = new THREE.ConeGeometry(.215, .5, 24);
      parts.push([spike, [x * .4, 1.6, z * .4]], [new THREE.SphereGeometry(.095, 24, 18), [x * .41, 1.86, z * .41]]);
    }
    return parts;
  },
  k: () => {
    const w = .085, W = .25, cross = new THREE.Shape();
    cross.moveTo(-w * 1.3, 0); cross.lineTo(-w * .8, .17); cross.lineTo(-W, .13); cross.lineTo(-W, .36); cross.lineTo(-w * .8, .32); cross.lineTo(-w * 1.4, .52); cross.lineTo(w * 1.4, .52); cross.lineTo(w * .8, .32); cross.lineTo(W, .36); cross.lineTo(W, .13); cross.lineTo(w * .8, .17); cross.lineTo(w * 1.3, 0);
    const g = new THREE.ExtrudeGeometry(cross, { depth: .1, bevelEnabled: true, bevelSize: .02, bevelThickness: .02, bevelSegments: 3 });
    return [lathe([...base(.52), [[.4, .43], [.29, .66], [.25, .98]], [[.4, 1.0], [.42, 1.04], [.38, 1.09]], [[.26, 1.1], [.26, 1.13]], [[.26, 1.13], [.32, 1.28], [.43, 1.44]], [[.43, 1.44], [.44, 1.48], [.4, 1.51]], [[.4, 1.51], [.26, 1.6], [.08, 1.65]], [[.08, 1.65], [0, 1.66]]]), [g, [0, 1.6, -.05]]];
  },
  n: () => {
    const s = new THREE.Shape();
    // The horse's head seen from the side, looking left.
    s.moveTo(-.27, 0); s.bezierCurveTo(-.27, .22, -.05, .34, -.04, .54); s.bezierCurveTo(-.1, .57, -.18, .56, -.24, .52); s.bezierCurveTo(-.3, .45, -.36, .42, -.42, .44);
    s.bezierCurveTo(-.5, .47, -.52, .56, -.47, .64); s.bezierCurveTo(-.4, .76, -.35, .86, -.3, .98); s.bezierCurveTo(-.26, 1.06, -.2, 1.11, -.14, 1.14); s.lineTo(-.13, 1.3);
    s.bezierCurveTo(-.05, 1.27, 0, 1.22, .03, 1.16); s.bezierCurveTo(.24, 1.08, .38, .88, .39, .6); s.bezierCurveTo(.4, .36, .3, .2, .31, 0); s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: .2, bevelEnabled: true, bevelSize: .075, bevelThickness: .11, bevelSegments: 10, curveSegments: 28 });
    const parts = [lathe([...base(.47), [[.35, .43], [0, .43]]]), [g, [.01, .45, -.1]]];
    for (const z of [.205, -.205]) parts.push([new THREE.SphereGeometry(.036, 20, 16), [-.2, 1.31, z], "slit"]);
    const nostril = new THREE.SphereGeometry(.024, 16, 12); parts.push([nostril, [-.42, .99, .2], "slit"]);
    return parts;
  },
};

function wood(hex, dark) {
  const c = document.createElement("canvas"); c.width = c.height = 512; const x = c.getContext("2d");
  x.fillStyle = hex; x.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 160; i++) { x.strokeStyle = `rgba(${dark},${.02 + Math.random() * .07})`; x.lineWidth = .5 + Math.random() * 2.5; const y = Math.random() * 512; x.beginPath(); x.moveTo(0, y); x.bezierCurveTo(170, y + Math.random() * 16 - 8, 340, y + Math.random() * 16 - 8, 512, y); x.stroke(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
}
const looks = () => ({
  w: [new THREE.MeshPhysicalMaterial({ map: wood("#f3dcae", "150,95,35"), roughness: .36, clearcoat: .7, clearcoatRoughness: .18 }), new THREE.MeshStandardMaterial({ color: "#7a4a1c", roughness: .8 })],
  b: [new THREE.MeshPhysicalMaterial({ map: wood("#46332d", "0,0,0"), roughness: .3, clearcoat: 1, clearcoatRoughness: .14 }), new THREE.MeshStandardMaterial({ color: "#c79a62", roughness: .5, metalness: .4 })],
});
export function build(type, look) {
  const g = new THREE.Group();
  for (const part of MODELS[type]()) {
    const [geo, pos, kind] = Array.isArray(part) ? part : [part, [0, 0, 0]];
    const m = new THREE.Mesh(geo, kind ? look[1] : look[0]); m.material.side = THREE.DoubleSide; m.position.set(...pos); m.castShadow = m.receiveShadow = true; g.add(m);
  }
  return g;
}
function studio(w, h, alpha) {
  const r = new THREE.WebGLRenderer({ antialias: true, alpha, preserveDrawingBuffer: true });
  r.setSize(w, h); r.toneMapping = THREE.ACESFilmicToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene(); scene.environment = new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment(), .04).texture;
  return { r, scene };
}
const shrink = (src, w, h, type = "image/webp", q = .9, blur = 0) => { const c = document.createElement("canvas"); c.width = w; c.height = h; const x = c.getContext("2d"); x.imageSmoothingQuality = "high"; if (blur) x.filter = `blur(${blur}px)`; x.drawImage(src, -blur * 2, -blur * 2, w + blur * 4, h + blur * 4); return c.toDataURL(type, q); };

window.pieces = () => {
  const { r, scene } = studio(1024, 1024, true); r.setClearColor(0, 0); r.toneMappingExposure = 1.05; scene.environmentIntensity = .55;
  const key = new THREE.DirectionalLight("#fff0d8", 3.2); key.position.set(-3, 5, 4); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 5; key.shadow.normalBias = .02; Object.assign(key.shadow.camera, { left: -2, right: 2, top: 3, bottom: -2 }); scene.add(key);
  const rim = new THREE.DirectionalLight("#cfe4ff", 3.4); rim.position.set(4, 3, -3); scene.add(rim);
  const rim2 = new THREE.DirectionalLight("#ffd9a0", 2.2); rim2.position.set(-4, 2, -3); scene.add(rim2);
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 30); const e = .3; cam.position.set(0, Math.sin(e) * 10, Math.cos(e) * 10); cam.lookAt(0, 0, 0);
  const L = looks(), out = {};
  // Seen from above on a small square, real proportions look thin: the tall pieces are made stockier.
  const tall = { p: .98, r: .98, n: .93, b: .9, q: .86, k: .84 }, fill = { p: .72, r: .78, n: .88, b: .9, q: .9, k: .95 };
  for (const c of ["w", "b"]) for (const t of "prnbqk") {
    const g = build(t, L[c]); g.scale.y = tall[t]; if (t === "n") g.rotation.y = -.22; scene.add(g); g.updateMatrixWorld(true); cam.updateMatrixWorld(true);
    const v = new THREE.Vector3(), inv = cam.matrixWorldInverse; let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
    g.traverse((m) => { if (!m.isMesh) return; const p = m.geometry.attributes.position; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld).applyMatrix4(inv); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); } });
    const half = (y1 - y0) / fill[t] / 2, mid = (x0 + x1) / 2;
    cam.left = mid - half; cam.right = mid + half; cam.bottom = y0 - half * .05; cam.top = cam.bottom + 2 * half; cam.updateProjectionMatrix();
    r.render(scene, cam); scene.remove(g);
    // A dark edge keeps the shape clear on both kinds of square.
    const o = document.createElement("canvas"); o.width = o.height = 1024; const x = o.getContext("2d"), E = c === "w" ? 13 : 9;
    for (let a = 0; a < 32; a++) x.drawImage(r.domElement, Math.cos(a / 32 * 6.2832) * E, Math.sin(a / 32 * 6.2832) * E);
    x.globalCompositeOperation = "source-in"; x.fillStyle = c === "w" ? "#4a2a12" : "#120a08"; x.fillRect(0, 0, 1024, 1024); x.globalCompositeOperation = "source-over"; x.drawImage(r.domElement, 0, 0);
    out[c + t.toUpperCase()] = shrink(o, 256, 256);
  }
  return out;
};

window.board = () => {
  const S = 1200, q = S / 8, c = document.createElement("canvas"); c.width = c.height = S; const x = c.getContext("2d");
  const grain = (l, t, w, h, base, dk, n) => {
    x.save(); x.beginPath(); x.rect(l, t, w, h); x.clip(); x.fillStyle = base; x.fillRect(l, t, w, h);
    const bend = Math.random() * 60 - 30, knot = Math.random() * h;
    for (let i = 0; i < n; i++) { const y = t - 30 + Math.random() * (h + 60), a = .03 + Math.random() * .11; x.strokeStyle = `rgba(${dk},${a})`; x.lineWidth = .5 + Math.random() * 2.2; const pull = 18 * Math.exp(-(((y - t - knot) / 40) ** 2)) * Math.sign(y - t - knot); x.beginPath(); x.moveTo(l, y); x.bezierCurveTo(l + w * .3, y + bend * .3 + pull, l + w * .7, y - bend * .3 + pull, l + w, y + bend * .2); x.stroke(); }
    for (let i = 0; i < 90; i++) { x.fillStyle = `rgba(${dk},${Math.random() * .16})`; x.fillRect(l + Math.random() * w, t + Math.random() * h, 6 + Math.random() * 22, .8); }
    x.restore();
  };
  const light = ["#e9cd9f", "#e4c594", "#edd3a8", "#dfbf8e"], dark = ["#a06a40", "#99633a", "#a87247", "#925c35"];
  for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) { const d = (r + f) % 2; grain(f * q, r * q, q, q, (d ? dark : light)[Math.floor(Math.random() * 4)], d ? "50,22,6" : "130,80,30", d ? 46 : 34); x.strokeStyle = "rgba(40,18,6,.35)"; x.lineWidth = 1; x.strokeRect(f * q + .5, r * q + .5, q - 1, q - 1); }
  const squares = c.toDataURL("image/webp", .82);
  c.width = 1024; c.height = 256; grain(0, 0, 1024, 256, "#4a2b1a", "18,6,0", 170);
  return { squares, frame: c.toDataURL("image/webp", .75) };
};

window.room = (W, H, blur) => {
  const { r, scene } = studio(W, H, false); scene.background = new THREE.Color("#0a1512"); scene.fog = new THREE.Fog("#0a1512", 9, 22); scene.environmentIntensity = .16; r.toneMappingExposure = 1.05;
  const c = document.createElement("canvas"); c.width = c.height = 512; const x = c.getContext("2d"); x.fillStyle = "#1d5143"; x.fillRect(0, 0, 512, 512); for (let i = 0; i < 60000; i++) { x.fillStyle = `rgba(${Math.random() > .5 ? "255,255,255" : "0,0,0"},.05)`; x.fillRect(Math.random() * 512, Math.random() * 512, 1.5, 1.5); }
  const felt = new THREE.CanvasTexture(c); felt.wrapS = felt.wrapT = THREE.RepeatWrapping; felt.repeat.set(10, 10); felt.colorSpace = THREE.SRGBColorSpace;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshStandardMaterial({ map: felt, roughness: .95 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  const lamp = new THREE.SpotLight("#ffc98a", 420, 40, .62, .9, 2); lamp.position.set(-4.5, 9, 2.5); lamp.target.position.set(.5, 0, -1); lamp.castShadow = true; lamp.shadow.mapSize.set(2048, 2048); lamp.shadow.radius = 8; scene.add(lamp, lamp.target);
  const back = new THREE.PointLight("#7fb6ff", 60, 30, 2); back.position.set(7, 4, -7); scene.add(back);
  const L = looks(); const put = (t, col, px, pz, ry = 0, lie) => { const g = build(t, L[col]); g.position.set(px, lie ? .42 : 0, pz); g.rotation.y = ry; if (lie) g.rotation.z = Math.PI / 2 - .1; scene.add(g); };
  put("k", "w", 3.1, -.6, .3); put("q", "b", 4.6, -2.2); put("n", "w", 1.4, -2.6, .5); put("r", "b", -4.4, -2.8); put("b", "w", -2.9, -3.8); put("p", "b", 2.1, .9); put("p", "w", -3.6, -.7); put("n", "b", 6.0, -.2, 2.6); put("k", "b", -.6, -4.6, .5, true); put("p", "w", 5.2, 1.0); put("q", "w", -6.2, -4.4);
  const cam = new THREE.PerspectiveCamera(38, W / H, .1, 60); cam.position.set(0, 3.3, 7.6); cam.lookAt(.2, .7, -1.2); r.render(scene, cam);
  return shrink(r.domElement, W, H, "image/webp", .8, blur);
};
