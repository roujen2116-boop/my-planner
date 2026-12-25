/* Hình nền có sẵn và chữ tiêu đề kiểu bong bóng. */
(function () {
  const n = (v) => v.toFixed(1);

  function star(x, y, s, rot, fill = '#fff6a9') {
    let d = '';
    for (let i = 0; i < 10; i++) {
      const R = i % 2 ? s * 0.42 : s, a = (i * Math.PI) / 5 - Math.PI / 2;
      d += `${i ? 'L' : 'M'}${n(R * Math.cos(a))} ${n(R * Math.sin(a))}`;
    }
    return `<path transform="translate(${x} ${y}) rotate(${rot})" d="${d}Z" fill="${fill}" stroke="${fill}" stroke-width="${s * 0.12}" stroke-linejoin="round"/>`;
  }
  const SCENES = { noel: 'Phòng khách Noel', castle: 'Lâu đài tuyết', holynight: 'Đêm Giáng sinh' };
  const scene = (k) => `bg/${SCENES[k] ? k : 'noel'}.jpg`;

  // ---- Chữ bong bóng: mỗi chữ là nét vẽ đầu tròn, cao x = 40, chân chữ ở y = 40 ----
  const O = 'M36 20A18 18 0 1 1 0 20A18 18 0 1 1 36 20';
  const G = {
    a: [36, O + 'M36 2V40'], b: [36, 'M0 -28V40' + O], c: [32, 'M32 8A18 18 0 1 0 32 32'], d: [36, O + 'M36 -28V40'],
    'đ': [42, O + 'M36 -28V40M23 -14H47'], e: [36, 'M1 20H35A17.5 17.5 0 1 0 31 32'], g: [36, O + 'M36 2V44A17 17 0 0 1 4 52'],
    h: [30, 'M0 -28V40M0 20A15 15 0 0 1 30 20V40'], i: [0, 'M0 2V40'], l: [0, 'M0 -28V40'],
    m: [52, 'M0 2V40M0 17A13 13 0 0 1 26 17V40M26 17A13 13 0 0 1 52 17V40'], n: [30, 'M0 2V40M0 20A15 15 0 0 1 30 20V40'],
    s: [29, 'M28 7C22 -1 3 0 3 11C3 22 29 17 29 29C29 42 7 43 0 34'], t: [24, 'M8 -20V28A11 11 0 0 0 25 37M-3 2H23'],
    u: [32, 'M0 2V24A16 16 0 0 0 32 24V2M32 2V40'], y: [32, 'M0 2V22A16 16 0 0 0 32 22M32 2V44A16 16 0 0 1 3 52'],
    0: [34, 'M34 6A17 34 0 1 1 0 6A17 34 0 1 1 34 6'], 1: [14, 'M0 -16L14 -28V40'], 2: [34, 'M1 -12A16 16 0 1 1 29 -2L1 40H34'],
    3: [34, 'M3 -20A16 15 0 1 1 15 4A18 18 0 1 1 1 30'], 4: [36, 'M25 40V-28L0 21H36'], 5: [34, 'M30 -28H6L3 1A20 20 0 1 1 1 31'],
    6: [36, 'M27 -28C8 -16 0 2 0 21' + O], 7: [32, 'M0 -28H32L12 40'], 8: [36, 'M33 -13A15 15 0 1 1 3 -13A15 15 0 1 1 33 -13M36 21A18 18 0 1 1 0 21A18 18 0 1 1 36 21'],
    9: [36, 'M36 -10A18 18 0 1 1 0 -10A18 18 0 1 1 36 -10V0C36 18 28 33 14 40'],
  };
  function lettering(text) {
    let x = 0, main = '', thin = '';
    const tilt = [-3, 2, -1, 3, -2, 1], lift = [0, -2, 2, -1, 1];
    [...text.normalize('NFC')].forEach((ch, i) => {
      if (ch === ' ') { x += 24; return; }
      const nfd = ch === 'đ' ? 'đ' : ch.normalize('NFD'), g = G[nfd[0]];
      if (!g) return;
      const w = g[0], c = w / 2, marks = [...nfd].slice(1).map((m) => m.codePointAt(0));
      let big = g[1], small = '';
      const shape = marks.includes(0x302) || marks.includes(0x306);
      const ty = shape ? -30 : -14, tx = shape ? c + 12 : c;
      if (ch === 'i') big += 'M0 -17V-16.9';
      for (const m of marks) {
        if (m === 0x302) small += `M${c - 11} -11L${c} -21L${c + 11} -11`;
        if (m === 0x306) small += `M${c - 11} -21Q${c} -5 ${c + 11} -21`;
        if (m === 0x31b) small += `M${w} 5C${w + 11} 5 ${w + 12} -4 ${w + 9} -10`;
        if (m === 0x301) small += `M${tx - 3} ${ty + 2}L${tx + 8} ${ty - 9}`;
        if (m === 0x300) small += `M${tx + 3} ${ty + 2}L${tx - 8} ${ty - 9}`;
        if (m === 0x309) small += `M${tx - 5} ${ty - 11}C${tx + 1} ${ty - 17} ${tx + 9} ${ty - 9} ${tx + 1} ${ty - 3}V${ty + 1}`;
        if (m === 0x323) big += `M${c} 59V59.1`;
      }
      const t = `transform="translate(${x} ${lift[i % 5]}) rotate(${tilt[i % 6]} ${c} 20)"`;
      main += `<path ${t} d="${big}"/>`;
      if (small) thin += `<path ${t} d="${small}"/>`;
      x += w + 21 + (marks.includes(0x31b) ? 6 : 0);
    });
    const w = x - 21, body = (a, b, col) => `<g stroke="${col}" stroke-width="${a}">${main}</g><g stroke="${col}" stroke-width="${b}">${thin}</g>`;
    return `<svg class="lettering" viewBox="-44 -56 ${w + 88} 132" role="img" aria-label="${text}"><g fill="none" stroke-linecap="round" stroke-linejoin="round">${body(17.5, 11.5, '#3d6a68')}${body(14.5, 8.5, '#fff6b0')}</g>${star(-24, -28, 12, -14)}${star(w + 26, -6, 11, 12)}${star(w * 0.2, 64, 9, -6)}</svg>`;
  }

  window.Art = { scenes: Object.entries(SCENES).map(([id, v]) => ({ id, name: v })), scene, lettering };
})();
