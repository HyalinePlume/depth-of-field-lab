"use strict";

const get = id => document.getElementById(id);
const presets = {
  original: { f:75, N:0.5, U:200, C:20 },
  video:    { f:75, N:0.5, U:271, C:20 },
  hyper:    { f:50, N:0.5, U:300, C:20 },
  photo:    { f:50, N:1.8, U:2000, C:0.03 }
};
const fields = [
  { key:"f", title:"焦距", min:20, max:250 },
  { key:"N", title:"光圈值", min:0.25, max:32 },
  { key:"U", title:"对焦距离", min:0, max:100000, span:600 },
  { key:"C", title:"容许弥散圆", min:0, max:100 }
];
let state, model;
const storageKey = "depth-of-field-lab.custom.v1";
function readCustom() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (fields.every(({ key, min, max }) =>
      Number.isFinite(saved?.[key]) && saved[key] >= min && saved[key] <= max)) {
      return Object.fromEntries(fields.map(({ key }) => [key, saved[key]]));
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

function updateAlert() {
  const { extreme, reason, error } = assessApproximation(model);
  document.querySelector(".parameters").classList.toggle("extreme", extreme);
  get("alert").hidden = !extreme;
  if (!extreme) return;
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
  updateAlert();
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
  const {key, title, min, max} = field;
  const row = document.createElement("div");
  row.className = "param";
  const log = key === "N";
  const unit = log ? "f/" : "mm";
  row.innerHTML = `
    <label for="slider-${key}"><i>${key}</i>${title}</label>
    <input type="range" id="slider-${key}" min="${log ? -2 : min}" max="${log ? 5 : field.span ?? max}" step="${log || key === "C" ? 0.01 : 1}">
    <div class="field">
      <input type="number" inputmode="decimal" aria-label="${title}数值${log ? "" : "（毫米）"}" min="${min}" max="${max}" step="any" title="${min} – ${max}${log ? "" : " mm"}">
      <span aria-hidden="true">${unit}</span>
    </div>`;
  get("controls").append(row);
  const slider = row.querySelector("input[type=range]");
  const input = row.querySelector("input[type=number]");
  if (log) {
    row.querySelector(".field").classList.add("f-number");
    input.before(row.querySelector(".field span"));
  }

  field.sync = () => {
    const n = state[key];
    if (key === "U") slider.max = field.span;
    slider.value = log ? Math.log2(n) : n;
    const pct = (slider.valueAsNumber - slider.min) / (slider.max - slider.min) * 100;
    slider.style.setProperty("--fill", pct + "%");
    slider.setAttribute("aria-valuetext", log ? "f/" + n : n + " 毫米");
    input.value = n;
    if (log) input.style.width = Math.max(String(n).length, 3) + "ch";
    input.setAttribute("aria-invalid", "false");
  };
  function change(value) {
    if (state[key] === value) {
      field.sync();
      get("feedback").textContent = "";
      return;
    }
    state[key] = value;
    get("feedback").textContent = "";
    get("preset").value = "custom";
    saveCustom();
    field.sync();
    render();
  }
  slider.addEventListener("input", () => {
    const v = slider.valueAsNumber;
    change(log ? Number((2 ** v).toFixed(3)) : v);
  });
  row.querySelector(".field").addEventListener("click", () => input.focus());
  input.addEventListener("focus", () => input.select());
  input.addEventListener("input", () => {
    if (log) input.style.width = Math.max(input.value.length, 3) + "ch";
    const invalid = !Number.isFinite(input.valueAsNumber) || !input.validity.valid;
    input.setAttribute("aria-invalid", String(invalid));
    get("feedback").textContent = invalid ? `${title}的范围为 ${min} 至 ${max}${log ? "" : " mm"}。` : "";
  });
  input.addEventListener("blur", () => {
    const value = input.valueAsNumber;
    if (!Number.isFinite(value) || !input.validity.valid) {
      field.sync();
      get("feedback").textContent = `${title}超出范围（${min} 至 ${max}），已恢复原值。`;
      return;
    }
    if (key === "U" && value !== state.U) field.span = distanceSpan(value);
    change(value);
  });
  input.addEventListener("keydown", event => {
    if (event.key === "Escape") field.sync();
    if (event.key === "Enter" || event.key === "Escape") input.blur();
  });
}

function distanceSpan(distance) {
  return distance > 600 ? Math.min(100000, Math.ceil(distance / 500) * 1000) : 600;
}

function loadPreset(name) {
  state = { ...presets[name] };
  get("preset").value = name;
  get("feedback").textContent = "";
  fields.find(f => f.key === "U").span = name === "photo" ? 5000 : distanceSpan(state.U);
  fields.forEach(field => field.sync());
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
  if (e.key === "Escape" && !dialog.open && stage.classList.contains("expanded")) expand(false);
});
loadPreset("original");
new ResizeObserver(draw).observe(get("diagram"));
