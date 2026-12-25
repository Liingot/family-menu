import { calendarChange } from './calendar.js';

const SELECTION_KEY = 'selection:current';

function normalizeStr(val, maxLen) {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function normalizeVoters(item) {
  if (Array.isArray(item?.voters)) {
    const seen = new Set();
    const list = [];
    for (const entry of item.voters) {
      const id = normalizeStr(entry?.id, 32);
      if (!id || seen.has(id)) continue;
      seen.add(id);
      list.push({
        id,
        name: normalizeStr(entry?.name, 16),
        at: typeof entry?.at === 'string' ? entry.at : item.addedAt || '',
      });
    }
    return list;
  }
  const legacyId = normalizeStr(item?.orderedById, 32);
  if (legacyId) {
    return [
      {
        id: legacyId,
        name: normalizeStr(item?.orderedBy, 16),
        at: typeof item?.addedAt === 'string' ? item.addedAt : '',
      },
    ];
  }
  return [];
}

function normalizeSelectionItem(item) {
  const voters = normalizeVoters(item);
  return {
    ...item,
    orderedBy: voters[0]?.name ?? normalizeStr(item?.orderedBy, 16),
    orderedById: voters[0]?.id ?? normalizeStr(item?.orderedById, 32),
    voters,
  };
}

export async function getSelection(kv) {
  const raw = await kv.get(SELECTION_KEY);
  if (!raw) {
    return { items: [], updatedAt: null };
  }
  try {
    const parsed = JSON.parse(raw);
    return {
      items: Array.isArray(parsed.items) ? parsed.items.map(normalizeSelectionItem) : [],
      people: parsed.people ?? 2,
      shoppingExtras: parsed.shoppingExtras || [],
      recentDone: parsed.recentDone || [],
      lastRemoved: parsed.lastRemoved?.expires > Date.now() ? parsed.lastRemoved : undefined,
      updatedAt: parsed.updatedAt || null,
    };
  } catch {
    return { items: [], updatedAt: null };
  }
}

export async function saveSelection(kv, selection, calendar) {
  selection.updatedAt = new Date().toISOString();
  const value = JSON.stringify(selection);
  if (calendar && kv.putMany) {
    await kv.putMany({ [SELECTION_KEY]: value, ...calendar });
  } else {
    for (const [key, data] of Object.entries(calendar || {})) await kv.put(key, data);
    await kv.put(SELECTION_KEY, value);
  }
  return selection;
}

function newItem(body, dishId, orderedBy, orderedById, now) {
  const name = normalizeStr(body?.name, 40);
  if (!name) {
    throw Object.assign(new Error('缺少菜品名称'), { status: 400 });
  }

  const voters = orderedById ? [{ id: orderedById, name: orderedBy, at: now }] : [];

  return {
    dishId,
    name,
    cuisine: normalizeStr(body?.cuisine, 16) || '家常菜',
    image: normalizeStr(body?.image, 200) || '',
    note: normalizeStr(body?.note, 60),
    done: false,
    orderedBy,
    orderedById,
    voters,
    addedAt: now,
  };
}

// 一次读写追加整桌，重复提交和另一人已经点过的菜都不会触发撤票。
export async function addMeal(kv, dishes, body) {
  const selection = await getSelection(kv);
  const orderedBy = normalizeStr(body.orderedBy, 16);
  const orderedById = normalizeStr(body.orderedById, 32);
  const now = new Date().toISOString();
  const pending = dishes.filter((dish) => !selection.items.some((item) => item.dishId === dish.id));
  for (const dish of pending) {
    selection.items.push(newItem(dish, dish.id, orderedBy, orderedById, now));
  }
  if (pending.length) await saveSelection(kv, selection);
  return { selection, added: pending.length };
}

async function removeItem(kv, selection, index, allowUndo) {
  const [item] = selection.items.splice(index, 1);
  // 保留原投票、备注、位置和 addedAt，撤销后备菜进度也能恢复。
  selection.lastRemoved = allowUndo
    ? { item, index, expires: Date.now() + 15000 }
    : undefined;
  await saveSelection(kv, selection);
  return { action: 'removed', selection };
}

export async function undoRemoval(kv, body) {
  const selection = await getSelection(kv);
  const last = selection.lastRemoved;
  if (!last || last.item.dishId !== body?.dishId || last.expires !== body.expires ||
      selection.items.some((item) => item.dishId === last.item.dishId)) {
    throw Object.assign(new Error('菜单已变化或撤销已过期'), { status: 409 });
  }
  selection.items.splice(last.index, 0, last.item);
  delete selection.lastRemoved;
  await saveSelection(kv, selection);
  return { selection };
}

export async function toggleSelectionItem(kv, body) {
  // 开源菜的 ID 含 URL 编码后的中文名，每个汉字占 9 个字符。
  const dishId = normalizeStr(body?.dishId, 256);
  if (!dishId) {
    throw Object.assign(new Error('缺少菜品标识'), { status: 400 });
  }

  const orderedBy = normalizeStr(body?.orderedBy, 16);
  const orderedById = normalizeStr(body?.orderedById, 32);
  const forceRemove = Boolean(body?.forceRemove);
  const now = new Date().toISOString();

  const selection = await getSelection(kv);
  const existingIdx = selection.items.findIndex((item) => item.dishId === dishId);

  if (existingIdx >= 0) {
    if (body.addOnly === true) return { action: 'already_selected', selection };
    const existing = normalizeSelectionItem(selection.items[existingIdx]);

    // 显式彻底移除，或无设备标识 / 历史匿名记录时，保持直接移除
    if (forceRemove || !orderedById || existing.voters.length === 0) {
      return removeItem(kv, selection, existingIdx, body.allowUndo);
    }

    const voterIdx = existing.voters.findIndex((v) => v.id === orderedById);
    if (voterIdx === -1) {
      // 对方已点，当前用户点击「我也想吃（+1）」
      existing.voters.push({ id: orderedById, name: orderedBy, at: now });
      selection.items[existingIdx] = normalizeSelectionItem(existing);
      await saveSelection(kv, selection);
      return { action: 'me_too', selection };
    }

    // 当前用户撤回自己的想吃：若对方仍想吃则保留菜品，否则移除
    existing.voters.splice(voterIdx, 1);
    if (existing.voters.length > 0) {
      selection.items[existingIdx] = normalizeSelectionItem(existing);
      await saveSelection(kv, selection);
      return { action: 'unvoted', selection };
    }

    return removeItem(kv, selection, existingIdx, body.allowUndo);
  }

  if (forceRemove) {
    return { action: 'removed', selection };
  }

  selection.items.push(newItem(body, dishId, orderedBy, orderedById, now));
  if (selection.lastRemoved?.item.dishId === dishId) delete selection.lastRemoved;
  await saveSelection(kv, selection);
  return { action: 'added', selection };
}

export async function updateSelectionItem(kv, dishId, body) {
  const selection = await getSelection(kv);
  const item = selection.items.find((entry) => entry.dishId === dishId);
  if (!item) {
    throw Object.assign(new Error('该菜品不在已点清单中'), { status: 404 });
  }

  const originalDate = item.doneDate;
  if (typeof body?.done === 'boolean' && item.done !== body.done) {
    item.done = body.done;
    // 按北京时间的完成日记录，即使跨日取消也只修改原日期。
    if (item.done) item.doneDate = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
    else delete item.doneDate;
    const others = (selection.recentDone || []).filter((id) => id !== dishId);
    selection.recentDone = body.done ? [dishId, ...others].slice(0, 12) : others;
  }
  if (body?.note !== undefined) {
    item.note = normalizeStr(body.note, 60);
  }

  const date = item.doneDate || originalDate;
  const calendar = date && await calendarChange(kv, item, date);
  await saveSelection(kv, selection, calendar);
  return { item, selection };
}

export async function updateOrdererName(kv, body) {
  const orderedById = normalizeStr(body?.orderedById, 32);
  if (!orderedById) {
    throw Object.assign(new Error('缺少设备标识'), { status: 400 });
  }
  const orderedBy = normalizeStr(body?.orderedBy, 16);
  const selection = await getSelection(kv);
  let changed = false;
  for (let i = 0; i < selection.items.length; i += 1) {
    const item = normalizeSelectionItem(selection.items[i]);
    let itemChanged = false;
    for (const voter of item.voters) {
      if (voter.id === orderedById && (voter.name || '') !== orderedBy) {
        voter.name = orderedBy;
        itemChanged = true;
      }
    }
    if (item.orderedById === orderedById && (item.orderedBy || '') !== orderedBy) {
      item.orderedBy = orderedBy;
      itemChanged = true;
    }
    if (itemChanged) {
      selection.items[i] = normalizeSelectionItem(item);
      changed = true;
    }
  }
  if (changed) {
    await saveSelection(kv, selection);
  }
  return { ok: true, changed, selection };
}

export async function clearSelection(kv) {
  const { recentDone } = await getSelection(kv);
  const empty = await saveSelection(kv, { items: [], recentDone });
  return { ok: true, selection: empty };
}
