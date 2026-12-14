/* 七位教練。順序就是下方按鈕由左到右，也是鍵盤 1～7。
   立繪在 bingo-src/coaches/<姓>.png，改圖後執行 python bingo-src/make_art.py 重新產生 coach-art.js；
   沒有立繪的教練顯示積木小人。 */
"use strict";
var COACHES = [
  { name: "王", light: "#ffb32c", color: "#c8452b" },
  { name: "林", light: "#71ffba", color: "#2f7d4f" },
  { name: "陳", light: "#8cffff", color: "#2d5f9a" },
  { name: "蕭", light: "#f0a3ff", color: "#7a4a94" },
  { name: "黃", light: "#ffef45", color: "#b97f0c" },
  { name: "劉", light: "#1feced", color: "#1f7f86" },
  { name: "鄭", light: "#ffabda", color: "#a83b68" }
];
