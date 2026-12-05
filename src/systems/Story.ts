import * as THREE from "three";
import type { DocContent, Interactable } from "../core/types";
import type { World } from "../world/World";
import type { Player } from "../player/Player";
import type { InteractionSystem } from "./Interaction";
import type { UI } from "../ui/UI";
import type { AudioEngine } from "./Audio";
import type { PostFX } from "./PostFX";
import type { Weather } from "./Weather";
import { createApparition, createReflectionShadow, type Apparition } from "../world/entity";
import { createChair, createDesk, createPuddle } from "../world/props";
import { makeBox, makePlane } from "../world/geometry";
import { posterTexture, signTexture } from "../world/textures";
import { makePosterMaterial } from "../world/materials";

export interface StoryHost {
  world: World;
  player: Player;
  interaction: InteractionSystem;
  ui: UI;
  audio: AudioEngine;
  postFX: PostFX;
  weather: Weather;
  openDocument: (doc: DocContent, onClose?: () => void) => void;
  endGame: () => void;
}

interface PendingEvent {
  at: number;
  fn: () => void;
}

interface EntityState {
  apparition: Apparition;
  light: THREE.PointLight;
  shadow: THREE.Mesh;
  active: boolean;
  targetOpacity: number;
  baseY: number;
  idleTime: number;
  lightStrength: number;
  lightPosition: THREE.Vector3;
}

const DOCS = {
  guardLog: {
    kicker: "门卫室 · 值班记录",
    title: "2016 年 11 月 3 日",
    html: `<p class="small">明川中学 门卫值班记录　夜班：周德海</p>
<p>01:12　校区巡查完毕。无异常。</p>
<p>01:58　教学楼二层东侧教师办公室仍有灯光。联系方文斌老师，对方称在批改试卷。</p>
<p>02:05　方老师来电，要求关闭西侧楼梯间防火门，称有学生滞留。我按了总控。</p>
<p>02:11　广播系统自行启动，无法关闭。</p>
<p class="red">02:17　二层传来响声。四楼也有人影。我没有上去。</p>
<p>02:20　值班电话占线。</p>
<p class="hand">—— 那孩子没有从大门出去。<br/>我查了监控。<br/>我什么都没说。</p>`,
  },
  campusBoard: {
    kicker: "校园公告栏 · 寻人启事",
    title: "林夏 · 高二（3）班",
    html: `<p class="small">张贴日期：2016 年 11 月 4 日　发布：校保卫处</p>
<p>林夏，女，17 岁，高二（3）班学生。于 11 月 3 日夜间自习后未返回宿舍，最后出现在教学楼二层西侧。</p>
<p>身高约 163 cm，短发，离校时穿深色校服，未携带行李。</p>
<p class="red">如有线索，请联系校保卫处或拨打校内电话 8017。</p>
<p class="hand">有人在照片右下角用铅笔写了一行小字：<br/>“她不是离家出走。”</p>`,
  },
  homework: {
    kicker: "103 教室 · 学生作业",
    title: "最后一篇周记",
    html: `<p class="small">林夏　高二（3）班　2016.11.02</p>
<p class="hand">《雨》</p>
<p>今天的雨从下午一直下到晚自习。方老师说，雨水会把所有声音都盖住。我不太相信。</p>
<p>晚自习前，我去办公室交作业，看见他把一份试卷塞进了碎纸机。他没有发现我。或者说，他发现了。</p>
<p>他让我放学后留下。他说，只要我什么都不说，就没有人需要知道。</p>
<p>可我不想变成那种什么都不说的人。</p>
<p class="red">如果我今晚没有回来，请看看点名册。</p>`,
  },
  attendance: {
    kicker: "103 教室 · 点名册",
    title: "高二（3）班 晚自习点名",
    html: `<p class="small">日期：2016 年 11 月 2 日　值班教师：方文斌</p>
<p>应到 42 人　实到 40 人</p>
<p>缺席：林夏、周行</p>
<p class="red">21:38　周行离开教学楼，未登记。</p>
<p>21:40　林夏被方文斌老师带离教室。</p>
<p>22:30　点名结束。林夏未归。</p>
<p class="hand">页脚有人反复描过同一个时间：<br/>02:17　02:17　02:17　02:17</p>`,
  },
  officeFile: {
    kicker: "二层教师办公室 · 值班教师日志",
    title: "被撕下又放回的一页",
    html: `<p class="small">2016 年 11 月 3 日　值班教师：方文斌</p>
<p>01:40　巡查教学楼。</p>
<p>01:55　发现高二（3）班林夏滞留。要求其交出手机。</p>
<p>02:03　该生离开办公室，前往西侧楼梯间。</p>
<p>02:06　为防止其返回，通知门卫关闭西侧楼梯间防火门。</p>
<p class="red">02:17　听到楼梯间内异响，未前往查看。</p>
<p>02:30　离开学校。</p>
<p class="hand">试卷的事不能让别人知道。<br/>她只是被关一会儿。<br/>我没有想到会——</p>
<p class="small">夹页里还有另一张纸，是林夏的字迹：</p>
<p class="hand">周行：<br/>那天晚上你看见我上楼了，对吗？<br/>你什么都没说。<br/>我不怪你。你只是害怕。<br/>但请你把我的名字带出去。</p>`,
  },
  officePhoto: {
    kicker: "二层教师办公室 · 相框",
    title: "高二（3）班 · 秋游合影",
    html: `<p>照片背面贴着一张褪色的标签：</p>
<p class="small">明川中学高二（3）班秋游合影 · 2016.10.21</p>
<p class="small">后排右一：林夏　后排左二：周行</p>
<p class="hand">照片里的林夏看着镜头。<br/>她身后的教学楼，二层有一扇窗亮着灯。<br/>你记得那一天，她借过你的伞。</p>`,
  },
  lobbyNotice: {
    kicker: "一层大厅 · 公告栏",
    title: "关于恢复夜间巡查的通知",
    html: `<p class="small">明川中学总务处　2016 年 10 月 28 日</p>
<p>为加强校园安全管理，自本周起恢复教学楼夜间巡查制度。</p>
<p>巡查时间：每日 01:30、02:30。</p>
<p>巡查区域：教学楼一至四层、实验楼、体育馆。</p>
<p class="red">注意：西侧楼梯间防火门在夜间须保持关闭。</p>
<p class="hand">通知右下角被撕掉了一角。<br/>剩下的纸背上，有人用红笔写：<br/>“门是锁着的。是谁锁的？”</p>`,
  },
  corridorNotice: {
    kicker: "一层走廊 · 公告栏",
    title: "十一月考试安排",
    html: `<p class="small">高二年级组　2016 年 10 月</p>
<p>11 月 7 日　语文 / 数学</p>
<p>11 月 8 日　英语 / 理综</p>
<p class="red">考试期间，请各班保持教室整洁，严禁携带与考试无关的物品。</p>
<p class="hand">在通知的下方，有人用铅笔写了很多遍：<br/>“她看见了。”</p>`,
  },
} satisfies Record<string, DocContent>;

export class Story {
  readonly host: StoryHost;
  started = false;
  ended = false;

  flags = {
    gateEntered: false,
    guardKey: false,
    doorOpened: false,
    enteredBuilding: false,
    event1Started: false,
    event1Done: false,
    broadcast1: false,
    classEntered: false,
    homeworkRead: false,
    attendanceRead: false,
    officeKey: false,
    classAnomaly: false,
    stairsEvent: false,
    onSecondFloor: false,
    officeUnlocked: false,
    officeEntered: false,
    fileRead: false,
    hasEvidence: false,
    anomalyStarted: false,
    anomaly1f: false,
    finalEntityShown: false,
    finalSequence: false,
    finalDoorsOpen: false,
    endingTriggered: false,
    mainDoorMessageCooldown: 0,
  };

  private pending: PendingEvent[] = [];
  private gameTime = 0;
  private event1Entity?: EntityState;
  private stairEntity?: EntityState;
  private finalEntity?: EntityState;
  private blackboardAnomaly?: THREE.Object3D;
  private movedFurniture?: THREE.Group;
  private anomaly1fGroup?: THREE.Group;
  private anomalyPosters?: THREE.Group;
  private nextAmbient = 27;
  private ambientSeed = 0;
  private chapterShown2f = false;
  private heartbeatStop = 0;
  private whisperCooldown = 0;
  private finalInteraction?: Interactable;
  private entityLight?: THREE.PointLight;

  constructor(host: StoryHost) {
    this.host = host;
    // Build story-only props and interactions before the initial prewarm pass
    // so every material that can appear later is already compiled.
    this.setupInteractions();
    this.setupApparitions();
    this.setupAnomalyProps();
  }

  start() {
    if (this.started) return;
    this.started = true;
    this.host.audio.setTension(0.12);
    this.host.ui.setObjective("走到校门前");
    this.host.ui.showChapter("PROLOGUE · 02:17", "回到校园", 3.6);
    this.schedule(1.4, () => {
      this.host.ui.showSubtitle("雨刚停。校门口的灯还亮着。", "", 4.2);
    });
    this.schedule(5.8, () => {
      this.host.ui.showToast("按 F 打开手电筒 · 按 E 调查", 3.4);
    });
    this.schedule(6.5, () => {
      this.host.ui.showSubtitle("你收到过一条来自林夏的语音。现在是凌晨两点十七分。", "语音留言", 5.2);
    });
  }

  private schedule(delay: number, fn: () => void) {
    this.pending.push({ at: this.gameTime + delay, fn });
  }

  private setupInteractions() {
    const { world, interaction } = this.host;
    const bind = (
      id: string,
      hotspot: string,
      label: string,
      onInteract: () => void,
      opts: { range?: number; focus?: THREE.Vector3; oneShot?: boolean } = {}
    ) => {
      const object = world.hotspots.get(hotspot);
      if (!object) {
        console.warn(`Missing hotspot: ${hotspot}`);
        return;
      }
      const item: Interactable = {
        id,
        label,
        object,
        range: opts.range ?? 2.25,
        enabled: true,
        oneShot: opts.oneShot,
        onInteract,
        focusOffset: opts.focus,
      };
      interaction.add(item);
      return item;
    };

    bind("campus-board", "campus-board", "查看寻人启事", () => {
      this.host.audio.playPaper();
      this.host.openDocument(DOCS.campusBoard);
    }, { focus: new THREE.Vector3(0, 1.6, 0) });

    bind("guard-log", "guard-log", "翻看门卫值班记录", () => {
      this.host.audio.playPaper();
      this.host.openDocument(DOCS.guardLog, () => {
        if (!this.flags.guardKey) {
          this.host.ui.showSubtitle("值班钥匙应该在抽屉里。", "", 3.2);
          this.host.ui.setObjective("在门卫室找到值班钥匙");
        }
      });
    }, { focus: new THREE.Vector3(0, 0.1, 0) });

    bind("guard-key", "guard-key", "拿起值班钥匙", () => {
      this.flags.guardKey = true;
      this.host.audio.playPickup();
      const key = world.hotspots.get("guard-key");
      if (key) key.visible = false;
      interaction.enable("guard-key", false);
      this.host.ui.showToast("获得：值班钥匙", 2.8);
      this.host.ui.setObjective("用值班钥匙打开教学楼正门");
      this.host.ui.showSubtitle("钥匙上贴着一张褪色的标签：教学楼正门。", "", 4.0);
      this.schedule(1.6, () => this.host.audio.playBroadcastChime());
      this.schedule(2.1, () => {
        this.host.audio.speak("周行同学，请立即到教学楼。重复，周行同学。", 0.64, 0.76);
        this.host.ui.showSubtitle("周行同学，请立即到教学楼。重复，周行同学。", "校园广播 · 02:17", 5.4);
      });
    }, { focus: new THREE.Vector3(0, 0, 0) });

    bind("main-door", "door:main-left", "推开教学楼正门", () => this.handleMainDoor(), {
      focus: new THREE.Vector3(0, 1.15, 0),
      range: 2.4,
    });

    bind("lobby-notice", "lobby-notice", "查看大厅公告", () => {
      this.host.audio.playPaper();
      this.host.openDocument(DOCS.lobbyNotice);
    }, { focus: new THREE.Vector3(0, 0, 0) });

    bind("corridor-notice", "corridor-notice", "查看走廊公告栏", () => {
      this.host.audio.playPaper();
      this.host.openDocument(DOCS.corridorNotice);
    }, { focus: new THREE.Vector3(0, 0, 0) });

    bind("class-homework", "class-homework", "翻开林夏的周记", () => {
      this.flags.homeworkRead = true;
      this.host.audio.playPaper();
      this.host.openDocument(DOCS.homework, () => {
        this.host.ui.showSubtitle("林夏的字很轻，像是怕被谁听见。", "", 3.4);
        this.checkClassClues();
      });
    }, { focus: new THREE.Vector3(0, 0.05, 0) });

    bind("class-attendance", "class-attendance", "查看晚自习点名册", () => {
      this.flags.attendanceRead = true;
      this.host.audio.playPaper();
      this.host.openDocument(DOCS.attendance, () => {
        this.host.ui.showSubtitle("你的名字也在上面。21:38。", "", 3.8);
        this.checkClassClues();
      });
    }, { focus: new THREE.Vector3(0, 0.02, 0) });

    bind("class-key", "class-key", "拿起办公室备用钥匙", () => {
      if (!this.flags.homeworkRead && !this.flags.attendanceRead) {
        this.host.ui.showSubtitle("先看看教室里留下的东西。也许能知道这把钥匙为什么在这里。", "", 3.8);
        return;
      }
      this.flags.officeKey = true;
      this.host.audio.playPickup();
      const key = world.hotspots.get("class-key");
      if (key) key.visible = false;
      interaction.enable("class-key", false);
      this.host.ui.showToast("获得：教师办公室备用钥匙", 3);
      this.host.ui.setObjective("沿西侧楼梯前往二层教师办公室");
      this.triggerClassroomAnomaly();
    }, { focus: new THREE.Vector3(0, 0, 0), oneShot: false });

    // locked doors and flavour interactions
    bind("door-101", "door:class101-door", "推开 101 教室", () => {
      this.host.audio.playDoorLock();
      this.host.ui.showSubtitle("门锁着。里面的桌椅被推到了墙边。", "", 3.2);
    }, { focus: new THREE.Vector3(0, 1.05, 0) });
    bind("door-102", "door:class102-door", "推开 102 教室", () => {
      this.host.audio.playDoorLock();
      this.host.ui.showSubtitle("门把手很冰。里面没有开灯。", "", 3.2);
    }, { focus: new THREE.Vector3(0, 1.05, 0) });
    bind("door-broadcast", "door:broadcast-door", "推开广播室", () => {
      this.host.audio.playDoorLock();
      this.host.ui.showSubtitle("广播室的门从里面反锁了。嘶嘶的电流声贴着门缝传出来。", "", 4);
      this.host.audio.playStatic(2.4);
    }, { focus: new THREE.Vector3(0, 1.05, 0) });
    bind("door-storage", "door:storage-door", "推开器材室", () => {
      this.host.audio.playDoorLock();
      this.host.ui.showSubtitle("门锁着。门缝里有一股潮湿的粉笔灰味。", "", 3.2);
    }, { focus: new THREE.Vector3(0, 1.05, 0) });

    bind("office-door", "door:office-door", "用钥匙打开教师办公室", () => this.handleOfficeDoor(), {
      focus: new THREE.Vector3(0, 1.05, 0),
      range: 2.4,
    });

    bind("office-file", "office-file", "阅读值班教师日志", () => {
      this.host.audio.playPaper();
      this.host.openDocument(DOCS.officeFile, () => {
        this.flags.fileRead = true;
        this.host.ui.showSubtitle("夹页的最后一行，是写给你的。", "", 4.4);
        this.host.ui.setObjective("带走桌上的录音机");
        this.host.audio.setTension(0.4);
        this.schedule(2.2, () => {
          if (this.flags.anomalyStarted || this.flags.finalEntityShown) return;
          this.host.audio.playPhoneRing();
          this.host.ui.showSubtitle("办公桌上的电话响了。屏幕上没有号码。", "", 4.2);
        });
      });
    }, { focus: new THREE.Vector3(0, 0, 0) });

    bind("office-photo", "office-photo", "拿起相框", () => {
      this.host.audio.playPaper();
      this.host.openDocument(DOCS.officePhoto);
    }, { focus: new THREE.Vector3(0, 0.1, 0) });

    bind("office-phone", "office-phone", "接起电话", () => {
      this.host.audio.playStatic(1.2);
      this.host.audio.playWhisper(undefined, 0.3);
      this.host.ui.showSubtitle("……你终于来了。", "听筒里的声音", 3.8);
      this.host.audio.setTension(0.5);
    }, { focus: new THREE.Vector3(0, 0.08, 0) });

    bind("office-recorder", "office-recorder", "带走录音机", () => {
      if (!this.flags.fileRead) {
        this.host.ui.showSubtitle("磁带仓里有一盘磁带。先看看桌上的值班记录。", "", 3.6);
        return;
      }
      this.flags.hasEvidence = true;
      this.host.audio.playPickup();
      const rec = world.hotspots.get("office-recorder");
      if (rec) rec.visible = false;
      interaction.enable("office-recorder", false);
      this.host.ui.showToast("获得：值班录音机", 3);
      this.host.ui.setObjective("返回一层，从正门离开教学楼");
      this.host.ui.showSubtitle("磁带上的标签只写了两个字：那晚。", "", 4.2);
      this.host.audio.setTension(0.6);
    }, { focus: new THREE.Vector3(0, 0, 0) });

    bind("fake2f-205", "door:fake2f-205", "推开教师准备室", () => {
      this.host.audio.playDoorLock();
      this.host.ui.showSubtitle("门锁着。门牌上的数字被人用指甲刮花了。", "", 3.4);
    }, { focus: new THREE.Vector3(0, 1.05, 0) });
    bind("fake2f-206", "door:fake2f-206", "推开 206 教室", () => {
      this.host.audio.playDoorLock();
      this.host.ui.showSubtitle("门里传来桌椅移动的声音。然后停了。", "", 3.6);
      this.host.audio.playChairScrape(new THREE.Vector3(-2, 3.7, -2), 0.6);
    }, { focus: new THREE.Vector3(0, 1.05, 0) });
  }

  private checkClassClues() {
    if ((this.flags.homeworkRead || this.flags.attendanceRead) && !this.flags.officeKey) {
      this.host.ui.setObjective("寻找办公室备用钥匙");
    }
  }

  private handleMainDoor() {
    if (this.flags.mainDoorMessageCooldown > this.gameTime) return;
    if (this.flags.finalDoorsOpen) {
      this.host.ui.showSubtitle("门开着。外面是雨后的夜。", "", 2.4);
      return;
    }
    if (this.flags.enteredBuilding) {
      this.flags.mainDoorMessageCooldown = this.gameTime + 2;
      this.host.audio.playDoorLock();
      this.host.ui.showSubtitle(
        this.flags.anomalyStarted ? "门被什么东西从外面堵住了。推不开。" : "门在身后合上了。门锁发出很轻的一声响。",
        "",
        3.2
      );
      return;
    }
    if (!this.flags.guardKey) {
      this.host.audio.playDoorLock();
      this.host.ui.showSubtitle("正门锁着。门卫室的灯还亮着。", "", 3.2);
      return;
    }
    this.flags.doorOpened = true;
    this.host.audio.playDoorLock(new THREE.Vector3(0, 1, 7.9));
    this.host.audio.playDoorCreak(new THREE.Vector3(0, 1, 7.9), true);
    this.host.world.openDoor("main-left");
    this.host.world.openDoor("main-right");
    this.host.interaction.setLabel("main-door", "走进教学楼");
    this.host.ui.setObjective("走进教学楼");
    this.host.ui.showSubtitle("锁芯转动了一下。门比想象中轻。", "", 3.4);
    this.host.audio.setTension(0.2);
  }

  private handleOfficeDoor() {
    if (this.flags.officeUnlocked) {
      this.host.ui.showSubtitle("门已经开了。", "", 2);
      return;
    }
    if (!this.flags.officeKey) {
      this.host.audio.playDoorLock();
      this.host.ui.showSubtitle("门锁着。你需要一把备用钥匙。", "", 3.2);
      return;
    }
    this.flags.officeUnlocked = true;
    this.host.audio.playDoorLock(new THREE.Vector3(8, 4.5, -1.4));
    this.host.audio.playDoorCreak(new THREE.Vector3(8, 4.5, -1.4), true);
    this.host.world.openDoor("office-door");
    this.host.interaction.enable("office-door", false);
    this.host.ui.showSubtitle("钥匙正好合适。门后有一盏台灯亮着。", "", 3.8);
    this.host.ui.setObjective("阅读办公桌上的值班记录");
  }

  private setupApparitions() {
    const { world } = this.host;
    // One shared, permanently visible fill light for all apparitions. Keeping
    // its visibility constant prevents shader recompilation scares.
    this.entityLight = new THREE.PointLight(0x9fb7b2, 0, 5.4, 1.8);
    this.entityLight.visible = true;
    this.entityLight.intensity = 0;
    world.scene.add(this.entityLight);
    // Event 1: figure at the end of the first-floor corridor.
    this.event1Entity = this.createEntity(new THREE.Vector3(-14.35, 0, -0.12), Math.PI / 2, 0.75);
    // Event 3: figure on the stair landing.
    this.stairEntity = this.createEntity(new THREE.Vector3(-21.3, 1.8, 0.62), Math.PI / 2, 0.8);
    // Final: figure in the lobby, between the player and the exit.
    this.finalEntity = this.createEntity(new THREE.Vector3(0.1, 0, 5.55), Math.PI, 0.92);

    if (this.finalEntity) {
      const item: Interactable = {
        id: "give-evidence",
        label: "把录音机交给她",
        object: this.finalEntity.apparition.root,
        range: 3.25,
        enabled: false,
        onInteract: () => this.exchangeEvidence(),
        focusOffset: new THREE.Vector3(0, 1.15, 0),
      };
      this.host.interaction.add(item);
      this.finalInteraction = item;
    }
  }

  private createEntity(position: THREE.Vector3, yaw: number, scale: number): EntityState {
    const apparition = createApparition(scale);
    apparition.root.position.copy(position);
    apparition.root.rotation.y = yaw;
    apparition.setOpacity(0);
    apparition.root.visible = false;
    this.host.world.scene.add(apparition.root);
    const shadow = createReflectionShadow(scale);
    shadow.position.copy(position);
    shadow.position.y = Math.max(0.03, position.y + 0.03);
    shadow.visible = false;
    (shadow.material as THREE.Material).transparent = true;
    ((shadow.material as THREE.MeshBasicMaterial).opacity = 0.6);
    this.host.world.scene.add(shadow);
    const light = this.entityLight!;
    const lightPosition = position.clone();
    lightPosition.x += Math.sin(yaw) * 0.85;
    lightPosition.z += Math.cos(yaw) * 0.85;
    lightPosition.y = position.y + 2.25;
    return {
      apparition,
      light,
      shadow,
      active: false,
      targetOpacity: 0,
      baseY: position.y,
      idleTime: Math.random() * 10,
      lightStrength: 0,
      lightPosition,
    };
  }

  private setupAnomalyProps() {
    const { world } = this.host;
    // moved classroom furniture + a changed blackboard reveal.
    const moved = new THREE.Group();
    const c1 = createChair(world.materials, 3);
    c1.position.set(9.4, 0, -5.2);
    c1.rotation.y = -1.9;
    c1.rotation.z = 1.42;
    c1.position.y = 0.42;
    moved.add(c1);
    const c2 = createChair(world.materials, 6);
    c2.position.set(11.4, 0, -6.25);
    c2.rotation.y = 2.4;
    moved.add(c2);
    const c3 = createChair(world.materials, 1);
    c3.position.set(7.1, 0, -3.65);
    c3.rotation.y = 0.4;
    moved.add(c3);
    const d1 = createDesk(world.materials, 4);
    d1.position.set(12.2, 0, -4.2);
    d1.rotation.y = 0.52;
    moved.add(d1);
    moved.visible = false;
    world.scene.add(moved);
    this.movedFurniture = moved;

    // first-floor anomaly dressing
    const anomaly = new THREE.Group();
    anomaly.visible = false;
    const chair = createChair(world.materials, 2);
    chair.position.set(-5.6, 0, 0.55);
    chair.rotation.y = 1.1;
    anomaly.add(chair);
    const chair2 = createChair(world.materials, 5);
    chair2.position.set(6.8, 0, -0.5);
    chair2.rotation.y = -2.2;
    chair2.rotation.z = 1.2;
    chair2.position.y = 0.4;
    anomaly.add(chair2);
    const puddle = createPuddle(world.materials.puddle, 1.8, 0.8);
    puddle.position.set(1.3, 0.016, 0.2);
    anomaly.add(puddle);
    // old missing posters, all facing the corridor
    for (let i = 0; i < 4; i++) {
      const p = makePlane(0.62, 0.88, makePosterMaterial(posterTexture("missing", 2)), -11 + i * 7.2, 1.62, -1.41);
      p.rotation.z = (i - 1.5) * 0.02;
      anomaly.add(p);
    }
    for (const x of [-13.2, -8.6, 8.2, 13.0]) {
      const p = makePlane(0.62, 0.88, makePosterMaterial(posterTexture("missing", 2)), x, 1.62, 1.41);
      p.rotation.y = Math.PI;
      anomaly.add(p);
    }
    // scrawled time on the wall
    const timeTex = signTexture("02:17", {
      width: 512,
      height: 256,
      bg: "#2c2a24",
      fg: "#7f2b1f",
      border: false,
      font: '300 120px "Arial Narrow", sans-serif',
      aged: false,
    });
    const timePlane = makePlane(1.4, 0.7, makePosterMaterial(timeTex), 2.9, 1.7, -1.41);
    anomaly.add(timePlane);
    // red emergency glow
    const red = new THREE.PointLight(0x8d2c1b, 0, 8, 1.6);
    red.visible = true;
    red.position.set(0, 2.5, 0);
    // Keep the light outside the visibility-toggled group so the render-state
    // light count never changes when the anomaly begins.
    world.scene.add(red);
    (anomaly.userData as any).redLight = red;
    world.scene.add(anomaly);
    this.anomaly1fGroup = anomaly;
    const red1 = world.refs.anomalyLight as THREE.PointLight | undefined;
    const red2 = world.refs.anomalyLight2 as THREE.PointLight | undefined;
    if (red1) { red1.visible = true; red1.intensity = 0; }
    if (red2) { red2.visible = false; red2.intensity = 0; }

    // make the anomaly appear in an existing draw order
    if (world.refs.anomalyCorridor) {
      world.refs.anomalyCorridor.visible = false;
    }
    if (world.refs.anomalyShutter) world.refs.anomalyShutter.visible = false;
  }

  private setEntity(entity: EntityState | undefined, opacity: number, active: boolean, lightIntensity = 3.2) {
    if (!entity) return;
    entity.active = active;
    entity.targetOpacity = opacity;
    entity.apparition.root.visible = opacity > 0.01 || active;
    entity.shadow.visible = opacity > 0.02;
    entity.lightStrength = lightIntensity;
    if (active && opacity > 0.02) {
      entity.light.position.copy(entity.lightPosition);
    }
    if (opacity > 0.01) {
      entity.apparition.setOpacity(Math.max(0.01, opacity));
      (entity.shadow.material as THREE.MeshBasicMaterial).opacity = 0.52 * opacity;
    }
  }

  private triggerEvent1() {
    if (this.flags.event1Started) return;
    this.flags.event1Started = true;
    this.flags.enteredBuilding = true;
    this.flags.mainDoorMessageCooldown = this.gameTime + 2;
    this.host.world.closeDoor("main-left");
    this.host.world.closeDoor("main-right");
    this.host.world.addBlocker("main-door", -1.45, 1.45, 0, 2.45, 8.03, 8.37);
    this.host.audio.playDoorCreak(new THREE.Vector3(0, 1, 8), false);
    this.schedule(0.55, () => {
      this.host.audio.playDoorLock(new THREE.Vector3(0, 1, 8));
      this.host.ui.showSubtitle("身后的门自己合上了。", "", 3.4);
    });
    this.host.ui.setObjective("调查一层走廊，寻找 103 教室");
    this.host.ui.showChapter("CHAPTER I · 一层走廊", "有人站在那里", 3.8);
    this.host.audio.setTension(0.28);
    this.host.audio.setIndoor(true);

    this.schedule(1.8, () => {
      this.setEntity(this.event1Entity, 0.9, true, 7.0);
      this.host.audio.playWhisper(new THREE.Vector3(-14.2, 1.2, 0));
      this.host.ui.showSubtitle("走廊尽头……刚才是不是站着一个人？", "", 4.2);
      if (!this.host.player.flashlightOn) {
        this.schedule(2.5, () => this.host.ui.showToast("按 F 打开手电筒", 2.6));
      }
      this.schedule(15, () => {
        if (!this.flags.event1Done) this.dismissEvent1("time");
      });
    });
    this.schedule(6.5, () => {
      if (this.flags.event1Done || this.flags.broadcast1) return;
      this.host.ui.showSubtitle("广播里有人在念你的名字。", "", 3.6);
      this.host.audio.playBroadcastChime();
      this.schedule(1.6, () => {
        this.host.audio.speak("周行同学。请到二层教师办公室。方老师在等你。", 0.57, 0.72);
        this.host.ui.showSubtitle("周行同学。请到二层教师办公室。方老师在等你。", "校园广播 · 02:17", 6.2);
        this.flags.broadcast1 = true;
        this.host.audio.setTension(0.42);
      });
    });
  }

  private dismissEvent1(reason: "light" | "time") {
    if (!this.event1Entity || this.flags.event1Done) return;
    this.flags.event1Done = true;
    this.setEntity(this.event1Entity, 0, true, 0);
    this.event1Entity.apparition.root.visible = false;
    this.event1Entity.shadow.visible = false;
    this.host.audio.playStinger(0.65);
    if (reason === "light") {
      this.host.ui.showSubtitle("手电光扫过去的时候，那里只有一扇关着的门。", "", 4.2);
    } else {
      this.host.ui.showSubtitle("你再看过去时，走廊尽头空了。", "", 4.2);
    }
    this.schedule(1.3, () => {
      if (!this.flags.broadcast1) {
        this.host.audio.playBroadcastChime();
        this.schedule(1.4, () => {
          this.host.audio.speak("周行同学。请到二层教师办公室。方老师在等你。", 0.57, 0.72);
          this.host.ui.showSubtitle("周行同学。请到二层教师办公室。方老师在等你。", "校园广播 · 02:17", 6.2);
          this.flags.broadcast1 = true;
        });
      }
    });
  }

  private triggerClassroomAnomaly() {
    if (this.flags.classAnomaly) return;
    this.flags.classAnomaly = true;
    this.host.audio.setTension(0.55);
    this.host.audio.playStinger(0.45);
    this.host.audio.playChairScrape(new THREE.Vector3(9, 0.4, -6.5), 1);
    this.schedule(0.55, () => {
      const boardGroup = this.host.world.refs.chalkboard103 as THREE.Object3D | undefined;
      const board = boardGroup?.children.find((c) => c.userData.isChalkboard) as THREE.Mesh | undefined;
      if (board) {
        board.material = this.host.world.materials.boardMaterial(["02:17", "别回头", "她一直在你身后"]);
      }
      if (this.movedFurniture) this.movedFurniture.visible = true;
      this.host.audio.playStinger(0.3);
      this.host.ui.showSubtitle("黑板上的字变了。刚才不是这样的。", "", 4.2);
      this.host.audio.setTension(0.65);
    });
    this.schedule(2.4, () => {
      this.host.ui.showSubtitle("后排的一张椅子，转过来了一点。", "", 3.6);
      this.host.audio.playChairScrape(new THREE.Vector3(10.5, 0.4, -5.5), 0.7);
    });
  }

  private triggerStairsEvent() {
    if (this.flags.stairsEvent) return;
    this.flags.stairsEvent = true;
    this.host.ui.showChapter("CHAPTER II · 西侧楼梯间", "楼上的脚步声", 3.8);
    this.host.audio.playDistantFootsteps(new THREE.Vector3(-20.2, 3.6, 0.5), 6, 0.52);
    this.host.audio.setTension(0.52);
    this.host.ui.showSubtitle("楼上有脚步声。一步、一步，正朝楼梯口靠近。", "", 4.4);
    this.schedule(2.2, () => {
      this.setEntity(this.stairEntity, 0.9, true, 6.0);
      this.host.audio.playWhisper(new THREE.Vector3(-20.8, 2.6, 0.6), 0.75);
      this.host.ui.showSubtitle("楼梯转角上，有一个人的轮廓。", "", 4);
    });
    this.schedule(12.5, () => {
      if (this.stairEntity?.apparition.root.visible) {
        this.dismissStairEntity();
      }
    });
  }

  private dismissStairEntity() {
    if (!this.stairEntity) return;
    this.setEntity(this.stairEntity, 0, true, 0);
    this.stairEntity.apparition.root.visible = false;
    this.stairEntity.shadow.visible = false;
    this.host.audio.playStinger(0.55);
    this.host.ui.showSubtitle("等你走到转角，那里什么也没有。只有一根掉在地上的发绳。", "", 4.6);
    if (!this.flags.onSecondFloor) {
      this.host.ui.setObjective("继续上到二层，找到教师办公室");
    }
    this.host.audio.setTension(0.5);
  }

  private triggerAnomaly() {
    if (this.flags.anomalyStarted) return;
    this.flags.anomalyStarted = true;
    const { world, audio, ui } = this.host;
    world.setPowerMode("anomaly");
    world.clearBlocker("main-door");
    world.addBlocker("anomaly-exit", -1.45, 1.45, 0, 2.6, 8.0, 8.35);
    if (world.refs.anomalyShutter) (world.refs.anomalyShutter as THREE.Object3D).visible = true;
    if (world.refs.anomalyCorridor) (world.refs.anomalyCorridor as THREE.Object3D).visible = true;
    const red1 = world.refs.anomalyLight as THREE.PointLight | undefined;
    if (red1) red1.intensity = 9;
    if (this.anomaly1fGroup) this.anomaly1fGroup.visible = true;
    this.host.interaction.setLabel("main-door", "试着推开正门");
    this.host.ui.setObjective("原路返回一层，从正门离开");
    this.host.ui.showChapter("CHAPTER III · 重复的走廊", "02:17 还没有过去", 4.2);
    ui.showSubtitle("走廊比你来时更长了。每一扇门上都写着同一个数字。", "", 5);
    audio.playStinger(0.85);
    audio.playDoorCreak(new THREE.Vector3(8.2, 4.5, -1.4), true);
    audio.setTension(0.85);
    audio.startHeartbeat(true);
    this.heartbeatStop = this.gameTime + 70;
    world.closeDoor("office-door");
    world.addBlocker("office-door", 7.55, 8.75, 3.6, 5.8, -1.55, -1.35);
    // hide the office door interaction label behind the anomaly
    this.host.interaction.enable("office-door", false);
    // make the clock read 02:17 even though it always did
    this.schedule(3.5, () => {
      if (this.host.world.refs.officeClock) {
        this.host.world.refs.officeClock.rotation.y += Math.PI;
      }
      this.host.audio.playWhisper(undefined, 0.8);
      this.host.ui.showSubtitle("广播里传来翻页的声音。", "", 4.2);
    });
    this.schedule(8.5, () => {
      this.host.audio.playBroadcastChime();
      this.host.audio.speak("林夏同学。林夏同学。请回到教室。", 0.52, 0.68);
      this.host.ui.showSubtitle("林夏同学。林夏同学。请回到教室。", "校园广播 · 02:17", 6.2);
    });
  }

  private exchangeEvidence() {
    if (this.flags.finalSequence) return;
    if (!this.flags.hasEvidence) return;
    this.flags.finalSequence = true;
    this.host.player.setEnabled(false);
    this.host.interaction.setEnabled(false);
    this.host.audio.startHeartbeat(false);
    this.host.audio.playWhisper(new THREE.Vector3(0, 1.5, 5.5), 1);
    this.host.ui.showSubtitle("她抬起手。你把那盘磁带放进她的掌心。", "", 4.5);
    this.host.audio.speak("谢谢你。把我的名字带出去。", 0.6, 0.7);
    if (this.finalEntity) {
      this.finalEntity.apparition.root.rotation.y = Math.PI + 0.18;
    }
    this.schedule(4.8, () => {
      this.host.ui.flash(true);
      this.host.audio.playStinger(1);
      if (this.finalEntity) {
        this.finalEntity.apparition.setOpacity(0);
        this.finalEntity.apparition.root.visible = false;
        this.finalEntity.shadow.visible = false;
        this.finalEntity.light.intensity = 0;
      }
      this.schedule(0.6, () => {
        this.host.ui.flash(false);
        const { world, audio, ui } = this.host;
        world.setPowerMode("normal");
        const shutter = world.refs.anomalyShutter as THREE.Object3D | undefined;
        if (shutter) shutter.visible = false;
        const red1 = world.refs.anomalyLight as THREE.PointLight | undefined;
        const red2 = world.refs.anomalyLight2 as THREE.PointLight | undefined;
        if (red1) red1.intensity = 0;
        if (red2) { red2.intensity = 0; red2.visible = false; }
        world.clearBlocker("anomaly-exit");
        world.openDoor("main-left");
        world.openDoor("main-right");
        this.flags.finalDoorsOpen = true;
        this.flags.mainDoorMessageCooldown = 0;
        this.host.interaction.setLabel("main-door", "走出教学楼");
        ui.setObjective("走出教学楼");
        ui.showSubtitle("门开了。外面的雨已经停了。", "", 4.5);
        audio.playDoorCreak(new THREE.Vector3(0, 1, 8), true);
        audio.playBroadcastChime();
        this.schedule(2.2, () => {
          audio.speak("林夏同学，已离校。", 0.55, 0.7);
          ui.showSubtitle("林夏同学，已离校。", "校园广播 · 02:18", 5.2);
        });
        this.host.player.setFlashlightLocked(false);
        this.host.player.setEnabled(true);
        this.host.interaction.setEnabled(true);
      });
    });
  }

  private updateEntities(dt: number, time: number) {
    const playerPos = this.host.player.camera.position;
    for (const entity of [this.event1Entity, this.stairEntity, this.finalEntity]) {
      if (!entity) continue;
      if (!entity.apparition.root.visible && entity.targetOpacity <= 0.001) continue;
      entity.idleTime += dt;
      entity.apparition.update(entity.idleTime + time * 0.2, playerPos);
      const current = entity.apparition.opacity;
      const next = current + (entity.targetOpacity - current) * Math.min(1, dt * 4.5);
      entity.apparition.setOpacity(next);
      (entity.shadow.material as THREE.MeshBasicMaterial).opacity = next * 0.9;
      entity.shadow.visible = next > 0.02;
      if (next < 0.005 && entity.targetOpacity <= 0.001) {
        entity.apparition.root.visible = false;
        entity.shadow.visible = false;
      }
    }
    const sharedLight = this.entityLight;
    if (sharedLight) {
      const activeEntity = [this.event1Entity, this.stairEntity, this.finalEntity]
        .filter((e): e is EntityState => !!e && e.targetOpacity > 0.01)
        .sort((a, b) => b.apparition.opacity - a.apparition.opacity)[0];
      if (activeEntity) {
        sharedLight.position.copy(activeEntity.lightPosition);
        const target = activeEntity.apparition.opacity * activeEntity.lightStrength;
        sharedLight.intensity += (target - sharedLight.intensity) * Math.min(1, dt * 4);
      } else {
        sharedLight.intensity += (0 - sharedLight.intensity) * Math.min(1, dt * 4);
      }
    }

    // Event 1 is dispelled by the beam (or after enough time).
    if (
      this.event1Entity?.apparition.root.visible &&
      !this.flags.event1Done &&
      this.host.player.flashlightPower > 0.35
    ) {
      const target = new THREE.Vector3(-14.35, 1.2, 0);
      const to = target.sub(playerPos).normalize();
      const forward = this.host.player.getForward();
      if (to.dot(forward) > 0.965 || this.host.player.camera.position.distanceTo(new THREE.Vector3(-14.35, 1.68, 0)) < 2.8) {
        this.dismissEvent1("light");
      }
    }
    // Event 3 figure fades when approached on the stairs, or under the beam.
    if (this.stairEntity?.apparition.root.visible) {
      const dist = playerPos.distanceTo(this.stairEntity.apparition.root.position.clone().add(new THREE.Vector3(0, 1.2, 0)));
      if (dist < 3.2 || (dist < 5.2 && this.host.player.flashlightPower > 0.3)) {
        this.dismissStairEntity();
      }
    }
    // Final figure becomes interactable only at close range.
    if (this.finalInteraction && this.flags.finalEntityShown && !this.flags.finalSequence) {
      const p = this.finalEntity?.apparition.root.position ?? new THREE.Vector3();
      const dist = Math.hypot(playerPos.x - p.x, playerPos.z - p.z);
      this.finalInteraction.enabled = dist < 3.25;
    }
  }

  private updatePositionEvents() {
    const p = this.host.player.position;
    const feet = this.host.player.feetY;
    const { world, ui, audio } = this.host;

    if (!this.flags.gateEntered && p.z < 39.6) {
      this.flags.gateEntered = true;
      ui.showChapter("CHAPTER I · 回到校园", "凌晨 02:17", 3.6);
      ui.setObjective("检查门卫室，寻找进入教学楼的方法");
      ui.showSubtitle("校门没有锁。门卫室的灯还亮着，里面却没有人回应。", "", 5);
      audio.setTension(0.18);
    }

    if (this.flags.doorOpened && !this.flags.event1Started && p.z < 7.45 && Math.abs(p.x) < 4.2) {
      this.triggerEvent1();
    }

    if (
      !this.flags.classEntered &&
      this.flags.event1Started &&
      p.x > 5.2 &&
      p.x < 13.9 &&
      p.z < -1.55 &&
      feet < 1
    ) {
      this.flags.classEntered = true;
      ui.showChapter("CHAPTER II · 高二（3）班", "空教室", 3.6);
      ui.setObjective("寻找林夏留下的东西");
      ui.showSubtitle("黑板上还留着晚自习的板书。空气里有一股很淡的雨味。", "", 4.6);
      audio.playChairScrape(new THREE.Vector3(9.0, 0.5, -4.0), 0.4);
    }

    if (
      this.flags.officeKey &&
      !this.flags.onSecondFloor &&
      feet > 3.0 &&
      p.x > -16.5 &&
      p.x < 17 &&
      Math.abs(p.z) < 2
    ) {
      this.flags.onSecondFloor = true;
      if (!this.chapterShown2f) {
        this.chapterShown2f = true;
        ui.showChapter("CHAPTER III · 二层", "教师办公室", 3.6);
      }
      ui.setObjective("用备用钥匙打开教师办公室");
      audio.setTension(0.42);
      audio.playDistantFootsteps(new THREE.Vector3(8, 3.7, -4), 3, 0.75);
    }

    if (
      !this.flags.stairsEvent &&
      this.flags.officeKey &&
      p.x < -12.2 &&
      p.x > -16.6 &&
      feet < 2.3 &&
      p.z > -2.2 &&
      p.z < 2.2
    ) {
      this.triggerStairsEvent();
    }

    if (this.flags.officeUnlocked && !this.flags.officeEntered && p.x > 5.4 && p.x < 13.7 && p.z < -1.55 && feet > 3.3) {
      this.flags.officeEntered = true;
      ui.showChapter("CHAPTER IV · 值班记录", "方文斌的办公室", 3.8);
      ui.setObjective("阅读办公桌上的值班记录");
      ui.showSubtitle("台灯还亮着。桌上的茶是温的。", "", 4);
      audio.playPhoneRing();
    }

    // Leave the office with the recorder: the corridor changes.
    if (
      this.flags.hasEvidence &&
      !this.flags.anomalyStarted &&
      feet > 3.3 &&
      (p.z > -1.5 || p.x < 5.3 || p.x > 13.8)
    ) {
      this.triggerAnomaly();
    }

    if (this.flags.anomalyStarted && !this.flags.anomaly1f && feet < 1.1) {
      this.flags.anomaly1f = true;
      if (this.anomaly1fGroup) this.anomaly1fGroup.visible = true;
      const red = (this.anomaly1fGroup?.userData as any)?.redLight as THREE.PointLight | undefined;
      if (red) { red.intensity = 8; red.position.set(0, 2.8, 3.4); }
      ui.showSubtitle("你回到了…一层。可走廊的尽头，不是大厅。", "", 4.6);
      audio.playStinger(0.5);
      audio.playWhisper(undefined, 0.75);
    }

    // final apparition appears in the lobby
    if (
      this.flags.anomalyStarted &&
      !this.flags.finalEntityShown &&
      feet < 1.1 &&
      p.z > 1.2 &&
      Math.abs(p.x) < 5.2
    ) {
      this.flags.finalEntityShown = true;
      this.setEntity(this.finalEntity, 0.95, true, 4.5);
      if (this.finalEntity) this.finalEntity.apparition.root.rotation.y = Math.PI;
      this.host.player.setFlashlightLocked(true);
      this.host.player.toggleFlashlight(false);
      audio.playStinger(0.7);
      audio.startHeartbeat(true);
      ui.setObjective("走向她");
      ui.showSubtitle("她站在正门前。校服湿透了，脸藏在头发下面。", "", 5);
      this.schedule(2.8, () => {
        ui.showSubtitle("你按了几下开关。手电筒没有反应。", "", 4.2);
        audio.playFlashlight(false);
        this.host.player.setFlashlightLocked(true);
      });
      audio.setTension(1);
      this.finalInteraction && (this.finalInteraction.enabled = true);
    }

    if (this.flags.finalDoorsOpen && p.z > 8.8 && !this.flags.endingTriggered) {
      this.flags.endingTriggered = true;
      this.host.endGame();
    }

    // main door label changes once final
    if (this.flags.finalDoorsOpen) {
      this.host.interaction.setLabel("main-door", "走出教学楼");
    }
  }

  private updateAmbient(dt: number) {
    if (!this.flags.enteredBuilding || this.flags.endingTriggered) return;
    this.nextAmbient -= dt;
    if (this.nextAmbient > 0) return;
    this.nextAmbient = 24 + Math.random() * 24;
    this.ambientSeed++;
    const { audio, player, ui } = this.host;
    const p = player.position;
    const choices = [
      () => {
        audio.playWhisper(new THREE.Vector3(p.x + (Math.random() - 0.5) * 9, p.y + 1.4, p.z + (Math.random() - 0.5) * 9), 0.4);
      },
      () => {
        audio.playChairScrape(new THREE.Vector3(p.x + (Math.random() - 0.5) * 8, p.y + 0.3, p.z + (Math.random() - 0.5) * 8), 0.5);
      },
      () => {
        audio.playDistantFootsteps(new THREE.Vector3(p.x, p.y + 3.6, p.z + (Math.random() - 0.5) * 10), 4, 0.55);
      },
      () => {
        audio.playStatic(1.3);
        ui.showSubtitle("……请勿在楼内逗留。", "校园广播", 3.6);
      },
    ];
    choices[this.ambientSeed % choices.length]();
  }

  private updatePositionAudio() {
    const { player, audio } = this.host;
    const inside =
      player.position.x > -23.2 &&
      player.position.x < 18.2 &&
      player.position.z > -9.4 &&
      player.position.z < 8.2;
    audio.setIndoor(inside);
    audio.setTension(
      this.flags.finalEntityShown
        ? 1
        : this.flags.anomalyStarted
          ? 0.8
          : this.flags.officeKey
            ? 0.42
            : this.flags.enteredBuilding
              ? 0.3
              : 0.15
    );
  }

  update(time: number, dt: number) {
    if (!this.started || this.ended) return;
    this.gameTime += dt;
    this.updatePositionAudio();
    this.updatePositionEvents();
    this.updateEntities(dt, time);
    this.updateAmbient(dt);
    this.flags.mainDoorMessageCooldown = Math.max(0, this.flags.mainDoorMessageCooldown);

    // resolve scheduled events
    if (this.pending.length) {
      const due = this.pending.filter((p) => p.at <= this.gameTime);
      if (due.length) {
        this.pending = this.pending.filter((p) => p.at > this.gameTime);
        for (const event of due) event.fn();
      }
    }

    // stamina UI
    const moving = this.host.player.running;
    this.host.ui.setStamina(this.host.player.staminaPercent, moving || this.host.player.staminaPercent < 99.5);

    // keep heartbeat going during the anomaly
    if (this.flags.anomalyStarted && !this.flags.finalSequence && this.gameTime > this.heartbeatStop) {
      this.host.audio.startHeartbeat(false);
    }
    if (this.flags.finalEntityShown && !this.flags.finalSequence && this.gameTime > this.heartbeatStop) {
      this.host.audio.startHeartbeat(true);
      this.heartbeatStop = this.gameTime + 8;
    }
  }

  dispose() {
    this.pending = [];
    this.host.audio.startHeartbeat(false);
  }
}
