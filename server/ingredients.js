const categories = ['肉蛋水产', '蔬菜水果', '主食豆制品', '调味及其他'];
const aliases = new Map([
  ['西红柿', '番茄'], ['蕃茄', '番茄'], ['马铃薯', '土豆'], ['洋芋', '土豆'],
  ['西蓝花', '西兰花'], ['青瓜', '黄瓜'], ['卷心菜', '包菜'], ['圆白菜', '包菜'],
  ['食盐', '盐'], ['食用盐', '盐'], ['大蒜', '蒜'], ['生姜', '姜'], ['白砂糖', '白糖'],
]);

function categoryOf(raw) {
  const name = raw.split(/[（(\s=:：,，]/, 1)[0];
  if (/[油酱酒醋汁]$|淀粉|辣椒面|鸡精|鱼露|高汤|花椒|胡椒|干辣椒|干红椒|调料|香料|椒盐|[椒葱蒜姜菜鸡肉]粉|姜黄粉/.test(name)) return categories[3];
  if (/豆腐(?!乳)|腐竹|豆皮|豆干|香干|千张|粉丝|粉条|米饭|冷饭|面粉|[米河凉]粉|面$|面条|面包|吐司|麦片|饼|饺|馄饨|烧卖|馒头|花卷|年糕|汤圆|糍粑|^米$|[大小糯黑薏]米$|[红绿黄芸]豆$/.test(name)) return categories[2];
  if (/菜|葱|姜|蒜|椒|小米辣|薯|土豆|洋芋|瓜|萝卜|番茄|西红柿|茄子|菇|蘑|笋|木耳|藕|山药|芹|豇豆|四季豆|豆角|豆芽|荷兰豆|毛豆|豌豆|青豆|玉米|韭黄|秋葵|茭白|百合|海带|西[兰蓝]花|西葫芦|柠檬|菠萝|凤梨|香蕉|苹果|栗子|板栗/.test(name)) return categories[1];
  if (/肉|猪|牛(?!奶)|羊|鸡|蛋|鸭|鱼|虾|蟹|排骨|肋排|里脊|腊肠|血肠|火腿|培根|鸽|贝|海参|鳝|鱔|蛤|花甲|蛏|生蚝|田螺/.test(name)) return categories[0];
  return categories[3];
}

const quantity = '(\\d{1,7}(?:\\.\\d{1,3})?|[半一二两三四五六七八九十]+)';
const unit = '(公斤|千克|克|kg|g|毫升|升|ml|l|斤|两|大勺|小勺|勺|汤匙|茶匙|[个枚片条根把张颗杯只瓣棵块粒包罐头支盒段节朵扎袋株瓶份碗滴])';
const label = '([\\u4e00-\\u9fff]+?)';
const trailing = new RegExp('^' + label + '\\s*[:：=]?\\s*' + quantity + '\\s*' + unit + '$', 'i');
const leading = new RegExp('^' + quantity + '\\s*' + unit + '\\s*' + label + '$', 'i');
const digits = '零一二三四五六七八九十';

function parseIngredient(raw) {
  const note = raw.match(/[（(].*[）)]$/)?.[0] || '';
  const text = raw.slice(0, raw.length - note.length).trim().replace(/。$/, '');
  const end = text.match(trailing);
  const start = !end && text.match(leading);
  const name = end?.[1] || start?.[3];
  if (!name || /或|各|约|共|每|可选|左右|适量|少许|用量|大小|半$|[到至]$/.test(name)) {
    const vague = text.match(/^([\u4e00-\u9fff]+?)\s*[:：=]?\s*(适量|少许|足量|\d[\d.a-zA-Z\s克毫升]*[-–~～至到]\s*\d[\d.\sa-zA-Z\u4e00-\u9fff]*)$/);
    return vague ? { name: vague[1], amount: vague[2] + note } : null;
  }
  const number = end?.[2] || start[1];
  if (number === '半' && /[大小]$/.test(name)) return null;
  if (note) return { name, amount: number + (end?.[3] || start[2]) + note };
  let measure = (end?.[3] || start[2]).toLowerCase();
  let value = Number(number);
  if (number === '半') value = 0.5;
  else if (number === '两') value = 2;
  else if (number.length === 1 && digits.includes(number)) value = digits.indexOf(number);
  if (!Number.isFinite(value)) return null;

  if (/^(kg|千克|公斤|升|l)$/.test(measure)) value *= 1000;
  if (/^(kg|千克|公斤|克|g)$/.test(measure)) measure = '克';
  if (/^(ml|毫升|升|l)$/.test(measure)) measure = '毫升';
  if (measure === '枚' && name.endsWith('蛋')) measure = '个';
  return { name: aliases.get(name) || name, unit: measure, value };
}

// 冰箱只比对主料，不影响买菜清单里调料和用量的展示。
const pantry = new Set([
  '香菜', '小米辣', '小米椒', '干辣椒', '干辣椒段', '花生碎', '八角', '桂皮', '香叶', '丁香', '茴香',
  '芥末', '生抽', '老抽', '味精', '鸡精', '味极鲜', '生粉', '五香粉', '十三香', '黄酒或料酒', '料酒或黄酒',
]);
const aromatics = /^[小大青香生老]?[葱姜蒜]+[末片段花蓉头瓣粒丝白结沫仔]?$/;
const seasoning = /(?:油|醋|盐|酱|淀粉|糖|高汤|豆豉|芝麻粒?|孜然粉?|[胡花]椒[粒粉碎]?|辣椒[面粉])$|^[黄料白米]酒$|^(?:[冷热温清开凉冰]|凉开|饮用|矿泉)?水$/;

export function fridgeNames(lines) {
  const names = new Set();
  for (const line of lines) {
    if (typeof line !== 'string' || !line.trim()) continue;
    // 先去括号注释，避免把其中的说明或举例误当成新食材。
    const text = line.replace(/[（(][^）)]*[）)]/g, '');
    if (/可选|可省略/.test(line) && !/[、，,；;]/.test(text)) continue;
    for (const part of text.split(/[、，,；;]/)) {
      const raw = part.trim();
      if (!raw || /^(?:切碎|切末|长度在|每颗|小料|调味品)/.test(raw)) continue;
      const name = (parseIngredient(raw)?.name || raw.split(/[\s=:：\d]/)[0])
        .replace(/(?:量?的?(?:用量为|数量)|量|大?约|[一二两三四五六七八九十半]+[个根瓣颗片条斤把盒只枚头])$/, '');
      if (pantry.has(name) || aromatics.test(name)) continue;
      if (seasoning.test(name) && !/黄油|奶油|豌豆淀粉/.test(name)) continue;
      // 配方不明确时跳过整道菜，不能只丢掉无法识别的那一项。
      if (!/^[\u4e00-\u9fff]{1,8}$/.test(name) || /或|各|根据|如果|适量|少许|可选|按照|共需|推荐|灵魂|主料|调料/.test(name)) return [];
      names.add(name);
    }
  }
  return [...names];
}

export function buildShoppingItems(dishes, people = 2) {
  const rows = new Map();
  const seen = new Set();
  for (const dish of dishes) {
    if (dish.dishId && seen.has(dish.dishId)) continue;
    seen.add(dish.dishId);
    for (const line of dish.ingredients || []) {
      if (typeof line !== 'string' || !line.trim()) continue;
      const raw = line.trim();
      // 仅在每段都能独立读出用量时拆分，避免把「葱、姜、蒜共 15 克」算成三份。
      const parts = (/[（(]/.test(raw) ? [raw] : raw.split(/[、，,]/)).map((part) => parseIngredient(part.trim()));
      for (const part of parts.every(Boolean) ? parts : [{ name: raw, amount: '' }]) {
        const { name, unit, amount } = part;
        if (/^(清|温|热|开|凉|冷|凉开|温开)?水($|[:：]|的用量为|[（(\s]*[\d≥])/.test(name) && !/[、，,；;]/.test(name)) continue;
        const key = JSON.stringify([name, unit, amount]);
        if (!rows.has(key)) {
          rows.set(key, { name, amount, category: categoryOf(name), sources: [], sourceIds: [], total: 0 });
        }
        const row = rows.get(key);
        if (unit) {
          row.total += Math.round(part.value * 1000);
          // 原菜谱按两人份估算，只换算能明确解析单位和数值的用量。
          row.amount = (row.total * people) / 2000 + unit;
        }
        if (!row.sources.includes(dish.name)) row.sources.push(dish.name);
        if (!row.sourceIds.includes(dish.dishId)) row.sourceIds.push(dish.dishId);
        // 不对范围和带注释的数量做加法，提示每道菜都需准备该用量。
        if (!unit && row.sourceIds.length > 1 && /\d/.test(name + amount)) {
          row.amount = (amount || '') + ' × ' + row.sourceIds.length + '份';
        }
      }
    }
  }
  return [...rows.values()]
    .sort((a, b) => categories.indexOf(a.category) - categories.indexOf(b.category))
    .map(({ total, ...row }) => row);
}
