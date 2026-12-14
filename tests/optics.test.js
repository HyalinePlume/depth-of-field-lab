"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const optics = require("../optics.js");

const demo = { f:75, N:0.5, U:200, C:20 };
function close(actual, expected, tolerance=1e-9) {
  assert.ok(Math.abs(actual - expected) <= tolerance * Math.max(1, Math.abs(expected)),
    `${actual} ≠ ${expected}`);
}

test("课件默认值与第 61 页的薄透镜公式一致", () => {
  const m = optics(demo);
  close(m.V,120);
  close(m.A,150);
  close(m.near,1800/11);
  close(m.far,1800/7);
  close(m.depth,93.50649350649);
  close(m.estimate,142.22222222222);
  close(m.H,637.5);
  close(m.objectBar,100/3);
  close(m.imageLeft,1800/17);
  close(m.imageRight,1800/13);
});

test("改变单个参数时的景深变化方向", () => {
  for (const key of Object.keys(demo)) {
    let prev;
    for (const scale of [.5, .75, 1, 1.2, 1.5]) {
      const m = optics({ ...demo, [key]:demo[key] * scale });
      if (prev) assert.ok(key === "f" ? m.depth < prev.depth : m.depth > prev.depth);
      prev = m;
    }
  }
});

test("超焦距临界点、其两侧以及无限远的弥散圆", () => {
  const base = { ...demo, f:50 };
  const m = optics({...base, U:300});
  assert.equal(m.H,300);
  assert.equal(m.near,150);
  assert.equal(m.far,Infinity);
  assert.equal(m.depth,Infinity);
  close(m.blurAt(Infinity),m.C);
  assert.ok(Number.isFinite(optics({...base,U:299.999}).far));
  assert.equal(optics({...base,U:300.001}).far,Infinity);
});

test("零容差、弥散圆大于等于孔径以及不能对焦的输入", () => {
  const exact = optics({ ...demo, C:0 });
  assert.equal(exact.depth,0);
  assert.equal(exact.far,exact.near);
  assert.equal(exact.H,Infinity);
  for (const C of [25,40]) {
    const m = optics({...demo, N:3, C});
    assert.equal(m.imageRight,Infinity);
    assert.ok(m.near <= m.f);
  }
  for (const p of [{U:-10},{U:0},{U:NaN},{f:0},{N:0},{C:-1},{C:Infinity}]) {
    assert.throws(() => optics({...demo,...p}),RangeError);
  }
});

test("独立追迹边缘光线，核对物方边界、像方边界及共轭关系", () => {
  for (const f of [20,35,50,75,135,250])
  for (const N of [.25,.5,1.4,2,5.6,16,32])
  for (const U of [f+1, f*1.25, f*2, 400, 600, 2000, 100000])
  for (const C of [.01,.03,.1,1,20,100]) {
    const m = optics({f,N,U,C});
    assert.equal(m.focus, "real");
    const y = f / (2*N);
    // 高度 y 处的入射斜率为 y/z，理想薄透镜使它减少 y/f。
    const diameter = z => 2 * Math.abs(y + m.V * (y/z - y/f));
    close(1/U + 1/m.V,1/f);
    close(diameter(U),0);
    close(diameter(m.near),C);
    close(1/m.near,1/f - 1/m.V + C/(m.A*m.V));
    close(m.blurAt(m.near),C);
    if (Number.isFinite(m.far)) {
      close(diameter(m.far),C);
      close(m.far-m.near,m.depth);
      close(1/m.far + 1/m.imageLeft,1/f);
      assert.ok(diameter(m.far * 1.001) > C);
    } else {
      assert.ok(diameter(Infinity) <= C+1e-9);
    }
    if (Number.isFinite(m.imageRight)) close(1/m.near + 1/m.imageRight,1/f);
    close(m.A * Math.abs(1-m.V/m.imageLeft), C);
    assert.ok(m.near < U && m.far > U);
    assert.ok(diameter(m.near * .999) > C);
  }
});

test("常见拍摄距离下近似值趋近精确值", () => {
  const m = optics({ f:50, N:2, U:2500, C:.01 });
  assert.ok(Math.abs(m.estimate/m.depth - 1) < .025);
});

test("四组预设都能成实像，近似误差和无穷远界不触发警告", () => {
  const original = optics(demo);
  const video = optics({...demo, U:271});
  const hyper = optics({...demo, f:50, U:300});
  const photo = optics({f:50, N:1.8, U:2000, C:.03});
  for (const m of [original, video, hyper, photo]) {
    assert.equal(m.focus, "real");
    assert.ok(Number.isFinite(m.V) && m.V > 0);
  }
  assert.ok(original.estimate > 1.5*original.depth);
  assert.ok(video.estimate > 1.2*video.depth);
  assert.equal(hyper.depth, Infinity);
  assert.equal(hyper.V, 60);
  assert.equal(hyper.estimate, 720);
  assert.equal(optics({...demo, N:16, C:60, U:10000}).focus, "real");
});

test("对焦在焦平面上、焦内和焦外时分别平行、发散和会聚", () => {
  for (const N of [.5,1.8,16]) for (const C of [0,.005,20,60]) {
    const f = 120;
    for (const U of [100,119.999,120,120.0001,120.5,200]) {
      const m = optics({ f, U, N, C });
      const slope = 1/U - 1/f;
      assert.equal(m.focus, slope > 0 ? "virtual" : slope === 0 ? "parallel" : "real");
      if (slope === 0) assert.equal(m.V, Infinity);
      else close(1/m.V, -slope);
      assert.equal(m.H, optics({f, U:200, N, C}).H);
      for (const k of ["near", "far", "depth", "estimate", "blurAt"]) {
        assert.equal(k in m, U > f);
      }
    }
  }
});
