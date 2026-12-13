package expo.modules.norotusage

import android.app.KeyguardManager
import android.app.Service
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.Handler
import android.os.HandlerThread
import android.os.IBinder
import android.os.PowerManager
import android.util.Log

/**
 * Foreground service that, every few seconds, asks Android which app is in front (UsageStatsManager) and adds up the time
 * spent in the apps the user chose. When the total reaches the limit the user set, it shows ONE break notification.
 *
 * Nothing leaves the phone: the package name of the front app is only compared with the user's list, never stored or sent.
 */
class WatchService : Service() {
  private lateinit var thread: HandlerThread
  private lateinit var handler: Handler
  private var started = false
  private var currentPkg: String? = null
  private var lastTick = 0L
  private var lastQuery = 0L
  private var usedMs = 0L // time in watched apps since the last break
  private var idleMs = 0L // time away from watched apps; two minutes away counts as a real break

  private val ticker = object : Runnable {
    override fun run() {
      try {
        tick()
      } catch (e: Exception) {
        Log.w(TAG, "tick failed", e)
      }
      handler.postDelayed(this, TICK_MS)
    }
  }

  override fun onCreate() {
    super.onCreate()
    thread = HandlerThread("norot-watch").also { it.start() }
    handler = Handler(thread.looper)
  }

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    val cfg = Prefs.read(this)
    if (!cfg.enabled) {
      stopSelf()
      return START_NOT_STICKY
    }
    Notifier.ensureChannels(this, cfg)
    val note = Notifier.watchNotification(this, cfg)
    try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
        startForeground(Notifier.ID_WATCH, note, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
      } else {
        startForeground(Notifier.ID_WATCH, note)
      }
    } catch (e: Exception) {
      Log.w(TAG, "could not start in the foreground", e)
      stopSelf()
      return START_NOT_STICKY
    }
    if (!started) {
      started = true
      lastTick = System.currentTimeMillis()
      lastQuery = lastTick
      handler.post {
        readEvents(lastTick - SEED_MS, lastTick) // which app is open right now?
        Log.i(TAG, "watching started (${cfg.packages.size} apps, ${cfg.thresholdMinutes} min)")
        handler.postDelayed(ticker, TICK_MS)
      }
    }
    return START_STICKY
  }

  override fun onDestroy() {
    Log.i(TAG, "watching stopped")
    handler.removeCallbacksAndMessages(null)
    thread.quitSafely()
    super.onDestroy()
  }

  /** Follows resume / pause events: the app with the latest "resumed" and no later "paused" is the one on screen. */
  private fun readEvents(from: Long, to: Long) {
    val usm = getSystemService(Context.USAGE_STATS_SERVICE) as UsageStatsManager
    val events = usm.queryEvents(from, to) ?: return
    val e = UsageEvents.Event()
    while (events.hasNextEvent()) {
      events.getNextEvent(e)
      when (e.eventType) {
        1 -> currentPkg = e.packageName // ACTIVITY_RESUMED (MOVE_TO_FOREGROUND)
        2 -> if (currentPkg == e.packageName) currentPkg = null // ACTIVITY_PAUSED (MOVE_TO_BACKGROUND)
      }
    }
  }

  private fun tick() {
    val cfg = Prefs.read(this)
    if (!cfg.enabled) {
      stopSelf()
      return
    }
    val now = System.currentTimeMillis()
    val elapsed = (now - lastTick).coerceIn(0L, TICK_MS * 2)
    lastTick = now
    // everything since the previous check (+ a small overlap: events are sometimes written a moment late)
    readEvents(lastQuery - OVERLAP_MS, now)
    lastQuery = now

    val screenOn = (getSystemService(Context.POWER_SERVICE) as PowerManager).isInteractive
    val locked = (getSystemService(Context.KEYGUARD_SERVICE) as KeyguardManager).isKeyguardLocked
    val pkg = currentPkg
    val watched = screenOn && !locked && pkg != null && cfg.packages.contains(pkg)

    if (watched) {
      usedMs += elapsed
      idleMs = 0L
    } else {
      idleMs += elapsed
      if (idleMs >= BREAK_MS) usedMs = 0L
    }

    if (watched && usedMs >= cfg.thresholdMinutes * 60_000L) {
      Notifier.postNudge(this, cfg, Notifier.appLabel(this, pkg!!))
      Log.i(TAG, "break nudge shown")
      usedMs = 0L // next nudge after another full period
    }
    // status for the Settings screen (no app names are kept)
    Prefs.writeStatus(this, now, usedMs, watched)
  }

  companion object {
    private const val TAG = "NoRotWatch"
    private const val TICK_MS = 15_000L
    private const val OVERLAP_MS = 5_000L
    private const val SEED_MS = 60 * 60_000L
    private const val BREAK_MS = 2 * 60_000L

    fun start(context: Context) {
      val i = Intent(context, WatchService::class.java)
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) context.startForegroundService(i) else context.startService(i)
    }

    fun stop(context: Context) {
      context.stopService(Intent(context, WatchService::class.java))
    }
  }
}
