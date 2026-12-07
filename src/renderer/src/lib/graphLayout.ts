import type { LinkGraphEdge, LinkGraphNode } from '@shared/types/vault'

export interface PositionedGraphNode {
  node: LinkGraphNode
  x: number
  y: number
  degree: number
}

/**
 * Deterministic Fruchterman-Reingold style force-directed layout for vault [[wikilink]] graphs.
 * Places connected hubs near the center and neatly spaces orphans around an outer ring.
 */
export function computeForceGraphLayout(
  nodes: LinkGraphNode[],
  edges: LinkGraphEdge[]
): PositionedGraphNode[] {
  if (nodes.length === 0) return []

  const degreeByPath = new Map<string, number>()
  for (const n of nodes) degreeByPath.set(n.path, 0)
  for (const e of edges) {
    degreeByPath.set(e.sourcePath, (degreeByPath.get(e.sourcePath) ?? 0) + 1)
    degreeByPath.set(e.targetPath, (degreeByPath.get(e.targetPath) ?? 0) + 1)
  }

  const connected = nodes.filter((n) => (degreeByPath.get(n.path) ?? 0) > 0)
  const orphans = nodes.filter((n) => (degreeByPath.get(n.path) ?? 0) === 0)

  const pos = new Map<string, { x: number; y: number }>()
  const radius = Math.max(180, connected.length * 32)

  // Initial circular placement for connected nodes
  connected.forEach((n, idx) => {
    const angle = (2 * Math.PI * idx) / Math.max(1, connected.length)
    pos.set(n.path, {
      x: Math.cos(angle) * radius,
      y: Math.sin(angle) * radius
    })
  })

  // Run lightweight deterministic force iterations on connected nodes
  const iterations = Math.min(80, Math.max(20, connected.length * 4))
  const repulsion = 52000
  const springLength = 210
  const springStrength = 0.04

  for (let iter = 0; iter < iterations; iter++) {
    const disp = new Map<string, { dx: number; dy: number }>()
    for (const n of connected) disp.set(n.path, { dx: 0, dy: 0 })

    // Pairwise repulsion
    for (let i = 0; i < connected.length; i++) {
      for (let j = i + 1; j < connected.length; j++) {
        const a = connected[i]
        const b = connected[j]
        const pa = pos.get(a.path)!
        const pb = pos.get(b.path)!
        const dx = pa.x - pb.x
        const dy = pa.y - pb.y
        const dist = Math.max(25, Math.hypot(dx, dy))
        const force = repulsion / (dist * dist)
        const fx = (dx / dist) * force
        const fy = (dy / dist) * force
        disp.get(a.path)!.dx += fx
        disp.get(a.path)!.dy += fy
        disp.get(b.path)!.dx -= fx
        disp.get(b.path)!.dy -= fy
      }
    }

    // Spring attraction along wikilink edges
    for (const edge of edges) {
      const ps = pos.get(edge.sourcePath)
      const pt = pos.get(edge.targetPath)
      if (!ps || !pt) continue
      const dx = pt.x - ps.x
      const dy = pt.y - ps.y
      const dist = Math.max(1, Math.hypot(dx, dy))
      const force = (dist - springLength) * springStrength
      const fx = (dx / dist) * force
      const fy = (dy / dist) * force
      disp.get(edge.sourcePath)!.dx += fx
      disp.get(edge.sourcePath)!.dy += fy
      disp.get(edge.targetPath)!.dx -= fx
      disp.get(edge.targetPath)!.dy -= fy
    }

    // Gentle gravity + damping
    const maxStep = Math.max(4, 30 * (1 - iter / iterations))
    for (const n of connected) {
      const p = pos.get(n.path)!
      const d = disp.get(n.path)!
      d.dx -= p.x * 0.015
      d.dy -= p.y * 0.015
      const mag = Math.hypot(d.dx, d.dy)
      if (mag > 0) {
        const clamped = Math.min(mag, maxStep)
        p.x += (d.dx / mag) * clamped
        p.y += (d.dy / mag) * clamped
      }
    }
  }

  // Place orphans cleanly in an outer ring so they don't clutter hubs
  const orphanRadius = radius + 240
  orphans.forEach((n, idx) => {
    const angle = (2 * Math.PI * idx) / Math.max(1, orphans.length)
    pos.set(n.path, {
      x: Math.cos(angle) * orphanRadius,
      y: Math.sin(angle) * orphanRadius
    })
  })

  return nodes.map((node) => {
    const p = pos.get(node.path) ?? { x: 0, y: 0 }
    return {
      node,
      x: Math.round(p.x),
      y: Math.round(p.y),
      degree: degreeByPath.get(node.path) ?? 0
    }
  })
}
