/* 这一页各模块共用的现状：画面尺寸、昼夜、开关，十六条测线和沙滩上的东西 */
export const S = {
  w: 0, h: 0, dpr: 1,      // 画面的宽高（CSS 像素）和画布密度
  night: false,            // 夜潮
  keep: false,             // 沙画留着不褪
  sandMs: 0,               // 沙画的钟：只在画面动的时候走
  coastDirty: true,        // 读数或尺寸变了，岸线要重算
  sandDirty: true,         // 沙画要重画
  sandTexDirty: true,      // 沙画画过了，要重新交给着色器
};
/** 十六条测线：{ key, target, value, y, x, place(fill) }（value 缓动到 target，x 是线伸到的位置） */
export const rows = [];
/** 沙滩上的念头：{ kind, about, text, img, slot, cx, cy, el }（cx、cy 由 shore.js 每帧摆） */
export const relics = [];
