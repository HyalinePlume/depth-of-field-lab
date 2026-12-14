"use strict";

// SVG 坐标以光轴为纵向原点。物方在左，像方在右。
function drawDiagram(svg, model, guides, labels) {
  const w = svg.clientWidth, h = svg.clientHeight;
  if (!w || !h || !model) {
    svg.replaceChildren();
    return;
  }
  const { f, A, U, V, C, objectBar, near, far, imageLeft, imageRight, depth } = model;
  const mobile = w < 600;
  const size = mobile ? 11 : 13;
  const mid = h / 2;
  const lens = w * .62;
  const height = mid - (mobile ? 36 : 40);
  const thickness = Math.min(w * .029, height * .15);
  const sy = height * 1.62 / Math.max(200, A, objectBar, C);
  const stop = A * sy / 2;
  // 尽可能共用横向标尺。物距和像距悬殊时，给较短的一侧留出可辨认的空间。
  const minObject = w * .21 / U, minImage = w * .145 / V;
  const nominal = Math.min(w / 560, w / (1.86 * U + 172));
  const scale = Math.min(Math.max(nominal, minObject, minImage), w * .535 / U, w * .29 / V);
  const sx = Math.max(scale, minObject);
  const ix = Math.max(scale, minImage);
  const unequal = Math.abs(sx - ix) > 1e-8;
  const parts = [];
  const ink = "#243d4b", sub = "#546b78", pink = "#b43252", teal = "#116e71";
  const ray = "#e86153";
  const line = (a,b,c,d,color,width=1,dash="") =>
    parts.push(`<path d="M${a} ${b} L${c} ${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-dasharray="${dash || 'none'}"/>`);
  function text(x,y,str,color=sub,font=size,weight=500) {
    parts.push(`<text x="${x}" y="${y}" fill="${color}" font-size="${font}" font-weight="${weight}">${str}</text>`);
  }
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
      for (const dir of [1,-1]) line(lens,mid,x(z),mid+dir*b*z/dist,"#de8179",1,"6 4");
    }
  }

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

  for (const { x, dist, b, z } of sides) {
    for (const dir of [-1,1]) {
      for (const t of [-1,1]) {
        const y0 = mid + dir * stop;
        const yEnd = y0 + dir * (t*b-stop) * z / dist;
        line(lens,y0,x(z),yEnd,ray,mobile ? 1.35 : 1.85);
      }
    }
  }
  for (const dir of [-1,1]) {
    const half = thickness + (mobile ? 4 : 8);
    line(lens-half,mid+dir*stop,lens+half,mid+dir*stop,"#6351b3",mobile ? 3 : 4);
  }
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
  if (labels) {
    text(mobile ? 34 : 57,21,"物方空间",sub);
    text(w-(mobile ? 34 : 57),21,"像方空间",sub);
    text(lens,21,"薄透镜",teal,size,600);
  }
  if (unequal) text(w*.34,21,mobile ? "分侧缩放" : "物像两侧横向比例不同",sub,size-1);
  svg.innerHTML = parts.join("");
}
