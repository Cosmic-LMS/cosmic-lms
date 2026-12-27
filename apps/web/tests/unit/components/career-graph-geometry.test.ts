import { describe, it, expect } from 'bun:test'
import { clusterNodes, createUnionPath } from '@/app/components/career-graph/geometry'

describe('clusterNodes', () => {
  it('returns empty array for empty input', () => {
    expect(clusterNodes([], 80)).toEqual([])
  })

  it('puts a single point into one cluster', () => {
    const result = clusterNodes([{ x: 100, y: 200 }], 80)
    expect(result).toHaveLength(1)
    expect(result[0]).toHaveLength(1)
    expect(result[0]![0]!.x).toBe(100)
    expect(result[0]![0]!.y).toBe(200)
  })

  it('groups points at similar Y into one cluster', () => {
    const points = [
      { x: 0, y: 100 },
      { x: 200, y: 130 },
      { x: 400, y: 150 },
    ]
    const result = clusterNodes(points, 80)
    expect(result).toHaveLength(1)
    expect(result[0]).toHaveLength(3)
  })

  it('splits points into separate clusters when Y distance exceeds threshold', () => {
    const points = [
      { x: 0, y: 0 },
      { x: 100, y: 50 },
      { x: 200, y: 300 },
      { x: 300, y: 320 },
    ]
    const result = clusterNodes(points, 80)
    expect(result).toHaveLength(2)
    expect(result[0]).toHaveLength(2)
    expect(result[1]).toHaveLength(2)
  })

  it('handles unsorted input (sorts by Y internally)', () => {
    const points = [
      { x: 0, y: 500 },
      { x: 100, y: 10 },
      { x: 200, y: 20 },
    ]
    const result = clusterNodes(points, 80)
    expect(result).toHaveLength(2)
    // First cluster: y=10, y=20
    expect(result[0]).toHaveLength(2)
    // Second cluster: y=500
    expect(result[1]).toHaveLength(1)
  })

  it('creates three clusters for three distant groups', () => {
    const points = [
      { x: 0, y: 0 },
      { x: 0, y: 200 },
      { x: 0, y: 400 },
    ]
    const result = clusterNodes(points, 80)
    expect(result).toHaveLength(3)
  })

  it('uses clusterMinY (first point in cluster) for distance check', () => {
    // Points: y=0, y=70, y=140
    // With maxYDistance=80: y=0 and y=70 are within 80, but y=140 is 140 from y=0 (exceeds 80)
    const points = [
      { x: 0, y: 0 },
      { x: 0, y: 70 },
      { x: 0, y: 140 },
    ]
    const result = clusterNodes(points, 80)
    expect(result).toHaveLength(2)
    expect(result[0]).toHaveLength(2) // y=0, y=70
    expect(result[1]).toHaveLength(1) // y=140
  })
})

describe('createUnionPath', () => {
  it('returns empty string for empty clusters', () => {
    expect(createUnionPath([], 10, 10, 5)).toBe("")
  })

  it('returns a valid SVG path for a single cluster with one point', () => {
    const clusters = [[{ x: 100, y: 100 }]]
    const path = createUnionPath(clusters, 50, 50, 10)
    expect(path).toContain("M")
    expect(path).toContain("Z")
    // Should be a rounded rectangle
    expect(path).toContain("Q")
  })

  it('produces a closed path (ends with Z)', () => {
    const clusters = [[{ x: 0, y: 0 }, { x: 100, y: 0 }]]
    const path = createUnionPath(clusters, 20, 20, 5)
    expect(path.endsWith("Z")).toBe(true)
  })

  it('single cluster produces a single rounded rect path', () => {
    const clusters = [[{ x: 50, y: 50 }, { x: 150, y: 50 }]]
    const path = createUnionPath(clusters, 30, 30, 10)

    // Should start with M and end with Z
    expect(path).toStartWith("M")
    expect(path).toEndWith("Z")

    // Should have exactly 4 Q commands (one per corner)
    const qCount = (path.match(/Q /g) || []).length
    expect(qCount).toBe(4)
  })

  it('handles multiple clusters (union of rects)', () => {
    // Two rows: one at y=0 spanning x=0..200, one at y=300 spanning x=50..250
    const clusters = [
      [{ x: 0, y: 0 }, { x: 200, y: 0 }],
      [{ x: 50, y: 300 }, { x: 250, y: 300 }],
    ]
    const path = createUnionPath(clusters, 50, 50, 10)

    expect(path).toContain("M")
    expect(path).toEndWith("Z")
    // Multi-rect union should have more than 4 corners
    const qCount = (path.match(/Q /g) || []).length
    expect(qCount).toBeGreaterThan(4)
  })

  it('corner radius is clamped to half the shortest edge', () => {
    // Very small rect with large corner radius
    const clusters = [[{ x: 100, y: 100 }]]
    const path = createUnionPath(clusters, 5, 5, 100)

    // Should still produce a valid path (radius clamped)
    expect(path).toContain("M")
    expect(path).toContain("Z")
  })

  it('produces identical output for same input', () => {
    const clusters = [[{ x: 0, y: 0 }, { x: 100, y: 50 }]]
    const path1 = createUnionPath(clusters, 30, 30, 10)
    const path2 = createUnionPath(clusters, 30, 30, 10)
    expect(path1).toBe(path2)
  })

  it('larger padding produces a path with larger bounds', () => {
    const clusters = [[{ x: 100, y: 100 }]]
    const smallPath = createUnionPath(clusters, 10, 10, 5)
    const largePath = createUnionPath(clusters, 50, 50, 5)

    // Extract numeric values from paths to compare bounds
    const extractNums = (p: string) => p.match(/-?\d+\.?\d*/g)?.map(Number) || []
    const smallNums = extractNums(smallPath)
    const largeNums = extractNums(largePath)

    // Large padding path should have more extreme coordinates
    const smallMin = Math.min(...smallNums)
    const largeMin = Math.min(...largeNums)
    expect(largeMin).toBeLessThan(smallMin)
  })

  it('handles overlapping clusters correctly (merged segments)', () => {
    // Two clusters at same Y range but overlapping X
    const clusters = [
      [{ x: 0, y: 0 }, { x: 100, y: 0 }],
      [{ x: 80, y: 0 }, { x: 200, y: 0 }],
    ]
    const path = createUnionPath(clusters, 30, 30, 10)
    expect(path).toContain("M")
    expect(path).toEndWith("Z")
  })
})
