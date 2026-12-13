"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type RefObject } from "react";
import * as THREE from "three";
import {
  COIN_H, DISH_FLOOR, DISH_H, LIFT, N, PED_H, PUCK_H, STACK_R, TOP, flightPose, seatXZ, type Plate,
} from "./sim";

export interface Pt { x: number; y: number }
/** Called every frame with the screen positions of the six pucks and the pot, in canvas pixels. */
export type Projector = (seats: Pt[], pot: Pt, w: number, h: number) => void;
/** Turntable angle, shared with the drag handler outside the canvas. */
export interface Spin { angle: number; dragging: boolean }

const COLORS = {
  light: { plate: "#f3f3f0", ink: "#10131a", ped: "#e2e3e6", prussian: "#0b4f8a", carmine: "#c1121f", spent: "#9aa3b5", ground: "#c9ccd3" },
  dark: { plate: "#1b1f27", ink: "#eceef3", ped: "#2b303a", prussian: "#4f9be0", carmine: "#d42a36", spent: "#5d6576", ground: "#0f1217" },
};
type Palette = (typeof COLORS)["light"];

export default function PlateScene({ plate, spin, projector, reduce, dark, running }: {
  plate: Plate;
  spin: RefObject<Spin>;
  projector: RefObject<Projector | null>;
  reduce: boolean;
  dark: boolean;
  running: boolean;
}) {
  const c = dark ? COLORS.dark : COLORS.light;
  return (
    <Canvas
      shadows={{ enabled: true, type: THREE.PCFShadowMap }}
      dpr={[1, 2]}
      gl={{ alpha: true, antialias: true }}
      camera={{ fov: 30, position: [0, 9.5, 13.5], near: 0.1, far: 80 }}
      frameloop={running ? "always" : "never"}
      style={{ touchAction: "pan-y" }}
    >
      <Rig />
      <hemisphereLight args={["#ffffff", c.ground, dark ? 1.1 : 1.7]} />
      <directionalLight
        castShadow
        position={[5, 13, 7]}
        intensity={dark ? 1.6 : 2.1}
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-9}
        shadow-camera-right={9}
        shadow-camera-top={9}
        shadow-camera-bottom={-9}
        shadow-radius={6}
        shadow-bias={-0.0005}
      />
      <mesh rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[60, 60]} />
        <shadowMaterial opacity={0.13} />
      </mesh>
      <Turntable plate={plate} spin={spin} projector={projector} reduce={reduce} c={c} />
    </Canvas>
  );
}

/** fov 30 from (0, 9.5, 13.5) looking at (0, 0.4, 0); pulled back to z = 17 on narrow canvases. */
function Rig() {
  const { camera, size } = useThree();
  useEffect(() => {
    camera.position.set(0, 9.5, size.width < 640 ? 17 : 13.5);
    camera.lookAt(0, 0.4, 0);
    camera.updateProjectionMatrix();
  }, [camera, size.width]);
  return null;
}

const TICKS = Array.from({ length: 60 }, (_, i) => {
  const a = (i / 60) * Math.PI * 2;
  const len = i % 10 === 0 ? 0.46 : 0.22;
  const r = 5.18 - len / 2;
  return { key: i, len, pos: [Math.cos(a) * r, TOP + 0.006, Math.sin(a) * r] as const, rot: -a };
});
const POOL = 12;

function Turntable({ plate, spin, projector, reduce, c }: {
  plate: Plate;
  spin: RefObject<Spin>;
  projector: RefObject<Projector | null>;
  reduce: boolean;
  c: Palette;
}) {
  const table = useRef<THREE.Group>(null!);
  const pucks = useRef<(THREE.Mesh | null)[]>([]);
  const stacks = useRef<(THREE.Mesh | null)[][]>(Array.from({ length: N }, () => []));
  const dish = useRef<(THREE.Mesh | null)[]>([]);
  const fly = useRef<(THREE.Mesh | null)[]>([]);
  const potAnchor = useRef<THREE.Object3D>(null!);

  const geo = useMemo(
    () => ({
      coin: new THREE.CylinderGeometry(0.24, 0.24, COIN_H * 0.82, 40),
      stackCoin: new THREE.CylinderGeometry(0.2, 0.2, COIN_H * 0.82, 32),
      puck: new THREE.CylinderGeometry(0.34, 0.34, PUCK_H, 48),
      ped: new THREE.CylinderGeometry(0.42, 0.47, PED_H, 48),
    }),
    [],
  );
  const mat = useMemo(
    () => ({
      prussian: new THREE.MeshStandardMaterial({ roughness: 0.55 }),
      carmine: new THREE.MeshStandardMaterial({ roughness: 0.55 }),
      ink: new THREE.MeshStandardMaterial({ roughness: 0.6 }),
      pucks: Array.from({ length: N }, () => new THREE.MeshStandardMaterial({ roughness: 0.5 })),
    }),
    [],
  );
  const target = useMemo(() => ({ ink: new THREE.Color(), receiving: new THREE.Color(), spent: new THREE.Color() }), []);
  useEffect(() => {
    mat.prussian.color.set(c.prussian);
    mat.carmine.color.set(c.carmine);
    mat.ink.color.set(c.ink);
    target.ink.set(c.ink);
    target.receiving.set(c.prussian);
    target.spent.set(c.spent);
    mat.pucks.forEach((m) => m.color.set(c.ink));
  }, [c, mat, target]);
  useEffect(() => () => [...Object.values(geo)].forEach((g) => g.dispose()), [geo]);

  const v = useMemo(() => new THREE.Vector3(), []);
  const pts = useMemo(() => Array.from({ length: N }, () => ({ x: 0, y: 0 })), []);
  const pot = useMemo(() => ({ x: 0, y: 0 }), []);

  useFrame(({ camera, size }, dt) => {
    plate.tick(dt);
    const s = spin.current;
    if (s && !s.dragging && !reduce && !plate.paused) s.angle += dt * 0.07;
    table.current.rotation.y = s?.angle ?? 0;

    for (let i = 0; i < N; i++) {
      const p = pucks.current[i];
      if (p) {
        p.position.y = TOP + PED_H + PUCK_H / 2 + plate.lift[i] * LIFT;
        mat.pucks[i].color.lerp(target[plate.puck[i]], Math.min(1, dt * 6));
      }
      stacks.current[i].forEach((m, j) => m && (m.visible = j < plate.coll[i]));
    }
    dish.current.forEach((m, j) => {
      if (!m) return;
      m.visible = j < plate.dish.length;
      if (m.visible) m.material = plate.dish[j] === "carmine" ? mat.carmine : mat.prussian;
    });
    const live = plate.flights.filter((f) => f.launched);
    fly.current.forEach((m, j) => {
      if (!m) return;
      const f = live[j];
      m.visible = !!f;
      if (!f) return;
      const { p, flip } = flightPose(f);
      m.position.set(p[0], p[1], p[2]);
      m.rotation.set(flip, 0, 0);
      m.material = f.ink === "carmine" ? mat.carmine : mat.prussian;
    });

    const project = projector.current;
    if (!project) return;
    const toScreen = (o: THREE.Object3D, out: Pt, lift = 0) => {
      o.getWorldPosition(v);
      v.y += lift;
      v.project(camera);
      out.x = (v.x * 0.5 + 0.5) * size.width;
      out.y = (-v.y * 0.5 + 0.5) * size.height;
    };
    for (let i = 0; i < N; i++) {
      const p = pucks.current[i];
      if (p) toScreen(p, pts[i], PUCK_H / 2);
    }
    toScreen(potAnchor.current, pot);
    project(pts, pot, size.width, size.height);
  });

  return (
    <group ref={table}>
      {/* turntable */}
      <mesh position-y={TOP / 2} castShadow receiveShadow>
        <cylinderGeometry args={[5.3, 5.3, TOP, 128]} />
        <meshStandardMaterial color={c.plate} roughness={0.8} />
      </mesh>
      <mesh rotation-x={Math.PI / 2} position-y={TOP + 0.004} material={mat.ink}>
        <torusGeometry args={[3.55, 0.016, 8, 200]} />
      </mesh>
      {TICKS.map((t) => (
        <mesh key={t.key} position={t.pos} rotation-y={t.rot} material={mat.ink}>
          <boxGeometry args={[t.len, 0.012, t.len > 0.3 ? 0.03 : 0.018]} />
        </mesh>
      ))}

      {/* the pot */}
      <mesh position-y={TOP + DISH_H / 2} material={mat.ink} castShadow receiveShadow>
        <cylinderGeometry args={[0.95, 0.72, DISH_H, 64]} />
      </mesh>
      <mesh rotation-x={Math.PI / 2} position-y={DISH_FLOOR} material={mat.ink} castShadow>
        <torusGeometry args={[0.95, 0.05, 12, 64]} />
      </mesh>
      <object3D ref={potAnchor} position-y={DISH_FLOOR + 0.5} />
      {Array.from({ length: N }, (_, j) => (
        <mesh
          key={j}
          ref={(m) => void (dish.current[j] = m)}
          geometry={geo.coin}
          material={mat.prussian}
          position-y={DISH_FLOOR + j * COIN_H + COIN_H / 2}
          visible={false}
          castShadow
        />
      ))}

      {/* seats and collateral */}
      {Array.from({ length: N }, (_, i) => {
        const [x, z] = seatXZ(i);
        const [sx, sz] = seatXZ(i, STACK_R);
        return (
          <group key={i}>
            <mesh geometry={geo.ped} position={[x, TOP + PED_H / 2, z]} castShadow receiveShadow>
              <meshStandardMaterial color={c.ped} roughness={0.8} />
            </mesh>
            <mesh
              ref={(m) => void (pucks.current[i] = m)}
              geometry={geo.puck}
              material={mat.pucks[i]}
              position={[x, TOP + PED_H + PUCK_H / 2, z]}
              castShadow
            />
            {Array.from({ length: N - 1 }, (_, j) => (
              <mesh
                key={j}
                ref={(m) => void (stacks.current[i][j] = m)}
                geometry={geo.stackCoin}
                material={mat.carmine}
                position={[sx, TOP + j * COIN_H + COIN_H / 2, sz]}
                castShadow
              />
            ))}
          </group>
        );
      })}

      {/* coins in flight */}
      {Array.from({ length: POOL }, (_, j) => (
        <mesh key={j} ref={(m) => void (fly.current[j] = m)} geometry={geo.coin} material={mat.prussian} visible={false} castShadow />
      ))}
    </group>
  );
}
