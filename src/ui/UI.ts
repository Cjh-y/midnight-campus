import type { DocContent, QualityLevel, Settings } from "../core/types";

const $ = <T extends HTMLElement>(sel: string) => document.querySelector(sel) as T;

export interface UICallbacks {
  onStart: () => void;
  onQualityChange: (quality: QualityLevel) => void;
  onVolumeChange: (volume: number) => void;
  onSensitivityChange: (value: number) => void;
  onGrainChange: (enabled: boolean) => void;
  onResume: () => void;
  onPauseSettings: () => void;
  onQuitToMenu: () => void;
  onRestart: () => void;
  onEndingMenu: () => void;
  onCaptureClick: () => void;
}

export class UI {
  readonly callbacks: UICallbacks;
  settings: Settings = {
    quality: "high",
    volume: 0.7,
    sensitivity: 1,
    grain: true,
  };

  private boot = $("#boot-screen");
  private bootBar = $("#boot-progress");
  private menu = $("#menu");
  private exitScreen = $("#exit-screen");
  private hud = $("#hud");
  private pause = $("#pause");
  private ending = $("#ending");
  private controlsModal = $("#controls-modal");
  private settingsModal = $("#settings-modal");
  private docModal = $("#doc-modal");
  private prompt = $("#interact-prompt");
  private promptText = $("#interact-text");
  private subtitle = $("#subtitle");
  private subtitleText = $("#subtitle-text");
  private subtitleSpeaker = $("#subtitle-speaker");
  private toastEl = $("#toast");
  private chapter = $("#chapter-card");
  private chapterKicker = $("#chapter-kicker");
  private chapterTitle = $("#chapter-title");
  private objective = $("#objective-text");
  private staminaWrap = $("#stamina-wrap");
  private staminaBar = $("#stamina-bar");
  private reticle = $("#reticle");
  private clickToPlay = $("#click-to-play");
  private flashFx = $("#flash-fx");
  private filmGrain = $("#film-grain");
  private endingTitle = $("#ending-title");
  private endingText = $("#ending-text");
  private endingEpilogue = $("#ending-epilogue");
  private subtitleTimer = 0;
  private toastTimer = 0;
  private chapterTimer = 0;
  private docOpen = false;
  private closeDocCallback: (() => void) | null = null;
  private docCloseQueued = false;
  private settingsFromPause = false;

  constructor(callbacks: UICallbacks) {
    this.callbacks = callbacks;
    this.loadSettings();
    this.bind();
    this.applySettings();
    this.moveCursorLight(0.71, 0.45);
  }

  private loadSettings() {
    try {
      const raw = localStorage.getItem("midnight-campus-settings");
      if (raw) {
        const parsed = JSON.parse(raw);
        this.settings = {
          quality: parsed.quality ?? "high",
          volume: typeof parsed.volume === "number" ? parsed.volume : 0.7,
          sensitivity: typeof parsed.sensitivity === "number" ? parsed.sensitivity : 1,
          grain: parsed.grain !== false,
        };
      }
    } catch {
      // use defaults
    }
  }

  private saveSettings() {
    try {
      localStorage.setItem("midnight-campus-settings", JSON.stringify(this.settings));
    } catch {
      // ignore
    }
  }

  private bind() {
    $("#btn-start").addEventListener("click", () => this.callbacks.onStart());
    $("#btn-controls").addEventListener("click", () => this.showModal(this.controlsModal));
    $("#btn-exit").addEventListener("click", () => {
      this.menu.classList.add("hidden");
      this.exitScreen.classList.remove("hidden");
    });
    $("#btn-exit-back").addEventListener("click", () => {
      this.exitScreen.classList.add("hidden");
      this.menu.classList.remove("hidden");
    });
    $("#btn-settings").addEventListener("click", () => this.showModal(this.settingsModal));
    document.querySelectorAll<HTMLButtonElement>(".modal-close").forEach((el) => {
      el.addEventListener("click", () => {
        const id = el.dataset.close;
        const modal = id ? document.getElementById(id) : null;
        if (modal) this.hideModal(modal);
      });
    });
    $("#btn-resume").addEventListener("click", () => this.callbacks.onResume());
    $("#btn-pause-settings").addEventListener("click", () => {
      this.pause.classList.add("hidden");
      this.settingsFromPause = true;
      this.showModal(this.settingsModal);
      this.callbacks.onPauseSettings();
    });
    $("#btn-quit").addEventListener("click", () => this.callbacks.onQuitToMenu());
    $("#btn-ending-restart").addEventListener("click", () => this.callbacks.onRestart());
    $("#btn-ending-menu").addEventListener("click", () => this.callbacks.onEndingMenu());

    document.querySelectorAll<HTMLButtonElement>("[data-quality]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const quality = btn.dataset.quality as QualityLevel;
        this.setQuality(quality);
        this.callbacks.onQualityChange(quality);
      });
    });

    const volume = $<HTMLInputElement>("#volume");
    volume.addEventListener("input", () => {
      this.settings.volume = Number(volume.value) / 100;
      $("#volume-value").textContent = `${volume.value}%`;
      this.callbacks.onVolumeChange(this.settings.volume);
      this.saveSettings();
    });

    const sensitivity = $<HTMLInputElement>("#sensitivity");
    sensitivity.addEventListener("input", () => {
      this.settings.sensitivity = Number(sensitivity.value) / 100;
      $("#sensitivity-value").textContent = this.settings.sensitivity.toFixed(1);
      this.callbacks.onSensitivityChange(this.settings.sensitivity);
      this.saveSettings();
    });

    const grain = $<HTMLInputElement>("#grain-toggle");
    grain.addEventListener("change", () => {
      this.settings.grain = grain.checked;
      this.setGrain(grain.checked);
      this.callbacks.onGrainChange(grain.checked);
      this.saveSettings();
    });

    $("#doc-close").addEventListener("click", () => this.closeDoc());
    this.clickToPlay.addEventListener("click", () => this.callbacks.onCaptureClick());
    window.addEventListener("mousemove", (e) => {
      if (this.menu.classList.contains("hidden")) return;
      this.moveCursorLight(e.clientX / window.innerWidth, e.clientY / window.innerHeight);
    });
    window.addEventListener("keydown", (e) => {
      if (this.docOpen && (e.code === "KeyE" || e.code === "Enter" || e.code === "Escape")) {
        e.preventDefault();
        e.stopPropagation();
        this.closeDoc();
      }
    }, true);
  }

  private applySettings() {
    this.setQuality(this.settings.quality);
    const volume = $<HTMLInputElement>("#volume");
    volume.value = String(Math.round(this.settings.volume * 100));
    $("#volume-value").textContent = `${Math.round(this.settings.volume * 100)}%`;
    const sensitivity = $<HTMLInputElement>("#sensitivity");
    sensitivity.value = String(Math.round(this.settings.sensitivity * 100));
    $("#sensitivity-value").textContent = this.settings.sensitivity.toFixed(1);
    const grain = $<HTMLInputElement>("#grain-toggle");
    grain.checked = this.settings.grain;
    this.setGrain(this.settings.grain);
  }

  setQuality(q: QualityLevel) {
    this.settings.quality = q;
    document.querySelectorAll<HTMLButtonElement>("[data-quality]").forEach((b) => {
      b.classList.toggle("active", b.dataset.quality === q);
    });
    this.saveSettings();
  }

  setGrain(enabled: boolean) {
    this.settings.grain = enabled;
    this.filmGrain.classList.toggle("disabled", !enabled);
  }

  private moveCursorLight(x: number, y: number) {
    const light = document.getElementById("menu-cursor-light");
    if (light) {
      light.style.left = `${Math.max(48, Math.min(88, x * 100))}%`;
      light.style.top = `${Math.max(20, Math.min(78, y * 100))}%`;
    }
  }

  setBootProgress(percent: number) {
    this.bootBar.style.width = `${Math.max(0, Math.min(100, percent))}%`;
  }

  hideBoot() {
    this.boot.classList.add("fade-out");
    window.setTimeout(() => this.boot.classList.add("hidden"), 1100);
  }

  showMenu() {
    this.menu.classList.remove("hidden");
    this.hud.classList.add("hidden");
    this.pause.classList.add("hidden");
    this.exitScreen.classList.add("hidden");
    this.ending.classList.add("hidden");
    this.clickToPlay.classList.add("hidden");
    this.hidePrompt();
  }

  hideMenu() {
    this.menu.classList.add("hidden");
  }

  showHUD() {
    this.hud.classList.remove("hidden");
  }

  hideHUD() {
    this.hud.classList.add("hidden");
  }

  setObjective(text: string) {
    if (this.objective.textContent !== text) {
      this.objective.textContent = text;
      this.objective.animate(
        [
          { opacity: 0, transform: "translateY(4px)" },
          { opacity: 1, transform: "translateY(0)" },
        ],
        { duration: 420, easing: "ease-out" }
      );
    }
  }

  showPrompt(label: string) {
    this.promptText.textContent = label;
    this.prompt.classList.remove("hidden");
    this.reticle.classList.add("active");
  }

  hidePrompt() {
    this.prompt.classList.add("hidden");
    this.reticle.classList.remove("active");
  }

  showSubtitle(text: string, speaker = "", duration = 4) {
    window.clearTimeout(this.subtitleTimer);
    this.subtitleText.textContent = text;
    this.subtitleSpeaker.textContent = speaker;
    this.subtitleSpeaker.style.display = speaker ? "block" : "none";
    this.subtitle.classList.remove("hidden");
    // restart animation
    this.subtitle.style.animation = "none";
    void this.subtitle.offsetHeight;
    this.subtitle.style.animation = "";
    this.subtitleTimer = window.setTimeout(() => this.hideSubtitle(), duration * 1000);
  }

  hideSubtitle() {
    this.subtitle.classList.add("hidden");
    window.clearTimeout(this.subtitleTimer);
  }

  showToast(text: string, duration = 2.6) {
    window.clearTimeout(this.toastTimer);
    this.toastEl.textContent = text;
    this.toastEl.classList.remove("hidden");
    this.toastEl.style.animation = "none";
    void this.toastEl.offsetHeight;
    this.toastEl.style.animation = "";
    this.toastTimer = window.setTimeout(() => this.toastEl.classList.add("hidden"), duration * 1000);
  }

  showChapter(kicker: string, title: string, duration = 3.2) {
    window.clearTimeout(this.chapterTimer);
    this.chapterKicker.textContent = kicker;
    this.chapterTitle.textContent = title;
    this.chapter.classList.remove("hidden");
    this.chapter.style.animation = "none";
    void this.chapter.offsetHeight;
    this.chapter.style.animation = "";
    this.chapterTimer = window.setTimeout(() => this.chapter.classList.add("hidden"), duration * 1000);
  }

  setStamina(percent: number, visible: boolean) {
    this.staminaBar.style.width = `${Math.max(0, Math.min(100, percent))}%`;
    this.staminaWrap.classList.toggle("show", visible);
  }

  showDoc(doc: DocContent, onClose?: () => void) {
    this.docOpen = true;
    this.closeDocCallback = onClose ?? null;
    $("#doc-kicker").textContent = doc.kicker;
    $("#doc-title").textContent = doc.title;
    $("#doc-body").innerHTML = doc.html;
    this.docModal.classList.remove("hidden");
    this.hidePrompt();
    document.exitPointerLock?.();
  }

  closeDoc() {
    if (!this.docOpen) return;
    this.docOpen = false;
    this.docModal.classList.add("hidden");
    const cb = this.closeDocCallback;
    this.closeDocCallback = null;
    cb?.();
  }

  get isDocOpen() {
    return this.docOpen;
  }

  showPause() {
    this.pause.classList.remove("hidden");
    this.docModal.classList.add("hidden");
    this.clickToPlay.classList.add("hidden");
    document.exitPointerLock?.();
  }

  hidePause() {
    this.pause.classList.add("hidden");
  }

  get isPauseOpen() {
    return !this.pause.classList.contains("hidden");
  }

  showClickToPlay() {
    this.clickToPlay.classList.remove("hidden");
  }

  hideClickToPlay() {
    this.clickToPlay.classList.add("hidden");
  }

  flash(on: boolean) {
    this.flashFx.classList.toggle("on", on);
  }

  showEnding(title: string, text: string, epilogue: string) {
    this.hideHUD();
    this.pause.classList.add("hidden");
    this.docModal.classList.add("hidden");
    this.clickToPlay.classList.add("hidden");
    this.endingTitle.textContent = title;
    this.endingText.textContent = text;
    this.endingEpilogue.textContent = epilogue;
    this.ending.classList.remove("hidden");
  }

  hideEnding() {
    this.ending.classList.add("hidden");
  }

  showModal(modal: HTMLElement) {
    modal.classList.remove("hidden");
  }

  hideModal(modal: HTMLElement) {
    modal.classList.add("hidden");
    if (modal === this.settingsModal && this.settingsFromPause) {
      this.settingsFromPause = false;
      this.pause.classList.remove("hidden");
    }
  }

  closeAllModals() {
    this.controlsModal.classList.add("hidden");
    this.settingsModal.classList.add("hidden");
  }

  get isAnyMenuOpen() {
    return !this.menu.classList.contains("hidden") || !this.ending.classList.contains("hidden");
  }

  setClock(text = "02:17") {
    $("#clock-time").textContent = text;
  }
}
