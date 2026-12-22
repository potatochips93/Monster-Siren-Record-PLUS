package com.msrp.player

import com.msrp.player.data.AlbumClassifier
import com.msrp.player.data.JpMusicClient
import com.msrp.player.i18n.Translations
import com.msrp.player.model.Album
import com.msrp.player.util.AudioUtils
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class MsrpCoreTest {
    @Test
    fun classifierRulesAreAccurate() {
        assertEquals("special", AlbumClassifier.classify(Album(cid = "7771", name = "Chase the Light")))
        assertEquals("special", AlbumClassifier.classify(Album(cid = "3886", name = "Secret Escape")))
        assertEquals("cc", AlbumClassifier.classify(Album(cid = "4524", name = "危机合约")))
        assertEquals("危机合约#1~#3 黄铁·利刃·燃灰OST", AlbumClassifier.getDisplayName("4524", "raw"))
        assertEquals("ost", AlbumClassifier.classify(Album(cid = "8948", name = "源石尘行动OST")))
        assertEquals("ep", AlbumClassifier.classify(Album(cid = "99999", name = "Revealing", songCount = 2, instrumentalCount = 1)))
        assertTrue(AlbumClassifier.isInstrumental("Radiant (Instrumental)"))
    }

    @Test
    fun jpCatalogHasAllFiveAlbumsAndEighteenTracks() {
        val albums = JpMusicClient.BUILTIN_JP_ALBUMS
        assertEquals(5, albums.size)
        assertEquals(18, albums.sumOf { it.songs.size })
    }

    @Test
    fun lrcParserAndTranslationsWork() {
        val lines = AudioUtils.parseLrc("[00:12.50]Hello Terra\n[01:05.20]Arknights")
        assertEquals(2, lines.size)
        assertEquals(12.5, lines[0].timeSec, 0.01)
        assertEquals("Hello Terra", lines[0].text)
        assertEquals("楽譜", Translations.categoryLabel("ja", "ost"))
        assertEquals("위기협약", Translations.categoryLabel("ko", "cc"))
        assertEquals("Contingency Contract", Translations.categoryLabel("en", "cc"))
    }
}
