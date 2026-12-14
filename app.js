"use strict";

const get = id => document.getElementById(id);
const presets = {
  original: { f:75, N:0.5, U:200, C:20 },
  video:    { f:75, N:0.5, U:271, C:20 },
  hyper:    { f:50, N:0.5, U:300, C:20 },
  photo:    { f:50, N:1.8, U:2000, C:0.03 }
};
const fields = [
  { key:"f", title:"焦距", step:.1 },
  { key:"N", title:"光圈值", step:.01 },
  { key:"U", title:"对焦距离", step:1 },
  { key:"C", title:"容许弥散圆", step:.001 }
];
let state, model;
const storageKey = "depth-of-field-lab.custom.v1";
function readCustom() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (fields.every(({ key }) => Number.isFinite(saved?.[key]))) {
      // 旧版保存的参数可能超出新范围。仅调整加载时的副本，用户编辑前保留原记录。
      const result = {};
      for (const { key } of fields) {
        const [min, max] = limits[key];
        result[key] = Math.min(max, Math.max(min, saved[key]));
      }
      return result;
    }
  } catch { /* 隐私模式或缓存损坏时仍可在本页使用自定义预设。 */ }
  return { ...presets.original };
}
presets.custom = readCustom();

function saveCustom() {
  presets.custom = { ...state };
  try {
    localStorage.setItem(storageKey, JSON.stringify(presets.custom));
  } catch { /* 浏览器禁用本地存储时，保留内存副本。 */ }
}

function setAdvice(open) {
  const advice = get("advice");
  advice.hidden = !open;
  get("alert").setAttribute("aria-expanded", String(open));
  if (!open) return;
  const button = get("alert").getBoundingClientRect();
  const panel = document.querySelector(".parameters").getBoundingClientRect();
  const above = button.top - 14, below = window.innerHeight - button.bottom - 14;
  const up = above > below;
  advice.style.maxHeight = Math.max(120, above, below) + "px";
  advice.style.top = up ? "auto" : button.bottom - panel.top + 6 + "px";
  advice.style.bottom = up ? panel.bottom - button.top + 6 + "px" : "auto";
  advice.scrollTop = 0;
}
window.addEventListener("resize", () => setAdvice(false));
get("alert").addEventListener("click", () => setAdvice(get("advice").hidden));
document.addEventListener("pointerdown", e => {
  if (!e.target.closest(".alert-wrap")) setAdvice(false);
});
document.addEventListener("focusin", e => {
  if (!e.target.closest(".alert-wrap")) setAdvice(false);
});

function updateAlert(extreme) {
  document.querySelector(".parameters").classList.toggle("extreme", extreme);
  get("alert").parentElement.hidden = !extreme;
  const warning = get("warning");
  warning.hidden = !extreme;
  warning.textContent = "";
  if (!extreme) return setAdvice(false);
  warning.textContent = model.focus === "parallel"
    ? "物点在前焦面上，出射光平行。"
    : "物点在焦距以内，出射光发散，形成虚像。";
  get("cause").textContent = warning.textContent + "透镜后方没有能让传感器对焦的位置。";
  get("tips").replaceChildren(...fields.filter(field => field.axis.boundary !== null).map(field => {
    const item = document.createElement("li");
    item.textContent = field.hint;
    return item;
  }));
}

// 轨道覆盖输入框全宽，滑钮中心的行程两端各少 8 px。
function trackPoint(p) {
  return "calc(" + p * 100 + "% + " + (8 - 16 * p) + "px)";
}

function focusHint(key, axis) {
  if (axis.boundary === null) return "调节这一项不改变成像位置";
  return key === "f"
    ? "缩短焦距，使其小于 " + axis.threshold + " mm"
    : "增大对焦距离，使其大于 " + axis.threshold + " mm";
}

function paintTrack(slider, axis, key, value, extreme) {
  slider.style.setProperty("--fill", trackPoint(axis.position(value)));
  if (!extreme) {
    slider.style.removeProperty("--track");
    return;
  }
  // 光圈和弥散圆没有能改善成像位置的方向，整条标红。
  const red = "#dc6662", green = "#08796f";
  if (axis.boundary === null) {
    slider.style.setProperty("--track", red);
    return;
  }
  const cut = trackPoint(axis.boundary);
  const [left, right] = key === "f" ? [green, red] : [red, green];
  slider.style.setProperty("--track", `linear-gradient(to right, ${left} ${cut}, ${right} ${cut})`);
}

function measurement(value, rich=false) {
  if (value == null) return "—";
  if (!Number.isFinite(value)) return "∞";
  const unit = value >= 10000 ? "m" : "mm";
  const v = unit === "m" ? value / 1000 : value;
  const num = v === 0 ? "0" : v < 0.01 || v >= 10000 ? v.toExponential(2) : v.toFixed(2);
  return rich ? num + "<small>" + unit + "</small>" : num + " " + unit;
}

function draw() {
  drawDiagram(get("diagram"), get("ruler"), model, get("guides").checked, get("labels").checked);
}

function render() {
  model = calculateOptics(state);
  const extreme = model.focus !== "real";
  fields.forEach(field => field.sync(extreme));
  updateAlert(extreme);
  const infinite = model.far === Infinity;
  get("estimate-label").textContent = infinite ? "近似式代入值" : "近似景深";
  get("estimate").parentElement.title = infinite
    ? "远界已达无穷远。此处仅展示代入近似式的结果，景深为无穷大。" : "";
  for (const id of ["depth","estimate","near","far","H"]) {
    get(id).innerHTML = measurement(model?.[id], true);
  }
  get("diagram").setAttribute("aria-label", !extreme
    ? `薄透镜光路。对焦距离 ${state.U} mm，像距 ${measurement(model.V)}，景深 ${measurement(model.depth)}，像方焦深 ${measurement(model.imageRight - model.imageLeft)}。`
    : get("cause").textContent);
  draw();
}

for (const field of fields) {
  const {key, title} = field;
  const row = document.createElement("div");
  row.className = "param";
  const fNumber = key === "N";
  const unit = fNumber ? "f/" : "mm";
  row.innerHTML = `
    <label for="slider-${key}"><i>${key}</i>${title}</label>
    <input type="range" id="slider-${key}" min="0" max="10000" step="1">
    <div class="field">
      <input type="number" inputmode="decimal" aria-label="${title}数值${fNumber ? "" : "（毫米）"}" step="any">
      <span aria-hidden="true">${unit}</span>
    </div>`;
  get("controls").append(row);
  const slider = row.querySelector("input[type=range]");
  const input = row.querySelector("input[type=number]");
  if (fNumber) {
    row.querySelector(".field").classList.add("f-number");
    input.before(row.querySelector(".field span"));
  }

  field.sync = extreme => {
    const n = state[key];
    const axis = field.axis = parameterScale(key, state);
    input.min = axis.min;
    input.max = axis.max;
    input.title = axis.min + " – " + axis.max + (fNumber ? "" : " mm");
    slider.value = axis.position(n) * slider.max;
    paintTrack(slider, axis, key, n, extreme);
    field.hint = focusHint(key, axis);
    slider.title = extreme ? field.hint : input.title;
    slider.setAttribute("aria-valuetext", (fNumber ? "f/" + n : n + " 毫米") + "。" + slider.title);
    input.value = n;
    if (fNumber) input.style.width = Math.max(String(n).length, 3) + "ch";
    input.setAttribute("aria-invalid", "false");
  };
  function change(value) {
    if (state[key] === value) {
      input.value = value;
      get("feedback").textContent = "";
      return;
    }
    state[key] = value;
    get("feedback").textContent = "";
    get("preset").value = "custom";
    saveCustom();
    render();
  }
  slider.addEventListener("input", () => {
    change(field.axis.valueAt(slider.valueAsNumber / slider.max));
  });
  slider.addEventListener("keydown", event => {
    const sign = { ArrowLeft:-1, ArrowDown:-1, ArrowRight:1, ArrowUp:1 }[event.key];
    if (!sign) return;
    event.preventDefault();
    const n = state[key] + sign * field.step * (event.shiftKey ? 10 : 1);
    const axis = field.axis;
    change(Math.min(axis.max, Math.max(axis.min, Number(n.toFixed(6)))));
  });
  row.querySelector(".field").addEventListener("click", () => input.focus());
  input.addEventListener("focus", () => input.select());
  input.addEventListener("input", () => {
    if (fNumber) input.style.width = Math.max(input.value.length, 3) + "ch";
    const invalid = !Number.isFinite(input.valueAsNumber) || !input.validity.valid;
    input.setAttribute("aria-invalid", String(invalid));
    get("feedback").textContent = invalid ? `${title}的范围为 ${input.title}。` : "";
  });
  input.addEventListener("blur", () => {
    const value = input.valueAsNumber;
    if (!Number.isFinite(value) || !input.validity.valid) {
      field.sync(model.focus !== "real");
      get("feedback").textContent = `${title}超出范围（${input.title}），已恢复原值。`;
      return;
    }
    change(value);
  });
  input.addEventListener("keydown", event => {
    if (event.key === "Escape") field.sync(model.focus !== "real");
    if (event.key === "Enter" || event.key === "Escape") input.blur();
  });
}

function loadPreset(name) {
  state = { ...presets[name] };
  get("preset").value = name;
  get("feedback").textContent = "";
  render();
}

get("preset").addEventListener("change", e => loadPreset(e.target.value));
for (const id of ["guides", "labels"]) get(id).addEventListener("change", draw);

const stage = document.querySelector(".stage");
function expand(on) {
  stage.classList.toggle("expanded", on);
  const button = get("expand");
  button.setAttribute("aria-pressed", String(on));
  button.title = on ? "还原光路图" : "放大光路图";
  button.setAttribute("aria-label", button.title);
  if (on) stage.scrollIntoView({block:"start"});
  else window.scrollTo(0, 0);
}
get("expand").addEventListener("click", () => expand(!stage.classList.contains("expanded")));
get("reset").addEventListener("click", () => {
  get("guides").checked = get("labels").checked = true;
  expand(false);
  loadPreset("original");
});

const dialog = document.querySelector("dialog");
function showHelp(math) {
  get("dialog-title").textContent = math ? "景深公式" : "实验帮助";
  get("manual").hidden = math;
  get("equations").hidden = !math;
  dialog.showModal();
  dialog.scrollTop = 0;
}
get("help").addEventListener("click", () => showHelp(false));
get("math").addEventListener("click", () => showHelp(true));
get("close").addEventListener("click", () => dialog.close());
dialog.addEventListener("click", e => {
  if (e.target === dialog && !dialog.matches(":hover")) dialog.close();
});
document.addEventListener("keydown", e => {
  if (e.key === "Escape" && !get("advice").hidden) return setAdvice(false);
  if (e.key === "Escape" && !dialog.open && stage.classList.contains("expanded")) expand(false);
});
loadPreset("original");
new ResizeObserver(draw).observe(get("diagram"));
