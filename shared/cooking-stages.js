/**
 * 中餐烹饪阶段与火候/时长识别（供服务端与前端共用，零 Node 依赖）
 * 覆盖 14 种常见家庭烹饪动作，保证全部菜谱均有精准对应的场景图解。
 */

export const STAGE_META = {
  wash: { label: '清洗泡发', hint: '洗净控水' },
  prep: { label: '备料切配', hint: '改刀准备' },
  marinate: { label: '腌制上浆', hint: '入味锁水' },
  blanch: { label: '焯水过凉', hint: '去腥断生' },
  steam: { label: '上锅蒸制', hint: '锁鲜嫩滑' },
  fry: { label: '油炸滑油', hint: '外酥里嫩' },
  panfry: { label: '慢煎定型', hint: '焦香上色' },
  aromatics: { label: '爆香炝锅', hint: '激出底香' },
  sear: { label: '大火爆炒', hint: '旺火快手' },
  season: { label: '调味勾芡', hint: '鲜香裹汁' },
  stew: { label: '焖炖收汁', hint: '醇厚入味' },
  mix: { label: '凉拌淋汁', hint: '爽口开胃' },
  bake: { label: '烘烤空炸', hint: '热风酥香' },
  plate: { label: '装盘出锅', hint: '点缀上桌' },
};

export function detectStage(text, index = 0, total = 1) {
  const s = String(text || '');

  // 1. 焯水 / 烫煮过凉（优先于炖煮与备料，避免“沸水煮30秒捞出过凉”被判成炖煮）
  if (
    /焯水|焯烫|飞水|冷水下锅|撇去浮沫|过凉|过冰水|浸入冷水|冰水浸泡|开水烫|热水烫/.test(s) ||
    (/(?:沸水|开水|水开)/.test(s) && /捞出|浸入|烫|秒/.test(s) && !/炖|焖|熬|煲/.test(s))
  ) {
    return { stage: 'blanch', stageLabel: STAGE_META.blanch.label };
  }

  // 2. 上锅蒸制
  if (/上锅蒸|隔水蒸|冷水上锅蒸|水开.*?蒸|蒸锅|上汽.*?蒸|蒸\s*\d+|蒸熟|大火蒸|中火蒸/.test(s)) {
    return { stage: 'steam', stageLabel: STAGE_META.steam.label };
  }

  // 3. 烘烤 / 空气炸锅 / 微波
  if (/烤箱|空气炸锅|预热|烘烤|烤至|烤\s*\d+|微波炉/.test(s)) {
    return { stage: 'bake', stageLabel: STAGE_META.bake.label };
  }

  // 4. 宽油炸制 / 滑油
  if (/油温|炸至|复炸|宽油|炸熟|油炸|滑油|炸金黄|下油锅|油里炸|炸脆/.test(s)) {
    return { stage: 'fry', stageLabel: STAGE_META.fry.label };
  }

  // 5. 凉拌 / 淋热油激香（优先于切配，避免“切段拌入蒜醋汁”被误判为切配）
  if (
    /凉拌|拌匀|拌入.*?(?:汁|醋|油|酱|料|调料)|浇上?(?:热油|滚油|葱油|料汁|酱汁)|淋上?(?:热油|滚油|蒸鱼豉油|香油|料汁)|泼热油|激香/.test(s) &&
    !/翻炒|煸炒|炖|焖/.test(s)
  ) {
    return { stage: 'mix', stageLabel: STAGE_META.mix.label };
  }

  // 6. 腌制 / 抓拌上浆
  if (/腌制|腌\s*\d+|抓拌|抓匀|上浆|抓至黏稠|裹上?淀粉|静置.*?(?:分钟|小时)|拌匀腌/.test(s)) {
    return { stage: 'marinate', stageLabel: STAGE_META.marinate.label };
  }

  // 7. 慢煎 / 滑蛋定型
  if (/煎至|两面金黄|煎熟|平底锅|小火煎|中火煎|烙至|煎蛋|滑散|煎香|煎出油|煎一会/.test(s)) {
    return { stage: 'panfry', stageLabel: STAGE_META.panfry.label };
  }

  // 8. 焖炖 / 煮汤 / 收汁
  if (/炖|焖|熬|煲|收汁|收浓|咕嘟|卤|转小火|转中小火|中小火.*?煮|小火.*?煮|盖上?锅?盖.*?(?:煮|焖)|煮开后转|煮至软烂/.test(s)) {
    return { stage: 'stew', stageLabel: STAGE_META.stew.label };
  }

  // 9. 爆香 / 炝锅
  if (/爆香|炒香|煸香|炝锅|炒出香味|炒出红油|下葱姜蒜|放葱姜蒜.*?(?:炒|煸)/.test(s)) {
    return { stage: 'aromatics', stageLabel: STAGE_META.aromatics.label };
  }

  // 10. 装盘出锅（区分“盛出备用”等中间步骤）
  if (
    (/装盘|盛盘|出锅|上桌|摆盘|撒上?(?:葱花|香菜|芝麻|熟花生|花生米|白芝麻)|关火/.test(s) &&
      !/盛出备用|盛起备用|捞出备用/.test(s)) ||
    (index === total - 1 && total > 1 && /盛出|享用|开吃|即可/.test(s))
  ) {
    return { stage: 'plate', stageLabel: STAGE_META.plate.label };
  }

  // 11. 调味 / 勾芡
  if (/勾芡|水淀粉|生抽|老抽|豆瓣酱|黄豆酱|蚝油|料酒|白糖|陈醋|香醋|米醋|调味|调汁|调成汁|加盐|淋入/.test(s) && index > 0) {
    return { stage: 'season', stageLabel: STAGE_META.season.label };
  }

  // 12. 大火爆炒 / 煸炒
  if (/翻炒|煸炒|爆炒|滑炒|快炒|炒匀|炒断生|炒软|下锅炒|热锅.*?油|大火炒/.test(s)) {
    return { stage: 'sear', stageLabel: STAGE_META.sear.label };
  }

  // 13. 清洗 / 泡发
  if (/洗净|清洗|泡发|浸泡|冷水泡|温水泡|淘洗|搓洗|控干水分|沥干/.test(s) && !/切|剁|拍|改刀|炒/.test(s)) {
    return { stage: 'wash', stageLabel: STAGE_META.wash.label };
  }

  // 14. 备料切配
  if (/切|改刀|剁|拍|削皮|去皮|剥|撕|掰|打散|准备|解冻|压成泥/.test(s) || index === 0) {
    return { stage: 'prep', stageLabel: STAGE_META.prep.label };
  }

  // 末步默认归入装盘出锅，其余默认热油煸炒
  if (index === total - 1 && total > 1) {
    return { stage: 'plate', stageLabel: STAGE_META.plate.label };
  }
  return { stage: 'sear', stageLabel: STAGE_META.sear.label };
}

export function detectHeat(text) {
  const s = String(text || '');
  if (/大火|猛火|高火|旺火/.test(s)) return '大火';
  if (/中小火/.test(s)) return '中小火';
  if (/中大火/.test(s)) return '中大火';
  if (/中火/.test(s)) return '中火';
  if (/小火|微火|文火/.test(s)) return '小火';
  return '';
}

export function detectDuration(text) {
  const m = String(text || '').match(/(\d+\s*[-~～到]?\s*\d*\s*(?:分钟|秒|小时))/);
  return m ? m[1].replace(/\s+/g, '') : '';
}
