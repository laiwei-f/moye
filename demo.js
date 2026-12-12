/* Original, self-contained comic artwork. Load as a traditional browser script. */
(function (root) {
  'use strict';

  var SERIF = "'Noto Serif SC','Songti SC','STSong','SimSun',serif";
  var SANS = "'Noto Sans SC','PingFang SC','Microsoft YaHei',sans-serif";
  var serial = 0;
  var esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c]; }); };
  function attrs(o) { return Object.keys(o || {}).map(function (k) { return ' ' + k + '="' + esc(o[k]) + '"'; }).join(''); }
  function rect(x, y, w, h, fill, extra) { return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" fill="' + fill + '"' + attrs(extra) + '/>'; }
  function line(x, y, xx, yy, color, width, extra) { return '<line x1="' + x + '" y1="' + y + '" x2="' + xx + '" y2="' + yy + '" stroke="' + color + '" stroke-width="' + (width || 2) + '" stroke-linecap="round"' + attrs(extra) + '/>'; }
  function path(d, fill, stroke, width, extra) { return '<path d="' + d + '" fill="' + (fill || 'none') + '"' + (stroke ? ' stroke="' + stroke + '" stroke-width="' + (width || 2) + '" stroke-linejoin="round" stroke-linecap="round"' : '') + attrs(extra) + '/>'; }
  function circle(x, y, r, fill, stroke, width, extra) { return '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + fill + '"' + (stroke ? ' stroke="' + stroke + '" stroke-width="' + (width || 2) + '"' : '') + attrs(extra) + '/>'; }
  function ellipse(x, y, rx, ry, fill, stroke, width, extra) { return '<ellipse cx="' + x + '" cy="' + y + '" rx="' + rx + '" ry="' + ry + '" fill="' + fill + '"' + (stroke ? ' stroke="' + stroke + '" stroke-width="' + (width || 2) + '"' : '') + attrs(extra) + '/>'; }
  function text(x, y, s, size, color, extra) { return '<text x="' + x + '" y="' + y + '" fill="' + (color || '#25362f') + '" font-size="' + (size || 24) + '"' + attrs(Object.assign({ 'font-family': SANS }, extra)) + '>' + esc(s) + '</text>'; }
  function group(x, y, scale, body, extra) { return '<g' + attrs(Object.assign({ transform: 'translate(' + x + ' ' + y + ') scale(' + (scale || 1) + ')' }, extra)) + '>' + body + '</g>'; }
  function rng(seed) { return function () { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }; }
  function dots(x, y, w, h, n, color, seed) { var r = rng(seed || 7), s = ''; for (var i = 0; i < n; i++) s += circle(x + r() * w, y + r() * h, .5 + r() * 1.3, color); return s; }
  function stars(x, y, w, h, n, color, seed) { var r = rng(seed || 41), s = ''; for (var i = 0; i < n; i++) { var xx = x + r() * w, yy = y + r() * h, z = 1 + r() * 3; s += circle(xx, yy, z / 2, color); if (i % 5 === 0) s += line(xx - z * 2, yy, xx + z * 2, yy, color, 1) + line(xx, yy - z * 2, xx, yy + z * 2, color, 1); } return s; }
  function bird(x, y, scale, ink) { return group(x, y, scale || 1, path('M-15 4Q-7-8 0 0Q8-8 18 2', 'none', ink || '#263f36', 2.2)); }
  function envelope(x, y, scale, ink, paper) { return group(x, y, scale || 1, rect(-32, -21, 64, 42, paper || '#f4e6c6', { stroke: ink, 'stroke-width': 2.5 }) + path('M-31-20L0 3L31-20M-31 20L-8-2M31 20L8-2', 'none', ink, 2) + rect(17, -15, 9, 11, '#d66e42')); }
  function cat(x, y, scale, color, ink, asleep) { return group(x, y, scale || 1,
    path('M-45 32Q-54 7-21 2Q0-6 19 9Q32 26 21 38L-26 41Q-42 43-45 32', color, ink, 2.7) +
    path('M-29 12L-32-18L-14-10Q-1-18 12-9L27-21L26 8Q38 19 24 32Q-3 47-27 27Z', color, ink, 2.7) +
    path('M-34-10L-24-5M17-9L21-13M-12-11L-9 2M-1-13L1-1M9-10L7 1', 'none', '#8c4e2e', 3) +
    (asleep ? path('M-17 16Q-11 21-5 16M7 16Q13 21 19 14', 'none', ink, 2) : circle(-11, 15, 2, ink) + circle(14, 14, 2, ink)) +
    path('M0 20L5 20L2 23ZM2 24Q-3 30-7 25M2 24Q6 29 11 24M-23 21L-43 17M-22 26L-42 29M21 20L39 16M23 25L42 28', 'none', ink, 1.5) +
    path('M-35 37Q-71 44-69 16Q-68 3-55 6', 'none', color, 13) + path('M-35 37Q-71 44-69 16Q-68 3-55 6', 'none', ink, 2.4)); }
  function person(x, y, scale, coat, ink, pose, facing) {
    var s = '', skin = '#f0d8b8';
    s += path('M-14 78L-19 122L-35 131L-16 133L-3 101L8 127L27 131L29 126L15 118L17 78Z', '#344746', ink, 2.5);
    s += path('M-18 29Q-3 20 17 30L27 86Q4 97-29 84Z', coat, ink, 2.8);
    s += path('M-16 38L-32 64L-25 72L-7 57M15 36L34 57L28 65L13 52', coat, ink, 2.8);
    if (pose === 'wave') s += path('M16 38L34 18L30-4M30-4L22-13M30-4L35-15M30-4L41-8', 'none', ink, 4);
    if (pose === 'letter') s += path('M-12 45L15 59L36 45', 'none', ink, 4) + envelope(39, 39, .45, ink);
    if (pose === 'bag') s += rect(21, 65, 31, 37, '#e8d3a7', { stroke: ink, 'stroke-width': 2 }) + path('M27 67V58Q37 45 45 59V67', 'none', ink, 2);
    s += path('M-7 28V19L6 18V29', skin, ink, 2) + ellipse(0, 1, 20, 24, skin, ink, 2.5);
    s += path('M-20 2Q-24-27 0-26Q23-25 22-3L13 0L9-14Q-5-4-20 2Z', '#293c36', ink, 2);
    s += circle(7, 2, 1.5, ink) + path('M13 5L17 10L11 11M6 16L12 16', 'none', ink, 1.3);
    s += path('M-20 33L7 83M-1 44L2 89', 'none', ink, 1.8) + rect(-28, 71, 27, 22, '#caa26a', { stroke: ink, 'stroke-width': 2 });
    return group(x, y, scale || 1, s, facing === 'left' ? { transform: 'translate(' + x + ' ' + y + ') scale(' + -(scale || 1) + ' ' + (scale || 1) + ')' } : {});
  }
  function astronaut(x, y, scale, ink, pose) {
    var s = path('M-21 48L-27 95L-43 104L-42 112L-14 112L-1 76L13 104L35 108L38 99L27 92L22 48Z', '#e8e4ce', ink, 3);
    s += rect(-29, -7, 59, 69, '#eee9d5', { rx: 14, stroke: ink, 'stroke-width': 3 });
    s += path('M-26 9L-47 41L-39 50L-18 31M25 10L47 35L41 45L19 29', '#eee9d5', ink, 3);
    if (pose === 'wave') s += path('M27 13L49-7L45-25', 'none', '#eee9d5', 14) + path('M27 13L49-7L45-25', 'none', ink, 2);
    s += circle(0, -22, 36, '#ede8d0', ink, 3) + ellipse(2, -22, 27, 23, '#323b3d', ink, 2);
    s += path('M-13-35Q-2-42 12-35', 'none', '#e3dba8', 3) + rect(-13, 15, 26, 17, '#d0b768', { stroke: ink, 'stroke-width': 2 }) + circle(5, 23, 3, '#b95738');
    s += line(-9, 51, 13, 51, ink, 2) + path('M-31 31Q-63 66-18 72', 'none', ink, 2);
    if (pose === 'bag') s += rect(33, 41, 28, 37, '#e8d789', { stroke: ink, 'stroke-width': 2 }) + path('M39 42V33Q47 22 55 33V42', 'none', ink, 2);
    return group(x, y, scale || 1, s);
  }
  function umbrella(x, y, scale, color, ink) { return group(x, y, scale || 1, path('M-72 0Q-7-104 72 0Q52-14 37 0Q17-13 0 0Q-17-13-37 0Q-55-13-72 0Z', color, ink, 2.5) + path('M0-59V77Q0 96-16 89M0-58Q-27-33-37 0M0-58Q28-33 37 0', 'none', ink, 2)); }

  function svg(w, h, title, body, palette) {
    var id = 'manga-' + (++serial), ink = palette.ink, paper = palette.paper;
    var defs = '<defs><pattern id="' + id + '-dot" width="7" height="7" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r=".75" fill="' + ink + '" opacity=".24"/></pattern><pattern id="' + id + '-hatch" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(30)"><path d="M0 0V9" stroke="' + ink + '" stroke-width="1" opacity=".2"/></pattern></defs>';
    return '<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '" role="img" aria-label="' + esc(title) + '"><title>' + esc(title) + '</title>' + defs + rect(0, 0, w, h, paper) + '<g stroke-linecap="round" stroke-linejoin="round">' + body.replace(/\$DOT/g, 'url(#' + id + '-dot)').replace(/\$HATCH/g, 'url(#' + id + '-hatch)') + '</g></svg>';
  }

  var palettes = {
    mountain: { paper: '#f1ead9', ink: '#263e34', accent: '#dd663a', light: '#e6d6b5', mid: '#7a8a69' },
    rain: { paper: '#eee7d9', ink: '#17283f', accent: '#e08b6f', light: '#e8cf99', mid: '#526e84' },
    moon: { paper: '#f1e8be', ink: '#303635', accent: '#b19a49', light: '#f8f0d6', mid: '#747970' },
    sea: { paper: '#f2efe1', ink: '#274a4e', accent: '#5c979d', light: '#c9dfd8', mid: '#8db7b2' },
    tram: { paper: '#eee9df', ink: '#242a4b', accent: '#8385ac', light: '#e2cba6', mid: '#6a7295' },
    cat: { paper: '#f2e5ca', ink: '#46392e', accent: '#b97947', light: '#e5cc9d', mid: '#8c9b7c' }
  };

  /* Each scene is drawn in a common 800 x 520 artboard. Close-ups have their own compositions. */
  function mountainScene(mode, step) {
    var p = palettes.mountain, ink = p.ink, s = rect(0, 0, 800, 520, p.paper);
    if (mode === 'letter') {
      s += rect(0, 0, 800, 520, '#d6c7a6') + path('M0 390L800 310V520H0Z', '#b59a70', ink, 2);
      for (var i = 0; i < 8; i++) s += line(0, 371 + i * 30, 800, 291 + i * 30, '#8f7d5d', 1);
      s += group(395, 245, 3.4, envelope(0, 0, 1, ink, '#f7efd8'));
      s += text(282, 292, '给：山那边的你', 24, ink, { transform: 'rotate(-5 282 292)', 'font-family': SERIF });
      s += circle(542, 159, 27, 'none', p.accent, 3) + text(528, 167, '山', 24, p.accent);
      s += path('M77 502Q111 345 230 299L282 327L232 368L289 375L275 408L194 405L173 520', '#e6caa5', ink, 3);
      s += path('M185 409L218 380M225 367L248 342', 'none', ink, 2) + bird(671, 126, 2, ink);
      return s;
    }
    if (mode === 'bird') {
      s += circle(550, 202, 147, p.accent) + path('M0 416L141 345L247 383L374 295L531 403L688 328L800 372V520H0Z', '#758b70', ink, 2);
      s += group(353, 258, 3.2, path('M-62 3Q-26-52 0-15Q23-57 79-36L27 11L1 20L-11 49L-19 15Z', '#263e34', ink, 2) + path('M-60 3L-17 4M18-7L60-28M-10 14L2-9', 'none', p.paper, 1.5));
      s += envelope(393, 324, 1.05, ink, p.paper) + line(384, 301, 375, 286, ink, 2);
      s += bird(161, 165, 1.2, ink) + bird(677, 116, .8, ink) + bird(669, 306, .7, ink);
      s += dots(30, 355, 730, 145, 150, '#536b53', 32);
      return s;
    }
    s += circle(610 - step * 17, 133, 105, p.accent) + circle(610 - step * 17, 133, 94, 'none', '#e78952', 1);
    s += path('M-30 319L63 213L132 271L219 126L325 265L434 188L521 276L627 176L831 322V520H-30Z', '#a1ab86', ink, 2);
    s += path('M-30 319L63 213L132 271L219 126L325 265L434 188L521 276L627 176L831 322V520H-30Z', '$HATCH');
    s += path('M0 401L110 295L201 355L333 226L461 379L539 325L688 247L800 365V520H0Z', '#59745b', ink, 2.4);
    s += path('M0 446L147 370L239 445L407 341L532 414L645 351L800 440V520H0Z', '#2d4b3d', ink, 3);
    s += path('M477 520Q364 480 406 441Q481 397 424 364Q365 337 374 301', '#e3d2ae', ink, 2);
    s += path('M468 512Q376 477 419 442M453 422Q473 392 420 375', 'none', '#ae9772', 1.5);
    for (var j = 0; j < 12; j++) { var bx = 30 + j * 70; s += path('M' + bx + ' 490l8-37l8 37M' + (bx - 4) + ' 477h22', 'none', '#799173', 2); }
    s += bird(388, 116, .9, ink) + bird(428, 93, .7, ink) + bird(336, 141, .6, ink);
    if (mode === 'house') {
      s += group(535, 319, 1.1, path('M-72 35V-42H58V35Z', '#dfd4b8', ink, 3) + path('M-90-42L-11-90L78-42Z', '#9c754e', ink, 3) + rect(-17, -16, 28, 51, '#5a6950', { stroke: ink, 'stroke-width': 2 }) + rect(24, -16, 20, 22, '#e0b167', { stroke: ink, 'stroke-width': 2 }) + path('M-62-27L-48-27M-62-12L-48-12M-62 4L-48 4', 'none', ink, 2));
      s += person(512, 376, .75, '#c79e5d', ink, 'wave') + person(440, 389, .84, '#e9dbc0', ink, 'letter');
      s += path('M629 244Q654 211 637 179Q619 148 641 118', 'none', '#b1ad8b', 7, { opacity: .6 });
    } else if (mode === 'postbox') {
      s += group(544, 350, 1, rect(-25, -75, 68, 95, p.accent, { rx: 6, stroke: ink, 'stroke-width': 3 }) + path('M-27-65Q-25-94 10-94Q44-93 45-65', p.accent, ink, 3) + rect(-10, -56, 37, 6, ink) + text(-8, -17, '邮', 29, p.paper) + rect(4, 20, 13, 75, '#a38960', { stroke: ink, 'stroke-width': 2 }));
      s += person(432, 359, .95, '#dbaf6a', ink, 'letter');
    } else {
      s += person(405 + step * 5, 365, 1, '#d5ad68', ink, mode === 'farewell' ? 'wave' : 'letter');
      s += envelope(525, 437, .46, ink, p.paper);
    }
    return s;
  }

  function rainScene(mode, step) {
    var p = palettes.rain, ink = p.ink, s = rect(0, 0, 800, 520, '#16283f');
    if (mode === 'tea') {
      s = rect(0, 0, 800, 520, '#ba947b') + rect(0, 0, 800, 200, '#455a6c');
      s += path('M0 305L800 257V520H0Z', '#d0ac80', ink, 3);
      for (var i = 0; i < 6; i++) s += line(0, 330 + i * 42, 800, 282 + i * 42, '#987759', 1.5);
      s += ellipse(356, 359, 142, 33, '#8b7160', ink, 2) + path('M264 258L281 344Q352 378 425 341L443 258Z', '#f4ddac', ink, 3) + ellipse(354, 258, 89, 26, '#704e3e', ink, 3) + path('M443 278Q517 254 495 318Q481 345 431 328', 'none', '#f4ddac', 16) + path('M443 278Q517 254 495 318Q481 345 431 328', 'none', ink, 2.5);
      s += path('M309 215Q290 179 313 146Q335 111 314 74M361 214Q388 176 368 146Q348 121 369 95', 'none', '#f1dcb8', 5);
      s += rect(533, 300, 132, 73, '#eee1c3', { transform: 'rotate(8 533 300)', stroke: ink, 'stroke-width': 2 }) + text(548, 337, '请慢慢喝', 21, ink, { transform: 'rotate(8 548 337)' });
      s += circle(615, 394, 15, p.accent, ink, 2);
      return s;
    }
    if (mode === 'sign') {
      s += rect(112, 68, 576, 345, '#456070', { stroke: '#73808c', 'stroke-width': 5 });
      s += rect(143, 91, 514, 296, '#e1c08c', { stroke: ink, 'stroke-width': 4 });
      s += text(400, 200, '雨 后', 76, ink, { 'font-family': SERIF, 'text-anchor': 'middle', 'letter-spacing': 11 });
      s += text(400, 264, step > 3 ? '明 天 见' : '营 业 中', 35, ink, { 'text-anchor': 'middle', 'letter-spacing': 10 });
      s += text(400, 326, '一盏灯 · 一杯热茶', 21, '#665f59', { 'text-anchor': 'middle', 'letter-spacing': 4 });
      s += line(215, 68, 260, -5, '#9c8c78', 3) + line(582, 68, 538, -5, '#9c8c78', 3);
      s += path('M48 505L84 333Q101 299 135 314L154 341', 'none', p.accent, 12);
      return s + rainLines(800, 520, 54, '#83a7ba', 14);
    }
    if (mode === 'inside') {
      s = rect(0, 0, 800, 520, '#d6b28b') + rect(70, 35, 319, 279, '#243d50', { stroke: ink, 'stroke-width': 6 });
      s += line(230, 38, 230, 310, '#aa8a65', 9) + line(70, 173, 389, 173, '#aa8a65', 8);
      s += rainLines(390, 280, 35, '#66889a', 4);
      s += rect(445, 46, 274, 177, '#a37d5c', { stroke: ink, 'stroke-width': 4 });
      for (var j = 0; j < 8; j++) { var tx = 463 + j * 31; s += rect(tx, 72 + j % 2 * 16, 20, 75 - j % 2 * 16, ['#d4ae75', '#8a9a88', '#c9755d'][j % 3], { stroke: ink, 'stroke-width': 1.5 }); }
      s += line(449, 151, 715, 151, ink, 5) + rect(0, 382, 800, 138, '#95694e', { stroke: ink, 'stroke-width': 3 });
      s += path('M440 0V60M390 90Q438 25 488 90Z', '#e6c183', ink, 3) + ellipse(439, 91, 50, 11, '#f1d69a', ink, 2);
      s += person(274, 292, 1.1, '#8c9f91', ink, 'bag') + person(540, 272, 1.15, '#d8ccb1', ink, 'letter', 'left');
      s += ellipse(431, 398, 37, 9, '#583f35', ink, 2) + path('M405 374V397Q429 415 455 397V374Z', '#efdab0', ink, 2) + ellipse(430, 374, 25, 6, '#6b4c3d', ink, 2);
      s += cat(686, 368, .72, '#d39260', ink, true);
      return s;
    }
    s += rect(0, 0, 800, 520, '$DOT') + rect(0, 65, 103, 365, '#20354a') + rect(705, 22, 95, 408, '#243b51');
    for (var k = 0; k < 6; k++) s += rect(18 + (k % 2) * 44, 90 + Math.floor(k / 2) * 70, 25, 34, k % 3 === 0 ? '#b48d68' : '#45647a');
    s += path('M0 420L800 394V520H0Z', '#253c50', ink, 2);
    s += rect(145, 123, 505, 282, '#647a81', { stroke: ink, 'stroke-width': 5 }) + rect(166, 156, 304, 217, '#e3bd87', { stroke: ink, 'stroke-width': 4 });
    s += rect(488, 153, 141, 252, '#d9b581', { stroke: ink, 'stroke-width': 4 }) + rect(505, 171, 106, 143, '#35505b', { stroke: ink, 'stroke-width': 3 });
    s += line(318, 159, 318, 373, '#7e6652', 6) + line(168, 275, 470, 275, '#7e6652', 5);
    s += rect(137, 74, 520, 62, '#1f3d48', { stroke: '#aa9581', 'stroke-width': 3 }) + text(398, 117, '雨 后 · 营 业 中', 33, '#e8c398', { 'text-anchor': 'middle', 'font-family': SERIF, 'letter-spacing': 8 });
    s += path('M137 136H657L679 180H117Z', '#a16f63', ink, 3);
    for (var n = 0; n < 13; n++) s += line(148 + n * 40, 137, 132 + n * 44, 179, '#e7b995', 10);
    s += rect(176, 351, 284, 25, '#83654f', { stroke: ink, 'stroke-width': 2 });
    s += path('M188 348L196 321L211 321L216 348M243 348L249 325L262 325L270 348M387 348L390 327L410 327L416 348', '#677f6c', ink, 2);
    s += circle(590, 335, 4, ink) + text(555, 273, 'OPEN', 17, '#d9c393', { 'text-anchor': 'middle', 'letter-spacing': 3 });
    s += rect(668, 304, 61, 103, '#e4c39a', { stroke: ink, 'stroke-width': 3 }) + text(698, 342, '热', 23, ink, { 'text-anchor': 'middle' }) + text(698, 374, '茶', 23, ink, { 'text-anchor': 'middle' });
    s += ellipse(407, 457, 159, 11, '#a57c65', null, 0, { opacity: .45 }) + path('M291 479L512 478M177 441L291 441M538 489L701 489', 'none', '#c39377', 3);
    if (mode === 'empty') { s += umbrella(555, 426, .65, '#b08475', ink); }
    else { s += person(373 + step * 5, 346, 1.03, '#a1b4a8', ink, 'bag'); s += umbrella(388 + step * 5, 319, 1.08, '#d58c76', ink); }
    s += rainLines(800, 520, 78, '#718ea6', 13 + step);
    return s;
  }
  function rainLines(w, h, count, color, seed) { var r = rng(seed), s = ''; for (var i = 0; i < count; i++) { var x = r() * w, y = r() * h; s += line(x, y, x - 7, y + 20 + r() * 24, color, 1.3, { opacity: .65 }); } return s; }

  function moonScene(mode, step) {
    var p = palettes.moon, ink = p.ink, s = rect(0, 0, 800, 520, ink);
    if (mode === 'bag') {
      s = rect(0, 0, 800, 520, '#ddd39d') + rect(0, 0, 800, 520, '$DOT');
      s += path('M246 142L547 116L574 427L238 439Z', '#f8edbd', ink, 4) + path('M315 145V92Q395 9 478 84V127', 'none', ink, 12);
      s += path('M331 145V99Q391 39 461 92V132', 'none', '#f7edc7', 6);
      s += circle(399, 271, 83, ink) + circle(425, 247, 74, '#f8edbd') + text(402, 381, '把今天带回家', 25, ink, { 'text-anchor': 'middle', 'letter-spacing': 3 });
      s += path('M194 436L228 278L269 258L298 280L272 322L293 349L272 370L257 357L241 461', '#e9e6d3', ink, 3);
      s += path('M574 373L616 339L671 361L702 430L678 476L627 490L595 443Z', '#e9e6d3', ink, 3);
      return s;
    }
    if (mode === 'earth') {
      s += stars(0, 0, 800, 520, 90, '#e4ddba', 91) + circle(432, 249, 137, '#b9c9b4', '#eae1b8', 3);
      s += path('M346 146L381 132L392 171L422 188L415 223L447 235L431 273L384 263L372 222L339 207L330 172ZM480 275L510 261L548 281L556 313L531 339L509 332L496 301Z', '#5c7c76', ink, 2);
      s += path('M314 265Q425 232 554 248M341 171Q442 198 546 193M357 324Q428 298 526 321', 'none', '#e5e5c7', 4);
      s += path('M0 478Q400 382 800 470V520H0Z', '#737970', ink, 3) + astronaut(198, 416, .65, ink, 'wave');
      return s;
    }
    if (mode === 'inside') {
      s = rect(0, 0, 800, 520, '#ddd8b8');
      s += rect(435, 18, 322, 249, '#343e3e', { stroke: ink, 'stroke-width': 5 }) + stars(450, 35, 290, 210, 27, '#e8e2bd', 40) + circle(650, 107, 47, '#b9c9b4');
      s += rect(46, 49, 309, 246, '#91937e', { stroke: ink, 'stroke-width': 4 });
      for (var row = 0; row < 3; row++) { for (var j = 0; j < 8; j++) s += rect(60 + j * 35, 72 + row * 69, 24, 48, ['#e0c77b', '#b3bfa5', '#b79070', '#e7debb'][(j + row) % 4], { rx: 3, stroke: ink, 'stroke-width': 1.5 }); s += line(48, 124 + row * 69, 353, 124 + row * 69, ink, 4); }
      s += rect(0, 383, 800, 137, '#b6ac7f', { stroke: ink, 'stroke-width': 4 }) + rect(532, 319, 72, 65, '#ded9ba', { rx: 4, stroke: ink, 'stroke-width': 3 });
      s += rect(541, 328, 54, 28, '#61716a', { stroke: ink, 'stroke-width': 2 }) + text(568, 350, '¥ 0', 20, '#f3edce', { 'text-anchor': 'middle' });
      s += astronaut(294, 269, 1.12, ink, 'bag') + group(646, 270, 1.1, rect(-29, -21, 58, 74, '#c8c9ad', { rx: 12, stroke: ink, 'stroke-width': 3 }) + rect(-32, -59, 65, 43, '#e9e5c8', { rx: 8, stroke: ink, 'stroke-width': 3 }) + circle(-15, -37, 4, ink) + circle(14, -37, 4, ink) + line(-10, -24, 10, -24, ink, 2) + path('M-30 5L-53 27M31 5L49 28', 'none', ink, 5));
      s += text(401, 463, '月面零号店', 29, ink, { 'font-family': SERIF, 'text-anchor': 'middle', 'letter-spacing': 10 });
      return s;
    }
    s += stars(0, 0, 800, 350, 74, '#ded7b4', 18) + circle(120, 97, 45, '#bdcdb6');
    s += path('M0 368Q177 281 403 334Q637 263 800 334V520H0Z', '#797e70', ink, 3);
    s += path('M0 406Q227 350 410 395Q632 352 800 400V520H0Z', '#9a9c83', ink, 2);
    s += ellipse(172, 444, 84, 19, '#646d63', ink, 2) + ellipse(172, 439, 61, 10, '#858b77', ink, 1.5) + ellipse(701, 479, 61, 16, '#696f63', ink, 2);
    s += dots(0, 337, 800, 183, 180, '#535e54', 19);
    s += rect(392, 215, 304, 176, '#d6cfaa', { rx: 5, stroke: ink, 'stroke-width': 4 }) + rect(409, 251, 174, 107, '#b6bb9d', { stroke: ink, 'stroke-width': 4 });
    s += rect(599, 251, 78, 140, '#e4d9af', { stroke: ink, 'stroke-width': 3 }) + rect(608, 260, 60, 87, '#566b62', { stroke: ink, 'stroke-width': 2 });
    s += line(496, 254, 496, 357, ink, 3) + rect(380, 185, 327, 45, '#d8c477', { stroke: ink, 'stroke-width': 4 }) + text(544, 216, '月 球 便 利 店', 24, ink, { 'text-anchor': 'middle', 'letter-spacing': 4 });
    s += path('M631 183V145M600 143H664', 'none', ink, 4) + text(631, 128, '24h', 27, '#e5d39b', { 'text-anchor': 'middle' });
    for (var k = 0; k < 6; k++) s += rect(422 + k * 25, 314, 16, 33, ['#a0af91', '#b49b64', '#d8c792'][k % 3], { stroke: ink, 'stroke-width': 1 });
    s += astronaut(mode === 'walk' ? 258 + step * 8 : 332, 336, .9, ink, mode === 'goodbye' ? 'wave' : 'bag');
    s += path('M285 475l14 4M316 457l13 4M345 441l12 3M374 426l10 3', 'none', '#626d60', 5);
    s += path('M733 405V290L764 280V403', 'none', ink, 3) + path('M763 281L799 290L763 307Z', '#ddc67b', ink, 2);
    return s;
  }

  function seaScene(mode, step) {
    var p = palettes.sea, ink = p.ink, s = rect(0, 0, 800, 520, '#c5dfd9');
    if (mode === 'shell') {
      s = rect(0, 0, 800, 520, '#e7d9b8') + dots(0, 0, 800, 520, 300, '#a18f70', 111);
      s += path('M0 53Q183 120 341 83Q589 11 800 89V0H0Z', '#78b0ad', ink, 2) + path('M0 80Q165 144 355 112Q580 45 800 112', 'none', '#f3efda', 8);
      s += group(422, 304, 2.4, path('M-72 26Q-77-27-39-55Q-16-73 0-65Q29-76 49-54Q79-23 69 27L12 47L-13 47Z', '#e9b99a', ink, 2.5) + path('M-60 21L-12 41M-39-45L-7 40M-10-60L0 40M21-61L6 40M47-42L10 41M63-10L14 42', 'none', '#ad8068', 1.5) + path('M-14 47L-12 58L13 58L15 46', '#e4c7a3', ink, 2));
      s += path('M564 520L555 407L511 348L477 355L491 389L462 372L443 391L486 427L500 520', '#f1d8b8', ink, 3);
      return s;
    }
    if (mode === 'window') {
      s = rect(0, 0, 800, 520, '#f4eedb') + rect(193, 45, 425, 352, '#2d626b', { stroke: ink, 'stroke-width': 5 });
      s += rect(216, 67, 379, 308, '#b5d8d2') + rect(216, 234, 379, 141, '#77aaa9');
      for (var i = 0; i < 8; i++) s += path('M224 ' + (252 + i * 15) + 'q40-8 72 0t70 0t85 0t122 0', 'none', '#d9e9dc', 1.4);
      s += line(405, 63, 405, 380, '#e8e3cc', 11) + line(214, 221, 597, 221, '#e8e3cc', 10);
      s += path('M176 36Q237 149 186 351L251 356Q296 175 237 38ZM620 39Q567 190 621 350L679 345Q628 177 680 39Z', '#ded5b4', ink, 2);
      s += rect(161, 392, 487, 23, '#b4946b', { stroke: ink, 'stroke-width': 2 });
      s += group(538, 366, 1, path('M-32 0L-23 40H24L32 0Z', '#b67853', ink, 2) + path('M0 0Q-28-40-34-74Q6-62 0 0M2 0Q31-29 38-61Q4-50 2 0M0-6V-88', '#7b9e7b', ink, 2));
      s += person(332, 358, 1.1, '#d7a779', ink, 'letter');
      return s;
    }
    s += circle(132, 94, 39, '#efd8a1') + bird(350, 101, .9, ink) + bird(389, 77, .6, ink) + bird(215, 160, .7, ink);
    s += rect(0, 242, 800, 278, '#76abaa') + path('M0 242H800', 'none', '#4d8589', 2);
    for (var j = 0; j < 14; j++) { var yy = 269 + j * 19; s += path('M0 ' + yy + 'q60-9 120 0t120 0t120 0t120 0t120 0t120 0t120 0', 'none', j % 2 ? '#4f8c90' : '#bfdbd1', 1.5); }
    s += path('M485 103L748 129L800 178V520H490Z', '#f2ecd9', ink, 3) + path('M485 103L551 66L800 100V178L748 129Z', '#d9d3bb', ink, 2.5);
    s += rect(551, 168, 78, 105, '#4f858a', { stroke: ink, 'stroke-width': 3 }) + line(590, 171, 590, 271, '#d5e1d0', 3) + line(553, 219, 626, 219, '#d5e1d0', 3);
    s += rect(689, 195, 72, 94, '#3d717b', { stroke: ink, 'stroke-width': 3 }) + path('M681 187H766M680 298H770', 'none', ink, 3);
    s += path('M489 355H654V520H367V487H401V455H433V423H460V390H489Z', '#eee4ca', ink, 3);
    s += path('M489 389H654M460 423H654M433 455H654M401 487H654', 'none', '#a5b6a6', 2) + path('M388 486L507 351H649', 'none', '#6a8a80', 4);
    s += path('M448 165Q585 97 759 162', 'none', ink, 2) + path('M496 141L490 216L536 221L540 131ZM565 126L567 189L612 192L608 129Z', '#f6f0da', ink, 2) + path('M646 135L644 208L682 215L689 145Z', '#d49d78', ink, 2);
    s += group(719, 363, 1, path('M-27 0L-19 40H20L29 0Z', '#b67652', ink, 2) + path('M-3 0Q-32-41-24-60Q7-48-3 0M2 0Q33-35 32-63Q-1-55 2 0M0 0V-78', '#6c9474', ink, 2));
    if (mode === 'harbor') {
      s += path('M33 350L208 350L183 387H60Z', '#e8d9b8', ink, 3) + line(123, 350, 123, 219, ink, 3) + path('M130 228L130 335L201 335Z', '#f4e7cd', ink, 2) + path('M116 242L64 336H116Z', '#d78f6e', ink, 2);
      s += person(451, 405, .78, '#c78a66', ink, 'wave');
    } else if (mode === 'farewell') {
      s += person(519, 341, .8, '#dbac76', ink, 'wave') + person(444, 409, .82, '#f3e5c9', ink, 'bag');
    } else {
      s += person(485 - step * 4, 377, .9, '#dcaa77', ink, mode === 'listen' ? 'letter' : 'bag');
      s += cat(632, 462, .58, '#c07c50', ink, true);
    }
    return s;
  }

  function tramScene(mode, step) {
    var p = palettes.tram, ink = p.ink, s = rect(0, 0, 800, 520, '#171f3b');
    if (mode === 'ticket') {
      s = rect(0, 0, 800, 520, '#616987') + rect(0, 0, 800, 520, '$HATCH');
      s += group(403, 262, 1, rect(-259, -130, 518, 260, '#eadbb9', { rx: 6, stroke: ink, 'stroke-width': 4 }) + line(145, -126, 145, 125, ink, 2, { 'stroke-dasharray': '5 7' }) + text(-220, -73, '星河电车 · 单程票', 28, ink, { 'font-family': SERIF, 'letter-spacing': 4 }) + line(-220, -43, 112, -43, ink, 2) + text(-216, 15, '旧街  →  天亮', 38, ink, { 'font-family': SERIF }) + text(-218, 77, '末班 23:59    座位 001', 20, ink, { 'letter-spacing': 2 }) + text(193, 75, '∞', 67, ink, { 'text-anchor': 'middle' }) + text(191, -41, '一', 32, ink, { 'text-anchor': 'middle' }));
      s += path('M97 520L139 369L176 348L212 374L191 416L231 405L243 427L204 461L199 520', '#dcc1a4', ink, 3);
      s += circle(579, 279, 39, 'none', '#b07861', 3) + text(553, 288, '验讫', 22, '#a66e59', { transform: 'rotate(-16 553 288)' });
      return s;
    }
    if (mode === 'inside') {
      s = rect(0, 0, 800, 520, '#b8b4ae');
      s += rect(38, 58, 724, 225, '#25304e', { rx: 28, stroke: ink, 'stroke-width': 5 }) + stars(49, 68, 701, 190, 50, '#e1d7b4', 43);
      s += circle(605, 139, 44, '#c6ab81');
      s += path('M285 59V281M523 59V281', 'none', '#d0c5ab', 14) + path('M0 329H800V520H0Z', '#6f7a86', ink, 3);
      s += rect(35, 330, 307, 110, '#9c8073', { rx: 12, stroke: ink, 'stroke-width': 4 }) + rect(457, 330, 307, 110, '#9c8073', { rx: 12, stroke: ink, 'stroke-width': 4 });
      s += path('M63 349H311M485 349H735M63 393H311M485 393H735', 'none', '#5a5a61', 2);
      s += path('M399 15V484M32 16H766', 'none', '#dad0b8', 7);
      for (var i = 0; i < 5; i++) s += path('M' + (116 + i * 137) + ' 18v43l-14 25q14 22 28 0l-14-25', 'none', ink, 3);
      s += person(226, 284, 1.04, '#b8bba4', ink, 'letter') + person(584, 284, 1.04, '#dbb78c', ink, 'bag', 'left');
      s += envelope(429, 397, .55, ink, '#e5d6b5');
      return s;
    }
    if (mode === 'window') {
      s += stars(0, 0, 800, 520, 110, '#e5d7af', 119);
      s += path('M-20 490Q240 261 800 376V520H-20Z', '#576383', ink, 3) + path('M-20 516Q213 294 800 410', 'none', '#a99a86', 3);
      s += circle(500, 216, 91, '#c59d72') + circle(476, 192, 90, '#171f3b');
      s += path('M51-10V530M738-10V530M0 32H800M0 489H800', 'none', '#d7c9aa', 24) + line(395, 32, 395, 489, '#a6a7a1', 8);
      s += person(248, 349, 1.4, '#b9bfa6', ink, 'letter');
      return s;
    }
    s += stars(0, 0, 800, 430, 97, '#e6d9b4', 46) + circle(670, 109, 56, '#c69f77') + circle(648, 97, 53, '#171f3b');
    s += path('M0 326L72 301L112 323L169 279L215 303L297 272L350 310L439 267L502 319L590 276L661 301L732 261L800 290V520H0Z', '#344461', ink, 2);
    s += path('M0 480Q311 332 800 415V520H0Z', '#58637e', ink, 2) + path('M-10 493Q338 355 810 445M-10 516Q329 378 810 469', 'none', '#b8ad93', 3);
    s += path('M328 257L619 229L731 293V431L427 458L328 405Z', '#b9c1b4', ink, 4) + path('M328 257L425 306L731 278L619 229Z', '#677983', ink, 3);
    s += path('M425 307L731 279V431L427 458Z', '#d9c9a6', ink, 3) + path('M328 264L423 312V449L328 404Z', '#728b90', ink, 3);
    for (var k = 0; k < 4; k++) s += path('M' + (443 + k * 66) + ' ' + (323 - k * 6) + 'l48-4v67l-48 4Z', '#536b7a', ink, 3);
    s += path('M343 285L402 316V376L343 345Z', '#ecd3a3', ink, 3) + circle(357, 392, 9, '#ead1a0', ink, 2) + circle(397, 412, 9, '#ead1a0', ink, 2);
    s += path('M344 369L404 399M440 418L715 393', 'none', '#ad7963', 9) + ellipse(478, 450, 20, 23, '#202b42', ink, 2) + ellipse(665, 433, 20, 23, '#202b42', ink, 2);
    s += path('M527 244L562 199L603 238M562 199L563 188', 'none', '#b8b4a1', 3) + line(0, 202, 800, 183, '#81859a', 1.5);
    s += text(369, 338, '末班', 19, '#ebd4a7', { transform: 'skewY(22)' });
    if (mode === 'platform') {
      s += path('M0 442L282 408L330 454L0 510Z', '#b2af9c', ink, 3) + line(28, 440, 263, 413, '#e1c589', 4);
      s += person(199, 325, .86, '#b8bba3', ink, 'bag') + rect(73, 215, 9, 221, '#6b7b83', { stroke: ink, 'stroke-width': 2 }) + circle(77, 206, 34, '#e0cba3', ink, 3) + text(77, 213, '终', 24, ink, { 'text-anchor': 'middle' });
    }
    s += path('M34 476l23-5M82 458l24-5M153 439l26-5M231 426l23-5', 'none', '#d6c79f', 2);
    return s;
  }

  function shelf(x, y, w, h, seed) {
    var ink = palettes.cat.ink, r = rng(seed || 19), s = rect(x, y, w, h, '#8f684a', { stroke: ink, 'stroke-width': 3 });
    for (var row = 0; row < 3; row++) {
      var xx = x + 12, base = y + (row + 1) * (h / 3) - 12;
      while (xx < x + w - 24) { var ww = 13 + r() * 19, hh = 43 + r() * (h / 3 - 67), col = ['#d7bd88', '#8b9c7a', '#be895e', '#d3c7a5', '#71847b'][Math.floor(r() * 5)]; s += rect(xx, base - hh, ww, hh, col, { stroke: ink, 'stroke-width': 1.2 }); s += line(xx + 4, base - hh + 9, xx + ww - 4, base - hh + 9, ink, 1); if (ww > 24) s += line(xx + ww / 2, base - hh + 17, xx + ww / 2, base - 11, ink, 1); xx += ww + 3; }
      s += rect(x + 1, base + 1, w - 2, 10, '#b68b5b', { stroke: ink, 'stroke-width': 1.5 });
    }
    return s;
  }
  function catScene(mode, step) {
    var p = palettes.cat, ink = p.ink, s = rect(0, 0, 800, 520, p.paper);
    if (mode === 'book') {
      s += rect(0, 0, 800, 520, '#b48b5c') + rect(0, 0, 800, 520, '$HATCH');
      for (var i = 0; i < 8; i++) s += line(0, 59 + i * 69, 800, 19 + i * 69, '#8a6949', 1.5);
      s += path('M129 116Q269 70 408 125Q547 65 688 112L679 422Q532 386 408 438Q268 397 136 432Z', '#e0cda7', ink, 3) + path('M145 101Q280 64 408 117Q550 62 673 98L664 402Q540 374 408 426Q267 383 153 412Z', '#f6ebcc', ink, 3) + path('M408 117V426', 'none', ink, 2);
      for (var j = 0; j < 9; j++) { s += path('M180 ' + (155 + j * 24) + 'q93-18 194 11M440 ' + (169 + j * 24) + 'q92-28 191-21', 'none', '#aa9d80', 1); }
      s += text(206, 237, '等一个晴天，', 22, ink, { 'font-family': SERIF, transform: 'rotate(3 206 237)' }) + text(209, 274, '一起去看海。', 22, ink, { 'font-family': SERIF, transform: 'rotate(3 209 274)' });
      s += path('M536 102Q533 177 549 244L567 224L584 238L568 96Z', '#b56747', ink, 2);
      s += cat(590, 433, 1.3, '#c78448', ink, true);
      return s;
    }
    if (mode === 'cat') {
      s += shelf(0, -30, 800, 276, 49) + rect(0, 390, 800, 130, '#ae8052', { stroke: ink, 'stroke-width': 3 });
      s += rect(225, 356, 338, 32, '#82987b', { stroke: ink, 'stroke-width': 3 }) + rect(253, 320, 291, 34, '#d3b77f', { stroke: ink, 'stroke-width': 3 }) + rect(246, 291, 298, 27, '#b16d4c', { stroke: ink, 'stroke-width': 3 });
      s += cat(409, 252, 2.3, '#ce8c50', ink, step > 3);
      s += path('M298 368H498M289 333H507M280 304H512', 'none', '#eed9b4', 2);
      s += text(651, 336, step > 3 ? '呼噜…' : '喵。', 28, ink, { 'font-family': SERIF, transform: 'rotate(-7 651 336)' });
      return s;
    }
    if (mode === 'outside') {
      s += rect(0, 0, 800, 520, '#b5c2a3') + rect(128, 93, 543, 366, '#d1b183', { stroke: ink, 'stroke-width': 4 });
      s += rect(149, 164, 310, 267, '#6b7a64', { stroke: ink, 'stroke-width': 4 }) + rect(477, 162, 169, 296, '#82674e', { stroke: ink, 'stroke-width': 4 });
      s += shelf(162, 188, 282, 226, 7) + rect(496, 186, 130, 166, '#acb29a', { stroke: ink, 'stroke-width': 3 }) + line(562, 186, 562, 351, '#70573e', 5) + circle(621, 386, 5, ink);
      s += rect(115, 70, 568, 88, '#68503b', { stroke: ink, 'stroke-width': 4 }) + text(398, 127, '猫 与 旧 书 店', 39, '#eee0b8', { 'font-family': SERIF, 'text-anchor': 'middle', 'letter-spacing': 7 });
      s += path('M109 161H689L716 202H87Z', '#a5aa87', ink, 3) + path('M0 460H800V520H0Z', '#c5b48f', ink, 3);
      s += person(441, 362, .92, '#b98055', ink, 'bag') + cat(282, 444, .8, '#c8874b', ink, false);
      s += group(714, 414, 1, path('M-22 0L-15 40H18L23 0Z', '#aa744c', ink, 2) + path('M0 0Q-32-31-25-62Q4-55 0 0M0 0Q31-34 28-66Q-3-46 0 0', '#6d8b68', ink, 2));
      return s;
    }
    s += shelf(19, 26, 304, 369, 31) + shelf(490, 26, 292, 369, 16);
    s += rect(341, 35, 130, 255, '#c8d0b4', { stroke: ink, 'stroke-width': 4 }) + line(406, 37, 406, 288, '#9c845f', 5) + line(342, 164, 469, 164, '#9c845f', 5);
    s += path('M347 241Q382 197 405 221Q444 171 467 201V287H347Z', '#91a484', ink, 1.5);
    s += path('M0 412L800 400V520H0Z', '#c39d6d', ink, 3);
    for (var j = 0; j < 7; j++) s += line(0, 428 + j * 21, 800, 416 + j * 21, '#a57d52', 1.5);
    s += rect(315, 370, 192, 21, '#9d774c', { stroke: ink, 'stroke-width': 3 }) + path('M330 392L322 500M493 392L503 500', 'none', ink, 9);
    s += person(257, 307, 1, '#af845b', ink, 'letter') + person(568, 305, 1.02, '#9aab8d', ink, 'bag', 'left');
    s += cat(412, 351, .85, '#cd8b4f', ink, mode === 'quiet');
    s += rect(356, 348, 102, 16, '#6f8e7b', { stroke: ink, 'stroke-width': 2 }) + rect(367, 329, 80, 17, '#d1b17a', { stroke: ink, 'stroke-width': 2 });
    s += path('M390 0V54M350 80Q391 24 432 80Z', '#d6b47c', ink, 3) + ellipse(391, 81, 41, 8, '#ecd39f', ink, 2);
    return s;
  }

  var scenes = { mountain: mountainScene, rain: rainScene, moon: moonScene, sea: seaScene, tram: tramScene, cat: catScene };

  /* Covers use individual, editorial compositions rather than a shared card. */
  function cover(kind, title, author) {
    var p = palettes[kind], ink = p.ink, s = '';
    if (kind === 'mountain') {
      s += rect(0, 0, 600, 840, '#eee4cd') + circle(429, 283, 153, '#db6336') + circle(429, 283, 141, 'none', '#e99054', 1);
      s += path('M-40 470L55 323L124 389L227 229L347 410L459 333L655 484V840H-40Z', '#9aa580', ink, 2.5);
      s += path('M-40 470L55 323L124 389L227 229L347 410L459 333L655 484V840H-40Z', '$HATCH');
      s += path('M-20 593L109 435L223 549L376 372L508 540L639 467V840H-20Z', '#536e52', ink, 3);
      s += path('M-10 715L143 569L261 666L409 502L614 657V840H-10Z', '#233f32', ink, 3);
      s += path('M366 840Q218 744 326 686Q417 634 359 597Q302 562 352 517', '#d8c599', ink, 2.3);
      s += person(325, 675, .65, '#d5a55f', ink, 'letter') + bird(397, 299, 1.2, ink) + bird(445, 280, .8, ink) + bird(348, 321, .65, ink);
      s += text(47, 117, '山海', 84, ink, { 'font-family': SERIF, 'letter-spacing': 8, 'font-weight': 600 }) + text(47, 214, '来信', 84, ink, { 'font-family': SERIF, 'letter-spacing': 8, 'font-weight': 600 });
      s += line(53, 243, 236, 243, ink, 1.5) + text(54, 269, 'LETTERS FROM THE RIDGE', 10, ink, { 'letter-spacing': 1.5 });
      s += text(548, 86, '一', 25, ink, { 'text-anchor': 'middle' }) + text(548, 123, '封', 25, ink, { 'text-anchor': 'middle' }) + text(548, 160, '寄', 25, ink, { 'text-anchor': 'middle' }) + text(548, 197, '往', 25, ink, { 'text-anchor': 'middle' }) + text(548, 234, '春', 25, ink, { 'text-anchor': 'middle' }) + text(548, 271, '天', 25, ink, { 'text-anchor': 'middle' });
      s += rect(50, 324, 46, 73, '#d5673c', { stroke: ink, 'stroke-width': 1.5 }) + text(73, 352, '卷', 20, '#f3e4c3', { 'text-anchor': 'middle' }) + text(73, 382, '一', 22, '#f3e4c3', { 'text-anchor': 'middle' });
      s += text(45, 794, author + ' 著', 19, '#e5d6b4', { 'letter-spacing': 5 }) + text(555, 795, '01', 23, '#e5d6b4', { 'text-anchor': 'end' });
    } else if (kind === 'rain') {
      s += rect(0, 0, 600, 840, '#172940') + rect(0, 0, 600, 840, '$DOT');
      s += text(42, 102, '雨后', 76, '#e9cfaa', { 'font-family': SERIF, 'letter-spacing': 8 }) + text(42, 186, '营业中', 76, '#e9cfaa', { 'font-family': SERIF, 'letter-spacing': 5 });
      s += line(46, 218, 359, 218, '#9b9d9c', 1) + text(47, 243, 'THE LIGHT IS STILL ON', 11, '#a7b9bb', { 'letter-spacing': 3 });
      s += '<svg x="-94" y="275" width="790" height="513" viewBox="0 0 800 520">' + rainScene('outside', 0) + '</svg>';
      s += rainLines(600, 760, 92, '#6e879d', 71);
      s += rect(491, 59, 57, 115, '#c98b72', { stroke: '#e9c7a4', 'stroke-width': 1 }) + text(520, 98, '第', 19, ink, { 'text-anchor': 'middle' }) + text(520, 131, '01', 24, ink, { 'text-anchor': 'middle' }) + text(520, 159, '卷', 18, ink, { 'text-anchor': 'middle' });
      s += text(47, 797, author + ' 著', 19, '#ddc6a4', { 'letter-spacing': 4 }) + text(553, 797, '午夜短篇', 13, '#a0b2b6', { 'text-anchor': 'end', 'letter-spacing': 3 });
    } else if (kind === 'moon') {
      s += rect(0, 0, 600, 840, '#f0e3a9') + dots(0, 0, 600, 840, 170, '#c5b77c', 12);
      s += text(39, 114, '月球', 87, ink, { 'font-family': SERIF, 'font-weight': 600, 'letter-spacing': 9 }) + text(39, 212, '便利店', 87, ink, { 'font-family': SERIF, 'font-weight': 600, 'letter-spacing': 4 });
      s += text(44, 254, 'OPEN 24 HOURS / EVEN IN THE DARK', 10, ink, { 'letter-spacing': 2 }) + line(44, 274, 551, 274, ink, 1.5);
      s += circle(350, 700, 369, '#343a37', ink, 3) + circle(340, 701, 338, 'none', '#565e51', 1);
      s += stars(43, 297, 509, 220, 40, '#f1e4b0', 14) + ellipse(173, 649, 65, 19, '#535d50', '#222f2b', 2) + ellipse(477, 757, 90, 26, '#535d50', '#222f2b', 2);
      s += group(379, 486, .81, rect(-105, -42, 210, 109, '#d4cdab', { stroke: ink, 'stroke-width': 3 }) + rect(-93, -12, 124, 65, '#8f9d86', { stroke: ink, 'stroke-width': 3 }) + rect(42, -12, 51, 78, '#b5b798', { stroke: ink, 'stroke-width': 3 }) + rect(-115, -72, 230, 34, '#e4d193', { stroke: ink, 'stroke-width': 3 }) + text(0, -48, '月球便利店', 21, ink, { 'text-anchor': 'middle', 'letter-spacing': 5 }));
      s += astronaut(230, 619, 1.26, '#252f2d', 'bag') + path('M247 780l16 4M286 758l14 4M317 739l14 3M349 720l12 4', 'none', '#909783', 4);
      s += rect(497, 49, 53, 55, ink) + text(523, 84, '01', 25, '#f0e3a9', { 'text-anchor': 'middle' }) + text(46, 793, author + ' 著', 18, '#e9dab0', { 'letter-spacing': 4 });
      s += text(548, 795, '月面零号店', 13, '#d9d3b1', { 'text-anchor': 'end', 'letter-spacing': 3 });
    } else if (kind === 'sea') {
      s += rect(0, 0, 600, 840, '#bcd9d3');
      s += rect(0, 392, 600, 448, '#79aca9');
      for (var i = 0; i < 17; i++) s += path('M0 ' + (413 + i * 24) + 'q60-9 120 0t120 0t120 0t120 0t140 0', 'none', i % 2 ? '#c2ddd2' : '#558f91', 1.5);
      s += path('M368 225L600 284V840H349Z', '#f3eddb', ink, 2.5) + path('M368 225L430 185L600 227V284Z', '#d6d2bb', ink, 2);
      s += rect(429, 312, 72, 108, '#3f7a81', { stroke: ink, 'stroke-width': 3 }) + line(465, 314, 465, 419, '#d4ded0', 3) + line(430, 366, 499, 366, '#d4ded0', 3);
      s += path('M347 549H489V840H160V799H191V755H227V710H263V665H299V621H329V582H347Z', '#f1e6cd', ink, 2.5);
      s += path('M347 582H489M329 621H489M299 665H489M263 710H489M227 755H489M191 799H489', 'none', '#a6b6a5', 2);
      s += path('M293 390Q446 314 600 381', 'none', ink, 1.5) + path('M327 372L320 444L364 451L373 357ZM412 351L415 417L458 421L455 347Z', '#f6efdb', ink, 1.8);
      s += person(293, 638, .8, '#d1a274', ink, 'bag') + bird(287, 257, .8, ink) + bird(245, 286, .6, ink) + bird(319, 235, .6, ink);
      s += text(49, 107, '风从', 74, ink, { 'font-family': SERIF, 'letter-spacing': 6 }) + text(49, 195, '海边来', 74, ink, { 'font-family': SERIF, 'letter-spacing': 4 });
      s += text(52, 236, 'WHERE THE SEA BREEZE GOES', 10, ink, { 'letter-spacing': 1.7 }) + line(54, 260, 266, 260, ink, 1.5);
      s += circle(511, 101, 37, 'none', ink, 1.5) + text(511, 108, '卷一', 20, ink, { 'text-anchor': 'middle', 'font-family': SERIF });
      s += text(49, 795, author + ' 著', 18, ink, { 'letter-spacing': 4 }) + text(549, 795, '夏日来信', 13, ink, { 'text-anchor': 'end', 'letter-spacing': 3 });
    } else if (kind === 'tram') {
      s += rect(0, 0, 600, 840, '#20294b') + stars(0, 0, 600, 780, 166, '#e7d8b0', 55);
      s += circle(454, 294, 88, '#cca97d') + circle(423, 273, 85, '#20294b');
      s += text(43, 105, '最后一班', 62, '#e7d8b5', { 'font-family': SERIF, 'letter-spacing': 6 }) + text(43, 193, '电车', 82, '#e7d8b5', { 'font-family': SERIF, 'letter-spacing': 12 });
      s += text(47, 233, 'THE LAST TRAM TO DAWN', 11, '#b6b6bc', { 'letter-spacing': 2.7 });
      s += path('M-70 829Q260 616 423 632Q569 646 463 535Q337 405 584 389', 'none', '#797e9b', 43) + path('M-70 819Q255 603 424 621Q556 635 453 537Q331 410 584 383M-70 840Q265 628 424 644Q582 660 475 534Q345 400 584 396', 'none', '#d1bc98', 2);
      s += '<svg x="19" y="359" width="653" height="425" viewBox="240 170 560 365">' + tramScene('journey', 2) + '</svg>';
      s += rect(49, 291, 58, 31, 'none', { stroke: '#b9b6b0', 'stroke-width': 1 }) + text(78, 313, '01', 18, '#e6d5ad', { 'text-anchor': 'middle' });
      s += text(45, 795, author + ' 著', 18, '#e6d5ad', { 'letter-spacing': 4 }) + text(553, 795, '23:59', 17, '#b5b2b4', { 'text-anchor': 'end', 'letter-spacing': 3 });
    } else {
      s += rect(0, 0, 600, 840, '#ddbd85') + rect(23, 23, 554, 794, '#efe0b9', { stroke: ink, 'stroke-width': 2 });
      s += text(49, 107, '猫与', 72, ink, { 'font-family': SERIF, 'letter-spacing': 7 }) + text(49, 191, '旧书店', 72, ink, { 'font-family': SERIF, 'letter-spacing': 4 });
      s += text(52, 231, 'A CAT, A BOOK, A LITTLE AFTERNOON', 10, ink, { 'letter-spacing': 1.1 });
      s += line(52, 252, 548, 252, ink, 1.3) + shelf(48, 282, 504, 371, 54);
      s += rect(48, 680, 504, 29, '#936c46', { stroke: ink, 'stroke-width': 2 }) + rect(111, 645, 350, 30, '#889774', { stroke: ink, 'stroke-width': 2.5 }) + rect(138, 613, 301, 30, '#cfad78', { stroke: ink, 'stroke-width': 2.5 }) + rect(123, 586, 322, 25, '#aa6846', { stroke: ink, 'stroke-width': 2.5 });
      s += cat(307, 545, 2.2, '#cb8b4e', ink, true);
      s += text(493, 91, '第', 18, ink, { 'text-anchor': 'middle' }) + text(493, 131, '一', 27, ink, { 'font-family': SERIF, 'text-anchor': 'middle' }) + text(493, 162, '卷', 18, ink, { 'text-anchor': 'middle' }) + circle(493, 126, 49, 'none', ink, 1);
      s += text(51, 767, author + ' 著', 18, ink, { 'letter-spacing': 4 }) + text(548, 768, '午后短篇', 12, ink, { 'text-anchor': 'end', 'letter-spacing': 3 });
    }
    return svg(600, 840, title + ' · 第一卷 · ' + author, s, p);
  }

  function wrap(s, count) { var a = Array.from(s), out = []; while (a.length) out.push(a.splice(0, count).join('')); return out; }
  function bubble(x, y, width, words, ink, isCaption, side) {
    var chars = Math.max(5, Math.floor((width - 32) / 24)), rows = wrap(words, chars), height = rows.length * 32 + 28, s = '';
    if (isCaption) {
      s += rect(x, y, width, height, '#f5efde', { stroke: ink, 'stroke-width': 1.6 });
      rows.forEach(function (row, i) { s += text(x + 16, y + 33 + i * 32, row, 23, ink, { 'font-family': SERIF }); });
    } else {
      s += rect(x, y, width, height, '#fcf8ec', { rx: 22, stroke: ink, 'stroke-width': 2.3 });
      s += path(side === 'left' ? 'M' + (x + 38) + ' ' + (y + height - 1) + 'l-8 23l31-23' : 'M' + (x + width - 59) + ' ' + (y + height - 1) + 'l28 22l-7-22', '#fcf8ec', ink, 2.3);
      s += line(side === 'left' ? x + 40 : x + width - 57, y + height - .6, side === 'left' ? x + 60 : x + width - 40, y + height - .6, '#fcf8ec', 4);
      rows.forEach(function (row, i) { s += text(x + 16, y + 33 + i * 32, row, 24, ink); });
    }
    return s;
  }

  var layouts = [
    [[0, 0, 800, 389], [0, 407, 390, 611], [408, 407, 392, 611]],
    [[0, 0, 390, 500], [408, 0, 392, 500], [0, 518, 390, 500], [408, 518, 392, 500]],
    [[0, 0, 390, 485], [408, 0, 392, 485], [0, 503, 800, 515]],
    [[0, 0, 390, 1018], [408, 0, 392, 500], [408, 518, 392, 500]],
    [[0, 0, 800, 327], [0, 345, 800, 327], [0, 690, 800, 328]],
    [[0, 0, 800, 309], [0, 327, 390, 364], [408, 327, 392, 364], [0, 709, 800, 309]]
  ];

  function page(book, index, story) {
    var p = palettes[book.kind], ink = p.ink, s = '', layout = layouts[index], boxes = story.panels;
    s += text(50, 53, book.title, 25, ink, { 'font-family': SERIF, 'letter-spacing': 5 }) + text(850, 53, 'VOL. 01  /  ' + String(index + 1).padStart(2, '0'), 16, ink, { 'text-anchor': 'end', 'letter-spacing': 2 });
    s += line(50, 73, 850, 73, ink, 1) + text(50, 114, story.title, 24, ink, { 'font-family': SERIF, 'letter-spacing': 3 });
    layout.forEach(function (box, i) {
      var x = box[0] + 50, y = box[1] + 140, w = box[2], h = box[3], spec = boxes[i], view;
      if (spec.view) view = spec.view;
      else if (w > h * 1.5) view = '0 80 800 350';
      else if (h > w * 1.7) view = '200 0 390 520';
      else view = '160 0 510 520';
      s += '<svg x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" viewBox="' + view + '" preserveAspectRatio="xMidYMid slice" overflow="hidden">' + scenes[book.kind](spec.mode, index) + '</svg>';
      s += rect(x, y, w, h, 'none', { stroke: ink, 'stroke-width': 2.5 });
      if (spec.words) {
        var bw = Math.min(w - 30, spec.w || (w > 500 ? 350 : w - 38)), bx = x + (spec.right ? w - bw - 16 : 16), by = y + (spec.bottom ? h - (wrap(spec.words, Math.floor((bw - 32) / 24)).length * 32 + 28) - 35 : 16);
        s += bubble(bx, by, bw, spec.words, ink, spec.caption, spec.right ? 'left' : 'right');
      }
      if (spec.reply) {
        var rw = Math.min(w - 36, spec.rw || 300), rh = wrap(spec.reply, Math.floor((rw - 32) / 24)).length * 32 + 28;
        s += bubble(x + w - rw - 17, y + h - rh - 35, rw, spec.reply, ink, false, 'left');
      }
      if (spec.sfx) s += text(x + w - 27, y + h - 27, spec.sfx, 30, spec.light ? '#f3e7cb' : ink, { 'font-family': SERIF, 'text-anchor': 'end', 'letter-spacing': 4, transform: 'rotate(-7 ' + (x + w - 27) + ' ' + (y + h - 27) + ')' });
    });
    s += line(50, 1193, 850, 1193, ink, 1) + text(50, 1230, book.author + ' / 原创短篇', 16, ink, { 'letter-spacing': 2 }) + text(850, 1230, String(index + 1).padStart(2, '0') + ' — 06', 17, ink, { 'text-anchor': 'end', 'letter-spacing': 3 });
    return svg(900, 1280, book.title + ' · 第' + (index + 1) + '页 · ' + story.title, s, p);
  }

  var manuscripts = [
    {
      id: 'shanhai', kind: 'mountain', title: '山海来信', author: '林照野', genre: '奇幻',
      description: '山里的邮差收到一封没有地址的信，收件人写着“山那边的你”。她跟随一只衔信的鸟，走进春天尚未抵达的山谷。',
      story: [
        { title: '第一回 / 没有地址的信', panels: [
          { mode: 'postbox', words: '山里有一只邮筒，一百年没有搬过家。', caption: true, w: 423 },
          { mode: 'letter', words: '没有地址？连邮票也画错了。', view: '100 30 590 490' },
          { mode: 'bird', words: '这不是邮票。是我。', sfx: '啾', view: '160 0 520 520' }
        ] },
        { title: '第二回 / 往山的背面', panels: [
          { mode: 'bird', words: '跟上，太阳落下前要送到。' },
          { mode: 'walk', words: '可我从没走过那条路。', view: '200 40 430 480' },
          { mode: 'walk', words: '路走一次，就认识你了。', caption: true, view: '240 80 430 430' },
          { mode: 'house', words: '咦，山背面竟然有炊烟。', view: '310 65 450 450' }
        ] },
        { title: '第三回 / 等信的人', panels: [
          { mode: 'house', words: '奶奶，这里有你的信。', view: '350 160 400 360' },
          { mode: 'letter', words: '我等它很久了。久到山都长高了。' },
          { mode: 'house', words: '寄信的人是谁？', reply: '小时候的我。', w: 300, rw: 280, view: '0 50 800 470' }
        ] },
        { title: '第四回 / 寄给未来', panels: [
          { mode: 'letter', words: '如果有一天你忘了，就打开这封信。', caption: true, view: '200 15 420 500' },
          { mode: 'bird', words: '上面只写了一句话。', caption: true },
          { mode: 'house', words: '“别忘记，去看一次海。”', caption: true, view: '340 110 420 410' }
        ] },
        { title: '第五回 / 山开始移动', panels: [
          { mode: 'house', words: '现在去，还来得及吗？', reply: '当然。山也想去。', w: 325, rw: 300 },
          { mode: 'bird', words: '鸟一振翅，群山便让出了一条路。', caption: true, w: 455, sfx: '呼——' },
          { mode: 'farewell', words: '原来海不是很远，只是一直没有出发。', caption: true, w: 487, view: '0 80 800 350' }
        ] },
        { title: '终回 / 春天的回信', panels: [
          { mode: 'postbox', words: '第二年春天，邮筒里多了一枚贝壳。', caption: true, w: 476 },
          { mode: 'letter', words: '“海很好。谢谢你。”', view: '150 30 500 450' },
          { mode: 'bird', words: '下一封，寄给谁？', view: '190 0 480 500' },
          { mode: 'farewell', words: '寄给还没出发的你。', caption: true, w: 350, view: '0 60 800 360' }
        ] }
      ]
    },
    {
      id: 'rain-shop', kind: 'rain', title: '雨后营业中', author: '鹿眠', genre: '日常',
      description: '末班车刚刚离站，雨却没有停。拐角小店的一盏灯，为一个丢掉今天的年轻人留到了夜深。',
      story: [
        { title: '第一夜 / 还亮着的灯', panels: [
          { mode: 'outside', words: '23:47。今天的最后一班车也走了。', caption: true, w: 470, light: true, sfx: '沙沙' },
          { mode: 'sign', words: '雨后……现在还营业？', view: '95 0 610 520' },
          { mode: 'inside', words: '进来吧，先把雨放在门外。', view: '190 0 520 520' }
        ] },
        { title: '第二夜 / 不用点单', panels: [
          { mode: 'inside', words: '我没有带钱包。' },
          { mode: 'tea', words: '第一杯茶，用一个故事换。' },
          { mode: 'inside', words: '可我的故事，好像有点糟。', view: '130 0 500 520' },
          { mode: 'tea', words: '那就加一块糖。', view: '100 30 620 480' }
        ] },
        { title: '第三夜 / 今天的失物', panels: [
          { mode: 'inside', words: '工作没了，伞也漏水。', view: '70 0 530 520' },
          { mode: 'tea', words: '今天把我弄丢了。', view: '130 30 520 490' },
          { mode: 'inside', words: '你还会觉得冷，还知道来找灯。', reply: '没有弄丢，只是累了。', w: 440, rw: 365, view: '0 20 800 500' }
        ] },
        { title: '第四夜 / 一点点热气', panels: [
          { mode: 'tea', words: '热气升起来，眼镜上起了小小的雾。', caption: true, view: '190 0 440 520' },
          { mode: 'inside', words: '我能在这里坐一会儿吗？' },
          { mode: 'sign', words: '当然。营业时间是“等雨停”。', view: '90 0 620 520' }
        ] },
        { title: '第五夜 / 雨停之前', panels: [
          { mode: 'inside', words: '这家店为什么叫“雨后”？', w: 390 },
          { mode: 'tea', words: '因为来的人，总有一个晴天。', w: 400 },
          { mode: 'outside', words: '窗外的声音，忽然轻了一点。', caption: true, w: 420, sfx: '滴答', light: true }
        ] },
        { title: '清晨 / 明天见', panels: [
          { mode: 'empty', words: '门口放着一把补好的伞。', caption: true, w: 420 },
          { mode: 'tea', words: '茶钱，明天可以来还吗？' },
          { mode: 'sign', words: '可以。用一个好一点的故事。', view: '95 0 610 520' },
          { mode: 'empty', words: '明天见。', caption: true, w: 210, light: true, sfx: '叮铃' }
        ] }
      ]
    },
    {
      id: 'moon-mart', kind: 'moon', title: '月球便利店', author: '白果宇', genre: '科幻',
      description: '月面零号店全年无休。宇航员阿禾在漫长的夜班后买到一袋意料之外的东西：一份来自地球的晚安。',
      story: [
        { title: '值班日志 01 / 月面零号店', panels: [
          { mode: 'walk', words: '月球的夜晚有十四天那么长。', caption: true, w: 443 },
          { mode: 'walk', words: '幸好，转弯就有便利店。', view: '240 20 500 500' },
          { mode: 'inside', words: '欢迎光临。今天也辛苦了。', view: '230 0 520 520' }
        ] },
        { title: '值班日志 02 / 今日推荐', panels: [
          { mode: 'inside', words: '一份咖喱饭，少一点辣。', view: '130 0 520 520' },
          { mode: 'inside', words: '再要一个地球口味的饭团。', view: '20 0 510 520' },
          { mode: 'bag', words: '地球口味，是什么味？' },
          { mode: 'earth', words: '是妈妈忘记放盐的味道。' }
        ] },
        { title: '值班日志 03 / 无法称重的货物', panels: [
          { mode: 'inside', words: '今天有一件免费的赠品。', view: '350 0 450 520' },
          { mode: 'bag', words: '“晚安”一份？', view: '100 0 610 520' },
          { mode: 'earth', words: '来自地球的留言，比飞船晚到了三个月。', caption: true, w: 520, view: '0 0 800 520' }
        ] },
        { title: '值班日志 04 / 延迟三个月', panels: [
          { mode: 'earth', words: '阿禾，阳台的薄荷又长高了。', caption: true, view: '180 0 470 520' },
          { mode: 'bag', words: '饭要热着吃。别总看工作表。', caption: true },
          { mode: 'inside', words: '还有，晚安。', caption: true, view: '150 0 510 520' }
        ] },
        { title: '值班日志 05 / 把今天带回家', panels: [
          { mode: 'inside', words: '请再给我一只大一点的袋子。', w: 450 },
          { mode: 'bag', words: '这些东西，很重吗？', w: 330 },
          { mode: 'walk', words: '不重。只是想好好带回去。', w: 410, view: '0 80 800 350' }
        ] },
        { title: '值班日志 06 / 地球方向', panels: [
          { mode: 'earth', words: '回信要走三个月。', caption: true, w: 325 },
          { mode: 'bag', words: '“饭很好吃。”' },
          { mode: 'goodbye', words: '“薄荷记得替我浇水。”', view: '270 0 500 520' },
          { mode: 'earth', words: '“晚安，地球。”', caption: true, w: 320, view: '0 0 800 430' }
        ] }
      ]
    },
    {
      id: 'sea-breeze', kind: 'sea', title: '风从海边来', author: '夏汀', genre: '治愈',
      description: '搬回海边旧屋的女孩，听见风把一段旋律吹过白色楼梯。她循着声音去找，找到一枚贝壳，也找到留在夏天的自己。',
      story: [
        { title: '第一阵风 / 回到白色楼梯', panels: [
          { mode: 'walk', words: '离开七年，楼梯还是一百零三级。', caption: true, w: 490 },
          { mode: 'window', words: '外婆，我回来了。', view: '140 0 520 520' },
          { mode: 'listen', words: '咦，是谁在唱那首歌？', sfx: '呼——', view: '270 0 490 520' }
        ] },
        { title: '第二阵风 / 从窗边开始', panels: [
          { mode: 'window', words: '声音先敲了敲窗。' },
          { mode: 'walk', words: '又钻过晒着白衬衫的小巷。', caption: true, view: '320 0 460 520' },
          { mode: 'harbor', words: '叔叔，你听见了吗？', view: '0 40 540 480' },
          { mode: 'harbor', words: '风天天都唱，今天你才听见。', view: '70 0 550 520' }
        ] },
        { title: '第三阵风 / 海留下的听筒', panels: [
          { mode: 'shell', words: '潮水退下去，留了一枚贝壳。', caption: true, view: '100 0 600 520' },
          { mode: 'shell', words: '好像……小时候的声音。' },
          { mode: 'harbor', words: '“长大以后，还要一起看海哦。”', caption: true, w: 490, view: '0 70 800 360' }
        ] },
        { title: '第四阵风 / 很久以前的约定', panels: [
          { mode: 'listen', words: '后来一直很忙，忙到忘了为什么忙。', caption: true, view: '270 0 440 520' },
          { mode: 'shell', words: '连答应自己的事，也忘记了。' },
          { mode: 'window', words: '可海没有忘记。', caption: true, view: '160 0 510 520' }
        ] },
        { title: '第五阵风 / 什么也不做', panels: [
          { mode: 'harbor', words: '今天有什么计划？', w: 350 },
          { mode: 'listen', words: '坐一会儿。听风。', w: 340 },
          { mode: 'harbor', words: '海风把“来不及”吹成了“慢慢来”。', caption: true, w: 490, sfx: '哗——', view: '0 80 800 350' }
        ] },
        { title: '最后一阵风 / 留给明天', panels: [
          { mode: 'window', words: '窗台上，多了一个小小的听筒。', caption: true, w: 470 },
          { mode: 'shell', words: '明天还去吗？', view: '100 0 600 520' },
          { mode: 'farewell', words: '去呀。还有后天。', view: '300 0 470 520' },
          { mode: 'harbor', words: '风从海边来，我往夏天走。', caption: true, w: 420, view: '0 60 800 380' }
        ] }
      ]
    },
    {
      id: 'last-tram', kind: 'tram', title: '最后一班电车', author: '闻星迟', genre: '奇幻',
      description: '23:59，一辆不在时刻表上的电车驶入旧站。它载着还没说出口的话，穿过星河，开向每个人各自的天亮。',
      story: [
        { title: '第一站 / 23:59', panels: [
          { mode: 'platform', words: '时刻表上，没有这一班。', caption: true, w: 420, light: true, sfx: '叮——' },
          { mode: 'ticket', words: '请问，这车到哪里？', view: '100 0 600 520' },
          { mode: 'inside', words: '到你想去、却没去的地方。', view: '250 0 500 520' }
        ] },
        { title: '第二站 / 单程票', panels: [
          { mode: 'ticket', words: '车票多少钱？' },
          { mode: 'inside', words: '一句没说出口的话。', view: '300 0 500 520' },
          { mode: 'inside', words: '那……“对不起”。', view: '50 0 530 520' },
          { mode: 'ticket', words: '票收好。下一站，回声。' }
        ] },
        { title: '第三站 / 回声', panels: [
          { mode: 'window', words: '车窗外，熟悉的街道浮在星星里。', caption: true },
          { mode: 'inside', words: '我以为，以后还有很多时间。', view: '50 0 530 520' },
          { mode: 'window', words: '那些来不及，原来一直坐在心里。', caption: true, w: 500, view: '0 0 800 520' }
        ] },
        { title: '第四站 / 没寄出的信', panels: [
          { mode: 'inside', words: '如果再见面，我该说什么？', view: '150 0 430 520' },
          { mode: 'ticket', words: '说今天。也说说明天。' },
          { mode: 'window', words: '你已经带着过去，走了很远。', caption: true, view: '180 0 440 520' }
        ] },
        { title: '第五站 / 天快亮了', panels: [
          { mode: 'journey', words: '电车穿过一片没有名字的星河。', caption: true, w: 470, light: true, sfx: '咔哒 咔哒' },
          { mode: 'inside', words: '到了。再往前，就要自己走了。', w: 470 },
          { mode: 'platform', words: '可是，我还没想好。', reply: '边走边想，也可以。', w: 340, rw: 340 }
        ] },
        { title: '终点站 / 明天', panels: [
          { mode: 'platform', words: '车门打开，风里有早餐的味道。', caption: true, w: 480 },
          { mode: 'ticket', words: '车票背面，多了两个字。' },
          { mode: 'window', words: '“向前。”', caption: true, view: '130 0 540 520' },
          { mode: 'journey', words: '下一次，要坐第一班车。', caption: true, w: 410, view: '0 100 800 330' }
        ] }
      ]
    },
    {
      id: 'cat-bookshop', kind: 'cat', title: '猫与旧书店', author: '米茶', genre: '治愈',
      description: '一只橘猫负责在旧书店替客人选书。它把一册夹着旧约定的薄书推到女孩面前，让一个普通午后慢了下来。',
      story: [
        { title: '第一页 / 一位不太热情的店员', panels: [
          { mode: 'outside', words: '巷子里有家书店，店员每天睡十八小时。', caption: true, w: 525 },
          { mode: 'cat', words: '你好，我想找一本……', view: '110 0 570 520' },
          { mode: 'cat', words: '喵。', w: 160, sfx: '啪嗒', view: '150 0 540 520' }
        ] },
        { title: '第二页 / 猫的推荐', panels: [
          { mode: 'book', words: '它把一本旧书推到我面前。', caption: true },
          { mode: 'inside', words: '这本没有书名。', view: '160 0 510 520' },
          { mode: 'quiet', words: '它选书，从来不看书名。', view: '340 0 460 520' },
          { mode: 'cat', words: '它看人。', caption: true, view: '100 0 590 520' }
        ] },
        { title: '第三页 / 夹在纸里的夏天', panels: [
          { mode: 'book', words: '书页里，夹着一张褪色的车票。', caption: true },
          { mode: 'book', words: '还有一句：一起去看海。' },
          { mode: 'inside', words: '奇怪，这字像我小时候写的。', reply: '旧书总记得一些事。', w: 460, rw: 360, view: '0 0 800 520' }
        ] },
        { title: '第四页 / 失约的人', panels: [
          { mode: 'book', words: '那年暑假，我答应过自己，要去很远的地方。', caption: true, view: '180 0 430 520' },
          { mode: 'inside', words: '后来，最远只走到了公司。', view: '90 0 510 520' },
          { mode: 'cat', words: '喵。', w: 150, sfx: '蹭', view: '120 0 560 520' }
        ] },
        { title: '第五页 / 先从今天开始', panels: [
          { mode: 'inside', words: '现在去，会不会太晚？', w: 390 },
          { mode: 'quiet', words: '书都还没读完，怎么会晚。', w: 420 },
          { mode: 'book', words: '我翻过一页，把明天的车票夹了进去。', caption: true, w: 520, view: '0 70 800 370' }
        ] },
        { title: '最后一页 / 店员下班了', panels: [
          { mode: 'outside', words: '出门前，我问它要不要一起去。', caption: true, w: 480 },
          { mode: 'cat', words: '呼噜……', w: 200, view: '100 0 600 520' },
          { mode: 'book', words: '好吧，回来给你带一条鱼。' },
          { mode: 'quiet', words: '午后的书店，又翻过了安静的一页。', caption: true, w: 510, view: '0 80 800 350' }
        ] }
      ]
    }
  ];

  var books = manuscripts.map(function (manuscript) {
    return {
      id: manuscript.id,
      title: manuscript.title,
      author: manuscript.author,
      genre: manuscript.genre,
      description: manuscript.description,
      accent: palettes[manuscript.kind].accent,
      cover: cover(manuscript.kind, manuscript.title, manuscript.author),
      pages: manuscript.story.map(function (chapter, index) { return page(manuscript, index, chapter); })
    };
  });

  root.MangaDemo = { books: books };
})(globalThis);
