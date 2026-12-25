import { getCustomDishes } from './custom-dishes.js';

const calendarKey = (month) => 'calendar:' + month;

async function readMonth(kv, month) {
  if (typeof month !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
    throw Object.assign(new Error('请选择有效的月份'), { status: 400 });
  }
  return JSON.parse(await kv.get(calendarKey(month)) || '{}');
}

// 一天内不同餐次可能做了同一道菜。取消勾选只撤回本次，展示和复点按菜去重。
export async function calendarChange(kv, item, date) {
  const month = date.slice(0, 7);
  const days = await readMonth(kv, month);
  const rows = days[date] || [];
  const index = rows.findIndex((row) => row.id === item.dishId && row.addedAt === item.addedAt);
  if (item.done) {
    const { dishId: id, name, image, cuisine, note, addedAt } = item;
    rows[index < 0 ? rows.length : index] = { id, name, image, cuisine, note, addedAt };
  } else if (index >= 0) {
    rows.splice(index, 1);
  }
  if (rows.length) days[date] = rows;
  else delete days[date];
  return { [calendarKey(month)]: JSON.stringify(days) };
}

export async function getCalendar(kv, month) {
  const days = await readMonth(kv, month);
  let customIds;
  for (const [date, rows] of Object.entries(days)) {
    const unique = new Map();
    for (const { addedAt, ...dish } of rows) {
      if (dish.id.startsWith('custom-')) {
        customIds ??= new Set((await getCustomDishes(kv)).map((d) => d.id));
        if (!customIds.has(dish.id)) {
          dish.unavailable = true;
          dish.image = '';
        }
      }
      unique.set(dish.id, dish);
    }
    days[date] = [...unique.values()];
  }
  return { month, days };
}

export async function dishesForRepeat(kv, date) {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date) {
    throw Object.assign(new Error('请选择有效的日期'), { status: 400 });
  }
  const { days } = await getCalendar(kv, date.slice(0, 7));
  const dishes = days[date]?.filter((dish) => !dish.unavailable);
  if (!dishes?.length) {
    throw Object.assign(new Error('当天没有可以再点的菜'), { status: 404 });
  }
  return dishes;
}
