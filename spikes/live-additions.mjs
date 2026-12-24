// Run the additions of 2026-12-23 against the real canvas. The five that write: figma_insert_icon,
// figma_fill_from_data, figma_import_texts, figma_replace_usages, figma_fix_findings; every result is read back from
// the document with figma_eval, never from the tool's own report. Then the reads: figma_export_tokens,
// figma_library_catalog, figma_search_nodes { uses }, figma_stress_test { widths }.
//
// Everything is built inside one frame named "Figxel additions probe (delete me)", rendered to
// spikes/results/live-additions.png, and deleted at the end unless KEEP=1, with the variables, the styles and the
// icons it made. Use a scratch file.
//
// Run:  BRIDGE_ALLOW_UNVERIFIED=1 node spikes/live-additions.mjs      (needs the plugin running in Figma)

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { connect } from "./mcp-client.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const KEEP = process.env.KEEP === "1";
const ONLY = process.env.ONLY?.split(",");
const J = JSON.stringify;
const work = fs.mkdtempSync(path.join(os.tmpdir(), "figxel-additions-"));
const results = [];
const mcp = await connect({ allowEval: true, env: { BRIDGE_EXPORT_DIR: work } });

const short = (v) => {
  const s = typeof v === "string" ? v : (J(v) ?? "");
  return s.length > 420 ? s.slice(0, 420) + "…" : s;
};
function record(label, ok, why = "") {
  results.push({ label, ok, why });
  console.log(`  ${ok ? "ok  " : "FAIL"}  ${label.padEnd(66)} ${ok ? short(why).slice(0, 150) : short(why)}`);
}
async function call(tool, args) {
  const r = await mcp.call(tool, args);
  return r.ok ? r.data : { __error: r.text };
}
/** Read or prepare the document itself. */
async function doc(code) {
  const r = await mcp.call("figma_eval", { code });
  if (!r.ok) throw new Error(`eval: ${r.text.slice(0, 400)}`);
  return r.data?.value;
}
/** `got` equals `want`, key by key. */
function same(label, got, want) {
  const bad = Object.keys(want).filter((k) => J(got?.[k]) !== J(want[k]));
  record(label, bad.length === 0, bad.length ? bad.map((k) => `${k}: got ${J(got?.[k])}, want ${J(want[k])}`).join("; ") : got);
}
async function part(name, run) {
  if (ONLY && !ONLY.includes(name)) return;
  console.log(`\n-- ${name}`);
  try {
    await run();
  } catch (err) {
    record(`${name}: ran to its end`, false, String(err?.message ?? err));
  }
}

const st = await mcp.call("figma_status", {});
const sess = st.data?.sessions?.find((s) => s.active) ?? st.data?.sessions?.[0];
if (!sess) {
  console.error("No Figma session: run the plugin in Figma first.");
  await mcp.close();
  process.exit(2);
}
console.log(`editor ${sess.editorType ?? "?"}, plugin build ${J(sess.build)}`);

// Helpers every eval starts with.
const H = `
  await figma.loadFontAsync({ family: "Inter", style: "Regular" }); await figma.loadFontAsync({ family: "Inter", style: "Bold" });
  const rgb = (h) => ({ r: parseInt(h.slice(1,3),16)/255, g: parseInt(h.slice(3,5),16)/255, b: parseInt(h.slice(5,7),16)/255 });
  const solid = (h) => ({ type: "SOLID", color: rgb(h) });
  const hex = (c) => "#" + [c.r,c.g,c.b].map(x => Math.round(x*255).toString(16).padStart(2,"0")).join("");
  const frame = (name, dir, parent) => { const f = figma.createFrame(); f.name = name; f.fills = []; if (dir) { f.layoutMode = dir; f.primaryAxisSizingMode = "AUTO"; f.counterAxisSizingMode = "AUTO"; } if (parent) parent.appendChild(f); return f; };
  const text = (name, chars, parent) => { const t = figma.createText(); t.name = name; t.characters = chars; if (parent) parent.appendChild(t); return t; };
  const get = (id) => figma.getNodeByIdAsync(id);
`;
const before = await doc(`return { pages: figma.root.children.map(p => p.id), page: figma.currentPage.id };`);
const root = await doc(`${H} const f = frame("Figxel additions probe (delete me)", "VERTICAL"); f.x = 40000; f.y = 24000; f.itemSpacing = 40; f.paddingTop = f.paddingBottom = f.paddingLeft = f.paddingRight = 40; f.fills = [solid("#ffffff")]; return f.id;`);
const vars = await doc(`${H}
  const c = figma.variables.createVariableCollection("Figxel probe"); const m = c.modes[0].modeId;
  const color = (n, h, scopes) => { const v = figma.variables.createVariable(n, c, "COLOR"); v.setValueForMode(m, rgb(h)); if (scopes) v.scopes = scopes; return v.id; };
  const num = (n, x) => { const v = figma.variables.createVariable(n, c, "FLOAT"); v.setValueForMode(m, x); return v.id; };
  const str = (n, x) => { const v = figma.variables.createVariable(n, c, "STRING"); v.setValueForMode(m, x); return v.id; };
  return { c: c.id, old: color("probe/brand-old", "#aa3311"), next: color("probe/brand", "#1144cc"), icon: color("probe/icon", "#0a7d55"),
    bg: color("probe/surface/bg", "#f1f2f7"), ink: color("probe/text/ink", "#1b1c22"), twinA: color("probe/border/one", "#cfd2dc"), twinB: color("probe/border/two", "#cfd2dc"),
    gap: num("probe/space/13", 13), radius: num("probe/radius/9", 9), oldGap: num("probe/space/old", 21), newGap: num("probe/space/new", 27), sOld: str("probe/copy/old", "Old copy"), sNew: str("probe/copy/new", "New copy") };`);
const styles = await doc(`${H}
  const t = figma.createTextStyle(); t.name = "Probe/Body"; t.fontName = { family: "Inter", style: "Regular" }; t.fontSize = 17; t.lineHeight = { unit: "PIXELS", value: 25 };
  const a = figma.createTextStyle(); a.name = "Probe/Old"; a.fontName = { family: "Inter", style: "Regular" }; a.fontSize = 15;
  const b = figma.createTextStyle(); b.name = "Probe/New"; b.fontName = { family: "Inter", style: "Bold" }; b.fontSize = 19;
  const p = figma.createPaintStyle(); p.name = "Probe/Built on old"; p.paints = [figma.variables.setBoundVariableForPaint(solid("#000000"), "color", await figma.variables.getVariableByIdAsync(${J(vars.old)}))];
  return { body: t.id, oldText: a.id, newText: b.id, built: p.id };`);
const iconsBefore = await doc(`return figma.root.getPluginData("figxel.icons");`);

await part("icon", async () => {
  const row = await doc(`${H} const f = frame("Icons row", "HORIZONTAL", await get(${J(root)})); f.itemSpacing = 12; text("After", "after", f); return f.id;`);
  const a = await call("figma_insert_icon", { name: "bell", parentId: row, colorVariable: "probe/icon" });
  record("insert bell, 24/outline, colour from a variable", !a.__error, a.__error ?? a);
  if (a.__error) return;
  const look = (id) => doc(`${H} const n = await get(${J(id)}); const main = await n.getMainComponentAsync(); let pg = main; while (pg.type !== "PAGE") pg = pg.parent;
    const v = n.findAll(x => "vectorPaths" in x); const paint = v.flatMap(x => [...(x.strokes === figma.mixed ? [] : x.strokes), ...(x.fills === figma.mixed ? [] : x.fills)]).filter(p => p.visible !== false);
    return { type: n.type, w: n.width, h: n.height, box: n.fills.filter(p => p.visible !== false).length, main: main.name, mainId: main.id, holder: main.parent.name, page: pg.name, vectors: v.length, colors: [...new Set(paint.map(p => hex(p.color)))], bound: [...new Set(paint.map(p => p.boundVariables && p.boundVariables.color ? p.boundVariables.color.id : null))], at: n.parent.children.indexOf(n) };`);
  const la = await look(a.id);
  same("it is an instance of a component kept in the Heroicons frame", la, { type: "INSTANCE", w: 24, h: 24, box: 0, main: "Heroicons / 24 outline / bell", holder: "Heroicons", at: 1 });
  same("its drawing follows the variable, with no box behind", la, { colors: ["#0a7d55"], bound: [vars.icon] });
  const b = await call("figma_insert_icon", { name: "bell", parentId: row, color: "#d02030", index: 0 });
  record("the same icon again reuses the component", !b.__error && b.componentId === a.componentId && !b.created, b.__error ?? b);
  same("placed first, in its own colour", await look(b.id), { at: 0, colors: ["#d02030"], bound: [null] });
  same("the first one kept its colour", await look(a.id), { colors: ["#0a7d55"] });
  const c = await call("figma_insert_icon", { name: "star", set: "20/solid", parentId: row });
  same("another set and size: star, 20/solid", c.__error ? { error: c.__error } : await look(c.id), { type: "INSTANCE", w: 20, h: 20, main: "Heroicons / 20 solid / star" });
  await doc(`(await figma.getNodeByIdAsync(${J(c.componentId)})).remove(); return 1;`);
  const d = await call("figma_insert_icon", { name: "star", set: "20/solid", parentId: row });
  record("a component a person deleted is drawn anew", !d.__error && d.componentId !== c.componentId, d.__error ?? d);
  await doc(`(await figma.getNodeByIdAsync(${J(d.componentId)})).parent.remove(); return 1;`);
  const e = await call("figma_insert_icon", { name: "star", set: "20/solid", parentId: row });
  same("with the whole Heroicons frame deleted, a new one is made", e.__error ? { error: e.__error } : { ...(await look(e.id)), fresh: e.componentId !== d.componentId }, { main: "Heroicons / 20 solid / star", holder: "Heroicons", page: "Icons", fresh: true });
  const state = () => doc(`const r = await figma.getNodeByIdAsync(${J(row)}); const m = await figma.getNodeByIdAsync(${J(e.componentId)}); return { row: r.children.map(c => c.id), kept: m.parent.children.map(c => c.name), noted: figma.root.getPluginData("figxel.icons") };`);
  const had = await state();
  const g = await call("figma_insert_icon", { name: "heart", parentId: row });
  const undo = await call("figma_undo_step", { confirm: true });
  same("one undo step takes the icon, its component and its note back", { t: await state(), err: g.__error ?? undo.__error }, { t: had });
  const h = await call("figma_insert_icon", { name: "heart", parentId: row });
  same("and it can be placed again", h.__error ? { error: h.__error } : await look(h.id), { main: "Heroicons / 24 outline / heart", holder: "Heroicons", page: "Icons" });
  const clash = await call("figma_insert_icon", { name: "bell", color: "#000000", colorVariable: "probe/icon", parentId: row });
  record("colour given twice is refused", /not both/.test(clash.__error ?? ""), clash.__error ?? clash);
  const none = await call("figma_insert_icon", { name: "bel", parentId: row });
  record("an unknown name is refused", !!none.__error, none.__error ?? none);
});

await part("fill", async () => {
  const list = await doc(`${H} const l = frame("Products", "VERTICAL", await get(${J(root)})); l.itemSpacing = 8; const c = frame("Card", "HORIZONTAL", l); c.itemSpacing = 10;
    const t = text("Title", "Product name", c); t.fontName = { family: "Inter", style: "Bold" }; text("Unit price", "$0", c); text("Stock", "{{stock}} left in {{city}}", c); const b = frame("New", null, c); b.resize(20, 10); b.fills = [solid("#dd2222")]; return { list: l.id, card: c.id };`);
  fs.writeFileSync(path.join(work, "products.csv"), 'title,unit_price,stock,city,new\nClay cup,$24,3,Bandung,true\n"Bowl, large",$38,0,Solo,false\nPlate,$19,12,Bali,true\n');
  const a = await call("figma_fill_from_data", { nodeId: list.card, path: "products.csv" });
  record("three rows from a CSV", !a.__error && a.rows === 3 && a.added === 2, a.__error ?? a);
  const read = (id) => doc(`const l = await figma.getNodeByIdAsync(${J(id)}); return l.children.map(c => c.children.map(x => x.type === "TEXT" ? x.characters : x.visible));`);
  const want = [["Clay cup", "$24", "3 left in Bandung", true], ["Bowl, large", "$38", "0 left in Solo", false], ["Plate", "$19", "12 left in Bali", true]];
  same("each card holds its row", { cards: await read(list.list) }, { cards: want });
  same("the title kept its font", await doc(`const l = await figma.getNodeByIdAsync(${J(list.list)}); return { fonts: l.children.map(c => c.children[0].fontName.style) };`), { fonts: ["Bold", "Bold", "Bold"] });
  const again = await call("figma_fill_from_data", { nodeId: list.card, data: J([{ title: "Jug", unit_price: "$50" }, { title: "Vase", unit_price: "$61" }]) });
  record("new data updates the cards and names the one left over", !again.__error && again.added === 0 && again.extra?.length === 1, again.__error ?? again);
  same("updated in place", { t: (await read(list.list)).map((c) => c.slice(0, 2)) }, { t: [["Jug", "$50"], ["Vase", "$61"], ["Plate", "$19"]] });

  const comp = await doc(`${H} const holder = frame("Rows", "VERTICAL", await get(${J(root)})); holder.itemSpacing = 6;
    const make = (tone, h) => { const c = figma.createComponent(); c.name = "Tone=" + tone; c.layoutMode = "HORIZONTAL"; c.itemSpacing = 6; c.primaryAxisSizingMode = "AUTO"; c.counterAxisSizingMode = "AUTO"; c.fills = [solid(h)]; text("Label", "Label", c); const d = frame("Dot", null, c); d.resize(8, 8); d.fills = [solid("#000000")]; return c; };
    const parts = [make("Calm", "#ddeeff"), make("Loud", "#ffddcc")]; for (const p of parts) holder.appendChild(p); const set = figma.combineAsVariants(parts, holder); set.name = "Row"; set.layoutMode = "VERTICAL";
    const kl = set.addComponentProperty("Label", "TEXT", "Label"); const kd = set.addComponentProperty("Has dot", "BOOLEAN", true);
    for (const v of set.children) { v.children[0].componentPropertyReferences = { characters: kl }; v.children[1].componentPropertyReferences = { visible: kd }; }
    const list = frame("Row list", "VERTICAL", holder); const i = set.defaultVariant.createInstance(); list.appendChild(i); return { set: set.id, list: list.id, inst: i.id };`);
  const b = await call("figma_fill_from_data", { nodeId: comp.inst, data: J([{ label: "One", has_dot: true, tone: "Calm" }, { label: "Two", has_dot: false, tone: "Loud" }, { label: "Three", has_dot: "yes", tone: "Loud" }]) });
  record("an instance filled through its properties", !b.__error && b.rows === 3 && b.items.every((i) => i.ok), b.__error ?? b);
  same("text, boolean and variant properties all hold", await doc(`const l = await figma.getNodeByIdAsync(${J(comp.list)}); return { rows: l.children.map(i => { const p = i.componentProperties; const v = (n) => p[Object.keys(p).find(k => k.split("#")[0] === n)].value; return [i.type, v("Label"), v("Has dot"), v("Tone"), i.children[0].characters, i.children[1] ? i.children[1].visible : null]; }) };`),
    { rows: [["INSTANCE", "One", true, "Calm", "One", true], ["INSTANCE", "Two", false, "Loud", "Two", false], ["INSTANCE", "Three", true, "Loud", "Three", true]] });

  const free = await doc(`${H} const f = frame("Free", null, await get(${J(root)})); f.resize(300, 200); const c = frame("Tile", null, f); c.resize(40, 30); c.x = 5; c.y = 7; text("Name", "n", c); return { f: f.id, c: c.id };`);
  const e = await call("figma_fill_from_data", { nodeId: free.c, data: J([{ name: "a" }, { name: "b" }, { name: "c" }]), gap: 10 });
  same("without auto-layout the copies step down by the gap", e.__error ? { error: e.__error } : await doc(`const f = await figma.getNodeByIdAsync(${J(free.f)}); return { at: f.children.map(c => [c.x, c.y, c.children[0].characters]) };`), { at: [[5, 7, "a"], [5, 47, "b"], [5, 87, "c"]] });
  const undo = await call("figma_undo_step", { confirm: true });
  same("one undo step takes the copies and the texts back", { ...(await doc(`const f = await figma.getNodeByIdAsync(${J(free.f)}); return { t: f.children.map(c => [c.id, c.children[0].characters]) };`)), err: undo.__error }, { t: [[free.c, "n"]] });
  const main = await call("figma_fill_from_data", { nodeId: comp.set, data: J([{ label: "x" }]) });
  record("a main component is refused", /COMPONENT/.test(main.__error ?? ""), main.__error ?? main);
});

await part("texts", async () => {
  const s = await doc(`${H} const f = frame("Copy", "VERTICAL", await get(${J(root)})); f.itemSpacing = 6; const a = text("Heading", "Good morning", f); const b = text("Body", "Pay now and save", f); b.setRangeFontName(0, 3, { family: "Inter", style: "Bold" }); const c = text("Note", "Changed later", f); const d = text("Skip", "Not translated", f);
    const comp = figma.createComponent(); comp.name = "Chip"; comp.layoutMode = "HORIZONTAL"; const ct = text("Chip text", "Save", comp); f.appendChild(comp); const i = comp.createInstance(); f.appendChild(i); return { f: f.id, a: a.id, b: b.id, c: c.id, d: d.id, comp: ct.id, inst: i.children[0].id };`);
  const out = await call("figma_scan_text_nodes", { nodeId: s.f, saveTo: "copy.csv" });
  const file = path.join(work, "copy.csv");
  record("every text goes to a CSV", !out.__error && fs.existsSync(file) && out.texts === 6, out.__error ?? out);
  if (out.__error) return;
  // The translator's work: a column beside the text, one row left blank.
  const lines = fs.readFileSync(file, "utf8").replace(/^\uFEFF/, "").trim().split(/\r?\n/);
  const say = { "Good morning": "Selamat pagi", "Pay now and save": '"Bayar sekarang, lalu simpan"', "Changed later": "Diubah nanti", "Not translated": "", Save: "Simpan" };
  fs.writeFileSync(file, "\uFEFF" + lines.map((l, i) => (i === 0 ? `${l},id_ID` : `${l},${say[l.split(",").pop()] ?? "?"}`)).join("\r\n"));
  await doc(`${H} (await get(${J(s.c)})).characters = "Edited in Figma"; return 1;`);
  const read = () => doc(`const o = {}; for (const [k, id] of Object.entries(${J(s)})) { const n = await figma.getNodeByIdAsync(id); if (n && n.type === "TEXT") o[k] = n.characters; } return o;`);
  const first = await read();
  const dry = await call("figma_import_texts", { path: "copy.csv", column: "id_ID", dryRun: true });
  same("a dry run changes nothing", { t: await read(), n: dry.changed, err: dry.__error }, { t: first, n: 4 });
  const copy = await doc(`const f = await figma.getNodeByIdAsync(${J(s.f)}); const c = f.clone(); c.name = "Copy id_ID"; f.parent.appendChild(c); return c.id;`);
  const twin = await call("figma_import_texts", { path: "copy.csv", column: "id_ID", fromId: s.f, intoId: copy });
  record("into a copy of the frame", !twin.__error && twin.changed >= 3, twin.__error ?? twin);
  same("the copy is translated", await doc(`const c = await figma.getNodeByIdAsync(${J(copy)}); return { t: c.children.slice(0, 4).map(x => x.characters), chip: c.children[5].children[0].characters };`), { t: ["Selamat pagi", "Bayar sekarang, lalu simpan", "Edited in Figma", "Not translated"], chip: "Simpan" });
  same("the original is untouched", { t: await read() }, { t: first });
  const real = await call("figma_import_texts", { path: "copy.csv", column: "id_ID" });
  record("import: changed, one conflict, one blank", !real.__error && real.conflicts?.length === 1 && real.blank === 1 && !real.failed, real.__error ?? real);
  same("the layers hold the new texts, the edited one its edit", await read(), { a: "Selamat pagi", b: "Bayar sekarang, lalu simpan", c: "Edited in Figma", d: "Not translated", comp: "Simpan", inst: "Simpan" });
  record("a text of two styles is reported as flattened", (real.items ?? []).some((i) => i.id === s.b && i.flattened), real.flattenedNote ?? real);
  const force = await call("figma_import_texts", { path: "copy.csv", column: "id_ID", overwrite: true });
  same("overwrite settles the conflict", { c: (await read()).c, err: force.__error }, { c: "Diubah nanti" });
  const undo = await call("figma_undo_step", { confirm: true });
  same("one undo step takes it back", { c: (await read()).c, err: undo.__error }, { c: "Edited in Figma" });
});

await part("replace", async () => {
  const s = await doc(`${H} const V = (id) => figma.variables.getVariableByIdAsync(id); const old = await V(${J(vars.old)}), gap = await V(${J(vars.oldGap)}), so = await V(${J(vars.sOld)}); const P = (h) => figma.variables.setBoundVariableForPaint(solid(h), "color", old);
    const f = frame("Usages", "VERTICAL", await get(${J(root)})); f.setBoundVariable("itemSpacing", gap);
    const box = frame("Box", null, f); box.resize(80, 20); box.fills = [solid("#eeeeee"), P("#000000")]; box.strokes = [P("#000000")];
    const g = frame("Gradient", null, f); g.resize(80, 20); g.fills = [{ type: "GRADIENT_LINEAR", gradientTransform: [[1,0,0],[0,1,0]], gradientStops: [{ position: 0, color: { r:1,g:1,b:1,a:1 } }, { position: 1, color: { r:0,g:0,b:0,a:1 }, boundVariables: { color: { type: "VARIABLE_ALIAS", id: old.id } } }] }];
    const sh = frame("Shadow", null, f); sh.resize(80, 20); sh.fills = [solid("#ffffff")]; sh.effects = [figma.variables.setBoundVariableForEffect({ type: "DROP_SHADOW", color: { r:0,g:0,b:0,a:1 }, offset: { x: 0, y: 2 }, radius: 4, spread: 0, visible: true, blendMode: "NORMAL" }, "color", old)];
    const t = text("Run", "Plain and brand", f); t.setRangeFills(10, 15, [P("#000000")]);
    const w = text("Whole", "x", f); w.setBoundVariable("characters", so);
    const comp = figma.createComponent(); comp.name = "Swatch"; comp.resize(30, 20); comp.fills = [P("#000000")]; f.appendChild(comp); const i1 = comp.createInstance(); f.appendChild(i1); const i2 = comp.createInstance(); i2.fills = [solid("#00ff00")]; f.appendChild(i2);
    const c = await figma.variables.getVariableCollectionByIdAsync(${J(vars.c)}); const al = figma.variables.createVariable("probe/alias", c, "COLOR"); al.setValueForMode(c.modes[0].modeId, figma.variables.createVariableAlias(old));
    return { f: f.id, box: box.id, g: g.id, sh: sh.id, t: t.id, w: w.id, comp: comp.id, i1: i1.id, i2: i2.id, al: al.id };`);
  const read = () => doc(`${H} const s = ${J(s)}; const id = (p) => (p && p.boundVariables && p.boundVariables.color ? p.boundVariables.color.id : null); const n = {}; for (const k of ["f","box","g","sh","t","w","comp","i1","i2"]) n[k] = await get(s[k]); const al = await figma.variables.getVariableByIdAsync(s.al); const ps = await figma.getStyleByIdAsync(${J(styles.built)});
    const e = n.sh.effects[0]; const stop = n.g.fills[0].gradientStops[1]; return { fills: n.box.fills.map(id), stroke: id(n.box.strokes[0]), stop: id(stop), shadow: id(e), shadowShape: [e.radius, e.offset.y], run: n.t.getStyledTextSegments(["fills"]).map(x => [x.characters, id(x.fills[0])]), comp: id(n.comp.fills[0]), i1: id(n.i1.fills[0]), i2: [id(n.i2.fills[0]), hex(n.i2.fills[0].color)], own: n.i1.overrides.length, alias: Object.values(al.valuesByMode)[0].id, style: id(ps.paints[0]), gap: n.f.boundVariables.itemSpacing ? n.f.boundVariables.itemSpacing.id : null, spacing: n.f.itemSpacing, chars: [n.w.characters, n.w.boundVariables.characters ? [].concat(n.w.boundVariables.characters)[0].id : null], shown: hex(n.box.fills[1].color) };`);
  const was = await read();
  const O = vars.old, N = vars.next;
  same("set up: the old token is bound everywhere", was, { fills: [null, O], stroke: O, stop: O, shadow: O, run: [["Plain and ", null], ["brand", O]], comp: O, i1: O, alias: O, style: O });
  const dry = await call("figma_replace_usages", { from: "probe/brand-old", to: "probe/brand", nodeId: s.f, tokens: true, dryRun: true });
  same("a dry run changes nothing", { t: await read(), err: dry.__error }, { t: was });
  const r = await call("figma_replace_usages", { from: "probe/brand-old", to: "probe/brand", nodeId: s.f, tokens: true });
  record("replace a colour variable in a subtree, tokens too", !r.__error && r.items.every((i) => i.ok) && !r.stillUsing, r.__error ?? r);
  const now = await read();
  same("fill, stroke, gradient stop, shadow", now, { fills: [null, N], stroke: N, stop: N, shadow: N, shadowShape: [4, 2], shown: "#1144cc" });
  same("only the run of text that had it", now, { run: [["Plain and ", null], ["brand", N]] });
  same("the instance follows its component, without an override of its own", now, { comp: N, i1: N, own: was.own, i2: [null, "#00ff00"] });
  same("the alias and the paint style built on it", now, { alias: N, style: N });
  const undo = await call("figma_undo_step", { confirm: true });
  same("one undo step takes it all back", { t: await read(), err: undo.__error }, { t: was });
  await call("figma_replace_usages", { from: "probe/brand-old", to: "probe/brand", nodeId: s.f, tokens: true });
  same("and it can be done again", { stroke: (await read()).stroke }, { stroke: N });
  const g = await call("figma_replace_usages", { from: "probe/space/old", to: "probe/space/new", nodeId: s.f });
  same("a number: the gap", { ...(await read()), err: g.__error }, { gap: vars.newGap, spacing: 27 });
  const c = await call("figma_replace_usages", { from: "probe/copy/old", to: "probe/copy/new", nodeId: s.f });
  same("a string: the text it shows", { ...(await read()), err: c.__error }, { chars: ["New copy", vars.sNew] });
  const bad = await call("figma_replace_usages", { from: "probe/brand", to: "probe/space/new", nodeId: s.f });
  record("a colour cannot be replaced by a number", /cannot stand in/.test(bad.__error ?? ""), bad.__error ?? bad);

  const far = await doc(`${H} const other = figma.createPage(); other.name = "Figxel additions probe page (delete me)"; const V = await figma.variables.getVariableByIdAsync(${J(vars.next)}); const b = frame("Far box"); b.fills = [figma.variables.setBoundVariableForPaint(solid("#000000"), "color", V)]; other.appendChild(b); return { page: other.id, b: b.id };`);
  try {
    const d = await call("figma_replace_usages", { from: "probe/brand", to: "probe/icon", scope: "document" });
    const there = await doc(`${H} const b = await get(${J(far.b)}); return b.fills[0].boundVariables.color.id;`);
    const here = await read();
    same("the whole document: another page, this page, and the tokens", { there, stroke: here.stroke, alias: here.alias, style: here.style, using: d.stillUsing ?? null, err: d.__error }, { there: vars.icon, stroke: vars.icon, alias: vars.icon, style: vars.icon, using: null });
  } finally {
    await doc(`const p = await figma.getNodeByIdAsync(${J(far.page)}); if (p) p.remove(); return 1;`);
  }

  const ts = await doc(`${H} const f = await get(${J(s.f)}); const a = text("Styled", "All of it", f); await a.setTextStyleIdAsync(${J(styles.oldText)}); const b = text("Partly", "One two three", f); await b.setRangeTextStyleIdAsync(4, 7, ${J(styles.oldText)}); return { a: a.id, b: b.id };`);
  const t = await call("figma_replace_usages", { from: "Probe/Old", to: "Probe/New", nodeId: s.f });
  record("replace a text style", !t.__error && t.items.every((i) => i.ok), t.__error ?? t);
  same("the whole text, and one run of another", await doc(`${H} const a = await get(${J(ts.a)}), b = await get(${J(ts.b)}); return { a: [a.textStyleId === ${J(styles.newText)}, a.fontSize, a.fontName.style], b: b.getStyledTextSegments(["textStyleId"]).map(x => [x.characters, x.textStyleId === ${J(styles.newText)}]) };`), { a: [true, 19, "Bold"], b: [["One ", false], ["two", true], [" three", false]] });
});

await part("fix", async () => {
  const s = await doc(`${H} const f = frame("Fix me", "VERTICAL", await get(${J(root)})); f.fills = [solid("#f1f2f7")]; f.itemSpacing = 13; f.paddingTop = 13; f.cornerRadius = 9; f.strokes = [solid("#cfd2dc")]; f.counterAxisSizingMode = "FIXED"; f.resize(160, f.height);
    const t = text("Ink", "Body", f); t.fontSize = 17; t.lineHeight = { unit: "PIXELS", value: 25 }; t.fills = [solid("#1b1c22")]; const long = text("Long", "This sentence is much longer than the column it stands in", f); long.fills = [solid("#123456")];
    const comp = figma.createComponent(); comp.name = "Fixed at home"; comp.resize(20, 10); comp.fills = [solid("#f1f2f7")]; (await get(${J(root)})).appendChild(comp); const i = comp.createInstance(); f.appendChild(i); return { f: f.id, t: t.id, long: long.id, i: i.id };`);
  const read = () => doc(`${H} const s = ${J(s)}; const id = (p) => (p.boundVariables && p.boundVariables.color ? p.boundVariables.color.id : null); const f = await get(s.f), t = await get(s.t), l = await get(s.long), i = await get(s.i); const b = f.boundVariables || {}; const one = (k) => (b[k] ? b[k].id : null);
    return { bg: id(f.fills[0]), gap: one("itemSpacing"), pad: one("paddingTop"), radius: one("topLeftRadius"), stroke: id(f.strokes[0]), ink: id(t.fills[0]), style: t.textStyleId, longFill: [id(l.fills[0]), hex(l.fills[0].color)], wraps: [l.layoutSizingHorizontal, l.width <= 160, l.height > 20], inst: id(i.fills[0]), look: [hex(f.fills[0].color), f.itemSpacing, f.paddingTop, f.cornerRadius, t.fontSize] };`);
  const was = await read();
  const dry = await call("figma_fix_findings", { nodeId: s.f, dryRun: true });
  same("a dry run changes nothing", { t: await read(), err: dry.__error }, { t: was });
  const r = await call("figma_fix_findings", { nodeId: s.f });
  record("fix the frame", !r.__error && !r.failed, r.__error ?? r);
  const now = await read();
  same("colour, gap, padding and radius are bound", now, { bg: vars.bg, gap: vars.gap, pad: vars.gap, radius: vars.radius });
  same("the text has its style and its colour token", now, { ink: vars.ink, style: styles.body });
  same("the long text wraps in its column", now, { wraps: ["FILL", true, true] });
  same("a value no token has, and an instance, are left", now, { longFill: [null, "#123456"], inst: null });
  record("two tokens of one value come back undecided", (r.undecided ?? []).some((u) => /stroke #cfd2dc/i.test(u.reason) && u.options?.length === 2) && now.stroke === null, r.undecided ?? r);
  same("nothing else looks different", now, { look: was.look });
  const again = await call("figma_fix_findings", { nodeId: s.f });
  same("a second run finds nothing left to fix", { fixed: again.fixed, err: again.__error }, { fixed: 0 });
  const undo = await call("figma_undo_step", { confirm: true });
  same("one undo step takes it all back", { t: await read(), err: undo.__error }, { t: was });
});

await part("reads", async () => {
  const s = await doc(`${H} const f = frame("Reads", "VERTICAL", await get(${J(root)})); f.fills = [solid("#ffffff")]; f.layoutSizingHorizontal = "FIXED"; f.resize(300, 100); f.layoutSizingVertical = "HUG"; const t = text("Words", "A sentence that fits at three hundred but has to wrap below", f); t.layoutSizingHorizontal = "FILL"; const wide = frame("Wide", null, f); wide.resize(280, 20); const V = await figma.variables.getVariableByIdAsync(${J(vars.ink)}); wide.fills = [figma.variables.setBoundVariableForPaint(solid("#000000"), "color", V)];
    const comp = figma.createComponent(); comp.name = "Probe tile"; comp.description = "A tile of the probe"; f.appendChild(comp); const c = await figma.variables.getVariableCollectionByIdAsync(${J(vars.c)}); const al = figma.variables.createVariable("probe/link", c, "COLOR"); al.setValueForMode(c.modes[0].modeId, figma.variables.createVariableAlias(V)); return { f: f.id, wide: wide.id, comp: comp.id, key: comp.key };`);
  const text = async (args) => { const x = await mcp.call("figma_export_tokens", args); return x.ok ? x.text : `ERR ${x.text}`; };
  const css = await text({ format: "css" });
  record("tokens as CSS: a value, and an alias that stays one", /--[\w-]*text-ink: *#1b1c22/i.test(css) && /--[\w-]*link: *var\(--[\w-]*text-ink\)/i.test(css), css.slice(0, 900));
  const tw = await text({ format: "tailwind" });
  record("as a Tailwind v4 theme", /@theme/.test(tw) && /#1b1c22/i.test(tw), tw.slice(0, 400));
  const j = await call("figma_export_tokens", { saveTo: "tokens.json" });
  const tokens = j.__error ? "" : fs.readFileSync(path.join(work, "tokens.json"), "utf8");
  record("as JSON, into a file that parses", !j.__error && !!JSON.parse(tokens) && /1b1c22/i.test(tokens), j.__error ?? j);
  // A plan with one mode per collection refuses the second.
  const dark = await doc(`${H} const c = await figma.variables.getVariableCollectionByIdAsync(${J(vars.c)}); let m; try { m = c.addMode("Dark"); } catch (e) { return String(e.message); } (await figma.variables.getVariableByIdAsync(${J(vars.ink)})).setValueForMode(m, rgb("#f4f5f9")); return "";`);
  if (dark) console.log(`  --    a second mode: skipped, ${dark}`);
  else {
    const two = await text({ format: "css", modeSelector: ".{mode}" });
    record("a second mode under its own selector", /\.dark[^{]*\{[^}]*text-ink: *#f4f5f9/i.test(two), two.slice(0, 1200));
  }
  const saved = await call("figma_library_catalog", { save: true });
  record("the file saved as a library", !saved.__error && saved.components >= 1 && saved.styles >= 4, saved.__error ?? saved);
  const hit = await call("figma_library_catalog", { query: "probe tile" });
  record("a component found by name, with its key", J(hit).includes(s.key), hit.__error ?? hit);
  const uses = await call("figma_search_nodes", { uses: "probe/text/ink", nodeId: s.f, scope: "subtree" });
  record("the layers that use a variable", !uses.__error && uses.nodes?.some((n) => n.id === s.wide), uses.__error ?? uses);
  const count = () => doc(`return { n: figma.currentPage.findAll(() => true).length, w: (await figma.getNodeByIdAsync(${J(s.f)})).width };`);
  const was = await count();
  const at = await call("figma_stress_test", { nodeId: s.f, widths: [200] });
  record("at 200 px the fixed layer breaks out, and is named", !at.__error && /Wide/.test(J(at.cases ?? "")), at.__error ?? at);
  same("the copies are gone and the frame is as it was", { t: await count() }, { t: was });
});

const shot = await mcp.call("figma_export_node", { nodeId: root, format: "PNG", scale: 1 });
if (shot.images[0]) {
  fs.mkdirSync(path.join(HERE, "results"), { recursive: true });
  fs.writeFileSync(path.join(HERE, "results", "live-additions.png"), Buffer.from(shot.images[0].data, "base64"));
}
if (!KEEP) {
  const left = await doc(`const r = await figma.getNodeByIdAsync(${J(root)}); if (r) r.remove();
    const kept = figma.root.getPluginData("figxel.icons"); const was = ${J(iconsBefore ?? "")}; if (!was && kept) { const f = await figma.getNodeByIdAsync(JSON.parse(kept).frame); if (f) { const p = f.parent; f.remove(); if (p.type === "PAGE" && !${J(before.pages)}.includes(p.id) && p.children.length === 0 && p.id !== figma.currentPage.id) p.remove(); } figma.root.setPluginData("figxel.icons", ""); }
    for (const id of ${J(Object.values(styles))}) { const s = await figma.getStyleByIdAsync(id); if (s) s.remove(); } const c = await figma.variables.getVariableCollectionByIdAsync(${J(vars.c)}); if (c) c.remove();
    return { pages: figma.root.children.length, page: figma.currentPage.children.length };`);
  console.log(`\ncleaned up: ${J(left)}, pages before ${before.pages.length}`);
}
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} ok`);
fs.writeFileSync(path.join(HERE, "results", "live-additions.json"), J({ date: new Date().toISOString().slice(0, 10), os: process.platform, build: sess.build ?? null, passed: results.length - failed.length, total: results.length, results: results.map(({ label, ok, why }) => ({ label, ok, ...(ok ? {} : { why: short(why) }) })) }) + "\n");
fs.rmSync(work, { recursive: true, force: true });
await mcp.close();
process.exit(failed.length ? 1 : 0);
