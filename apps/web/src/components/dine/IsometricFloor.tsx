'use client';

import type { RoomStatus, TableLayout } from '@ethiopia-booking/api-types';
import { OrbitControls } from '@react-three/drei';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import { BufferGeometry, Float32BufferAttribute, Plane, Vector3 } from 'three';
import { bedSize, chairSlots, shortName, spotFootprint, spotKind, tableSize } from './tableLayout';

const STATUS_COLOR: Record<NonNullable<RoomStatus['status']>, string> = {
  available: '#2f9e5b',
  booked: '#9a8b82',
  pending: '#e08a1e',
  offline: '#d6cdc7',
};
const SELECTED_COLOR = '#b45309';

/** Room floors: warm wood and soft stone tones, so neighbouring rooms read apart without shouting. */
const AREA_TINTS = ['#efe4d2', '#e6ece3', '#ece6dc', '#e3e8ee', '#efe7df', '#e8e4ee'];

/** Interior walls. The camera looks from the front-right, so back/left walls are full height and
 * front/right walls are cut away to a low sill: the room stays readable, like an architect's model. */
const WALL = { height: 0.82, sill: 0.16, thickness: 0.07, door: 0.95, color: '#fbfaf7', cap: '#d7d2c8' };
const OUTER = { height: 1.05, sill: 0.2, thickness: 0.16, plinth: 0.35, ground: 1.6 };
const ROOM_PADDING = 0.45;

const FLOOR_PLANE = new Plane(new Vector3(0, 1, 0), 0);

type IsometricFloorProps = {
  width: number;
  depth: number;
  rooms: RoomStatus[];
  selectedRoomId?: string;
  onSelect: (room: RoomStatus) => void;
  /**
   * Merchant editing: every spot can be selected whatever its status, and dragging a spot calls
   * onMove with the new floor point (meters from the floor center). The caller snaps and clamps.
   */
  editable?: boolean;
  onMove?: (room: RoomStatus, x: number, z: number) => void;
};

export function IsometricFloor({ width, depth, rooms, selectedRoomId, onSelect, editable = false, onMove }: IsometricFloorProps) {
  const spots = useMemo(() => rooms.filter((room) => room.layout), [rooms]);
  const patches = useMemo(() => areaPatches(spots), [spots]);
  const [dragging, setDragging] = useState(false);
  const labelNodes = useRef(new Map<string, HTMLSpanElement>());

  const labels = useMemo<FloorLabel[]>(() => {
    const list: FloorLabel[] = patches.map((patch) => ({
      key: `area:${patch.area}`,
      // The front edge (largest z) faces the camera, so the name is never hidden behind a headboard.
      position: [(patch.minX + patch.maxX) / 2, 0.02, patch.maxZ - 0.12],
      text: patch.area,
      className: 'dine-area-label',
    }));
    for (const room of spots) {
      const layout = room.layout!;
      const key = room.roomId ?? room.zoneId ?? '';
      const height = spotKind(layout) === 'bed' ? 0.72 : 0.52;
      list.push({ key: `name:${key}`, position: [layout.x, height, layout.z], text: shortName(room.name ?? '', layout.area), className: 'dine-table-label' });
      if (room.roomId === selectedRoomId) {
        list.push({ key: `check:${key}`, position: [layout.x, 1.15, layout.z], text: '✓', className: 'dine-check' });
      }
    }
    return list;
  }, [patches, spots, selectedRoomId]);

  useEffect(() => {
    return () => {
      document.body.style.cursor = '';
    };
  }, []);

  return (
    <div className="iso-floor">
      <Canvas
        className="dine-canvas"
        orthographic
        shadows
        dpr={[1, 1.75]}
        camera={{ position: [12, 12, 12], zoom: 52, near: -40, far: 80 }}
        gl={{ antialias: true }}
        style={editable ? { touchAction: 'none' } : undefined}
      >
        <color attach="background" args={['#faf2ee']} />
        <hemisphereLight args={['#ffffff', '#d9dccf', 0.55]} />
        <ambientLight intensity={0.45} />
        <directionalLight
          position={[8, 14, 6]}
          intensity={0.95}
          castShadow
          shadow-mapSize-width={2048}
          shadow-mapSize-height={2048}
          shadow-bias={-0.0004}
          shadow-camera-left={-(width + depth)}
          shadow-camera-right={width + depth}
          shadow-camera-top={width + depth}
          shadow-camera-bottom={-(width + depth)}
        />
        <FitCamera width={width} depth={depth} />
        <Grounds width={width} depth={depth} />
        <RoomShell width={width} depth={depth} />
        <AreaPatches patches={patches} />
        {spots.map((room) => (
          <SpotMesh
            key={room.roomId ?? room.zoneId}
            room={room}
            selected={room.roomId === selectedRoomId}
            editable={editable}
            onSelect={onSelect}
            onMove={onMove}
            onDragChange={setDragging}
          />
        ))}
        <ZoomedControls width={width} depth={depth} enabled={!dragging} />
        <LabelProjector labels={labels} nodes={labelNodes} />
      </Canvas>
      {/*
        Labels are plain DOM in one overlay, moved each frame by LabelProjector. drei's <Html> mounts a
        React root per label, and unmounting many at once (deleting spots, switching layouts) throws
        under React 19.
      */}
      <div className="iso-labels" aria-hidden>
        {labels.map((label) => (
          <span
            key={label.key}
            className={`iso-label ${label.className}`}
            ref={(node) => {
              if (node) labelNodes.current.set(label.key, node);
              else labelNodes.current.delete(label.key);
            }}
          >
            {label.text}
          </span>
        ))}
      </div>
    </div>
  );
}

type FloorLabel = { key: string; position: [number, number, number]; text: string; className: string };

/** Moves every overlay label to the screen point of its 3D position, once per rendered frame. */
function LabelProjector({ labels, nodes }: { labels: FloorLabel[]; nodes: MutableRefObject<Map<string, HTMLSpanElement>> }) {
  const point = useMemo(() => new Vector3(), []);
  useFrame(({ camera, size }) => {
    for (const label of labels) {
      const node = nodes.current.get(label.key);
      if (!node) continue;
      point.set(...label.position).project(camera);
      const x = ((point.x + 1) / 2) * size.width;
      const y = ((1 - point.y) / 2) * size.height;
      node.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%)`;
      node.style.visibility = 'visible';
    }
  });
  return null;
}

/** The zoom at which the whole floor fits the canvas, with a margin. */
function fitZoom(canvasWidth: number, canvasHeight: number, width: number, depth: number): number {
  // An isometric view projects the floor diagonal: about 0.71 of (w + d) across, 0.41 of it down.
  // The garden and plinth around the building add a margin on every side.
  const span = width + depth + OUTER.ground * 2;
  const across = span * 0.71 * 1.08;
  const down = span * 0.41 * 1.08 + 1.6;
  return Math.max(12, Math.min(canvasWidth / across, canvasHeight / down));
}

function FitCamera({ width, depth }: { width: number; depth: number }) {
  const camera = useThree((state) => state.camera);
  const size = useThree((state) => state.size);
  useEffect(() => {
    camera.zoom = fitZoom(size.width, size.height, width, depth);
    camera.updateProjectionMatrix();
  }, [camera, size.width, size.height, width, depth]);
  return null;
}

function ZoomedControls({ width, depth, enabled }: { width: number; depth: number; enabled: boolean }) {
  const size = useThree((state) => state.size);
  const fit = fitZoom(size.width, size.height, width, depth);
  return (
    <OrbitControls
      makeDefault
      enabled={enabled}
      enablePan={false}
      minPolarAngle={Math.PI / 5.2}
      maxPolarAngle={Math.PI / 3.1}
      minZoom={fit * 0.7}
      maxZoom={fit * 2}
      target={[0, 0, 0]}
    />
  );
}

/** Garden around the building, a stone plinth under it, and planters at the corners. */
function Grounds({ width, depth }: { width: number; depth: number }) {
  const gw = width + OUTER.ground * 2;
  const gd = depth + OUTER.ground * 2;
  const corners: Array<[number, number]> = [
    [-width / 2 - 0.75, -depth / 2 - 0.75],
    [width / 2 + 0.75, -depth / 2 - 0.75],
    [-width / 2 - 0.75, depth / 2 + 0.75],
    [width / 2 + 0.75, depth / 2 + 0.75],
  ];
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.12, 0]} receiveShadow>
        <planeGeometry args={[gw, gd]} />
        <meshStandardMaterial color="#dfe7d6" />
      </mesh>
      <mesh position={[0, -0.06, 0]} receiveShadow>
        <boxGeometry args={[width + OUTER.plinth * 2, 0.12, depth + OUTER.plinth * 2]} />
        <meshStandardMaterial color="#d8d4cb" />
      </mesh>
      {corners.map(([x, z]) => (
        <Planter key={`${x}:${z}`} x={x} z={z} />
      ))}
    </group>
  );
}

function Planter({ x, z }: { x: number; z: number }) {
  return (
    <group position={[x, -0.12, z]}>
      <mesh position={[0, 0.18, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.55, 0.36, 0.55]} />
        <meshStandardMaterial color="#cfc8bb" />
      </mesh>
      <mesh position={[0, 0.62, 0]} castShadow>
        <sphereGeometry args={[0.36, 20, 16]} />
        <meshStandardMaterial color="#7fae67" />
      </mesh>
      <mesh position={[0.12, 0.86, 0.05]} castShadow>
        <sphereGeometry args={[0.2, 16, 12]} />
        <meshStandardMaterial color="#93c179" />
      </mesh>
    </group>
  );
}

/** Square floor tiles drawn as thin lines, one meter apart. */
function TileLines({ width, depth }: { width: number; depth: number }) {
  const geometry = useMemo(() => {
    const points: number[] = [];
    for (let x = -width / 2 + 1; x < width / 2; x += 1) points.push(x, 0.002, -depth / 2, x, 0.002, depth / 2);
    for (let z = -depth / 2 + 1; z < depth / 2; z += 1) points.push(-width / 2, 0.002, z, width / 2, 0.002, z);
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(points, 3));
    return g;
  }, [width, depth]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <lineSegments geometry={geometry}>
      <lineBasicMaterial color="#e4dfd6" />
    </lineSegments>
  );
}

/** One straight wall with a darker cap, centered at (x, z), running along x or z. */
function Wall({ x, z, length, alongX, height, thickness = WALL.thickness, color = WALL.color }: {
  x: number;
  z: number;
  length: number;
  alongX: boolean;
  height: number;
  thickness?: number;
  color?: string;
}) {
  if (length <= 0.01) return null;
  const size: [number, number, number] = alongX ? [length, height, thickness] : [thickness, height, length];
  const cap: [number, number, number] = alongX ? [length, 0.025, thickness + 0.01] : [thickness + 0.01, 0.025, length];
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, height / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={size} />
        <meshStandardMaterial color={color} />
      </mesh>
      <mesh position={[0, height + 0.012, 0]}>
        <boxGeometry args={cap} />
        <meshStandardMaterial color={WALL.cap} />
      </mesh>
    </group>
  );
}

/** The building: tiled floor, full exterior walls at the back and left, a low sill at the front and right. */
function RoomShell({ width, depth }: { width: number; depth: number }) {
  const t = OUTER.thickness;
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        <planeGeometry args={[width, depth]} />
        <meshStandardMaterial color="#f7f4ee" />
      </mesh>
      <TileLines width={width} depth={depth} />
      <Wall x={-width / 2 - t / 2} z={0} length={depth + t * 2} alongX={false} height={OUTER.height} thickness={t} color="#f1ede6" />
      <Wall x={0} z={-depth / 2 - t / 2} length={width} alongX height={OUTER.height} thickness={t} color="#f1ede6" />
      <Wall x={width / 2 + t / 2} z={0} length={depth + t * 2} alongX={false} height={OUTER.sill} thickness={t} color="#f1ede6" />
      <Wall x={0} z={depth / 2 + t / 2} length={width} alongX height={OUTER.sill} thickness={t} color="#f1ede6" />
    </group>
  );
}

type AreaPatch = { area: string; minX: number; maxX: number; minZ: number; maxZ: number; tint: string };

/** The floor box around every group of spots that share an area, such as the beds of one hotel room. */
function areaPatches(rooms: RoomStatus[]): AreaPatch[] {
  const groups = new Map<string, { minX: number; maxX: number; minZ: number; maxZ: number }>();
  for (const room of rooms) {
    const layout = room.layout;
    const area = layout?.area?.trim();
    if (!layout || !area) continue;
    const foot = spotFootprint(layout);
    const reach = Math.max(foot.width, foot.depth) / 2 + ROOM_PADDING;
    const box = groups.get(area) ?? { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity };
    box.minX = Math.min(box.minX, layout.x - reach);
    box.maxX = Math.max(box.maxX, layout.x + reach);
    box.minZ = Math.min(box.minZ, layout.z - reach);
    box.maxZ = Math.max(box.maxZ, layout.z + reach);
    groups.set(area, box);
  }
  return [...groups.entries()].map(([area, box], index) => ({ area, ...box, tint: AREA_TINTS[index % AREA_TINTS.length] }));
}

/**
 * Each area (a hotel room, a dining zone) is drawn as a room: its own floor, full walls at the back
 * and left, cut-away sills at the front and right, and a doorway in the front wall.
 */
function AreaPatches({ patches }: { patches: AreaPatch[] }) {
  return (
    <group>
      {patches.map((patch) => {
        const w = patch.maxX - patch.minX;
        const d = patch.maxZ - patch.minZ;
        const cx = (patch.minX + patch.maxX) / 2;
        const cz = (patch.minZ + patch.maxZ) / 2;
        const door = Math.min(WALL.door, w * 0.5);
        const side = (w - door) / 2;
        return (
          <group key={patch.area}>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[cx, 0.004, cz]} receiveShadow>
              <planeGeometry args={[w, d]} />
              <meshStandardMaterial color={patch.tint} />
            </mesh>
            <Wall x={cx} z={patch.minZ} length={w + WALL.thickness} alongX height={WALL.height} />
            <Wall x={patch.minX} z={cz} length={d} alongX={false} height={WALL.height} />
            <Wall x={patch.maxX} z={cz} length={d} alongX={false} height={WALL.sill} />
            <Wall x={patch.minX + side / 2} z={patch.maxZ} length={side} alongX height={WALL.sill} />
            <Wall x={patch.maxX - side / 2} z={patch.maxZ} length={side} alongX height={WALL.sill} />
          </group>
        );
      })}
    </group>
  );
}

type DragState = { dx: number; dz: number };

type PointerTarget = { setPointerCapture: (id: number) => void; releasePointerCapture: (id: number) => void };

function SpotMesh({
  room,
  selected,
  editable,
  onSelect,
  onMove,
  onDragChange,
}: {
  room: RoomStatus;
  selected: boolean;
  editable: boolean;
  onSelect: (room: RoomStatus) => void;
  onMove?: (room: RoomStatus, x: number, z: number) => void;
  onDragChange: (dragging: boolean) => void;
}) {
  const drag = useRef<DragState | null>(null);
  const layout = room.layout;
  if (!layout) return null;
  const status = room.status ?? 'offline';
  const selectable = editable || status === 'available';
  const color = selected && !editable ? SELECTED_COLOR : STATUS_COLOR[status];
  const yaw = (-(layout.rotation ?? 0) * Math.PI) / 180;
  const bed = spotKind(layout) === 'bed';

  function floorPoint(event: ThreeEvent<PointerEvent>) {
    return event.ray.intersectPlane(FLOOR_PLANE, new Vector3());
  }

  const handlers = editable
    ? {
        onPointerDown: (event: ThreeEvent<PointerEvent>) => {
          event.stopPropagation();
          onSelect(room);
          const hit = floorPoint(event);
          if (!hit || !onMove) return;
          drag.current = { dx: hit.x - layout.x, dz: hit.z - layout.z };
          (event.target as unknown as PointerTarget).setPointerCapture(event.pointerId);
          onDragChange(true);
          document.body.style.cursor = 'grabbing';
        },
        onPointerMove: (event: ThreeEvent<PointerEvent>) => {
          if (!drag.current || !onMove) return;
          event.stopPropagation();
          const hit = floorPoint(event);
          if (hit) onMove(room, hit.x - drag.current.dx, hit.z - drag.current.dz);
        },
        onPointerUp: (event: ThreeEvent<PointerEvent>) => {
          if (!drag.current) return;
          drag.current = null;
          (event.target as unknown as PointerTarget).releasePointerCapture(event.pointerId);
          onDragChange(false);
          document.body.style.cursor = 'grab';
        },
      }
    : {
        onClick: (event: ThreeEvent<MouseEvent>) => {
          event.stopPropagation();
          if (selectable) onSelect(room);
        },
      };

  return (
    <group position={[layout.x, 0, layout.z]} rotation={[0, yaw, 0]}>
      <group
        {...handlers}
        onPointerOver={(event) => {
          event.stopPropagation();
          if (selectable && !drag.current) document.body.style.cursor = editable ? 'grab' : 'pointer';
        }}
        onPointerOut={() => {
          if (!drag.current) document.body.style.cursor = '';
        }}
      >
        {bed ? <BedBody layout={layout} color={color} /> : <TableBody layout={layout} color={color} />}
      </group>
    </group>
  );
}

function TableBody({ layout, color }: { layout: TableLayout; color: string }) {
  const size = tableSize(layout);
  return (
    <>
      {layout.shape === 'round' ? (
        <mesh position={[0, 0.42, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[size.radius, size.radius, 0.07, 32]} />
          <meshStandardMaterial color="#fbfcfe" />
        </mesh>
      ) : (
        <mesh position={[0, 0.42, 0]} castShadow receiveShadow>
          <boxGeometry args={[size.width, 0.07, size.depth]} />
          <meshStandardMaterial color="#fbfcfe" />
        </mesh>
      )}
      <mesh position={[0, 0.2, 0]}>
        <cylinderGeometry args={[0.08, 0.1, 0.36, 12]} />
        <meshStandardMaterial color="#e2e8f0" />
      </mesh>
      {chairSlots(layout).map((slot) => (
        <Chair key={`${slot.x}:${slot.z}`} color={color} x={slot.x} z={slot.z} yaw={slot.yaw} />
      ))}
    </>
  );
}

/** A bed with its headboard at the back (negative z). The blanket shows the booking status color. */
function BedBody({ layout, color }: { layout: TableLayout; color: string }) {
  const { width, depth } = bedSize(layout.shape);
  const pillows = layout.shape === 'double' ? 2 : 1;
  const pillowWidth = (width - 0.2) / pillows - 0.06;
  const blanketDepth = depth * 0.62;
  return (
    <>
      <mesh position={[0, 0.13, 0]} castShadow receiveShadow>
        <boxGeometry args={[width, 0.26, depth]} />
        <meshStandardMaterial color="#d9c6a8" />
      </mesh>
      <mesh position={[0, 0.34, 0.02]} castShadow receiveShadow>
        <boxGeometry args={[width - 0.06, 0.16, depth - 0.1]} />
        <meshStandardMaterial color="#ffffff" />
      </mesh>
      <mesh position={[0, 0.44, depth / 2 - blanketDepth / 2 - 0.04]} castShadow>
        <boxGeometry args={[width - 0.02, 0.05, blanketDepth]} />
        <meshStandardMaterial color={color} />
      </mesh>
      {Array.from({ length: pillows }, (_, index) => {
        const x = pillows === 1 ? 0 : (index - 0.5) * (pillowWidth + 0.08);
        return (
          <mesh key={index} position={[x, 0.47, -depth / 2 + 0.33]} castShadow>
            <boxGeometry args={[pillowWidth, 0.1, 0.34]} />
            <meshStandardMaterial color="#f1f5f9" />
          </mesh>
        );
      })}
      <mesh position={[0, 0.38, -depth / 2 - 0.03]} castShadow receiveShadow>
        <boxGeometry args={[width, 0.76, 0.08]} />
        <meshStandardMaterial color="#c8b08c" />
      </mesh>
    </>
  );
}

function Chair({ color, x, z, yaw }: { color: string; x: number; z: number; yaw: number }) {
  return (
    <group position={[x, 0, z]} rotation={[0, yaw, 0]}>
      <mesh position={[0, 0.28, 0]} castShadow>
        <boxGeometry args={[0.28, 0.06, 0.28]} />
        <meshStandardMaterial color={color} />
      </mesh>
      <mesh position={[0, 0.46, -0.11]} castShadow>
        <boxGeometry args={[0.28, 0.28, 0.05]} />
        <meshStandardMaterial color={color} />
      </mesh>
    </group>
  );
}
