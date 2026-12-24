// Build indexed surfaces of revolution and extruded silhouettes in board units.
// Render each model once with a depth buffer and simulated studio reflections.
const models = new Map()
function piece(type, white, upright = false) {
  const id = type + white + upright
  if (models.has(id)) return models.get(id)
  const canvas = document.createElement('canvas'),
    S = 260,
    W = (canvas.width = S),
    H = (canvas.height = 2 * S)
  const ctx = canvas.getContext('2d'),
    pixels = ctx.createImageData(W, H)
  // Each pixel keeps the closest surface so hidden faces never paint over visible ones.
  const depth = new Float32Array(W * H).fill(-Infinity)
  const norm = (v) => {
    const n = Math.hypot(...v) || 1
    return v.map((x) => x / n)
  }
  // The capture trays use a level camera, independent of the board perspective.
  const sin = upright ? 0 : 0.755
  const cos = Math.sqrt(1 - sin * sin)
  const point = ([x, y, z]) => [
    W / 2 + x * S,
    1.55 * S + (sin * z - cos * y) * S,
    cos * z + sin * y,
  ]
  // Project a triangle, calculate its lighting, then fill the pixels inside its bounds.
  function tri(A, B, C, metal = false) {
    const [x, y, z] = point(A),
      [u, v, w] = point(B),
      [r, t, h] = point(C)
    const D = (u - x) * (t - y) - (v - y) * (r - x)
    if (Math.abs(D) < 0.00001) return
    const ab = B.map((n, i) => n - A[i]),
      ac = C.map((n, i) => n - A[i])
    let [a, b, c] = norm(
      ab.map((_, i) => ab[(i + 1) % 3] * ac[(i + 2) % 3] - ab[(i + 2) % 3] * ac[(i + 1) % 3]),
    )
    if (b * sin + c * cos < 0) {
      a = -a
      b = -b
      c = -c
    }
    // Reflected studio strips, sky and edge glints on polished crystal.
    const facing = Math.min(1, b * sin + c * cos)
    const rx = 2 * facing * a,
      ry = 2 * facing * b - sin,
      rz = 2 * facing * c - cos
    const strip = (n, width) => Math.exp(-((n / width) ** 2))
    const edge = (1 - facing) ** 3
    const sky = Math.max(0, ry * 0.8 - rx * 0.45 + 0.15)
    const bands =
      strip(rx + 0.53, 0.075) + 0.75 * strip(rx - 0.78, 0.045) + 0.68 * strip(ry - 0.36, 0.053)
    const flare =
      strip(rx + 0.36, 0.14) * strip(ry - 0.45, 0.18) +
      strip(ry + 0.72, 0.05) * strip(rx - 0.23, 0.25)
    const glow = 105 * edge + 72 * bands + 125 * flare
    const tint = metal
      ? 70 + 92 * ry + 46 * rz
      : white
        ? 146 + 68 * sky + 38 * rz + 18 * ry
        : 20 + 39 * sky + 12 * rz + 9 * ry
    // Keep the onyx silhouettes readable against the dark play area.
    const fill = upright && !white ? 15 + 22 * (1 - facing) : 0
    const brightness = Math.max(5, tint) + glow + fill
    const rgb = [brightness * 0.94, brightness * 0.98 + 2, brightness * 1.04 + 14]
    const xmax = Math.min(W - 1, Math.ceil(Math.max(x, u, r))),
      ymax = Math.min(H - 1, Math.ceil(Math.max(y, v, t)))
    for (let j = Math.max(0, Math.floor(Math.min(y, v, t))); j <= ymax; j++)
      for (let i = Math.max(0, Math.floor(Math.min(x, u, r))); i <= xmax; i++) {
        // Barycentric weights locate the pixel inside the triangle and interpolate its depth.
        const l = ((i - x) * (t - y) - (j - y) * (r - x)) / D,
          m = ((j - y) * (u - x) - (i - x) * (v - y)) / D
        if (l < -0.0001 || m < -0.0001 || l + m > 1.0001) continue
        const k = j * W + i,
          d = z + (w - z) * l + (h - z) * m
        if (d < depth[k]) continue
        depth[k] = d
        const height = sin * d - cos * (j / S - 1.55)
        const horizontal = i / S - 0.5
        const angle = Math.atan2(horizontal, cos * d + sin * (j / S - 1.55))
        const cut =
          height > 0.32 && height < { p: 0.52, k: 0.92, q: 0.85, b: 0.73, r: 0.65, n: 0 }[type]
        const facet = cut
          ? Math.sin(angle * 16 + height * 68) * Math.sin(angle * 16 - height * 68)
          : 0
        // Fine radial cuts on the foot and fluting along the waist.
        const flutes = cut ? 22 * Math.cos(12 * angle) : 0
        const milling = height > 0.055 && height < 0.095 ? 38 * Math.cos(48 * angle) : 0
        const spark = (facet > 0.72 ? 115 : facet * (white ? 72 : 46)) + flutes + milling
        // Sweep a narrow reflection across the flat faces of the cut silhouettes.
        const planar = (type === 'n' && height > 0.32) || (type === 'k' && height > 1.19)
        const sweep = horizontal + 0.29 * height
        const flash = planar
          ? 145 * strip(sweep - 0.4, 0.034) +
            94 * strip(sweep - 0.13, 0.016) -
            64 * strip(sweep - 0.32, 0.05) +
            36 * Math.sin(sweep * 32)
          : 0
        for (let ch = 0; ch < 3; ch++) {
          const value = rgb[ch] + 0.5 * spark + 0.52 * flash
          // Roll off highlights so the crown and carved edges retain their detail.
          pixels.data[4 * k + ch] = value < 210 ? value : 210 + 38 * Math.tanh((value - 210) / 38)
        }
        pixels.data[4 * k + 3] = white && !metal ? 232 : 252
      }
  }
  const slim = 0.91
  const ring = (radius, y, a) => [slim * radius * Math.cos(a), y, slim * radius * Math.sin(a)]
  // Spin a [height, radius, metal] profile around the vertical axis to build a round mesh.
  function turn(profile, start = 0, end = Math.PI * 2, n = 96) {
    for (let j = 1; j < profile.length; j++) {
      const [y, r] = profile[j - 1],
        [Y, R, metal] = profile[j]
      for (let i = 0; i < n; i++) {
        const a = start + ((end - start) * i) / n,
          b = start + ((end - start) * (i + 1)) / n
        const A = ring(r, y, a),
          B = ring(r, y, b),
          C = ring(R, Y, b),
          D = ring(R, Y, a)
        tri(A, B, C, metal)
        tri(C, D, A, metal)
      }
    }
  }

  function ball(radius, y) {
    turn(
      Array.from({ length: 41 }, (_, i) => {
        const a = (Math.PI * i) / 40
        return [y - radius * Math.cos(a), radius * Math.sin(a)]
      }),
    )
  }

  // Extrude flat outlines for non-round features such as the horse head and king's cross.
  function slab(poly, z, metal = false) {
    const face = (p, d) => [p[0] * slim, p[1], d * slim]
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i],
        q = poly[(i + 1) % poly.length]
      tri(face(p, z), face(q, z), face(q, -z), metal)
      tri(face(p, z), face(p, -z), face(q, -z), metal)
      if (i > 0 && i < poly.length - 1) tri(face(poly[0], z), face(p, z), face(q, z), metal)
    }
  }

  // All pieces share a stepped base. Pawns use a narrower version.
  const f = type === 'p' ? 0.81 : 1
  turn(
    [
      [0, 0.34],
      [0.015, 0.365],
      [0.032, 0.377],
      [0.048, 0.38],
      [0.055, 0.368, 1],
      [0.095, 0.368],
      [0.106, 0.377, 1],
      [0.12, 0.366],
      [0.13, 0.34],
      [0.144, 0.348, 1],
      [0.16, 0.35],
      [0.18, 0.342],
      [0.198, 0.322],
      [0.218, 0.282],
      [0.238, 0.25],
      [0.257, 0.233],
      [0.27, 0.234],
      [0.282, 0.254],
      [0.299, 0.258, 1],
      [0.315, 0.243],
      [0.33, 0],
    ].map(([y, r, g]) => [y, r * f, g]),
  )
  if (type === 'n') {
    slab(
      [
        [-0.24, 0.31],
        [0.26, 0.31],
        [0.24, 0.62],
        [0.18, 0.87],
        [0.06, 1.04],
        [-0.11, 1.13],
        [-0.04, 0.91],
        [-0.13, 0.65],
      ],
      0.115,
    )
    slab(
      [
        [-0.07, 0.77],
        [-0.13, 1.14],
        [-0.2, 0.96],
        [-0.24, 0.92],
        [-0.37, 0.64],
        [-0.32, 0.57],
        [-0.24, 0.58],
        [-0.05, 0.68],
        [0.09, 0.8],
        [0.05, 0.98],
      ],
      0.141,
    )
    const cheek = (...points) => tri(...points.map(([x, y, z]) => [x * slim, y, z * slim]))
    cheek([-0.23, 0.92, 0.142], [-0.06, 0.98, 0.142], [-0.08, 0.74, 0.185])
    cheek([-0.23, 0.92, 0.142], [-0.08, 0.74, 0.185], [-0.32, 0.65, 0.142])
    cheek([-0.08, 0.74, 0.185], [0.07, 0.83, 0.142], [-0.06, 0.98, 0.142])
    slab(
      [
        [-0.195, 0.87],
        [-0.105, 0.9],
        [-0.145, 0.81],
      ],
      0.185,
      true,
    )
    slab(
      [
        [-0.17, 0.865],
        [-0.132, 0.875],
        [-0.149, 0.843],
      ],
      0.19,
    )
    for (let i = 0; i < 5; i++)
      slab(
        [
          [0.02 + i * 0.04, 1.03 - i * 0.08],
          [0.15 + i * 0.036, 1.01 - i * 0.09],
          [0.09 + i * 0.04, 0.88 - i * 0.08],
        ],
        0.125,
      )
  } else if (type === 'r') {
    turn([
      [0.3, 0.22],
      [0.37, 0.195],
      [0.46, 0.179],
      [0.56, 0.173],
      [0.61, 0.18],
      [0.63, 0.202, 1],
      [0.65, 0.2],
      [0.67, 0.235],
      [0.69, 0.27],
      [0.75, 0.29],
      [0.79, 0.29, 1],
      [0.8, 0],
    ])
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3,
        b = a + 0.68
      turn(
        [
          [0.79, 0.29],
          [0.94, 0.29],
          [0.94, 0.16],
          [0.79, 0.16],
        ],
        a,
        b,
        12,
      )
      for (const angle of [a, b]) {
        const A = ring(0.29, 0.79, angle),
          B = ring(0.29, 0.94, angle),
          C = ring(0.16, 0.94, angle),
          D = ring(0.16, 0.79, angle)
        tri(A, B, C)
        tri(A, C, D)
      }
    }
  } else {
    const y = { p: 0.52, b: 0.73, q: 0.85, k: 0.92 }[type]
    turn([
      [0.3, 0.225 * f],
      ...Array.from({ length: 12 }, (_, i) => {
        const t = (i + 1) / 12
        const radius = 0.112 + 0.113 * (1 - t) ** 3 + 0.036 * t ** 6
        return [0.3 + (y - 0.3) * t, radius * f]
      }),
      [y + 0.013, 0.188 * f],
      [y + 0.028, 0.211 * f],
      [y + 0.044, 0.218 * f],
      [y + 0.06, 0.216 * f, 1],
      [y + 0.076, 0.201 * f],
      [y + 0.09, 0.163 * f],
      [y + 0.1, 0.14 * f],
      [y + 0.1, 0],
    ])
    if (type === 'p') ball(0.197, 0.775)
    if (type === 'b') {
      turn([
        [0.8, 0.1],
        [0.85, 0.162],
        [0.9, 0.19],
        [0.94, 0.201],
        [0.98, 0.2],
        [1.02, 0.19],
        [1.06, 0.17],
        [1.24, 0],
      ])
      ball(0.065, 1.22)
      slab(
        [
          [-0.12, 1.14],
          [-0.096, 1.16],
          [0.058, 1.01],
          [0.037, 0.98],
        ],
        0.156,
        true,
      )
    }
    if (type === 'q') {
      turn([
        [0.93, 0.15],
        [0.98, 0.16],
        [1.04, 0.181],
        [1.09, 0.218],
        [1.14, 0.264],
        [1.18, 0.27, 1],
        [1.18, 0],
      ])
      for (let i = 0; i < 9; i++)
        turn(
          [
            [1.17, 0.27],
            [1.29, 0.3, 1],
            [1.29, 0.245, 1],
            [1.17, 0.2, 1],
          ],
          i * 0.698,
          i * 0.698 + 0.32,
          8,
        )
      ball(0.11, 1.22)
    }
    if (type === 'k') {
      turn([
        [1, 0.14],
        [1.04, 0.183],
        [1.08, 0.214],
        [1.12, 0.23],
        [1.16, 0.23, 1],
        [1.2, 0.13],
        [1.2, 0],
      ])
      slab(
        [
          [-0.045, 1.17],
          [0.045, 1.17],
          [0.045, 1.56],
          [-0.045, 1.56],
        ],
        0.05,
        true,
      )
      slab(
        [
          [-0.155, 1.34],
          [0.155, 1.34],
          [0.155, 1.43],
          [-0.155, 1.43],
        ],
        0.05,
        true,
      )
    }
  }
  ctx.putImageData(pixels, 0, 0)
  // Reuse the alpha channel for picking without reading pixels back from the canvas.
  canvas.opaque = (u, v) =>
    u >= 0 &&
    u < 1 &&
    v >= 0 &&
    v < 2 &&
    pixels.data[4 * (Math.floor(v * S) * W + Math.floor(u * S)) + 3] > 0
  models.set(id, canvas)
  return canvas
}
