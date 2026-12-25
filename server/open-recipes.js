// HowToCook 本地快照与家常菜共用搜索索引，定期从上游同步新增菜和变更。
import howToCook from './howtocook.json' with { type: 'json' };
import homeRecipes from './home-recipes.json' with { type: 'json' };
import lightRecipes from './light-recipes.json' with { type: 'json' };
import { CUISINE_LIST, CUSTOM_CUISINE } from '../shared/cuisines.js';
import { getCustomDishById, getCustomDishes } from './custom-dishes.js';
import { fridgeNames } from './ingredients.js';

const JSDELIVR_TREE_URL =
  'https://data.jsdelivr.com/v1/package/gh/Anduin2017/HowToCook@master?structure=flat';
const GITHUB_TREE_URL =
  'https://api.github.com/repos/Anduin2017/HowToCook/git/trees/master?recursive=1';
const JSDELIVR_CDN_BASE = 'https://cdn.jsdelivr.net/gh/Anduin2017/HowToCook@master';
const GITHUB_RAW_BASE = 'https://raw.githubusercontent.com/Anduin2017/HowToCook/master';

const INDEX_CACHE_KEY = 'open_recipes:updates:v1';
const INDEX_TTL_MS = 6 * 60 * 60 * 1000; // 6 小时刷新一次最新开源仓库

export { CUISINE_LIST, CUSTOM_CUISINE };

let memoryIndex = null;
let memoryIndexAt = 0;

// 开源仓库里暂缺的两道国民点名菜（东北乱炖、番茄炒蛋）作为精选补充
const EXTRA_DISHES = [
  {
    id: 'extra-dongbei-luandun',
    name: '东北乱炖',
    cuisine: '东北菜',
    tagline: '排骨、玉米、豆角、土豆、茄子、粉条一锅炖出满屋香',
    cookTime: '45分钟',
    difficulty: 2,
    image: '/dish-images/dongbei-luandun.jpg',
    mdPath: '',
    photoCount: 1,
    hasStepPhotos: false,
    source: 'builtin',
    ingredients: [
      '带骨排骨或五花肉 400g',
      '土豆 2 个（切滚刀块）',
      '东北油豆角或四季豆 200g',
      '甜玉米 1 根（切厚段）',
      '长茄子 1 根（手撕大块）',
      '宽粉条 1 把（温水泡软）',
      '大葱 1 段、姜 4 片、蒜 4 瓣',
      '八角 2 颗、干辣椒 2 个',
      '东北大酱或黄豆酱 1.5 勺',
      '生抽 2 勺、老抽 1 勺、料酒 2 勺、盐适量',
    ],
    steps: [
      { text: '排骨冷水下锅加姜片和 1 勺料酒，大火烧开撇去浮沫，捞出温水洗净控干。', stage: 'blanch', stageLabel: '焯水去腥', heat: '大火', duration: '5分钟', image: '' },
      { text: '土豆切大滚刀块、豆角掐头去丝掰段、玉米切块、茄子手撕大块备用。', stage: 'prep', stageLabel: '备料切配', heat: '', duration: '5分钟', image: '' },
      { text: '热锅倒少许油，下排骨煸炒至表面微焦出油，放葱姜蒜、八角炒出香味。', stage: 'sear', stageLabel: '热油煸炒', heat: '中火', duration: '3分钟', image: '' },
      { text: '加入 1.5 勺黄豆酱、2 勺生抽、1 勺老抽炒出酱香味，让排骨均匀上色。', stage: 'season', stageLabel: '调味翻炒', heat: '中火', duration: '2分钟', image: '' },
      { text: '先下豆角和玉米翻炒 1 分钟，加热水没过食材，盖盖转中小火慢炖 20 分钟。', stage: 'stew', stageLabel: '炖煮入味', heat: '中小火', duration: '20分钟', image: '' },
      { text: '放入土豆块和茄子继续炖 10 分钟，最后放入泡软的粉条炖 5 分钟收浓汤汁。', stage: 'stew', stageLabel: '下菜收汁', heat: '中火', duration: '15分钟', image: '' },
      { text: '尝咸淡补少许盐，撒蒜末和葱花提香，连汤带菜盛大盆上桌开吃。', stage: 'plate', stageLabel: '装盘出锅', heat: '', duration: '1分钟', image: '' },
    ],
    tips: ['豆角一定要提前下锅充分炖熟透，土豆后放才不会化在汤里。', '黄豆酱自带咸味，出锅前先尝汤再决定是否加盐。'],
  },
  {
    id: 'extra-fanqie-chaodan',
    name: '番茄炒蛋',
    cuisine: '素菜',
    tagline: '国民下饭菜 · 鸡蛋蓬松滑嫩，番茄沙软汤汁浓郁',
    cookTime: '10分钟',
    difficulty: 1,
    image: '/dish-images/fanqie-chaodan.jpg',
    mdPath: '',
    photoCount: 1,
    hasStepPhotos: false,
    source: 'builtin',
    ingredients: [
      '熟透大番茄 2 个（约 350g）',
      '鸡蛋 3 个',
      '小葱 2 根（切葱花）',
      '食用油 2 勺',
      '白糖 1 小勺（提鲜中和酸味）',
      '盐 1 小勺、清水 2 勺',
    ],
    steps: [
      { text: '番茄顶部划十字用开水烫 30 秒去皮，切均匀小块；鸡蛋加少许盐和 1 勺清水打散。', stage: 'prep', stageLabel: '备料切配', heat: '', duration: '3分钟', image: '' },
      { text: '热锅多放点油烧至微冒烟，倒入蛋液待边缘鼓泡，快速划散成嫩滑大块立刻盛出。', stage: 'sear', stageLabel: '滑炒鸡蛋', heat: '大火', duration: '1分钟', image: '' },
      { text: '锅留底油爆香一半葱花，倒入番茄块中火翻炒按压，炒出红亮沙软的浓番茄汁。', stage: 'season', stageLabel: '炒出沙汁', heat: '中火', duration: '3分钟', image: '' },
      { text: '加盐和 1 小勺白糖调味，倒回鸡蛋快速翻匀，让每块鸡蛋都裹满番茄汤汁。', stage: 'season', stageLabel: '合炒入味', heat: '中火', duration: '1分钟', image: '' },
      { text: '关火撒上剩余翠绿葱花，趁热装盘。', stage: 'plate', stageLabel: '装盘出锅', heat: '', duration: '', image: '' },
    ],
    tips: ['蛋液加 1 勺清水炒出来格外蓬松；先炒蛋盛出再炒番茄，蛋不会老。'],
  },
];

// 根据菜名与开源目录智能划分中式菜系
function inferCuisine(name, topDir) {
  if (topDir === 'breakfast' || /粥$|^茶叶蛋|^苏格兰蛋|^煎饺/.test(name)) return '早餐';
  if (topDir === 'soup' || /汤羹$/.test(name)) return '汤羹';
  if (/凉拌|皮蛋豆腐|芹菜拌|酸辣蕨根粉|无骨鸡爪|猪皮冻|话梅煮毛豆/.test(name)) return '凉菜';
  if (/海参|蟹|虾|鱿鱼|海蜇|扇贝|生蚝|蛏|鳕鱼|三文鱼/.test(name) && topDir !== 'staple') return '海鲜';
  if (/榄菜肉末四季豆|鸡蛋火腿炒黄瓜|茄子炖土豆/.test(name)) return '家常荤菜';
  if (/贵州辣子鸡|阳朔啤酒鱼/.test(name)) return '家常荤菜';
  if (/蚂蚁上树|麻辣香锅|回锅肉|宫保|水煮|麻婆|鱼香|口水鸡|干煸|辣子鸡|老妈蹄花|酸菜鱼|毛血旺|冷吃|钵钵|烧白|芋儿鸡|冒菜/.test(name)) {
    return '川菜';
  }
  if (/东北|锅包肉|地三鲜|乱炖|土豆炖排骨|酱排骨|拔丝|杀猪菜|小鸡炖蘑菇|溜肉段|猪肉炖粉条|铁锅炖|大拉皮/.test(name)) {
    return '东北菜';
  }
  if (/湖南|湘|小炒黄牛肉|小炒肉|农家一碗香|干锅|手撕包菜|虎皮青椒|剁椒|辣椒炒肉|血浆鸭|外婆菜|擂辣椒/.test(name)) {
    return '湘菜';
  }
  if (/广式|粤|清蒸|白灼|柱候|梅菜扣肉|豉汁|豆豉鲮鱼|白切鸡|煲仔饭|叉烧|烧腊|啫啫|上汤娃娃菜|老火/.test(name)) {
    return '粤菜';
  }
  if (topDir === 'staple' || /卤肉饭|牛肉饭|焖面|通心粉/.test(name)) return '主食';
  if (topDir === 'vegetable_dish') return '素菜';
  return '家常荤菜';
}

function estimateCookTime(name, topDir) {
  if (/炖|煲|扣肉|猪蹄|蹄花|卤|牛腩|老鸭|排骨汤|乳鸽/.test(name)) return '50分钟';
  if (topDir === 'soup') return '40分钟';
  if (topDir === 'vegetable_dish' || /白灼|拍|凉拌|炒蛋|挂面|油泼面/.test(name)) return '15分钟';
  return '25分钟';
}

function encodeImgProxyUrl(rawPath) {
  const clean = rawPath.startsWith('/') ? rawPath : `/${rawPath}`;
  return `/api/recipe-img?path=${encodeURIComponent(clean)}`;
}

function pickCoverImage(imgs, dishName) {
  return (
    imgs.find((f) => /成品|final|result|food/i.test(f)) ||
    imgs.find((f) => f.includes(dishName)) ||
    imgs[imgs.length - 1] ||
    imgs[0]
  );
}

// 经典高人气菜品排序置顶，让每个菜系第一眼就是招牌菜
const PRIORITY_NAMES = [
  '回锅肉', '东北乱炖', '老式锅包肉', '宫保鸡丁', '水煮牛肉', '麻婆豆腐', '鱼香茄子',
  '地三鲜', '土豆炖排骨', '小炒黄牛肉', '农家一碗香', '干锅花菜', '清蒸鲈鱼', '白灼虾',
  '广式萝卜牛腩', '番茄炒蛋', '糖醋排骨', '油焖大虾', '西红柿土豆炖牛肉', '玉米排骨汤',
  '西红柿鸡蛋挂面', '陕西油泼面',
];

// 食材与步骤保留在服务端，列表只传卡片需要的字段。
const catalog = new Map();
const localDetails = new Map();
const searchTerms = new Map();

function normalize(value) {
  return value.toLowerCase().replace(/西红柿|蕃茄/g, '番茄').replace(/马铃薯|洋芋/g, '土豆')
    .replace(/西蓝花/g, '西兰花').replace(/卷心菜|圆白菜|洋白菜/g, '包菜')
    .replace(/花椰菜|菜花/g, '花菜').replace(/青瓜/g, '黄瓜').replace(/炒鸡蛋/g, '炒蛋')
    .replace(/茄瓜/g, '茄子').replace(/鸡子/g, '鸡蛋').replace(/太白粉/g, '淀粉');
}

function ingredientTerms(ingredients) {
  let text = normalize(ingredients.join(' '));
  if (/牛腩|牛柳|肥牛|牛腱|牛里脊|牛排/.test(text)) text += ' 牛肉';
  if (/鸡腿|鸡胸|鸡翅|全鸡|三黄鸡|土鸡|仔鸡|鸡丁|鸡块/.test(text)) text += ' 鸡肉';
  if (/五花肉|猪里脊|猪肉馅|梅花肉|猪排骨|猪瘦肉/.test(text)) text += ' 猪肉';
  return text;
}

function saveDish(meta, detail) {
  catalog.set(meta.name, meta);
  localDetails.set(meta.id, detail);
  searchTerms.set(meta.id, ingredientTerms(detail.ingredients));
}

for (const { ingredients, steps, tips, ...meta } of EXTRA_DISHES) {
  saveDish(meta, { ingredients, steps, tips });
}

for (const [name, cuisine, minutes, tagline, ingredients, steps] of [...homeRecipes, ...lightRecipes]) {
  saveDish({
    id: 'home-' + name, name, cuisine, tagline, cookTime: minutes + '分钟',
    image: '/dish-images/menu/' + name + '.jpg', illustrated: true, source: 'builtin',
    difficulty: minutes <= 15 ? 1 : minutes <= 45 ? 2 : 3, hasStepPhotos: false, photoCount: 1,
  }, { ingredients: ingredients.split('|'), steps: steps.split('|'), tips: [] });
}

for (const [name, recipe] of Object.entries(howToCook)) {
  const topDir = recipe.path.split('/')[2];
  const illustrated = !recipe.photoCount || !!recipe.illustrated;
  saveDish({
    id: 'htc-' + encodeURIComponent(name), name, cuisine: inferCuisine(name, topDir),
    tagline: recipe.tagline, cookTime: recipe.minutes ? recipe.minutes + '分钟' : estimateCookTime(name, topDir),
    image: '/dish-images/' + (illustrated ? 'menu/' : 'photos/') + name + '.jpg',
    illustrated, mdPath: recipe.path, photoCount: recipe.photoCount, difficulty: recipe.difficulty,
    hasStepPhotos: recipe.steps.some(Array.isArray), source: 'howtocook',
  }, recipe);
}

function localDetail(meta) {
  const { ingredients, steps, tips } = localDetails.get(meta.id);
  const folder = meta.mdPath?.slice(0, meta.mdPath.lastIndexOf('/'));
  return {
    ...meta, ingredients, tips,
    steps: steps.map((step, idx) => {
      if (step.text) return step;
      const [text, file] = Array.isArray(step) ? step : [step];
      return {
        text, ...detectStage(text, idx, steps.length), heat: detectHeat(text), duration: detectDuration(text),
        image: file ? encodeImgProxyUrl(folder + '/' + file) : '',
      };
    }),
  };
}

function discoverDishes(filePaths) {
  const ALLOWED_DIRS = new Set(['meat_dish', 'aquatic', 'vegetable_dish', 'soup', 'staple', 'breakfast']);
  const folderMap = new Map();

  for (const rawPath of filePaths) {
    const clean = rawPath.startsWith('/') ? rawPath : `/${rawPath}`;
    if (!clean.startsWith('/dishes/')) continue;
    const parts = clean.split('/').filter(Boolean); // ['dishes', topDir, ...rest]
    if (parts.length < 4) continue;
    const topDir = parts[1];
    if (!ALLOWED_DIRS.has(topDir)) continue;

    const folderKey = `/${parts.slice(0, -1).join('/')}`;
    const fileName = parts[parts.length - 1];
    if (!folderMap.has(folderKey)) {
      folderMap.set(folderKey, { topDir, folderName: parts[parts.length - 2], mds: [], imgs: [] });
    }
    const bucket = folderMap.get(folderKey);
    if (fileName.endsWith('.md')) {
      bucket.mds.push(fileName);
    } else if (/\.(jpe?g|png|webp)$/i.test(fileName)) {
      bucket.imgs.push(fileName);
    }
  }

  const dishes = [];
  const seenNames = new Set(catalog.keys());

  for (const [folderKey, bucket] of folderMap.entries()) {
    // 本地精选已覆盖无图菜，新发现的菜需有可用封面。
    if (bucket.mds.length === 0 || bucket.imgs.length === 0) continue;

    const mainMd =
      bucket.mds.find((f) => f === `${bucket.folderName}.md`) ||
      bucket.mds[0];
    const name = mainMd.replace(/\.md$/i, '').replace(/的做法$/, '').trim();
    if (!name || name.length > 22 || seenNames.has(name)) continue;
    seenNames.add(name);

    const sortedImgs = [...bucket.imgs].sort();
    const coverFile = pickCoverImage(sortedImgs, name);
    const cuisine = inferCuisine(name, bucket.topDir);

    dishes.push({
      id: `htc-${encodeURIComponent(name)}`,
      name,
      cuisine,
      tagline: `${cuisine}精选 · 点击查看食材用量与制作图解`,
      cookTime: estimateCookTime(name, bucket.topDir),
      difficulty: 2,
      image: encodeImgProxyUrl(`${folderKey}/${coverFile}`),
      mdPath: `${folderKey}/${mainMd}`,
      photoCount: sortedImgs.length,
      hasStepPhotos: sortedImgs.length >= 2,
      source: 'howtocook',
    });
  }

  return dishes;
}

function mergeCatalog(dishes, changed) {
  // 已有菜名与 ID 保持稳定，只有上游内容变更时才重新下载详情。
  const all = [
    ...Array.from(catalog.values(), (meta) => changed.has(meta.mdPath) ? { ...meta, changed: true } : meta),
    ...dishes,
  ];

  all.sort((a, b) => {
    const pa = PRIORITY_NAMES.indexOf(a.name);
    const pb = PRIORITY_NAMES.indexOf(b.name);
    if (pa !== -1 && pb !== -1) return pa - pb;
    if (pa !== -1) return -1;
    if (pb !== -1) return 1;
    if (b.photoCount !== a.photoCount) return b.photoCount - a.photoCount;
    return a.name.localeCompare(b.name, 'zh-CN');
  });

  return all;
}

async function fetchRemoteFilePaths(fetchImpl = fetch) {
  // 1. 优先拉取 GitHub 最新 master 全量文件树（确保包含老式锅包肉、地三鲜等全部最新带图菜品）
  try {
    const res = await fetchImpl(GITHUB_TREE_URL, {
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': 'family-menu-app',
      },
    });
    if (res.ok) {
      const data = await res.json();
      const paths = (data.tree || [])
        .filter((item) => item.type === 'blob')
        .map((item) => `/${item.path}`);
      if (paths.length > 100) {
        const revisions = new Map(data.tree.map((entry) => ['/' + entry.path, entry.sha]));
        const changed = new Set(Object.values(howToCook)
          .filter(({ path, sha }) => revisions.has(path) && revisions.get(path) !== sha)
          .map(({ path }) => path));
        return { paths, changed };
      }
    }
  } catch {
    // 回退 jsDelivr
  }

  // 2. 回退 jsDelivr 索引
  const res = await fetchImpl(JSDELIVR_TREE_URL, {
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) {
    throw new Error(`拉取开源菜谱索引失败 (HTTP ${res.status})`);
  }
  const json = await res.json();
  return { paths: (json?.files || []).map((f) => f.name), changed: new Set() };
}

export async function getOpenRecipesIndex(kv, { forceRefresh = false, fetchImpl = fetch } = {}) {
  const now = Date.now();
  if (!forceRefresh && memoryIndex && now - memoryIndexAt < INDEX_TTL_MS) {
    return memoryIndex;
  }

  if (!forceRefresh && kv) {
    try {
      const cachedRaw = await kv.get(INDEX_CACHE_KEY);
      if (cachedRaw) {
        const parsed = JSON.parse(cachedRaw);
        if (
          Array.isArray(parsed?.added) && Array.isArray(parsed.changed) &&
          now - (parsed.cachedAt || 0) < INDEX_TTL_MS
        ) {
          memoryIndex = mergeCatalog(parsed.added, new Set(parsed.changed));
          memoryIndexAt = parsed.cachedAt;
          return memoryIndex;
        }
      }
    } catch {
      // 忽略缓存损坏，重新拉取
    }
  }

  let files;
  try {
    files = await fetchRemoteFilePaths(fetchImpl);
  } catch {
    // 网络故障时短暂复用快照，避免每次翻页或点菜都重复等待。
    memoryIndex ||= mergeCatalog([], new Set());
    memoryIndexAt = now - INDEX_TTL_MS + 60000;
    return memoryIndex;
  }
  const added = discoverDishes(files.paths);
  const items = mergeCatalog(added, files.changed);
  memoryIndex = items;
  memoryIndexAt = now;

  if (kv) {
    try {
      await kv.put(INDEX_CACHE_KEY, JSON.stringify({ cachedAt: now, added, changed: [...files.changed] }));
    } catch {
      // 缓存写失败不影响接口返回
    }
  }
  return items;
}

// 同一次浏览的各页用同一 seed 重现完整顺序，不改动共享索引。
function shuffleHome(items, seed) {
  const shuffled = items.slice();
  let state = seed;
  for (let i = shuffled.length - 1; i > 0; i--) {
    // xorshift32 为 Fisher–Yates 提供可复现的随机数。
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    const j = Math.floor((state >>> 0) / 0x100000000 * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

function isSoup({ cuisine, name }) {
  return cuisine === '汤羹' || /汤$|汤羹$|汤面|上汤/.test(name);
}

// 只用有本地食材和做法的菜谱，换菜时不用逐道请求详情。
const mealDishes = [...catalog.values()].filter((dish) => !isSoup(dish));
const mealGroups = [
  mealDishes.filter((d) => ['家常荤菜', '海鲜'].includes(d.cuisine)),
  mealDishes.filter((d) => d.cuisine === '素菜'),
  mealDishes.filter((d) => d.cuisine === '凉菜'),
];

function fridgeName(name) {
  return normalize(name.trim())
    .replace(/^(?:新鲜|鲜活|去皮|泡发好的|泡发|水发|已吐沙活|净|带皮|带骨|去骨)/, '')
    .replace(/^熟透大番茄$/, '番茄').replace(/^长茄子$/, '茄子')
    .replace(/^(?:青辣椒|尖椒)$/, '青椒').replace(/^大白菜(?:嫩叶)?$/, '白菜')
    .replace(/^[干黑]木耳$/, '木耳').replace(/^[干鲜]香菇$/, '香菇')
    .replace(/^(?:内[酯脂]|北|南|白|嫩|老)豆腐$/, '豆腐')
    .replace(/^(?:猪小排|肋排|猪排骨)$/, '排骨').replace(/^鸡腿[肉块]$/, '鸡腿')
    .replace(/^(?:鸡|鸡丁|鸡块|三黄鸡块)$/, '鸡肉').replace(/^鸡蛋[清黄]$/, '鸡蛋').replace(/^鸡(?:全翅|翅中)$/, '鸡翅')
    .replace(/^(?:猪?肉[末沫馅丝]?|纯?瘦肉|猪里脊|里脊肉)$/, '猪肉')
    .replace(/^(?:牛肉末|牛里脊)$/, '牛肉').replace(/^猪?五花肉(?:薄片|条)?$/, '五花肉')
    .replace(/^[鲜大海]虾$/, '虾').replace(/^普通可乐$/, '可乐')
    .replace(/^米$/, '大米').replace(/^(?:冷饭|剩饭|熟米饭)$/, '米饭').replace(/^[干鲜]面条$/, '面条')
    .replace(/^小油菜$/, '油菜').replace(/^脆山药$/, '山药').replace(/^手枪腿$/, '鸡腿');
}

function fridgeDish({ id, name, cuisine, image, cookTime, ingredients }) {
  const lines = ingredients ?? localDetails.get(id)?.ingredients ?? [];
  const main = [...new Set(fridgeNames(lines).map(fridgeName))];
  // 部分开源配方的计量段会漏写菜名里的主料，避免误报只用牛肉就能炒尖椒。
  if (main.length && name.includes('尖椒') && !main.includes('青椒')) main.push('青椒');
  if (main.length && name.endsWith('饭') && !main.some((i) => /米|饭/.test(i))) main.push('米饭');
  return { id, name, image, cuisine, cookTime, main };
}

// 静态菜谱只解析一次，自建菜保持与当前菜单库一致。
let fridgeIndex;
export async function matchFridge(kv, ingredients) {
  const ready = [];
  const almost = [];
  const available = new Set(ingredients.map(fridgeName).filter(Boolean));
  if (!available.size) return { ready, almost };
  fridgeIndex ??= mealDishes.map(fridgeDish);
  const custom = (await getCustomDishes(kv)).filter((d) => !isSoup(d)).map(fridgeDish);
  for (const { main, ...dish } of [...custom, ...fridgeIndex]) {
    if (!main.length || main.length > available.size + 1) continue;
    const matched = main.filter((name) => available.has(name));
    if (!matched.length || main.length - matched.length > 1) continue;
    const missing = main.filter((name) => !available.has(name));
    (missing.length ? almost : ready).push({ ...dish, matched, missing });
  }
  const bestMatch = (a, b) => b.matched.length - a.matched.length;
  return { ready: ready.sort(bestMatch), almost: almost.sort(bestMatch) };
}

export function suggestMeal({ items, recentDone = [] }) {
  const selected = new Set(items.map((dish) => dish.dishId));
  return mealGroups.map((group) => {
    const available = group.filter((dish) => !selected.has(dish.id));
    const fresh = available.filter((dish) => !recentDone.includes(dish.id));
    return shuffleHome(fresh.length >= 2 ? fresh : available, 1 + Math.floor(Math.random() * 0xffffffff))
      .slice(0, 10).map(({ id, name, image, cuisine, cookTime }) => ({ id, name, image, cuisine, cookTime }));
  });
}

export function resolveMeal(ids) {
  if (!Array.isArray(ids) || ids.length !== mealGroups.length) return null;
  const dishes = mealGroups.map((group, i) => group.find((dish) => dish.id === ids[i]));
  return dishes.every(Boolean) ? dishes : null;
}

// 按北京时间轮换，避开本次首页的前 12 道，四个类别各取一道。
function dailyRecommendations(items, batch) {
  const day = Math.floor((Date.now() + 8 * 3600000) / 86400000);
  const offset = Number.isSafeInteger(+batch) && +batch >= 0 ? +batch : 0;
  const groups = [[], [], [], []];
  for (const item of items.slice(12)) {
    if (item.cuisine === '早餐' || item.source === 'custom' || isSoup(item)) continue;
    const index = ['素菜', '凉菜', '主食'].indexOf(item.cuisine) + 1;
    groups[index].push(item);
  }
  return groups.map((group, i) => group[(day + offset % group.length + i) % group.length]);
}

export async function listOpenRecipes({
  kv,
  cuisine = '全部',
  q = '',
  page = 1,
  pageSize = 12,
  refresh = false,
  batch = 0,
  seed = 0,
  fetchImpl = fetch,
} = {}) {
  const [openAll, customAll] = await Promise.all([
    getOpenRecipesIndex(kv, { forceRefresh: refresh, fetchImpl }),
    getCustomDishes(kv),
  ]);

  const safeCuisine = String(cuisine || '全部').trim();
  const keyword = normalize(String(q || '').trim());
  const isHome = !keyword && safeCuisine === '全部';
  const order = Number(seed);
  const ordered = isHome && Number.isInteger(order) && order > 0 && order <= 0xffffffff
    ? shuffleHome(openAll, order) : openAll;

  // 自定义上传菜品统一归集到「小李家常菜」Tab，不再强行置顶霸占首页第一位
  const customMetas = customAll.map(({ ingredients, steps, tips, ...meta }) => meta);
  const all = [...ordered, ...customMetas];
  const customTerms = new Map(customAll.map((d) => [d.id, ingredientTerms(d.ingredients || [])]));

  const counts = {};
  for (const item of all) {
    counts[item.cuisine] = (counts[item.cuisine] || 0) + 1;
  }
  const cuisineTabs = [
    { name: '全部', count: all.length },
    { name: CUSTOM_CUISINE, count: customMetas.length },
    ...CUISINE_LIST.map((name) => ({ name, count: counts[name] || 0 })),
  ];

  const terms = keyword.split(/[\s,，、]+/).filter(Boolean);
  const filtered = all.filter((item) => {
    if (safeCuisine === CUSTOM_CUISINE) {
      if (item.source !== 'custom' && item.cuisine !== CUSTOM_CUISINE) return false;
    } else if (safeCuisine && safeCuisine !== '全部' && item.cuisine !== safeCuisine) {
      return false;
    }
    if (!terms.length) return true;
    const fields = [item.name, normalize(item.name), item.cuisine, searchTerms.get(item.id) || customTerms.get(item.id)].join(' ');
    return terms.every((term) => fields.includes(term));
  });

  if (isHome) {
    // 分页前稳定排序，保留同一批次内的随机顺序，不影响分类和主动搜索。
    filtered.sort((a, b) => Number(isSoup(a)) - Number(isSoup(b)));
  } else if (keyword) {
    // 同名优先，其次菜名匹配，最后才是配料命中。
    const rank = ({ name }) => {
      const canonical = normalize(name);
      if (canonical === keyword) return 0;
      return canonical.includes(keyword) || name.includes(keyword) ? 1 : 2;
    };
    filtered.sort((a, b) => rank(a) - rank(b));
  }

  const safePage = Math.max(1, Number(page) || 1);
  const safeSize = Math.min(30, Math.max(6, Number(pageSize) || 12));
  const total = filtered.length;
  const start = (safePage - 1) * safeSize;
  const items = filtered.slice(start, start + safeSize);

  return {
    source: '家庭菜谱 · HowToCook',
    recommendations: safePage === 1 && isHome ? dailyRecommendations(filtered, batch) : [],
    cuisines: cuisineTabs,
    items,
    page: safePage,
    pageSize: safeSize,
    total,
    hasMore: start + items.length < total,
  };
}

function cleanMdLine(line) {
  return line
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[*`#>]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function detectStage(text, index, total) {
  if (/切|洗|泡|去|剥|剁|拍|改刀|准备|解冻|撕/.test(text) || index === 0) {
    return { stage: 'prep', stageLabel: '备料切配' };
  }
  if (/焯水|腌|冷水下锅|去腥|抓匀|上浆/.test(text)) {
    return { stage: 'blanch', stageLabel: '焯水腌制' };
  }
  if (/盛出|装盘|出锅|撒上葱花|撒芝麻|关火|浇在/.test(text) || index === total - 1) {
    return { stage: 'plate', stageLabel: '装盘出锅' };
  }
  if (/炖|焖|煮|小火|转小火|熬|蒸|收汁/.test(text)) {
    return { stage: 'stew', stageLabel: '炖煮收汁' };
  }
  if (/生抽|老抽|豆瓣酱|盐|糖|醋|蚝油|料酒|调味|酱汁/.test(text)) {
    return { stage: 'season', stageLabel: '调味翻炒' };
  }
  return { stage: 'sear', stageLabel: '热油煸炒' };
}

function detectHeat(text) {
  if (/大火|猛火|高火/.test(text)) return '大火';
  if (/中小火/.test(text)) return '中小火';
  if (/中火/.test(text)) return '中火';
  if (/小火|微火|文火/.test(text)) return '小火';
  return '';
}

function detectDuration(text) {
  const m = text.match(/(\d+\s*[-~～到]?\s*\d*\s*(?:分钟|秒|小时))/);
  return m ? m[1].replace(/\s+/g, '') : '';
}

function encodeRemotePath(pathStr) {
  return pathStr
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');
}

async function fetchMarkdownText(mdPath, fetchImpl = fetch) {
  const encoded = encodeRemotePath(mdPath);
  for (const base of [GITHUB_RAW_BASE, JSDELIVR_CDN_BASE]) {
    try {
      const res = await fetchImpl(`${base}${encoded}`);
      if (res.ok) return await res.text();
    } catch {
      // 尝试下一个镜像
    }
  }
  throw new Error('在线拉取菜谱制作详情失败，请稍后重试');
}

function parseMarkdownToDetail(meta, content) {
  const folder = meta.mdPath.slice(0, meta.mdPath.lastIndexOf('/'));
  const lines = content.split(/\r?\n/);

  const starMatch = content.match(/预估烹饪难度[：:]\s*(★+)/);
  const difficulty = starMatch ? Math.min(5, starMatch[1].length) : meta.difficulty || 2;

  let summary = '';
  let seenH1 = false;
  for (const raw of lines) {
    if (!seenH1) {
      if (/^#\s+/.test(raw)) seenH1 = true;
      continue;
    }
    if (/^##\s+/.test(raw)) break;
    const t = cleanMdLine(raw);
    if (!t || t.startsWith('预估') || t.startsWith('参考')) continue;
    summary = t.slice(0, 80);
    break;
  }

  const sections = {};
  let currentSec = '';
  for (const raw of lines) {
    const h2 = raw.match(/^##\s+(.+)$/);
    if (h2) {
      currentSec = h2[1].trim();
      sections[currentSec] = [];
      continue;
    }
    if (currentSec) sections[currentSec].push(raw);
  }

  function extractBullets(arr) {
    const out = [];
    let inTools = false;
    for (const raw of arr || []) {
      if (/^###\s+.*工具/.test(raw)) {
        inTools = true;
        continue;
      }
      if (/^###\s+/.test(raw)) {
        inTools = false;
        continue;
      }
      if (inTools) continue;
      if (/^\s*[-*+•]\s+/.test(raw)) {
        const clean = cleanMdLine(raw.replace(/^\s*[-*+•]\s+/, ''));
        if (clean && !/^(炒锅|蒸锅|电饭煲|高压锅|案板|砧板|菜刀|小碗)/.test(clean)) {
          out.push(clean);
        }
      }
      if (out.length >= 16) break;
    }
    return out;
  }

  const calcList = extractBullets(sections['计算']);
  const rawList = extractBullets(
    sections['必备原料和工具'] || sections['必备原料'] || sections['原料']
  );
  const ingredients = calcList.length >= 3 ? calcList : rawList;

  const opLines = sections['操作'] || sections['步骤'] || [];
  const rawSteps = [];
  for (const raw of opLines) {
    const imgMatch = raw.match(/!\[[^\]]*\]\(([^)]+)\)/);
    if (imgMatch && !cleanMdLine(raw).replace(/^[-*+•]|^\d+\./, '').trim() && rawSteps.length > 0 && !rawSteps[rawSteps.length - 1].image) {
      const rel = decodeURIComponent(imgMatch[1].trim().replace(/^\.\//, ''));
      if (!rel.startsWith('http') && /\.(jpe?g|png|webp)$/i.test(rel)) {
        rawSteps[rawSteps.length - 1].image = encodeImgProxyUrl(`${folder}/${rel}`);
      }
      continue;
    }
    if (/^\s*([-*+•]|\d+\.)\s+/.test(raw)) {
      const text = cleanMdLine(raw.replace(/^\s*([-*+•]|\d+\.)\s+/, ''));
      if (text) {
        let attached = '';
        if (imgMatch) {
          const rel = decodeURIComponent(imgMatch[1].trim().replace(/^\.\//, ''));
          if (!rel.startsWith('http') && /\.(jpe?g|png|webp)$/i.test(rel)) {
            attached = encodeImgProxyUrl(`${folder}/${rel}`);
          }
        }
        rawSteps.push({ text, image: attached });
      }
    }
  }

  const steps = rawSteps.map((s, idx) => {
    const { stage, stageLabel } = detectStage(s.text, idx, rawSteps.length);
    return {
      text: s.text,
      stage,
      stageLabel,
      heat: detectHeat(s.text),
      duration: detectDuration(s.text),
      image: s.image || '',
    };
  });

  const tips = (sections['附加内容'] || [])
    .map((l) => cleanMdLine(l.replace(/^\s*[-*+•]\s+/, '')))
    .filter((t) => t.length >= 6 && !/参考|如果您遵循|本指南/.test(t))
    .slice(0, 2);

  return {
    ...meta,
    tagline: summary || meta.tagline,
    difficulty,
    ingredients,
    steps,
    tips,
    hasStepPhotos: steps.some((s) => Boolean(s.image)),
  };
}

// 清单轮询时直接读内置食材，只批量查询一次自建菜，避免逐道拉取完整图解。
export async function getMenuIngredients(kv, items) {
  const custom = items.some((item) => item.dishId.startsWith('custom-'))
    ? await getCustomDishes(kv) : [];
  const customById = new Map(custom.map((dish) => [dish.id, dish.ingredients]));
  return Promise.all(items.map(async ({ dishId, name }) => {
    let ingredients = localDetails.get(dishId)?.ingredients || customById.get(dishId);
    if (!ingredients && dishId.startsWith('htc-')) {
      try {
        ingredients = (await getOpenRecipeDetail({ kv, id: dishId })).ingredients;
      } catch {
        // 单道在线菜谱失效时，仍显示其余清单并提示缺漏。
      }
    }
    return { dishId, name, ingredients: ingredients || [] };
  }));
}

export async function getOpenRecipeDetail({ kv, id, fetchImpl = fetch }) {
  if (id.startsWith('custom-')) {
    const custom = await getCustomDishById(kv, id);
    if (custom) return custom;
  }

  const index = await getOpenRecipesIndex(kv, { fetchImpl });
  const meta = index.find((item) => item.id === id);
  if (meta && !meta.changed && localDetails.has(id)) return localDetail(meta);
  if (!meta || !meta.mdPath) {
    throw Object.assign(new Error('未找到该菜品'), { status: 404 });
  }

  try {
    const markdown = await fetchMarkdownText(meta.mdPath, fetchImpl);
    const detail = parseMarkdownToDetail(meta, markdown);
    if (detail.ingredients.length && detail.steps.length) return detail;
    throw new Error('菜谱内容不完整');
  } catch (error) {
    if (localDetails.has(id)) return localDetail(meta);
    throw error;
  }
}

export async function proxyRecipeImage(rawPath, fetchImpl = fetch) {
  const clean = String(rawPath || '').trim();
  if (
    !clean.startsWith('/dishes/') ||
    clean.includes('..') ||
    !/\.(jpe?g|png|webp)$/i.test(clean)
  ) {
    return new Response('Invalid image path', { status: 400 });
  }

  const encoded = encodeRemotePath(clean);
  for (const base of [GITHUB_RAW_BASE, JSDELIVR_CDN_BASE]) {
    try {
      const upstream = await fetchImpl(`${base}${encoded}`);
      if (upstream.ok) {
        const contentType =
          upstream.headers.get('content-type') ||
          (clean.endsWith('.png')
            ? 'image/png'
            : clean.endsWith('.webp')
              ? 'image/webp'
              : 'image/jpeg');
        const bytes = await upstream.arrayBuffer();
        return new Response(bytes, {
          status: 200,
          headers: {
            'Content-Type': contentType,
            'Cache-Control': 'public, max-age=604800, immutable',
            'X-Content-Type-Options': 'nosniff',
          },
        });
      }
    } catch {
      // 回退下一个源
    }
  }
  return new Response('Image not found', { status: 404 });
}
