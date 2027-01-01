/** Scenario quick cards. Each step quotes an official source and keeps the page or URL. */

const DEFENSE = {
  source: "全民國防應變手冊",
  url: "https://aode.mnd.gov.tw/Unit/Content/1801?unitId=418",
};
const CRISIS = {
  source: "當危機來臨時：臺灣全民安全指引",
  url: "https://aode.mnd.gov.tw/DownloadHandler.ashx?unitId=418&contentId=1801&uploadId=11986",
};

export const QUICK_CARDS = [
  {
    id: "card-outage",
    title: "停電",
    scenario: "停電",
    links: [
      { label: "查看避難收容處所", action: "near", layer: "shelters" },
      { label: "查看供水站", action: "near", layer: "water" },
      { label: "看收音機怎麼聽", action: "guide", layer: "card-radio" },
    ],
    steps: [
      { text: "使用手電筒，避免點燃蠟燭。", ...DEFENSE, page: "31" },
      { text: "民眾有儲水時宜使用濾水器、逆滲透或蒸餾並煮沸後飲用，確認停水後，立即關閉抽水機電源。戰時啟動分區供水措施，當地自來水事業單位會以宣傳車及廣播方式宣導供水站位置及供水時間，民眾亦可洽鄰近村 ( 里 ) 辦公室得知相關訊息以配合取水。", ...DEFENSE, page: "30" },
      { text: "拔除插座上電器插頭，避免復電時造成電器損壞。", ...DEFENSE, page: "31" },
      { text: "保持冰箱關閉，減少開啟次數。", ...DEFENSE, page: "31" },
      { text: "離家避難前，關閉電源總開關。", ...DEFENSE, page: "31" },
      { text: "收聽電池式收音機播報，瞭解災情及電力搶修情形。", ...DEFENSE, page: "31" },
      { text: "檢查電器設備能否正常運作。檢查冰箱食物或藥品是否變質。", ...DEFENSE, page: "31" },
    ],
  },
  {
    id: "card-comms",
    title: "通訊中斷",
    scenario: "通訊中斷",
    links: [
      { label: "查看警察單位", action: "map", layer: "police" },
      { label: "打開警報與廣播說明", action: "guide", layer: "alerts" },
      { label: "看收音機怎麼聽", action: "guide", layer: "card-radio" },
    ],
    steps: [
      { text: "若手機可收到附近任何行動通信業者基地臺之訊號，可撥打 112 進行求救。", ...DEFENSE, page: "35" },
      { text: "若廣播電視系統遭受破壞，以致無法收看電視節目時，建議民眾使用收音機，以收聽國防事務相關資訊。", ...DEFENSE, page: "35" },
      { text: "若網路或通訊中斷，可透過廣播獲得資訊。若在危機來臨時，廣播系統遭受破壞無法使用，請改至附近派出所、村里辦公室獲取正確資訊。", ...CRISIS, page: "23" },
      { text: "漢聲廣播電臺調頻：北部地區 106.5、中部地區 104.5、南部地區 101.3、高屏地區 107.3、宜蘭地區 106.5、花蓮地區 104.5、臺東地區 105.3、關山地區 105.3、金門地區 107.3。", ...DEFENSE, page: "17" },
    ],
  },
  {
    id: "card-radio",
    title: "停電或斷網時聽收音機",
    scenario: "停電、斷網、空襲",
    note: "頻率以各電臺官方頁為準。收不到時，改聽鄰近可收到的頻率，或到派出所、村里辦公室問正確消息。",
    links: [
      { label: "看各地頻率", action: "guide", layer: "radio" },
      { label: "打開避難包清單", action: "kit" },
    ],
    steps: [
      { text: "收聽電池式收音機播報，瞭解災情及電力搶修情形。", ...DEFENSE, page: "31" },
      { text: "若廣播電視系統遭受破壞，以致無法收看電視節目時，建議民眾使用收音機，以收聽國防事務相關資訊。", ...DEFENSE, page: "35" },
      { text: "若網路或通訊中斷，可透過廣播獲得資訊。若在危機來臨時，廣播系統遭受破壞無法使用，請改至附近派出所、村里辦公室獲取正確資訊。", ...CRISIS, page: "23" },
      { text: "收音機 ( 含電池 )", ...DEFENSE, page: "8" },
    ],
  },
  {
    id: "card-airraid",
    title: "空襲警報",
    scenario: "空襲警報",
    links: [
      { label: "找最近的防空避難", action: "near", layer: "airraid" },
      { label: "查看警報說明", action: "guide", layer: "alerts" },
      { label: "看收音機怎麼聽", action: "guide", layer: "card-radio" },
    ],
    steps: [
      { text: "空襲警報響起或收到國家級警報簡訊時，請立即採取以下行動。", ...DEFENSE, page: "28" },
      { text: "室內民眾立刻進入所在處所 ( 如辦公大樓、住家 ) 的避難室或地下室，就近避難；如附近無地下室，請於建築物內，尋找堅固且窗戶較少的房間，採取避難姿勢，避免戰火波及，並關閉瓦斯及電源開關。", ...DEFENSE, page: "28" },
      { text: "路上行人、車輛駕駛及乘客可目視進入有「防空避難」標示牌處所及利用手機警政服務 App 導航，或聽從軍、警、民防人員引導，進行避難。", ...DEFENSE, page: "28" },
      { text: "避難姿勢：採取跪姿，背向窗戶，避免碎片刺傷；身體稍微拱起來，胸口離開地面約 15 公分，並用雙手遮住眼、耳，嘴巴稍微張開，防止震波傷害。", ...DEFENSE, page: "29" },
      { text: "這些地方有的屬於私人產權，遇空襲警報或發布疏散避難命令後，會開放讓民眾進入避難。", ...DEFENSE, page: "12" },
    ],
  },
  {
    id: "card-quake",
    title: "地震",
    scenario: "地震",
    links: [
      { label: "查看避難收容處所", action: "near", layer: "shelters" },
      { label: "查看急救責任醫院", action: "near", layer: "hospitals" },
    ],
    steps: [
      { text: "室內：趴下：躲在桌下或牆角。掩護：保護頭部、頸部避免受傷。穩住：抓住桌腳。", ...CRISIS, page: "19" },
      { text: "室外：遠離建築玻璃招牌掉落區。遠離電線桿、高架橋下危險區域。停止搖晃後再行動，保持警覺。", ...CRISIS, page: "19" },
      { text: "執行抗震保命3步驟：趴下、掩護(固定)、穩住。", source: "內政部消防署", page: "行政公告 113-05-06", url: "https://www.nfa.gov.tw/pro/index.php?article_id=16521&code=list&flag=detail&ids=113" },
      { text: "若災情嚴重，帶著緊急避難包，依照救災人員指示疏散前往避難處所。", source: "臺灣全民安全指引", page: "災害應對", url: "https://prepare.mnd.gov.tw/emergency-responses" },
      { text: "以家 ( 公 ) 用、行動電話撥打求救專線，於周邊安全地點等待救援。送往就近醫療院所或急救站救治。", ...DEFENSE, page: "36" },
    ],
  },
  {
    id: "card-typhoon",
    title: "颱風與淹水",
    scenario: "颱風/淹水",
    links: [
      { label: "查看避難收容處所", action: "near", layer: "shelters" },
      { label: "打開淹水潛勢圖層", action: "map", layer: "flood350" },
    ],
    steps: [
      { text: "平時做好防颱準備。隨時掌握氣象資訊。關窗，加強固定物品。清除排水溝雜物。備妥食物與照明。勿外出，避免危險。", ...CRISIS, page: "19" },
      { text: "如住所地勢低窪，有淹水之虞，請及早遷移至較高的地方。", source: "內政部消防署", page: "颱風篇", url: "https://www.nfa.gov.tw/kid/index.php?article_id=1290&code=list&flag=detail&ids=659" },
      { text: "如果住家是安全的，沒有特殊必要，請不要涉險外出，以維自身安全。", source: "內政部消防署", page: "颱風篇", url: "https://www.nfa.gov.tw/kid/index.php?article_id=1290&code=list&flag=detail&ids=659" },
      { text: "民眾可採取「依親」、「至避難收容處所」及「至高處垂直避難」等方式。", source: "內政部消防署", page: "即時新聞澄清 114-09-24", url: "https://www.nfa.gov.tw/pro/index.php?article_id=19717&code=list&flag=detail&ids=210" },
      { text: "淹水潛勢圖僅供防災相關業務使用，不得援引作為土地使用管制或土地開發限制的判定依據。", source: "經濟部水利署", page: "資料集 25766", url: "https://data.gov.tw/dataset/25766" },
    ],
  },
  {
    id: "card-supply",
    title: "封鎖與物資短缺",
    scenario: "封鎖物資短缺",
    links: [
      { label: "打開避難包清單", action: "kit", layer: "" },
      { label: "查看配售站", action: "near", layer: "supply" },
    ],
    steps: [
      { text: "敵軍封鎖臺海空中、海上交通航線，影響經濟原物料進出口及民生物資正常供應。", ...DEFENSE, page: "24" },
      { text: "若暫時於家中避難，可能遭遇停水停電、糧食短缺情形，可比照緊急避難包內容做好下列準備：3 日份以上的食物及飲水。", ...DEFENSE, page: "9" },
      { text: "政府將以基本維生、可常溫保存之民生必需品或即食品為指定配售項目，民眾持代表個人身分之憑證 ( 不分國籍 )，依指定方式及分配數量至配售據點購買。", ...DEFENSE, page: "33" },
      { text: "有償配售項目：食米、食用油、食用鹽、液化石油氣及其他民生必需品。現有配售地點為各直轄市、縣 ( 市 ) 政府規劃之轄區配售站。", ...DEFENSE, page: "33" },
      { text: "當危機發生時，政府會盡全力維持民生經濟穩定，並透過完善的配售機制提供全民生活必需。", ...CRISIS, page: "24" },
    ],
    note: "已收錄本次能下載的官方縣市配售站清冊。沒有座標的站點只供搜尋。未收錄的縣市請依地方政府與村里辦公室公告，本庫不補點。",
  },
  {
    id: "card-rumor",
    title: "假訊息辨識",
    scenario: "假訊息辨識",
    links: [{ label: "查看官方消息來源說明", action: "guide", layer: "" }],
    steps: [
      { text: "在戰時任何有關國家戰敗或政府宣布投降等不實的謠言，請民眾切勿相信。", ...DEFENSE, page: "18" },
      { text: "「不製造」：不捏造假訊息。「不輕信」：不隨意相信未經確認的訊息內容。「不轉傳」：不轉傳未經證實的可疑文章、訊息或照片。「要查證」：要對所接收的可疑訊息加以查證，避免被誤導。", ...DEFENSE, page: "18" },
      { text: "準確性－看看標題。時效性－檢視時間。客觀性－查查資料。權威性－確認來源。", ...DEFENSE, page: "19" },
      { text: "行政院「即時新聞澄清」專區 https://www.ey.gov.tw/Page/5519E969E8931E4E", ...DEFENSE, page: "16" },
    ],
  },
  {
    id: "card-nuclear",
    title: "核子事故",
    scenario: "核子事故",
    links: [
      { label: "查看核安集結點", action: "map", layer: "nuclear-assembly" },
    ],
    steps: [
      { text: "聽到警報後，立即進入室內關閉門窗，將空調調整為室內循環模式。", ...DEFENSE, page: "40" },
      { text: "打開電視機、收音機、手機等，隨時注意簡訊與政府發布資訊，掌握災害的現況。", ...DEFENSE, page: "40" },
      { text: "政府會在適當時機發布民眾配合的措施，例如疏散、服用碘片等。另碘片屬於藥品，請勿擅自服用。", ...DEFENSE, page: "41" },
      { text: "請立即進入室內 ( 以地下設施或水泥建築物為佳 )，並關閉門窗。", ...DEFENSE, page: "41" },
    ],
    note: "集結點與收容處所只列核安會開放資料。是否疏散，以政府指示為準。",
  },
  {
    id: "card-tsunami",
    title: "海嘯",
    scenario: "海嘯",
    links: [
      { label: "查看適用海嘯的避難收容處所", action: "near", layer: "shelters" },
    ],
    steps: [
      { text: "鳴 5 秒、停 5 秒、鳴 5 秒後，立即以語音廣播「海嘯警報，海嘯警報，請所有民眾迅速往高處疏散」2次。（或無語音方式：持續鳴5秒、停5秒）往內陸、高處及遠離海岸邊進行垂直避難為原則，建議高度為3層樓之上。長聲90秒，海嘯警報解除。", source: "當危機來臨時：臺灣全民安全指引", page: "08", url: "https://aode.mnd.gov.tw/DownloadHandler.ashx?unitId=418&contentId=1801&uploadId=11986" },
    ],
  },
];

export const ALERT_CARDS = [
  {
    id: "alert-signals",
    title: "防空警報怎麼分辨",
    note: "手冊把空襲時聽到的聲音寫成緊急警報。臺灣全民安全指引把同一組聲音稱為防空警報聲。官方示範音可另行下載，不計入核心資料包。示範音長度以該頁檔案為準；信號秒數仍以手冊與法規文字為準。",
    audio: [
      {
        id: "air-raid",
        label: "防空警報聲（緊急警報）",
        file: "alerts/air-raid.mp3",
        sha256: "ca631d06c3c726d399061132a094f4d926cf10edce5f477990cbe88791060562",
        source: "臺灣全民安全指引",
        url: "https://prepare.mnd.gov.tw/emergency-responses",
      },
      {
        id: "disarm",
        label: "防空警報解除聲（解除警報）",
        file: "alerts/disarm.mp3",
        sha256: "090f388c8958c088d50d64238a633b72fd6edd3da081e85ed41612a4eb5ea97a",
        source: "臺灣全民安全指引",
        url: "https://prepare.mnd.gov.tw/emergency-responses",
      },
    ],
    sections: [
      {
        heading: "空襲警報響起時",
        quote: "空襲警報響起或收到國家級警報簡訊時，請立即採取以下行動。",
        source: "全民國防應變手冊",
        page: "28",
        url: DEFENSE.url,
      },
      {
        heading: "防空警報聲",
        quote: "先一聲 15 秒長鳴、接著兩聲 5 秒短鳴，每聲間隔 5 秒；重複 3 次。",
        source: "臺灣全民安全指引",
        page: "災害應對",
        url: "https://prepare.mnd.gov.tw/emergency-responses",
      },
      {
        heading: "緊急警報",
        quote: "緊急警報：1 長音 2 短音，長音 15 秒，短音 5 秒，每次均間隔 5 秒，重覆 3 次，總共 115 秒。",
        source: "全民國防應變手冊",
        page: "11",
        url: DEFENSE.url,
      },
      {
        heading: "何時發布緊急警報",
        quote: "獲知敵機或不明飛機航跡，判明有可能進襲臺、澎地區，並進入我警報發放線以內時，即發布緊急警報。",
        source: "高雄市政府警察局民防管制中心",
        page: "宣導事項",
        url: "https://kcpd.kcg.gov.tw/cp.aspx?n=9A280397215BBE12",
      },
      {
        heading: "解除警報",
        quote: "解除警報：1 長音 90 秒。聽障人士可透過行動電話接收國家級警報簡訊，或透過電視跑馬燈、手語播報方式獲取空襲訊息。",
        source: "全民國防應變手冊",
        page: "11",
        url: DEFENSE.url,
      },
      {
        heading: "防空警報解除聲",
        quote: "等聽到「防空警報解除聲」，才能解除防空避難姿勢。持續長聲 90 秒。",
        source: "臺灣全民安全指引",
        page: "災害應對",
        url: "https://prepare.mnd.gov.tw/emergency-responses",
      },
      {
        heading: "空襲狀況解除",
        quote: "空襲狀況解除時，發放解除警報。解除警報音符：鳴1個長音90秒。",
        source: "高雄市政府警察局民防管制中心",
        page: "宣導事項",
        url: "https://kcpd.kcg.gov.tw/cp.aspx?n=9A280397215BBE12",
      },
      {
        heading: "演習時的信號",
        quote: "緊急警報：鳴十五秒長音一次，續鳴兩個五秒短音，均間隔五秒。連續鳴三次，計一百十五秒。解除警報：鳴九十秒長音一次。",
        source: "防空演習實施辦法",
        page: "第 9 條",
        url: "https://law.moj.gov.tw/LawClass/LawSingle.aspx?flno=9&pcode=F0070021",
      },
      {
        heading: "試放警報",
        quote: "試放前公布告知，旨在測試防空警報器性能。試放警報音符：鳴1個長音90秒。",
        source: "高雄市政府警察局民防管制中心",
        page: "宣導事項",
        url: "https://kcpd.kcg.gov.tw/cp.aspx?n=9A280397215BBE12",
      },
    ],
  },
  {
    id: "alert-cbs",
    title: "國家級警報與災防告警",
    note: "手機收到的細胞廣播與警報器聲音是不同管道。本服務不能取代這些官方警報。",
    sections: [
      {
        heading: "什麼是災防告警細胞廣播",
        quote: "災防告警細胞廣播訊息指利用電信業者行動通訊系統的細胞廣播服務功能，提供政府機關在短時間內，以廣播方式將訊息同時傳送給特定區域內的行動通訊用戶手機，讓民眾能儘早掌握災害資訊。",
        source: "國家災害防救科技中心",
        page: "常見問題",
        url: "https://cbs.tw/faq",
      },
      {
        heading: "國家級警報",
        quote: "國家級警報-適用於大範圍、民眾可能立即受到危害的災害。訊息預設開啟且不可關閉。",
        source: "國家災害防救科技中心",
        page: "常見問題",
        url: "https://cbs.tw/faq",
      },
      {
        heading: "緊急警報（細胞廣播）",
        quote: "緊急警報-適用於民眾可能受到危害的災害。用戶端可依個人意願經由手機介面設定開啟或關閉。",
        source: "國家災害防救科技中心",
        page: "常見問題",
        url: "https://cbs.tw/faq",
      },
      {
        heading: "警訊通知與測試訊息",
        quote: "警訊通知-適用於可較長時間準備，且與民眾生活息息相關之警訊。用戶端可依個人意願經由手機介面設定開啟或關閉。每月測試用訊息-細胞廣播系統測試訊息。預設關閉，可依個人意願經由手機介面設定開啟。",
        source: "國家災害防救科技中心",
        page: "常見問題",
        url: "https://cbs.tw/faq",
      },
      {
        heading: "為什麼不會因網路塞車而延遲",
        quote: "災防告警細胞廣播訊息傳遞採用細胞廣播系統，不受網路頻寬限制，因此不會有網路塞車、速度變慢等問題。",
        source: "國家災害防救科技中心",
        page: "常見問題",
        url: "https://cbs.tw/faq",
      },
    ],
  },
];
