const SELECTION_KEY = 'selection:current';

function normalizeStr(val, maxLen) {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

export async function getSelection(kv) {
  const raw = await kv.get(SELECTION_KEY);
  if (!raw) {
    return { items: [], updatedAt: null };
  }
  try {
    const parsed = JSON.parse(raw);
    return {
      items: Array.isArray(parsed.items) ? parsed.items : [],
      updatedAt: parsed.updatedAt || null,
    };
  } catch {
    return { items: [], updatedAt: null };
  }
}

async function saveSelection(kv, selection) {
  selection.updatedAt = new Date().toISOString();
  await kv.put(SELECTION_KEY, JSON.stringify(selection));
  return selection;
}

export async function toggleSelectionItem(kv, body) {
  // 开源菜的 ID 含 URL 编码后的中文名，每个汉字占 9 个字符。
  const dishId = normalizeStr(body?.dishId, 256);
  if (!dishId) {
    throw Object.assign(new Error('缺少菜品标识'), { status: 400 });
  }

  const selection = await getSelection(kv);
  const existingIdx = selection.items.findIndex((item) => item.dishId === dishId);

  if (existingIdx >= 0) {
    selection.items.splice(existingIdx, 1);
    await saveSelection(kv, selection);
    return { action: 'removed', selection };
  }

  const name = normalizeStr(body?.name, 40);
  if (!name) {
    throw Object.assign(new Error('缺少菜品名称'), { status: 400 });
  }

  selection.items.push({
    dishId,
    name,
    cuisine: normalizeStr(body?.cuisine, 16) || '家常菜',
    image: normalizeStr(body?.image, 200) || '',
    note: normalizeStr(body?.note, 60),
    done: false,
    addedAt: new Date().toISOString(),
  });

  await saveSelection(kv, selection);
  return { action: 'added', selection };
}

export async function updateSelectionItem(kv, dishId, body) {
  const selection = await getSelection(kv);
  const item = selection.items.find((entry) => entry.dishId === dishId);
  if (!item) {
    throw Object.assign(new Error('该菜品不在已点清单中'), { status: 404 });
  }

  if (typeof body?.done === 'boolean') {
    item.done = body.done;
  }
  if (body?.note !== undefined) {
    item.note = normalizeStr(body.note, 60);
  }

  await saveSelection(kv, selection);
  return { item, selection };
}

export async function clearSelection(kv) {
  const empty = { items: [], updatedAt: new Date().toISOString() };
  await kv.put(SELECTION_KEY, JSON.stringify(empty));
  return { ok: true, selection: empty };
}
