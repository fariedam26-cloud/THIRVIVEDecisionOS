import { useFrame } from '@react-three/fiber'
import { useMemo, useRef, type ReactNode } from 'react'
import * as THREE from 'three'
import type { PersonaId, TaskStatus } from '../core/board.ts'
import { PERSONAS } from '../core/board.ts'
import { windowTexture } from './materials'

const NAVY = '#13304d'

export function Facade({ size, pos, seed, lit = '#ffd9a0', tint = NAVY, density = 0.45, glow = 0.9, opacity = 1 }: { size: [number, number, number]; pos: [number, number, number]; seed: number; lit?: string; tint?: string; density?: number; glow?: number; opacity?: number }) {
  const tex = useMemo(() => windowTexture(Math.max(2, Math.round(size[0] * 1.6)), Math.max(2, Math.round(size[1] * 1.1)), seed, lit, density), [size, seed, lit, density])
  return (
    <mesh position={[pos[0], pos[1] + size[1] / 2, pos[2]]}>
      <boxGeometry args={size} />
      <meshStandardMaterial color={tint} map={tex} emissiveMap={tex} emissive="#ffffff" emissiveIntensity={glow} roughness={0.55} metalness={0.25} transparent={opacity < 1} opacity={opacity} />
    </mesh>
  )
}

export function Slab({ size, pos, color = '#18385a', emissive = '#000000', ei = 0, opacity = 1, wire = false }: { size: [number, number, number]; pos: [number, number, number]; color?: string; emissive?: string; ei?: number; opacity?: number; wire?: boolean }) {
  return (
    <mesh position={[pos[0], pos[1] + size[1] / 2, pos[2]]}>
      <boxGeometry args={size} />
      <meshStandardMaterial color={color} emissive={emissive} emissiveIntensity={ei} roughness={0.6} metalness={0.2} transparent={opacity < 1} opacity={opacity} wireframe={wire} />
    </mesh>
  )
}

/** Ground plate + selection ring shared by every district. */
export function Lot({ w, d, selected, pressure, color = '#13324f', children }: { w: number; d: number; selected: boolean; pressure: boolean; color?: string; children: ReactNode }) {
  const ring = useRef<THREE.Mesh>(null)
  useFrame(({ clock }) => {
    if (ring.current) (ring.current.material as THREE.MeshBasicMaterial).opacity = pressure ? 0.45 + Math.sin(clock.elapsedTime * 4) * 0.3 : selected ? 0.85 : 0.35
  })
  return (
    <group>
      <mesh position={[0, 0.06, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[w, d]} />
        <meshStandardMaterial color={color} roughness={0.9} />
      </mesh>
      <mesh ref={ring} position={[0, 0.08, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[Math.max(w, d) * 0.62, Math.max(w, d) * 0.62 + (selected ? 0.5 : 0.22), 64]} />
        <meshBasicMaterial color={pressure ? '#EF6969' : selected ? '#65DDE6' : '#2f6c96'} transparent opacity={0.4} />
      </mesh>
      {children}
    </group>
  )
}

export function CustomersKit() {
  return (
    <>
      <Facade size={[4, 13, 4]} pos={[-3, 0, -1]} seed={11} lit="#9be8ff" tint="#16405f" density={0.55} />
      <Facade size={[3.4, 9, 3.4]} pos={[2.8, 0, 1.2]} seed={12} lit="#bff3ff" tint="#16405f" />
      <Slab size={[4.6, 0.4, 4.6]} pos={[-3, 13, -1]} color="#1e5a7c" emissive="#65DDE6" ei={0.5} />
      <Facade size={[2.6, 5, 2.6]} pos={[3.2, 0, -3.6]} seed={13} />
    </>
  )
}

export function SuppliersKit() {
  return (
    <>
      <Facade size={[10, 3.6, 6]} pos={[0, 0, 0]} seed={21} lit="#ffcf8a" tint="#2a3a52" density={0.25} glow={0.6} />
      {[-3.4, 0, 3.4].map((x) => (
        <mesh key={x} position={[x, 4.3, 0]} rotation={[0, 0, Math.PI / 4]}>
          <boxGeometry args={[1.6, 1.6, 6]} />
          <meshStandardMaterial color="#334a66" roughness={0.7} />
        </mesh>
      ))}
      {[-3, 0.5].map((x, i) => (
        <group key={x} position={[x, 0, 4.6]}>
          <Slab size={[2.6, 1.6, 1.3]} pos={[0, 0.3, 0]} color={i ? '#d65a3a' : '#e8e1d0'} />
          <Slab size={[1, 1.2, 1.3]} pos={[1.8, 0.3, 0]} color="#22344a" emissive="#ffcf8a" ei={0.3} />
        </group>
      ))}
    </>
  )
}

export function PayrollKit() {
  return (
    <>
      <Facade size={[7, 7, 4.4]} pos={[0, 0, 0]} seed={31} lit="#ffe2b0" tint="#1d3655" density={0.6} />
      <Facade size={[3, 10, 3]} pos={[-2.2, 7, 0]} seed={32} lit="#ffe2b0" tint="#1d3655" />
      <Slab size={[7.4, 0.3, 4.8]} pos={[0, 7, 0]} color="#284866" />
    </>
  )
}

export function TaxKit() {
  const cols = [-3, -1.5, 0, 1.5, 3]
  return (
    <>
      <Slab size={[9, 0.8, 6]} pos={[0, 0, 0]} color="#c9c2b0" />
      <Facade size={[8, 4.2, 4.6]} pos={[0, 0.8, -0.4]} seed={41} lit="#fff0c8" tint="#bdb5a1" density={0.5} glow={0.5} />
      {cols.map((x) => (
        <mesh key={x} position={[x, 2.9, 2.3]}>
          <cylinderGeometry args={[0.28, 0.28, 4.2, 12]} />
          <meshStandardMaterial color="#ece5d3" roughness={0.5} />
        </mesh>
      ))}
      <mesh position={[0, 5.6, 1.2]} rotation={[0, Math.PI / 4, 0]} scale={[1, 0.35, 1]}>
        <coneGeometry args={[6.2, 2.4, 4]} />
        <meshStandardMaterial color="#d8d0bc" roughness={0.5} />
      </mesh>
    </>
  )
}

export function OperationsKit() {
  return (
    <>
      <Facade size={[8, 4.5, 6]} pos={[0, 0, 0]} seed={51} lit="#ffb98a" tint="#2b3446" density={0.3} glow={0.6} />
      {[-2.5, 0, 2.5].map((x) => (
        <mesh key={x} position={[x, 6.8, -1.6]}>
          <cylinderGeometry args={[0.45, 0.6, 5, 12]} />
          <meshStandardMaterial color="#56647a" roughness={0.6} />
        </mesh>
      ))}
      <Facade size={[3, 6, 3]} pos={[5.4, 0, 1]} seed={52} />
    </>
  )
}

export function DiscretionaryKit() {
  return (
    <>
      <Facade size={[5, 3.6, 4]} pos={[0, 0, 0]} seed={61} lit="#ffd2f0" tint="#3a2f52" density={0.5} />
      <Slab size={[5.6, 0.25, 1.4]} pos={[0, 2.6, 2.6]} color="#b49cff" emissive="#b49cff" ei={0.6} />
      <Facade size={[2.4, 6, 2.4]} pos={[-3.6, 0, -0.6]} seed={62} />
    </>
  )
}

export function FundingKit({ enabled }: { enabled: boolean }) {
  const op = enabled ? 1 : 0.28
  return (
    <>
      <Slab size={[9, 0.7, 6]} pos={[0, 0, 0]} color="#b8b3a6" opacity={op} />
      <Facade size={[8, 6, 4.6]} pos={[0, 0.7, -0.3]} seed={71} lit="#e9f3ff" tint="#4a5c74" opacity={op} />
      {[-3, -1, 1, 3].map((x) => (
        <mesh key={x} position={[x, 3.7, 2.4]}>
          <cylinderGeometry args={[0.3, 0.3, 6, 12]} />
          <meshStandardMaterial color="#e6e1d6" transparent opacity={op} />
        </mesh>
      ))}
      {!enabled && <Slab size={[9.4, 7.6, 6.4]} pos={[0, 0, 0]} color="#65DDE6" opacity={0.5} wire />}
    </>
  )
}

export function VaultKit({ review }: { review: number }) {
  return (
    <>
      <Slab size={[6, 4, 6]} pos={[0, 0, 0]} color="#1c3a5c" emissive="#7fb2ff" ei={0.15} />
      <mesh position={[0, 2, 3.05]}>
        <torusGeometry args={[1.3, 0.22, 12, 32]} />
        <meshStandardMaterial color="#9fc6ff" emissive="#7fb2ff" emissiveIntensity={0.7} metalness={0.8} roughness={0.2} />
      </mesh>
      {[...Array(6)].map((_, i) => (
        <Slab key={i} size={[0.7, 1.6, 0.7]} pos={[-2.4 + i * 0.95, 4, 0]} color="#13304d" emissive="#65DDE6" ei={0.6} />
      ))}
      {review > 0 && (
        <mesh position={[0, 3, 0]}>
          <sphereGeometry args={[5.5, 24, 16]} />
          <meshBasicMaterial color="#E8B75A" transparent opacity={0.08} wireframe />
        </mesh>
      )}
    </>
  )
}

export function DepotKit({ count }: { count: number }) {
  return (
    <>
      <Facade size={[7, 3.4, 5]} pos={[0, 0, 0]} seed={81} lit="#ffd27a" tint="#2b3a4e" density={0.3} />
      {[...Array(Math.min(6, count))].map((_, i) => (
        <Slab key={i} size={[1, 1, 1]} pos={[-2.5 + i * 1.1, 0, 3.4]} color="#E8B75A" emissive="#E8B75A" ei={0.25} />
      ))}
    </>
  )
}

const STATUS_COL: Record<TaskStatus, string> = { idle: '#2c4a66', queued: '#E8B75A', running: '#65DDE6', completed: '#35CDA2', error: '#EF6969' }

function Workstation({ pos, rot, color, status, reduced }: { pos: [number, number, number]; rot: number; color: string; status: TaskStatus; reduced: boolean }) {
  const screen = useRef<THREE.MeshStandardMaterial>(null)
  useFrame(({ clock }) => {
    if (!screen.current) return
    const pulse = status === 'running' && !reduced ? 0.9 + Math.sin(clock.elapsedTime * 8) * 0.6 : status === 'queued' && !reduced ? 0.6 + Math.sin(clock.elapsedTime * 3) * 0.3 : status === 'idle' ? 0.25 : 1.1
    screen.current.emissiveIntensity = pulse
  })
  return (
    <group position={pos} rotation={[0, rot, 0]}>
      <Slab size={[2.4, 0.9, 1.1]} pos={[0, 0, 0]} color="#22415f" />
      <mesh position={[0, 1.55, -0.35]}>
        <boxGeometry args={[1.7, 1, 0.08]} />
        <meshStandardMaterial ref={screen} color="#0b1c2e" emissive={STATUS_COL[status]} emissiveIntensity={0.4} />
      </mesh>
      <mesh position={[0, 1.15, 0.95]}>
        <capsuleGeometry args={[0.32, 0.6, 6, 12]} />
        <meshStandardMaterial color={color} roughness={0.5} />
      </mesh>
      <mesh position={[0, 1.95, 0.95]}>
        <sphereGeometry args={[0.26, 16, 12]} />
        <meshStandardMaterial color="#f2d6bd" roughness={0.6} />
      </mesh>
    </group>
  )
}

export function HQKit({ status, reduced }: { status: Record<PersonaId, TaskStatus>; reduced: boolean }) {
  const seats = PERSONAS.map((p, i) => {
    const a = (i / PERSONAS.length) * Math.PI * 2 + Math.PI / 6
    return { p, pos: [Math.cos(a) * 5.4, 0.3, Math.sin(a) * 3.9] as [number, number, number], rot: -a - Math.PI / 2 }
  })
  return (
    <>
      <Slab size={[17, 0.3, 13]} pos={[0, 0, 0]} color="#16314f" />
      <mesh position={[0, 3.3, 0]}>
        <boxGeometry args={[17, 6, 13]} />
        <meshPhysicalMaterial color="#65DDE6" transparent opacity={0.07} roughness={0.1} metalness={0.1} side={THREE.DoubleSide} />
      </mesh>
      <lineSegments position={[0, 3.3, 0]}>
        <edgesGeometry args={[new THREE.BoxGeometry(17, 6, 13)]} />
        <lineBasicMaterial color="#65DDE6" transparent opacity={0.55} />
      </lineSegments>
      <mesh position={[0, 0.85, 0]} scale={[1.6, 1, 1]}>
        <cylinderGeometry args={[2, 2, 0.25, 40]} />
        <meshStandardMaterial color="#e8eef5" roughness={0.3} metalness={0.2} />
      </mesh>
      <mesh position={[0, 3.1, 0]}>
        <torusGeometry args={[1.4, 0.05, 8, 48]} />
        <meshBasicMaterial color="#65DDE6" />
      </mesh>
      {seats.map((s) => (
        <Workstation key={s.p.id} pos={s.pos} rot={s.rot} color={s.p.color} status={status[s.p.id]} reduced={reduced} />
      ))}
      <Facade size={[4, 14, 4]} pos={[6.5, 6.3, -4.5]} seed={91} lit="#9be8ff" tint="#173f5f" density={0.6} />
    </>
  )
}
