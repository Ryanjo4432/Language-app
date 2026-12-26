package expo.modules.norotusage

import android.content.Context
import android.media.AudioManager
import android.os.Handler
import android.os.Looper
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import android.speech.tts.Voice
import android.util.Log
import expo.modules.kotlin.Promise
import java.util.Locale

private const val TAG = "NoRotSpeech"

/**
 * Reads words aloud with the phone's text-to-speech engine. The connection to the engine can be lost at any time (app swiped
 * away while the Blocker keeps the process alive, engine updated or stopped by Android), so it is checked before every use and
 * made again when needed. expo-speech never reconnects, which made the app silent; it is only used on iOS.
 * Everything runs on the main thread.
 */
internal object Speaker {
  private val main = Handler(Looper.getMainLooper())
  private var tts: TextToSpeech? = null
  private var ready = false
  private val waiting = mutableListOf<(TextToSpeech?) -> Unit>()
  private val pending = HashMap<String, (Boolean) -> Unit>()
  private var lastId = 0

  /** Resolves { started, voice, volume } as soon as the sound starts (or cannot start). */
  fun speak(context: Context, text: String, languageTag: String, promise: Promise) {
    main.post { speak(context, text, languageTag, true) { started, voice -> promise.resolve(result(context, voice) + ("started" to started)) } }
  }

  /** Resolves { voice, volume } without speaking. */
  fun status(context: Context, languageTag: String, promise: Promise) {
    main.post { engine(context) { t -> promise.resolve(result(context, if (t == null) "none" else state(voicesFor(t, languageTag)))) } }
  }

  fun release() {
    main.post { disconnect() }
  }

  private fun speak(context: Context, text: String, languageTag: String, retry: Boolean, done: (Boolean, String) -> Unit) {
    engine(context) { t ->
      if (t == null) return@engine done(false, "none")
      val voices = voicesFor(t, languageTag)
      val voice = voices.firstOrNull()
      if (voice == null || t.setVoice(voice) != TextToSpeech.SUCCESS) t.setLanguage(Locale.forLanguageTag(languageTag))
      t.setSpeechRate(0.9f)
      val id = "w${++lastId}"
      pending[id] = { started ->
        Log.i(TAG, "started=$started voice=${voice?.name}")
        done(started, state(voices))
      }
      if (t.speak(text, TextToSpeech.QUEUE_FLUSH, null, id) == TextToSpeech.SUCCESS) {
        main.postDelayed({
          if (id in pending) {
            settle(id, false)
            disconnect() // the engine hangs: the next tap starts a new one
          }
        }, 6000)
      } else {
        pending.remove(id)
        disconnect()
        if (retry) speak(context, text, languageTag, false, done) else done(false, state(voices))
      }
    }
  }

  /** Hands over a connected engine, or null when the phone has none that answers. */
  private fun engine(context: Context, use: (TextToSpeech?) -> Unit) {
    if (tts != null && ready) {
      if (allVoices(tts) != null) return use(tts)
      Log.i(TAG, "connection lost, connecting again")
      disconnect()
    }
    waiting += use
    if (tts != null) return // already connecting
    var created: TextToSpeech? = null
    created = TextToSpeech(context.applicationContext) { status ->
      // always one step later: the answer can arrive before the constructor returns
      main.post { if (tts === created) connected(status == TextToSpeech.SUCCESS) }
    }
    created.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
      override fun onStart(id: String) = later(id, true)
      override fun onDone(id: String) = later(id, true)
      override fun onStop(id: String, interrupted: Boolean) = later(id, true) // replaced by a newer word
      @Deprecated("Deprecated in Java")
      override fun onError(id: String) = later(id, false)
    })
    tts = created
    main.postDelayed({ if (tts === created && !ready) connected(false) }, 8000)
  }

  private fun connected(ok: Boolean) {
    ready = ok
    val t = if (ok) tts else null
    val calls = waiting.toList()
    waiting.clear()
    if (!ok) disconnect()
    calls.forEach { it(t) }
  }

  private fun disconnect() {
    tts?.shutdown()
    tts = null
    ready = false
    val calls = waiting.toList()
    waiting.clear()
    calls.forEach { it(null) }
    pending.keys.toList().forEach { settle(it, true) }
  }

  private fun later(id: String, started: Boolean) {
    main.post { settle(id, started) }
  }

  private fun settle(id: String, started: Boolean) {
    pending.remove(id)?.invoke(started)
  }

  /** null = not connected to the engine any more */
  private fun allVoices(t: TextToSpeech?): Set<Voice>? = try {
    t?.voices
  } catch (e: Exception) {
    null
  }

  /** Usable voices for the language, best first: offline before online, the right country (de-DE before de-AT), then quality. */
  private fun voicesFor(t: TextToSpeech, languageTag: String): List<Voice> {
    val wanted = Locale.forLanguageTag(languageTag)
    val language = iso3(wanted) ?: return emptyList()
    return allVoices(t).orEmpty()
      .filter { iso3(it.locale) == language && TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED !in it.features.orEmpty() }
      .sortedWith(
        compareBy<Voice> { it.isNetworkConnectionRequired }
          .thenBy { !it.locale.country.equals(wanted.country, true) && iso3Country(it.locale) != iso3Country(wanted) }
          .thenByDescending { it.quality }
          .thenBy { it.name },
      )
  }

  private fun state(voices: List<Voice>): String = when {
    voices.isEmpty() -> "missing"
    voices.first().isNetworkConnectionRequired -> "online"
    else -> "installed"
  }

  private fun result(context: Context, voice: String): Map<String, Any> {
    val audio = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
    val max = audio.getStreamMaxVolume(AudioManager.STREAM_MUSIC).coerceAtLeast(1)
    return mapOf("voice" to voice, "volume" to audio.getStreamVolume(AudioManager.STREAM_MUSIC) * 100 / max)
  }

  // engines mix two- and three-letter codes ("de", "deu"); null for a locale Android does not know
  private fun iso3(l: Locale): String? = try { l.isO3Language } catch (e: Exception) { null }
  private fun iso3Country(l: Locale): String? = try { l.isO3Country } catch (e: Exception) { null }
}
