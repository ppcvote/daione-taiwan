#!/usr/bin/env python3
"""Build optional tsunami-shelter and nuclear-route layers from official inputs.

Tsunami potential polygons are not written here. The NCDR 2025 shapefile is
licensed for application download and this build does not have that file.

Nuclear route text for Pingtung is transcribed from the county plan tables.
New Taipei and Keelung route tables were not quoted, because the extracted
table text mixed columns. Those counties still get the current official
assembly, protection-station, and shelter sheet, with military destinations
left out.
"""

from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "app" / "public" / "data"
PINGTUNG = Path(__file__).with_name("nuclear-routes-pingtung.json")

SHELTER_NOTE = "官方計畫所列收容處（軍事處所不列出）"
MILITARY = ("營區", "軍營", "指揮部", "軍事基地", "空軍基地", "海軍基地", "陸軍基地", "國防部", "國軍")
IGNORE = ("露營區", "左營區", "新營區", "柳營區", "下營區", "童軍營區", "童軍營")


def military(text: str) -> bool:
    cleaned = text or ""
    for phrase in IGNORE:
        cleaned = cleaned.replace(phrase, "")
    return any(term in cleaned for term in MILITARY)


def clean_place(text: str) -> str:
    return SHELTER_NOTE if military(text) else text


# Current NUSC summary sheets. Route paths are not included.
SHEETS = [
    {"county": "新北市", "town": "金山區", "village": "磺港里", "plant": "核能一廠、核能二廠", "assembly": "金山青年活動中心、磺港安檢所、舊漁會、磺港橋頭、承天宮", "protection": "翡翠灣俱樂部；核能二廠為石門洞停車場", "shelter": "板橋體育館、板橋國小", "source": "核能安全委員會公開的新北市疏散集結點、防護站、收容所簡表", "sourceUrl": "https://www.nusc.gov.tw/share/file/emergency/ukUjyh-6GYl3~Xh4GS0PJA__.pdf"},
    {"county": "新北市", "town": "金山區", "village": "萬壽里", "plant": "核能一廠、核能二廠", "assembly": "中角國小、萬壽市民活動中心", "protection": "翡翠灣俱樂部；核能二廠為石門洞停車場", "shelter": "板橋體育館、板橋國小", "source": "核能安全委員會公開的新北市疏散集結點、防護站、收容所簡表", "sourceUrl": "https://www.nusc.gov.tw/share/file/emergency/ukUjyh-6GYl3~Xh4GS0PJA__.pdf"},
    {"county": "新北市", "town": "金山區", "village": "清泉里", "plant": "核能一廠、核能二廠", "assembly": "清泉市民活動中心、鎮天宮、清福宮、清泉里福德宮", "protection": "翡翠灣俱樂部；核能二廠為石門洞停車場", "shelter": "板橋體育館、板橋國小", "source": "核能安全委員會公開的新北市疏散集結點、防護站、收容所簡表", "sourceUrl": "https://www.nusc.gov.tw/share/file/emergency/ukUjyh-6GYl3~Xh4GS0PJA__.pdf"},
    {"county": "新北市", "town": "金山區", "village": "兩湖里", "plant": "核能一廠、核能二廠", "assembly": "三和國小兩湖分校、葵扇湖13-3號、倒照湖25號", "protection": "翡翠灣俱樂部；核能二廠為石門洞停車場", "shelter": "板橋體育館、板橋國小", "source": "核能安全委員會公開的新北市疏散集結點、防護站、收容所簡表", "sourceUrl": "https://www.nusc.gov.tw/share/file/emergency/ukUjyh-6GYl3~Xh4GS0PJA__.pdf"},
    {"county": "新北市", "town": "金山區", "village": "永興里", "plant": "核能一廠、核能二廠", "assembly": "淡金公路與忠義路路口、濆水路與淡金公路路口、香菓園站牌處", "protection": "翡翠灣俱樂部；核能二廠為石門洞停車場", "shelter": "板樹體育館、樹林高中", "source": "核能安全委員會公開的新北市疏散集結點、防護站、收容所簡表", "sourceUrl": "https://www.nusc.gov.tw/share/file/emergency/ukUjyh-6GYl3~Xh4GS0PJA__.pdf"},
    {"county": "新北市", "town": "金山區", "village": "六股里", "plant": "核能一廠、核能二廠", "assembly": "六股里市民活動中心、下六股1鄰1號", "protection": "翡翠灣俱樂部；核能二廠為石門洞停車場", "shelter": "板樹體育館、樹林高中", "source": "核能安全委員會公開的新北市疏散集結點、防護站、收容所簡表", "sourceUrl": "https://www.nusc.gov.tw/share/file/emergency/ukUjyh-6GYl3~Xh4GS0PJA__.pdf"},
    {"county": "新北市", "town": "金山區", "village": "美田里", "plant": "核能一廠、核能二廠", "assembly": "金山國小、金山高中、金山青年活動中心", "protection": "翡翠灣俱樂部；核能二廠為石門洞停車場", "shelter": "板樹體育館、樹林高中", "source": "核能安全委員會公開的新北市疏散集結點、防護站、收容所簡表", "sourceUrl": "https://www.nusc.gov.tw/share/file/emergency/ukUjyh-6GYl3~Xh4GS0PJA__.pdf"},
    {"county": "新北市", "town": "金山區", "village": "五湖里", "plant": "核能一廠、核能二廠", "assembly": "環金路與公館崙路口、環金路23號、金山消防隊、伍母樊慈宮前廣場、環金路200號、金山郵局", "protection": "翡翠灣俱樂部；核能二廠為石門洞停車場", "shelter": "板樹體育館、樹林高中", "source": "核能安全委員會公開的新北市疏散集結點、防護站、收容所簡表", "sourceUrl": "https://www.nusc.gov.tw/share/file/emergency/ukUjyh-6GYl3~Xh4GS0PJA__.pdf"},
    {"county": "新北市", "town": "金山區", "village": "三界里", "plant": "核能一廠、核能二廠", "assembly": "六三市民活動中心、聖德宮、金寶山", "protection": "翡翠灣俱樂部；核能二廠為石門洞停車場", "shelter": "新莊體育館、頭前國中", "source": "核能安全委員會公開的新北市疏散集結點、防護站、收容所簡表", "sourceUrl": "https://www.nusc.gov.tw/share/file/emergency/ukUjyh-6GYl3~Xh4GS0PJA__.pdf"},
    {"county": "新北市", "town": "金山區", "village": "重和里", "plant": "核能一廠、核能二廠", "assembly": "三和國小、朝天宮、天籟溫泉會館", "protection": "翡翠灣俱樂部；核能二廠為石門洞停車場", "shelter": "新莊體育館", "source": "核能安全委員會公開的新北市疏散集結點、防護站、收容所簡表", "sourceUrl": "https://www.nusc.gov.tw/share/file/emergency/ukUjyh-6GYl3~Xh4GS0PJA__.pdf"},
    {"county": "新北市", "town": "金山區", "village": "西湖里", "plant": "核能一廠、核能二廠", "assembly": "朱銘美術館、金寶山、尖山子6號", "protection": "翡翠灣俱樂部；核能二廠為石門洞停車場", "shelter": "新莊體育館", "source": "核能安全委員會公開的新北市疏散集結點、防護站、收容所簡表", "sourceUrl": "https://www.nusc.gov.tw/share/file/emergency/ukUjyh-6GYl3~Xh4GS0PJA__.pdf"},
    {"county": "新北市", "town": "石門區", "village": "乾華里", "plant": "核能一廠", "assembly": "北21線阿里磅90號交叉路口、妙濟寺", "protection": "簡表未在這一列重複防護站", "shelter": "簡表未在這一列重複收容所", "source": "核能安全委員會公開的新北市疏散集結點、防護站、收容所簡表", "sourceUrl": "https://www.nusc.gov.tw/share/file/emergency/ukUjyh-6GYl3~Xh4GS0PJA__.pdf"},
    {"county": "新北市", "town": "石門區", "village": "草里里", "plant": "核能一廠、核能二廠", "assembly": "乾華派出所、石門阿里荖藝術園區", "protection": "簡表未在這一列重複防護站", "shelter": "簡表未在這一列重複收容所", "source": "核能安全委員會公開的新北市疏散集結點、防護站、收容所簡表", "sourceUrl": "https://www.nusc.gov.tw/share/file/emergency/ukUjyh-6GYl3~Xh4GS0PJA__.pdf"},
    {"county": "新北市", "town": "石門區", "village": "茂林里", "plant": "核能一廠", "assembly": "北21線茂林市民86之1號、茂林市民活動中心", "protection": "簡表未在這一列重複防護站", "shelter": "簡表未在這一列重複收容所", "source": "核能安全委員會公開的新北市疏散集結點、防護站、收容所簡表", "sourceUrl": "https://www.nusc.gov.tw/share/file/emergency/ukUjyh-6GYl3~Xh4GS0PJA__.pdf"},
    {"county": "新北市", "town": "石門區", "village": "老梅里", "plant": "核能一廠", "assembly": "老梅市民活動中心、潘氏宗祠", "protection": "淺水灣停車場", "shelter": "三重綜合體育館、三重商工", "source": "核能安全委員會公開的新北市疏散集結點、防護站、收容所簡表", "sourceUrl": "https://www.nusc.gov.tw/share/file/emergency/ukUjyh-6GYl3~Xh4GS0PJA__.pdf"},
    {"county": "新北市", "town": "石門區", "village": "尖鹿里", "plant": "核能一廠", "assembly": "石門區公所、濱海高爾夫球場停車場、聖安宮、茄苳腳福德宮", "protection": "淺水灣停車場", "shelter": "三重綜合體育館、三重商工", "source": "核能安全委員會公開的新北市疏散集結點、防護站、收容所簡表", "sourceUrl": "https://www.nusc.gov.tw/share/file/emergency/ukUjyh-6GYl3~Xh4GS0PJA__.pdf"},
    {"county": "新北市", "town": "石門區", "village": "山溪里", "plant": "核能一廠", "assembly": "山溪里活動中心、聖明宮、青山瀑布入口處", "protection": "淺水灣停車場", "shelter": "三重綜合體育館、三重商工", "source": "核能安全委員會公開的新北市疏散集結點、防護站、收容所簡表", "sourceUrl": "https://www.nusc.gov.tw/share/file/emergency/ukUjyh-6GYl3~Xh4GS0PJA__.pdf"},
    {"county": "新北市", "town": "石門區", "village": "德茂里", "plant": "核能一廠", "assembly": "觀航寺、八甲19號、北15與八甲路路口、頂新庄車站、白沙灣別墅", "protection": "淺水灣停車場", "shelter": "三重綜合體育館、三重商工", "source": "核能安全委員會公開的新北市疏散集結點、防護站、收容所簡表", "sourceUrl": "https://www.nusc.gov.tw/share/file/emergency/ukUjyh-6GYl3~Xh4GS0PJA__.pdf"},
    {"county": "新北市", "town": "石門區", "village": "富基里", "plant": "核能一廠", "assembly": "富基里活動中心、婚紗廣場、富福頂山寺", "protection": "淺水灣停車場", "shelter": "三重綜合體育館、三重商工", "source": "核能安全委員會公開的新北市疏散集結點、防護站、收容所簡表", "sourceUrl": "https://www.nusc.gov.tw/share/file/emergency/ukUjyh-6GYl3~Xh4GS0PJA__.pdf"},
    {"county": "新北市", "town": "石門區", "village": "石門里", "plant": "核能一廠", "assembly": "石門區體育館、內石門81-10號", "protection": "淺水灣停車場", "shelter": "三重綜合體育館、三重商工", "source": "核能安全委員會公開的新北市疏散集結點、防護站、收容所簡表", "sourceUrl": "https://www.nusc.gov.tw/share/file/emergency/ukUjyh-6GYl3~Xh4GS0PJA__.pdf"},
    {"county": "新北市", "town": "金山區", "village": "大同里", "plant": "核能二廠", "assembly": "金山分局、金山國小、中山堂", "protection": "石門洞停車場", "shelter": "新莊體育館、頭前國中", "source": "核能安全委員會公開的新北市疏散集結點、防護站、收容所簡表", "sourceUrl": "https://www.nusc.gov.tw/share/file/emergency/ukUjyh-6GYl3~Xh4GS0PJA__.pdf"},
    {"county": "新北市", "town": "金山區", "village": "和平里", "plant": "核能二廠", "assembly": "金山國小、中山堂", "protection": "石門洞停車場", "shelter": "新莊體育館、頭前國中", "source": "核能安全委員會公開的新北市疏散集結點、防護站、收容所簡表", "sourceUrl": "https://www.nusc.gov.tw/share/file/emergency/ukUjyh-6GYl3~Xh4GS0PJA__.pdf"},
    {"county": "新北市", "town": "金山區", "village": "豐漁里", "plant": "核能二廠", "assembly": "豐漁市民活動中心", "protection": "石門洞停車場", "shelter": "新莊體育館、頭前國中", "source": "核能安全委員會公開的新北市疏散集結點、防護站、收容所簡表", "sourceUrl": "https://www.nusc.gov.tw/share/file/emergency/ukUjyh-6GYl3~Xh4GS0PJA__.pdf"},
    {"county": "新北市", "town": "金山區", "village": "金美里", "plant": "核能二廠", "assembly": "金美國小、金山國小", "protection": "石門洞停車場", "shelter": "新莊體育館、頭前國中", "source": "核能安全委員會公開的新北市疏散集結點、防護站、收容所簡表", "sourceUrl": "https://www.nusc.gov.tw/share/file/emergency/ukUjyh-6GYl3~Xh4GS0PJA__.pdf"},
    {"county": "新北市", "town": "萬里區", "village": "磺潭里", "plant": "核能二廠", "assembly": "磺潭里老人活動中心、磺潭市民活動中心、金山財神廟", "protection": "石門洞停車場", "shelter": "新莊體育館、頭前國中", "source": "核能安全委員會公開的新北市疏散集結點、防護站、收容所簡表", "sourceUrl": "https://www.nusc.gov.tw/share/file/emergency/ukUjyh-6GYl3~Xh4GS0PJA__.pdf"},
    {"county": "新北市", "town": "萬里區", "village": "大鵬里", "plant": "核能二廠", "assembly": "停三停車場、韋馱寺、加投活動中心、頂寮市民活動中心", "protection": "石門洞停車場", "shelter": "新莊體育館、頭前國中", "source": "核能安全委員會公開的新北市疏散集結點、防護站、收容所簡表", "sourceUrl": "https://www.nusc.gov.tw/share/file/emergency/ukUjyh-6GYl3~Xh4GS0PJA__.pdf"},
    {"county": "新北市", "town": "萬里區", "village": "野柳里", "plant": "核能二廠", "assembly": "野柳里活動中心", "protection": "基隆市消防局防災演練廣場及其旁之基隆市立棒球場", "shelter": "三重綜合體育館、三重商工", "source": "核能安全委員會公開的新北市疏散集結點、防護站、收容所簡表", "sourceUrl": "https://www.nusc.gov.tw/share/file/emergency/ukUjyh-6GYl3~Xh4GS0PJA__.pdf"},
    {"county": "新北市", "town": "萬里區", "village": "萬里里", "plant": "核能二廠", "assembly": "萬里區公所、新北市立圖書館萬里分館、獅頭路土地公廟", "protection": "基隆市消防局防災演練廣場及其旁之基隆市立棒球場", "shelter": "三重綜合體育館、三重商工", "source": "核能安全委員會公開的新北市疏散集結點、防護站、收容所簡表", "sourceUrl": "https://www.nusc.gov.tw/share/file/emergency/ukUjyh-6GYl3~Xh4GS0PJA__.pdf"},
    {"county": "新北市", "town": "萬里區", "village": "北基里", "plant": "核能二廠", "assembly": "孝一街前廣場", "protection": "基隆市消防局防災演練廣場及其旁之基隆市立棒球場", "shelter": "三重綜合體育館、三重商工", "source": "核能安全委員會公開的新北市疏散集結點、防護站、收容所簡表", "sourceUrl": "https://www.nusc.gov.tw/share/file/emergency/ukUjyh-6GYl3~Xh4GS0PJA__.pdf"},
    {"county": "新北市", "town": "萬里區", "village": "龜吼里", "plant": "核能二廠", "assembly": "新北市立仁愛之家、龜吼里福德宮、翡翠灣俱樂部、龜吼里活動中心", "protection": "基隆市消防局防災演練廣場及其旁之基隆市立棒球場", "shelter": "泰山體育館、泰山高中、同榮國小", "source": "核能安全委員會公開的新北市疏散集結點、防護站、收容所簡表", "sourceUrl": "https://www.nusc.gov.tw/share/file/emergency/ukUjyh-6GYl3~Xh4GS0PJA__.pdf"},
    {"county": "新北市", "town": "萬里區", "village": "中幅里", "plant": "核能二廠", "assembly": "景美候車亭、中幅市民活動中心", "protection": "基隆市消防局防災演練廣場及其旁之基隆市立棒球場", "shelter": "泰山體育館、泰山高中、同榮國小", "source": "核能安全委員會公開的新北市疏散集結點、防護站、收容所簡表", "sourceUrl": "https://www.nusc.gov.tw/share/file/emergency/ukUjyh-6GYl3~Xh4GS0PJA__.pdf"},
    {"county": "新北市", "town": "萬里區", "village": "雙興里", "plant": "核能二廠", "assembly": "天祥寶塔禪寺、大坪國小", "protection": "基隆市消防局防災演練廣場及其旁之基隆市立棒球場", "shelter": SHELTER_NOTE, "source": "核能安全委員會公開的新北市疏散集結點、防護站、收容所簡表", "sourceUrl": "https://www.nusc.gov.tw/share/file/emergency/ukUjyh-6GYl3~Xh4GS0PJA__.pdf"},
    {"county": "新北市", "town": "萬里區", "village": "溪底里", "plant": "核能二廠", "assembly": "新興宮", "protection": "基隆市消防局防災演練廣場及其旁之基隆市立棒球場", "shelter": SHELTER_NOTE, "source": "核能安全委員會公開的新北市疏散集結點、防護站、收容所簡表", "sourceUrl": "https://www.nusc.gov.tw/share/file/emergency/ukUjyh-6GYl3~Xh4GS0PJA__.pdf"},
    {"county": "新北市", "town": "萬里區", "village": "崁腳里", "plant": "核能二廠", "assembly": "崁腳里活動中心", "protection": "基隆市消防局防災演練廣場及其旁之基隆市立棒球場", "shelter": SHELTER_NOTE, "source": "核能安全委員會公開的新北市疏散集結點、防護站、收容所簡表", "sourceUrl": "https://www.nusc.gov.tw/share/file/emergency/ukUjyh-6GYl3~Xh4GS0PJA__.pdf"},
    {"county": "基隆市", "town": "中山區", "village": "中和里", "plant": "核能二廠", "assembly": "代天宮、中和國小、麗景山莊", "protection": "基隆市消防局前廣場", "shelter": "南港展覽館", "source": "核能安全委員會公開的基隆市疏散集結點、防護站、收容所簡表，依據114年7月17日核定計畫", "sourceUrl": "https://www.nusc.gov.tw/share/file/emergency/DtlHp7RWYAeHxEdGkzbNFQ__.pdf"},
    {"county": "基隆市", "town": "中山區", "village": "和慶里", "plant": "核能二廠", "assembly": "代天宮、中和路168巷口、中和路168巷7弄17號", "protection": "基隆市消防局前廣場", "shelter": "南港展覽館", "source": "核能安全委員會公開的基隆市疏散集結點、防護站、收容所簡表，依據114年7月17日核定計畫", "sourceUrl": "https://www.nusc.gov.tw/share/file/emergency/DtlHp7RWYAeHxEdGkzbNFQ__.pdf"},
    {"county": "基隆市", "town": "中山區", "village": "德安里", "plant": "核能二廠", "assembly": "復興路283巷、經國學院", "protection": "基隆市消防局前廣場", "shelter": "南港展覽館", "source": "核能安全委員會公開的基隆市疏散集結點、防護站、收容所簡表，依據114年7月17日核定計畫", "sourceUrl": "https://www.nusc.gov.tw/share/file/emergency/DtlHp7RWYAeHxEdGkzbNFQ__.pdf"},
    {"county": "基隆市", "town": "中山區", "village": "協和里", "plant": "核能二廠", "assembly": "協和里民活動中心、公誠二村", "protection": "基隆市消防局前廣場", "shelter": "南港展覽館", "source": "核能安全委員會公開的基隆市疏散集結點、防護站、收容所簡表，依據114年7月17日核定計畫", "sourceUrl": "https://www.nusc.gov.tw/share/file/emergency/DtlHp7RWYAeHxEdGkzbNFQ__.pdf"},
    {"county": "基隆市", "town": "中山區", "village": "文化里", "plant": "核能二廠", "assembly": "中山高中、中山區公所", "protection": "基隆市消防局前廣場", "shelter": "南港展覽館", "source": "核能安全委員會公開的基隆市疏散集結點、防護站、收容所簡表，依據114年7月17日核定計畫", "sourceUrl": "https://www.nusc.gov.tw/share/file/emergency/DtlHp7RWYAeHxEdGkzbNFQ__.pdf"},
    {"county": "基隆市", "town": "安樂區", "village": "新崙里", "plant": "核能二廠", "assembly": "情人湖路口、大武崙、台北大鎮", "protection": "基隆市消防局前廣場", "shelter": "台北世貿一館", "source": "核能安全委員會公開的基隆市疏散集結點、防護站、收容所簡表，依據114年7月17日核定計畫", "sourceUrl": "https://www.nusc.gov.tw/share/file/emergency/DtlHp7RWYAeHxEdGkzbNFQ__.pdf"},
    {"county": "基隆市", "town": "安樂區", "village": "武崙里", "plant": "核能二廠", "assembly": "武崙國小、武嶺街、武崙國中", "protection": "基隆市消防局前廣場", "shelter": "台北世貿一館", "source": "核能安全委員會公開的基隆市疏散集結點、防護站、收容所簡表，依據114年7月17日核定計畫", "sourceUrl": "https://www.nusc.gov.tw/share/file/emergency/DtlHp7RWYAeHxEdGkzbNFQ__.pdf"},
    {"county": "基隆市", "town": "安樂區", "village": "中崙里", "plant": "核能二廠", "assembly": "大武崙、大武崙工業區", "protection": "基隆市消防局前廣場", "shelter": "台北世貿一館", "source": "核能安全委員會公開的基隆市疏散集結點、防護站、收容所簡表，依據114年7月17日核定計畫", "sourceUrl": "https://www.nusc.gov.tw/share/file/emergency/DtlHp7RWYAeHxEdGkzbNFQ__.pdf"},
    {"county": "基隆市", "town": "安樂區", "village": "內寮里", "plant": "核能二廠", "assembly": "武聖街口、麗景天下、隆聖國小", "protection": "基隆市消防局前廣場", "shelter": "基隆市海洋科學博物館", "source": "核能安全委員會公開的基隆市疏散集結點、防護站、收容所簡表，依據114年7月17日核定計畫", "sourceUrl": "https://www.nusc.gov.tw/share/file/emergency/DtlHp7RWYAeHxEdGkzbNFQ__.pdf"},
    {"county": "基隆市", "town": "七堵區", "village": "瑪東里", "plant": "核能二廠", "assembly": "瑪東里民活動中心、大同街60號、大同街47號、青嵐橋", "protection": "基隆市消防局前廣場", "shelter": SHELTER_NOTE, "source": "核能安全委員會公開的基隆市疏散集結點、防護站、收容所簡表，依據114年7月17日核定計畫", "sourceUrl": "https://www.nusc.gov.tw/share/file/emergency/DtlHp7RWYAeHxEdGkzbNFQ__.pdf"},
    {"county": "基隆市", "town": "七堵區", "village": "瑪西里", "plant": "核能二廠", "assembly": "瑪西里民活動中心", "protection": "基隆市消防局前廣場", "shelter": SHELTER_NOTE, "source": "核能安全委員會公開的基隆市疏散集結點、防護站、收容所簡表，依據114年7月17日核定計畫", "sourceUrl": "https://www.nusc.gov.tw/share/file/emergency/DtlHp7RWYAeHxEdGkzbNFQ__.pdf"},
    {"county": "基隆市", "town": "七堵區", "village": "友二里", "plant": "核能二廠", "assembly": "友二里民活動中心、復興國小", "protection": "基隆市消防局前廣場", "shelter": SHELTER_NOTE, "source": "核能安全委員會公開的基隆市疏散集結點、防護站、收容所簡表，依據114年7月17日核定計畫", "sourceUrl": "https://www.nusc.gov.tw/share/file/emergency/DtlHp7RWYAeHxEdGkzbNFQ__.pdf"},
]


def write_json(path: Path, payload) -> None:
    path.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")


def build_tsunami_shelters() -> dict:
    shelters = json.loads((DATA / "shelters.json").read_text(encoding="utf-8"))
    records = []
    for rec in shelters.get("records") or []:
        hazards = str(rec.get("hz") or rec.get("hazards") or "")
        if "海嘯" not in hazards:
            continue
        if military(str(rec.get("n") or rec.get("name") or "")) or military(str(rec.get("a") or rec.get("address") or "")):
            continue
        records.append(rec)
    payload = {
        "count": len(records),
        "note": "這些點來自消防署避難收容處所點位檔，適用災害類別含海嘯。這不是海嘯潛勢區，也不是避難路線。",
        "source": "內政部消防署避難收容處所點位檔",
        "datasetId": "73242",
        "records": records,
    }
    write_json(DATA / "tsunami-shelters.json", payload)
    return payload


def build_nuclear_routes() -> dict:
    pingtung = json.loads(PINGTUNG.read_text(encoding="utf-8"))
    records = []
    for rec in pingtung["records"]:
        records.append({
            **rec,
            "routeAvailable": True,
            "source": pingtung["source"],
            "sourceUrl": pingtung["sourceUrl"],
        })
    for rec in SHEETS:
        records.append({
            **rec,
            "shelter": clean_place(rec["shelter"]),
            "route": "",
            "routeAvailable": False,
            "routeGap": "這一里的官方計畫有疏散路線表，但這次抽出的表格文字欄位混在一起，所以 App 不引用那段路線文字。請看官方計畫原文。",
        })
    payload = {
        "count": len(records),
        "note": "核安疏散資料是官方文字。沒有官方路線圖資，所以地圖不畫路線。軍事處所不列出。",
        "records": records,
    }
    blob = json.dumps(payload, ensure_ascii=False)
    if military(blob):
        raise SystemExit("nuclear route file still contains a military term")
    write_json(DATA / "nuclear-routes.json", payload)
    return payload


def build_evac_layers() -> dict:
    tsunami = build_tsunami_shelters()
    nuclear = build_nuclear_routes()
    return {"tsunamiShelters": tsunami["count"], "nuclearRoutes": nuclear["count"]}


if __name__ == "__main__":
    print(json.dumps(build_evac_layers(), ensure_ascii=False))
