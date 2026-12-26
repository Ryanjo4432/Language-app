package expo.modules.norotusage

import android.content.Context
import android.media.AudioManager
import android.os.Handler
import android.os.Looper
import android.speech.tts.TextToSpeech
import expo.modules.kotlin.Promise
import java.util.Locale

/** Asks the phone's text-to-speech engine whether it has a voice for [languageTag] and reads the media volume. Speaks nothing. */
internal fun audioStatus(context: Context, languageTag: String, promise: Promise) {
  val audio = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
  val max = audio.getStreamMaxVolume(AudioManager.STREAM_MUSIC).coerceAtLeast(1)
  val volume = audio.getStreamVolume(AudioManager.STREAM_MUSIC) * 100 / max
  val main = Handler(Looper.getMainLooper())
  main.post {
    var tts: TextToSpeech? = null
    var done = false
    fun finish(voice: String) {
      if (done) return
      done = true
      tts?.shutdown()
      promise.resolve(mapOf("voice" to voice, "volume" to volume))
    }
    // the answer can arrive before the constructor returns, so it is always handled in the next step of the main thread
    tts = TextToSpeech(context.applicationContext) { status ->
      main.post { finish(if (status == TextToSpeech.SUCCESS) voiceFor(tts, languageTag) else "none") }
    }
    main.postDelayed({ finish("none") }, 8000) // an engine that never answers
  }
}

private fun voiceFor(tts: TextToSpeech?, languageTag: String): String {
  val wanted = iso3(Locale.forLanguageTag(languageTag)) ?: return "missing"
  val voices = try {
    tts?.voices.orEmpty().filter { iso3(it.locale) == wanted }
  } catch (e: Exception) {
    emptyList()
  }
  // engines also list voices that still have to be downloaded
  val ready = voices.filter { TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED !in it.features.orEmpty() }
  return when {
    ready.any { !it.isNetworkConnectionRequired } -> "installed"
    ready.isNotEmpty() -> "online"
    else -> "missing"
  }
}

/** "deu" for de, de-DE ... (engines mix two- and three-letter codes); null for a locale Android does not know. */
private fun iso3(locale: Locale): String? = try {
  locale.isO3Language
} catch (e: Exception) {
  null
}
