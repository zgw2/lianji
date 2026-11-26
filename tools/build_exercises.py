#!/usr/bin/env python3
"""把公开的训记动作名表 (movements.json, 1213 条) 归类成可用的动作库。

输出 data/exercises.json:
  { id, name, body, sub, equip, type, muscles[], custom:false }

规则：先按关键词判定「记录类型 / 器械 / 部位 / 目标肌群」，
无法判定的落到「其他」，用户可在 App 内改分类或自建动作。
"""
import json, re, sys, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(os.path.dirname(ROOT), "xunji_ref", "movements.json")
OUT = os.path.join(ROOT, "data", "exercises.json")

raw = json.load(open(SRC, encoding="utf-8"))["names"]

# ---------- 过滤：只保留力量 / 自重 ----------
DROP_PAT = re.compile(r"(tabata|Tabata|TABATA|有氧|瑜伽|跑步|骑行|单车|跳绳|椭圆机|划船机|-跑$|爬楼|跳$)")
# 明确的有氧/计时类直接剔除（保留深蹲跳、箭步跳等力量爆发动作）
DROP_EXACT_LIKE = ("动感单车", "椭圆机", "划船机", "原地跑", "爬楼梯", "滑雪", "战绳")

def keep(name: str) -> bool:
    if any(k in name for k in DROP_EXACT_LIKE):
        return False
    if DROP_PAT.search(name):
        return False
    return True

# ---------- 器械 ----------
EQUIP_RULES = [
    ("史密斯", ["史密斯"]),
    ("悍马机", ["悍马"]),
    ("杠铃", ["杠铃", "T杆", "T杠", "力量举", "地雷杆"]),
    ("哑铃", ["哑铃", "壶铃"]),
    ("绳索", ["绳索", "龙门", "拉力器", "滑轮"]),
    ("弹力带", ["弹力", "悬带", "TRX", "药球", "壶铃甩"]),
    ("器械", ["器械", "分动式", "挂片器", "坐姿夹胸", "大腿", "夹胸", "蝴蝶", "罗马椅", "山羊椅", "史密斯"]),
    ("自重", ["俯卧撑", "引体", "双杠", "平板支撑", "卷腹", "仰卧起坐", "徒手", "自重", "倒立", "吊环", "单杠", "悬垂", "靠墙"]),
]

def detect_equip(name: str) -> str:
    for equip, kws in EQUIP_RULES:
        if any(k in name for k in kws):
            return equip
    return "其他"

# ---------- 部位 + 肌群 ----------
# (部位, 肌群) —— 肌群用 react-body-highlighter 的 id
CHEST = ("胸", ["chest", "triceps", "front-deltoids"])
BACK = ("背", ["upper-back", "lower-back", "biceps"])
LAT = ("背", ["upper-back", "biceps"])
SHOULDER = ("肩", ["front-deltoids", "back-deltoids", "trapezius"])
LEG = ("腿", ["quadriceps", "gluteal", "hamstring"])
GLUTE = ("臀", ["gluteal", "hamstring"])
BICEP = ("手臂", ["biceps", "forearm"])
TRICEP = ("手臂", ["triceps", "front-deltoids"])
FOREARM = ("手臂", ["forearm"])
CALF = ("小腿", ["calves"])
ABS = ("腹部", ["abs", "obliques"])
OBLIQUE = ("腹部", ["obliques", "abs"])
TRAP = ("斜方肌", ["trapezius", "upper-back"])
STRETCH = ("拉伸", ["neck"])

BODY_RULES = [
    # 更具体的放前面 —— 命中第一个即返回
    (("耸肩", "斜方", "头后仰", "下巴", "颈部", "头颈"), ("斜方肌", ["trapezius", "neck"])),
    (("提踵", "踮脚", "踝关节"), CALF),
    (("弯举", "弯腕", "腕弯", "锤式弯", "手腕", "前臂"), BICEP),
    (("下压", "臂屈伸", "伸展", "碎颅者", "三头", "肘关节", "肘绕"), TRICEP),
    (("卷腹", "举腿", "平板支撑", "仰卧起坐", "俄罗斯转体", "两头起", "死虫", "超人", "鸟狗", "鸟犬",
      "摸脚踝", "触脚跟", "登山者", "仰卧起", "腹", "侧支撑", "撑", "V 字", "V字"), ABS),
    (("转体", "侧屈", "扭转", "侧身", "转腰"), OBLIQUE),
    (("臀推", "臀桥", "髋外展", "髋内收", "后踢", "踢", "驴踢", "蚌", "螃式", "外展", "髋部", "臀"), GLUTE),
    (("深蹲", "蹲", "腿举", "腿屈伸", "腿弯举", "箭步", "弓步", "分腿", "硬拉", "哈克", "腿",
      "上凳", "登阶", "倒蹬", "挺举", "抓举", "高翻", "翻举", "农夫行走", "保加利亚"), LEG),
    (("推举", "侧平举", "前平举", "面拉", "反向飞鸟", "阿诺德", "肩", "Y字", "Y 字", "T字", "W字",
      "外旋", "侧拉", "提拉", "上举", "画圈", "甩", "扩胸"), SHOULDER),
    (("卧推", "飞鸟", "夹胸", "推胸", "俯卧撑", "胸", "上拉", "下夹"), CHEST),
    (("推", "火箭", "上推", "前推"), SHOULDER),
    (("跳跃", "上步", "滑地", "起身", "提膝", "土耳其"), LEG),
    (("划船", "下拉", "引体", "直臂", "鹦鹉螺", "大剪刀", "背屈伸", "高位", "挺身", "早安", "背",
      "山羊", "过头拉", "悬垂"), BACK),
    (("拉伸", "伸展", "松解", "猫式", "放松", "环绕", "下犬式", "天鹅式", "蝴蝶式", "体前屈", "触趾",
      "泡沫轴", "筋膜球", "9090", "静态", "动态", "盆骨", "跪姿侧跨越", "开合"), STRETCH),
]

def detect_body(name: str):
    for kws, payload in BODY_RULES:
        if any(k in name for k in kws):
            return payload
    return ("其他", [])

def detect_type(name: str) -> str:
    """weight = 重量×次数；bodyweight = 自重次数"""
    if any(k in name for k in ("俯卧撑", "引体", "双杠", "平板支撑", "卷腹", "仰卧起坐", "徒手", "自重", "倒立", "悬垂", "超人")):
        return "bodyweight"
    return "weight"

out, seen = [], set()
for i, name in enumerate(raw):
    if not keep(name) or name in seen:
        continue
    seen.add(name)
    body, muscles = detect_body(name)
    out.append({
        "id": "m%04d" % i,
        "name": name,
        "body": body,
        "equip": detect_equip(name),
        "type": detect_type(name),
        "muscles": muscles,
    })

os.makedirs(os.path.dirname(OUT), exist_ok=True)
json.dump(out, open(OUT, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))

# 统计
from collections import Counter
print("保留", len(out), "条 / 原始", len(raw))
print("部位:", dict(Counter(x["body"] for x in out).most_common()))
print("器械:", dict(Counter(x["equip"] for x in out).most_common()))
print("类型:", dict(Counter(x["type"] for x in out).most_common()))
print("其他部位示例:", [x["name"] for x in out if x["body"] == "其他"][:20])
