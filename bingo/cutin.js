"use strict";

// Keep the movie attached to the existing shot clock, even on slow connections.
function playCutIn(index, delay, duration) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const layer = document.getElementById("cutin");
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  video.src = "clips/" + (index + 1) + ".mp4?v=motion2";
  video.onplaying = () => video.classList.add("playing");
  layer.replaceChildren(video);
  const start = () => {
    if (video.isConnected) video.play().catch(() => video.remove());
  };
  if (delay) setTimeout(start, delay);
  else start();
  setTimeout(() => {
    video.pause();
    video.remove();
  }, delay + duration);
}
