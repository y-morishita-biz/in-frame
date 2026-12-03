// ジャストフィット額縁 — 形状エンジン
// 写真の実寸から、前枠(装飾面)・裏ぶた(写真を入れる皿・スタンド受け・壁掛け穴)・スタンドを作る。
// 装飾は伸ばさず「個数」で割り付け、留め(45°の継ぎ目)と四隅でぴったり納める。
// ブラウザでは window.FrameCore、Node では module.exports。
(function (root) {
  'use strict';

  const TAU = Math.PI * 2;
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const smooth = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
  const lerp = (a, b, t) => a + (b - a) * t;
  const frac = (x) => x - Math.floor(x);
  // 0〜1 の区間で 0→1→0 になる丸い山
  const hump = (x) => (x <= 0 || x >= 1 ? 0 : Math.sin(Math.PI * x));
  const dome = (x) => (x >= 1 ? 0 : Math.sqrt(1 - x * x));

  // 日本でよく使う紙・写真のサイズ(短辺×長辺, mm)
  // paper: 入れるものの厚みの目安(mm)。サイズを選ぶとこの値が入る。
  //   写真の印画紙は約 0.27。チェキは白い縁で約 0.4、端の液だまりが 1 近くある(個人の計測)ので 1.0。
  //   色紙は厚みの公表値が見つからず、2.0 は目安(実物で測るのがよい)。
  const SIZES = [
    { key: 'L', name: 'L判', w: 89, h: 127, paper: 0.3 },
    { key: '2L', name: '2L判', w: 127, h: 178, paper: 0.3 },
    { key: 'hagaki', name: 'ハガキ・ポストカード', w: 100, h: 148, paper: 0.25 },
    { key: 'KG', name: 'KG(はがき写真)', w: 102, h: 152, paper: 0.3 },
    { key: 'instaxMini', name: 'チェキ(mini)', w: 54, h: 86, paper: 1.0 },
    { key: 'instaxSq', name: 'チェキ(SQUARE)', w: 72, h: 86, paper: 1.0 },
    { key: 'instaxWide', name: 'チェキ(WIDE)', w: 86, h: 108, paper: 1.0, land: true }, // land: ほかのサイズから選んだときは横向きにする
    { key: 'sq', name: 'スクエア 89', w: 89, h: 89, paper: 0.3 },
    { key: 'A6', name: 'A6', w: 105, h: 148, paper: 0.25 },
    { key: 'A5', name: 'A5', w: 148, h: 210, paper: 0.25 },
    { key: 'B5', name: 'B5', w: 182, h: 257, paper: 0.25 },
    { key: 'A4', name: 'A4', w: 210, h: 297, paper: 0.25 },
    { key: 'shikishi', name: '色紙(大)', w: 242, h: 272, paper: 2.0 },
  ];

  const DEFAULTS = {
    photoW: 89, photoH: 127,     // 写真の実寸(幅×高さ)
    style: 'classic',
    frameW: 26,                  // 額の見付け幅(前から見た枠の太さ)
    relief: 11,                  // 前枠のいちばん高いところ
    overlap: 2.5,                // 写真の縁を枠が押さえる幅(この分だけ見えなくなる)
    clearance: 0.3,              // 写真と皿のすき間(片側)
    paper: 0.3,                  // 入れるもの(写真・紙)の厚み
    cover: 0.3,                  // カバー(クリアファイルなど)の厚み。皿の深さ = paper + cover
    fit: 0.05,                   // 舌と溝のすき間(片側)。きつければ増やす
    stand: true,
    hanger: true,
    res: 0.4,                    // 装飾面の細かさ(mm)
    bedW: 256, bedH: 256,        // プリンタのベッド(mm)
  };

  // 裏ぶたと溝の固定寸法
  const TRAY = { inset: 1.0, plate: 3.0, tongueW: 1.6, tongueH: 2.2, grooveExtra: 0.3, lip: 1.2 };
  const STAND = { thick: 4.0, tab: 20, tabDepth: 2.0, tilt: 15, slotFit: 0.1 };

  // ---------------------------------------------------------------------------
  // 装飾のスタイル
  // 各スタイルは、q=v/W(内側0→外側1)の断面の高さ base(q) と、
  // 帯ごとの文様 bands、四隅の飾り corner(p,q)、辺の中央の飾り center を持つ。
  // 高さは relief を 1 とした比で書く。
  // ---------------------------------------------------------------------------
  // 帯: { q0, q1, period(帯幅に対する周期), fn(s, w, ctx) → 追加の高さ(relief比) }
  //   s: 周期の中の位置 0〜1(留めの位置で s=0)、w: 帯の中の位置 0〜1

  // 真珠つなぎ(ビーズ)
  function pearls(s, w) {
    const x = (s - 0.5) * 2 * 0.62, y = (w - 0.5) * 2;    // 楕円を丸くする
    return dome(Math.hypot(x / 0.62 * 0.62, y)) ;
  }
  // 玉と糸巻き(ビーズ&リール): 大きい玉と小さい円盤を交互に
  function beadReel(s, w) {
    const y = (w - 0.5) * 2;
    const bead = dome(Math.hypot((s - 0.5) / 0.3, y));
    const r1 = 0.55 * dome(Math.hypot((s - 0.06) / 0.05, y / 0.8));
    const r2 = 0.55 * dome(Math.hypot((s - 0.94) / 0.05, y / 0.8));
    return Math.max(bead, r1, r2);
  }
  // 葉と舌(リーフ&タン): 外へ向かう葉が並ぶ
  function leafTongue(s, w) {
    // 葉の輪郭: 根元(内側)は細く、中ほどで膨らみ、先(外側)で尖る
    const half = 0.44 * Math.pow(Math.sin(Math.PI * clamp(w * 0.92 + 0.04, 0, 1)), 0.75) * (1 - 0.18 * Math.abs(Math.sin(4.5 * Math.PI * w)));
    const d = Math.abs(s - 0.5);
    let leaf = 0;
    if (d < half) {
      const e = d / half;                       // 0 = 中心, 1 = 縁
      leaf = Math.sqrt(1 - e * e);
      leaf -= 0.35 * Math.exp(-Math.pow(d / 0.045, 2)) * smooth(w / 0.2) * (1 - w);  // 葉脈の溝(太め)
      leaf *= smooth(w / 0.12) * smooth((1 - w) / 0.06);
    }
    // 葉と葉の間の細い舌
    const tongue = 0.55 * dome(Math.hypot(Math.min(s, 1 - s) / 0.05, (w - 0.45) / 0.42));
    return Math.max(leaf, tongue);
  }
  // 卵と矢(エッグ&ダート)
  function eggDart(s, w) {
    const x = (s - 0.5), y = (w - 0.48);
    const egg = dome(Math.hypot(x / 0.3, y / 0.4));
    const shellR = Math.hypot(x / 0.4, y / 0.5);
    const shell = shellR > 0.82 && shellR < 1 && y < 0.25 ? 0.55 * hump((shellR - 0.82) / 0.18) : 0;
    const dx = Math.min(s, 1 - s);
    const dart = w < 0.85 ? 0.75 * Math.max(0, 1 - dx / (0.06 * (1 - w))) * smooth(w / 0.15) : 0;
    return Math.max(egg, shell, dart);
  }
  // なわ目(ロープ)
  function rope(s, w) {
    const t = frac(s + w * 0.9);
    return (0.55 + 0.45 * Math.cos(TAU * (t - 0.5)) ) * hump(w) ;
  }
  // 縦の溝(フルーティング)
  function flutes(s, w) {
    const x = Math.abs(s - 0.5) / 0.32;
    const end = smooth(w / 0.15) * smooth((1 - w) / 0.15);
    return x < 1 ? -Math.sqrt(1 - x * x) * end : 0;
  }
  // 青海波: 半径 R の同心円を、横に 2R、縦に R/2 ずつずらして下の段から重ねる
  // ctx.aspect = 帯の幅 / 周期(周期 = 横の間隔 2R)
  function seigaiha(s, w, ctx) {
    const R = 0.5;                            // 周期を1とした半径
    const y = w * ctx.aspect;                 // 周期単位の縦位置
    const dy = R / 2;
    const rows = Math.ceil(ctx.aspect / dy) + 2;
    // 上の段ほど手前(後から描いた円が上に来る)
    for (let r = rows; r >= -2; r--) {
      const cy = r * dy;
      const off = (r & 1) ? 0.5 : 0;
      const cx = Math.round(s - off) + off;
      const d = Math.hypot(s - cx, y - cy);
      if (d < R && y >= cy - 1e-9) {
        const rings = 3;
        const t = d / R * rings;
        const ring = 0.5 + 0.5 * Math.cos(TAU * t);
        return 0.25 + 0.75 * ring * smooth((R - d) / 0.04);
      }
    }
    return 0;
  }

  // 帆立貝(コーナーの貝飾り)。(x,y) は貝の中心からの位置で、+y が開く向き
  function shell(x, y, R, ribs) {
    const r = Math.hypot(x, y);
    if (r >= R * 1.12) return 0;
    const th = Math.atan2(x, y);                // 0 = 開く向き
    const spread = 1.25;                        // 開き角(片側, rad)
    if (Math.abs(th) > spread + 0.25) return 0;
    const edge = R * (1 + 0.07 * Math.cos(ribs * th));            // 縁の波
    if (r >= edge) return 0;
    const ang = smooth((spread + 0.25 - Math.abs(th)) / 0.25);
    const rib = 0.78 + 0.22 * Math.abs(Math.cos(ribs * th / 2));
    const body = Math.pow(dome(r / edge), 0.6) * rib * ang;
    const hinge = 0.35 * dome(Math.hypot(x / (R * 0.28), (y + R * 0.05) / (R * 0.2)));
    return Math.max(body, hinge);
  }
  // 渦巻き(Cスクロール)。(x,y) は渦の中心から、半径 R、巻き数 turns
  function volute(x, y, R, turns, dir) {
    const r = Math.hypot(x, y);
    if (r > R) return 0;
    let ph = Math.atan2(y, dir * x) / TAU;     // 0〜1
    if (ph < 0) ph += 1;
    const a = R / (turns + 0.25);
    // r = a(ph + k) の一番近い腕
    const k = Math.round(r / a - ph);
    const d = Math.abs(r - a * (ph + k));
    const width = a * 0.34;
    const arm = hump(0.5 + 0.5 * (1 - d / width)) * (d < width ? 1 : 0);
    const tail = smooth((R - r) / (0.35 * R));             // 外側の腕は細く消えていく
    const eye = dome(r / (a * 0.6));
    return Math.max(arm * (0.5 + 0.5 * r / R) * tail, eye);
  }
  // 花形のロゼット(花びら n 枚)
  function rosette(x, y, R, n) {
    const r = Math.hypot(x, y);
    if (r >= R) return 0;
    const th = Math.atan2(y, x);
    const Rp = R * (0.62 + 0.38 * Math.abs(Math.cos(n * th / 2)));
    if (r >= Rp) return 0;
    const petal = Math.pow(dome(r / Rp), 0.7) * 0.8;
    const groove = 1 - 0.25 * Math.exp(-Math.pow(Math.sin(n * th / 2) * r / (0.08 * R), 2)) * smooth(r / (0.35 * R));
    const button = 0.25 + dome(r / (0.3 * R));
    return Math.max(petal * groove, r < 0.3 * R ? button : 0);
  }
  // ぷっくりした丸(風船のような断面)
  const puff = (d) => (d >= 1 ? 0 : Math.pow(1 - d * d, 0.35));
  // ぷっくりハート。(x,y) は大きさ1に正規化、+y がとがった先の反対(上)
  function heart(x, y) {
    // 中心から放射状に見て、輪郭のどこまで来ているか(0=中心, 1=縁)を二分法で求め、風船の断面に
    const cx = 0, cy = 0.05;
    const inside = (X, Y) => { X *= 1.18; Y = Y * 1.18 + 0.1; return Math.pow(X * X + Y * Y - 1, 3) - X * X * Y * Y * Y < 0; };
    const dx = x - cx, dy = y - cy;
    if (Math.hypot(dx, dy) < 1e-6) return 1;
    if (!inside(x, y)) return 0;
    let lo = 1, hi = 8;                      // 点を中心から何倍まで伸ばすと外に出るか
    for (let k = 0; k < 18; k++) { const m = (lo + hi) / 2; if (inside(cx + dx * m, cy + dy * m)) lo = m; else hi = m; }
    return puff(1 / lo);
  }

  // ぷっくりした5枚の花
  function puffFlower(x, y, R) {
    const r = Math.hypot(x, y);
    if (r >= R) return 0;
    const th = Math.atan2(y, x);
    const Rp = R * (0.55 + 0.45 * Math.abs(Math.cos(5 * th / 2)));
    const petal = r < Rp ? puff(r / Rp) : 0;
    const eye = r < 0.3 * R ? 0.25 + puff(r / (0.3 * R)) : 0;
    return Math.max(petal * 0.85, eye);
  }
  // C 字の渦: 中心 (x,y)、半径 R、帯の幅 w、角度 a0〜a1(回転数), 端に丸い巻き込み
  function cscroll(x, y, R, w, a0, a1, dir) {
    const r = Math.hypot(x, y);
    let t = Math.atan2(y, dir * x) / TAU; if (t < 0) t += 1;
    let h = 0;
    if (t >= a0 && t <= a1) {
      const k = (t - a0) / (a1 - a0);
      const rr = R * (1 - 0.35 * k);                    // 巻くほど内へ
      const ww = w * (0.6 + 0.6 * Math.sin(Math.PI * Math.min(1, k * 1.2)));
      const d = Math.abs(r - rr);
      if (d < ww) h = Math.sqrt(1 - (d / ww) * (d / ww)) * (0.7 + 0.3 * k);
    }
    // 端の巻き込み(玉)
    const ae = a1 * TAU, re = R * 0.65;
    const ex = dir * re * Math.cos(ae), ey = re * Math.sin(ae);
    h = Math.max(h, puff(Math.hypot(x - ex, y - ey) / (w * 1.3)));
    return h;
  }
  // 葉の房(アカンサス風): 中心から +x へ伸びる、縁の波打つ葉
  function leafSpray(x, y, Lf, Wf) {
    if (x < 0 || x > Lf) return 0;
    const t = x / Lf;
    const half = Wf * Math.sin(Math.PI * Math.pow(t, 0.7)) * (1 - 0.25 * Math.abs(Math.sin(4 * Math.PI * t)));
    const cy = Wf * 0.4 * Math.sin(Math.PI * t);         // ゆるく反る
    const d = Math.abs(y - cy);
    if (d >= half) return 0;
    const e = d / half;
    return Math.sqrt(1 - e * e) * (1 - 0.3 * Math.exp(-Math.pow(d / (0.12 * Wf), 2))) * (0.5 + 0.5 * (1 - t));
  }
  // アカンサスの葉: 原点が葉の付け根、+x へ伸びる(長さ Lf, 幅 Wf)。
  // 縁は3〜4つの裂片に分かれ、中央に盛り上がった葉脈、先端は手前へ巻き返す。
  function acanthusLeaf(x, y, Lf, Wf, bend) {
    const t = x / Lf;
    if (t <= 0 || t >= 1) return 0;
    const cy = (bend || 0) * Wf * Math.sin(Math.PI * t * 0.9);                // 反り
    const lobes = 3;
    const ph = lobes * t;
    const lobe = 0.5 - 0.5 * Math.cos(TAU * ph);                               // 裂片の山(0..1)
    // 葉の外形: 付け根は細く、先は丸く細る。裂片ごとに縁が膨らむ
    const env = Math.pow(Math.sin(Math.PI * Math.pow(t, 0.8)), 0.6);
    const half = Wf * env * (0.62 + 0.38 * lobe);
    const d = Math.abs(y - cy);
    if (d >= half) return 0;
    const e = d / half;
    let h = Math.pow(1 - e * e, 0.6);
    // 裂片の付け根の切れ込み(縁から中ほどまで、斜めに入る深い筋)
    const g = frac(ph + 0.35 * e) - 0.5;
    h -= 0.5 * Math.exp(-g * g / 0.02) * smooth((e - 0.25) / 0.35);
    // 裂片ごとの葉脈(中心から縁へ)
    h += 0.1 * Math.cos(TAU * (ph + 0.35 * e)) * smooth(e / 0.2) * (1 - e);
    // 中央の葉脈
    h += 0.2 * Math.exp(-Math.pow(d / (0.08 * Wf), 2)) * (1 - 0.6 * t);
    // 先へ行くほど持ち上がり、先端の手前で手前へ巻く(丸いふくらみ)
    const rise = 0.5 + 0.35 * t + 0.5 * Math.exp(-Math.pow((t - 0.84) / 0.09, 2));
    return Math.max(0, h) * rise * smooth(t / 0.06);
  }
  // なめらかな max(重なりの境目を段にしない)
  function smax(a, b, k) { k = Math.min(k, Math.max(a, b) * 0.5); if (k <= 1e-6) return Math.max(a, b); const hh = clamp(0.5 + 0.5 * (a - b) / k, 0, 1); return a * hh + b * (1 - hh) + k * hh * (1 - hh); }
  // ---- バロック専用のモチーフ ----
  // バロックのアカンサスの葉: 原点が付け根、+x へ伸びる(長さ Lf、片側の幅 Wf)。
  // 肉厚の葉身の縁が、前へ流れる丸い裂片(片側4枚)に分かれる。裂片の間は縁から中肋へ斜めに入る深い溝、
  // 裂片の中には浅い筋。裂片の先は手前へ返り、葉の先端は大きく巻き返して横長のロールになる
  function baroqueLeaf(x, y, Lf, Wf, sway) {
    const t = x / Lf;
    if (t <= 0 || t >= 1) return 0;
    const yy = y - (sway || 0) * Wf * Math.sin(TAU * t);
    const d = Math.abs(yy);
    if (d >= Wf) return 0;
    const N = 4.6, SW = 1.25;
    const env = Math.pow(Math.sin(Math.PI * Math.pow(t, 0.62)), 0.55) * (1 - 0.25 * t);   // 付け根の少し先でいちばん広い
    const pe = N * t - SW;                                                // 縁での裂片の位相
    const half = Wf * env * (0.70 + 0.30 * Math.pow(Math.abs(Math.sin(Math.PI * pe)), 0.5));
    if (d >= half) return 0;
    const e = d / half;
    const ph = N * t - SW * e;                                            // 溝は縁から付け根側へ斜めに入る
    const g = frac(ph + 0.5) - 0.5;                                       // 0 = 裂片の間の溝
    const g2 = frac(ph) - 0.5;                                            // 0 = 裂片の中の筋
    // 断面: 太く低い中肋 → ふっくらした裂片 → 縁で丸く落ちる(とがった稜線や平らな面を作らない)
    let h = Math.sqrt(1 - e * e * e * e) * (0.72 + 0.28 * Math.exp(-Math.pow((e - 0.5) / 0.36, 2)));
    const eg = Math.exp(-g * g / 0.05);
    h *= 1 - 0.62 * eg * smooth((e - 0.1) / 0.3);                        // 裂片の間の溝(幅広で、斜めでも段にしない)
    h *= 1 - 0.14 * Math.exp(-g2 * g2 / 0.035) * smooth((e - 0.4) / 0.3);   // 裂片の中の浅い筋
    h += 0.16 * Math.exp(-Math.pow(d / (0.22 * Wf), 2)) * (1 - 0.6 * t);   // 中肋(ふくらみ)
    h *= (0.5 + 0.5 * smooth(t / 0.8)) * smooth(t / 0.05);
    h *= 1 - 0.6 * Math.exp(-Math.pow((t - 0.81) / 0.055, 2)) * smooth((0.6 * Wf - d) / (0.2 * Wf));   // ロールの手前の陰
    const roll = puff(Math.hypot((x - 0.92 * Lf) / (0.08 * Lf), yy / (0.56 * Wf)));
    return Math.max(h, 1.1 * roll);
  }
  // 辺を中央で折り返す座標: 角から中央へ向かって流れ、中央で左右対称に出会う。戻り値は [周期内の位置, 抑揚 0..1(角と中央で 1)]
  function bqFlow(s, ctx) {
    const n = ctx.n || 1, xg = clamp((ctx.k || 0) + s, 0, n);
    const xm = xg <= n / 2 ? xg : n - xg;
    return [xm, 0.5 + 0.5 * Math.cos(2 * TAU * xg / n)];
  }
  // ---- 帯の流れるアカンサス(葉の局所座標で作る) ----
  // 葉の寸法は帯幅を 1 とする単位。付け根が原点、+x が先端の向き、+y が枠の外側。
  // 葉は付け根で低く、先へ向かって登る肉厚の葉身で、帯の幅のほとんどを覆う。中央脈は窓側寄りのゆるい弧で、
  // 外側(広い側)に大きな裂片が 3 枚、窓側に小さな裂片が 2 枚(位相をずらして左右非対称)。裂片は斜め前へ流れ、
  // 裂片の間は中央脈から斜め前へ走る溝が、しずく形の深い目になって細い切れ込みで縁へ抜ける。
  // 葉の頂は巻き返し(t≈0.74)で、その先は丸く前へ落ちて、次の葉の付け根にかぶさる(かぶさる所の外は堀のように沈める)
  const BQA = {
    Lf: 1.6,                     // 葉の長さ
    hwO: 0.66, hwI: 0.3,         // 片側の幅(外側を大きく)
    spMax: 1.35,                 // 葉の間隔の上限(前の葉の先が次の葉の付け根にかぶさる)
    c0: 0.5,                     // 角の留めから最初の付け根まで(角の飾りの葉の下から出る)
    gapC: 0.03,                  // 辺の中央で向かい合う先端のすき間
    t0: 0.2, t1: 0.76,           // 裂片が並ぶ範囲(付け根の側は前の葉の先の下になる)
    kO: 3, kI: 2, phI: 0.35,     // 裂片の数(外 / 内)、内側の裂片の位相のずれ
    leanO: 0.14, leanI: 0.1,     // 溝が縁へ向かって前へ傾く量(t の単位)
    top: 0.97,                   // 葉の高さの上限(帯の h に対する比)
  };
  // 葉の中央脈: 窓側寄りで、外へふくらむゆるい弧。先端は窓側へ少し曲がる
  const bqMid = (t) => -0.2 + 0.1 * Math.sin(Math.PI * 0.85 * clamp(t, 0, 1)) - 0.06 * Math.pow(smooth((t - 0.62) / 0.38), 1.5);
  // 葉の外形(片側の幅の比): 付け根で細く、中ほどで最も広く、先は細って丸くとがる
  const bqEnv = (t) => t >= 1 ? 0 : (0.3 + 0.7 * Math.pow(Math.sin(Math.PI * clamp(t / 1.2, 0, 1)), 0.5))
    * (t < 0.72 ? 1 : Math.pow(Math.cos(0.5 * Math.PI * (t - 0.72) / 0.28), 0.6));
  function bqAcLeaf(x, y, Lf) {
    const t = x / Lf;
    if (t <= 0 || t >= 1) return 0;
    const n = y - bqMid(t);
    const sd = n >= 0 ? 1 : -1;
    const hw = (sd > 0 ? BQA.hwO : BQA.hwI) * bqEnv(t);
    const e0 = Math.abs(n) / hw;
    if (e0 >= 1) return 0;
    const K = sd > 0 ? BQA.kO : BQA.kI, ph0 = sd > 0 ? 0 : BQA.phI, ln = sd > 0 ? BQA.leanO : BQA.leanI;
    const span = (BQA.t1 - BQA.t0) / K;
    const f = (t - BQA.t0 - ln * e0) / span + ph0;               // 裂片の位相(縁へ向かって前へずれる)
    const inL = smooth((f - ph0 + 0.5) / 0.5) * smooth((BQA.t1 + 0.06 - t) / 0.1);
    const g = frac(f) - 0.5, gd = 0.5 - Math.abs(g);             // g = 0 が裂片の中央、gd = 0 が裂片の間の線
    // 縁の切れ込み: 裂片の頭は丸く、間は目から縁へ抜ける細い切れ込み
    const scal = 1 - inL * (sd > 0 ? 0.42 : 0.3) * Math.exp(-Math.pow(gd / 0.16, 2));
    const e = e0 / scal;
    if (e >= 1) return 0;
    // 断面: 中央脈のあたりが高く、縁へゆるく落ちる(縁の外 3 割で裾を引く)
    let h = Math.pow(1 - e * e, 1.1);
    // 裂片の腹のふくらみと、裂片の間の溝(中央脈の近くは浅く、縁へ向かって深い)
    const wk = inL * smooth((e0 - 0.18) / 0.25);
    h *= 1 - wk * 0.2 * Math.pow(1 - gd / 0.5, 1.5);
    h *= 1 - wk * 0.3 * Math.exp(-Math.pow(gd / 0.19, 2)) * smooth((e0 - 0.2) / 0.25);
    const ed = Math.hypot(gd / 0.24, (e0 - 0.45) / 0.14);
    h *= 1 - inL * 0.88 * Math.exp(-ed * ed * 1.4);                // しずく形の目
    // 縦の形: 付け根は低く、先へ登って巻き返し(t≈0.74)で最も高い
    const A = t < 0.74 ? 0.14 + 0.68 * Math.pow(smooth(t / 0.74), 1.2) + 0.13 * Math.exp(-Math.pow((t - 0.74) / 0.07, 2))
      : 0.95 * Math.pow(Math.cos(0.5 * Math.PI * (t - 0.74) / 0.3), 0.8);       // 先は丸く前へ落ちる(巻き返しの背)
    h *= A;
    // 中央脈: 太く低い盛り上がりと、その両脇の浅い谷
    h += A * smooth(t / 0.15) * smooth((0.74 - t) / 0.15) * (0.12 * Math.exp(-Math.pow(n / 0.07, 2)) - 0.06 * Math.exp(-Math.pow((Math.abs(n) - 0.13) / 0.05, 2)));
    // 巻き返した先端: 葉身との境の浅い線
    h *= 1 - 0.16 * Math.exp(-Math.pow((t - 0.7) / 0.025, 2)) * smooth((0.9 - e0) / 0.3);
    // 先端の巻き: 前の縁に沿う三日月形の溝(巻き返した縁の内側)と、その前の丸い縁
    const tl = 0.875 - 0.1 * e0 * e0;
    h *= 1 - 0.2 * Math.exp(-Math.pow((t - tl) / 0.028, 2)) * smooth((t - 0.7) / 0.08);
    h *= 1 + 0.06 * Math.exp(-Math.pow((t - tl - 0.05) / 0.035, 2));
    // 上限: 頂点だけをなめらかに頭打ち
    const k = 0.78 * BQA.top;
    if (h > k) h = k + (BQA.top - k) * Math.tanh((h - k) / (BQA.top - k));
    return Math.max(0, h);
  }
  // 先端がかぶさる範囲: 0 = 下の葉をそのまま見せる、1 = 隠す。葉の先の半分の外形を G だけ太らせ、その外に谷(堀)を作る
  function bqAcCover(x, y, Lf) {
    const t = x / Lf, G = 0.15;
    if (t < 0.45 || t > 1 + G / Lf + 0.05) return 0;
    const tt = Math.min(t, 0.999), n = y - bqMid(tt);
    const hw = (n >= 0 ? BQA.hwO : BQA.hwI) * bqEnv(tt);
    const front = t < 1 ? 1 : 1 - smooth(((t - 1) * Lf) / G);
    return (1 - smooth((Math.abs(n) - hw + 0.03) / G)) * smooth((t - 0.45) / 0.2) * front;
  }
  // 流れる葉の帯: 大きな葉が、前の葉の先端の下から次々に出て、角から辺の中央へ流れる。左右の最後の葉の先端は中央で向かい合う
  function baroqueLeafRun(s, w, ctx) {
    const A = ctx.aspect;
    const [xm, acc] = bqFlow(s, ctx);
    const X = xm / A, Y = w - 0.5;                       // 帯幅単位。X は角の留めから、Y は帯の中心から外へ
    const Uc = (ctx.n || 1) / 2 / A;                     // 辺の中央
    // 葉の割り付け: 最後の葉の先端が辺の中央の手前で止まるように(左右の最後の葉の先端が中央で向かい合う)、間隔を辺ごとに決める
    let Lf = BQA.Lf;
    if (Uc - BQA.c0 - BQA.gapC < Lf) Lf = Math.max(0.9, Uc - BQA.c0 - BQA.gapC);
    const bl = Uc - BQA.gapC - Lf, span = Math.max(0, bl - BQA.c0);
    const m = Math.ceil(span / BQA.spMax - 1e-6) + 1, sp = m > 1 ? span / (m - 1) : 1;
    const b0 = bl - (m - 1) * sp;
    if (Y > 0.5 || Y < -0.5) return 0;
    // X にかかる葉(付け根が X より手前で、先端と堀が X に届くもの)をすべて、先の葉(辺の中央に近い)から順に重ねる:
    // 前の葉の先端が次の葉の付け根にかぶさる
    const jHi = Math.min(m - 1, Math.floor((X - b0) / sp) + 1), jLo = Math.max(0, Math.ceil((X - b0 - 1.05 * Lf - 0.2) / sp));
    let h = 0;
    for (let j = jHi; j >= jLo; j--) {
      const xb = X - (b0 + j * sp);
      const lh = bqAcLeaf(xb, Y, Lf);
      h = Math.max(j < m - 1 ? h * (1 - bqAcCover(xb, Y, Lf)) : h, lh);
    }
    // 角の飾りの葉(留めから帯幅 1.9 まで)の下は、地を少し上げて、飾りの葉の縁が低い地から崖で立たないようにする
    // 角の飾りの葉の先のロール(X≈1.7)のまわりは、さらに襟のように上げて、ロールが低い地から崖で立たないようにする
    const pad = (0.3 * (1 - smooth((X - 1.9) / 0.7)) + 0.32 * Math.exp(-Math.pow((X - 1.72) / 0.28, 2))) * Math.pow(dome(Math.abs(Y) / 0.5), 0.5);
    return Math.max(h * (0.86 + 0.14 * acc), pad) * smooth(w / 0.05) * smooth((1 - w) / 0.05);
  }
  // バロックの卵鏃: 縦長の卵と、その間の矢。卵の太い頭が外(主帯側)、細い先が窓側。
  // 帯が細い(枠幅 20mm で 2.4mm)ので、卵を包む殻の縁は省く。寸法は帯幅を 1 とした単位で決め、
  //   矢の軸は帯幅の 0.4(枠幅 20mm で半高の幅 約 0.9mm)、卵と矢の間の溝は半分の深さで 0.6mm 以上を保つ。
  //   周期が伸び縮みしたら卵の幅で吸収する。矢じりは軸に重ねて置き、軸との境に細い刻みを作らない
  function eggDartBaroque(s, w, ctx) {
    const P = 1 / ((ctx && ctx.aspect) || 1 / 1.5);                          // 周期(帯幅単位)
    const X = (s - 0.5) * P, xd = P / 2 - Math.abs(X);                       // 卵の中心から / 矢の軸から
    const hs = 0.2, gap = 0.26;
    const ex = Math.max(0.2, P / 2 - hs - gap);                              // 卵の半幅
    const yn = (w - 0.6) / 0.37;
    const egg = Math.pow(dome(Math.hypot(X / (ex * (1 + 0.25 * yn)), yn)), 0.7);
    // 矢: 外から窓側へ伸びる太い軸の先に、窓側を向いた矢じり
    const shaft = 0.55 * Math.pow(dome(xd / hs), 0.6) * smooth((w - 0.2) / 0.12) * smooth((0.97 - w) / 0.1);
    const ah = (w - 0.05) / 0.36;                                            // 矢じりの中の位置 0(先)..1(根元)
    const hh = 0.13 + 0.16 * clamp(ah, 0, 1);
    const head = ah > 0 && ah < 1.2 ? 0.68 * Math.pow(dome(xd / hh), 0.6) * smooth(ah / 0.3) * smooth((1.2 - ah) / 0.3) : 0;
    return Math.max(egg, shaft, head);
  }
  // 外縁のねじり(ガドルーン): ふくらんだ斜めの節が並び、辺の中央で向きを返す
  function baroqueGadroon(s, w, ctx) {
    const [xm] = bqFlow(s, ctx);
    const t = frac(xm - (w - 0.5) * 0.55 * ctx.aspect);
    const lobe = Math.pow(Math.sin(Math.PI * t), 0.55);
    return lobe * Math.pow(hump(w), 0.6);
  }
  // バロックの頂点の頭打ち: k より下はそのまま、上は cap へなめらかに寄せる(谷の深さは変えず、頂点だけを relief に収める)
  function bqKnee(h, cap) {
    const k = 0.72 * cap;
    if (h <= k) return h;
    const r = cap - k;
    return k + r * Math.tanh((h - k) / r);
  }
  // 張り出すカルトゥーシュの貝: 深い溝で分かれた丸い畝が扇に開き、縁は畝ごとに丸く張り出す。外形は脇へ向かって丸くすぼまり
  // (まっすぐな側面を作らない)、縁から rim(mm)の幅で丸く下がる(崖や平らな台を作らない)。中ほどが高く、外へ fall だけ下がる
  function baroqueFan(x, y, R, ribs, rim, fall) {
    const r = Math.hypot(x, y);
    if (r >= R * 1.1) return 0;
    const th = Math.atan2(x, y);
    const spread = 1.42, at = Math.abs(th);
    if (at >= spread) return 0;
    const n = ribs / 2.6;                                  // 畝の数/rad
    const ph = frac(th * n + 0.5) - 0.5;
    const c = Math.cos(Math.PI * ph);
    const ts = at / spread;
    const edge = R * (0.93 + 0.11 * Math.pow(c, 0.7)) * Math.sqrt(1 - Math.pow(ts, 3.5));   // 脇は丸くすぼまる
    if (r >= edge) return 0;
    const k = r / edge;
    const fl = smooth((k - 0.16) / 0.25);
    const rib = 1 - fl * 0.5 * (1 - Math.pow(c, 0.5));
    const body = 0.9 * (k < 0.38 ? 0.62 + 0.38 * Math.sin(Math.PI * 0.5 * k / 0.38) : 1 - fall * smooth((k - 0.38) / 0.62));   // 中ほどが丸く盛り上がり、外へ傾いて縁へ下がる
    const dd = edge - r;                                    // 縁までの距離(外形は脇ですぼまるので、脇の縁もこれで丸まる)
    const a = body * rib, b = bqRim(dd, rim), hh = clamp(0.5 + 0.5 * (b - a) / 0.08, 0, 1);   // なめらかな min(折れ目を作らない)
    return Math.max(0, lerp(b, a, hh) - 0.08 * hh * (1 - hh));
  }
  // 張り出した飾りの縁の丸み: 縁からの距離 dd(mm)に対する高さの上限。
  // makeHeightField は台の高さ lift まで smooth(hc/0.12) で立ち上げるので、その逆関数で、縁から rim の幅で
  // 台の高さまで四分円に近い弧(sin)で上がるようにする。その先はゆるく上がり続ける
  function bqRim(dd, rim) {
    if (dd <= 0) return 0;
    if (dd >= rim) return 0.12 + 1.2 * (dd - rim) / rim;
    const y = Math.sin(0.5 * Math.PI * dd / rim);
    return 0.12 * (0.5 - Math.sin(Math.asin(1 - 2 * y) / 3));
  }
  // ロカイユ: 左右非対称で縁が波打つ貝。(x,y) は付け根から、+y が開く向き。skew で片側へ流れる
  function rocaille(x, y, R, skew) {
    const xs = x - skew * Math.max(0, y);                       // 開くほど片側へ流れる
    const r = Math.hypot(xs, y);
    if (r >= R * 1.25) return 0;
    const th = Math.atan2(xs, y);
    const spread = 1.15;
    if (Math.abs(th) > spread + 0.3) return 0;
    // 縁: 不規則なフリル
    const edge = R * (1 + 0.09 * Math.cos(9 * th + 0.7) + 0.07 * Math.sin(4 * th) + 0.12 * Math.sin(th + 0.4));
    if (r >= edge) return 0;
    const ang = smooth((spread + 0.3 - Math.abs(th)) / 0.3);
    const rib = 0.7 + 0.3 * Math.abs(Math.cos(9 * th / 2 + 0.3 * r / R));
    // 縁がめくれ上がる
    const curl = 0.35 * Math.exp(-Math.pow((r / edge - 0.9) / 0.07, 2));
    return (Math.pow(dome(r / edge), 0.5) * rib + curl) * ang;
  }
  // S 字の渦: 2つの C を逆向きにつなぐ。(x,y) は中心、+x へ長さ Ls
  function sscroll(x, y, Ls, w) {
    const R = Ls / 4;
    const a = cscroll(x + R, y, R, w, 0.0, 0.8, 1);
    const b = cscroll(-(x - R), -y, R, w, 0.0, 0.8, 1);
    return Math.max(a, b);
  }
  // ロココ調の縁飾り(1周期 = 1ユニット、左右対称):
  //   中央に小花、そこから左右へ巻き葉が伸びて先が C 字に巻く。ユニットの継ぎ目には外へ開く葉の扇。
  //   +w が外側。輪郭の波(ROCO_EDGE)と周期をそろえるので、葉先が額の外形をつくる
  // ふっくらした葉(切れ込み無し、2つのゆるい膨らみ、先は丸く手前へ巻く)。付け根が原点、+x へ
  function softLeaf(x, y, Lf, Wf, bend) {
    const t = x / Lf;
    if (t <= 0 || t >= 1) return 0;
    const cy = (bend || 0) * Wf * Math.sin(Math.PI * t);
    const tt = (t - 0.5) / 0.5;
    const half = Wf * Math.sqrt(Math.max(0, 1 - tt * tt * tt * tt)) * (0.55 + 0.45 * t) * (0.85 + 0.15 * Math.cos(TAU * 2 * t));   // 付け根は細く、先は丸く
    const d = Math.abs(y - cy);
    if (d >= half) return 0;
    const e = d / half;
    const vein = 0.12 * Math.exp(-Math.pow(d / (0.12 * Wf), 2));
    return (Math.pow(1 - e * e, 0.8) * (0.7 + 0.3 * t) + vein * (1 - t)) * (1 + 0.35 * Math.exp(-Math.pow((t - 0.85) / 0.1, 2)));
  }
  // 回した座標で葉を置く: 付け根 (bx,by)、向き ang(+y からの角度)
  function leafAt(x, y, bx, by, ang, Lf, Wf, bend) {
    const dx = x - bx, dy = y - by, ca = Math.cos(ang), sa = Math.sin(ang);
    return softLeaf(dy * ca + dx * sa, dx * ca - dy * sa, Lf, Wf, bend);
  }
  // ロココ調の縁飾り(1周期 = 1ユニット、左右対称):
  //   中央に小花、その両脇で太い C 字が花へ向かって巻き、継ぎ目では3枚の葉が外へ開く。
  //   +w が外側。輪郭の波と周期をそろえるので、葉先が額の外形をつくる
  // 太さのあるリボン(渦の帯)を折れ線のように: 点 (x,y) から曲線 y = f(x) までの距離で丸い断面
  function ribbon(x, y, f, df, x0, x1, wd) {
    if (x < x0 - wd || x > x1 + wd) return 0;
    const xc = clamp(x, x0, x1);
    const d = Math.abs(y - f(xc)) / Math.sqrt(1 + df(xc) * df(xc)) + Math.max(0, Math.abs(x - xc));
    if (d >= wd) return 0;
    const taper = 0.75 + 0.25 * Math.sin(Math.PI * (xc - x0) / (x1 - x0));
    return Math.pow(1 - (d / wd) * (d / wd), 0.7) * taper;
  }
  // ロココ調の縁飾り(1周期 = 1ユニット、左右対称)。y は周期単位で、四角い枠の外縁はおよそ y = 0.42
  //   中央の小花 → 両側へ S 字のリボンが外へ昇り、継ぎ目で外向きの渦に巻く。
  //   隣のユニットの渦と背中合わせになり、その間に丸い貝。貝と渦だけが枠の外へ丸くはみ出す(とげは作らない)
  // --- ロココ専用のモチーフ ---
  // 面取りした渦の断面。e = 0 が外縁、1 が内縁。外縁のすぐ内側に稜があり、内へ斜めに下って切れる
  //   外の肩も内の落ちも幅を持たせ(帯幅の 3〜4 割)、格子より細い壁を作らない
  //   so > 0 なら外の肩を外縁の外へ so(帯幅比)だけ広げる。稜の位置は変えずに外の壁をなだらかにして、格子の櫛状の段を目立たなくする
  function rocoProf(e, so) {
    so = so || 0;
    if (e <= -so || e >= 1) return 0;
    return smooth((e + so) / (0.42 + so)) * (1 - 0.5 * smooth((e - 0.34) / 0.46)) * (1 - smooth((e - 0.66) / 0.34));
  }
  // 山の頂だけをなめらかに頭打ちにする(m の 7 割までは そのまま)
  function rocoCap(h, m) {
    const k = 0.7 * m;
    return h <= k ? h : k + (m - k) * Math.tanh((h - k) / (m - k));
  }
  // ロココの小花: n 枚(既定 5)の丸い花びら(付け根は低く、外へ反り上がる)と、中央の玉。細い筋は入れない。
  //   花びらどうしの間は底の平らな U の切れ込みにして、V の根元に 0.6mm より細い溝を作らない
  //   (枠幅 20mm の帯の小花 R 1.6mm でも、溝は半分の深さで 0.6mm 以上)
  function rocoFlower(x, y, R, n) {
    const r = Math.hypot(x, y);
    if (r >= R) return 0;
    n = n || 5;
    const th = Math.atan2(x, y);
    // 花びらの中の位置 u(中心 0、切れ込み ±1)。花びらは丸く、切れ込みの底は平らな U(幅 ROCO_FLOWER.gap)
    const u = Math.abs(frac(n * th / TAU + 0.5) - 0.5) * 2, pe = 1 - ROCO_FLOWER.gap;
    const c = u < pe ? Math.cos(0.5 * Math.PI * u / pe) : 0;                // 花びらの中心で 1、切れ込みで 0(脇は切り立てない)
    const b0 = ROCO_FLOWER.base;
    const Rp = R * (b0 + (1 - b0) * c);
    let h = 0;
    if (r < Rp) { const e = r / Rp; h = (0.5 + 0.22 * smooth(e / 0.75)) * (1 - smooth((e - 0.62) / 0.38)) * (0.8 + 0.2 * c); }
    const bR = 0.34 * R;
    if (r < bR) h = smax(h, 0.55 + 0.43 * Math.pow(1 - (r / bR) * (r / bR), 0.6), 0.04);
    return h;
  }
  // 面取りした C 字の渦。中心が原点、外縁の半径 Ro、角度 a0→a1(rad、反時計回り)。
  //   a1 の端は内へ巻き込み(半径 rv の渦: 細くなる腕 → 溝 → 玉)、巻くほど高い。
  //   帯の幅は端で p、途中で p*(1+grow)。tail=true なら a0 側は細い尾、false なら a0 が一番太い(左右対称の C の半分)
  function rocoScroll(x, y, Ro, p, a0, a1, rv, grow, tail) {
    let h = 0;
    const r = Math.hypot(x, y);
    const SO = ROCO_SO;
    const dx = x - (Ro - rv) * Math.cos(a1), dy = y - (Ro - rv) * Math.sin(a1);
    const rho = Math.hypot(dx, dy);
    if (r < Ro + SO * p * (1 + grow) && r > Ro - p * (1 + grow)) {
      const mid = (a0 + a1) / 2;
      let th = Math.atan2(y, x) - mid; th -= TAU * Math.round(th / TAU); th += mid;
      const capA = tail ? 0.8 * p / Ro : 0;
      if (th > a0 - capA && th <= a1) {
        const k = clamp((th - a0) / (a1 - a0), 0, 1);
        const wd = p * (1 + grow * (tail ? Math.pow(Math.sin(Math.PI * k), 0.8) : Math.cos(Math.PI / 2 * k)));
        // 外の肩の広がりは弧の中ほどだけ(両端の隣の飾りや向かいの渦との溝を狭めない)
        const so = SO * smooth((th - a0) / ROCO_SO_END) * smooth((a1 - th) / ROCO_SO_END);
        h = rocoProf((Ro - r) / wd, so) * (0.72 + 0.1 * k);
        if (th < a0) { const cc = (a0 - th) / capA; h *= Math.sqrt(1 - cc * cc); }
      }
    }
    if (rho < rv) {
      // 巻き込み: 腕が 3/4 周まわりながら細り(帯幅の 0.8 まで)、溝(帯幅の 0.42)を狭めて中央の玉に溶け込む
      const g = 0.42 * p, re = rv - p - g, T = 0.75;
      h = Math.max(h, 0.2 * smooth((re + g + 0.35 * p - rho) / (0.5 * p)));   // 溝の底を少し上げて玉を針のように立たせない(腕の内側だけ。台座に見せない)
      let t = (Math.atan2(dy, dx) - a1) / TAU; t -= Math.floor(t);
      if (t < T) {
        const k = smooth(t / T), wa = p * (1 - 0.2 * k);
        const rOut = rv - (p - wa) * 0.5 - (g + (p - wa) * 0.5) * k;     // 外縁: 溝を詰めながら内へ
        const e = (rOut - rho) / wa;
        if (e > 0 && e < 1) h = Math.max(h, rocoProf(e) * (0.82 + 0.12 * k) * (1 - smooth((t - 0.6 * T) / (0.4 * T))));
      }
      if (rho < re) h = smax(h, 0.66 * Math.pow(1 - (rho / re) * (rho / re), 0.6), 0.04);
    }
    return h;
  }
  // ロココの貝: 深い放射リブ(丸い畝と V の谷)、畝ごとに波打つ縁、縁へ向かって反り上がる。+y が開く向き、付け根に玉
  function rocoShell(x, y, R, n, spread) {
    const r = Math.hypot(x, y);
    if (r >= R * 1.06) return 0;
    const boss = 0.8 * puff(r / (0.2 * R));
    const a = Math.abs(Math.atan2(x, y));
    if (a >= spread) return boss;
    const c = Math.abs(Math.cos(Math.PI * a / spread * n / 2));        // 畝の山で 1、谷で 0
    const edge = R * (0.92 + 0.12 * Math.pow(c, 0.6)) * (1 - 0.08 * (a / spread) * (a / spread));
    if (r >= edge) return boss;
    const rr = r / edge;
    const rib = 1 - 0.5 * smooth(r / (0.35 * R)) * (1 - Math.pow(c, 0.6));
    const body = (0.42 + 0.58 * smooth(rr / 0.85)) * Math.pow(1 - Math.pow(rr, 6), 0.45);
    return Math.max(body * rib * smooth((spread - a) / 0.1), boss);
  }
  // 角と中央の大きな貝: 太い畝が n 本(畝の間は丸い谷)。全体はお椀のように凹み(付け根が低く縁が高い)、
  //   縁は畝ごとに波打ち、少しめくれる。付け根に小さな玉。+y が開く向き。縁は帯幅の 6% かけて落とす(格子のギザギザを抑える)
  //   rim(mm)を渡すと、外形は脇へ向かって丸くすぼまり(まっすぐな側面を作らない)、縁から rim の幅で丸く下がる(枠の外へ
  //   張り出す貝の側面を、板状の壁にしない)。hk は makeHeightField で掛かる飾りの高さ(c.h)。el だけ中央の畝を長くする(縦長の貝)
  function rocoCupShell(x, y, R, n, spread, rim, hk, el) {
    const r = Math.hypot(x, y);
    if (r >= R * 1.02 * (1 + (el || 0))) return 0;
    const bR = 0.13 * R;
    const boss = r < bR ? 0.62 + 0.18 * Math.pow(1 - (r / bR) * (r / bR), 0.6) : 0;
    const a = Math.atan2(x, y);
    if (Math.abs(a) >= spread) return boss;
    const edgeAt = (aa) => {
      const f = frac((aa / spread + 1) / 2 * n);
      const rib = Math.pow(Math.sin(Math.PI * f), 0.6);                     // 畝の中心で 1、谷で 0
      const as = Math.min(1, Math.abs(aa) / spread);
      return [R * (0.87 + 0.13 * Math.pow(rib, 0.8)) * (rim ? Math.sqrt(1 - Math.pow(as, 4)) * (1 + (el || 0) * (1 - as * as)) : 1 - 0.1 * as * as), rib];
    };
    const [edge, rib] = edgeAt(a);
    if (r >= edge) return boss;
    const rr = r / edge;
    const bowl = 0.4 + 0.36 * Math.pow(rr, 1.6);                              // お椀: 外ほど高い
    const amp = 0.24 * smooth((rr - 0.12) / 0.45);
    const lip = 0.07 * Math.exp(-Math.pow((rr - 0.9) / 0.06, 2));
    let h;
    if (rim) {
      // 縁までの距離: 外形の傾きを入れて、縁に直角な距離に近づける
      const da = 0.02, g = (edgeAt(Math.min(a + da, spread))[0] - edgeAt(Math.max(a - da, -spread))[0]) / (2 * da * Math.max(r, 1e-6));
      const dd = (edge - r) / Math.sqrt(1 + g * g);
      const body = bowl - amp * (1 - rib) + lip, bnd = rocoRim(dd, rim, hk);
      const hh = clamp(0.5 + 0.5 * (bnd - body) / 0.08, 0, 1);               // なめらかな min
      h = Math.max(0, lerp(bnd, body, hh) - 0.08 * hh * (1 - hh));
    } else {
      h = (bowl - amp * (1 - rib) + lip) * (1 - smooth((rr - 0.92) / 0.08)) * smooth((spread - Math.abs(a)) / 0.14);
    }
    h *= smooth(r / (0.6 * bR));
    return smax(h, boss, 0.04);
  }
  // ロココの張り出す貝の縁の丸み: 縁からの距離 dd(mm)に対する貝の値(hc)の上限。
  //   枠の外では makeHeightField が z = smooth(hc/0.12)·(台 0.4 + hk·hc) にするので、その逆で、z が縁から rim の幅で
  //   0 から貝の縁の高さ(0.4 + 0.8hk)まで sin の弧で上がるようにする(枠の上では台が少し高いだけで、同じ弧になる)
  function rocoRim(dd, rim, hk) {
    if (dd <= 0) return 0;
    const zr = 0.4 + 0.8 * hk;
    const zt = dd >= rim ? zr + 1.2 * (dd - rim) / rim : zr * Math.sin(0.5 * Math.PI * dd / rim);
    const zb = 0.4 + 0.12 * hk;
    if (zt >= zb) return 0.12 + (zt - zb) / hk;
    return 0.12 * (0.5 - Math.sin(Math.asin(1 - 2 * zt / zb) / 3));
  }
  // ロココの葉: 縁が 3 つの丸い裂片に波打ち、中央に葉脈の溝、先は手前へ巻く。縁は斜めに落とす(切り立った壁にしない)。
  //   付け根が原点、+x へ長さ Lf、幅 Wf
  function rocoLeaf(x, y, Lf, Wf, bend) {
    const t = x / Lf;
    if (t <= 0 || t >= 1) return 0;
    const cy = (bend || 0) * Wf * Math.sin(Math.PI * t);
    const env = Math.pow(Math.sin(Math.PI * t), 0.55) * (0.35 + 0.65 * smooth(t / 0.4));
    const ph = 3 * Math.pow(t, 0.85) + 0.15;                                   // 裂片: 先へ向かって膨らみ、切れ込みで終わる
    const lobe = 0.72 + 0.28 * Math.pow(Math.sin(Math.PI * frac(ph)), 0.6) * smooth(t / 0.15);
    const hs = Wf * env, half = hs * lobe;
    const d = Math.abs(y - cy);
    if (d >= half) return 0;
    const e = d / hs;
    // 葉脈は幅の広いゆるい盛り上がりだけにする(細い溝は印刷で消えるので入れない)
    const rib = 0.12 * Math.exp(-Math.pow(d / (0.3 * Wf), 2)) * (1 - t);
    const vein = 0;
    const body = (1 - 0.7 * e * e) * (0.62 + 0.3 * t) * (1 + 0.28 * Math.exp(-Math.pow((t - 0.85) / 0.08, 2)));
    return Math.max(0, body + rib - vein) * smooth((half - d) / (0.3 * Wf)) * smooth(t / 0.05);
  }
  function rocoLeafAt(x, y, bx, by, ang, Lf, Wf, bend) {
    const dx = x - bx, dy = y - by, ca = Math.cos(ang), sa = Math.sin(ang);
    return rocoLeaf(dy * ca + dx * sa, dx * ca - dy * sa, Lf, Wf, bend);
  }
  // 細い葉の縁取り(窓側へ先を向けた小さな葉が並ぶ)
  function rocoLeafEdge(s, w) {
    const d = Math.abs(s - 0.5);
    const half = 0.5 * Math.pow(Math.sin(Math.PI / 2 * clamp((w - 0.03) / 0.7, 0, 1)), 0.7);
    if (d >= half) return 0;
    const e = d / half;
    return Math.pow(1 - e * e, 0.6) * (0.55 + 0.45 * (1 - w)) * smooth((1 - w) / 0.12);
  }
  // 帯のメダイヨン ( ✿ ): 小花を、上下の端が内へ巻く面取りした C 字の渦が囲む。xm = |X|(帯の座標、中心から)
  function rocoMedallion(X, y, yc, half) {
    const xm = Math.abs(X), ym = Math.abs(y - yc);
    let h = 0;
    if (!half) {
      h = rocoFlower(X, y - yc, 0.095);
      h = smax(h, 0.55 * rocoLeafAt(xm, y, 0.07, yc, Math.PI / 2, 0.17, 0.06, 0), 0.02);
    }
    // 渦の帯は 1.9mm(枠幅 26mm)から中ほどで 2.8mm、巻き込みの溝は 0.8mm
    h = smax(h, 0.85 * rocoScroll(xm - 0.06, ym, 0.27, 0.055, 0, 1.25, 0.12, 0.45, false), 0.02);
    if (y < yc && !half) h = smax(h, 0.7 * puff(Math.hypot(xm, ym - 0.275) / 0.036), 0.02);           // 窓側の渦の合わせ目の玉(外側は縁に掛かるので置かない)
    return h;
  }
  // 帯のつなぎの茎: ( ✿ ) の C の背の下のほうから分かれて窓側へ下り、継ぎ目で隣の茎と U 字に出合う。
  //   端の位置と向きは、C 側を xm で、継ぎ目側を hw(継ぎ目)で決めて、その間を 3 次エルミートで結ぶ(周期が伸び縮みしても端が合う)。
  //   断面は C の渦と同じ面取り(rocoProf)で、稜は凸の側(窓側)に寄せる。継ぎ目の向こうの茎は鏡に映して足す
  const ROCO_STEM = { th: -0.15, r: 0.255, yJ: -0.11, t0: 0.3, t1: 0.36, u1: 0.16, p0: 0.06, p1: 0.045, h: 0.58 };
  const rocoStemCache = new Map();
  function rocoStemPts(hw) {
    const key = Math.round(hw * 1e4);
    let P = rocoStemCache.get(key);
    if (P) return P;
    const S = ROCO_STEM, yc = 0.05;
    const p0 = [0.06 + S.r * Math.cos(S.th), yc + S.r * Math.sin(S.th)], p1 = [hw, S.yJ];
    const m0 = [S.t0 * Math.sin(S.th), -S.t0 * Math.cos(S.th)], m1 = [S.t1, S.u1];
    P = [];
    const N = 18;
    for (let i = 0; i <= N; i++) {
      const t = i / N, t2 = t * t, t3 = t2 * t;
      const a = 2 * t3 - 3 * t2 + 1, b = t3 - 2 * t2 + t, c = -2 * t3 + 3 * t2, d = t3 - t2;
      P.push([a * p0[0] + b * m0[0] + c * p1[0] + d * m1[0], a * p0[1] + b * m0[1] + c * p1[1] + d * m1[1]]);
    }
    rocoStemCache.set(key, P);
    return P;
  }
  // 折れ線までの符号つき距離(進行方向の右 = 凸の側が正)と、折れ線上の位置 t(0〜1)
  function rocoPolyDist(P, x, y) {
    let bd = 1e9, bs = 0, bt = 0;
    const N = P.length - 1;
    for (let i = 0; i < N; i++) {
      const ax = P[i][0], ay = P[i][1], dx = P[i + 1][0] - ax, dy = P[i + 1][1] - ay;
      const ll = dx * dx + dy * dy;
      const u = clamp(((x - ax) * dx + (y - ay) * dy) / ll, 0, 1);
      const ex = x - ax - u * dx, ey = y - ay - u * dy, d = Math.hypot(ex, ey);
      if (d < bd) { bd = d; bs = (ex * dy - ey * dx) >= 0 ? 1 : -1; bt = (i + u) / N; }
    }
    return [bd * bs, bt];
  }
  function rocoStem(xm, y, hw) {
    const S = ROCO_STEM;
    const P = rocoStemPts(hw);
    let h = 0;
    for (const x of [xm, 2 * hw - xm]) {
      if (x < 0.2 || y > 0.08 || y < -0.24) continue;
      const [sd, t] = rocoPolyDist(P, x, y);
      const wd = lerp(S.p0, S.p1, t);
      const e = 0.5 - sd / wd;                     // wd は全幅
      h = Math.max(h, S.h * rocoProf(e, 0.12));
    }
    return h;
  }
  // 帯の葉: 2〜3 の裂片(先へ向いて尖り、切れ込みは深め)と、中央の筋の溝(幅 0.6mm 以上)。先は少し手前へ巻く。
  //   付け根が原点、+x へ長さ Lf、幅 Wf。bend で中心線を曲げる
  function rocoBandLeaf(x, y, Lf, Wf, bend, lobes) {
    const t = x / Lf;
    if (t <= 0 || t >= 1) return 0;
    const cy = (bend || 0) * Wf * Math.sin(Math.PI * t);
    const env = Math.pow(Math.sin(Math.PI * Math.pow(t, 0.8)), 0.6) * (0.45 + 0.55 * smooth(t / 0.4));
    const f = frac((lobes || 3) * Math.pow(t, 0.9));
    const lob = f < 0.72 ? Math.sin(0.5 * Math.PI * f / 0.72) : Math.cos(0.5 * Math.PI * (f - 0.72) / 0.28);
    const lobe = smooth(t / 0.2) * (1 - smooth((t - 0.9) / 0.1));
    const hs = Wf * env, half = hs * (1 - 0.42 * lobe * (1 - lob));
    const d = Math.abs(y - cy);
    if (d >= half) return 0;
    const e = d / Math.max(half, 1e-6);
    const gw = ROCO_LEAF.vein;
    const vein = 0.38 * Math.exp(-Math.pow(d / gw, 2)) * smooth(t / 0.1) * (1 - smooth((t - 0.8) / 0.15));
    const body = Math.pow(1 - e * e, 0.5) * (0.7 + 0.3 * t) * (0.85 + 0.15 * lob) * (1 + 0.25 * Math.exp(-Math.pow((t - 0.88) / 0.07, 2)));
    return Math.max(0, body - vein) * smooth(t / 0.04);
  }
  function rocoBandLeafAt(x, y, bx, by, ang, Lf, Wf, bend, lobes) {
    const dx = x - bx, dy = y - by, ca = Math.cos(ang), sa = Math.sin(ang);
    return rocoBandLeaf(dy * ca + dx * sa, dx * ca - dy * sa, Lf, Wf, bend, lobes);
  }
  const ROCO_LEAF = { vein: 0.017 };
  // ロココ調の縁飾り(1周期 = 1ユニット、左右対称)。
  //   座標は帯幅で正規化(1 = 帯幅/0.8)するので、辺の長さに合わせて周期が伸び縮みしても形はゆがまない。
  //   ユニットの中央: 小花を ( ✿ ) のように囲む面取りした C 字の渦(上下の端は内へ巻く)。
  //   C の背の下のほうから茎(rocoStem)が分かれ、窓側へ沈んでから継ぎ目へ上がり、隣の茎と出合う(C と茎で S 字の波になる)。
  //   継ぎ目: 茎の出合いから外へ開く小さな貝。C の背から、貝の上へ弧を描く葉と、貝の付け根へ寝る葉(rocoBandLeaf)。
  //   伸び縮みは茎が吸収する(端の位置と向きは C 側と継ぎ目側で決めてある)。
  //   角に接するユニットは、( ✿ ) の継ぎ目の側の C だけを描き、そこから茎と葉を継ぎ目へ流す
  function rocoUnit(s, w, ctx) {
    const n = ctx.n, k = ctx.k;
    if (k < 0 || k >= n || n < 2) return 0;
    const hw = 0.4 / ctx.aspect;
    const X = (s - 0.5) * 2 * hw, y = (w - 0.3) * 0.8;
    const end = k === 0 ? 1 : k === n - 1 ? -1 : 0;        // 角に接するユニット(遠い継ぎ目の側だけ描く)
    if (end * X < 0) return 0;
    const xm = Math.abs(X), xe = hw - xm, yc = 0.05;
    // 中央のカルトゥーシュは帯の外縁より外に載るので、帯の飾りは省かない。
    // 単位数が 2 の辺(チェキ mini の短辺など)は角のユニットだけになるので、継ぎ目(辺の中央)に貝の代わりに ( ✿ ) を置く
    let h = 0;
    // 角に接するユニットは、( ✿ ) の継ぎ目の側の C だけを描く(角飾りの脇から出る渦になり、茎がそこから継ぎ目へ流れる)
    if (xm < 0.45 && (!end || n > 2)) h = rocoMedallion(X, y, yc, !!end);
    if (n === 2) {
      // 辺の中央の ( ✿ ) から角へ向かって、茎と葉を伸ばす(茎の端は角飾りの葉の下に入る)
      if (xe < 0.45) h = smax(h, rocoMedallion(xe, y, yc), 0.02);
      h = smax(h, rocoStem(xe, y, hw), 0.02);
      h = smax(h, rocoBandLeaves(xe, y), 0.02);
    } else if (xe < 0.5) {
      // 単位数が偶数で中央に冠の貝が載る辺は、中央の継ぎ目の小さな貝だけ省く(葉と小花は残す)
      const ctr = STYLES.rococo.center;
      const cOn = ctr && n * (ROCO_BAND.q1 - ROCO_BAND.q0) / ctx.aspect - (ROCO_BAND.q0 + ROCO_BAND.q1) > ctr.minLen;
      const under = cOn && (X > 0 ? k + 1 : k) * 2 === n;
      // 冠の貝の下の継ぎ目は、小さな貝の代わりに U の中へ小花を置く
      // 葉は、貝(小花)の縁より内側(半径 0.7〜0.85 R)だけで消す。縁では残し、貝の壁が葉の面へそのまま降りるようにする
      //   (貝の値で消すと、縁の急な壁のすぐ内側に細い V の溝ができる)
      let hs, cut;
      const RS = 0.235, rs = Math.hypot(xe, y + 0.09);
      if (under) {
        hs = 0.85 * rocoFlower(xe, y + 0.04, 0.1);
        cut = smooth((0.085 - Math.hypot(xe, y + 0.04)) / 0.02);
      } else {
        hs = rocoShell(xe, y + 0.09, RS, 5, 0.85);
        cut = smooth((0.85 * RS - rs) / (0.15 * RS)) * smooth((0.85 - Math.abs(Math.atan2(xe, y + 0.09))) / 0.15);
      }
      const hl = rocoBandLeaves(xm, y);
      h = smax(h, rocoStem(xm, y, hw), 0.02);
      h = smax(h, smax(hs, hl * (1 - cut), 0.02), 0.02);
    }
    return h * smooth(w / 0.04);
  }
  // C の背から継ぎ目へ伸びる2枚の葉(xm は ( ✿ ) の中心からの距離)。上の葉は C の背の上のほうから貝の上へ弧を描き、
  //   下の葉は茎の分かれ目から貝の付け根へ寝る。先は四角い枠の外縁の玉縁(q 0.86 より外)に掛けない
  function rocoBandLeaves(xm, y) {
    if (xm < 0.25) return 0;
    const hl = 0.62 * rocoBandLeafAt(xm, y, 0.295, 0.104, 1.0, 0.28, 0.09, 0.35, 3);   // 付け根は C の肩の下に入れる
    return smax(hl, 0.55 * rocoBandLeafAt(xm, y, 0.36, -0.035, 1.0, 0.2, 0.07, 0.4, 2), 0.02);
  }
  const ROCO_BAND = { q0: 0.22, q1: 1.3, period: 1.45 };
  const ROCO_SO = 0.15, ROCO_SO_END = 0.35;                // 渦の外の肩の広がり(帯幅比。枠幅 20mm で隣の飾りとの溝を 0.6mm 未満にしない上限)と、弧の両端で戻す角度(rad)
  const ROCO_FLOWER = { gap: 0.2, base: 0.72 };            // 小花の切れ込みの底の幅(花びらの周期比)と、切れ込みの深さ(半径比)
  // 輪郭: 縁飾りの周期にそろえた波(扇の位置が山)+ 角の盛り上がり
  function rocoOutline({ uW, Ls, dc, dm, W }) {
    const vc = (ROCO_BAND.q0 + ROCO_BAND.q1) / 2 * W, bw = (ROCO_BAND.q1 - ROCO_BAND.q0) * W;
    const Lb = Ls + 2 * vc, n = Math.max(1, Math.round(Lb / (bw * ROCO_BAND.period))), per = Lb / n;
    const sP = frac((uW + vc) / per);
    const wave = 0.11 * W * Math.pow(0.5 + 0.5 * Math.cos(TAU * sP), 3) + 0.04 * W * Math.pow(0.5 + 0.5 * Math.cos(TAU * (sP - 0.5)), 4);
    const nearC = 1 - smooth((dc - 0.9 * W) / (0.8 * W));
    const corner = 0.22 * W * (1 - smooth(dc / (1.4 * W)));
    const center = Ls > 2.6 * W ? 0.08 * W * (1 - smooth(dm / (0.6 * W))) : 0;
    return wave * (1 - nearC) + corner + center;
  }
  // 唐草: 波打つ茎と、波の内側で巻く渦、茎から出る葉
  function rinceau(s, w, ctx) {
    const A = ctx.aspect;                         // 帯の幅 / 周期
    const y = (w - 0.5) * A;                      // 周期単位
    const amp = 0.28 * A;
    const wc = amp * Math.sin(TAU * s);
    const slope = amp * TAU * Math.cos(TAU * s);
    const stemW = 0.045;
    const dStem = Math.abs(y - wc) / Math.sqrt(1 + slope * slope);
    let h = dStem < stemW ? 0.8 * Math.sqrt(1 - (dStem / stemW) ** 2) : 0;
    // 波の山の内側(s=0.25 の下、s=0.75 の上)で巻く渦
    for (const [cs, sg] of [[0.25, -1], [0.75, 1], [-0.25, 1], [1.25, -1]]) {
      const cx = cs, cy = sg * amp * 0.15;
      const R = Math.min(0.2, amp * 0.9);
      const dx = (s - cx), dy = (y - cy);
      h = Math.max(h, cscroll(dx, dy * -sg, R, stemW * 1.1, 0.0, 0.85, sg));
    }
    // 茎から伸びる葉(谷の上側・山の下側)
    for (const [cs, sg] of [[0.0, 1], [0.5, -1], [1.0, 1]]) {
      const lx = s - cs, ly = (y - sg * amp * 0.1) * sg;
      const t = lx / 0.32;
      if (t > -1 && t < 1) {
        const half = 0.09 * Math.cos(t * Math.PI / 2);
        const cyl = 0.12 * (1 - t * t) * sg * 0 + 0.1 * (1 - t * t);
        const d = Math.abs(ly - cyl);
        if (d < half) h = Math.max(h, 0.75 * Math.sqrt(1 - (d / half) ** 2));
      }
    }
    return h * smooth(w / 0.06) * smooth((1 - w) / 0.06);
  }
  // ハート・花・玉を面いっぱいに敷き詰める(ぷっくり)。セルごとに形と大きさを決める
  function hash(n) { n = (n << 13) ^ n; return ((n * (n * n * 15731 + 789221) + 1376312589) & 0x7fffffff) / 0x7fffffff; }
  // ---- ぷっくり専用 ----
  // 断面は風船のように丸く、山は relief の 6 割ほどに抑える(飾りを載せても relief を超えにくくする)。
  // 溝(q 0.62〜0.71)の上は relief 7mm でも 1.2mm 以上の肉が残るよう、肩を外寄りまで保ってから丸く落とす
  const POP = { q0: 0.05, q1: 0.95, h: 0.34, knee: 0.86, cap: 0.99, hide: [0.45, 0.8] };
  const popBase = profileFrom([
    [0, 0.32], [0.5, 0.60, 'convex'], [1.0, 0.40, 'round'],
  ]);
  // 飾りの頂だけをなめらかに頭打ちにする(断面+飾りの高さ z が knee を超えた分を cap へ寄せる)
  function popKnee(z) {
    const k = POP.knee, r = POP.cap - k;
    return z <= k ? z : k + r * Math.tanh((z - k) / r);
  }
  // 帯: 敷き詰めた飾りを断面に載せた高さに頭打ちをかけ、帯の追加分(relief 比 / h)に戻す
  function popField(s, w, ctx) {
    const b = popBase(POP.q0 + w * (POP.q1 - POP.q0));
    return (popKnee(b + POP.h * popFieldRaw(s, w, ctx)) - b) / POP.h;
  }
  function popFieldRaw(s, w, ctx) {
    const A = ctx.aspect;                         // 帯の幅 / 周期
    const per = 3;                                // 1周期に並ぶ数
    const rows = Math.max(2, Math.round(A * per / 0.95));
    const rh = A / rows;                          // 段の高さ(周期単位)
    const y = w * A;
    const xg = (ctx.k + s) * per;                 // 通し番号の座標(セル単位)
    const r0 = Math.floor(y / rh);
    let h = 0;
    for (let r = r0 - 1; r <= r0 + 1; r++) {
      if (r < 0 || r >= rows) continue;
      const off = (r & 1) ? 0.5 : 0;
      const c0 = Math.floor(xg - off);
      for (let c = c0 - 1; c <= c0 + 1; c++) {
        const id = c * 7 + r * 131;
        const t = hash(id), sz = 0.78 + 0.3 * hash(id + 17);
        const jx = (hash(id + 31) - 0.5) * 0.18, jy = (hash(id + 47) - 0.5) * 0.18 * rh * per;
        const cx = (c + off + 0.5 + jx) / per, cy = (r + 0.5) * rh + jy / per;
        const dx = (xg / per - cx), dy = (y - cy);
        const R = Math.min(1 / per, rh) * 0.62 * sz;
        if (Math.abs(dx) > R * 1.3 || Math.abs(dy) > R * 1.3) continue;
        // 四隅の花の下に来る飾りは小さく沈める(花より高く頭を出さない)。距離は枠幅 W を単位に、花の中心(留めの線上、q=0.5)から
        const ax = Math.min(cx, ctx.n - cx) * (POP.q1 - POP.q0) / A, ay = POP.q0 + (POP.q1 - POP.q0) * cy / A - 0.5;
        const fade = smooth((Math.hypot(ax, ay) - POP.hide[0]) / (POP.hide[1] - POP.hide[0]));
        if (fade <= 0) continue;
        let v = 0;
        if (t < 0.38) {
          const [ux, uy] = ctx.up;
          v = heart((dx * uy - dy * ux) / R, (dx * ux + dy * uy) / R);
        } else if (t < 0.76) v = puffFlower(dx, dy, R * 1.1);
        else v = 0.85 * puff(Math.hypot(dx, dy) / (R * 0.75));          // 丸い玉
        h = Math.max(h, v * (0.75 + 0.35 * sz) * fade);
      }
    }
    return h;
  }
  // ハートと花を交互に(ぷっくり)
  function popCharms(s, w, ctx) {
    const y = (w - 0.5) * ctx.aspect, x = s - 0.5;
    const R = Math.min(0.42, ctx.aspect * 0.46);
    if (ctx.k % 2 === 0) return puffFlower(x, y, R);
    const [ux, uy] = ctx.up;                         // 飾ったときにハートが立つように
    return heart((x * uy - y * ux) / R, (x * ux + y * uy) / R) * 0.95;
  }
  // 山形(シェブロン): 段々の V が帯に沿って並ぶ(アールデコ)
  function chevron(s, w) {
    const v = Math.abs(s - 0.5) * 2;                  // 0..1
    const t = frac(w * 1.0 + v * 0.9);
    const step = 0.35 + 0.65 * smooth(t / 0.07) * smooth((0.5 - t) / 0.07);   // 段(角は少しだけ丸める)
    return step * smooth(w / 0.08) * smooth((1 - w) / 0.08) * 0.9;
  }
  // ---- アールデコ専用 ----
  const ramp = (x, wd) => clamp(x / wd, 0, 1);          // 直線の斜面(角を丸めない)
  // 直線の斜面の上下の折れ目だけを、幅 2c で丸めた斜面(ramp を幅 2c の箱でならしたもの)。c = 0 なら ramp と同じ
  function softRamp(x, wd, c) {
    if (c <= 0) return ramp(x, wd);
    const I = (t) => t <= 0 ? 0 : t < wd ? t * t / (2 * wd) : t - wd / 2;
    return (I(x + c) - I(x - c)) / (2 * c);
  }
  // 縦溝(アールデコ): 平らな底と平らな畝、斜面は直線。溝の両端は四角く止め、角ブロックの手前は溝を入れずに平らに残す
  function decoFlutes(s, w, ctx) {
    const a = ctx.aspect, [q0, q1] = DECO.fluteQ;
    const pos = ctx.k + s, skip = DECO.fluteSkip * a + 0.25;      // 角ブロックの壁までの距離(周期の数)
    if (pos < Math.ceil(skip) || pos > ctx.n - Math.ceil(skip)) return 0;
    if (decoHasKey(ctx, q0, q1)) {
      // キーストーンの段にかかる溝は 1 本まるごと入れない(柱の端に溝のかけらが残らないように)
      const hw = DECO.keyHalf * a / (q1 - q0) + 0.3, c = ctx.n / 2;
      if (ctx.k + 1 > c - hw && ctx.k < c + hw) return 0;
    }
    const x = Math.abs(s - 0.5);                                   // 0 = 溝の中央
    const F = DECO.flute;
    const prof = softRamp(F.top - x, F.wall, F.round);             // 底の半幅 top - wall、斜面 wall、畝 1 - 2·top(周期比)。枠幅 16mm(L判)で畝の平ら 0.92mm、溝の底の平ら 0.75mm、溝の幅(深さの中ほど) 1.36mm
    const end = ramp(Math.min(w, 1 - w) - 0.05, 0.09);
    return -Math.min(prof, end);                                   // 積ではなく min で、溝の端を四角く(隅は留め)
  }
  // この辺にキーストーンがあるか(帯の割り付けから辺の長さを逆算する。makeHeightField の Ls > minLen·W と同じ判定)
  function decoHasKey(ctx, q0, q1) {
    return ctx.n * (q1 - q0) / ctx.aspect - (q0 + q1) > DECO.keyMin;
  }
  // 山形(アールデコ): 平らな面が 3 段に重なる V。辺の中央を境に左右対称で、中央へ向かう
  function decoChevron(s, w, ctx) {
    const g = (ctx.k + s) / ctx.n;
    const ss = g > 0.5 ? 1 - s : s;
    const dy = Math.abs(w - 0.5) * ctx.aspect;                    // 帯の中心線からの距離(周期の数)
    const r = 0.065;
    const edge = ramp(Math.min(w, 1 - w), 0.07);
    // 角ブロックの下には山形を入れない(放射の谷を山形より低く沈めるので、透けて見えないように)
    const [q0, q1] = DECO.chevQ, blk = ((q0 + q1) / 2 - DECO.at) / (q1 - q0) * ctx.aspect, pos = ctx.k + s;
    if (pos < blk || pos > ctx.n - blk) return 0;
    if (!decoHasKey(ctx, DECO.chevQ[0], DECO.chevQ[1])) {
      // キーストーンのない辺: 左右の V が向かい合う折り返しに継ぎ目が出ないよう、V の壁の線で止め、間に段つきの菱形を置く
      const dx = Math.abs(ctx.k + s - ctx.n / 2), gap = ctx.n % 2 ? 0.5 : 1;   // 止める線は V の立ち上がりの壁と重なる
      if (dx - dy < gap) {
        const Rd = gap - 0.15, d = dx + dy;                       // 菱形(辺は V と同じ 45°)
        return (0.5 * ramp(Rd - d, r) + 0.5 * ramp(Rd - 0.12 - d, r)) * edge;
      }
    }
    // 角ブロックの手前では、V を辺に直角な線で切らず、V の段の壁の線(pos + dy が 1/3 の倍数)で止める。
    // ブロックの壁に V のかけら(小さな三角)が残らないように、帯のどの w でもブロックより内側になる最初の線を使う
    // (帯の縁の 0.07 は edge で低くなるので、ブロックの直角の線で切れてよい)。
    // 最初の線が V の上の段の終わり(整数 - 2/3)なら、下の段(0.5)だけを残し、そこから立ち上げる
    const pm = g > 0.5 ? ctx.n - pos : pos, T1 = blk + 0.43 * ctx.aspect, M = Math.ceil(T1);
    const Tc = M - 2 / 3 >= T1 ? M - 2 / 3 : M, ph = pm + dy;
    if (ph < Tc) return 0;
    const t = frac(ss + dy);                                      // 45°の V
    let lv = t < 1 / 3 ? ramp(t, r) : t < 2 / 3 ? 1 - 0.5 * ramp(t - 1 / 3, r) : 0.5 - 0.5 * ramp(t - 2 / 3, r);
    if (ph < M) lv = Math.min(lv, 0.5 * ramp(ph - Tc, r));
    if (decoHasKey(ctx, q0, q1)) {
      // キーストーンの手前も、V の高さが 0 になる線(整数か 整数 + 2/3)で止め、柱の脇に V の先のかけらを残さない
      const ke = ctx.n / 2 - DECO.keyHalf * ctx.aspect / (q1 - q0);
      const Te = Math.max(Math.floor(ke), Math.floor(ke - 2 / 3) + 2 / 3);
      if (ph > Te + (Te % 1 > 0.1 ? r : 0)) return 0;          // 2/3 の線では、0.5 から 0 へ下がる斜面を終えてから止める
    }
    return lv * edge;
  }
  // 角ブロック(アールデコ): 四角い段つきの台に、窓側の角から外の角へ広がる放射(サンバースト)。
  // 壁はすべて辺に平行か直角。戻り値は高さ(relief 比)、ブロックの外は 0
  // 放射は、台の段(tier)より低く沈めた面(gap)から光線(ray)を立てる。黒やマットでも光線が読めるよう高低差を約 2.4mm にする
  const DECO = { at: 0.16, out: 0.06, tier: 0.78, gap: 0.70, ray: 0.90, ring: 0.94, core: 1.0, r1: 0.28, r2: 0.44, rays: 7, raySl: 2 };
  DECO.fluteQ = [0.27, 0.57]; DECO.chevQ = [0.625, 0.855];
  DECO.flute = { top: 0.32, wall: 0.17, round: 0.04 };       // 斜面を格子 2〜3 つ分に広げ、折れ目を周期の ±0.04(枠幅 40mm で ±0.29mm)で丸める(斜めの格子で壁に段が出ないように)
  DECO.fluteSkip = (0.42 - DECO.at) / (DECO.fluteQ[1] - DECO.fluteQ[0]);
  DECO.keyMin = 2.6;                                  // キーストーンを置く辺の長さの下限(枠幅の倍数)
  DECO.keyHalf = 0.085 * 4.2;                         // キーストーンの半幅(枠幅比)
  // 外縁へ下る段(ブロックとキーストーンで共通)。eo: 外の縁からの距離
  function decoOuter(eo, W, sl) {
    const o1 = 0.06 * W;
    return 0.50 + 0.12 * ramp(eo - o1 + sl, sl) + 0.5 * ramp(eo - 2 * o1 + sl, sl);
  }
  function decoBlock(pc, qc, W) {
    const t0 = DECO.at * W, Wd = W * (1 + DECO.out);
    const lo = Math.min(pc, qc), hi = Math.max(pc, qc);
    const ei = lo - t0, eo = Wd - hi;
    if (ei <= 0 || eo < 0) return 0;
    const sl = Math.max(0.5, 0.022 * W);                // 壁の斜面の水平長さ
    const sl1 = 1.8 * sl;                               // 辺を横切る高い壁は、格子の段が出ないよう少し寝かせる
    const e1 = 0.05 * W, o1 = 0.06 * W;
    const outer = decoOuter(eo, W, sl);
    // 放射の面
    const p0 = t0 + sl1 + e1, S = Wd - 2 * o1 - p0;
    const x = pc - p0, y = qc - p0, r = Math.hypot(x, y);
    let top = DECO.gap;
    if (x > -sl && y > -sl) {
      const th = Math.atan2(Math.max(y, 0), Math.max(x, 1e-9)) / (Math.PI / 2);     // 0..1
      const n = DECO.rays, f = th * n, k = Math.min(n - 1, Math.floor(f));
      const dEdge = Math.min(f - k, k + 1 - f) / n * (Math.PI / 2) * r;              // 光線の境目までの距離(mm)
      const slr = DECO.raySl * sl;                                                        // 光線の壁は高いので少し寝かせる(斜めの格子で段にならないように)
      const on = k % 2 === 0 ? ramp(dEdge + slr * 0.5, slr) : 1 - ramp(dEdge + slr * 0.5, slr);
      const r1 = DECO.r1 * S, r2 = DECO.r2 * S;
      const rayH = lerp(DECO.gap, DECO.ray, on);
      top = r < r1 ? DECO.core : r < r1 + sl ? lerp(DECO.core, DECO.ring, (r - r1) / sl) : r < r2 ? DECO.ring : r < r2 + sl ? lerp(DECO.ring, rayH, (r - r2) / sl) : rayH;
    }
    const inner = lerp(0.5, DECO.tier, ramp(ei, sl1)) + (top - DECO.tier) * ramp(ei - sl1 - e1 + sl, sl);
    return Math.min(outer, inner);
  }
  // 中央のキーストーン(アールデコ): 長さの違う縦の柱を束ねた段状の飾り(中央の柱がいちばん長く高い)
  function decoKey(x, y, W) {
    const ax = Math.abs(x), bw = 0.085 * W;
    const Wd = W * (1 + DECO.out);
    if (ax > bw * 4.2 || y > Wd) return 0;
    const sl = Math.max(0.5, 0.022 * W);
                                   // 柱の半幅(中央)と、脇の柱の幅
    const bars = [[bw, 0.16, 1.0], [bw * 2.6, 0.26, 0.92], [bw * 4.2, 0.36, 0.84]];   // [外側の x, 内の端 y/W, 高さ]
    const out = decoOuter(Wd - y, W, sl);
    let T = 0;
    for (const [x1, y0, hh] of bars) {
      const side = ramp(x1 - ax, sl), endIn = ramp(y - y0 * W, sl);
      T = Math.max(T, lerp(0.5, Math.min(hh, out), Math.min(side, endIn)));
    }
    if (ax <= bw * 4.2 && y > 0.36 * W) return Math.max(T, 0.5);          // 枠の外へ出る所も台を切らさない
    return T > 0.501 ? T : 0;
  }


  // 断面: 区間ごとに滑らかにつないだ高さ(relief比)。[q, z] の折れ線をスムーズにする
  function profileFrom(points, round) {
    return function (q) {
      if (q <= points[0][0]) return points[0][1];
      for (let i = 1; i < points.length; i++) {
        const [q1, z1, kind] = points[i];
        const [q0, z0] = points[i - 1];
        if (q <= q1) {
          const t = (q - q0) / (q1 - q0);
          if (kind === 'convex') return z0 + (z1 - z0) * Math.sin(t * Math.PI / 2);     // 上に膨らむ
          if (kind === 'concave') return z0 + (z1 - z0) * (1 - Math.cos(t * Math.PI / 2));
          if (kind === 'ogee') return z0 + (z1 - z0) * smooth(t);
          if (kind === 'round') return z0 + (z1 - z0) * (1 - Math.sqrt(Math.max(0, 1 - t * t)));
          if (kind === 'step') return t < 0.5 ? z0 : z1;
          return z0 + (z1 - z0) * t;
        }
      }
      return points[points.length - 1][1];
    };
  }

  // ---- クラシック専用 ----
  const CLASSIC = { crest: 0.90, leafQ: [0.20, 0.60], leafH: 0.13, cap: 0.985, knee: 0.92 };
  const classicBase = profileFrom([
    [0, 0.36], [0.02, 0.40, 'convex'], [0.11, 0.40], [0.15, 0.31, 'concave'],
    [0.22, 0.42, 'convex'], [0.42, CLASSIC.crest, 'convex'], [0.60, 0.62, 'ogee'],
    [0.80, 0.60], [0.86, 0.78, 'convex'], [0.92, 0.80], [1.0, 0.58, 'round'],
  ]);
  // 頂点だけをなめらかに頭打ちにする(k より下はそのまま、上は cap へ寄せる)
  function classicKnee(h, cap, k) {
    return h <= k ? h : k + (cap - k) * Math.tanh((h - k) / (cap - k));
  }
  // クラシックの葉の帯: 断面の山(q≈0.42)に載った葉の先だけを relief の手前で頭打ちにする。
  // 名前は帯の割り付けの報告(fitReport → app.js の BAND_JA)で使うので leafTongue のまま
  const classicLeafTongue = Object.defineProperty(function (s, w) {
    const [q0, q1] = CLASSIC.leafQ, b = classicBase(q0 + w * (q1 - q0)), hh = CLASSIC.leafH;
    return (classicKnee(b + hh * leafTongue(s, w), CLASSIC.cap, CLASSIC.knee) - b) / hh;
  }, 'name', { value: 'leafTongue' });

  const STYLES = {
    classic: {
      name: 'クラシック', en: 'Classic',
      desc: '玉縁・葉飾り・四隅の貝。金のフィラメントで美術館の額に',
      base: classicBase,
      bands: [
        { q0: 0.015, q1: 0.11, period: 1.25, h: 0.13, fn: beadReel },
        { q0: CLASSIC.leafQ[0], q1: CLASSIC.leafQ[1], period: 0.55, h: CLASSIC.leafH, fn: classicLeafTongue },
        { q0: 0.835, q1: 0.925, period: 2.2, h: 0.09, fn: rope },
      ],
      // cap: 貝の頂と脇の渦の玉だけを relief 比 cap の手前でなめらかに頭打ちにする(lift を少し下げて、貝の畝の明暗は残す)
      corner: { kind: 'shell', at: 0.30, R: 0.78, ribs: 13, h: 0.42, lift: 0.58, scrolls: true, cap: CLASSIC.cap },
      center: { kind: 'shell', R: 0.48, ribs: 11, h: 0.30, lift: 0.62, minLen: 3.2 },
    },
    baroque: {
      name: 'バロック', en: 'Baroque',
      desc: '重なり合うアカンサスの葉が角から辺の中央へ流れる深彫り。内側に真珠と卵鏃、外縁にねじり縁を重ね、四隅と辺の中央では葉と渦に抱かれた貝が枠の外へ張り出す',
      base: profileFrom([
        [0, 0.26], [0.045, 0.38, 'convex'], [0.09, 0.27, 'concave'], [0.105, 0.27], [0.225, 0.40, 'convex'], [0.245, 0.30, 'ogee'],
        // 葉の帯の地は低く(葉の谷を深く)。裏の溝(q 0.62〜0.72)の上だけは 0.44 を保つ
        [0.32, 0.38, 'convex'], [0.60, 0.44, 'ogee'], [0.73, 0.44], [0.765, 0.36, 'concave'],
        [0.80, 0.34], [0.87, 0.50, 'convex'], [0.94, 0.46], [1.0, 0.30, 'round'],
      ]),
      bands: [
        { q0: 0.01, q1: 0.085, period: 1.1, h: 0.11, fn: pearls },
        { q0: 0.105, q1: 0.225, period: 1.55, h: 0.13, fn: eggDartBaroque },
        { q0: 0.245, q1: 0.765, period: 1.05, h: 0.56, fn: baroqueLeafRun },
        { q0: 0.80, q1: 0.94, period: 1.15, h: 0.14, fn: baroqueGadroon },
      ],
      over: { reach: 0.34, base: 0.45 },
      corner: { kind: 'acanthus', at: 0.7, R: 0.62, ribs: 11, h: 0.6, lift: 0.42 },
      center: { kind: 'acanthus', R: 0.54, ribs: 9, h: 0.55, lift: 0.42, minLen: 2.6 },
    },
    deco: {
      name: 'アールデコ', en: 'Art Deco',
      desc: '段々に上がって下がるジッグラトの断面に、角の立った縦溝と3段重ねの山形。四隅は外へ一段張り出す段つきの角ブロックに放射(サンバースト)、辺の中央には柱を束ねた段状のキーストーン',
      // 段だけの断面(内から 3 段上がり、縦溝の面、山形の面、外へ 2 段下がる)
      base: (q) => q <= 0.08 ? 0.30 : q <= 0.16 ? 0.42 : q <= 0.24 ? 0.54 : q <= 0.60 ? 0.66 : q <= 0.87 ? 0.70 : q <= 0.935 ? 0.62 : 0.50,
      bands: [
        { q0: DECO.fluteQ[0], q1: DECO.fluteQ[1], period: 0.6, h: 0.12, fn: decoFlutes },
        { q0: DECO.chevQ[0], q1: DECO.chevQ[1], period: 1.5, h: 0.075, fn: decoChevron },
      ],
      crispQuads: true,
      over: { reach: DECO.out, base: 0.4 },      // 角ブロックとキーストーンが枠の外へ一段出る
      corner: { kind: 'decoBlock', h: 0.6, lift: 0.4 },
      center: { kind: 'decoKey', R: 0.4, h: 0.6, lift: 0.4, minLen: DECO.keyMin },
    },
    wa: {
      name: '青海波', en: 'Seigaiha',
      desc: '平らな面に青海波。和室や御朱印・色紙に',
      base: profileFrom([
        [0, 0.38], [0.06, 0.60, 'convex'], [0.12, 0.62], [0.14, 0.55, 'concave'], [0.86, 0.55],
        [0.88, 0.70, 'convex'], [0.94, 0.70], [1.0, 0.56, 'round'],
      ]),
      bands: [
        { q0: 0.15, q1: 0.85, period: 0.62, h: 0.10, fn: seigaiha },
      ],
      corner: null,
      center: null,
    },
    karakusa: {
      name: '唐草', en: 'Rinceau',
      desc: '連続する渦巻きと葉の帯。細い玉縁で上品に',
      base: profileFrom([
        [0, 0.40], [0.03, 0.50, 'convex'], [0.10, 0.50], [0.13, 0.42, 'concave'], [0.15, 0.40],
        [0.84, 0.46], [0.87, 0.62, 'convex'], [0.93, 0.66], [1.0, 0.52, 'round'],
      ]),
      bands: [
        { q0: 0.025, q1: 0.10, period: 1.2, h: 0.10, fn: pearls },
        { q0: 0.15, q1: 0.84, period: 1.45, h: 0.30, fn: rinceau },
        { q0: 0.875, q1: 0.94, period: 1.2, h: 0.08, fn: pearls },
      ],
      corner: { kind: 'rosette', at: 0.5, R: 0.3, h: 0.32, lift: 0.5 },
      center: null,
    },
    rococo: {
      name: 'ロココ', en: 'Rococo',
      desc: '四角い額の上に、小花を囲む面取りした C 字の渦と、小さな貝・葉の房が交互に並ぶ。角と辺の中央は、渦を従えた大きな貝が枠の外へ張り出す',
      base: profileFrom([
        [0, 0.34], [0.02, 0.47, 'convex'], [0.085, 0.47], [0.10, 0.41, 'concave'], [0.21, 0.42],
        [0.25, 0.47, 'convex'], [0.86, 0.48], [0.88, 0.44, 'concave'], [0.94, 0.60, 'convex'], [1.0, 0.46, 'round'],
      ]),
      bands: [
        { q0: 0.015, q1: 0.09, period: 1.3, h: 0.07, fn: pearls },
        { q0: 0.10, q1: 0.215, period: 0.95, h: 0.085, fn: rocoLeafEdge },
        { q0: ROCO_BAND.q0, q1: ROCO_BAND.q1, period: ROCO_BAND.period, h: 0.3, fn: rocoUnit },
      ],
      over: { reach: 0.34, base: 0.4 },          // 飾りが枠の外へ最大 0.32W はみ出す
      corner: { kind: 'rococo', at: 0.42, R: 0.82, h: 0.5, lift: 0.5 },
      center: { kind: 'cartouche', at: 0.86, R: 0.46, h: 0.47, lift: 0.5, minLen: 2.6 },
    },
    pop: {
      name: 'ぷっくり', en: 'Puffy',
      desc: '風船のような丸い枠に、ハートと花。チェキやパステルの写真に',
      base: popBase,
      bands: [
        { q0: POP.q0, q1: POP.q1, period: 1.6, h: POP.h, fn: popField },
      ],
      outline: ({ dc, Lo, W }) => { const n = Math.max(2, Math.round(Lo / (1.6 * W))); return 0.1 * W * (0.5 + 0.5 * Math.cos(TAU * dc / (Lo / n))); },
      corner: { kind: 'heart', flower: true, at: 0.5, R: 0.62, h: 0.45, lift: 0.5, buds: false, knee: true },
      center: null,
    },
    polaroid: {
      name: 'ポラロイド', en: 'Instant',
      desc: '平らな面と広い下の余白。ペンでタイトルや日付を書き込めます',
      flat: true, bottom: 1.6,
      base: () => 0.4, bands: [], corner: null, center: null,
    },
    gallery: {
      name: 'ギャラリー', en: 'Gallery',
      desc: '飾りのない細い額。写真がいちばん映える',
      base: profileFrom([
        [0, 0.55], [0.05, 0.62, 'convex'], [0.25, 0.62], [0.55, 0.85, 'convex'], [0.92, 0.85], [1.0, 0.72, 'round'],
      ]),
      bands: [],
      corner: null,
      center: null,
    },
  };

  // ---------------------------------------------------------------------------
  // 寸法の整理
  // ---------------------------------------------------------------------------
  function normalize(params) {
    let p = Object.assign({}, DEFAULTS, params || {});
    p.photoW = clamp(+p.photoW, 30, 420);
    p.photoH = clamp(+p.photoH, 30, 420);
    p.frameW = clamp(+p.frameW, 14, 70);
    p.relief = clamp(+p.relief, 6, 24);
    p.overlap = clamp(+p.overlap, 1, 10);
    p.clearance = clamp(+p.clearance, 0, 1.5);
    p.paper = clamp(+p.paper, 0.05, 3);
    p.cover = clamp(+p.cover, 0, 2);
    // 古い設定(皿の深さ stack を直接指定し、paper と cover が無い)はそのまま使う
    const legacy = params && params.stack != null && params.paper == null && params.cover == null;
    p.stack = clamp(legacy ? +params.stack : p.paper + p.cover, 0.2, 4);
    p.fit = clamp(+p.fit, -0.1, 0.3);
    p.res = clamp(+p.res, 0.2, 1.0);
    if (STYLES[p.style] && STYLES[p.style].res) p.res = Math.min(p.res, STYLES[p.style].res);   // 細かい彫りの様式は細かく刻む
    if (!STYLES[p.style]) p.style = 'classic';
    if (p.bed && !(params && (params.bedW || params.bedH))) { p.bedW = p.bedH = +p.bed; }
    p.bedW = clamp(+p.bedW || 256, 100, 600); p.bedH = clamp(+p.bedH || 256, 100, 600);
    p.bed = Math.min(p.bedW, p.bedH);           // 切り方は短い辺で決める(どの向きでも載る)
    return p;
  }

  function layout(p) {
    const W = p.frameW;
    const sw = p.photoW - 2 * p.overlap, sh = p.photoH - 2 * p.overlap;     // 窓(見える部分)
    const pocketW = p.photoW + 2 * p.clearance, pocketH = p.photoH + 2 * p.clearance;
    const st = STYLES[p.style] || {};
    const outerW = sw + 2 * W;
    // ポラロイド風: 下の余白を広く(全体の幅の 1/4 ほど)
    const E = st.flat ? Math.round(W * (st.bottom || 1.5)) : 0; // 下の余白は横幅の(1+bottom)倍
    const outerH = sh + 2 * W + E;
    const rimIn = p.overlap + p.clearance;                // 皿の縁の内側(v)
    const rimOut = W - TRAY.inset;                        // 裏ぶたの外周(v)
    const gc = (rimIn + rimOut) / 2 + 0.15 * (rimOut - rimIn);   // 溝の中心(外寄り)
    const gw = TRAY.tongueW + 2 * p.fit + TRAY.grooveExtra * 0;  // 溝の幅
    const groove = { v0: gc - gw / 2, v1: gc + gw / 2, depth: TRAY.tongueH + 0.3 };
    const tongue = { v0: gc - TRAY.tongueW / 2, v1: gc + TRAY.tongueW / 2, h: TRAY.tongueH };
    const trayT = TRAY.plate + p.stack;                   // 裏ぶたの縁の高さ
    return { W, E, sw, sh, a: sw / 2, b: sh / 2, outerW, outerH, pocketW, pocketH, rimIn, rimOut, groove, tongue, trayT };
  }

  // ---------------------------------------------------------------------------
  // 前枠の装飾面の高さ
  // ---------------------------------------------------------------------------
  function makeHeightField(p, L) {
    const st = STYLES[p.style];
    const W = L.W, H = p.relief;
    // 辺ごとの帯の割り付け: 帯の中心線での留めから留めまでの長さを、整数個で割る
    function fitBands(Ls) {
      return st.bands.map((b) => {
        const vc = (b.q0 + b.q1) / 2 * W;
        const bw = (b.q1 - b.q0) * W;
        const p0 = bw * b.period;
        const Lb = Ls + 2 * vc;
        const n = Math.max(1, Math.round(Lb / p0));
        return { b, vc, bw, per: Lb / n, n, stretch: (Lb / n) / p0 };
      });
    }
    const railFit = { h: fitBands(L.sw), v: fitBands(L.sh) };    // h: 上下の辺(長さ=窓の幅)、v: 左右の辺

    // 角飾り: 窓の角を原点に、外向き(p,q)。対角線に対して対称
    function cornerH(pc, qc) {
      const c = st.corner;
      if (!c) return 0;
      // 対角線の座標: along(外向き), across
      const al = (pc + qc) / Math.SQRT2, ac = (pc - qc) / Math.SQRT2;
      let h = 0;
      if (c.kind === 'shell') {
        const R = c.R * W;
        const cy = c.at * W * Math.SQRT2;
        h = shell(ac, al - cy, R, c.ribs);
        if (c.scrolls) {
          // 貝の両脇、辺に沿った位置に渦を置く(枠の外へはみ出さない)
          const sR = (c.bigScrolls ? 0.3 : 0.25) * W;
          const sp = W * 0.62, sq = -(c.bigScrolls ? 0.42 : 0.32) * W;
          h = Math.max(h, 0.85 * rosette(pc - sp, qc - sq, sR, 6), 0.85 * rosette(qc - sp, pc - sq, sR, 6));
        }
        if (c.cap) { const m = (c.cap - c.lift) / c.h; h = classicKnee(h, m, 0.9 * m); }   // クラシックだけ(cap を持つ様式)
      } else if (c.kind === 'rosette') {
        const d = c.at * W;
        h = rosette(pc - d, qc - d, c.R * W, 8);
      } else if (c.kind === 'heart') {
        // 対角線に沿って、外の角を向くハート
        h = c.flower ? puffFlower(ac, al - c.at * W * Math.SQRT2, c.R * W) : heart(ac / (c.R * W), (al - c.at * W * Math.SQRT2) / (c.R * W));
        if (c.buds) {
          const sp = 0.78 * W, sq = -0.18 * W, bR = 0.17 * W;
          h = Math.max(h, 0.8 * puffFlower(pc - sp, qc - sq, bR), 0.8 * puffFlower(qc - sp, pc - sq, bR));
        }
        if (c.knee) h = Math.max(0, popKnee(c.lift + c.h * h) - c.lift) / c.h;   // ぷっくり: 花の頂を帯と同じ頭打ちに
      } else if (c.kind === 'rococo') {
        // ロココ調の角: 対角線上に、お椀形で 7 本の太い畝の貝が枠の角から外へ張り出す。貝の両脇の下から、面取りした C 字の渦が
        //   外縁に沿って背を向けて出て、内へ巻く。根元に小花、そこから辺に沿って裂片のある葉と、渦の背から小葉。重なりは貝 > 渦 > 葉
        if (Math.min(pc, qc) < -1.4 * W) return 0;
        const cy = c.at * W * Math.SQRT2;
        const hs = rocoCupShell(ac, al - cy, c.R * W, 7, 1.12, 0.22 * W, c.h, 0.22);
        // 貝の両脇の渦: 凹みを貝へ向けた C。上端は貝の縁の下から出て、下端(根元の側)で内へ巻く
        const xs = Math.abs(ac);
        let ho = 0.72 * rocoScroll(xs - 0.4 * W, -(al - cy), 0.26 * W, 0.082 * W, -1.9, 1.75, 0.17 * W, 0.5, true);
        for (const P of [[pc, qc], [qc, pc]]) {
          let hl = 0.5 * rocoLeafAt(P[0], P[1], 0.17 * W, 0.37 * W, -Math.PI / 2 + 0.1, 0.88 * W, 0.15 * W, 0.25);
          hl = smax(hl, 0.45 * rocoLeafAt(P[0], P[1], 0.05 * W, 0.66 * W, -Math.PI / 2 + 0.22, 0.62 * W, 0.12 * W, -0.2), 0.03);
          hl = smax(hl, 0.42 * rocoLeafAt(P[0], P[1], 0.12 * W, 0.26 * W, -Math.PI / 2 - 0.05, 0.5 * W, 0.075 * W, -0.2), 0.03);   // 窓側の縁に沿う小葉
          ho = smax(ho, hl * (1 - smooth((ho - 0.02) / 0.2)), 0.03);
        }
        ho = smax(ho, 0.8 * rocoFlower(ac, al - 0.27 * W * Math.SQRT2, 0.17 * W), 0.03);
        h = rocoCap(smax(hs, ho * (1 - smooth((hs - 0.02) / 0.2)), 0.03), 0.86);
      } else if (c.kind === 'acanthus') {
        // バロックの角: 中央の貝を、辺に沿って伸びる大きなアカンサスの葉が両側から抱く
        const R = c.R * W;
        const cy = c.at * W * Math.SQRT2;
        h = baroqueFan(ac, al - cy, R, c.ribs, 0.22 * W, 0.8);
        for (const P of [[pc, qc], [qc, pc]]) {
          h = smax(h, 0.95 * baroqueLeaf(0.72 * W - P[0], P[1] - 0.5 * W, 1.2 * W, 0.34 * W, 0), 0.05);   // 貝の根元から辺に沿って内へ伸びる
        }
        // 貝の根元: 左右の巻き(渦)と、その間の玉
        for (const sg of [1, -1]) h = smax(h, 0.8 * cscroll(sg * ac - 0.2 * W, al - (cy - 0.1 * W), 0.15 * W, 0.06 * W, 0.15, 0.85, -1), 0.04);
        h = smax(h, 0.95 * puff(Math.hypot(ac, al - (cy - 0.12 * W)) / (0.13 * W)), 0.04);
        h = bqKnee(h, (0.985 - c.lift) / c.h);
      } else if (c.kind === 'decoBlock') {
        h = Math.max(0, (decoBlock(pc, qc, W) - c.lift) / c.h);
      }
      return h;
    }
    function centerH(x, y, Ls) {
      // x: 辺の中央からの距離(辺に沿って)、y: 窓の縁から外向き
      const c = st.center;
      if (!c) return 0;
      const R = c.R * W;
      if (c.kind === 'flower') return puffFlower(x, y - 0.5 * W, R);
      if (c.kind === 'decoKey') return Math.max(0, (decoKey(x, y, W) - c.lift) / c.h);
      if (c.kind === 'cartouche') {
        // ロココ調の中央: 帯の外縁の上に、外へ開くお椀形の貝(角の貝より一回り小さい)を冠のように載せる。
        //   貝の付け根から左右へ、外の縁の線に沿って葉を寝かせ、外へ少し反らせる(根元を広げて外縁と一体に見せる)。
        //   下の帯の飾り(( ✿ ) や継ぎ目の貝)はそのまま見せる
        const xs = Math.abs(x);
        if (xs > 0.75 * W || y < 0.6 * W) return 0;
        const y0 = c.at * W;
        const hs = rocoCupShell(x, y - y0, R, 7, 1.1, 0.14 * W, c.h);
        const hl = rocoLeafAt(xs, y, 0.05 * W, W - 0.015 * W, Math.PI / 2, 0.5 * W, 0.09 * W, -0.4);
        const hf = 0.62 * hl;
        return rocoCap(smax(hs, hf * (1 - smooth((hs - 0.02) / 0.2)), 0.03), 0.88);
      }
      if (c.kind === 'acanthus') {
        // バロックの中央: 貝を左右対称の葉が抱く。短い辺では、角との間に帯の葉が 1.5 枚ほど残るよう、抱く葉を短くする(短すぎれば省く)
        const y0 = 0.66 * W;
        let h = baroqueFan(x, y - y0, R, c.ribs, 0.16 * W, 0.45);
        const Lc = Ls ? Math.min(1.05 * W, Ls / 2 - 0.5 * W - R * 0.35 - 0.78 * W) : 1.05 * W;
        for (const sg of [1, -1]) {
          if (Lc > 0.35 * W) h = smax(h, 0.95 * baroqueLeaf(sg * x - R * 0.35, y - 0.5 * W, Lc, 0.33 * W * Math.min(1, 0.4 + 0.6 * Lc / (1.05 * W)), 0), 0.05);
          h = smax(h, 0.8 * cscroll(sg * x - 0.2 * W, y - (y0 - 0.1 * W), 0.14 * W, 0.055 * W, 0.15, 0.85, -1), 0.04);
        }
        h = smax(h, 0.95 * puff(Math.hypot(x, y - (y0 - 0.12 * W)) / (0.12 * W)), 0.04);   // 貝の根元の玉
        return bqKnee(h, (0.985 - c.lift) / c.h);
      }
      let h = shell(x, y - 0.18 * W, R, c.ribs);
      if (c.scrolls) {
        const sR = 0.22 * W;
        h = Math.max(h, 0.8 * rosette(x - R * 1.1, y - 0.42 * W, sR, 6), 0.8 * rosette(x + R * 1.1, y - 0.42 * W, sR, 6));
      }
      return h;
    }

    // rail: 'h' or 'v', u: 窓の角からの辺に沿った位置(0..Ls)、v: 窓の縁から外向き、(pc,qc): 近い角からの外向き座標
    return function height(R, u, v, Ls, pc, qc, vr) {
      if (vr === undefined) vr = v;
      const rail = R.kind;
      const up = [R.d[1], R.nrm[1]];         // 画面の上向きを、帯の (沿う, 外向き) で
      const qRaw = Math.max(0, v / W);
      const beyond = qRaw > 1;                 // 四角い枠の外(はみ出した飾りだけがある所)
      const q = Math.min(qRaw, 1);
      let z = beyond ? 0 : st.base(q);
      let orn = 0;
      const fits = railFit[rail];
      for (const f of fits) {
        const { b } = f;
        if (qRaw <= b.q0 || qRaw >= b.q1) continue;
        const w = (qRaw - b.q0) / (b.q1 - b.q0);
        const s = frac((u + f.vc) / f.per);
        orn += b.h * b.fn(s, w, { aspect: f.bw / f.per, k: Math.floor((u + f.vc) / f.per), n: f.n, up });
      }
      // 枠の外へ張り出す飾りの下は、台を低くして板に見せない
      const overLift = (lift) => st.over ? lerp(lift, Math.min(lift, st.over.base), smooth((qRaw - 0.92) / 0.2)) : lift;
      if (!beyond) z += orn;
      else if (orn > 0.02) z = st.over.base * (1 - 0.5 * clamp(qRaw - 1, 0, 1) / st.over.reach) * smooth((orn - 0.02) / 0.15) + orn;   // 枠の外は、外へ行くほど低い台に飾りが乗る(縁は丸く落ちる)
      if (st.corner) {
        const c = st.corner;
        const hc = cornerH(pc, qc);
        if (hc > 0) z = Math.max(z, lerp(z, overLift(c.lift) + c.h * hc, smooth(hc / 0.12)));
      }
      if (st.center && Ls > st.center.minLen * W) {
        const hc = centerH(u - Ls / 2, vr, Ls);
        if (hc > 0) z = Math.max(z, lerp(z, overLift(st.center.lift) + st.center.h * hc, smooth(hc / 0.12)));
      }
      // 内側の縁と外側の縁は、装飾を少し抑えて立ち上がりを素直に
      return z * H;
    };
  }

  // ---------------------------------------------------------------------------
  // 前枠: 断面のループを、留めで折れる額の周りに掃く(輪になったチューブ)
  // ---------------------------------------------------------------------------
  function buildFront(p, L) {
    const W = L.W, a = L.a, b = L.b;
    const hf = makeHeightField(p, L);
    const st = STYLES[p.style];
    // 上面の v のサンプル(外側 W → 内側 0)。帯の境目と溝の位置は必ず通す
    const vs = new Set();
    const n = Math.ceil(W / (p.res * 0.8));
    for (let i = 0; i <= n; i++) vs.add(+(W * i / n).toFixed(4));
    // はみ出し: 枠の外 X mm まで探して、飾りのある所だけ形を伸ばす(列ごとに長さ ext)
    const X = st.over ? st.over.reach * W : 0;
    if (X > 0) { const m = Math.ceil(X / (p.res * 0.8)); for (let i = 1; i <= m; i++) vs.add(+(W + X * i / m).toFixed(4)); }
    const topV = Array.from(vs).sort((x, y) => y - x);
    const g = L.groove;
    // ループ: [v, z or null(=上面)]
    const loop = [];
    loop.push([0, 0]);
    loop.push([g.v0, 0]); loop.push([g.v0, g.depth]); loop.push([g.v1, g.depth]); loop.push([g.v1, 0]);
    loop.push([W + X, 0]);
    for (const v of topV) loop.push([v, null]);
    const M = loop.length;

    // 辺: 窓の角 P0→P1(反時計回り)、d は辺の向き、nrm は外向き
    const rails = [
      { P0: [-a, -b], d: [1, 0], nrm: [0, -1], Ls: 2 * a, kind: 'h' },
      { P0: [a, -b], d: [0, 1], nrm: [1, 0], Ls: 2 * b, kind: 'v' },
      { P0: [a, b], d: [-1, 0], nrm: [0, 1], Ls: 2 * a, kind: 'h' },
      { P0: [-a, b], d: [0, -1], nrm: [-1, 0], Ls: 2 * b, kind: 'v' },
    ];
    // 輪郭(外の縁)のふくらみ。ふくらみは溝より外だけを引き伸ばす
    const vS = Math.min(W - 2, g.v1 + 1.5);
    function outlineAt(r, uW) {
      if (!st.outline) return 0;
      const dc = Math.min(uW + W, r.Ls + W - uW);          // 外の角からの距離
      return Math.max(0, st.outline({ uW, dc, dm: Math.abs(uW - r.Ls / 2), Ls: r.Ls, Lo: r.Ls + 2 * W, W }));
    }
    // 張り出し(角の立たない様式): 枠の外の列は、外の縁の点から、飾りの付け根(貝の要)を中心に放射する向きへ伸ばす。
    // 列が飾りの外形をほぼ直角に横切るので、輪郭が斜めの列の線で切れない。飾りから離れた所では辺に直角へ戻す。
    // 枠の外は高さ OV_THR の等高線を外形にし、それより薄い所を作らない
    const rayMode = X > 0 && !st.crispQuads;
    const OV_THR = 1.2;
    const hfR = (r, u, v) => {
      const x = r.P0[0] + r.d[0] * u + r.nrm[0] * v, y = r.P0[1] + r.d[1] * u + r.nrm[1] * v;
      return hf(r, u, clamp(v, 0, W + X), r.Ls, Math.abs(x) - a, Math.abs(y) - b, v);
    };
    const rayFeats = new Map();      // 辺ごとの放射の中心: { uo: 中心の辺に沿った位置, dO: 外の縁からの深さ, x0: 張り出しの横の広がり, side }
    if (rayMode) {
      for (const r of rails) {
        const fs = [];
        if (st.corner) {
          const oc = st.corner.at * W;
          fs.push({ uo: -oc, dO: W - oc, side: 1 }, { uo: r.Ls + oc, dO: W - oc, side: -1 });
        }
        if (st.center && r.Ls > st.center.minLen * W) {
          const hinge = (st.center.kind === 'acanthus' ? 0.66 : st.center.at) * W;
          fs.push({ uo: r.Ls / 2, dO: Math.max(W - hinge, 0.12 * W), side: 0 });
        }
        // 張り出しの横の広がり x0: 放射の列に沿って、枠のすぐ外に飾りがある所の、中心から最も遠い位置
        for (const f of fs) {
          f.x0 = 0;
          for (let x = 0.2; x < 2.5 * W; x += 0.4) {
            const uE = f.uo + (f.side || 1) * x;     // 角は辺の内側(中央寄り)へ、中央は片側だけ(左右対称)
            const th = Math.atan2(uE - f.uo, f.dO);
            let hit = false;
            for (const t of [0.4, 1.2, 2.4]) if (hfR(r, uE + t * Math.sin(th), W + t * Math.cos(th)) > OV_THR) { hit = true; break; }
            if (hit) f.x0 = x; else if (x > f.x0 + 0.3 * W) break;
          }
        }
        rayFeats.set(r, fs);
      }
    }
    // 列の外の縁での位置 uE に対する、枠の外へ伸ばす向き(外向きの法線からの角度、+ は辺の向き)
    function rayAngle(r, uE) {
      let th = 0;
      for (const f of rayFeats.get(r)) {
        const dx = uE - f.uo;
        // 角: 留めの側(中心より外)は放射のまま、内側は x0 を過ぎたらなめらかに直角へ戻す。中央: 両側とも
        const x = f.side === 0 ? Math.abs(dx) : f.side * dx;
        const w = x <= f.x0 + 1 ? 1 : 1 - smooth((x - f.x0 - 1) / (0.5 * W));
        th += Math.atan2(dx, f.dO) * w;
      }
      return th;
    }
    // 放射の中心が外の縁に近いと、列の向きが急に変わって枠の外で列の間が開く。中心の近くだけ列を細かくする
    // (向きの変化が 1 列あたり約 0.05rad 以下になるように)。辺の中央と角に対して対称な密度なので、列の並びも対称
    function raySpacing(r, Ua, Ub, N) {
      const dens = (uE) => {
        let d = 1;
        for (const f of rayFeats.get(r)) { const dx = uE - f.uo; d = Math.max(d, p.res * f.dO / (f.dO * f.dO + dx * dx) / 0.05); }
        return Math.min(d, 4);
      };
      const K = 8 * N, F = [0];
      let prev = dens(Ua(W));
      for (let k = 1; k <= K; k++) { const cur = dens(lerp(Ua(W), Ub(W), k / K)); F.push(F[k - 1] + (prev + cur) / 2); prev = cur; }
      const tot = F[K];
      if (tot <= K + 1e-9) return null;                 // どこも 1 なら、等間隔のまま
      const n = Math.max(4, Math.ceil(N * tot / K));
      const out = [];
      let k = 0;
      for (let i = 0; i < n; i++) {
        const target = tot * i / n;
        while (k < K - 1 && F[k + 1] < target) k++;
        out.push((k + (target - F[k]) / (F[k + 1] - F[k])) / K);
      }
      return out;
    }
    // 列: 辺ごとに「境界」(留め、または切り口)の間を補間する。境界は v → u の関数
    const cuts = (p._cuts) || { x: [], y: [] };
    const ring = [];        // { r, Ua, Ub, s, mark }
    for (const r of rails) {
      const along = r.d[0] !== 0 ? 'x' : 'y';
      const P0c = along === 'x' ? r.P0[0] : r.P0[1], dc = along === 'x' ? r.d[0] : r.d[1];
      const cs = cuts[along].map((c) => (c - P0c) / dc).filter((u) => u > 1 && u < r.Ls - 1).sort((x, y) => x - y);
      const st = [(v) => -v].concat(cs.map((c) => () => c), [(v) => r.Ls + v]);
      for (let k = 0; k < st.length - 1; k++) {
        const Ua = st[k], Ub = st[k + 1];
        const len = Math.max(Ub(0) - Ua(0), Ub(W) - Ua(W));
        const N = Math.max(4, Math.ceil(len / p.res));
        const last = k === st.length - 2;
        const ss = rayMode ? raySpacing(r, Ua, Ub, N) : null;
        if (ss) for (let i = 0; i < ss.length; i++) ring.push({ r, Ua, Ub, s: ss[i], mark: i === 0 && k > 0 ? 'start' : null });
        else for (let i = 0; i < N; i++) ring.push({ r, Ua, Ub, s: i / N, mark: i === 0 && k > 0 ? 'start' : null });
        if (!last) ring.push({ r, Ua, Ub, s: 1, mark: 'end' });   // 切り口: 同じ位置に end と次の start
      }
    }
    // 切り口があれば、最初の start から並べ直して部品に分ける
    const pieces = [];
    const firstStart = ring.findIndex((c) => c.mark === 'start');
    if (firstStart < 0) pieces.push({ cols: ring, closed: true });
    else {
      const rot = ring.slice(firstStart).concat(ring.slice(0, firstStart));
      let cur = [];
      for (const c of rot) {
        cur.push(c);
        if (c.mark === 'end') { pieces.push({ cols: cur, closed: false }); cur = []; }
      }
    }
    // 断面の三角形分割(切り口のふた)
    // 枠の外へはみ出す所の列の位置。角の立った様式(crispQuads)では、留めの列以外は外の縁から辺に直角に伸ばす
    // (斜めの列に沿って伸ばすと、張り出しの段が四角い切り欠きにならず面取りになる)
    const colU = (c, vv) => {
      const vk = st.crispQuads && vv > W && c.s > 0 ? W : vv;
      return lerp(c.Ua(vk), c.Ub(vk), c.s);
    };
    const overStats = { cols: 0, gaps: 0 };
    const meshes = pieces.map((pc) => {
      const pos = [];
      for (const c of pc.cols) {
        const r = c.r;
        // 輪郭のふくらみ: 外の縁での位置から決める(留めでは両側の辺で同じ値になる)
        const bulge = outlineAt(r, lerp(c.Ua(W), c.Ub(W), c.s));
        const k2 = (W + bulge - vS) / (W - vS);
        // この列で、飾りが枠の外へどこまで続くか
        let ext = 0;
        let ray = null;
        if (rayMode) {
          // 放射の列: 端から端まで調べて、最後に飾りがある所を二分法で詰める
          const uE = colU(c, W);
          const th = c.mark ? 0 : rayAngle(r, uE);
          const su = Math.sin(th), sv = Math.cos(th);
          const tMax = X / Math.max(sv, 0.55);
          const step = 0.25;
          let last = -1, gap = false, miss = 0;
          for (let t = step; t <= tMax + 1e-6; t += step) {
            const hit = hfR(r, uE + t * su, W + t * sv) > OV_THR;
            if (hit) { if (miss >= 2 && last > 0) gap = true; last = t; miss = 0; } else miss++;
          }
          ext = 0.3;
          if (last > 0) {
            let lo = last, hi = Math.min(last + step, tMax);
            if (hi > lo) for (let it = 0; it < 6; it++) { const m = (lo + hi) / 2; if (hfR(r, uE + m * su, W + m * sv) > OV_THR) lo = m; else hi = m; }
            ext = Math.max(0.3, lo);
            overStats.cols++;
            if (gap) overStats.gaps++;     // 途中で 0.5mm 以上途切れる列(その間は OV_THR の厚さで埋まる)
          }
          ray = { uE, su, sv };
        } else if (X > 0) {
          const step = 0.25;
          ext = st.crispQuads ? 0.02 : 0.3;     // crispQuads: 張り出しのない所で辺が 0.3mm 太らないように
          for (let vv = W + step; vv <= W + X + 1e-6; vv += step) {
            const uu = colU(c, vv);
            const xx = r.P0[0] + r.d[0] * uu + r.nrm[0] * vv, yy = r.P0[1] + r.d[1] * uu + r.nrm[1] * vv;
            if (hf(r, uu, vv, r.Ls, Math.abs(xx) - a, Math.abs(yy) - b, vv) > 0.6) ext = vv - W + step * 0.5; else break;
          }
          ext = Math.min(ext, X);
        }
        for (let j = 0; j < M; j++) {
          let [v, zf] = loop[j];
          let vr = v > vS ? vS + (v - vS) * k2 : v;     // 実際の位置
          let u;
          if (v > W && ray) {
            // 放射の列: 外の縁の点から、向き (su, sv) へ ext まで
            const t = (v - W) * ext / X;
            u = ray.uE + t * ray.su; vr = W + t * ray.sv; v = vr;
          } else {
            if (v > W) { vr = W + (v - W) * ext / X; v = vr; }
            u = colU(c, vr);
          }
          const x = r.P0[0] + r.d[0] * u + r.nrm[0] * vr;
          const y = r.P0[1] + r.d[1] * u + r.nrm[1] * vr;
          let z = zf;
          if (z === null) {
            // 彫りの壁が格子でギザギザにならないよう、まわりの4点もならして平均する(印刷の分解能より細かい段を消す)
            const at = (du, dv) => {
              const uu = u + du, vv = v + dv, vvr = vr + dv;
              const xx = r.P0[0] + r.d[0] * uu + r.nrm[0] * vvr, yy = r.P0[1] + r.d[1] * uu + r.nrm[1] * vvr;
              return hf(r, uu, clamp(vv, 0, W + X), r.Ls, Math.abs(xx) - a, Math.abs(yy) - b, vvr);
            };
            const e = p.res * 0.5;
            if (v > W) {
              // 枠の外: 飾りの高さ(最低 0.6 mm)。外の縁ぎりぎりは枠の高さを少しだけ延ばす
              // crispQuads: 張り出しは四角いので平均しない(外の角の頂点が、角の外の 0 を拾って垂れないように)
              const zo = st.crispQuads ? at(0, 0) : (2 * at(0, 0) + at(e, 0) + at(-e, 0)) / 4;
              z = Math.max(ray ? OV_THR : 0.6, zo, v - W < 0.3 ? hf(r, u, W, r.Ls, Math.abs(x) - a, Math.abs(y) - b, W) : 0);
            } else {
              z = (2 * at(0, 0) + at(e, 0) + at(-e, 0) + (v > e && v < W - e ? at(0, e) + at(0, -e) : 2 * at(0, 0))) / 6;
            }
          }
          pos.push(x, y, z);
        }
      }
      const cols = pc.cols.length;
      const idx = [];
      const span = pc.closed ? cols : cols - 1;
      for (let i = 0; i < span; i++) {
        const i2 = (i + 1) % cols;
        for (let j = 0; j < M; j++) {
          const j2 = (j + 1) % M;
          const A = i * M + j, B = i2 * M + j, C = i2 * M + j2, D = i * M + j2;
          // 角の立った様式: 四角形を、高さの差が小さい方の対角線で割る(斜めの格子でも壁がギザギザにならない)
          // 放射の列の枠の外の上面も同じ(四角形の向きが列ごとに変わるので、決まった対角線では左右の見え方がそろわない)
          //   放射の列では、高さの差が同じ(OV_THR で頭打ちの所など)なら、平面で短い方の対角線にする(左右の鏡像で同じ割り方になる)
          const rayQ = rayMode && loop[j][0] > W && loop[j2][0] > W && loop[j][1] === null && loop[j2][1] === null;
          let split = false;
          if (st.crispQuads) split = Math.abs(pos[A * 3 + 2] - pos[C * 3 + 2]) > Math.abs(pos[B * 3 + 2] - pos[D * 3 + 2]) + 1e-6;
          else if (rayQ) {
            const dz = Math.abs(pos[A * 3 + 2] - pos[C * 3 + 2]) - Math.abs(pos[B * 3 + 2] - pos[D * 3 + 2]);
            const l2 = (P, Q) => (pos[P * 3] - pos[Q * 3]) ** 2 + (pos[P * 3 + 1] - pos[Q * 3 + 1]) ** 2;
            split = Math.abs(dz) > 1e-4 ? dz > 0 : l2(A, C) > l2(B, D) + 1e-9;
          }
          if (split) idx.push(A, B, D, B, C, D);
          else idx.push(A, B, C, A, C, D);
        }
      }
      const mesh = { positions: new Float32Array(pos), indices: new Uint32Array(idx) };
      if (!pc.closed) {
        // ふたの向きは、辺の向きと合う方を選ぶ
        const tri = (ci, rev) => {
          const base = ci * M;
          const r = pc.cols[ci].r;
          const poly = loop.map((_, j) => { const k = (base + j) * 3; return [(pos[k] - r.P0[0]) * r.nrm[0] + (pos[k + 1] - r.P0[1]) * r.nrm[1], pos[k + 2]]; });
          const out = [];
          for (const [p0, p1, p2] of earcut(poly)) out.push(...(rev ? [base + p0, base + p2, base + p1] : [base + p0, base + p1, base + p2]));
          return out;
        };
        let best = null;
        for (const rev of [false, true]) {
          const m = { positions: mesh.positions, indices: new Uint32Array(idx.concat(tri(0, rev), tri(cols - 1, !rev))) };
          if (checkManifold(m).badEdges === 0) { best = m; break; }
          best = best || m;
        }
        mesh.indices = best.indices;
      }
      if (signedVolume(mesh) < 0) flip(mesh);
      return mesh;
    });
    const mesh = meshes[0];
    // 溝の上に残る肉厚(薄いと割れる)
    let minAbove = Infinity;
    for (const r of rails) for (let k = 0; k <= 20; k++) {
      const u = r.Ls * k / 20;
      for (const v of [g.v0, (g.v0 + g.v1) / 2, g.v1]) {
        const x = r.P0[0] + r.d[0] * u + r.nrm[0] * v, y = r.P0[1] + r.d[1] * u + r.nrm[1] * v;
        minAbove = Math.min(minAbove, hf(r, u, v, r.Ls, Math.abs(x) - a, Math.abs(y) - b) - g.depth);
      }
    }
    if (rayMode) p._overStats = overStats;     // 確認用: 張り出しのある列の数と、途中で途切れる列の数
    return { mesh, meshes, minAbove, styleName: st.name };
  }

  // ポラロイド風の前枠: 平らな板に窓。裏に溝。セルで作る
  function buildFlatFront(p, L) {
    const W = L.W, a = L.a, b = L.b, g = L.groove;
    const T = clamp(p.relief * 0.4, 3.6, 6);
    const B = { x0: -a - W, x1: a + W, y0: -b - W - L.E, y1: b + W };
    const xsSet = new Set([B.x0, B.x1, -a, a, -(a + g.v0), a + g.v0, -(a + g.v1), a + g.v1]);
    const ysSet = new Set([B.y0, B.y1, -b, b, -(b + g.v0), b + g.v0, -(b + g.v1), b + g.v1]);
    const { pieceAt, count } = makeSplitter(p._cuts || { x: [], y: [] }, B, xsSet, ysSet);
    const xs = Array.from(xsSet).filter((x) => x >= B.x0 && x <= B.x1).sort((x, y) => x - y);
    const ys = Array.from(ysSet).filter((y) => y >= B.y0 && y <= B.y1).sort((x, y) => x - y);
    const cellAt = (x, y) => {
      const ax = Math.abs(x), ay = Math.abs(y);
      if (ax < a && ay < b) return null;
      const inOuter = ax < a + g.v1 && ay < b + g.v1, inInner = ax < a + g.v0 && ay < b + g.v0;
      return inOuter && !inInner ? [g.depth, T] : [0, T];
    };
    const meshes = [];
    for (let k = 0; k < count; k++) {
      const m = cellMesh(xs, ys, (x, y) => (pieceAt(x, y) === k ? cellAt(x, y) : null));
      if (m.indices.length) meshes.push(m);
    }
    return { mesh: meshes[0], meshes, minAbove: T - g.depth, styleName: STYLES[p.style].name };
  }

  // ---------------------------------------------------------------------------
  // 2.5D のセル(直交格子)から、閉じたメッシュを作る。
  // 各セルは [下, 上] の区間を1つ持つ(null は空)
  // ---------------------------------------------------------------------------
  function cellMesh(xs, ys, cellFn) {
    const nx = xs.length - 1, ny = ys.length - 1;
    const cell = [];
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      cell.push(cellFn((xs[i] + xs[i + 1]) / 2, (ys[j] + ys[j + 1]) / 2, i, j));
    }
    const C = (i, j) => (i < 0 || j < 0 || i >= nx || j >= ny ? null : cell[j * nx + i]);
    // 節点ごとの z の段
    const levels = new Map();
    const nodeKey = (i, j) => j * (nx + 1) + i;
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
      const set = new Set();
      for (const [di, dj] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) {
        const c = C(i + di, j + dj);
        if (c) { set.add(c[0]); set.add(c[1]); }
      }
      if (set.size) levels.set(nodeKey(i, j), Array.from(set).sort((x, y) => x - y));
    }
    const pos = [], idx = [];
    const vmap = new Map();
    function V(i, j, z) {
      const k = nodeKey(i, j) + ':' + z.toFixed(5);
      let id = vmap.get(k);
      if (id === undefined) { id = pos.length / 3; pos.push(xs[i], ys[j], z); vmap.set(k, id); }
      return id;
    }
    function quadUp(i0, j0, i1, j1, z, up) {
      const a = V(i0, j0, z), b = V(i1, j0, z), c = V(i1, j1, z), d = V(i0, j1, z);
      if (up) idx.push(a, b, c, a, c, d); else idx.push(a, c, b, a, d, c);
    }
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const c = C(i, j);
      if (!c) continue;
      quadUp(i, j, i + 1, j + 1, c[1], true);
      quadUp(i, j, i + 1, j + 1, c[0], false);
    }
    // 壁: 節点 n1→n2 の辺で、solid側から見た外向き。区間 [z0,z1]
    function wall(n1, n2, z0, z1) {
      const L1 = levels.get(nodeKey(n1[0], n1[1])).filter((z) => z >= z0 && z <= z1);
      const L2 = levels.get(nodeKey(n2[0], n2[1])).filter((z) => z >= z0 && z <= z1);
      // n1 と n2 の縦の鎖をジッパーで三角形に(外向きは n1→n2 を右手に見て)
      let p = 0, q = 0;
      while (p < L1.length - 1 || q < L2.length - 1) {
        const a = V(n1[0], n1[1], L1[p]), b = V(n2[0], n2[1], L2[q]);
        if (q < L2.length - 1 && (p >= L1.length - 1 || L2[q + 1] <= L1[p + 1])) {
          const c = V(n2[0], n2[1], L2[q + 1]);
          idx.push(a, b, c); q++;
        } else {
          const c = V(n1[0], n1[1], L1[p + 1]);
          idx.push(a, b, c); p++;
        }
      }
    }
    function diff(A, B) {      // A − B の区間
      if (!A) return [];
      if (!B) return [A];
      const out = [];
      if (B[0] > A[0]) out.push([A[0], Math.min(A[1], B[0])]);
      if (B[1] < A[1]) out.push([Math.max(A[0], B[1]), A[1]]);
      return out.filter((r) => r[1] - r[0] > 1e-6);
    }
    // x 方向の辺(縦の線 i で、セル (i-1,j) と (i,j) の間)
    for (let j = 0; j < ny; j++) for (let i = 0; i <= nx; i++) {
      const Lc = C(i - 1, j), Rc = C(i, j);
      for (const r of diff(Lc, Rc)) wall([i, j], [i, j + 1], r[0], r[1]);       // 左が solid、+x を向く
      for (const r of diff(Rc, Lc)) wall([i, j + 1], [i, j], r[0], r[1]);       // 右が solid、−x を向く
    }
    for (let i = 0; i < nx; i++) for (let j = 0; j <= ny; j++) {
      const Dc = C(i, j - 1), Uc = C(i, j);
      for (const r of diff(Dc, Uc)) wall([i + 1, j], [i, j], r[0], r[1]);       // 下が solid、+y を向く
      for (const r of diff(Uc, Dc)) wall([i, j], [i + 1, j], r[0], r[1]);
    }
    const mesh = { positions: new Float32Array(pos), indices: new Uint32Array(idx) };
    if (signedVolume(mesh) < 0) flip(mesh);
    return mesh;
  }

  // 分割の道具: 切り口 tc の両側を、T 字のツメでかみ合う部品に分ける。格子の区切りを xsSet/ysSet に足す
  function makeSplitter(tc, B, xsSet, ysSet) {
    // 分割: 切り口は T 字のツメでかみ合わせる(ツメは「小さい番号」側から出る)
    const G = 0.15, TAB = { nw: 6, nl: 4, hw: 13, hl: 5 };
    function tabsFor(cut, lo, hi, others) {
      // 切り口の線に沿って、ほかの切り口の間の区間ごとに1つ
      const stops = [lo].concat(others.filter((o) => o > lo && o < hi), [hi]).sort((x, y) => x - y);
      const out = [];
      for (let k = 0; k < stops.length - 1; k++) if (stops[k + 1] - stops[k] > 40) out.push((stops[k] + stops[k + 1]) / 2);
      return out;
    }
    // 軸 X の切り口 c(x=c の線)。ツメ: 首 [c, c+nl]×[t±nw/2]、頭 [c+nl, c+nl+hl]×[t±hw/2]
    function tabRects(c, ts, grow) {
      const r = [];
      for (const t of ts) {
        r.push([c - G, t - TAB.nw / 2 - grow, c + TAB.nl + grow, t + TAB.nw / 2 + grow]);
        r.push([c + TAB.nl - grow, t - TAB.hw / 2 - grow, c + TAB.nl + TAB.hl + grow, t + TAB.hw / 2 + grow]);
      }
      return r;
    }
    const xcuts = tc.x.map((c) => ({ c, ts: tabsFor(c, B.y0, B.y1, tc.y) }));
    const ycuts = tc.y.map((c) => ({ c, ts: tabsFor(c, B.x0, B.x1, tc.x) }));
    for (const k of xcuts) {
      xsSet.add(k.c - G / 2); xsSet.add(k.c + G / 2);
      for (const g of [0, G]) for (const r of tabRects(k.c, k.ts, g)) { xsSet.add(r[0]); xsSet.add(r[2]); ysSet.add(r[1]); ysSet.add(r[3]); }
    }
    for (const k of ycuts) {
      ysSet.add(k.c - G / 2); ysSet.add(k.c + G / 2);
      for (const g of [0, G]) for (const r of tabRects(k.c, k.ts, g)) { ysSet.add(r[0]); ysSet.add(r[2]); xsSet.add(r[1]); xsSet.add(r[3]); }
    }
    // 点の側: 0 = 小さい側、1 = 大きい側、-1 = すき間
    function side(u, w, k) {
      const inTab = tabRects(k.c, k.ts, 0).some((r) => u > r[0] && u < r[2] && w > r[1] && w < r[3]);
      if (inTab) return 0;
      const inGrow = tabRects(k.c, k.ts, G).some((r) => u > r[0] && u < r[2] && w > r[1] && w < r[3]);
      if (u < k.c - G / 2) return 0;
      if (u > k.c + G / 2 && !inGrow) return 1;
      return -1;
    }
    function pieceAt(x, y) {
      let ix = 0, iy = 0;
      for (const k of xcuts) { const sd = side(x, y, k); if (sd < 0) return -1; ix += sd; }
      for (const k of ycuts) { const sd = side(y, x, k); if (sd < 0) return -1; iy += sd; }
      return iy * (xcuts.length + 1) + ix;
    }
    return { pieceAt, count: (xcuts.length + 1) * (ycuts.length + 1) };
  }

  // ---------------------------------------------------------------------------
  // 裏ぶた: 写真の皿・前枠の溝に入る舌・スタンド受け・壁掛け穴
  // ---------------------------------------------------------------------------
  function buildTray(p, L) {
    const W = L.W, a = L.a, b = L.b;
    const ox = a + L.rimOut, oy = b + L.rimOut;        // 裏ぶたの外形(半分)
    const px = L.pocketW / 2, py = L.pocketH / 2;
    const T = L.trayT;
    const tg = L.tongue;
    // 舌は四辺に、留めの手前で切った区間を2本ずつ(取り外しやすく、角で突き当たらない)
    const tIn = { x: a + tg.v0, y: b + tg.v0 }, tOut = { x: a + tg.v1, y: b + tg.v1 };
    const feats = [];      // 矩形 [x0,y0,x1,y1, kind]
    const xsSet = new Set([-ox, ox, -px, px, -tIn.x, tIn.x, -tOut.x, tOut.x]);
    const ysSet = new Set([-oy, oy, -py, py, -tIn.y, tIn.y, -tOut.y, tOut.y]);
    // 舌の切れ目(各辺の 1/2 の位置と角の手前)
    // 短い辺は舌を1本に
    const gaps = (t) => (t > 26 ? [-t + 6, -8, 8, t - 6] : [-t + 4, 0, 0, t - 4]);
    const gapX = gaps(tIn.x), gapY = gaps(tIn.y);
    for (const g of gapX) xsSet.add(g);
    for (const g of gapY) ysSet.add(g);
    const inTongueX = (x) => (x > gapX[0] && x < gapX[1]) || (x > gapX[2] && x < gapX[3]);
    const inTongueY = (y) => (y > gapY[0] && y < gapY[1]) || (y > gapY[2] && y < gapY[3]);

    // 壁掛け穴(雫形の鍵穴): 上辺の中央と左辺の中央(縦横どちらでも掛けられる)
    // 丸い口(φ8.5)から頭を入れ、上へずらす。首の溝は先へ行くほど細くなり(幅 4 → 1.4)、
    // 釘やネジの軸が溝に食い込んで真ん中で止まるので、左右にぐらつかない。
    // 裏側には頭が入る空洞(幅 9)を、溝の先まで丸く彫る。
    const holes = [];
    const rimMid = (L.rimIn + L.rimOut) / 2;
    const KH = { r: 4.25, len: 11, w0: 2.0, w1: 0.7, cav: 4.5, step: 0.25 };
    function keyhole(cx, cy, dir) {
      // dir: 首の伸びる向き [dx, dy](単位ベクトル)。口の中心は (cx, cy) から首と逆へ len/2
      const m = [cx - dir[0] * KH.len / 2, cy - dir[1] * KH.len / 2];
      const loc = (x, y) => {
        const dx = x - m[0], dy = y - m[1];
        return [dx * dir[0] + dy * dir[1], -dx * dir[1] + dy * dir[0]];   // [首に沿って, 横]
      };
      const half = (t) => KH.w0 + (KH.w1 - KH.w0) * Math.min(1, Math.max(0, t / KH.len));
      return {
        dir, c: [cx, cy],
        through(x, y) {
          const [t, n] = loc(x, y);
          if (t * t + n * n < KH.r * KH.r) return true;
          if (t >= 0 && t <= KH.len && Math.abs(n) < half(t)) return true;
          const e = t - KH.len;   // 先端は丸く
          return e > 0 && e * e + n * n < KH.w1 * KH.w1;
        },
        cavity(x, y) {
          const [t, n] = loc(x, y);
          if (t >= 0 && t <= KH.len && Math.abs(n) < KH.cav) return true;
          const e = t - KH.len;
          return e > 0 && e * e + n * n < KH.cav * KH.cav;
        },
        box: [Math.min(m[0], m[0] + dir[0] * KH.len) - KH.cav - 0.5, Math.min(m[1], m[1] + dir[1] * KH.len) - KH.cav - 0.5,
          Math.max(m[0], m[0] + dir[0] * KH.len) + KH.cav + 0.5, Math.max(m[1], m[1] + dir[1] * KH.len) + KH.cav + 0.5],
      };
    }
    if (p.hanger) {
      // 上辺の中央(写真が縦向き)— 首は上へ
      holes.push(keyhole(0, b + rimMid - 1.5, [0, 1]));
      // 左辺の中央(横向きに回して掛けるとき上になる)— 首は外側(−x)へ
      holes.push(keyhole(-(a + rimMid - 1.5), 0, [-1, 0]));
      // 曲線を細かい格子で拾う(0.25 mm。印刷では見えない段差)
      for (const h of holes) {
        for (let x = h.box[0]; x <= h.box[2]; x += KH.step) xsSet.add(Math.round(x * 1000) / 1000);
        for (let y = h.box[1]; y <= h.box[3]; y += KH.step) ysSet.add(Math.round(y * 1000) / 1000);
        // 首の溝の横方向はさらに細かく(先細りをなめらかに)
        const vert = h.dir[0] === 0, c0 = vert ? h.c[0] : h.c[1];
        for (let n = -KH.w0 - 0.2; n <= KH.w0 + 0.2; n += 0.1) (vert ? xsSet : ysSet).add(Math.round((c0 + n) * 1000) / 1000);
      }
    }
    // スタンド受け: 下辺の中央(縦)、右辺の中央(横)
    const sockets = [];
    if (p.stand) {
      const sw = STAND.thick + 2 * STAND.slotFit, sl = STAND.tab + 2 * STAND.slotFit;
      const e0 = 10;     // 裏ぶたの下端から
      sockets.push([-sw / 2, -oy - L.E + e0, sw / 2, -oy - L.E + e0 + sl]);
      sockets.push([ox - e0 - sl, -sw / 2, ox - e0, sw / 2]);
    }
    for (const r of sockets) { xsSet.add(r[0]); xsSet.add(r[2]); ysSet.add(r[1]); ysSet.add(r[3]); }
    const inR = (x, y, r) => x > r[0] && x < r[2] && y > r[1] && y < r[3];

    const B = { x0: -ox, x1: ox, y0: -oy - L.E, y1: oy };
    const { pieceAt, count: nSplit } = makeSplitter(p._trayCuts || { x: [], y: [] }, B, xsSet, ysSet);
    ysSet.add(B.y0);
    const xs = Array.from(xsSet).filter((x) => x >= B.x0 && x <= B.x1).sort((x, y) => x - y);
    const ys = Array.from(ysSet).filter((y) => y >= B.y0 && y <= B.y1).sort((x, y) => x - y);

    const cellAt = (x, y) => {
      if (x < B.x0 || x > B.x1 || y < B.y0 || y > B.y1) return null;
      let top = (Math.abs(x) < px && Math.abs(y) < py) ? TRAY.plate : T;
      // 舌
      const ax = Math.abs(x), ay = Math.abs(y);
      const onTongueV = ax > tIn.x && ax < tOut.x && ay < tIn.y && inTongueY(y);     // 左右の辺
      const onTongueH = ay > tIn.y && ay < tOut.y && ax < tIn.x && inTongueX(x);     // 上下の辺
      if (onTongueV || onTongueH) top = T + tg.h;
      let bot = 0;
      for (const h of holes) {
        if (x < h.box[0] || x > h.box[2] || y < h.box[1] || y > h.box[3]) continue;
        if (h.through(x, y)) return null;
        if (h.cavity(x, y)) top = Math.min(top, TRAY.lip);
      }
      for (const r of sockets) if (inR(x, y, r)) bot = STAND.tabDepth;
      if (top - bot < 0.4) return null;
      return [bot, top];
    };
    const meshes = [];
    for (let k = 0; k < nSplit; k++) {
      meshes.push(cellMesh(xs, ys, (x, y) => (pieceAt(x, y) === k ? cellAt(x, y) : null)));
    }
    return { mesh: meshes.filter(Boolean)[0], meshes: meshes.filter((m) => m.indices.length), size: [2 * ox, 2 * oy + L.E] };
  }

  // ---------------------------------------------------------------------------
  // スタンド: 平らに刷る三角の脚。ツメを裏ぶたの受けに差す
  // ---------------------------------------------------------------------------
  function buildStand(p, L) {
    const th = STAND.tilt * Math.PI / 180;
    const Hs = Math.min(L.outerH, L.outerW) * 0.55 + 10;        // 脚の長さ(裏ぶたに沿って)
    const e0 = 10 - 0.0;
    const u = [Math.sin(th), Math.cos(th)], nb = [Math.cos(th), -Math.sin(th)];   // 上向き、後ろ向き
    const A = [0, 0], B = [Hs * u[0], Hs * u[1]];
    const C = [Hs * 0.5, 0];
    const t0 = [e0 * u[0], e0 * u[1]], t1 = [(e0 + STAND.tab) * u[0], (e0 + STAND.tab) * u[1]];
    const d = STAND.tabDepth - 0.2;
    const poly = [A, C, B, t1, [t1[0] - d * nb[0], t1[1] - d * nb[1]], [t0[0] - d * nb[0], t0[1] - d * nb[1]], t0];
    // 肉抜き穴は無し(強さ優先)。厚み方向に押し出す
    return { mesh: extrude(poly, STAND.thick), poly };
  }

  // 単純多角形を三角形に(耳切り)
  function earcut(poly) {
    const n = poly.length;
    let area = 0;
    for (let i = 0; i < n; i++) { const [x1, y1] = poly[i], [x2, y2] = poly[(i + 1) % n]; area += x1 * y2 - x2 * y1; }
    const idx = []; for (let i = 0; i < n; i++) idx.push(i);
    if (area < 0) idx.reverse();
    const tris = [];
    const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    let guard = 0;
    while (idx.length > 3 && guard++ < 10000) {
      let cut = false;
      for (let k = 0; k < idx.length; k++) {
        const i0 = idx[(k + idx.length - 1) % idx.length], i1 = idx[k], i2 = idx[(k + 1) % idx.length];
        const a = poly[i0], b = poly[i1], c = poly[i2];
        if (cross(a, b, c) <= 1e-9) continue;
        let inside = false;
        for (const j of idx) {
          if (j === i0 || j === i1 || j === i2) continue;
          const pt = poly[j];
          if (cross(a, b, pt) >= 0 && cross(b, c, pt) >= 0 && cross(c, a, pt) >= 0) { inside = true; break; }
        }
        if (inside) continue;
        tris.push([i0, i1, i2]); idx.splice(k, 1); cut = true; break;
      }
      if (!cut) {
        // 行き詰まったら(一直線に並んだ点・わずかな自己交差)、いちばん「凸」な点を切って続ける。
        // 面積ゼロの三角形が混じっても、辺のつながりは閉じたまま
        let best = 0, bv = -Infinity;
        for (let k = 0; k < idx.length; k++) {
          const v = cross(poly[idx[(k + idx.length - 1) % idx.length]], poly[idx[k]], poly[idx[(k + 1) % idx.length]]);
          if (v > bv) { bv = v; best = k; }
        }
        tris.push([idx[(best + idx.length - 1) % idx.length], idx[best], idx[(best + 1) % idx.length]]);
        idx.splice(best, 1);
      }
    }
    if (idx.length === 3) tris.push([idx[0], idx[1], idx[2]]);
    return tris;
  }
  function extrude(poly, h) {
    const n = poly.length;
    const pos = [];
    for (const [x, y] of poly) pos.push(x, y, 0);
    for (const [x, y] of poly) pos.push(x, y, h);
    const idx = [];
    for (const [a, b, c] of earcut(poly)) { idx.push(a + n, b + n, c + n); idx.push(a, c, b); }
    let area = 0;
    for (let i = 0; i < n; i++) { const [x1, y1] = poly[i], [x2, y2] = poly[(i + 1) % n]; area += x1 * y2 - x2 * y1; }
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      if (area > 0) idx.push(i, j, j + n, i, j + n, i + n); else idx.push(i, j + n, j, i, i + n, j + n);
    }
    const mesh = { positions: new Float32Array(pos), indices: new Uint32Array(idx) };
    if (signedVolume(mesh) < 0) flip(mesh);
    return mesh;
  }

  // ---------------------------------------------------------------------------
  function signedVolume(m) {
    const P = m.positions, I = m.indices;
    let v = 0;
    for (let t = 0; t < I.length; t += 3) {
      const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
      v += P[a] * (P[b + 1] * P[c + 2] - P[b + 2] * P[c + 1]) - P[a + 1] * (P[b] * P[c + 2] - P[b + 2] * P[c]) + P[a + 2] * (P[b] * P[c + 1] - P[b + 1] * P[c]);
    }
    return v / 6;
  }
  function flip(m) {
    const I = m.indices;
    for (let t = 0; t < I.length; t += 3) { const k = I[t + 1]; I[t + 1] = I[t + 2]; I[t + 2] = k; }
  }
  function checkManifold(m) {
    const I = m.indices;
    const edges = new Map();
    const key = (a, b) => a * 4194304 + b;
    for (let t = 0; t < I.length; t += 3) for (let e = 0; e < 3; e++) {
      const k = key(I[t + e], I[t + (e + 1) % 3]);
      edges.set(k, (edges.get(k) || 0) + 1);
    }
    let bad = 0;
    for (const [k, n] of edges) {
      const a = Math.floor(k / 4194304), b = k % 4194304;
      if (n !== 1 || edges.get(key(b, a)) !== 1) bad++;
    }
    return { badEdges: bad, triangles: I.length / 3, volume: signedVolume(m) };
  }
  function bbox(m) {
    const P = m.positions;
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < P.length; i += 3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], P[i + k]); hi[k] = Math.max(hi[k], P[i + k]); }
    return { lo, hi };
  }

  // 割り付けの報告(UIで「何個で割ったか」を見せる)
  function fitReport(p, L) {
    const st = STYLES[p.style];
    const W = L.W;
    return st.bands.map((b) => {
      const vc = (b.q0 + b.q1) / 2 * W, bw = (b.q1 - b.q0) * W, p0 = bw * b.period;
      const r = (Ls) => { const Lb = Ls + 2 * vc; const n = Math.max(1, Math.round(Lb / p0)); return { n, stretch: Lb / n / p0 }; };
      return { name: b.fn.name, h: r(L.sw), v: r(L.sh) };
    });
  }

  // ベッドに載らないとき、どこで切るか。前枠は辺の中央を境に左右対称に、主な文様の継ぎ目(周期の境目)へ寄せて
  // 四隅を避ける。切る本数が奇数なら真ん中の1本は辺の中央。裏ぶたは前枠の切り口から少しずらす(継ぎ目を重ねない)
  function planCuts(p, L) {
    const lim = p.bed - 8;
    const st = STYLES[p.style];
    const W = L.W;
    const major = st.bands.slice().sort((x, y) => (y.q1 - y.q0) - (x.q1 - x.q0))[0];
    function along(Ls, half, count) {
      // 窓の角を u=0 とした辺の上の候補点 → 中心からの座標(x または y)
      let cands = [];
      if (major) {
        const vc = (major.q0 + major.q1) / 2 * W, bw = (major.q1 - major.q0) * W;
        const p0 = bw * major.period, Lb = Ls + 2 * vc, n = Math.max(1, Math.round(Lb / p0)), per = Lb / n;
        for (let k = 0; k <= n; k++) cands.push(k * per - vc);
      } else {
        for (let u = 0; u <= Ls; u += 0.5) cands.push(u);
      }
      const centerOn = st.center && Ls > st.center.minLen * W;
      const keepOut = centerOn ? st.center.R * W * 1.1 + 0.3 * W + 2 : 0;
      const ok = (u) => u > 1.2 * W && u < Ls - 1.2 * W && Math.abs(u - Ls / 2) >= keepOut;
      cands = cands.filter(ok);
      if (!cands.length) {
        // 模様の継ぎ目に良い場所が無いときは、中央飾りを避けて、それも無理なら中央飾りの真ん中で切る
        for (let u = 0; u <= Ls; u += 0.5) if (ok(u)) cands.push(u);
        if (!cands.length) cands = [Ls / 2];
      }
      // 切り口は辺の中央に対して左右対称に置く。本数が奇数なら、真ん中の1本は辺の中央(中央飾りの真ん中)
      const out = [];
      const low = cands.filter((u) => u < Ls / 2 - 1);
      for (let i = 1; i <= Math.floor(count / 2); i++) {
        const want = Ls * i / (count + 1);
        let best = null;
        for (const u of low) if (best === null || Math.abs(u - want) < Math.abs(best - want)) best = u;
        if (best !== null && !out.includes(best)) out.push(best, Ls - best);
      }
      if (count % 2) out.push(Ls / 2);
      return out.map((u) => u - half);
    }
    // 模様の継ぎ目に寄せると区間が延びることがあるので、全部の区間が載るまで切る数を増やす
    function fitAlong(Ls, half, ext, n0) {
      if (!n0) return [];
      let cs = [];
      for (let n = n0; n < n0 + 6; n++) {
        cs = along(Ls, half, n);
        const edges = [-ext - 4].concat(cs.slice().sort((x, y) => x - y), [ext + 4]);
        let ok = true;
        for (let i = 0; i < edges.length - 1; i++) if (edges[i + 1] - edges[i] > lim) ok = false;
        if (ok) return cs;
      }
      return cs;
    }
    const ovr = st.over ? 2 * st.over.reach * W : 0;     // はみ出す飾りの分
    const nx = Math.max(0, Math.ceil((L.outerW + ovr) / lim) - 1), ny = Math.max(0, Math.ceil((L.outerH + ovr) / lim) - 1);
    // 平らな前枠(ポラロイド風)は模様が無いので、下の余白も含めた全体を等分する
    function even(lo, hi, n) { const t = []; for (let i = 1; i <= n; i++) t.push(lo + (hi - lo) * i / (n + 1)); return t; }
    const front = st.flat
      ? { x: even(-L.a - W, L.a + W, nx), y: even(-L.b - W - L.E, L.b + W, ny) }
      : { x: fitAlong(L.sw, L.a, (L.outerW + ovr) / 2, nx), y: fitAlong(L.sh, L.b, (L.outerH + ovr) / 2, ny) };
    // 裏ぶたの切り口: 前枠からずらせるだけずらす(どの部品もベッドに載る範囲で)
    const span = { x: [-(L.a + L.rimOut), L.a + L.rimOut], y: [-(L.b + L.rimOut) - L.E, L.b + L.rimOut] };
    function trayCuts(cs, lo, hi) {
      if (!cs.length) return [];
      for (const d of [18, 14, 10, 6, 0]) for (const sgn of [1, -1]) {
        const t = cs.map((c) => c + sgn * d).sort((x, y) => x - y);
        const edges = [lo].concat(t, [hi]);
        let ok = true;
        for (let i = 0; i < edges.length - 1; i++) if (edges[i + 1] - edges[i] + 10 > lim) ok = false;
        if (ok) return t;
      }
      // ずらすと載らないときは、切り口を増やして等分(前枠の切り口と重ならないよう少しずらす)
      for (let n = cs.length + 1; n < 6; n++) {
        if ((hi - lo) / (n + 1) + 7 + 10 <= lim) return even(lo, hi, n).map((c) => c + 7);
      }
      return cs;
    }
    const tray = { x: trayCuts(front.x, span.x[0], span.x[1]), y: trayCuts(front.y, span.y[0], span.y[1]) };
    return { front, tray };
  }

  function build(params) {
    const p = normalize(params);
    const L = layout(p);
    const plan = p.split === false ? { front: { x: [], y: [] }, tray: { x: [], y: [] } } : planCuts(p, L);
    p._cuts = plan.front; p._trayCuts = plan.tray;
    const front = STYLES[p.style].flat ? buildFlatFront(p, L) : buildFront(p, L);
    const tray = buildTray(p, L);
    if (STYLES[p.style].over) {
      // 飾りが枠の外へはみ出す様式は、外寸を実際の形から測る
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const m of front.meshes) { const bb = bbox(m); x0 = Math.min(x0, bb.lo[0]); x1 = Math.max(x1, bb.hi[0]); y0 = Math.min(y0, bb.lo[1]); y1 = Math.max(y1, bb.hi[1]); }
      L.outerW = Math.round(x1 - x0); L.outerH = Math.round(y1 - y0);
    }
    const many = (arr, name, label) => arr.map((m, k) => ({ name: arr.length > 1 ? `${name}-${k + 1}` : name, kind: name, label: arr.length > 1 ? `${label} ${k + 1}` : label, mesh: m }));
    const parts = many(front.meshes, 'front', '前枠').concat(many(tray.meshes, 'back', '裏ぶた'));
    if (p.stand) parts.push({ name: 'stand', kind: 'stand', label: 'スタンド', mesh: buildStand(p, L).mesh });
    const warnings = [];
    if (front.minAbove < 1.2) warnings.push('溝の上の肉が薄いです。装飾の高さを上げるか、枠を太くしてください。');
    for (const part of parts) {
      const bb = bbox(part.mesh);
      const w = bb.hi[0] - bb.lo[0], h = bb.hi[1] - bb.lo[1];
      const BW = p.bedW - 4, BH = p.bedH - 4;
      if (!((w <= BW && h <= BH) || (w <= BH && h <= BW))) warnings.push(`${part.label}(${w.toFixed(0)}×${h.toFixed(0)} mm)がベッド ${p.bedW}×${p.bedH} mm に載りません。`);
    }
    const split = { front: front.meshes.length, back: tray.meshes.length };
    return { p, L, parts, warnings, split, fits: fitReport(p, L), minAbove: front.minAbove };
  }

  // ---------------------------------------------------------------------------
  // 書き出し: 部品ごとにプレートに並べた 3MF と、STL
  // ---------------------------------------------------------------------------
  function arrange(result) {
    // 棚詰め: 横幅 2 枚分ほどで折り返す(スライサーで「自動配置」すればプレートごとに分かれる)
    const out = [];
    const rowW = Math.max(result.p.bed * 2.2, 300);
    let x = 0, y = 0, rowH = 0;
    for (const part of result.parts) {
      const bb = bbox(part.mesh);
      const w = bb.hi[0] - bb.lo[0], h = bb.hi[1] - bb.lo[1];
      if (x > 0 && x + w > rowW) { x = 0; y -= rowH + 10; rowH = 0; }
      out.push({ name: part.name, mesh: part.mesh, place: [x - bb.lo[0], y - bb.hi[1], -bb.lo[2]] });
      x += w + 10; rowH = Math.max(rowH, h);
    }
    return out;
  }
  function merge(meshes) {
    let nv = 0, ni = 0;
    for (const m of meshes) { nv += m.positions.length; ni += m.indices.length; }
    const P = new Float32Array(nv), I = new Uint32Array(ni);
    let ov = 0, oi = 0;
    for (const m of meshes) {
      P.set(m.positions, ov);
      for (let k = 0; k < m.indices.length; k++) I[oi + k] = m.indices[k] + ov / 3;
      ov += m.positions.length; oi += m.indices.length;
    }
    return { positions: P, indices: I };
  }
  function modelXML(items) {
    const out = [];
    out.push('<?xml version="1.0" encoding="UTF-8"?>\n<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">\n');
    out.push(' <metadata name="Title">just-fit frame</metadata>\n <resources>\n');
    const build = [];
    items.forEach((it, k) => {
      const id = k + 1, P = it.mesh.positions, I = it.mesh.indices;
      out.push(`  <object id="${id}" name="${it.name}" type="model">\n   <mesh>\n    <vertices>\n`);
      const lines = [];
      for (let v = 0; v < P.length; v += 3) lines.push(`<vertex x="${P[v].toFixed(3)}" y="${P[v + 1].toFixed(3)}" z="${P[v + 2].toFixed(3)}"/>`);
      out.push(lines.join('\n'), '\n    </vertices>\n    <triangles>\n');
      const tl = [];
      for (let t = 0; t < I.length; t += 3) tl.push(`<triangle v1="${I[t]}" v2="${I[t + 1]}" v3="${I[t + 2]}"/>`);
      out.push(tl.join('\n'), '\n    </triangles>\n   </mesh>\n  </object>\n');
      const [x, y, z] = it.place;
      build.push(`  <item objectid="${id}" transform="1 0 0 0 1 0 0 0 1 ${x.toFixed(3)} ${y.toFixed(3)} ${z.toFixed(3)}" printable="1"/>`);
    });
    out.push(' </resources>\n <build>\n', build.join('\n'), '\n </build>\n</model>\n');
    return out.join('');
  }
  function stl(mesh, name) {
    const P = mesh.positions, I = mesh.indices;
    const n = I.length / 3;
    const buf = new ArrayBuffer(84 + n * 50);
    const dv = new DataView(buf);
    const head = (name || 'frame').slice(0, 79);
    for (let i = 0; i < head.length; i++) dv.setUint8(i, head.charCodeAt(i) & 0x7f);
    dv.setUint32(80, n, true);
    let o = 84;
    for (let t = 0; t < I.length; t += 3) {
      const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
      const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2];
      const vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const l = Math.hypot(nx, ny, nz) || 1;
      dv.setFloat32(o, nx / l, true); dv.setFloat32(o + 4, ny / l, true); dv.setFloat32(o + 8, nz / l, true);
      o += 12;
      for (const k of [a, b, c]) { dv.setFloat32(o, P[k], true); dv.setFloat32(o + 4, P[k + 1], true); dv.setFloat32(o + 8, P[k + 2], true); o += 12; }
      o += 2;
    }
    return new Uint8Array(buf);
  }

  const CONTENT_TYPES = '<?xml version="1.0" encoding="UTF-8"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>\n';
  const RELS = '<?xml version="1.0" encoding="UTF-8"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>\n';
  const CRC_TABLE = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
    return t;
  })();
  function crc32(buf) { let c = 0xFFFFFFFF; for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  async function deflateRaw(data) {
    if (typeof CompressionStream !== 'undefined') {
      try {
        const stream = new Blob([data]).stream().pipeThrough(new CompressionStream('deflate-raw'));
        return new Uint8Array(await new Response(stream).arrayBuffer());
      } catch (e) { /* 無圧縮へ */ }
    }
    if (typeof require === 'function') { try { return new Uint8Array(require('zlib').deflateRawSync(data)); } catch (e) { /* 無圧縮へ */ } }
    return null;
  }
  async function zip(files) {
    const enc = new TextEncoder();
    const chunks = [], central = [];
    let offset = 0;
    for (const f of files) {
      const name = enc.encode(f.name);
      const raw = typeof f.data === 'string' ? enc.encode(f.data) : f.data;
      const crc = crc32(raw);
      const def = await deflateRaw(raw);
      const method = def ? 8 : 0, body = def || raw;
      const lh = new DataView(new ArrayBuffer(30));
      lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true);
      lh.setUint16(8, method, true); lh.setUint16(12, 0x21, true);
      lh.setUint32(14, crc, true); lh.setUint32(18, body.length, true); lh.setUint32(22, raw.length, true);
      lh.setUint16(26, name.length, true);
      chunks.push(new Uint8Array(lh.buffer), name, body);
      const ch = new DataView(new ArrayBuffer(46));
      ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true);
      ch.setUint16(10, method, true); ch.setUint16(14, 0x21, true);
      ch.setUint32(16, crc, true); ch.setUint32(20, body.length, true); ch.setUint32(24, raw.length, true);
      ch.setUint16(28, name.length, true); ch.setUint32(42, offset, true);
      central.push(new Uint8Array(ch.buffer), name);
      offset += 30 + name.length + body.length;
    }
    const cdSize = central.reduce((s, c) => s + c.length, 0);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
    end.setUint32(12, cdSize, true); end.setUint32(16, offset, true);
    const all = chunks.concat(central, [new Uint8Array(end.buffer)]);
    const out = new Uint8Array(all.reduce((s, c) => s + c.length, 0));
    let o = 0;
    for (const c of all) { out.set(c, o); o += c.length; }
    return out;
  }
  async function export3MF(result) {
    return zip([
      { name: '[Content_Types].xml', data: CONTENT_TYPES },
      { name: '_rels/.rels', data: RELS },
      { name: '3D/3dmodel.model', data: modelXML(arrange(result)) },
    ]);
  }

  const api = { SIZES, STYLES, DEFAULTS, TRAY, STAND, normalize, layout, build, makeHeightField, checkManifold, bbox, export3MF, stl, zip, arrange, merge };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FrameCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
