package expo.modules.norotusage

import android.app.AppOpsManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Process
import android.provider.Settings
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record

class WatchOptions : Record {
  @Field val packages: List<String> = emptyList()
  @Field val thresholdMinutes: Int = 15
  @Field val title: String = ""
  @Field val body: String = ""
  @Field val channelName: String = ""
  @Field val serviceTitle: String = ""
  @Field val serviceBody: String = ""
  @Field val serviceChannelName: String = ""
}

class BlockRuleRecord : Record {
  @Field val host: String = ""
  @Field val path: String = ""
  @Field val exact: Boolean = false
}

class MediaOptions : Record {
  @Field val packages: List<String> = emptyList()
  @Field val hosts: List<String> = emptyList()
}

private const val VPN_REQUEST = 7311

class NoRotUsageModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("NoRotUsage")

    /** Is "Usage access" switched on for this app in the system settings? */
    Function("hasUsageAccess") { hasUsageAccess() }

    /** Opens the system "Usage access" list (the user taps NoRot and switches it on). */
    Function("openUsageAccessSettings") {
      val ctx = context
      val withApp = Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS)
        .setData(Uri.parse("package:${ctx.packageName}"))
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      try {
        ctx.startActivity(withApp)
      } catch (e: Exception) {
        ctx.startActivity(Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      }
    }

    /** Apps that have a launcher icon, A-Z (for "apps to watch"). */
    AsyncFunction("getLaunchableApps") {
      val ctx = context
      val pm = ctx.packageManager
      val query = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
      val found = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
        pm.queryIntentActivities(query, PackageManager.ResolveInfoFlags.of(0))
      } else {
        @Suppress("DEPRECATION")
        pm.queryIntentActivities(query, 0)
      }
      found
        .map { it.activityInfo.packageName to it.loadLabel(pm).toString() }
        .filter { it.first != ctx.packageName }
        .distinctBy { it.first }
        .sortedBy { it.second.lowercase() }
        .map { mapOf("packageName" to it.first, "label" to it.second) }
    }

    /** Saves the settings and starts (or updates) the background check. */
    Function("startWatching") { o: WatchOptions ->
      val ctx = context
      Prefs.write(
        ctx,
        WatchConfig(
          enabled = true,
          packages = o.packages.toSet(),
          thresholdMinutes = o.thresholdMinutes.coerceIn(1, 600),
          title = o.title,
          body = o.body,
          channelName = o.channelName,
          serviceTitle = o.serviceTitle,
          serviceBody = o.serviceBody,
          serviceChannelName = o.serviceChannelName,
        ),
      )
      WatchService.start(ctx)
    }

    Function("stopWatching") {
      val ctx = context
      Prefs.setEnabled(ctx, false)
      WatchService.stop(ctx)
    }

    Function("isWatching") { Prefs.read(context).enabled }

    /** { running, usedSeconds, watchedNow } - running = the service checked in the last minute */
    Function("getWatchStatus") { Prefs.readStatus(context) }

    // ---------------- blocker (accessibility service) ----------------

    /** Is NoRot's accessibility service switched on in the system settings? */
    Function("isBlockerEnabled") { BlockerService.isEnabled(context) }

    /** Opens the system Accessibility list (the user opens NoRot and switches it on). */
    Function("openAccessibilitySettings") {
      val ctx = context
      val component = android.content.ComponentName(ctx, BlockerService::class.java).flattenToString()
      val intent = Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS)
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        // highlights our entry on many phones (ignored where unsupported)
        .putExtra(":settings:fragment_args_key", component)
        .putExtra(":settings:show_fragment_args", android.os.Bundle().apply { putString(":settings:fragment_args_key", component) })
      ctx.startActivity(intent)
    }

    /** Saves the block list. Rules: host ("instagram.com"), path ("" = whole site, "/reels/" = everything under it), exact. */
    Function("setBlockRules") { on: Boolean, rules: List<BlockRuleRecord> ->
      BlockPrefs.write(context, on, rules.map { BlockRule(it.host, it.path, it.exact) })
    }

    // ---------------- media filter (local VPN, only DNS look-ups of the chosen apps) ----------------

    /** true = NoRot is already allowed as a VPN. false = the system "Connection request" dialog was opened. */
    Function("prepareMediaFilter") {
      val ctx = context
      val intent = android.net.VpnService.prepare(ctx) ?: return@Function true
      val activity = appContext.currentActivity
      if (activity != null) activity.startActivityForResult(intent, VPN_REQUEST)
      else ctx.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      false
    }

    Function("isMediaFilterAllowed") { MediaFilterService.allowed(context) }

    /** Saves the apps + blocked server names and starts / restarts / stops the filter. */
    Function("setMediaFilter") { on: Boolean, o: MediaOptions ->
      val ctx = context
      val cfg = MediaConfig(on, o.packages, o.hosts.map { it.trim().lowercase() }.filter { it.isNotEmpty() })
      MediaPrefs.write(ctx, cfg)
      android.util.Log.i("NoRotMedia", "set on=$on apps=${cfg.packages.size} names=${cfg.hosts.size} allowed=${MediaFilterService.allowed(ctx)}")
      if (on && cfg.packages.isNotEmpty() && cfg.hosts.isNotEmpty() && MediaFilterService.allowed(ctx)) {
        MediaFilterService.start(ctx)
      } else {
        MediaFilterService.stop(ctx)
      }
    }

    /** { running, blocked } - blocked = how many picture/video look-ups were refused since the filter started */
    Function("getMediaFilterStatus") {
      mapOf("running" to MediaFilterService.running, "blocked" to MediaFilterService.blockedCount.get())
    }

    // ---------------- pronunciation ----------------

    /** { voice: installed | online | missing | none, volume: 0-100 } for the language being learned, e.g. "de-DE" */
    AsyncFunction("getAudioStatus") { languageTag: String, promise: Promise -> Speaker.status(context, languageTag, promise) }

    /** Reads the text aloud: { started, voice, volume } */
    AsyncFunction("speak") { text: String, languageTag: String, promise: Promise -> Speaker.speak(context, text, languageTag, promise) }

    // the app was swiped away; the process can live on (Blocker), so free the voice engine. The next word connects again.
    OnActivityDestroys { Speaker.release() }

    /** Shows the break notification right now so the user can see what it looks like. */
    Function("showTestNudge") { appName: String ->
      val ctx = context
      Notifier.postNudge(ctx, Prefs.read(ctx), appName)
    }
  }

  private fun hasUsageAccess(): Boolean {
    val ctx = context
    val ops = ctx.getSystemService(Context.APP_OPS_SERVICE) as AppOpsManager
    val mode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      ops.unsafeCheckOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), ctx.packageName)
    } else {
      @Suppress("DEPRECATION")
      ops.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), ctx.packageName)
    }
    return mode == AppOpsManager.MODE_ALLOWED
  }
}
