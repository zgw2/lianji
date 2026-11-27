// 版本与数据结构定义 —— 迭代时必须改这里，迁移逻辑也放这里
export const APP_VERSION = '1.2.0';

/** IndexedDB 的版本号：加对象仓库/索引时才 +1 */
export const IDB_VER = 1;

/**
 * IndexedDB 升级（onupgradeneeded 里执行）。
 * key = 目标版本号；以后要加表/加索引，就把 IDB_VER 改成 2，并在这里加 2: (db, tx) => {...}
 */
export const IDB_MIGRATIONS = {
  // 2: (db, tx) => { db.createObjectStore('measurements', { keyPath: 'id' }); },
};

/** 数据（JSON 结构）版本：字段语义变化、需要批量改存量数据时才 +1 */
export const DATA_VERSION = 1;

/**
 * 数据迁移：从 key-1 版本迁到 key 版本。
 * 每个函数拿到整个 state，返回迁移后的 state。
 * 例：以后 workouts 里把 weight 改成 sets.kg，就在这里批量转换。
 */
export const DATA_MIGRATIONS = {
  // 2: (state) => { state.workouts.forEach(w => ...); return state; },
};
