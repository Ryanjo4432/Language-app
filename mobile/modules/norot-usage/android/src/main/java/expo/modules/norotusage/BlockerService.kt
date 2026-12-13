package expo.modules.norotusage

import android.accessibilityservice.AccessibilityService
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.provider.Settings
import android.util.Log
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo

/**
 * Blocks the addresses and app sections on the user's block list.
 *
 * What it looks at (only in the apps listed in res/xml/norot_accessibility.xml):
 *  - browsers: the text of the address bar;
 *  - Instagram / YouTube: whether the Reels / Shorts player is on screen (by its view id);
 *  - apps of a whole blocked site (e.g. the TikTok app when tiktok.com is blocked): that the app was opened.
 * When something matches it goes back (or home), then opens NoRot's "blocked" screen.
 * Nothing it sees is stored or sent anywhere.
 */
class BlockerService : AccessibilityService() {
  private val main = Handler(Looper.getMainLooper())
  private var prefs: SharedPreferences? = null
  private var on = false
  private var rules: List<BlockRule> = emptyList()
  private var lastCheck = 0L
  private var quietUntil = 0L

  private val listener = SharedPreferences.OnSharedPreferenceChangeListener { _, _ -> reload() }

  override fun onServiceConnected() {
    super.onServiceConnected()
    prefs = getSharedPreferences(BlockPrefs.FILE, Context.MODE_PRIVATE).also { it.registerOnSharedPreferenceChangeListener(listener) }
    reload()
    Log.i(TAG, "blocker connected (${rules.size} rules, on=$on)")
  }

  override fun onDestroy() {
    prefs?.unregisterOnSharedPreferenceChangeListener(listener)
    main.removeCallbacksAndMessages(null)
    super.onDestroy()
  }

  override fun onInterrupt() {}

  private fun reload() {
    val (o, r) = BlockPrefs.read(this)
    on = o
    rules = r
  }

  override fun onAccessibilityEvent(event: AccessibilityEvent?) {
    if (event == null || !on || rules.isEmpty()) return
    val pkg = event.packageName?.toString() ?: return
    if (pkg == packageName) return
    val now = SystemClock.uptimeMillis()
    if (now < quietUntil) return
    val windowChanged = event.eventType == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED
    if (!windowChanged && now - lastCheck < THROTTLE_MS) return
    lastCheck = now
    try {
      check(pkg, windowChanged)
    } catch (e: Exception) {
      Log.w(TAG, "check failed", e)
    }
  }

  private fun check(pkg: String, windowChanged: Boolean) {
    // 1) the app of a site that is blocked completely
    if (windowChanged) {
      val hosts = APP_SITES[pkg]
      if (hosts != null) {
        val rule = rules.firstOrNull { r -> r.path.isEmpty() && hosts.any { UrlMatch.hostMatches(it, r.host) } }
        if (rule != null) {
          block(rule.host, home = true)
          return
        }
      }
    }
    val root = rootInActiveWindow ?: return

    // 2) a browser: read the address bar
    val urlIds = BROWSER_URL_IDS[pkg]
    if (urlIds != null) {
      for (id in urlIds) {
        for (node in root.findAccessibilityNodeInfosByViewId("$pkg:id/$id")) {
          if (node.isFocused) continue // the user is typing an address
          val text = node.text?.toString() ?: continue
          val hit = UrlMatch.firstMatch(rules, text)
          if (hit != null) {
            block(describe(hit), home = false)
            return
          }
        }
      }
      return
    }

    // 3) a section inside an app (YouTube Shorts, Instagram Reels)
    for (s in SECTIONS) {
      if (s.pkg != pkg) continue
      val wanted = rules.any { r -> UrlMatch.hostMatches(s.host, r.host) && !r.exact && r.path.lowercase().startsWith(s.pathPrefix) }
      if (!wanted) continue
      if (s.viewIds.any { id -> visible(root.findAccessibilityNodeInfosByViewId("$pkg:id/$id")) }) {
        block(s.label, home = false)
        return
      }
    }
  }

  private fun visible(nodes: List<AccessibilityNodeInfo>) = nodes.any { it.isVisibleToUser }

  private fun describe(r: BlockRule) = r.host + r.path

  private fun block(what: String, home: Boolean) {
    quietUntil = SystemClock.uptimeMillis() + QUIET_MS
    Log.i(TAG, "blocked")
    performGlobalAction(if (home) GLOBAL_ACTION_HOME else GLOBAL_ACTION_BACK)
    main.postDelayed({
      try {
        val intent = Intent(Intent.ACTION_VIEW, Uri.parse("norot://blocked?site=" + Uri.encode(what)))
          .setPackage(packageName)
          .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        startActivity(intent)
      } catch (e: Exception) {
        Log.w(TAG, "could not open the blocked screen", e)
      }
    }, 400)
  }

  private data class Section(val pkg: String, val host: String, val pathPrefix: String, val label: String, val viewIds: List<String>)

  companion object {
    private const val TAG = "NoRotBlock"
    private const val THROTTLE_MS = 350L
    private const val QUIET_MS = 2500L

    fun isEnabled(context: Context): Boolean {
      val list = Settings.Secure.getString(context.contentResolver, Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES) ?: return false
      val me = ComponentName(context, BlockerService::class.java)
      return list.split(':').any { ComponentName.unflattenFromString(it) == me }
    }

    /** Address-bar view ids of common browsers. */
    private val BROWSER_URL_IDS: Map<String, List<String>> = buildMap {
      val chromium = listOf("url_bar")
      listOf(
        "com.android.chrome", "com.chrome.beta", "com.chrome.dev", "com.chrome.canary", "com.brave.browser",
        "com.brave.browser_beta", "com.microsoft.emmx", "com.vivaldi.browser", "com.kiwibrowser.browser",
      ).forEach { put(it, chromium) }
      val firefox = listOf("mozac_browser_toolbar_url_view", "url_bar_title")
      listOf("org.mozilla.firefox", "org.mozilla.firefox_beta", "org.mozilla.fenix", "org.mozilla.focus").forEach { put(it, firefox) }
      put("com.sec.android.app.sbrowser", listOf("location_bar_edit_text"))
      put("com.opera.browser", listOf("url_field"))
      put("com.opera.mini.native", listOf("url_field"))
      put("com.duckduckgo.mobile.android", listOf("omnibarTextInput"))
    }

    /** Apps that belong to a site: blocking the whole site also blocks the app. */
    private val APP_SITES: Map<String, List<String>> = mapOf(
      "com.instagram.android" to listOf("instagram.com"),
      "com.google.android.youtube" to listOf("youtube.com", "youtu.be"),
      "com.zhiliaoapp.musically" to listOf("tiktok.com"),
      "com.ss.android.ugc.trill" to listOf("tiktok.com"),
      "com.zhiliaoapp.musically.go" to listOf("tiktok.com"),
      "com.facebook.katana" to listOf("facebook.com", "fb.com"),
      "com.facebook.lite" to listOf("facebook.com", "fb.com"),
      "com.twitter.android" to listOf("x.com", "twitter.com"),
      "com.reddit.frontpage" to listOf("reddit.com"),
      "com.snapchat.android" to listOf("snapchat.com"),
      "com.pinterest" to listOf("pinterest.com"),
      "com.instagram.barcelona" to listOf("threads.net", "threads.com"),
      "tv.twitch.android.app" to listOf("twitch.tv"),
      "com.netflix.mediaclient" to listOf("netflix.com"),
    )

    /** Feed players inside apps. The ids change now and then when the apps update; add new ones here. */
    private val SECTIONS = listOf(
      Section(
        "com.google.android.youtube", "youtube.com", "/shorts", "YouTube Shorts",
        listOf("reel_recycler", "reel_watch_player", "reel_player_page_container", "reel_watch_fragment_root"),
      ),
      Section(
        "com.instagram.android", "instagram.com", "/reel", "Instagram Reels",
        listOf("clips_viewer_view_pager", "clips_viewer_container", "clips_viewer_fragment_container"),
      ),
    )
  }
}
