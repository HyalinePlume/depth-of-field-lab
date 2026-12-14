"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const optics = require("../optics");
const { parameterScale, limits } = optics;

const demo = { f:75, N:.5, U:200, C:20 };

test("各轴的调节范围固定，课件默认设置下全程可用", () => {
  for (const [key, [min, max]] of Object.entries(limits)) {
    const axis = parameterScale(key, demo);
    assert.equal(axis.boundary, null);
    assert.equal(axis.valueAt(0), min);
    assert.equal(axis.valueAt(1), max);
    assert.equal(axis.position(min), 0);
    assert.equal(axis.position(max), 1);
    assert.ok(Math.abs(axis.position(Math.sqrt(min * max)) - .5) < 1e-12);
    for (const n of [min, max]) assert.equal(optics({...demo,[key]:n}).focus, "real");
  }
});

test("焦距与物距可分别恢复成像，等号处仍无有限实像", () => {
  for (const [f,U] of [[100,100],[120,100],[135,135],[135,100],[123.456,123.45]]) {
    const state = { ...demo, f, U };
    assert.notEqual(optics(state).focus, "real");
    for (const key of ["f","U"]) {
      const axis = parameterScale(key, state);
      const cut = axis.boundary;
      assert.ok(cut !== null && cut >= 0 && cut <= 1);
      assert.equal(optics({...state,[key]:axis.valueAt(cut)}).focus, "parallel");
      assert.equal(optics({...state,[key]:axis.valueAt(cut + (key === "f" ? -1 : 1)*1e-7)}).focus, "real");
      const good = key === "f" ? axis.min : axis.max;
      assert.equal(optics({...state,[key]:good}).focus, "real");
    }
    for (const key of ["N","C"]) {
      const axis = parameterScale(key, state);
      assert.equal(axis.boundary, null);
      for (const n of [axis.min,axis.max]) {
        assert.equal(optics({...state,[key]:n}).focus, optics(state).focus);
      }
    }
  }
});

test("整条滑杆上的读数单调，舍入后仍与可成像区间一致", () => {
  for (const [f,U] of [[75,200],[100,100],[135,100],[135,135],[125.043,121.32],[111.1,112.1]]) {
    const state = { ...demo, f, U };
    for (const key of Object.keys(limits)) {
      const axis = parameterScale(key, state);
      const cut = axis.boundary;
      let last = axis.min;
      for (let i = 0; i <= 10000; i++) {
        const p = i / 10000;
        const n = axis.valueAt(p);
        assert.ok(n >= last && n <= axis.max);
        last = n;
        const real = cut === null ? (key === "f" || key === "U" || U > f)
          : key === "f" ? p < cut : p > cut;
        assert.equal(optics({...state, [key]:n}).focus === "real", real);
      }
    }
  }
});
