"use strict";

// 根据像素密度选整数主刻度，每一大格等分为五小格。
function rulerTicks(scale, extent, mobile) {
  const digits = Math.ceil(Math.log10(extent / scale + 1));
  const spacing = Math.max(mobile ? 45 : 65, digits * 7 + 21);
  const target = spacing / scale;
  const decade = 10 ** Math.floor(Math.log10(target));
  const choices = [1, 2, 2.5, 5, 10].map(x => Math.max(1, Math.round(x * decade)));
  // 零点右侧另有单位 mm，给第一个负刻度及其符号留足宽度。
  const spaced = choices.filter(step => step * scale >= 34 + 3.8 * digits);
  const step = (spaced.length ? spaced : choices).reduce((a,b) =>
    Math.abs(a-target) < Math.abs(b-target) ? a : b);
  const ticks = [];
  for (let i = 1; i * step * scale / 5 <= extent; i++) {
    const distance = i * step / 5;
    ticks.push({ distance, major: i % 5 === 0 });
  }
  return ticks;
}

function drawRuler(svg, lens, sides, mobile) {
  const parts = [];
  for (const side of sides) {
    for (const { distance, major } of rulerTicks(side.scale, side.end, mobile)) {
      const x = side.x(distance);
      parts.push(`<path d="M${x} 0v${major ? 11 : 5}" stroke="${major ? "#617e89" : "#a4b6bc"}"/>`);
      if (!major) continue;
      const label = (side.sign < 0 ? "+" : "−") + distance;
      if (side.end - side.scale * distance > label.length * 3.8 + 3) {
        parts.push(`<text x="${x}" y="27">${label}</text>`);
      }
    }
    if (side.dist != null) parts.push(`<path d="M${side.x(side.dist)} 9l-4 -9h8Z" fill="#243d4b"/>`);
  }
  parts.push(`<path d="M${lens} 0v12" stroke="#08796f" stroke-width="2"/>
    <text x="${lens}" y="27" fill="#08665e" font-weight="700">0</text>
    <text x="${lens + 8}" y="27" text-anchor="start" font-size="10">mm</text>`);
  svg.innerHTML = parts.join("");
}

// SVG 坐标以光轴为纵向原点。物方在左，像方在右。
function drawDiagram(svg, ruler, model, guides, labels) {
  const w = svg.clientWidth, h = svg.clientHeight;
  if (!w || !h || !model) {
    svg.replaceChildren();
    ruler.replaceChildren();
    return;
  }
  const { f, A, U, V, C, objectBar, near, far, imageLeft, imageRight, depth } = model;
  const mobile = w < 600;
  const size = mobile ? 11 : 13;
  const mid = h / 2;
  const lens = w * .62;
  const height = mid - (mobile ? 36 : 40);
  const thickness = Math.min(w * .029, height * .15);
  const parts = [];
  const ink = "#243d4b", sub = "#546b78", pink = "#b43252", teal = "#116e71";
  const ray = "#e34034";
  const line = (a,b,c,d,color,width=1,dash="",opacity=1) =>
    parts.push(`<path d="M${a} ${b} L${c} ${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-dasharray="${dash || 'none'}" stroke-opacity="${opacity}"/>`);
  function text(x,y,str,color=sub,font=size,weight=500) {
    parts.push(`<text x="${x}" y="${y}" fill="${color}" font-size="${font}" font-weight="${weight}">${str}</text>`);
  }
  function drawLens() {
    const top = mid-height, bottom = mid+height;
    parts.push(`<defs>
      <linearGradient id="glass">
        <stop stop-color="#7fcfd3"/><stop offset=".18" stop-color="#d5f3f4"/>
        <stop offset=".53" stop-color="#b1e3e8"/><stop offset=".87" stop-color="#88cbd3"/>
        <stop offset="1" stop-color="#5cabbc"/>
      </linearGradient>
      </defs>
      <path d="M${lens} ${top} Q${lens-thickness*2} ${mid} ${lens} ${bottom} Q${lens+thickness*2} ${mid} ${lens} ${top}Z"
        fill="url(#glass)" fill-opacity=".77" stroke="#277f8d" stroke-width="1.7"/>
      <path d="M${lens} ${top}V${bottom}" stroke="#43939d" stroke-dasharray="3 4" opacity=".7"/>`);
  }
  function drawStops(stop) {
    for (const dir of [-1,1]) {
      const half = thickness + (mobile ? 4 : 8);
      line(lens-half,mid+dir*stop,lens+half,mid+dir*stop,"#6351b3",mobile ? 3 : 4);
    }
  }
  function drawCaptions() {
    if (!labels) return;
    text(mobile ? 34 : 57,21,"物方空间",sub);
    text(w-(mobile ? 34 : 57),21,"像方空间",sub);
    text(lens,21,"薄透镜",teal,size,600);
  }

  // 没有有限实像时，追迹轴上物点发出的两条边缘光线，不画虚构的传感器。
  if (model.focus !== "real") {
    const scale = w * .29 / f;
    const object = lens - U * scale;
    const stop = height * .60 * A / Math.max(200, A);
    const z = (w - lens) / scale;
    line(0,mid,w,mid,"#788b96",1.1);
    drawLens();
    for (const dir of [-1,1]) {
      const y = dir * stop;
      line(object,mid,lens,mid+y,ray,2,"",.60);
      // 过透镜后光线的斜率为 y(1/U − 1/f)；前焦面上的物点对应零斜率。
      line(lens,mid+y,w,mid+y*(1+z*(1/U-1/f)),ray,2,"",.60);
      const focusX = lens + dir*f*scale;
      if (guides) line(focusX,mid-height*.65,focusX,mid+height*.65,"#748692",1,"3 4");
      parts.push(`<circle cx="${focusX}" cy="${mid}" r="2.7" fill="${ink}"/>`);
      if (labels) text(focusX,mid+18,dir < 0 ? "F" : "F′",ink,size+1);
    }
    drawStops(stop);
    parts.push(`<circle cx="${object}" cy="${mid}" r="4" fill="${teal}"/>`);
    if (labels) text(object,mid-22,"物点",ink,size,600);
    drawCaptions();
    svg.innerHTML = parts.join("");
    drawRuler(ruler, lens, [
      { sign:-1, scale, end:lens, dist:U, x:d => lens - d*scale },
      { sign:1, scale, end:w-lens, x:d => lens + d*scale }
    ], mobile);
    return;
  }

  const sy = height * 1.62 / Math.max(200, A, objectBar, C);
  const stop = A * sy / 2;
  // 尽可能共用横向标尺。物距和像距悬殊时，给较短的一侧留出可辨认的空间。
  const minObject = w * .21 / U, minImage = w * .145 / V;
  const nominal = Math.min(w / 560, w / (1.86 * U + 172));
  const scale = Math.min(Math.max(nominal, minObject, minImage), w * .535 / U, w * .29 / V);
  const sx = Math.max(scale, minObject);
  const ix = Math.max(scale, minImage);
  const unequal = Math.abs(sx - ix) > 1e-8;
  const sides = [
    { sign:-1, scale:sx, end:lens, dist:U, bar:objectBar, start:near, limit:far,
      title:"对焦平面", region:"景深", span:depth, focus:"F" },
    { sign:1, scale:ix, end:w-lens, dist:V, bar:C, start:imageLeft, limit:imageRight,
      title:"传感器", region:"焦深", span:imageRight-imageLeft, focus:"F′" }
  ];

  // 每一侧用同一组顶点生成边界光线、菱形和标注，开放区域在可视边界处裁剪。
  for (const s of sides) {
    const x = distance => lens + s.sign * s.scale * distance;
    const z = s.end / s.scale;
    const b = s.bar * sy / 2;
    const edge = Math.min(z, s.limit);
    const e = edge === s.limit ? 0 : Math.max(0, stop + (b - stop) * edge / s.dist);
    const points = [[x(s.start),mid],[x(s.dist),mid-b],[x(edge),mid-e],
                    [x(edge),mid+e],[x(s.dist),mid+b]];
    parts.push(`<polygon points="${points.join(" ")}" fill="#ffa7b4" fill-opacity=".66"/>`);
    s.x = x;
    s.b = b;
    s.z = z;
  }

  line(0,mid,w,mid,"#788b96",1.1);
  if (guides) {
    for (const { x, dist, b, z } of sides) {
      for (const dir of [1,-1]) line(lens,mid,x(z),mid+dir*b*z/dist,ray,1,"6 4",.45);
    }
  }

  drawLens();

  for (const { x, dist, b, z } of sides) {
    for (const dir of [-1,1]) {
      for (const t of [-1,1]) {
        const y0 = mid + dir * stop;
        const yEnd = y0 + dir * (t*b-stop) * z / dist;
        line(lens,y0,x(z),yEnd,ray,mobile ? 1.5 : 2,"",.60);
      }
    }
  }
  drawStops(stop);
  for (const s of sides) {
    const x = s.x(s.dist), xf = s.x(f);
    const y = mid - s.b;
    const barWidth = s.sign === 1 ? 5 : 3;
    line(x,y,x,mid+s.b,ink,barWidth);
    parts.push(`<circle cx="${xf}" cy="${mid}" r="2.7" fill="${ink}"/>`);
    if (!labels) continue;
    const labelY = h * .19;
    if (y > labelY+11) line(x,labelY+12,x,y-3,"#748692",1,"3 4");
    text(x,labelY,s.title,ink,size,600);
    if (Math.abs(xf-lens) > thickness+8 && Math.abs(xf-x)>11) {
      text(xf,mid+17,s.focus,ink,size+1);
    }
    const outside = s.limit > s.z;
    const a = s.x(s.start);
    const b = outside ? lens + s.sign*(s.end-6) : s.x(s.limit);
    const base = h - (mobile ? 36 : 44);
    line(a,mid+3,a,base,pink,.85,"3 4");
    if (!outside) line(b,mid+3,b,base,pink,.85,"3 4");
    line(a,base,b,base,pink,1.4);
    line(a,base-5,a,base+5,pink,1.4);
    if (outside) {
      for (const dy of [-4,4]) line(b,base,b-s.sign*6,base+dy,pink,1.4);
    } else {
      line(b,base-5,b,base+5,pink,1.4);
    }
    const title = s.region + " " + measurement(s.span);
    const pad = title.length * (mobile ? 3.1 : 3.7) + 8;
    const center = s.sign < 0
      ? Math.max(pad, Math.min(lens-pad, (a+b)/2))
      : Math.min(w-pad, Math.max(lens+pad, (a+b)/2));
    text(center,base+20,title,pink,size+1,600);
  }
  drawCaptions();
  if (unequal) text(w*.34,21,mobile ? "分侧缩放" : "物像两侧横向比例不同",sub,size-1);
  svg.innerHTML = parts.join("");
  drawRuler(ruler, lens, sides, mobile);
}

if (typeof module !== "undefined") module.exports = { rulerTicks, drawDiagram };
