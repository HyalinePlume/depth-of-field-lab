"use strict";

// 实验采用的相对误差容限，并非镜头本身存在 5% 的物理界限。
const ERROR_LIMIT = 0.05;

function assessApproximation(model) {
  if (!model) return { extreme: true, reason: "no-image", error: null };
  if (model.depth === Infinity) return { extreme: true, reason: "infinite", error: null };
  if (model.C === 0) return { extreme: false, reason: "zero", error: null };

  // (估算值 - 精确值) / 精确值。两项近似的误差方向相反，需合并判断。
  const { f, U, q } = model;
  const error = (f - U * q * q) / (U - f);
  const extreme = Math.abs(error) > ERROR_LIMIT + 8 * Number.EPSILON;
  return { extreme, reason: extreme ? (error > 0 ? "near" : "far") : "ok", error };
}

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
    f, N, U, C, A, V, H, q, near, far, depth, estimate, imageLeft, imageRight,
    objectBar: C * U / V,
    blurAt: z => A * V * Math.abs(1 / z - 1 / U)
  };
}

if (typeof module !== "undefined") {
  module.exports = Object.assign(calculateOptics, { assessApproximation, ERROR_LIMIT });
}
