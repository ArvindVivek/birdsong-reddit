/* Birdsong: the drawings. Flat shapes in the colors of the scene, with no outlines.
 * Everything here is markup or a small picture made on a canvas. Nothing is fetched.
 */
var BirdsongArt = (function () {
  'use strict';
  var INK = '#2A1840', CREAM = '#FFF6E6', SUN = '#FFB627', NEAR = '#7A5EB0';

  // A perched songbird, beak to the right, feet at the foot of the box.
  var BIRD = '<svg class="bird" viewBox="0 0 44 40" aria-hidden="true">' +
    '<path fill="' + INK + '" d="M13 27 L1 37 L7 38 L17 31 Z"/>' +
    '<ellipse fill="' + INK + '" cx="20" cy="22" rx="13" ry="9.5" transform="rotate(-18 20 22)"/>' +
    '<circle fill="' + INK + '" cx="30" cy="12" r="7.5"/>' +
    '<path fill="' + INK + '" d="M36 9 L44 12.5 L36 15.5 Z"/>' +
    '<path fill="' + INK + '" d="M17.5 29 h3 v10 h-3 Z M23.5 29 h3 v10 h-3 Z"/>' +
    '<ellipse fill="' + NEAR + '" cx="17.5" cy="22.5" rx="8" ry="4.6" transform="rotate(-18 17.5 22.5)"/>' +
    '<circle fill="' + CREAM + '" cx="32" cy="10.5" r="1.6"/>' +
    '</svg>';
  // Right: a tick on a cream disc. Wrong: a cross on a cream disc. Shapes, so neither leans on a color.
  var TICK = '<svg class="tick" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="12" fill="' + CREAM + '"/>' +
    '<path d="M6 12.5 L10.5 17 L18.5 7.5" fill="none" stroke="' + INK + '" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  var CROSS = '<svg class="cross" viewBox="0 0 28 28" aria-hidden="true"><circle cx="14" cy="14" r="14" fill="' + CREAM + '"/>' +
    '<path d="M8 8 L20 20 M20 8 L8 20" fill="none" stroke="' + INK + '" stroke-width="4" stroke-linecap="round"/></svg>';
  // The pointer of the tutorial: a quill feather. Its point is 7 px across and 5 px down the box.
  var HAND = '<svg viewBox="0 0 56 56" aria-hidden="true">' +
    '<path fill="' + NEAR + '" d="M9 8 C25 6 43 17 46 35 C47 42 46 48 50 55 L45 55 C41 49 35 47 30 43 C17 36 9 23 9 8 Z"/>' +
    '<path fill="' + CREAM + '" d="M7 5 C23 3 41 14 44 32 C45 39 44 45 48 52 L43 52 C39 46 33 44 28 40 C15 33 7 20 7 5 Z"/>' +
    '<path fill="none" stroke="' + NEAR + '" stroke-width="2" stroke-linecap="round" d="M11 9 C22 20 34 34 45 51"/>' +
    '<path fill="' + SUN + '" d="M7 5 L19 7 C15 9 11 13 9 18 Z"/>' +
    '</svg>';
  var SOUND_ON = '<svg viewBox="0 0 28 28" aria-hidden="true"><path fill="' + INK + '" d="M4 10 h5 l7 -6 v20 l-7 -6 h-5 Z"/>' +
    '<path fill="none" stroke="' + INK + '" stroke-width="2.6" stroke-linecap="round" d="M19.5 10 C21.5 12 21.5 16 19.5 18 M22.5 6.5 C26.5 10.5 26.5 17.5 22.5 21.5"/></svg>';
  var SOUND_OFF = '<svg viewBox="0 0 28 28" aria-hidden="true"><path fill="' + INK + '" d="M4 10 h5 l7 -6 v20 l-7 -6 h-5 Z"/>' +
    '<path fill="none" stroke="' + INK + '" stroke-width="2.8" stroke-linecap="round" d="M19.5 10.5 L26 17.5 M26 10.5 L19.5 17.5"/></svg>';
  // The rays of the risen sun, fanned over the Sing button.
  function rays(n) {
    var out = '<svg class="rays" viewBox="-100 -60 200 60" preserveAspectRatio="none" aria-hidden="true">', i, a, c, s, x0, y0;
    for (i = 0; i < n; i++) {
      a = Math.PI * (0.08 + 0.84 * i / (n - 1)); c = -Math.cos(a); s = -Math.sin(a);
      x0 = c * 100; y0 = s * 60;
      out += '<path fill="' + SUN + '" d="M' + (c * 78 - s * 6).toFixed(1) + ' ' + (s * 46 + c * 4).toFixed(1) + ' L' + x0.toFixed(1) + ' ' + y0.toFixed(1) +
        ' L' + (c * 78 + s * 6).toFixed(1) + ' ' + (s * 46 - c * 4).toFixed(1) + ' Z"/>';
    }
    return out + '</svg>';
  }

  // Small pictures for the bursts, drawn once on a canvas of their own.
  function picture(size, draw) {
    var c = document.createElement('canvas'), img = new Image();
    c.width = c.height = size;
    draw(c.getContext('2d'), size);
    img.src = c.toDataURL();
    return img;
  }
  // A bird on the wing, seen from far off.
  function flyer(color, size) {
    return picture(size, function (g, n) {
      var k = n / 48;
      g.scale(k, k); g.fillStyle = color;
      g.beginPath();
      g.moveTo(1, 15); g.quadraticCurveTo(14, 7, 24, 21); g.quadraticCurveTo(34, 7, 47, 15);
      g.quadraticCurveTo(35, 16, 27, 33); g.lineTo(21, 33); g.quadraticCurveTo(13, 16, 1, 15);
      g.closePath(); g.fill();
    });
  }
  // A loose feather.
  function feather(color) {
    return picture(40, function (g) {
      g.fillStyle = color;
      g.beginPath();
      g.moveTo(4, 36); g.quadraticCurveTo(6, 10, 34, 4); g.quadraticCurveTo(32, 30, 8, 36);
      g.closePath(); g.fill();
    });
  }

  return { INK: INK, CREAM: CREAM, SUN: SUN, NEAR: NEAR, BIRD: BIRD, TICK: TICK, CROSS: CROSS, HAND: HAND, TIP: [7, 5],
           SOUND_ON: SOUND_ON, SOUND_OFF: SOUND_OFF, rays: rays, flyer: flyer, feather: feather };
})();
