package com.msrp.player.data

import com.msrp.player.model.Album

object AlbumClassifier {
    val ALL_CATEGORY_IDS = listOf("all", "ep", "ost", "cc", "mode", "special")
    val EDITABLE_CATEGORY_IDS = listOf("ep", "ost", "cc", "mode", "special")

    const val DEFAULT_ACCENT_COLOR = "#0099db"

    val DEFAULT_CATEGORY_COLORS = mapOf(
        "ep" to "#ff5a9e",
        "ost" to "#ffffff",
        "cc" to "#630606",
        "mode" to "#966ec3",
        "special" to "#abff57",
    )

    val CC_DISPLAY_NAMES = mapOf(
        "2467" to "危机合约#0 荒芜行动OST",
        "4524" to "危机合约#1~#3 黄铁·利刃·燃灰OST",
        "4522" to "危机合约#4~#6 铅封·光谱·蛮鳞OST",
        "2464" to "危机合约#7 松烟行动OST",
        "6674" to "危机合约#8 寻昼行动OST",
        "2462" to "危机合约#9 渊默行动OST",
        "9397" to "危机合约#10 尘环行动OST",
        "1027" to "危机合约#11 赝波行动OST",
        "5103" to "危机合约#12 起源行动OST",
        "5109" to "新危机合约#1 浊燃作战OST",
        "4515" to "新危机合约#2 潮曦作战OST",
        "9379" to "新危机合约#3 净罪作战OST",
        "6650" to "新危机合约#4 弧光作战OST",
        "1015" to "新危机合约#5 涤墨作战OST",
    )

    private val CC_CIDS = CC_DISPLAY_NAMES.keys

    private val MODE_CIDS = setOf(
        // 集成战略
        "0243", "1034", "1025", "9385", "1011", "4508",
        // 生息演算
        "7779", "0233",
        // 卫戍协议
        "7769", "7764", "5182",
        // 矢量突破
        "1013", "0238", "1016", "4596",
        // 促融共竞 / 次生预案 / 趣味创意玩法
        "4503", "5191", "6652", "0236", "6648", "7761", "0232", "9371",
    )

    private val SPECIAL_CIDS = setOf(
        // 音律联觉
        "5119", "0248", "1023", "0249", "0237", "3884",
        // TV 动画 & 衍生动画
        "5105", "4516", "5192", "6663", "4517", "7774", "0242", "7765", "4512", "6662",
        // 愚人节 / 四月辑录
        "6676", "7778", "4511", "6661", "9378", "2441",
        // 周年纪念 / 高考应援 / 节日 / 节气 / 冬季特别曲 / 概念音乐系列企划
        "2466", "0252", "7788", "3801", "0256", "7771",
        "3804", "3805", "9390", "3895", "5195", "9374",
        "1014", "3886", "6653",
        "6678", "3802", "1038", "7782",
        // 时代系列
        "6673", "5115", "6671", "9382",
        // 未竟之旅
        "8936", "5100", "9386", "0241",
        // 人物系列
        "9383", "2447", "3880",
        // 其他特别概念曲
        "9394", "3870",
    )

    private val OST_CIDS = setOf(
        "9369", "8926", "7760", "1019", "0259", "3800", "8929", "9373", "8948", "3898",
    )

    private val INST_REGEX = Regex(
        """\(\s*instrumental\s*\)|\binst\.?\b|instrumental|伴奏版?|纯音乐版""",
        RegexOption.IGNORE_CASE,
    )
    private val DATE_REGEX = Regex("""/(\d{4})(\d{2})(\d{2})/""")
    private val CC_NAME_REGEX = Regex("""危机合约|作战\s*ost""", RegexOption.IGNORE_CASE)
    private val CC_SONG_REGEX = Regex(
        """\bbattleplan\b|operation\s+(barrenland|pyrite|blade|cinder|lead|spectrum|wild|pine|dawnseeker|deepness|ashring|fake|basepoint)""",
        RegexOption.IGNORE_CASE,
    )
    private val CC_INTRO_REGEX = Regex("""危机合约|常驻行动|合约赛季""")
    private val SP_NAME_REGEX = Regex(
        """音律联觉|愚人节|四月辑录|周年|纪念|圣诞|儿童节|新春|迎春|贺岁|拜年|中秋|端午|高考|应援|黎明前奏|冬隐归路|焰烬曙明|鲤氏|画图写话|rhodes\s+island\s+epic|arknonights""",
        RegexOption.IGNORE_CASE,
    )
    private val SP_INTRO_REGEX = Regex(
        """音律联觉|全新音乐系列|音乐系列《|时代系列专辑|未竟之旅|联名打造|新春快乐|新年快乐|儿童节|贺岁|春节|愚人节|片头曲|片尾曲|主题动画|周年纪念"""
    )
    private val WINTER_INTRO_REGEX = Regex("""冬日|炉火|烛光|感恩|暖色|雪夜|团聚""")
    private val MODE_NAME_REGEX = Regex(
        """集成战略|生息演算|卫戍协议|矢量突破|促融共竞|争锋频道|次生预案|视相博物馆|引航者试炼|保全派驻|联锁竞赛|多维合作|全息作战|奇象巡展|阵地足球|逐影集趣|界园|迷境|孤钻|深蓝之树|银凇止境|无终奇语""",
        RegexOption.IGNORE_CASE,
    )
    private val MODE_INTRO_REGEX = Regex(
        """在模拟中|集成战略|生息演算|卫戍协议|矢量突破|促融共竞|视相博物馆|趣味玩法|小游戏"""
    )
    private val OST_NAME_REGEX = Regex(
        """明日方舟\s*ost|\bost\b|ost\s*\d*|原声带|原声集|bgm""",
        RegexOption.IGNORE_CASE,
    )

    fun isInstrumental(songName: String?): Boolean =
        !songName.isNullOrBlank() && INST_REGEX.containsMatchIn(songName)

    fun getDisplayName(cid: String, rawName: String): String =
        CC_DISPLAY_NAMES[cid] ?: rawName.trim()

    private data class ReleaseDate(val year: Int, val month: Int, val day: Int)

    private fun extractReleaseDate(coverUrl: String): ReleaseDate? {
        val m = DATE_REGEX.find(coverUrl) ?: return null
        return ReleaseDate(
            m.groupValues[1].toIntOrNull() ?: return null,
            m.groupValues[2].toIntOrNull() ?: return null,
            m.groupValues[3].toIntOrNull() ?: return null,
        )
    }

    fun classify(
        album: Album,
        overrides: Map<String, String> = emptyMap(),
        songNames: List<String> = emptyList(),
        intro: String = "",
    ): String {
        overrides[album.cid]?.let { return it }
        if (album.isJpExclusive) return "special"

        // Layer 2: Audited exact CID map
        if (album.cid in CC_CIDS) return "cc"
        if (album.cid in MODE_CIDS) return "mode"
        if (album.cid in SPECIAL_CIDS) return "special"
        if (album.cid in OST_CIDS) return "ost"

        // Layer 3: Multi-signal auto-classifier for future releases
        val name = album.name.trim()
        val joinedSongs = songNames.joinToString(" ")
        val cleanIntro = intro.trim()
        val totalTracks = maxOf(album.songCount, songNames.size)
        val relDate = extractReleaseDate(album.coverUrl)

        if (
            CC_NAME_REGEX.containsMatchIn(name) ||
            CC_SONG_REGEX.containsMatchIn("$name $joinedSongs") ||
            CC_INTRO_REGEX.containsMatchIn(cleanIntro)
        ) {
            return "cc"
        }

        val isLateNovWinterEp = relDate != null &&
            relDate.month == 11 &&
            relDate.day >= 18 &&
            !Regex("ost|原声", RegexOption.IGNORE_CASE).containsMatchIn(name) &&
            WINTER_INTRO_REGEX.containsMatchIn(cleanIntro)

        val isAprilFoolsDate = relDate != null &&
            relDate.month == 4 &&
            relDate.day <= 2 &&
            !Regex("ost", RegexOption.IGNORE_CASE).containsMatchIn(name)

        if (
            isLateNovWinterEp ||
            isAprilFoolsDate ||
            SP_NAME_REGEX.containsMatchIn(name) ||
            SP_INTRO_REGEX.containsMatchIn(cleanIntro)
        ) {
            return "special"
        }

        if (MODE_NAME_REGEX.containsMatchIn(name) || MODE_INTRO_REGEX.containsMatchIn(cleanIntro)) {
            return "mode"
        }

        if (OST_NAME_REGEX.containsMatchIn(name) || totalTracks >= 4) {
            return "ost"
        }

        return "ep"
    }
}
