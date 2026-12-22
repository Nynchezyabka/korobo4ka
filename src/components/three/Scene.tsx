import { useMemo } from "react";
import { Environment, Lightformer } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { BOXES, PAPER_COLORS, type BoxDef } from "@/lib/three/categories";
import { rng } from "@/lib/three/geometry";
import type { Task } from "@/types";
import { Box3D } from "./Box3D";
import { PaperBall } from "./PaperBall";

interface Props {
  tasks: Task[];
  stacked: boolean;
  onRandom: (box: BoxDef) => void;
  onViewTasks: (box: BoxDef) => void;
  onAdd: (box: BoxDef) => void;
  onPaper: (task: Task) => void;
  fontsReady: boolean;
}

/** В портрете коробочки стоят стопкой (жёлтая сверху), в ландшафте — в ряд на столе */
export function boxPosition(i: number, stacked: boolean): [number, number, number] {
  // В стопке дно верхней коробки опирается прямо на крышку нижней.
  // Стопка поднята, чтобы внизу кадра осталось место для неопознанных бумажек.
  return stacked ? [0, 0.20 + (2 - i) * 0.93, 0] : [(i - 1) * 1.25, 0, 0];
}

// Масштаб стопки на мобильном — чуть крупнее, но нижняя граница остаётся на месте.
const STACK_SCALE = 1.10;
// Нижняя точка нижней коробочки относительно центра группы (box y=0.20, половина высоты H=0.86/2=0.43).
const STACK_BOTTOM_Y = -0.23;
// Сдвиг группы компенсирует масштаб, чтобы нижняя граница не ушла вниз.
const STACK_GROUP_Y = -0.18 - (STACK_SCALE - 1) * STACK_BOTTOM_Y;

function CameraRig({ stacked }: { stacked: boolean }) {
  const { camera, size } = useThree();
  const pos = useMemo(() => new THREE.Vector3(), []);
  const look = useMemo(() => new THREE.Vector3(), []);
  const cur = useMemo(() => new THREE.Vector3(0, 0.1, 0), []);

  useFrame((_, delta) => {
    const k = 1 - Math.exp(-3.5 * Math.min(delta, 0.05));

    if (stacked) {
      // Вписываем стопку в свободную область между шапкой и быстрым вводом.
      // Так её размер остаётся стабильным на низких и высоких телефонах.
      // Сверху — название, дата и «Где я сейчас»; снизу — строка мыслей и нижнее меню.
      const safeTop = 128;
      const safeBottom = 150;
      const usableFraction = THREE.MathUtils.clamp(
        (size.height - safeTop - safeBottom) / size.height,
        0.5,
        0.76,
      );
      // Дополнительный запас учитывает крышки, поворот и перспективу ближней грани.
      const framedHeight = 3.4;
      const fov = THREE.MathUtils.degToRad((camera as THREE.PerspectiveCamera).fov);
      const distance = THREE.MathUtils.clamp(
        framedHeight / (2 * Math.tan(fov / 2) * usableFraction),
        6.2,
        8.4,
      );
      pos.set(0, 1.48, distance);
      look.set(0, 1.08, 0);
    } else {
      pos.set(0, 2.2, 4.0);
      look.set(0, 0.1, 0);
    }

    camera.position.lerp(pos, k);
    cur.lerp(look, k);
    camera.lookAt(cur);
  });
  return null;
}

export function Scene({ tasks, stacked, onRandom, onViewTasks, onAdd, onPaper, fontsReady }: Props) {
  const visibleTasks = tasks.filter((t) => !t.completed);

  const loose = visibleTasks.filter((t) => t.category === 0);

  const loosePositions = useMemo(
    () =>
      loose.slice(0, 8).map((t, i) => {
        const rand = rng(t.id * 131 + 7);
        return {
          task: t,
          position: [
            (stacked ? 1.05 : 2.1) + (i % 3) * 0.22 - 0.2,
            stacked ? -0.48 : -0.36,
            (stacked ? 0.45 : 0.1) + Math.floor(i / 3) * 0.24 + rand() * 0.05,
          ] as [number, number, number],
          rotation: [rand() * 3, rand() * 3, rand() * 3] as [number, number, number],
        };
      }),
    [loose, stacked],
  );

  return (
    <>
      <ambientLight intensity={0.75} />
      <directionalLight
        position={[3.5, 6, 4]}
        intensity={1.7}
        color="#fff3e0"
        castShadow
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-camera-left={-5}
        shadow-camera-right={5}
        shadow-camera-top={5}
        shadow-camera-bottom={-5}
      />
      <directionalLight position={[-4, 2, -3]} intensity={0.5} color="#dbe9ff" />

      <Environment resolution={128}>
        <Lightformer intensity={2.2} position={[0, 5, 2]} scale={[12, 12, 1]} color="#fff6e8" />
        <Lightformer
          intensity={1}
          color="#cfe3ff"
          position={[-6, 2, -2]}
          rotation-y={Math.PI / 2}
          scale={[16, 4, 1]}
        />
      </Environment>

      {/* В портрете стол проходит ниже всей нижней коробочки и её наклейки. */}
      <mesh rotation-x={-Math.PI / 2} position={[0, stacked ? -0.72 : -0.46, 0]} receiveShadow>
        <planeGeometry args={[24, 24]} />
        <shadowMaterial opacity={0.22} />
      </mesh>

      <group
        position={stacked ? [0, STACK_GROUP_Y, 0] : [0, 0, 0]}
        rotation-y={stacked ? -0.16 : 0}
        scale={stacked ? STACK_SCALE : 1}
      >
        {BOXES.map((def, i) => {
          const boxTasks = visibleTasks.filter((t) => def.categories.includes(t.category));
          const position = boxPosition(i, stacked);
          return (
            <Box3D
              key={def.id}
              def={def}
              position={position}
              tasks={boxTasks}
              stacked={stacked}
              onRandom={() => onRandom(def)}
              onViewTasks={() => onViewTasks(def)}
              onAdd={() => onAdd(def)}
              onPaper={onPaper}
              fontsReady={fontsReady}
            />
          );
        })}
      </group>

      {/* задачи без категории лежат рядом */}
      {loosePositions.map((p) => (
        <PaperBall
          key={p.task.id}
          position={p.position}
          rotation={p.rotation}
          color={PAPER_COLORS[0]}
          variant={p.task.id}
          dimmed={!p.task.active}
          scale={0.14}
          onClick={() => onPaper(p.task)}
        />
      ))}

      <CameraRig stacked={stacked} />
    </>
  );
}
