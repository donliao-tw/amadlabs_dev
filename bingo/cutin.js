"use strict";

// 特效跟著姓氏走，調換主持人按鍵順序也不會換招。
var playCutIn = (function () {
  var moves = {
    王: ["#ff4326", "#ffdf54", "M0 0 Q50 -20 76 -8 L52 -4 Q87 5 110 -6 Q87 21 0 0", -14],
    林: ["#00a078", "#caff54", "M0 0 Q65 -36 110 0 Q61 -20 0 0", 12],
    陳: ["#1975ee", "#83ffff", "M0 0 L68 -12 112 0 68 6Z", -9],
    蕭: ["#9030ea", "#ff9cf5", "M0 0 L48 -15 94 0 48 -6Z M32 0 L80 -12 126 0 80 -4Z", 18],
    黃: ["#ff9500", "#ffff72", "M0 0 L66 -17 53 -3 118 -12 39 11 47 -2Z", -18],
    劉: ["#0084af", "#55ffdb", "M0 0 Q38 -32 64 -13 T114 -8 Q78 13 58 -4 T0 0", 10],
    鄭: ["#ed237b", "#ffcbdf", "M0 0 Q32 -29 63 -9 L52 -2 66 6 Q31 20 0 0", -6]
  };

  function burst(shape) {
    var lines = "";
    for (var i = 0; i < 108; i++) {
      var start = 260 + i * 97 % 480;
      lines += '<path transform="rotate(' + i * 137.5 + ')" fill="' +
        (i % 3 ? '#fff' : '#080b22') + '" opacity=".55" d="M' + start + ' 0 L1350 -' +
        (3 + i % 16) + ' V5Z"/>';
    }
    for (var j = 0; j < 28; j++) {
      lines += '<path transform="rotate(' + j * 137.5 + ') translate(' +
        (205 + j * 67 % 490) + ') scale(' + (1 + j % 5 * .52) +
        ')" fill="var(--light)" d="' + shape + '"/>';
    }
    return '<svg class="rays" viewBox="-520 -450 1600 900"><g>' + lines + '</g></svg>';
  }

  function portrait(art,name) {
    var x = art.pivot[0], y = art.pivot[1];
    var hx = x + (art.hand[0] - x) * .87, hy = y + (art.hand[1] - y) * .87;
    return '<div class="hero" style="width:' + art.w + 'px">' +
      '<i style="position:absolute;border-radius:50%;background:#083993;width:39px;height:40px;left:' + (x-17) + 'px;top:' + (y-20) + 'px"></i>' +
      '<img src="' + art.body + '">' + expression(name) + '<div class="swing" style="transform-origin:' + x + 'px ' + y + 'px">' +
      '<svg width="260" height="340" style="left:' + (hx - 130) + 'px;top:' + (hy - 310) + 'px;transform:rotate(-46deg) scale(.69);transform-origin:130px 310px">' +
      '<defs><pattern id="strings" width="6" height="6" patternUnits="userSpaceOnUse"><path d="M6 0H0V6" fill="none" stroke="white" stroke-width="1.2"/></pattern></defs>' +
      '<path stroke="#10142c" stroke-width="7" d="M130 150V330"/><path stroke="white" stroke-width="3" d="M130 150V280"/>' +
      '<path stroke="#151932" stroke-width="12" d="M130 276V330"/>' +
      '<ellipse cx="130" cy="93" rx="55" ry="70" fill="#10142c66" stroke="#090e27" stroke-width="12"/>' +
      '<ellipse cx="130" cy="93" rx="55" ry="70" fill="url(#strings)" stroke="var(--light)" stroke-width="6"/></svg>' +
      '<img src="' + art.arm + '"></div></div>';
  }

  return function (index, delay, duration, preview) {
    var name = COACHES[index].name, move = moves[name], art = window.COACH_ART && COACH_ART[name];
    if (!move || !art || (!preview && matchMedia("(prefers-reduced-motion: reduce)").matches)) return;
    var layer = document.createElement("div");
    layer.className = "special";
    layer.style.cssText = "--tone:" + move[0] + ";--light:" + move[1] + ";--tilt:" + move[3] +
      "deg;--delay:" + delay + "ms;--time:" + duration + "ms";
    layer.innerHTML = '<div class="strip">' + burst(move[2]) + '</div>' + portrait(art,name);
    if (name === "王") {
      for (var i=0; i<16; i++) {
        var ember = document.createElement("div");
        ember.className = "ember";
        ember.style.cssText = "left:" + (i*6.6) + "%;--rise:" + (i*47%160) + "px;--pace:" + (310+i*73%240) + "ms";
        layer.insertBefore(ember, layer.querySelector(".hero"));
      }
    }
    document.getElementById("cutin").replaceChildren(layer);
    layer.onanimationend = function (event) {
      if (event.target === layer && !preview) layer.remove();
    };
  };
})();
