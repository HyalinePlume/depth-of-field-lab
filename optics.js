"use strict";

// 毫米制。物距、像距都按从薄透镜向外量取的正距离表示。
function calculateOptics({ f, N, U, C }) {
  if (![f, N, U, C].every(Number.isFinite) || f <= 0 || N <= 0 || C < 0 || U <= f) {
    throw new RangeError("实像对焦要求 U > f > 0，且 N > 0、C ≥ 0。");
  }
  const A = f / N;
  const V = f * U / (U - f);
  const H = C === 0 ? Infinity : f + f * f / (N * C);
  const q = N * C * (U - f) / (f * f);
  const near = U / (1 + q);
  const far = U >= H || q >= 1 ? Infinity : U / (1 - q);
  const depth = far === Infinity ? Infinity : (2 * U * q) / (1 - q * q);
  const estimate = 2 * N * C * (U / f) ** 2;

  // 固定传感器，在像方寻找可接受的会聚点。C ≥ A 时右端不再闭合。
  const imageLeft = V / (1 + C / A);
  const imageRight = C >= A ? Infinity : V / (1 - C / A);
  return {
    f, N, U, C, A, V, H, near, far, depth, estimate, imageLeft, imageRight,
    objectBar: C * U / V,
    blurAt: z => A * V * Math.abs(1 / z - 1 / U)
  };
}

if (typeof module !== "undefined") module.exports = calculateOptics;
