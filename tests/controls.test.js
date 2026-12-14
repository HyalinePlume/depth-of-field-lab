"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const optics = require("../optics");
const { parameterScale, assessApproximation, limits } = optics;

const demo = { f:75, N:.5, U:200, C:20 };
const keys = Object.keys(limits);
const inRange = s => !assessApproximation(optics(s)).extreme;

test("课件默认值下，四个可调区间均被放大且可单独解除警告", () => {
  for (const key of keys) {
    const axis = parameterScale(key, demo);
    assert.equal(axis.direction, 0);
    assert.ok(axis.to-axis.from >= .56-1e-10);
    for (const p of [axis.from, (axis.from+axis.to)/2, axis.to]) {
      const value = axis.valueAt(p);
      assert.ok(inRange({...demo,[key]:value}), key + " " + value);
      const again = parameterScale(key, {...demo,[key]:value});
      assert.equal(again.low, axis.low);
      assert.equal(again.high, axis.high);
    }
  }
});

test("无单轴解时，四个方向都能缩短到超焦距边界的差距", () => {
  const far = { f:22, N:15, U:9500, C:18 };
  const m = optics(far);
  assert.equal(m.depth, Infinity);
  for (const key of keys) {
    const axis = parameterScale(key, far);
    assert.equal(axis.direction, key === "f" ? 1 : -1);
    const step = axis.valueAt(axis.position(far[key]) + .01*axis.direction);
    assert.ok(optics({...far,[key]:step}).q < m.q);
  }
});

test("对焦过近时，无单轴解的参数可沿渐变减小正误差", () => {
  const near = { f:125, N:1, U:150, C:.01 };
  const current = assessApproximation(optics(near));
  for (const key of ["f","N","C"]) {
    const axis = parameterScale(key, near);
    assert.equal(axis.direction, key === "f" ? -1 : 1);
    const next = axis.valueAt(axis.position(near[key]) + .01*axis.direction);
    const better = assessApproximation(optics({...near,[key]:next}));
    assert.ok(better.error < current.error);
  }
  assert.equal(parameterScale("U",near).direction,0);
});

test("各档位可达、顺序不反转，绿带与实际精确景深的误差一致", () => {
  for (const f of [20,50,75,135])
  for (const U of [Math.max(100,f+1),200,2000,10000])
  for (const N of [.5,1.8,8,16])
  for (const C of [.005,.03,.1,1,20,60])
  for (const key of keys) {
    const s = {f,N,U,C};
    const axis = parameterScale(key,s);
    assert.equal(axis.valueAt(0), axis.min);
    assert.equal(axis.valueAt(1), axis.max);
    let last = axis.min;
    for (let i=0; i<=100; i++) {
      const p = i/100;
      const n = axis.valueAt(p);
      const v = {...s, [key]:n};
      assert.ok(n >= last && n <= axis.max);
      last = n;
      assert.ok(v.U > v.f);
      if (Math.abs(p-axis.from)<1e-10 || Math.abs(p-axis.to)<1e-10) continue;
      const m = optics(v);
      const ok = Number.isFinite(m.depth) && Math.abs(m.estimate/m.depth - 1) <= .05+1e-12;
      assert.equal(!axis.direction && p>=axis.from && p<=axis.to,ok, JSON.stringify(v));
    }
  }
});
