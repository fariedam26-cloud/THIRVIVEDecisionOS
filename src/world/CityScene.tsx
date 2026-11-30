import { Line, OrbitControls } from '@react-three/drei'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Component, useEffect, useMemo, useRef, type ComponentRef, type MutableRefObject, type ReactNode } from 'react'
import * as THREE from 'three'
import type { PersonaId, TaskStatus } from '../core/board.ts'
import { mulberry32 } from '../d3-baseline/engine/prng.ts'
import type { CashPath } from '../core/types.ts'
import { STATUS_COLOR, statusOf } from '../state/derived'
import { k } from '../ui/format'
import { CustomersKit, DepotKit, DiscretionaryKit, FundingKit, HQKit, Lot, OperationsKit, PayrollKit, SuppliersKit, TaxKit, VaultKit } from './Buildings'
import { DISTRICTS, PLACES, districtMetrics, packetsOf, type DistrictId, type DistrictMetric, type PacketSpec, type PlaceId } from './model'

export interface SceneProps {
  path: CashPath
  ghost?: CashPath | null
  day: number
  selected: string | null
  onSelect?: (id: string | null) => void
  focus: string
  fEnabled: boolean
  board: Record<PersonaId, TaskStatus>
  hqCaption?: string
  reduced: boolean
  compact?: boolean
  syncId?: string
  labels: Record<PlaceId, string>
  reviewCount: number
  actionCount: number
  worldTag?: string
}

const UNIT = 15 / 24_000_000 // scene units per minor unit (240K ≈ 15 units)
const PODIUM = 1.2
const PACKET_TRAVEL_DAYS = 7
const v3 = (p: [number, number, number], y = 0) => new THREE.Vector3(p[0], p[1] + y, p[2])

// ----- shared camera for parallel worlds (same camera on both sides)
const sync = { pos: new THREE.Vector3(50, 74, 82), target: new THREE.Vector3(2, 0, -3), src: '' as string, ver: 0 }

function focusPose(focus: string): { target: THREE.Vector3; pos: THREE.Vector3 } {
  if (focus === 'city') return { target: new THREE.Vector3(2, 0, -3), pos: new THREE.Vector3(50, 74, 82) }
  if (focus === 'hq') return { target: v3(PLACES.hq.pos, 1.5), pos: v3(PLACES.hq.pos).add(new THREE.Vector3(10, 13, 17)) }
  const place = PLACES[focus as PlaceId]
  if (place) return { target: v3(place.pos, 3), pos: v3(place.pos).add(new THREE.Vector3(16, 17, 22)) }
  return focusPose('city')
}

function CameraRig({ focus, reduced, syncId }: { focus: string; reduced: boolean; syncId?: string }) {
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null)
  const { camera } = useThree()
  const goal = useRef<{ target: THREE.Vector3; pos: THREE.Vector3 } | null>(null)
  const seen = useRef(0)
  useEffect(() => {
    goal.current = focusPose(focus)
    if (reduced && controls.current) {
      camera.position.copy(goal.current.pos)
      controls.current.target.copy(goal.current.target)
      goal.current = null
    }
  }, [focus, reduced, camera])
  useFrame(({ invalidate }) => {
    const c = controls.current
    if (!c) return
    if (goal.current) {
      camera.position.lerp(goal.current.pos, 0.07)
      c.target.lerp(goal.current.target, 0.09)
      if (camera.position.distanceTo(goal.current.pos) < 0.3) goal.current = null
      invalidate()
    } else if (syncId && sync.src !== syncId && sync.ver !== seen.current) {
      camera.position.copy(sync.pos)
      c.target.copy(sync.target)
      seen.current = sync.ver
    }
    c.update()
  })
  return (
    <OrbitControls
      ref={controls}
      makeDefault
      enableDamping
      dampingFactor={0.08}
      minDistance={12}
      maxDistance={150}
      maxPolarAngle={1.32}
      onStart={() => (goal.current = null)}
      onChange={() => {
        if (!syncId || !controls.current || goal.current) return
        sync.pos.copy(camera.position)
        sync.target.copy(controls.current.target)
        sync.src = syncId
        sync.ver++
        seen.current = sync.ver
      }}
    />
  )
}

// ----- Cash Core: height = closing cash on the selected day; ring = reserve
function Core({ closing, ghost, reserve, selected, onSelect, reduced }: { closing: number; ghost: number | null; reserve: number; selected: boolean; onSelect?: () => void; reduced: boolean }) {
  const tower = useRef<THREE.Group>(null)
  const pit = useRef<THREE.Mesh>(null)
  const status = statusOf(closing, reserve)
  const color = STATUS_COLOR[status]
  const target = Math.max(0.35, closing * UNIT)
  useFrame(({ clock, invalidate }) => {
    if (tower.current) {
      const s = tower.current.scale.y
      tower.current.scale.y = reduced ? target : s + (target - s) * 0.12
      if (Math.abs(tower.current.scale.y - target) > 0.002) invalidate()
    }
    if (pit.current) (pit.current.material as THREE.MeshBasicMaterial).opacity = closing < 0 ? 0.55 + (reduced ? 0 : Math.sin(clock.elapsedTime * 5) * 0.3) : 0
  })
  const ry = PODIUM + reserve * UNIT
  return (
    <group
      onClick={(e) => {
        e.stopPropagation()
        onSelect?.()
      }}
    >
      <mesh position={[0, PODIUM / 2, 0]}>
        <cylinderGeometry args={[6, 6.6, PODIUM, 64]} />
        <meshStandardMaterial color="#123352" roughness={0.4} metalness={0.4} />
      </mesh>
      <mesh position={[0, 0.07, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[7.4, selected ? 8.2 : 7.8, 96]} />
        <meshBasicMaterial color={color} transparent opacity={0.9} />
      </mesh>
      <mesh position={[0, 0.06, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[9.5, 9.7, 96]} />
        <meshBasicMaterial color="#65DDE6" transparent opacity={0.35} />
      </mesh>
      <group ref={tower} position={[0, PODIUM, 0]} scale={[1, 0.35, 1]}>
        <mesh position={[0, 0.5, 0]}>
          <boxGeometry args={[3.4, 1, 3.4]} />
          <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.45} metalness={0.35} roughness={0.15} transparent opacity={0.9} />
        </mesh>
      </group>
      <mesh ref={pit} position={[0, PODIUM + 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[3.2, 48]} />
        <meshBasicMaterial color="#EF6969" transparent opacity={0} />
      </mesh>
      <mesh position={[0, ry, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[3.1, 0.09, 8, 64]} />
        <meshBasicMaterial color="#E8B75A" />
      </mesh>
      {ghost !== null && (
        <mesh position={[0, PODIUM + Math.max(0.35, ghost * UNIT) / 2, 0]}>
          <boxGeometry args={[4.2, Math.max(0.35, ghost * UNIT), 4.2]} />
          <meshBasicMaterial color="#8fb0cc" wireframe transparent opacity={0.45} />
        </mesh>
      )}
      <pointLight position={[0, 8, 0]} color="#65DDE6" intensity={60} distance={30} />
    </group>
  )
}

// ----- one packet per cash event; position depends only on the selected day
function curveFor(d: DistrictId): THREE.QuadraticBezierCurve3 {
  const a = v3(PLACES[d].pos, 0.8)
  const b = new THREE.Vector3(0, PODIUM + 0.8, 0)
  const mid = a.clone().add(b).multiplyScalar(0.5)
  const perp = new THREE.Vector3(-(b.z - a.z), 0, b.x - a.x).normalize().multiplyScalar(a.distanceTo(b) * 0.16)
  return new THREE.QuadraticBezierCurve3(a, mid.add(perp).setY(7), b)
}

function Packet({ p, day, selected, onSelect, reduced, live }: { p: PacketSpec; day: number; selected: boolean; onSelect?: () => void; reduced: boolean; live: Map<string, THREE.Vector3> }) {
  const ref = useRef<THREE.Group>(null)
  const curve = useMemo(() => curveFor(p.district), [p.district])
  const start = p.day - PACKET_TRAVEL_DAYS
  const visible = day >= start && day <= p.day
  const prog = Math.min(1, Math.max(0, (day - start) / PACKET_TRAVEL_DAYS))
  const t = p.dir === 'in' ? prog : 1 - prog
  const goal = useMemo(() => curve.getPoint(t), [curve, t])
  useFrame(({ invalidate }) => {
    if (!ref.current) return
    if (reduced) ref.current.position.copy(goal)
    else ref.current.position.lerp(goal, 0.15)
    live.set(p.id, ref.current.position)
    if (ref.current.position.distanceToSquared(goal) > 0.0004) invalidate()
  })
  const mandatory = /BASE|PAYROLL|TAX/.test(p.eventId ?? '')
  const color = p.state === 'actual' ? '#EAF5FF' : p.movedFrom !== null || p.state === 'scenario' ? '#B49CFF' : p.dir === 'in' ? '#35CDA2' : mandatory ? '#EF6969' : '#F08B46'
  const s = Math.min(1.6, 0.55 + Math.sqrt(Math.abs(p.amountMinor) / 100) / 160)
  return (
    <group
      ref={ref}
      position={goal}
      visible={visible}
      onClick={(e) => {
        if (!visible) return
        e.stopPropagation()
        onSelect?.()
      }}
    >
      <mesh scale={[s * 1.4, s * 0.8, s * 0.8]}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={selected ? 1.4 : 0.75} roughness={0.3} wireframe={p.state === 'scenario' && p.origin !== 'base'} />
      </mesh>
    </group>
  )
}

function Roads() {
  const curves = useMemo(() => DISTRICTS.map((d) => ({ d, pts: curveFor(d).getPoints(40).map((p) => new THREE.Vector3(p.x, 0.1, p.z)) })), [])
  return (
    <group>
      {curves.map(({ d, pts }) => (
        <group key={d}>
          <Line points={pts} color="#0e2236" lineWidth={9} />
          <Line points={pts} color="#2d6f98" lineWidth={1.2} dashed dashSize={0.8} gapSize={0.6} transparent opacity={0.85} />
        </group>
      ))}
    </group>
  )
}

function FlowArcs({ packets, day }: { packets: PacketSpec[]; day: number }) {
  const active = new Set(packets.filter((p) => day >= p.day - PACKET_TRAVEL_DAYS && day <= p.day).map((p) => p.district))
  return (
    <group>
      {[...active].map((d) => (
        <Line key={d} points={curveFor(d).getPoints(48)} color="#65DDE6" lineWidth={1.4} transparent opacity={0.45} />
      ))}
    </group>
  )
}

/** Instanced filler skyline (seeded, deterministic). Context only — carries no financial meaning. */
function Skyline() {
  const ref = useRef<THREE.InstancedMesh>(null)
  const items = useMemo(() => {
    const rng = mulberry32(7)
    const out: { x: number; z: number; w: number; d: number; h: number }[] = []
    const avoid = Object.values(PLACES).map((p) => p.pos)
    for (let x = -78; x <= 78; x += 6.5)
      for (let z = -74; z <= 46; z += 6.5) {
        const r = Math.hypot(x, z)
        if (r < 14) continue
        if (avoid.some((p) => Math.hypot(p[0] - x, p[2] - z) < (p === PLACES.hq.pos ? 14 : 11.5))) continue
        if (rng() < 0.42) continue
        const far = Math.min(1, r / 70)
        const front = z > 18 || x > 40 ? 0.35 : 1
        out.push({ x: x + (rng() - 0.5) * 2, z: z + (rng() - 0.5) * 2, w: 2.4 + rng() * 2, d: 2.4 + rng() * 2, h: 1.2 + rng() * (2.5 + far * 15) * front })
      }
    return out
  }, [])
  const tex = useMemo(() => {
    const c = document.createElement('canvas')
    c.width = 32
    c.height = 64
    const g = c.getContext('2d')!
    g.fillStyle = '#0b1c2e'
    g.fillRect(0, 0, 32, 64)
    const rng = mulberry32(3)
    for (let y = 0; y < 16; y++)
      for (let x = 0; x < 4; x++) {
        g.fillStyle = rng() < 0.35 ? (rng() < 0.7 ? '#ffd9a0' : '#9be8ff') : '#14304b'
        g.fillRect(x * 8 + 2, y * 4 + 1, 4, 2)
      }
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    return t
  }, [])
  useEffect(() => {
    const m = new THREE.Matrix4()
    items.forEach((b, i) => {
      m.compose(new THREE.Vector3(b.x, b.h / 2, b.z), new THREE.Quaternion(), new THREE.Vector3(b.w, b.h, b.d))
      ref.current?.setMatrixAt(i, m)
    })
    if (ref.current) ref.current.instanceMatrix.needsUpdate = true
  }, [items])
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, items.length]} raycast={() => null}>
      <boxGeometry args={[1, 1, 1]} />
      <meshStandardMaterial color="#16304d" map={tex} emissiveMap={tex} emissive="#cfe3ff" emissiveIntensity={0.38} roughness={0.75} metalness={0.2} />
    </instancedMesh>
  )
}

function Ground() {
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        <planeGeometry args={[260, 260]} />
        <meshStandardMaterial color="#0a1b2c" roughness={0.95} />
      </mesh>
      <gridHelper args={[180, 60, '#123049', '#0f2840']} position={[0, 0.02, 0]} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 88]}>
        <planeGeometry args={[260, 60]} />
        <meshStandardMaterial color="#05233a" roughness={0.15} metalness={0.7} />
      </mesh>
    </group>
  )
}

function Scene(props: SceneProps & { packets: PacketSpec[]; metrics: Record<DistrictId, DistrictMetric>; live: Map<string, THREE.Vector3>; anchors: MutableRefObject<Anchor[]>; els: MutableRefObject<Map<string, HTMLElement>> }) {
  const { path, ghost, day, selected, onSelect, focus, reduced, packets, metrics } = props
  const { fEnabled, board } = props
  const row = path.days[day - 1]
  const ghostRow = ghost?.days[day - 1]
  const sel = (id: string) => () => onSelect?.(selected === id ? null : id)
  const kits: Record<DistrictId, ReactNode> = {
    customers: <CustomersKit />,
    suppliers: <SuppliersKit />,
    payroll: <PayrollKit />,
    tax: <TaxKit />,
    operations: <OperationsKit />,
    discretionary: <DiscretionaryKit />,
    funding: <FundingKit enabled={fEnabled} />,
  }
  return (
    <>
      <color attach="background" args={['#081726']} />
      <fog attach="fog" args={['#081726', 80, 210]} />
      <ambientLight intensity={0.45} />
      <hemisphereLight args={['#5b8fc4', '#081726', 0.7]} />
      <directionalLight position={[40, 60, 25]} intensity={1.1} color="#cfe6ff" />
      <directionalLight position={[-30, 20, -40]} intensity={0.35} color="#65DDE6" />
      <Ground />
      <Skyline />
      <Roads />
      <FlowArcs packets={packets} day={day} />
      <Core closing={row.closing} ghost={ghostRow ? ghostRow.closing : null} reserve={path.reserve} selected={selected === 'core'} onSelect={sel('core')} reduced={reduced} />
      {DISTRICTS.map((d) => {
        const m = metrics[d]
        const p = PLACES[d]
        return (
          <group
            key={d}
            position={p.pos}
            onClick={(e) => {
              e.stopPropagation()
              sel(d)()
            }}
            onPointerOver={() => (document.body.style.cursor = 'pointer')}
            onPointerOut={() => (document.body.style.cursor = '')}
          >
            <Lot w={13} d={11} selected={selected === d} pressure={m.pressure && Math.abs(day - path.lowDay) <= 7}>
              {kits[d]}
            </Lot>
          </group>
        )
      })}
      <group position={PLACES.hq.pos} onClick={(e) => (e.stopPropagation(), onSelect?.('hq'))}>
        <HQKit status={board} reduced={reduced} />
      </group>
      <group position={PLACES.vault.pos} onClick={(e) => (e.stopPropagation(), onSelect?.('vault'))}>
        <VaultKit review={props.reviewCount} />
      </group>
      <group position={PLACES.depot.pos} onClick={(e) => (e.stopPropagation(), onSelect?.('depot'))}>
        <DepotKit count={props.actionCount} />
      </group>
      {packets.map((p) => (
        <Packet key={p.id} p={p} day={day} selected={selected === p.id} onSelect={() => onSelect?.(p.id)} reduced={reduced} live={props.live} />
      ))}
      <CameraRig focus={focus} reduced={reduced} syncId={props.syncId} />
      <Projector anchors={props.anchors} els={props.els} live={props.live} />
      <Ticker reduced={reduced} />
    </>
  )
}

class GLBoundary extends Component<{ fallback: ReactNode; children: ReactNode; onError?: () => void }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch() {
    this.props.onError?.()
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}

export function hasWebGL(): boolean {
  try {
    const c = document.createElement('canvas')
    return Boolean(c.getContext('webgl2') || c.getContext('webgl'))
  } catch {
    return false
  }
}

export interface Anchor {
  id: string
  pos: [number, number, number]
  liveId?: string
  dy?: number
}

/** Subtle status pulses render at 24 Hz; nothing animates continuously with reduced motion. */
function Ticker({ reduced }: { reduced: boolean }) {
  const invalidate = useThree((st) => st.invalidate)
  useEffect(() => {
    if (reduced) return
    const id = setInterval(() => invalidate(), 1000 / 24)
    return () => clearInterval(id)
  }, [reduced, invalidate])
  return null
}

/** Projects 3D anchors to screen space each frame and positions plain DOM labels (no nested React roots). */
function Projector({ anchors, els, live }: { anchors: MutableRefObject<Anchor[]>; els: MutableRefObject<Map<string, HTMLElement>>; live: Map<string, THREE.Vector3> }) {
  const v = useMemo(() => new THREE.Vector3(), [])
  useFrame(({ camera, size }) => {
    for (const a of anchors.current) {
      const el = els.current.get(a.id)
      if (!el) continue
      const lp = a.liveId ? live.get(a.liveId) : undefined
      if (lp) v.set(lp.x, lp.y + (a.dy ?? 0), lp.z)
      else v.set(a.pos[0], a.pos[1], a.pos[2])
      v.project(camera)
      const behind = v.z > 1 || v.z < -1
      el.style.visibility = behind ? 'hidden' : ''
      el.style.transform = `translate(-50%, -100%) translate(${((v.x + 1) / 2) * size.width}px, ${((1 - v.y) / 2) * size.height}px)`
    }
  })
  return null
}

interface LabelSpec {
  anchor: Anchor
  node: ReactNode
  show: boolean
  interactive?: boolean
}

function buildLabels(props: SceneProps, packets: PacketSpec[], metrics: Record<DistrictId, DistrictMetric>): LabelSpec[] {
  const { path, ghost, day, selected, onSelect, labels, compact, fEnabled } = props
  const row = path.days[day - 1]
  const status = statusOf(row.closing, path.reserve)
  const color = STATUS_COLOR[status]
  const h = Math.max(0.35, row.closing * UNIT, ghost ? ghost.days[day - 1].closing * UNIT : 0)
  const out: LabelSpec[] = [
    {
      anchor: { id: 'core', pos: [0, PODIUM + h + (compact ? 1.4 : 2.2), 0] },
      show: true,
      node: compact ? (
        <div className="num text-[13px] font-semibold px-2 py-0.5 rounded-md" style={{ color, background: '#081726cc', border: `1px solid ${color}66` }}>{k(row.closing)}</div>
      ) : (
        <div className="panel px-3 py-1.5 text-center whitespace-nowrap" style={{ borderColor: color + '88' }}>
          <div className="eyebrow" style={{ color: '#9cc7e6' }}>{labels.core} · D{day}</div>
          <div className="num text-[15px] font-semibold" style={{ color }}>{k(row.closing)}</div>
        </div>
      ),
    },
  ]
  if (compact) return out
  const chip = (id: string, name: string, line: string, c: string, pressure: boolean) => (
    <button type="button" onClick={() => onSelect?.(selected === id ? null : id)} className="panel px-2.5 py-1 text-start whitespace-nowrap cursor-pointer hover:brightness-125" style={{ borderColor: pressure ? '#EF696999' : selected === id ? '#65DDE6' : '#1f4769' }}>
      <div className="text-[11px] font-semibold text-text flex items-center gap-1.5">
        {pressure && <span className="inline-block w-1.5 h-1.5 rounded-full bg-critical" aria-hidden />}
        {name}
      </div>
      <div className="num text-[11px]" style={{ color: c }}>{line}</div>
    </button>
  )
  for (const d of DISTRICTS) {
    const m = metrics[d]
    const p = PLACES[d].pos
    out.push({
      anchor: { id: `d-${d}`, pos: [p[0], 15, p[2]] },
      show: true,
      interactive: true,
      node: chip(d, labels[d], m.next ? `${k(m.next.amountMinor)} · D${m.next.day}` : d === 'funding' && !fEnabled ? '—' : k(m.totalIn - m.totalOut), m.next ? (m.next.dir === 'in' ? '#35CDA2' : '#F08B46') : '#8fb0cc', m.pressure),
    })
  }
  out.push({ anchor: { id: 'vault', pos: [PLACES.vault.pos[0], 8, PLACES.vault.pos[2]] }, show: true, interactive: true, node: chip('vault', labels.vault, props.reviewCount ? `${props.reviewCount} review` : 'OK', props.reviewCount ? '#E8B75A' : '#35CDA2', false) })
  out.push({ anchor: { id: 'depot', pos: [PLACES.depot.pos[0], 7, PLACES.depot.pos[2]] }, show: true, interactive: true, node: chip('depot', labels.depot, String(props.actionCount), '#E8B75A', false) })
  out.push({
    anchor: { id: 'hq', pos: [PLACES.hq.pos[0], 9.5, PLACES.hq.pos[2]] },
    show: Boolean(props.hqCaption),
    interactive: true,
    node: (
      <button type="button" onClick={() => onSelect?.('hq')} className="panel px-2.5 py-1 text-[11px] whitespace-nowrap">
        <span className="font-semibold">{labels.hq}</span>
        <span className="text-muted"> · {props.hqCaption}</span>
      </button>
    ),
  })
  for (const p of packets) {
    const visible = day >= p.day - PACKET_TRAVEL_DAYS && day <= p.day
    const c = p.state === 'actual' ? '#EAF5FF' : p.movedFrom !== null || p.state === 'scenario' ? '#B49CFF' : p.dir === 'in' ? '#35CDA2' : /BASE|PAYROLL|TAX/.test(p.eventId ?? '') ? '#EF6969' : '#F08B46'
    out.push({
      anchor: { id: `p-${p.id}`, pos: [0, 0, 0], liveId: p.id, dy: 1.7 },
      show: visible && (Math.abs(p.day - day) <= 1 || selected === p.id),
      node: (
        <div className="num text-[11px] font-semibold px-1.5 py-0.5 rounded whitespace-nowrap" style={{ color: c, background: '#081726d9', border: `1px solid ${c}55` }}>
          {k(p.amountMinor)} · D{p.day}
          {p.movedFrom !== null ? ` ← D${p.movedFrom}` : ''}
        </div>
      ),
    })
  }
  return out
}

export function CityCanvas(props: SceneProps & { fallback: ReactNode; onGLError?: () => void; ariaLabel: string }) {
  const { fallback, onGLError, ariaLabel, ...scene } = props
  const packets = useMemo(() => packetsOf(scene.path), [scene.path])
  const metrics = useMemo(() => districtMetrics(scene.path, packets, scene.day), [scene.path, packets, scene.day])
  const live = useMemo(() => new Map<string, THREE.Vector3>(), [])
  const els = useRef(new Map<string, HTMLElement>())
  const specs = buildLabels(scene, packets, metrics)
  const anchors = useRef<Anchor[]>([])
  anchors.current = specs.map((x) => x.anchor)
  return (
    <GLBoundary fallback={fallback} onError={onGLError}>
      <div className="absolute inset-0 z-0 overflow-hidden" style={{ isolation: 'isolate' }}>
        <div className="absolute inset-0" role="img" aria-label={ariaLabel}>
          <Canvas frameloop="demand" dpr={[1, 1.6]} camera={{ position: [50, 74, 82], fov: 34, near: 0.5, far: 420 }} gl={{ antialias: true, powerPreference: 'high-performance' }} onPointerMissed={() => scene.onSelect?.(null)}>
            <Scene {...scene} packets={packets} metrics={metrics} live={live} anchors={anchors} els={els} />
          </Canvas>
        </div>
        <div className="absolute inset-0 pointer-events-none" aria-hidden={false}>
          {specs.map((x) => (
            <div
              key={x.anchor.id}
              ref={(el) => {
                if (el) els.current.set(x.anchor.id, el)
                else els.current.delete(x.anchor.id)
              }}
              className="absolute top-0 left-0 will-change-transform"
              style={{ display: x.show ? 'block' : 'none', pointerEvents: x.interactive ? 'auto' : 'none', paddingBottom: 4 }}
            >
              {x.node}
            </div>
          ))}
        </div>
      </div>
    </GLBoundary>
  )
}
