"use strict";

// 正物距从前主平面量起。像距取代数值，正值表示透镜后方的实像。
function calculateOptics({ f, N, U, C }) {
  if (![f, N, U, C].every(Number.isFinite) || f <= 0 || N <= 0 || C < 0 || U <= 0) {
    throw new RangeError("焦距、光圈值、物距必须为正，容许弥散圆直径不能为负。");
  }
  const A = f / N;
  const V = U === f ? Infinity : f * U / (U - f);
  const H = C === 0 ? Infinity : f + f * f / (N * C);
  // 能否在有限距离放置传感器只取决于物距和焦距。超焦距与此无关。
  const focus = U > f ? "real" : U === f ? "parallel" : "virtual";
  const lens = { f, N, U, C, A, V, H, focus };
  if (focus !== "real") return lens;

  const q = N * C * (U - f) / (f * f);
  const near = U / (1 + q);
  const far = U >= H || q >= 1 ? Infinity : U / (1 - q);
  const depth = far === Infinity ? Infinity : (2 * U * q) / (1 - q * q);
  const estimate = 2 * N * C * (U / f) ** 2;

  // 固定传感器，在像方寻找可接受的会聚点。C ≥ A 时右端不再闭合。
  const imageLeft = V / (1 + C / A);
  const imageRight = C >= A ? Infinity : V / (1 - C / A);
  return {
    ...lens, q, near, far, depth, estimate, imageLeft, imageRight,
    objectBar: C * U / V,
    blurAt: z => A * V * Math.abs(1 / z - 1 / U)
  };
}

const limits = {
  f: [20, 135], N: [0.5, 16], U: [100, 10000], C: [0.005, 60]
};

// 各轴采用固定的对数刻度。只有焦距和对焦距离能改变实像条件。
function parameterScale(key, state) {
  const [min, max] = limits[key];
  const span = Math.log(max / min);
  const position = value => Math.log(value / min) / span;
  const threshold = key === "f" ? state.U : key === "U" ? state.f : null;
  const boundary = threshold !== null && threshold >= min && threshold <= max
    ? position(threshold) : null;

  function valueAt(p) {
    if (p <= 0) return min;
    if (p >= 1) return max;
    if (p === boundary) return threshold;
    const raw = min * Math.exp(p * span);
    // 临界点附近增加有效位数，防止舍入把光线从会聚变成平行或发散。
    for (let digits = 4; digits <= 15; digits++) {
      const n = Number(raw.toPrecision(digits));
      if (boundary === null || Math.sign(n - threshold) === Math.sign(p - boundary)) return n;
    }
    return raw;
  }
  return { min, max, position, valueAt, boundary, threshold };
}

if (typeof module !== "undefined") {
  module.exports = Object.assign(calculateOptics, { parameterScale, limits });
}
