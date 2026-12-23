// The room in 3D, built from the same boxes as the drawings. It only looks: everything is
// changed on the plan, and this view follows.
import {
  BoxGeometry, CanvasTexture, Color, CylinderGeometry, DirectionalLight, Group, HemisphereLight, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  OrbitControls, PCFShadowMap, PerspectiveCamera, RepeatWrapping, Scene, SRGBColorSpace, Vector3, WebGLRenderer,
} from "../vendor/three-room.js";
import { partsOf, shade } from "../shared/furniture.js";
import { alongWall, doorSwing, footprint } from "./geometry.js";

const WALL_THICK = 8, DOOR_HIGH = 200;
const OUTWARD = { north: [0, -1], south: [0, 1], west: [-1, 0], east: [1, 0] };

export class RoomView {
  constructor(host, store, { gap }) {
    this.host = host;
    this.store = store;
    this.gap = gap;
    this.renderer = new WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.canvas = this.renderer.domElement;
    this.canvas.setAttribute("role", "img");
    host.append(this.canvas);
    this.scene = new Scene();
    this.scene.background = new Color("#dfe7e1");
    this.camera = new PerspectiveCamera(34, 1, 10, 6000);
    this.scene.add(new HemisphereLight("#ffffff", "#e3ddcf", 2.3));
    this.sun = new DirectionalLight("#fff3dc", 1.9);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 1.2;
    this.scene.add(this.sun, this.sun.target);
    this.grain = RoomView.woodGrain();
    this.floorMap = RoomView.boards();
    this.world = null;
    this.angle = Math.PI * 0.2;
    this.controls = new OrbitControls(this.camera, this.canvas);
    this.controls.enablePan = false;
    this.controls.enableZoom = false;
    this.controls.minPolarAngle = 0.25;
    this.controls.maxPolarAngle = 1.35;
    this.controls.addEventListener("change", () => { this.hideNearWalls(); this.render(); });
    // Up and down swipes scroll the page; sideways ones turn the room.
    this.canvas.style.touchAction = "pan-y";
    new ResizeObserver(() => this.resize()).observe(host);
    this.framed = "";
  }

  static woodGrain() {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 256;
    const c = canvas.getContext("2d");
    c.fillStyle = "#fff"; c.fillRect(0, 0, 256, 256);
    let seed = 7;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 90; i++) {
      const y = random() * 256;
      c.strokeStyle = `rgba(70,45,20,${0.04 + random() * 0.13})`; c.lineWidth = 0.6 + random() * 1.8;
      c.beginPath(); c.moveTo(0, y); c.bezierCurveTo(80, y + random() * 8 - 4, 170, y + random() * 8 - 4, 256, y); c.stroke();
    }
    const map = new CanvasTexture(canvas);
    map.wrapS = map.wrapT = RepeatWrapping; map.colorSpace = SRGBColorSpace;
    return map;
  }

  static boards() {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 512;
    const c = canvas.getContext("2d");
    let seed = 11;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let row = 0; row < 8; row++) {
      let x = -random() * 200;
      while (x < 512) {
        const length = 170 + random() * 160, light = 71 + random() * 9;
        c.fillStyle = `hsl(36 26% ${light}%)`; c.fillRect(x, row * 64, length, 64);
        c.strokeStyle = "rgba(80,60,35,0.35)"; c.lineWidth = 1.4; c.strokeRect(x, row * 64, length, 64);
        for (let i = 0; i < 7; i++) { c.strokeStyle = `rgba(90,65,35,${random() * 0.12})`; const y = row * 64 + random() * 64; c.beginPath(); c.moveTo(x + 2, y); c.lineTo(x + length - 2, y + random() * 4 - 2); c.stroke(); }
        x += length;
      }
    }
    const map = new CanvasTexture(canvas);
    map.wrapS = map.wrapT = RepeatWrapping; map.colorSpace = SRGBColorSpace; map.anisotropy = 4;
    return map;
  }

  resize() {
    const { width, height } = this.host.getBoundingClientRect();
    if (width < 20 || height < 20) return;
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.framed = "";
    this.draw();
  }

  /** Look at the whole room again when its size or the frame changes. */
  frame(room) {
    const key = [room.width, room.depth, room.height, this.camera.aspect.toFixed(2)].join();
    if (key === this.framed) return;
    this.framed = key;
    const middle = new Vector3(room.width / 2, room.height * 0.4, room.depth / 2);
    const tall = Math.tan((this.camera.fov * Math.PI) / 360), wide = tall * this.camera.aspect, up = 0.72;
    // Far enough to keep every corner in the frame, whichever way the room is turned.
    let distance = 0;
    for (let angle = 0; angle < Math.PI * 2; angle += Math.PI / 8) {
      const back = new Vector3(Math.sin(angle) * Math.cos(up), Math.sin(up), Math.cos(angle) * Math.cos(up));
      const right = new Vector3(Math.cos(angle), 0, -Math.sin(angle)), over = back.clone().cross(right);
      for (const x of [-WALL_THICK, room.width + WALL_THICK]) for (const y of [0, room.height]) for (const z of [-WALL_THICK, room.depth + WALL_THICK]) {
        const corner = new Vector3(x, y, z).sub(middle);
        distance = Math.max(distance, corner.dot(back) + Math.max(Math.abs(corner.dot(right)) / wide, Math.abs(corner.dot(over)) / tall));
      }
    }
    distance *= 1.04;
    this.camera.position.set(middle.x + Math.sin(this.angle) * Math.cos(up) * distance, middle.y + Math.sin(up) * distance, middle.z + Math.cos(this.angle) * Math.cos(up) * distance);
    this.controls.target.copy(middle);
    this.camera.updateProjectionMatrix();
    this.controls.update();
  }

  turn(by) {
    const around = this.camera.position.clone().sub(this.controls.target);
    around.applyAxisAngle(new Vector3(0, 1, 0), by);
    this.camera.position.copy(this.controls.target).add(around);
    this.controls.update();
  }

  box(w, h, d, material, shadow = true) {
    const mesh = new Mesh(new BoxGeometry(w, h, d), material);
    mesh.castShadow = shadow; mesh.receiveShadow = true;
    return mesh;
  }

  draw() {
    const { room, items, openings } = this.store.state;
    if (this.world) { this.scene.remove(this.world); this.world.traverse((node) => { node.geometry?.dispose(); if (node.material && !node.material.userData.keep) node.material.dispose(); }); }
    this.world = new Group();
    this.walls = [];
    const floorMap = this.floorMap;
    floorMap.repeat.set(room.width / 130, room.depth / 130);
    const floor = this.box(room.width, 6, room.depth, new MeshStandardMaterial({ map: floorMap, roughness: 0.85 }), false);
    floor.position.set(room.width / 2, -3, room.depth / 2);
    this.world.add(floor);
    for (const wall of ["north", "east", "south", "west"]) this.drawWall(room, wall, openings.filter((o) => o.wall === wall));
    const bad = new Set(this.store.problems().filter((p) => p.level === "bad").flatMap((p) => p.ids));
    for (const item of items) this.world.add(this.drawItem(item, bad.has(item.id)));
    this.drawGap(room);
    this.scene.add(this.world);
    const reach = Math.max(room.width, room.depth);
    this.sun.position.set(room.width * 0.75, room.height * 2.6, room.depth * 0.95);
    this.sun.target.position.set(room.width * 0.45, 0, room.depth * 0.4);
    Object.assign(this.sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 10, far: room.height * 5 + reach });
    this.sun.shadow.camera.updateProjectionMatrix();
    this.canvas.setAttribute("aria-label", `The room in 3D with ${items.length ? items.map((i) => i.name).join(", ") : "no furniture"}.`);
    this.frame(room);
    this.hideNearWalls();
    this.render();
  }

  drawWall(room, wall, openings) {
    const group = new Group();
    const paint = new MeshStandardMaterial({ color: "#f3f5f0", roughness: 0.95 });
    const length = wall === "north" || wall === "south" ? room.width : room.depth;
    const piece = (from, to, low, high, material = paint, thick = WALL_THICK, away = -WALL_THICK) => {
      if (to - from < 0.5 || high - low < 0.5) return null;
      const r = alongWall(room, wall, from, to - from, thick, away);
      const mesh = this.box(r.w, high - low, r.h, material, false);
      mesh.position.set(r.x + r.w / 2, (low + high) / 2, r.y + r.h / 2);
      group.add(mesh);
      return mesh;
    };
    let at = 0;
    for (const o of [...openings].sort((a, b) => a.at - b.at)) {
      piece(at, o.at, 0, room.height);
      const low = o.type === "window" ? o.sill : 0;
      const high = o.type === "window" ? Math.min(room.height - 12, o.sill + 120) : Math.min(DOOR_HIGH, room.height - 8);
      piece(o.at, o.at + o.width, 0, low);
      piece(o.at, o.at + o.width, high, room.height);
      const frame = new MeshStandardMaterial({ color: "#fdfdfb", roughness: 0.6 });
      piece(o.at, o.at + 3, low, high, frame, WALL_THICK + 3, -WALL_THICK); piece(o.at + o.width - 3, o.at + o.width, low, high, frame, WALL_THICK + 3, -WALL_THICK);
      piece(o.at, o.at + o.width, high - 3, high, frame, WALL_THICK + 3, -WALL_THICK);
      if (o.type === "window") {
        piece(o.at, o.at + o.width, low, low + 3, frame, WALL_THICK + 6, -WALL_THICK);
        piece(o.at + o.width / 2 - 1.5, o.at + o.width / 2 + 1.5, low, high, frame, 4, -6);
        const glass = piece(o.at, o.at + o.width, low, high, new MeshBasicMaterial({ color: "#cfe4ea" }), 1, -5);
        if (glass) glass.receiveShadow = false;
      } else this.drawDoor(room, o, high);
      at = o.at + o.width;
    }
    piece(at, length, 0, room.height);
    this.world.add(group);
    this.walls.push({ wall, group });
  }

  drawDoor(room, o, high) {
    const s = doorSwing(room, o), flat = o.wall === "north" || o.wall === "south", out = o.opens === "out" ? -1 : 1;
    const closed = flat ? Math.atan2(0, s.dx) : Math.atan2(s.dy, 0);
    const open = flat ? Math.atan2(s.dy * out, 0) : Math.atan2(0, s.dx * out);
    let sweep = open - closed;
    if (sweep > Math.PI) sweep -= 2 * Math.PI; if (sweep < -Math.PI) sweep += 2 * Math.PI;
    const leaf = this.box(o.width - 4, high - 4, 4, new MeshStandardMaterial({ color: "#b9cabf", roughness: 0.7 }));
    leaf.position.set((o.width - 4) / 2, high / 2, 0);
    const knob = new Mesh(new BoxGeometry(12, 3, 12), new MeshStandardMaterial({ color: "#4a4a44", roughness: 0.4 }));
    knob.position.set(o.width - 12, 100, 0);
    const hinge = new Group();
    hinge.add(leaf, knob);
    hinge.position.set(s.cx, 0, s.cy);
    hinge.rotation.y = -(closed + sweep * 0.72);
    this.world.add(hinge);
  }

  drawItem(item, bad) {
    const group = new Group(), f = footprint(item);
    const finish = new Map();
    for (const part of partsOf(item)) {
      let color = part.fabric || shade(item.color || "#c8cdc4", part.tone || 0);
      if (bad) color = `#${new Color(color).lerp(new Color("#d2341c"), 0.62).getHexString()}`;
      const key = color + (part.fabric ? "f" : "w");
      if (!finish.has(key)) finish.set(key, new MeshStandardMaterial({ color, roughness: part.fabric ? 1 : 0.72, map: part.fabric || item.own ? null : this.grain }));
      const mesh = part.shape === "rod" ? new Mesh(new CylinderGeometry(part.w / 2, part.w / 2.6, part.h, 14), finish.get(key)) : new Mesh(new BoxGeometry(part.w, part.h, part.d), finish.get(key));
      mesh.position.set(part.x + part.w / 2 - item.w / 2, part.z + part.h / 2, part.y + part.d / 2 - item.d / 2);
      mesh.castShadow = mesh.receiveShadow = true;
      group.add(mesh);
    }
    group.position.set(f.x + f.w / 2, 0, f.y + f.h / 2);
    group.rotation.y = (-item.turn * Math.PI) / 180;
    return group;
  }

  drawGap(room) {
    const gap = this.gap();
    if (!gap) return;
    const r = alongWall(room, gap.wall, gap.start, gap.width, gap.depth);
    const high = Math.min(gap.height, 120);
    const air = new Mesh(new BoxGeometry(r.w - 1, high, r.h - 1), new MeshBasicMaterial({ color: "#f3c01c", transparent: true, opacity: 0.26, depthWrite: false }));
    air.position.set(r.x + r.w / 2, high / 2, r.y + r.h / 2);
    const mat = new Mesh(new BoxGeometry(r.w, 1, r.h), new MeshBasicMaterial({ color: "#f3c01c" }));
    mat.position.set(r.x + r.w / 2, 0.8, r.y + r.h / 2);
    this.world.add(air, mat);
  }

  /** Take away the walls that stand between the eye and the room. */
  hideNearWalls() {
    const { room } = this.store.state;
    const eye = this.camera.position;
    for (const { wall, group } of this.walls || []) {
      const [nx, nz] = OUTWARD[wall];
      const x = nx < 0 ? 0 : nx > 0 ? room.width : room.width / 2, z = nz < 0 ? 0 : nz > 0 ? room.depth : room.depth / 2;
      group.visible = (eye.x - x) * nx + (eye.z - z) * nz < 0;
    }
  }

  render() { this.renderer.render(this.scene, this.camera); }
}
