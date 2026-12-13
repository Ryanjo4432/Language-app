package expo.modules.norotusage

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

/**
 * One entry of the block list.
 *  host  "instagram.com" (no "www."), also matches sub-domains
 *  path  ""        -> the whole site
 *        "/reels"  -> /reels and everything under it (/reels/abc ...)   (exact = false)
 *        "/watch?v=abc" -> only this page                                (exact = true)
 */
data class BlockRule(val host: String, val path: String, val exact: Boolean)

object BlockPrefs {
  const val FILE = "norot_block"

  fun write(context: Context, on: Boolean, rules: List<BlockRule>) {
    val arr = JSONArray()
    rules.forEach { arr.put(JSONObject().put("host", it.host).put("path", it.path).put("exact", it.exact)) }
    context.getSharedPreferences(FILE, Context.MODE_PRIVATE).edit()
      .putBoolean("on", on)
      .putString("rules", arr.toString())
      .apply()
  }

  fun read(context: Context): Pair<Boolean, List<BlockRule>> {
    val p = context.getSharedPreferences(FILE, Context.MODE_PRIVATE)
    val list = mutableListOf<BlockRule>()
    try {
      val arr = JSONArray(p.getString("rules", "[]") ?: "[]")
      for (i in 0 until arr.length()) {
        val o = arr.getJSONObject(i)
        val host = o.optString("host").lowercase().trim()
        if (host.isNotEmpty()) list.add(BlockRule(host, o.optString("path"), o.optBoolean("exact")))
      }
    } catch (e: Exception) {
      // broken value: treat as empty
    }
    return p.getBoolean("on", false) to list
  }
}

/** Same rules as mobile/src/lib/blocker.ts (keep both in step). */
object UrlMatch {
  private val scheme = Regex("^[a-zA-Z][a-zA-Z0-9+.-]*://")

  /** "https://www.instagram.com/reels/abc/?x=1" -> ("instagram.com", "/reels/abc/?x=1"); null if it is not an address. */
  fun split(raw: String): Pair<String, String>? {
    var s = raw.trim()
    if (s.isEmpty() || s.contains(' ')) return null
    s = s.replace(scheme, "")
    val cut = s.indexOfFirst { it == '/' || it == '?' || it == '#' }
    var host = (if (cut >= 0) s.substring(0, cut) else s).lowercase().substringAfter('@').substringBefore(':')
    var rest = (if (cut >= 0) s.substring(cut) else "").substringBefore('#')
    if (!host.contains('.') || host.startsWith('.') || host.endsWith('.')) return null
    for (p in listOf("www.", "m.", "mobile.")) {
      if (host.startsWith(p)) {
        host = host.removePrefix(p)
        break
      }
    }
    if (rest.startsWith("?")) rest = "/$rest"
    return host to rest
  }

  fun hostMatches(urlHost: String, ruleHost: String) = urlHost == ruleHost || urlHost.endsWith(".$ruleHost")

  private fun trimSlash(p: String) = p.trimEnd('/')

  fun matches(rule: BlockRule, host: String, rest: String): Boolean {
    if (!hostMatches(host, rule.host)) return false
    if (rule.path.isEmpty()) return true
    if (rule.exact) {
      val a = rest.split('?', limit = 2)
      val b = rule.path.split('?', limit = 2)
      return trimSlash(a[0]) == trimSlash(b[0]) && a.getOrElse(1) { "" } == b.getOrElse(1) { "" }
    }
    val path = trimSlash(rest.substringBefore('?')).lowercase()
    val prefix = trimSlash(rule.path.substringBefore('?')).lowercase()
    return path == prefix || path.startsWith("$prefix/")
  }

  fun firstMatch(rules: List<BlockRule>, text: String): BlockRule? {
    val (host, rest) = split(text) ?: return null
    return rules.firstOrNull { matches(it, host, rest) }
  }
}
