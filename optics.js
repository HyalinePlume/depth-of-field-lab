"use strict";

// 实验采用的相对误差容限，并非镜头本身存在 5% 的物理界限。
const ERROR_LIMIT = 0.05;
const ERROR_BOUND = ERROR_LIMIT + 8 * Number.EPSILON;

// 在超焦距之外此代数式只用于求调节方向，不作为实际误差显示。
function signedError(f, U, q) {
  return (f - U * q * q) / (U - f);
}

function assessApproximation(model) {
  if (!model) return { extreme: true, reason: "no-image", error: null };
  if (model.depth === Infinity) return { extreme: true, reason: "infinite", error: null };
  if (model.C === 0) return { extreme: false, reason: "zero", error: null };

  // (估算值 - 精确值) / 精确值。两项近似的误差方向相反，需合并判断。
  const { f, U, q } = model;
  const error = signedError(f, U, q);
  const extreme = Math.abs(error) > ERROR_BOUND;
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

const limits = {
  f: [20, 135], N: [0.5, 16], U: [100, 10000], C: [0.005, 60]
};

// 调一根轴时，范围与分段点只由另外三个量决定，拖动中不会改变刻度。
function parameterScale(key, state) {
  let [min, max] = limits[key];
  if (key === "f") max = Math.min(max, state.U - 1);
  if (key === "U") min = Math.max(min, state.f + 1);

  // E = f/(U-f) - U(U-f)(NC)²/f⁴。对 f 递增，对 U、N、C 递减。
  // 统一为递增函数，以两次二分定位整个解区间。
  function increasing(value) {
    const { f, N, U, C } = { ...state, [key]: value };
    const q = N * C * (U - f) / (f * f);
    return (key === "f" ? 1 : -1) * signedError(f, U, q);
  }
  const left = increasing(min), right = increasing(max);
  function boundary(target, lower) {
    if (target <= left) return min;
    if (target >= right) return max;
    let a = min, b = max;
    for (let i = 0; i < 55; i++) {
      const m = (a + b) / 2;
      if (increasing(m) < target) a = m;
      else b = m;
    }
    return lower ? b : a;
  }
  const direction = left > ERROR_BOUND ? -1 : right < -ERROR_BOUND ? 1 : 0;
  const low = boundary(-ERROR_BOUND, true);
  const high = boundary(ERROR_BOUND, false);

  // 先取对数，再将窄的容差带放大。保留两侧的相对长度和全部可选值。
  const start = Math.log(min), span = Math.log(max) - start;
  const logPos = x => (Math.log(x) - start) / span;
  const l = logPos(low), r = logPos(high);
  const expand = !direction && r > l && r - l < .56;
  const shrink = expand ? .44 / (1 - (r - l)) : 1;
  const from = l * shrink, to = expand ? from + .56 : r;
  function position(value) {
    const t = logPos(value);
    if (!expand) return t;
    if (t < l) return t * shrink;
    if (t > r) return 1 - (1 - t) * shrink;
    return from + (t - l) * .56 / (r - l);
  }
  function valueAt(p) {
    if (p <= 0) return min;
    if (p >= 1) return max;
    let t = p;
    if (expand) {
      if (p < from) t = p / shrink;
      else if (p > to) t = 1 - (1 - p) / shrink;
      else t = l + (p - from) * (r - l) / .56;
    }
    const raw = Math.exp(start + t * span);
    // 优先给出易读数值。边界处提高精度，避免颜色与实际结果不符。
    const inside = !direction && p >= from && p <= to;
    for (let precision = 4; precision <= 15; precision++) {
      const n = Number(raw.toPrecision(precision));
      if (n >= min && n <= max && (n >= low && n <= high) === inside) return n;
    }
    return inside ? Math.max(low, Math.min(raw, high)) : raw;
  }
  return { min, max, low, high, from, to, position, valueAt, direction };
}

if (typeof module !== "undefined") {
  module.exports = Object.assign(calculateOptics, { assessApproximation, ERROR_LIMIT, parameterScale, limits });
}
