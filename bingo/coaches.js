/* 七位教練。順序就是下方按鈕由左到右，也是鍵盤 1～7。
   立繪在 bingo-src/coaches/<姓>.png，改圖後執行 python bingo-src/make_art.py 重新產生 coach-art.js；
   沒有立繪的教練顯示積木小人。 */
"use strict";
var COACHES = [
  { name: "王", color: "#c8452b" },
  { name: "林", color: "#2f7d4f" },
  { name: "陳", color: "#2d5f9a" },
  { name: "蕭", color: "#7a4a94" },
  { name: "黃", color: "#b97f0c" },
  { name: "劉", color: "#1f7f86" },
  { name: "鄭", color: "#a83b68" }
];

// 七個試播位置共用王教練。抽號紀錄仍使用 COACHES 的原始索引。
var WANG_FX = [
  { label: "火星", color: "#cc4417" },
  { label: "紫電", color: "#7234ac" },
  { label: "冰晶", color: "#006e9e" },
  { label: "光環", color: "#bb236a" },
  { label: "墨線", color: "#252533" },
  { label: "流星", color: "#946600" },
  { label: "震波", color: "#b42824" }
];
var SHOT_SLOTS = WANG_FX.map(function (fx) {
  return { name: COACHES[0].name, color: fx.color, label: fx.label, coachIndex: 0 };
});
