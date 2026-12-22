package com.msrp.player.data

import android.content.Context
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import com.msrp.player.i18n.Translations
import com.msrp.player.model.AppConfig
import com.msrp.player.model.Playlist
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import java.util.UUID

private val Context.msrpDataStore by preferencesDataStore(name = "msrp_settings")

class SettingsRepository(private val context: Context) {
    private val json = Json {
        ignoreUnknownKeys = true
        encodeDefaults = true
    }

    private val configKey = stringPreferencesKey("app_config_json")

    val configFlow: Flow<AppConfig> = context.msrpDataStore.data.map { prefs ->
        val raw = prefs[configKey]
        if (raw.isNullOrBlank()) {
            AppConfig(language = Translations.detectSystemLanguage())
        } else {
            try {
                json.decodeFromString<AppConfig>(raw)
            } catch (_: Exception) {
                AppConfig(language = Translations.detectSystemLanguage())
            }
        }
    }

    suspend fun getConfig(): AppConfig = configFlow.first()

    suspend fun update(transform: (AppConfig) -> AppConfig): AppConfig {
        var result = getConfig()
        context.msrpDataStore.edit { prefs ->
            val current = prefs[configKey]?.let {
                try {
                    json.decodeFromString<AppConfig>(it)
                } catch (_: Exception) {
                    null
                }
            } ?: AppConfig(language = Translations.detectSystemLanguage())
            result = transform(current)
            prefs[configKey] = json.encodeToString(result)
        }
        return result
    }

    suspend fun createPlaylist(name: String, initialSongCids: List<String> = emptyList()): Pair<Playlist, AppConfig> {
        val pl = Playlist(
            id = "pl_${UUID.randomUUID().toString().take(8)}",
            name = name.trim().ifEmpty { "Playlist" },
            createdAt = System.currentTimeMillis(),
            songCids = initialSongCids.distinct(),
        )
        val cfg = update { it.copy(playlists = listOf(pl) + it.playlists) }
        return pl to cfg
    }

    suspend fun renamePlaylist(id: String, name: String): AppConfig = update { cfg ->
        cfg.copy(playlists = cfg.playlists.map { if (it.id == id) it.copy(name = name.trim().ifEmpty { it.name }) else it })
    }

    suspend fun deletePlaylist(id: String): AppConfig = update { cfg ->
        cfg.copy(playlists = cfg.playlists.filterNot { it.id == id })
    }

    suspend fun addSongsToPlaylist(id: String, songCids: List<String>): AppConfig = update { cfg ->
        cfg.copy(
            playlists = cfg.playlists.map { pl ->
                if (pl.id != id) pl
                else pl.copy(songCids = (pl.songCids + songCids).distinct())
            }
        )
    }

    suspend fun removeSongFromPlaylist(id: String, songCid: String): AppConfig = update { cfg ->
        cfg.copy(
            playlists = cfg.playlists.map { pl ->
                if (pl.id != id) pl
                else pl.copy(songCids = pl.songCids.filterNot { it == songCid })
            }
        )
    }
}
