"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const optics = require("../optics.js");
const { drawDiagram, rulerTicks } = require("../diagram.js");

test("主刻度为整数，每隔五个小格显示一次，像素密度随视口自适应", () => {
  for (const scale of [.0001,.004,.5,1,2.2,7,13]) {
    const ticks = rulerTicks(scale, 600, false);
    assert.ok(ticks.length > 20 && ticks.length < 90);
    ticks.forEach(({major,distance}, i) => {
      assert.equal(major,(i+1)%5===0);
      if (major) assert.ok(Number.isInteger(distance));
      assert.ok(Math.abs(distance - (i+1)*ticks[0].distance) < 1e-7);
    });
  }
});

test("两侧标尺分别匹配光路缩放，透镜归零，物方为正、像方为负", () => {
  const params = [
    {f:75,N:.5,U:200,C:20}, {f:50,N:1.8,U:2000,C:.03},
    {f:250,N:4,U:251,C:2}, {f:20,N:.25,U:100000,C:1}
  ];
  for (const width of [296, 760, 1178]) for (const p of params) {
    const model = optics(p);
    const svg = {clientWidth:width, clientHeight:300}, ruler = {};
    drawDiagram(svg,ruler,model,true,false);
    const zero = Number(ruler.innerHTML.match(/<text x="([^"]+)"[^>]*>0<\/text>/)[1]);
    assert.equal(zero,width * .62);
    const markers = [...ruler.innerHTML.matchAll(/M([\d.]+) 9l-4/g)].map(m=>Number(m[1]));
    assert.equal(markers.length,2);
    const labels = [...ruler.innerHTML.matchAll(/<text x="([\d.]+)"[^>]*>([+−])(\d+)<\/text>/g)];
    for (const sign of ["+","−"]) assert.ok(labels.some(m=>m[2]===sign));
    for (const [,x,sign,n] of labels) {
      const left = sign === "+";
      const factor = left ? (markers[0]-zero)/p.U : (markers[1]-zero)/model.V;
      assert.equal(Number(x)<zero,left);
      assert.ok(Math.abs(zero + factor*Number(n) - Number(x)) < 1e-6);
    }
    assert.equal((svg.innerHTML.match(/stroke-opacity="0.6"/g)||[]).length,8);
  }
});
