type Point = { x: number; y: number };

// Cluster nodes by Y-position proximity (row-based grouping)
// Nodes at similar Y levels form one cluster, nodes at different Y levels stay separate
export function clusterNodes(points: Point[], maxYDistance: number): Point[][] {
  if (points.length === 0) return [];

  // Sort by Y then group by Y proximity
  const sorted = points.map((p, i) => ({ ...p, idx: i })).sort((a, b) => a.y - b.y);

  const clusters: Point[][] = [];
  let currentCluster: Point[] = [sorted[0]!];
  let clusterMinY = sorted[0]!.y;

  for (let i = 1; i < sorted.length; i++) {
    const p = sorted[i]!;
    // Check if this point's Y is within range of current cluster's Y band
    if (p.y - clusterMinY <= maxYDistance) {
      currentCluster.push(p);
    } else {
      clusters.push(currentCluster);
      currentCluster = [p];
      clusterMinY = p.y;
    }
  }
  clusters.push(currentCluster);

  return clusters;
}

interface Rect {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

// Build a single SVG path that is the union outline of all cluster bounding rects.
// This creates a shape that hugs the nodes — expands only where branch nodes exist.
export function createUnionPath(
  clusters: Point[][],
  hPadding: number,
  vPadding: number,
  cornerRadius: number,
): string {
  if (clusters.length === 0) return "";

  // Compute bounding rect for each cluster
  const rects: Rect[] = clusters.map((cluster) => {
    const xs = cluster.map((p) => p.x);
    const ys = cluster.map((p) => p.y);
    return {
      left: Math.min(...xs) - hPadding,
      right: Math.max(...xs) + hPadding,
      top: Math.min(...ys) - vPadding,
      bottom: Math.max(...ys) + vPadding,
    };
  });

  if (rects.length === 1) {
    const { left, right, top, bottom } = rects[0]!;
    const r = Math.min(cornerRadius, (right - left) / 2, (bottom - top) / 2);
    return [
      `M ${left + r} ${top}`,
      `L ${right - r} ${top}`,
      `Q ${right} ${top} ${right} ${top + r}`,
      `L ${right} ${bottom - r}`,
      `Q ${right} ${bottom} ${right - r} ${bottom}`,
      `L ${left + r} ${bottom}`,
      `Q ${left} ${bottom} ${left} ${bottom - r}`,
      `L ${left} ${top + r}`,
      `Q ${left} ${top} ${left + r} ${top}`,
      "Z",
    ].join(" ");
  }

  // Collect all unique X breakpoints
  const xSet = new Set<number>();
  rects.forEach((r) => {
    xSet.add(r.left);
    xSet.add(r.right);
  });
  const xBreaks = [...xSet].sort((a, b) => a - b);

  // For each X segment, compute union Y range
  type Seg = { x1: number; x2: number; top: number; bottom: number };
  const rawSegs: Seg[] = [];
  for (let i = 0; i < xBreaks.length - 1; i++) {
    const xMid = (xBreaks[i]! + xBreaks[i + 1]!) / 2;
    let segTop = Infinity,
      segBottom = -Infinity;
    for (const r of rects) {
      if (r.left <= xMid && r.right >= xMid) {
        segTop = Math.min(segTop, r.top);
        segBottom = Math.max(segBottom, r.bottom);
      }
    }
    if (segTop < Infinity) {
      rawSegs.push({ x1: xBreaks[i]!, x2: xBreaks[i + 1]!, top: segTop, bottom: segBottom });
    }
  }

  if (rawSegs.length === 0) return "";

  // Merge consecutive segments with same top & bottom
  const segs: Seg[] = [{ ...rawSegs[0]! }];
  for (let i = 1; i < rawSegs.length; i++) {
    const prev = segs[segs.length - 1]!;
    const curr = rawSegs[i]!;
    if (prev.x2 === curr.x1 && prev.top === curr.top && prev.bottom === curr.bottom) {
      prev.x2 = curr.x2;
    } else {
      segs.push({ ...curr });
    }
  }

  // Build outline points clockwise
  const outline: Point[] = [];

  // Top edge (left to right)
  outline.push({ x: segs[0]!.x1, y: segs[0]!.top });
  for (let i = 0; i < segs.length; i++) {
    outline.push({ x: segs[i]!.x2, y: segs[i]!.top });
    if (i < segs.length - 1 && segs[i + 1]!.top !== segs[i]!.top) {
      outline.push({ x: segs[i]!.x2, y: segs[i + 1]!.top });
    }
  }

  // Right edge
  outline.push({ x: segs[segs.length - 1]!.x2, y: segs[segs.length - 1]!.bottom });

  // Bottom edge (right to left)
  for (let i = segs.length - 1; i >= 0; i--) {
    outline.push({ x: segs[i]!.x1, y: segs[i]!.bottom });
    if (i > 0 && segs[i - 1]!.bottom !== segs[i]!.bottom) {
      outline.push({ x: segs[i]!.x1, y: segs[i - 1]!.bottom });
    }
  }

  // Remove collinear points
  const cleaned: Point[] = [];
  for (let i = 0; i < outline.length; i++) {
    const prev = outline[(i - 1 + outline.length) % outline.length]!;
    const curr = outline[i]!;
    const next = outline[(i + 1) % outline.length]!;
    const cross = (curr.x - prev.x) * (next.y - curr.y) - (curr.y - prev.y) * (next.x - curr.x);
    if (cross !== 0) {
      cleaned.push(curr);
    }
  }

  if (cleaned.length < 3) return "";

  // Build SVG path with rounded corners
  const n = cleaned.length;
  const parts: string[] = [];

  for (let i = 0; i < n; i++) {
    const prev = cleaned[(i - 1 + n) % n]!;
    const curr = cleaned[i]!;
    const next = cleaned[(i + 1) % n]!;

    // Max radius: half the shorter adjacent edge
    const edgeBefore = Math.abs(curr.x - prev.x) + Math.abs(curr.y - prev.y);
    const edgeAfter = Math.abs(next.x - curr.x) + Math.abs(next.y - curr.y);
    const r = Math.min(cornerRadius, edgeBefore / 2, edgeAfter / 2);

    // Point r before corner (along prev→curr)
    const len1 = edgeBefore;
    const sx = curr.x + ((prev.x - curr.x) / len1) * r;
    const sy = curr.y + ((prev.y - curr.y) / len1) * r;

    // Point r after corner (along curr→next)
    const len2 = edgeAfter;
    const ex = curr.x + ((next.x - curr.x) / len2) * r;
    const ey = curr.y + ((next.y - curr.y) / len2) * r;

    if (i === 0) {
      parts.push(`M ${sx} ${sy}`);
    } else {
      parts.push(`L ${sx} ${sy}`);
    }
    parts.push(`Q ${curr.x} ${curr.y} ${ex} ${ey}`);
  }

  parts.push("Z");
  return parts.join(" ");
}
