import "./style.css";
import { Game } from "./core/Game";
import * as THREE from "three";

declare global {
  interface Window {
    __midnight: Game;
  }
}

function showFatal(message: string) {
  const boot = document.getElementById("boot-screen");
  if (!boot) return;
  boot.innerHTML = `<div class="boot-mark">SYSTEM FAILURE</div><div class="boot-caption">${message}</div>`;
}

// Let the loading screen paint once before the synchronous world build and
// shader pre-warm claim the main thread.
requestAnimationFrame(() => {
  window.setTimeout(() => {
    try {
      const game = new Game();
      window.__midnight = game;
      (window as any).__THREE = THREE;
    } catch (error) {
      console.error(error);
      const message =
        error instanceof Error && /webgl/i.test(error.message)
          ? "当前浏览器无法创建 WebGL 上下文。请开启硬件加速后重试。"
          : "游戏初始化失败。请刷新页面，或检查浏览器是否支持 WebGL2。";
      showFatal(message);
    }
  }, 40);
});
