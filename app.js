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
      result.U = Math.max(result.U, result.f + 1);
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

function updateAlert({ extreme, reason, error }) {
  document.querySelector(".parameters").classList.toggle("extreme", extreme);
  get("alert").parentElement.hidden = !extreme;
  if (!extreme) return setAdvice(false);
  get("tips").replaceChildren(...fields.map(field => {
    const item = document.createElement("li");
    item.textContent = field.title + "　" + field.hint;
    return item;
  }));
  const cause = get("cause");
  if (reason === "no-image") {
    cause.textContent = "对焦距离 U 必须大于焦距 f，当前无法在有限距离成实像。";
  } else if (reason === "infinite") {
    cause.textContent = "对焦距离已达到或超过超焦距。远界为无穷远，有限近似值不适用。";
  } else {
    const pct = Math.abs(error) * 100;
    const amount = pct > 1e5 ? pct.toExponential(2) : pct.toFixed(2);
    const explanation = error > 0
      ? "对焦距离 U 相对焦距 f 偏短，近似值偏高"
      : "远界外移，可减小光圈值 N 或弥散圆 C。近似值偏低";
    cause.textContent = explanation + "约 " + amount + "%（容差 " + ERROR_LIMIT * 100 + "%）。";
  }
}

// 轨道覆盖输入框全宽，滑钮中心的行程两端各少 8 px。
function trackPoint(p) {
  return "calc(" + p * 100 + "% + " + (8 - 16 * p) + "px)";
}

function displayRange(axis, key, value) {
  const { min, max, direction, low, high } = axis;
  const unit = key === "N" ? "" : " mm";
  if (direction) {
    const end = direction < 0 ? min : max;
    if (value === end) return direction < 0 ? "已到下限，请调其他参数" : "已到上限，请调其他参数";
    return (direction < 0 ? "减小" : "增大") + "可改善，单独调节仍会超差";
  }
  // 区间文字向内取整，复制端点到数值框也能进入容差范围。
  let digits = key === "U" ? 0 : key === "C" ? 3 : 2;
  while (digits < 12) {
    const k = 10 ** digits;
    const a = Math.ceil(low * k) / k, b = Math.floor(high * k) / k;
    if (a < b && a >= low && b <= high && b - a >= (high - low) * .9) return a + " – " + b + unit;
    digits++;
  }
  return low + " – " + high + unit;
}

function paintTrack(slider, axis, value, extreme) {
  const at = trackPoint(axis.position(value));
  slider.style.setProperty("--fill", at);
  if (!extreme) {
    slider.style.removeProperty("--track");
    return;
  }
  const red = "#dc6662", green = "#08796f";
  const { direction, from, to } = axis;
  let stops;
  if (!direction) {
    const a = from === 0 ? "0%" : trackPoint(from);
    const b = to === 1 ? "100%" : trackPoint(to);
    stops = [red + " " + a, green + " " + a, green + " " + b, red + " " + b];
  } else if (direction < 0 && value > axis.min) {
    stops = [green + " 0%", red + " " + at];
  } else if (direction > 0 && value < axis.max) {
    stops = [red + " " + at, green + " 100%"];
  } else {
    stops = [red, red];
  }
  slider.style.setProperty("--track", "linear-gradient(to right, " + stops.join(", ") + ")");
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
  model = state.U > state.f ? calculateOptics(state) : null;
  const verdict = assessApproximation(model);
  fields.forEach(field => field.sync(verdict.extreme));
  updateAlert(verdict);
  const warning = get("warning");
  warning.hidden = !!model;
  warning.textContent = model ? "" : state.U === state.f
    ? "物体在前焦面上，出射光平行。请把对焦距离调到焦距以上。"
    : "对焦距离小于焦距，传感器无法对焦成实像。请增大对焦距离或减小焦距。";
  for (const id of ["depth","estimate","near","far","H"]) {
    get(id).innerHTML = measurement(model?.[id], true);
  }
  get("diagram").setAttribute("aria-label", model
    ? `薄透镜光路。对焦距离 ${state.U} mm，像距 ${measurement(model.V)}，景深 ${measurement(model.depth)}，像方焦深 ${measurement(model.imageRight - model.imageLeft)}。`
    : warning.textContent);
  draw();
}

for (const field of fields) {
  const {key, title} = field;
  const row = document.createElement("div");
  row.className = "param";
  const fNumber = key === "N";
  const unit = fNumber ? "f/" : "mm";
  let axis;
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
    axis = parameterScale(key, state);
    input.min = axis.min;
    input.max = axis.max;
    input.title = axis.min + " – " + axis.max + (fNumber ? "" : " mm");
    slider.value = axis.position(n) * slider.max;
    paintTrack(slider, axis, n, extreme);
    field.hint = displayRange(axis, key, n);
    slider.title = (axis.direction ? "" : "误差在 5% 以内的范围为 ") + field.hint;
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
    change(axis.valueAt(slider.valueAsNumber / slider.max));
  });
  slider.addEventListener("keydown", event => {
    const sign = { ArrowLeft:-1, ArrowDown:-1, ArrowRight:1, ArrowUp:1 }[event.key];
    if (!sign) return;
    event.preventDefault();
    const n = state[key] + sign * field.step * (event.shiftKey ? 10 : 1);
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
      field.sync(assessApproximation(model).extreme);
      get("feedback").textContent = `${title}超出范围（${input.title}），已恢复原值。`;
      return;
    }
    change(value);
  });
  input.addEventListener("keydown", event => {
    if (event.key === "Escape") field.sync(assessApproximation(model).extreme);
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
