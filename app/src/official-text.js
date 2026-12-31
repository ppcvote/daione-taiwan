/** Official translations only. Each entry is quoted from a government publication.
 * UI strings live in i18n and are marked unreviewed. These quotes are not UI translations.
 */
import { ALERT_CARDS, QUICK_CARDS } from "./cards.js";
import { GUIDES } from "./guides.js";

const HANDBOOK_EN = {
  source: "All-Out Defense Contingency Handbook",
  url: "https://aode.mnd.gov.tw/DownloadHandler.ashx?unitId=418&contentId=1801&uploadId=11985",
  date: "2023-11-20",
  language: "en",
};
const SAFETY_EN = {
  source: "In Case of Crisis: Taiwan’s National Public Safety Guide",
  url: "https://prepare.mnd.gov.tw/assets/pdf/manual.en.pdf",
  date: "2025-11-19",
  language: "en",
};
const SAFETY_TH = {
  source: "คู่มือความปลอดภัยสำหรับประชาชนกรณีเกิดเหตุวิกฤต",
  url: "https://prepare.mnd.gov.tw/assets/pdf/manual.th.pdf",
  date: "2026-03-26",
  language: "th",
};
const CBS_EN = {
  source: "Public Warning Cell Broadcast Service",
  url: "https://cbs.tw/",
  date: "2026",
  language: "en",
};

function row(base, page, text) {
  return { ...base, page, text };
}

const EN = {
  "card-outage#0": row(HANDBOOK_EN, "31", "Use a flashlight and avoid lighting candles."),
  "card-outage#1": row(HANDBOOK_EN, "30", "The public is advised to purify their water reserves by using water filters, reverse osmosis or distillation and then boil it before drinking. Turn off the pump when you are sure the water supply has stopped. In times of war, water rationing by area will be activated. Local water supply authorities will use promotional vehicles and public address systems to announce the location of the water supply stations and water supply hours. The public can also contact the Village Offices for information on water collection."),
  "card-outage#2": row(HANDBOOK_EN, "31", "Unplug electrical appliances to avoid damage to them when power is back on."),
  "card-outage#3": row(HANDBOOK_EN, "31", "Keep the refrigerator off and minimize the number of times you open it."),
  "card-outage#4": row(HANDBOOK_EN, "31", "Turn off the main power switch before leaving your home."),
  "card-outage#5": row(HANDBOOK_EN, "31", "Listen to a battery-powered radio for information about the disaster and emergency power repairs."),
  "card-outage#6": row(HANDBOOK_EN, "31", "Check if all electrical appliances are working properly. Check the refrigerator for spoiled food or medicine."),
  "outage#0": row(HANDBOOK_EN, "30", "The public is advised to purify their water reserves by using water filters, reverse osmosis or distillation and then boil it before drinking. Turn off the pump when you are sure the water supply has stopped. In times of war, water rationing by area will be activated. Local water supply authorities will use promotional vehicles and public address systems to announce the location of the water supply stations and water supply hours. The public can also contact the Village Offices for information on water collection."),
  "outage#1": row(HANDBOOK_EN, "31", "Use a flashlight and avoid lighting candles. Unplug electrical appliances to avoid damage to them when power is back on. Keep the refrigerator off and minimize the number of times you open it. Turn off the main power switch before leaving your home. Listen to a battery-powered radio for information about the disaster and emergency power repairs."),
  "outage#2": row(HANDBOOK_EN, "31", "Check if all electrical appliances are working properly. Check the refrigerator for spoiled food or medicine."),
  "card-comms#0": row(HANDBOOK_EN, "35", "If your cell phone is able to receive a signal from a nearby base of any mobile communication service provider, you can call 112 for help."),
  "card-comms#1": row(HANDBOOK_EN, "35", "In wartime, when radio and television systems are damaged and television programs cannot be received, the public is advised to use radios to listen to information on national defense matters."),
  "card-comms#2": row(SAFETY_EN, "20", "If the internet or communications are down, you can get information on the radio. If during a crisis the radio broadcast system is destroyed or unavailable, go to a nearby police station or village/neighborhood office for accurate information."),
  "card-comms#3": row(HANDBOOK_EN, "17", "Voice of Han Broadcasting Network FM frequency: Northern Region 106.5, Central Region 104.5, Southern Region 101.3, Kao-Ping Region 107.3, Yilan Region 106.5, Hualien Region 104.5, Taitung Region 105.3, Guanshan Region 105.3, Kinmen Region 107.3."),
  "comms#0": row(HANDBOOK_EN, "35", "If your cell phone is able to receive a signal from a nearby base of any mobile communication service provider, you can call 112 for help."),
  "comms#1": row(HANDBOOK_EN, "17", "Voice of Han Broadcasting Network FM frequency: Northern Region 106.5, Kao-Ping Region 107.3, Taitung Region 105.3, Central Region 104.5, Yilan Region 106.5, Guanshan Region 105.3, Southern Region 101.3, Hualien Region 104.5, Kinmen Region 107.3."),
  "comms#2": row(HANDBOOK_EN, "17", "Police Broadcasting Service FM National Traffic Network of Public Security: Taipei, Taoyuan, Chiayi, Yunlin, Tainan, Kaohsiung, Yilan FM104.9. Hsinchu, Miaoli, Taichung, Changhua, Nantou FM105.1. Hualien, Taitung FM101.3."),
  "card-radio#0": row(HANDBOOK_EN, "31", "Listen to a battery-powered radio for information about the disaster and emergency power repairs."),
  "card-radio#1": row(HANDBOOK_EN, "35", "In wartime, when radio and television systems are damaged and television programs cannot be received, the public is advised to use radios to listen to information on national defense matters."),
  "card-radio#2": row(SAFETY_EN, "20", "If the internet or communications are down, you can get information on the radio. If during a crisis the radio broadcast system is destroyed or unavailable, go to a nearby police station or village/neighborhood office for accurate information."),
  "card-radio#3": row(HANDBOOK_EN, "8", "Radio (with batteries)"),
  "radio#0": row(HANDBOOK_EN, "31", "Listen to a battery-powered radio for information about the disaster and emergency power repairs."),
  "radio#1": row(HANDBOOK_EN, "35", "In wartime, when radio and television systems are damaged and television programs cannot be received, the public is advised to use radios to listen to information on national defense matters."),
  "radio#2": row(SAFETY_EN, "20", "If the internet or communications are down, you can get information on the radio. If during a crisis the radio broadcast system is destroyed or unavailable, go to a nearby police station or village/neighborhood office for accurate information."),
  "radio#6": row(HANDBOOK_EN, "17", "FM frequency: Northern Region 106.5, Kao-Ping Region 107.3, Taitung Region 105.3, Central Region 104.5, Yilan Region 106.5, Guanshan Region 105.3, Southern Region 101.3, Hualien Region 104.5, Kinmen Region 107.3. AM frequency: Taipei 684/1116, Taoyuan 693/936, Taichung 1287, Yunlin 1377, Tainan 693, Kao-Ping 1332/1251, Yilan 1116, Hualien 1359/792, Penghu 1269/846."),
  "radio#9": row(HANDBOOK_EN, "17", "FM National Traffic Network of Public Security: Taipei, Taoyuan, Chiayi, Yunlin, Tainan, Kaohsiung, Yilan FM104.9. Hsinchu, Miaoli, Taichung, Changhua, Nantou FM105.1. Hualien, Taitung FM101.3. Wuhe Area: FM 106.5. FM Regional Traffic Network of Public Security: Taipei Station, Hualien Station, and Taitung Station: FM 94.3. Taichung Station: FM 94.5. Kaohsiung Station: FM 93.1. Yilan Station: FM 101.3. AM Regional Traffic Network of Public Security: Hsinchu Station: AM 1512. Tainan Station: AM 1314."),
  "card-airraid#0": row(HANDBOOK_EN, "28", "When the air raid siren sounds or when you receive the national-level alert text for air raid, you should take the following actions immediately:"),
  "card-airraid#1": row(HANDBOOK_EN, "28", "Individuals indoors should immediately go to the shelter or basement of the premises (e.g., office building, home) and take shelter there. If there is no basement nearby, find a sturdy room with few windows in the building and take protective posture for air raid to protect yourself from the danger of war, and turn off the gas and power."),
  "card-airraid#2": row(HANDBOOK_EN, "28", "Pedestrians, vehicle drivers and passengers on the street can look for places with ‘Air Defense Shelter’ signs and use the Police Services App on their cell phones to navigate, or follow the directions of military, police and civil defense personnel to evacuate."),
  "card-airraid#3": row(HANDBOOK_EN, "29", "Protective posture for air raid: Kneel with your back to the window to avoid injury from debris, slightly arch your body with your chest about 15 centimeters off the ground, cover your eyes and ears with your hands, and open your mouth slightly to avoid injury from shock waves."),
  "card-airraid#4": row(HANDBOOK_EN, "12", "Some of these shelters are privately owned, but they are open to the public for sheltering in the event of an air raid alert or an evacuation order."),
  "airraid#0": row(HANDBOOK_EN, "28", "Individuals indoors should immediately go to the shelter or basement of the premises (e.g., office building, home) and take shelter there. If there is no basement nearby, find a sturdy room with few windows in the building and take protective posture for air raid to protect yourself from the danger of war, and turn off the gas and power."),
  "airraid#1": row(HANDBOOK_EN, "28", "Pedestrians, vehicle drivers and passengers on the street can look for places with ‘Air Defense Shelter’ signs and use the Police Services App on their cell phones to navigate, or follow the directions of military, police and civil defense personnel to evacuate. Vehicles traveling on elevated roads or highways should exit the intersection as quickly as possible to a level road and take shelter in the same manner as pedestrians. If you are in an open area, you can take shelter in the surrounding terrain, culverts, underpasses, and under bridge piers that have a shelter function."),
  "airraid#2": row(HANDBOOK_EN, "29", "Protective posture for air raid: Kneel with your back to the window to avoid injury from debris, slightly arch your body with your chest about 15 centimeters off the ground, cover your eyes and ears with your hands, and open your mouth slightly to avoid injury from shock waves."),
  "airraid#3": row(HANDBOOK_EN, "12", "Some of these shelters are privately owned, but they are open to the public for sheltering in the event of an air raid alert or an evacuation order."),
  "disclaimer#1": row(HANDBOOK_EN, "28", "When the air raid siren sounds or when you receive the national-level alert text for air raid, you should take the following actions immediately:"),
  "kit#0": row(HANDBOOK_EN, "8", "In the event of war, the emergency kit helps maintain basic survival needs by providing essential items that can be immediately carried for temporary evacuation (e.g., to an air raid shelters). The contents of the kit should be prepared in advance and adapted to the needs of the individual."),
  "kit#1": row(HANDBOOK_EN, "9", "If you temporarily take shelter at home, you may experience a water or power outage, or food shortages. Therefore, it is suggested to refer to the emergency kit and prepare the following items: More than 3 days of food and water. Small hand-cranked generator, backup power supply, or solar charging panel. First aid kit (including common medications)."),
  "kit#2": row(HANDBOOK_EN, "9", "The backpack should be marked with the renewal date and inspected every six months to ensure that no items are damaged, missing or expired."),
  "alerts#0": row(HANDBOOK_EN, "11", "Emergency Alert: 1 long 2 shorts. Long tones last 15 seconds, and short tones last 5 seconds, with a 5-second interval in between and 3 repeats, totaling 115 seconds."),
  "alerts#1": row(HANDBOOK_EN, "11", "White Alert: A 90-second long-tone. The hearing-impaired can receive state-level alert text messages on their cell phones, or receive national-level alert text for air raid through television runners and sign language announcements."),
  "alerts#2": row(SAFETY_EN, "08", "The siren goes in a pattern of a 5-second sound, a 5-second pause, and then another 5-second sound, followed immediately by a voice broadcast saying in Mandarin, “Hǎixiào jǐngbào, hǎixiào jǐngbào, qǐng suǒyǒu mínzhòng xùnsù wǎng gāo chù shūsàn” (Translation: “Tsunami warning! Tsunami warning! All people,please evacuate to higher ground immediately”), repeated twice. (The siren may also sound with no voice broadcast.) Evacuate by moving inland to higher ground away from the coast until you reach a recommended height of a building’s third story or above. A continuous 90-second sound indicates the tsunami warning has been lifted."),
  "alerts#3": row(SAFETY_EN, "08", "The government may issue alert messages situations such as a severe thunderstorm, landslide, overflow/ breach of a barrier lake, or reservoir discharge. If you receive a message, stay calm and follow its instructions to keep yourself safe."),
  "info#0": row(HANDBOOK_EN, "18", "First of all, we must emphasize that the public must not believe any false rumors about the defeat of our country or the surrender of our government in the war."),
  "info#1": row(HANDBOOK_EN, "18", "Follow the principle of “3 don'ts and 1 must” in preventing dis/misinformation: “Don't make”: Don't make up dis/misinformation. “Don't believe easily”: Don't believe unverified information. “Don't forward”: Don't forward unverified suspicious articles, messages or photos. “Must verify”: Verify suspicious messages you receive to avoid being misled."),
  "info#2": row(SAFETY_EN, "20", "If the internet or communications are down, you can get information on the radio. If during a crisis the radio broadcast system is destroyed or unavailable, go to a nearby police station or village/neighborhood office for accurate information."),
  "card-quake#0": row(SAFETY_EN, "16", "Drop: Drop to the floor and take cover under a desk or in a corner. Cover: Protect your head and neck. Hold On: Hold tight to the legs of a desk."),
  "card-quake#1": row(SAFETY_EN, "16", "Stay away from areas where glass or signs may fall. Stay away from dangerous areas, e.g., near power poles or under overpasses. Use a bag or hat to protect your head and neck. Avoid hillsides and cliffs, as there may be falling rocks or landslides. Do not move until the quakes stop, and remain alert."),
  "card-quake#4": row(HANDBOOK_EN, "36", "Make an emergency call and wait for help in a safe place nearby. Sent to the emergency responsibility hospital or first aid station nearby for further treatment."),
  "card-typhoon#0": row(SAFETY_EN, "16", "Always be prepared in case of a typhoon. Always pay attention to weather conditions. Close your windows and secure loose items. Clear out drainage ditches and gutters. Stock up on food and supplies needed for lighting. Avoid going out."),
  "card-supply#0": row(HANDBOOK_EN, "24", "The enemy launches blockade in Taiwan Strait, thereby interfering with the import and export of economic raw materials and livelihood supplies."),
  "card-supply#1": row(HANDBOOK_EN, "9", "If you temporarily take shelter at home, you may experience a water or power outage, or food shortages. Therefore, it is suggested to refer to the emergency kit and prepare the following items: More than 3 days of food and water."),
  "card-supply#2": row(HANDBOOK_EN, "33", "The government will designate daily necessities or ready-to-eat foods for allocation items that are essential for basic sustenance and can be stored at room temperature. The public may purchase these items at the allocation stations in the manner and in the quantities specified, upon presentation of a personal identification document (regardless of nationality)."),
  "card-supply#3": row(HANDBOOK_EN, "33", "Chargeable allocation items: rice, edible oil, edible salt, liquefied petroleum gas and other daily necessities. Existing allocation points are those designated by municipalities and county (city) governments within their direct jurisdiction."),
  "card-rumor#0": row(HANDBOOK_EN, "18", "First of all, we must emphasize that the public must not believe any false rumors about the defeat of our country or the surrender of our government in the war."),
  "card-rumor#1": row(HANDBOOK_EN, "18", "Follow the principle of “3 don'ts and 1 must” in preventing dis/misinformation: “Don't make”: Don't make up dis/misinformation. “Don't believe easily”: Don't believe unverified information. “Don't forward”: Don't forward unverified suspicious articles, messages or photos. “Must verify”: Verify suspicious messages you receive to avoid being misled."),
  "card-rumor#2": row(HANDBOOK_EN, "19", "Accuracy - Look at the headline. Timeliness - Check the date. Objectivity - Check the material. Authority - Verify the source."),
  "card-nuclear#0": row(HANDBOOK_EN, "40", "As soon as you hear the alarm, go inside, close doors and windows, and set your air conditioner to indoor recirculation mode."),
  "card-nuclear#1": row(HANDBOOK_EN, "40", "Turn on your television, radio, cell phone, etc., and pay attention to news bulletins and government announcements to learn about the current status of the disaster."),
  "card-nuclear#2": row(HANDBOOK_EN, "41", "The government will announce in due course the measures to be taken by the public, such as evacuation and taking iodine tablets. Iodine tablets are medicines and should not be taken unless advised to do so."),
  "card-nuclear#3": row(HANDBOOK_EN, "41", "Immediately get inside (underground or concrete buildings are appropriate) and close doors and windows."),
  "firstaid#0": row(HANDBOOK_EN, "36", "Make an emergency call and wait for help in a safe place nearby. Sent to the emergency responsibility hospital or first aid station nearby for further treatment."),
  "firstaid#1": row(HANDBOOK_EN, "36", "Covering the wound with gauze and applying direct pressure is the quickest, most effective and simple way to stop bleeding. Elevating the injured limb above the heart can control bleeding in combination with applying direct pressure."),
  "firstaid#3": row(HANDBOOK_EN, "36", "Rinse - Rinse with clean water for 20 minutes. Off - Take the clothes off carefully. Dip - Dip the injured skin under the cold water. Cover - Cover the injured skin with clean cotton cloth. Send - Send to the nearby hospital for further treatment."),
  "phones#0": row(HANDBOOK_EN, "44", "110 Emergency Police Hotline. 112 Emergency Police Hotline. 119 Emergency Rescue Hotline. 1999 County and City Public Service Hotline."),
  "family#0": row(HANDBOOK_EN, "10", "If war breaks out, you may not be able to contact your family immediately due to communication disruptions, and you may fear for their safety. It is recommended to prearrange emergency meeting points with your family. Determine an emergency meeting point with your family in case of a disaster or war, for example: the nearby air raid shelter, hospital, school, park, etc."),
  "compound#0": row(HANDBOOK_EN, "43", "In the events of war-related fires, explosions, building collapse, or other disasters, people should leave the scenes as soon as possible, get to a relatively safe place to settle down, and then try to use all possible means to call for help from the police or fire department."),
  "alert-signals#0": row(HANDBOOK_EN, "28", "When the air raid siren sounds or when you receive the national-level alert text for air raid, you should take the following actions immediately:"),
  "alert-signals#1": row(SAFETY_EN, "07", "The siren goes in a pattern of 1 long sound and 2 short sounds. The long sound lasts 15 seconds and the short sound lasts 5 seconds. This cycle will repeat three times, with a 5-second interval between each cycle, for a total of 115 seconds."),
  "alert-signals#2": row(HANDBOOK_EN, "11", "Emergency Alert: 1 long 2 shorts. Long tones last 15 seconds, and short tones last 5 seconds, with a 5-second interval in between and 3 repeats, totaling 115 seconds."),
  "alert-signals#4": row(HANDBOOK_EN, "11", "White Alert: A 90-second long-tone. The hearing-impaired can receive state-level alert text messages on their cell phones, or receive national-level alert text for air raid through television runners and sign language announcements."),
  "alert-signals#5": row(SAFETY_EN, "07", "A continuous 90-second sound indicates the all-clear."),
  "alert-cbs#1": row(CBS_EN, "首頁", "Presidential Alert. Applicable to wide-ranged disasters and the ones that the public may be immediately harmed."),
  "alert-cbs#4": row(CBS_EN, "首頁", "Deliver early warning messages through independent channels not affected by network congestion."),
};

const TH = {
  "card-quake#0": row(SAFETY_TH, "10，原手冊頁 ๑๖）", "กรณีอยู่ในอาคาร - หมอบ: หมอบลงกับพื้นและหาที่กำบังใต้โต๊ะหรือในมุมห้อง - ปิดป้อง: ป้องกันศีรษะและลำคอ - จับ: จับขาโต๊ะให้แน่น"),
  "card-quake#1": row(SAFETY_TH, "10，原手冊頁 ๑๖）", "กรณีอยู่กลางแจ้ง - อยู่ห่างจากบริเวณที่อาจมีเศษแก้วหรือป้ายร่วงหล่น - อยู่ห่างจากพื้นที่อันตราย อาทิ บริเวณใกล้เสาไฟฟ้าหรือใต้สะพานลอย - ใช้ถุงหรือหมวกคลุมปกป้องศีรษะและลำคอ - หลีกเลี่ยงเนินเขาและหน้าผา (อาจมีหินหรือดินถล่ม) - อย่าเคลื่อนไหวจนกว่าแผ่นดินไหวจะหยุด และปฏิบัติตนด้วยความระมัดระวังอยู่เสมอ"),
  "card-typhoon#0": row(SAFETY_TH, "11，原手冊頁 ๑๖）", "พายุไต้ฝุ่น - เตรียมตัวให้พร้อมไว้เสมอก่อนเกิดพายุไต้ฝุ่น - คอยสังเกตการณ์สภาพอากาศเป็นประจำ - ปิดหน้าต่างและเก็บสิ่งของที่อาจปลิวได้ให้เรียบร้อย - ทำความสะอาดท่อระบายน้ำและรางน้ำ - เตรียมอาหารและอุปกรณ์ให้แสงสว่าง อาทิ ไฟฉาย - หลีกเลี่ยงการออกนอกอาคาร"),
  "card-comms#2": row(SAFETY_TH, "13，原手冊頁 ๒๐）", "หากระบบอินเทอร์เน็ตหรือการสื่อสารใช้งานไม่ได้ สามารถติดตามข้อมูลข่าวสารทางวิทยุ หรือหากระบบกระจายเสียงวิทยุถูกทำลายหรือไม่สามารถใช้งานได้ ให้ไปที่สถานีตำรวจใกล้เคียงหรือสำนักงานประจำหมู่บ้าน/ชุมชน เพื่อรับข้อมูลข่าวสารที่ถูกต้อง"),
  "card-radio#2": row(SAFETY_TH, "13，原手冊頁 ๒๐）", "หากระบบอินเทอร์เน็ตหรือการสื่อสารใช้งานไม่ได้ สามารถติดตามข้อมูลข่าวสารทางวิทยุ หรือหากระบบกระจายเสียงวิทยุถูกทำลายหรือไม่สามารถใช้งานได้ ให้ไปที่สถานีตำรวจใกล้เคียงหรือสำนักงานประจำหมู่บ้าน/ชุมชน เพื่อรับข้อมูลข่าวสารที่ถูกต้อง"),
  "radio#2": row(SAFETY_TH, "13，原手冊頁 ๒๐）", "หากระบบอินเทอร์เน็ตหรือการสื่อสารใช้งานไม่ได้ สามารถติดตามข้อมูลข่าวสารทางวิทยุ หรือหากระบบกระจายเสียงวิทยุถูกทำลายหรือไม่สามารถใช้งานได้ ให้ไปที่สถานีตำรวจใกล้เคียงหรือสำนักงานประจำหมู่บ้าน/ชุมชน เพื่อรับข้อมูลข่าวสารที่ถูกต้อง"),
  "info#2": row(SAFETY_TH, "13，原手冊頁 ๒๐）", "หากระบบอินเทอร์เน็ตหรือการสื่อสารใช้งานไม่ได้ สามารถติดตามข้อมูลข่าวสารทางวิทยุ หรือหากระบบกระจายเสียงวิทยุถูกทำลายหรือไม่สามารถใช้งานได้ ให้ไปที่สถานีตำรวจใกล้เคียงหรือสำนักงานประจำหมู่บ้าน/ชุมชน เพื่อรับข้อมูลข่าวสารที่ถูกต้อง"),
  "alerts#2": row(SAFETY_TH, "5，原手冊頁 ๗-๘）", "สัญญาณแจ้งเตือนภัยสึนามิ: เสียงสัญญาณดัง ๕ วินาที หยุด ๕ วินาที และดังอีก ๕ วินาที ตามด้วยเสียงประกาศแจ้งเตือนภัยสึนามิเป็นภาษาจีนกลาง (คำแปล: แจ้งเตือนสึนามิ! แจ้งเตือนสึนมิ! ขอให้ทุกคนอพยพไปยังที่สูงในทันที) (บางกรณีอาจไม่มีเสียงประกาศฯ หลังเสียงสัญญาณ) กรณีเกิดเหตุสึนามิ โปรดเคลื่อนย้ายไปยังพื้นที่สูงห่างจากชายทะเล ระดับความสูงที่เหมาะอยู่ที่ราวความสูงของอาคารชั้นที่ ๓ ขึ้นไป เมื่อได้ยินเสียงสัญญาณดังต่อเนื่อง ๙๐ วินาที หมายถึงสถานการณ์ปลอดภัยแล้ว"),
  "alerts#3": row(SAFETY_TH, "5，原手冊頁 ๗-๘）", "รัฐบาลไต้หวันอาจแจ้งเตือนภัยทางโทรศัพท์ในสถานการณ์ต่าง ๆ อาทิ พายุฝนฟ้าคะนองรุนแรง ดินถล่ม น้ำล้นท่วมแนวกั้นทะเลสาบ หรือการระบายน้ำจากอ่างเก็บน้ำ หากได้รับข้อความแจ้งเตือนฯ ขอให้ตั้งสติและปฏิบัติตามคำแนะนำของทางการท้องถิ่น"),
  "alert-signals#1": row(SAFETY_TH, "5，原手冊頁 ๗-๘）", "สัญญาณแจ้งเตือนภัยทางอากาศ: เสียงสัญญาณดังยาว ๑ ครั้ง (๑๕ วินาที) ตามด้วยเสียงสั้น ๒ ครั้ง (ครั้งละ ๕ วินาที) วนซ้ำกัน ๓ รอบ โดยเว้นระยะ ๕ วินาทีระหว่างแต่ละรอบ รวมทั้งหมด ๑๑๕ วินาที"),
  "alert-signals#5": row(SAFETY_TH, "5，原手冊頁 ๗-๘）", "เมื่อได้ยินเสียงสัญญาณดังต่อเนื่อง ๙๐ วินาที หมายถึงสถานการณ์ปลอดภัยแล้ว"),
  "firstaid#2": row(SAFETY_TH, "8，原手冊頁 ๑๓）", "โทรแจ้งหมายเลขฉุกเฉิน ๑๑๙ ทันที กดที่บริเวณแผลหรือใช้สายรัดเพื่อห้ามเลือด การใช้สายรัดห้ามเลือด: รัดสายเหนือจุดที่เลือดออก ๕ - ๘ ซม. และบันทึกเวลาที่เริ่มรัด การกดแผลห้ามเลือด: กดบริเวณที่เลือดออกด้วยเสื้อผ้าหรือผ้าขนหนู"),
  "firstaid#4": row(SAFETY_TH, "8，原手冊頁 ๑๓）", "ตรวจสอบการตอบสนองและการหายใจ ขอความช่วยเหลือจากคนรอบข้าง และโทรแจ้งหมายเลขฉุกเฉิน ๑๑๙ ทำการปั๊มหัวใจ: วางสันมือข้างหนึ่งตรงกึ่งกลางหน้าอกและวางอีกมือทับด้านบน ประสานนิ้วมือทั้งสองข้างให้แน่น แขนเหยียดตรง และกดสันมือลงให้ลึกอย่างน้อย ๕ ซม. ด้วยจังหวะ ๑๐๐ - ๑๒๐ ครั้งต่อนาที ใช้เครื่อง AED เพื่อกระตุ้นหัวใจด้วยไฟฟ้า: เปิดเครื่องและทำตามคำแนะนำทางเสียง"),
};

const WDA_PAGE = "https://fw.wda.gov.tw/wda-employer/home/file/2c95efb37e28785d017e2976a6a80194";
const WDA = {
  source: "勞動部勞動力發展署（資料來源標示內政部消防署）",
  url: WDA_PAGE,
  date: "2026-12-31 讀取官方頁",
  page: "害怕地震宣導卡",
};

const EXTRAS = {
  en: {
    "card-quake": [
      row({ ...WDA, source: "Workforce Development Agency, Ministry of Labor (Source: National Fire Agency)", language: "en", url: "https://fw.wda.gov.tw/wda-employer/home/download-file/2c95efb38ed0f233018ed15b59e601eb.pdf" }, "宣導卡", "When I am afraid of an earthquake what can I do? Before the earthquake: Think about a place to evacuate, prepare food supply for disaster prevention, and emergency bags. During the earthquake: Please DROP – COVER - HOLD ON. After the earthquake: The gas stove and the main power switch must be turned off, get the right disaster information by viewing the TV or mobile phone and head to the evacuation site. Source: National Fire Agency, Ministry of the Interior."),
    ],
    "card-typhoon": [
      row({ source: "Workforce Development Agency, Ministry of Labor", url: "https://fw.wda.gov.tw/wda-employer/home/download-file/2c95efb389183335018919ac1e9d08ad.pdf", date: "2026-12-31 讀取官方檔", language: "en" }, "雨季及颱風季節宣導卡", "The monsoon and typhoon season are approaching. Foreign workers are reminded that it is important to take precautions to ensure they remain safe during typhoons and torrential downpours that can cause floods. Pay close attention to the latest weather forecasts. Overhaul and strengthen various protective equipment. When working near water wear appropriate protective gear. In the event of flooding in workplaces greater attention should be paid to power usage to prevent electrocution."),
    ],
  },
  vi: {
    "card-quake": [
      row({ ...WDA, source: "勞動部勞動力發展署（Nguồn dữ liệu: Cục Phòng cháy chữa cháy Bộ Nội vụ）", language: "vi", url: "https://fw.wda.gov.tw/wda-employer/home/download-file/2c95efb38ed0f233018ed15b59f501ed.pdf" }, "宣導卡", "Sợ động đất, nên làm như thế nào ? Trước khi xảy ra động đất: Lên kế hoạch tránh nạn, chuẩn bị thực phẩm chống thiên tai và túi tránh nạn. Khi có động đất: Vui lòng nằm xuống> tìm chỗ ẩn nấp> giữ bình tĩnh. Sau khi động đất: Tắt bếp ga và công tắc nguồn điện chính, xem thông tin thiên tai chính xác từ Tivi hoặc điện thoại di động và đến khu vực sơ tán. Nguồn dữ liệu: Cục Phòng cháy chữa cháy Bộ Nội vụ."),
      row({ source: "內政部移民署新住民全球新聞網", url: "https://news.immigration.gov.tw/NewsSection/Detail/7428f308-60ac-47ec-86ab-80fed8513cdf", date: "2026-09-17", language: "vi" }, "實用場景語言教室", "Hãy ghi nhớ ba động tác quan trọng: “Cúi thấp người – Che chắn – Giữ vững vị trí”. Không nên vội chạy ra ngoài và không sử dụng thang máy. Nếu đang ở ngoài trời, hãy tránh xa các tòa nhà, biển hiệu, cột điện và những vật có thể rơi xuống."),
    ],
    "card-typhoon": [
      row({ source: "勞動部勞動力發展署", url: "https://fw.wda.gov.tw/wda-employer/home/download-file/2c95efb389183335018919ac1e9d08ad.pdf", date: "2026-12-31 讀取官方檔", language: "vi" }, "雨季及颱風季節宣導卡", "Khi mùa mưa bão đến. Nhắc nhở người lao động nên chú ý biện pháp phòng chống bão lụt. Chú ý dự báo thời tiết. Sửa chữa và tăng cường các thiết bị bảo vệ. Mặc trang bị bảo hộ thích hợp khi làm việc gần nước. Nơi làm việc có nước, tăng cường kiểm tra việc sử dụng điện, đề phòng tai nạn điện giật."),
      row({ source: "內政部移民署新住民全球新聞網", url: "https://news.immigration.gov.tw/NewsSection/Detail/3f475514-9b11-4d1f-a031-5dcc1d3d8c56", date: "2026-07-24", language: "vi" }, "實用場景語言教室", "Đưa các vật dụng và giấy tờ quan trọng lên nơi cao. Dọn sạch lá cây và rác trong cống thoát nước. Có thể theo dõi diễn biến mới nhất của bão qua tivi, internet hoặc đài phát thanh. Đừng quên chuẩn bị lương thực khô và nước uống đủ dùng từ 3 đến 4 ngày."),
    ],
  },
  id: {
    "card-quake": [
      row({ ...WDA, source: "Workforce Development Agency（Sumber: Dinas Pemadam Kebakaran, Kementerian Dalam Negeri）", language: "id", url: "https://fw.wda.gov.tw/wda-employer/home/download-file/2c95efb38ed0f233018ed15b59f501ec.pdf" }, "宣導卡", "Takut gempa, apa saja yang bisa dilakukan? Sebelum gempa: Pikirkan tempat untuk evakuasi, menyiapkan persediaan makanan untuk pencegahan bencana, dan tas evakuasi. Saat terjadi gempa: Harap tengkurap> Cari pelindung> Tetap tenang. Setelah gempa: Matikan kompor gas, saklar listrik utama, terima informasi bencana yang benar dari TV atau ponsel menuju tempat evakuasi. Sumber: Dinas Pemadam Kebakaran, Kementerian Dalam Negeri."),
      row({ source: "內政部移民署新住民全球新聞網", url: "https://news.immigration.gov.tw/NewsSection/Detail/5548b48b-4fe2-4cc3-8af5-d26a2f497203", date: "2026-09-17", language: "id" }, "實用場景語言教室", "Ingat tiga langkah penting: “Merunduk, Berlindung, dan Bertahan di Tempat”. Jangan terburu-buru berlari keluar dan jangan menggunakan lift. Jika berada di luar ruangan, jauhilah gedung, papan reklame, tiang listrik, dan benda-benda lain yang mungkin jatuh."),
    ],
    "card-typhoon": [
      row({ source: "Workforce Development Agency, Ministry of Labor", url: "https://fw.wda.gov.tw/wda-employer/home/download-file/2c95efb389183335018919ac1e9d08ad.pdf", date: "2026-12-31 讀取官方檔", language: "id" }, "雨季及颱風季節宣導卡", "Musim Hujan dan Musim Taifun Segera Datang. Diimbau kepada pekerja untuk senantiasa memperhatikan langkah pencegahan banjir dan angin taifun. Perhatikan prakiraan cuaca. Perbaiki dan perkuat setiap fasilitas perlindungan. Kenakan alat pelindung yang tepat ketika Anda bekerja di dekat sumber air. Jika tempat Anda bekerja terdapat genangan air, maka pemeriksaan terhadap penggunaan listrik harus diperkuat guna mencegah terjadinya kecelakaan akibat sengatan listrik."),
      row({ source: "內政部移民署新住民全球新聞網", url: "https://news.immigration.gov.tw/NewsSection/Detail/44d7938e-4d02-4110-9b13-56a2421958d9", date: "2026-07-24", language: "id" }, "實用場景語言教室", "Pindahkan barang dan dokumen penting ke tempat yang lebih tinggi. Bersihkan daun dan sampah di saluran air. Kita harus memantau perkembangan terbaru taifun melalui TV, internet, atau radio. Siapkan makanan kering dan air minum untuk 3–4 hari."),
    ],
  },
  th: {
    "card-quake": [
      row({ ...WDA, source: "กรมพัฒนาฝีมือแรงงาน（ที่มาข้อมูล: กระทรวงกรมการดับเพลิง）", language: "th", url: "https://fw.wda.gov.tw/wda-employer/home/download-file/2c95efb38ed0f233018ed15b5a0501ee.pdf" }, "宣導卡", "หากกลัวแผ่นดินไหว จะทำอย่างไร? ก่อนเกิดแผ่นดินไหว: วางแผนสถานที่หลบภัย เตรียมอาหาร และถุงยังชีพ ระหว่างเกิดแผ่นดินไหว: กรุณาหมอบลงพื้น>หาที่กำบัง>เกาะให้แน่น หลังแผ่นดินไหว: ปิดเตาแก๊สและปิดสวิตช์ไฟ ดูข่าวสารจากทีวีหรือโทรศัพท์มือถือ แล้วไปยังสถานที่หลบภัย ที่มาข้อมูล: กระทรวงกรมการดับเพลิง"),
      row({ source: "內政部移民署新住民全球新聞網", url: "https://news.immigration.gov.tw/NewsSection/Detail/a29e9a58-0ea2-437f-ac18-8b2f3533d878", date: "2026-09-17", language: "th" }, "實用場景語言教室", "ให้จำ 3 ขั้นตอนสำคัญ คือ “หมอบลง – หาที่กำบัง – ยึดให้มั่น” อย่ารีบวิ่งออกไปข้างนอก และอย่าใช้ลิฟต์ หากอยู่กลางแจ้ง ควรอยู่ห่างจากอาคาร ป้าย เสาไฟฟ้า และสิ่งของที่อาจตกลงมา"),
    ],
    "card-typhoon": [
      row({ source: "กรมพัฒนาฝีมือแรงงาน", url: "https://fw.wda.gov.tw/wda-employer/home/download-file/2c95efb389183335018919ac1e9d08ad.pdf", date: "2026-12-31 讀取官方檔", language: "th" }, "雨季及颱風季節宣導卡", "ฤดูฝนและฤดูไต้ฝุ่นมาเยือนแล้ว ขอให้เพื่อนแรงงานระมัดระวังด้วยการเตรียมมาตรการป้องกันไต้ฝุ่นและอุทกภัย ติดตามพยากรณ์อากาศ ตรวจสอบ ซ่อมแซมและเพิ่มความแข็งแรงให้แก่อุปกรณ์ป้องกันความปลอดภัยต่างๆ การทำงานใกล้แม่น้ำนำคลองต้องสวมใส่อุปกรณ์ป้องกันอย่างเหมาะสม หากสถานที่ทำงานมีน้ำท่วมขัง ต้องเพิ่มการตรวจสอบระบบไฟฟ้าเพื่อป้องกันเหตุไฟช็อต"),
      row({ source: "內政部移民署新住民全球新聞網", url: "https://news.immigration.gov.tw/NewsSection/Detail/e30ddf5b-01e2-4f73-89f2-2417375d6d4a", date: "2026-07-24", language: "th" }, "實用場景語言教室", "ย้ายสิ่งของและเอกสารสำคัญไปไว้ในที่สูง ทำความสะอาดใบไม้และขยะในรางระบายน้ำ ติดตามข่าวสารและเส้นทางไต้ฝุ่นผ่านโทรทัศน์ อินเทอร์เน็ต หรือวิทยุ เตรียมอาหารแห้งและน้ำดื่มให้เพียงพอสำหรับ 3–4 วัน"),
    ],
    "card-airraid": [
      row(SAFETY_TH, "11，原手冊頁 ๑๗-๑๘）", "เมื่อได้ยินเสียงสัญญาณเตือนภัยทางอากาศ ให้หาที่หลบภัยในห้องใต้ดินหรือสถานที่หลบภัยทางอากาศ หากไม่สามารถหาที่หลบภัยได้ทันเวลา ให้ประเมินสภาพแวดล้อมและหาที่กำบังที่เหมาะสม สถานที่ที่ปลอดภัยที่สุด คือ ใต้ดินและในอาคาร ควรอยู่ห่างจากผนังชั้นนอก ประตู หน้าต่าง และวัตถุอันตราย"),
    ],
    "card-nuclear": [
      row(SAFETY_TH, "8，原手冊頁 ๑๒）", "อุบัติเหตุนิวเคลียร์ หยุด: เข้าไปหลบในอาคารทันทีและปิดประตู/หน้าต่างทั้งหมด สังเกตการณ์: เปิดโทรทัศน์หรือวิทยุเพื่อรับฟังการประกาศของรัฐบาล ฟัง: รับฟังคำแนะนำของรัฐบาล อาทิ การเคลื่อนย้าย หรือการรับประทานยาเม็ดไอโอดีนอย่างเหมาะสม (การรับประทานยาเม็ดไอโอดีน ต้องรับประทานตามการสั่งของแพทย์เท่านั้น)"),
    ],
    "card-rumor": [
      row(SAFETY_TH, "12，原手冊頁 ๑๙）", "อย่าสร้างข้อมูลเท็จ อย่าเชื่อข้อมูลง่ายเกินไป อย่าเผยแพร่ข้อมูล ควรตรวจสอบข้อมูลที่ได้รับ ในกรณีเกิดการรุกรานทางทหารในไต้หวัน หากมีการอ้างว่ารัฐบาลยอมจำนนหรือพ่ายแพ้แล้ว ถือเป็น “เรื่องเท็จ”"),
    ],
  },
};

export const CONTENT_LOCALES = [
  { id: "zh-TW", label: "繁體中文", ui: "zh-TW" },
  { id: "en", label: "English", ui: "en" },
  { id: "vi", label: "Tiếng Việt", ui: "zh-TW" },
  { id: "id", label: "Bahasa Indonesia", ui: "zh-TW" },
  { id: "th", label: "ไทย", ui: "zh-TW" },
  { id: "tl", label: "Filipino", ui: "zh-TW" },
];

const TABLES = { en: EN, th: TH };

export function contentLocale(value) {
  return CONTENT_LOCALES.some((item) => item.id === value) ? value : "zh-TW";
}

export function uiLocale(value) {
  return contentLocale(value) === "en" ? "en" : "zh-TW";
}

export function officialFor(locale, key) {
  return TABLES[contentLocale(locale)]?.[key] || null;
}

export function extrasFor(locale, cardId) {
  return EXTRAS[contentLocale(locale)]?.[cardId] || [];
}

function passages() {
  const rows = [];
  for (const card of QUICK_CARDS) {
    card.steps.forEach((_, index) => rows.push({ id: card.id, key: `${card.id}#${index}` }));
  }
  for (const card of ALERT_CARDS) {
    card.sections.forEach((_, index) => rows.push({ id: card.id, key: `${card.id}#${index}` }));
  }
  for (const guide of GUIDES) {
    guide.sections.forEach((_, index) => rows.push({ id: guide.id, key: `${guide.id}#${index}` }));
  }
  return rows;
}

export function coverageReport() {
  const all = passages();
  const report = {};
  for (const locale of CONTENT_LOCALES) {
    const byCard = {};
    let translated = 0;
    for (const rowItem of all) {
      const bucket = byCard[rowItem.id] || { passages: 0, translated: 0 };
      bucket.passages += 1;
      if (locale.id === "zh-TW" || officialFor(locale.id, rowItem.key)) {
        bucket.translated += 1;
        translated += 1;
      }
      byCard[rowItem.id] = bucket;
    }
    const extras = Object.values(EXTRAS[locale.id] || {}).reduce((sum, list) => sum + list.length, 0);
    report[locale.id] = {
      passages: all.length,
      translated: locale.id === "zh-TW" ? all.length : translated,
      extras,
      cards: byCard,
    };
  }
  return report;
}
