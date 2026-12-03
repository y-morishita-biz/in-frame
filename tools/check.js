#!/usr/bin/env node
// 形の検査。全サイズ × ベッド(180, 220, 256, 300)で build し、badEdges と warnings と生成時間を見る。
//   node tools/check.js <style|all> [--fw 20,26,34] [--quick]
// 終了コード 0 は全件合格。A4 などベッドに載らない組み合わせの「載りません」は、main でも出るものだけ許す
// (--baseline で今の結果を tools/out/baseline-<style>.json に保存し、以後はそれと比べる)。
const path = require('path'), fs = require('fs');
const FC = require(path.resolve(__dirname, '..', 'frame-core.js'));
const args = process.argv.slice(2);
const opt = {}; const pos = [];
for (let i = 0; i < args.length; i++) { if (args[i] === '--quick' || args[i] === '--baseline') opt[args[i].slice(2)] = true; else if (args[i].startsWith('--')) opt[args[i].slice(2)] = args[++i]; else pos.push(args[i]); }
const styles = !pos[0] || pos[0] === 'all' ? Object.keys(FC.STYLES) : [pos[0]];
const fws = (opt.fw || '26').split(',').map(Number);
const beds = opt.quick ? [256] : [180, 220, 256, 300];
const sizes = opt.quick ? FC.SIZES.filter((s) => ['L', 'instaxMini', 'A4'].includes(s.key)) : FC.SIZES;
const outDir = path.resolve(__dirname, 'out'); fs.mkdirSync(outDir, { recursive: true });
let fail = 0;
for (const style of styles) {
  const basePath = path.join(outDir, `baseline-${style}.json`);
  const base = !opt.baseline && fs.existsSync(basePath) ? JSON.parse(fs.readFileSync(basePath, 'utf8')) : null;
  const rec = {};
  let worst = 0, n = 0, bad = 0, lTime = 0;
  for (const fw of fws) for (const sz of sizes) for (const bed of beds) {
    const id = `${sz.key}/bed${bed}/fw${fw}`;
    const t0 = process.hrtime.bigint();
    let r;
    try { r = FC.build({ style, photoW: sz.w, photoH: sz.h, frameW: fw, bedW: bed, bedH: bed }); }
    catch (e) { console.log(`  ERROR ${style} ${id}: ${e.message}`); fail++; continue; }
    const ms = Number(process.hrtime.bigint() - t0) / 1e6;
    n++; worst = Math.max(worst, ms);
    if (sz.key === 'L' && bed === 256 && fw === 26) lTime = ms;
    let be = 0;
    for (const part of r.parts) be += FC.checkManifold(part.mesh).badEdges;
    let zMax = -Infinity;
    for (const part of r.parts) if (part.kind === 'front') zMax = Math.max(zMax, FC.bbox(part.mesh).hi[2]);
    rec[id] = { warnings: r.warnings, split: r.split, zMax };
    const known = base && base[id] ? base[id].warnings : [];
    const newWarn = r.warnings.filter((w) => !known.some((k) => k.replace(/\d+/g, '#') === w.replace(/\d+/g, '#')));
    // relief を超える高さは NG。ただし baseline の時点で超えていた様式(ぷっくり)は、それより高くなったときだけ
    const over = !opt.baseline && zMax > Math.max(r.p.relief, base && base[id] && base[id].zMax || 0) + 0.01;
    if (be || newWarn.length || over) {
      bad++; fail++;
      console.log(`  NG ${style} ${id}: badEdges=${be}${over ? ` zMax=${zMax.toFixed(2)}>relief ${r.p.relief}` : ''} ${newWarn.join(' / ')}`);
    }
  }
  if (opt.baseline) fs.writeFileSync(basePath, JSON.stringify(rec));
  console.log(`${style}: ${n} 件, NG ${bad}, L判 ${lTime.toFixed(0)} ms, 最長 ${worst.toFixed(0)} ms${base ? ' (baseline と比較)' : ''}`);
}
process.exit(fail ? 1 : 0);
