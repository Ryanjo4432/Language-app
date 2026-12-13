package expo.modules.norotusage

import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.ConnectivityManager
import android.net.VpnService
import android.os.Build
import android.os.ParcelFileDescriptor
import android.util.Log
import org.json.JSONArray
import java.io.FileInputStream
import java.io.FileOutputStream
import java.io.IOException
import java.net.DatagramPacket
import java.net.DatagramSocket
import java.net.Inet4Address
import java.net.InetAddress
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicInteger

/** What the media filter blocks: the apps it applies to and the server names they may not reach. */
data class MediaConfig(val on: Boolean, val packages: List<String>, val hosts: List<String>)

object MediaPrefs {
  private const val FILE = "norot_media"

  fun write(context: Context, cfg: MediaConfig) {
    context.getSharedPreferences(FILE, Context.MODE_PRIVATE).edit()
      .putBoolean("on", cfg.on)
      .putString("packages", JSONArray(cfg.packages).toString())
      .putString("hosts", JSONArray(cfg.hosts).toString())
      .apply()
  }

  fun read(context: Context): MediaConfig {
    val p = context.getSharedPreferences(FILE, Context.MODE_PRIVATE)
    fun list(key: String, lower: Boolean): List<String> = try {
      val a = JSONArray(p.getString(key, "[]") ?: "[]")
      (0 until a.length()).map { a.getString(it).trim().let { s -> if (lower) s.lowercase() else s } }.filter { it.isNotEmpty() }
    } catch (e: Exception) {
      emptyList()
    }
    return MediaConfig(p.getBoolean("on", false), list("packages", false), list("hosts", true))
  }
}

/**
 * "Hide pictures & videos": a VPN that lives only on the phone.
 *
 * Only the chosen apps use it, and only their DNS look-ups ("which address does i.ytimg.com have?") go
 * through it - all other traffic goes straight to the internet as usual. When an app asks for a picture
 * or video server on the list, the answer is "does not exist", so the picture / video never loads.
 * Everything else is passed on to the phone's normal DNS server. Nothing is saved or sent anywhere else.
 */
class MediaFilterService : VpnService() {
  companion object {
    private const val TAG = "NoRotMedia"
    private const val ACTION_STOP = "expo.modules.norotusage.MEDIA_STOP"
    private const val ADDRESS = "10.111.222.2"
    private const val DNS = "10.111.222.1"

    @Volatile var running = false
      private set
    val blockedCount = AtomicInteger(0)

    fun start(context: Context) {
      context.startService(Intent(context, MediaFilterService::class.java))
    }

    fun stop(context: Context) {
      if (!running) return
      context.startService(Intent(context, MediaFilterService::class.java).setAction(ACTION_STOP))
    }

    /** true when the user already allowed NoRot as a VPN (no system dialog needed) */
    fun allowed(context: Context): Boolean = prepare(context) == null
  }

  private var tun: ParcelFileDescriptor? = null
  private var reader: Thread? = null
  private var pool: ExecutorService? = null
  @Volatile private var hosts: List<String> = emptyList()
  @Volatile private var upstream: List<InetAddress> = emptyList()

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    if (intent?.action == ACTION_STOP) {
      shutdown()
      stopSelf()
      return START_NOT_STICKY
    }
    val cfg = MediaPrefs.read(this)
    if (!cfg.on || cfg.packages.isEmpty() || cfg.hosts.isEmpty() || !allowed(this)) {
      shutdown()
      stopSelf()
      return START_NOT_STICKY
    }
    try {
      restart(cfg)
    } catch (e: Exception) {
      Log.w(TAG, "could not start", e)
      shutdown()
      stopSelf()
      return START_NOT_STICKY
    }
    return START_STICKY
  }

  override fun onRevoke() {
    // another VPN was switched on, or the user stopped it in the system settings
    shutdown()
    stopSelf()
  }

  override fun onDestroy() {
    shutdown()
    super.onDestroy()
  }

  private fun restart(cfg: MediaConfig) {
    shutdown()
    hosts = cfg.hosts
    upstream = findUpstream()
    val b = Builder()
      .setSession("NoRot")
      .addAddress(ADDRESS, 32)
      .addDnsServer(DNS)
      .addRoute(DNS, 32) // only DNS look-ups go through NoRot
      .setBlocking(true)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) b.setMetered(false)
    var added = 0
    for (pkg in cfg.packages) {
      if (pkg == packageName) continue
      try {
        b.addAllowedApplication(pkg)
        added++
      } catch (e: PackageManager.NameNotFoundException) {
        // app not installed - skip it
      }
    }
    // with no allowed app Android would send EVERY app through the VPN, so do not start at all
    if (added == 0) {
      stopSelf()
      return
    }
    val fd = b.establish() ?: return // null = the user has not allowed the VPN
    tun = fd
    pool = Executors.newFixedThreadPool(4)
    running = true
    reader = Thread({ readLoop(fd) }, "NoRotMedia").also { it.start() }
    Log.i(TAG, "started for $added apps, ${hosts.size} blocked names")
  }

  private fun shutdown() {
    running = false
    try {
      tun?.close()
    } catch (e: IOException) {
      // already closed
    }
    tun = null
    reader?.interrupt()
    reader = null
    pool?.shutdownNow()
    pool = null
  }

  /** The DNS servers of the phone's normal network (Wi-Fi / mobile data), public ones as a fallback. */
  private fun findUpstream(): List<InetAddress> {
    val out = mutableListOf<InetAddress>()
    try {
      val cm = getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
      cm.getLinkProperties(cm.activeNetwork)?.dnsServers?.forEach {
        if (it is Inet4Address && it.hostAddress != DNS) out.add(it)
      }
    } catch (e: Exception) {
      // use the fallbacks
    }
    out.add(InetAddress.getByName("1.1.1.1"))
    out.add(InetAddress.getByName("8.8.8.8"))
    return out.distinct()
  }

  private fun isBlocked(name: String): Boolean = hosts.any { name == it || name.endsWith(".$it") }

  private fun readLoop(fd: ParcelFileDescriptor) {
    val input = FileInputStream(fd.fileDescriptor)
    val output = FileOutputStream(fd.fileDescriptor)
    val buf = ByteArray(32767)
    while (running) {
      val n = try {
        input.read(buf)
      } catch (e: IOException) {
        break
      }
      if (n <= 0) continue
      try {
        handle(buf.copyOf(n), output)
      } catch (e: Exception) {
        Log.w(TAG, "bad packet", e)
      }
    }
  }

  private fun handle(pkt: ByteArray, output: FileOutputStream) {
    if ((pkt[0].toInt() shr 4) != 4) return // IPv4 only
    val ihl = (pkt[0].toInt() and 0x0F) * 4
    if (pkt[9].toInt() != 17 || pkt.size < ihl + 8 + 12) return // UDP with room for a DNS header
    if (Packets.u16(pkt, ihl + 2) != 53) return
    val query = pkt.copyOfRange(ihl + 8, pkt.size)
    val name = Packets.questionName(query) ?: return
    if (isBlocked(name)) {
      blockedCount.incrementAndGet()
      write(output, Packets.udpReply(pkt, ihl, Packets.notFound(query) ?: return))
      return
    }
    pool?.execute { forward(pkt, ihl, query, output) }
  }

  private fun forward(pkt: ByteArray, ihl: Int, query: ByteArray, output: FileOutputStream) {
    for (server in upstream) {
      try {
        DatagramSocket().use { s ->
          protect(s) // this socket goes to the real network, not back into the VPN
          s.soTimeout = 4000
          s.send(DatagramPacket(query, query.size, server, 53))
          val r = ByteArray(4096)
          val p = DatagramPacket(r, r.size)
          s.receive(p)
          write(output, Packets.udpReply(pkt, ihl, r.copyOf(p.length)))
        }
        return
      } catch (e: Exception) {
        if (!running) return // try the next server
      }
    }
  }

  private fun write(output: FileOutputStream, data: ByteArray) {
    if (!running) return
    synchronized(output) {
      try {
        output.write(data)
      } catch (e: IOException) {
        // VPN was closed meanwhile
      }
    }
  }
}

/** Tiny helpers for IPv4 / UDP / DNS packets. */
object Packets {
  fun u16(b: ByteArray, i: Int) = ((b[i].toInt() and 0xFF) shl 8) or (b[i + 1].toInt() and 0xFF)

  private fun put16(b: ByteArray, i: Int, v: Int) {
    b[i] = (v shr 8).toByte()
    b[i + 1] = v.toByte()
  }

  /** Index right after the first question (name + type + class), or -1. */
  private fun questionEnd(d: ByteArray): Int {
    var i = 12
    while (i < d.size) {
      val len = d[i].toInt() and 0xFF
      if (len == 0) return if (i + 5 <= d.size) i + 5 else -1
      if (len and 0xC0 != 0) return -1
      i += 1 + len
    }
    return -1
  }

  /** "i.ytimg.com" from a DNS query, lower case; null if this is not a normal query. */
  fun questionName(d: ByteArray): String? {
    if (d.size < 12 || (d[2].toInt() and 0x80) != 0 || u16(d, 4) < 1) return null
    val sb = StringBuilder()
    var i = 12
    while (i < d.size) {
      val len = d[i].toInt() and 0xFF
      if (len == 0) return sb.toString().lowercase()
      if (len and 0xC0 != 0 || i + 1 + len > d.size) return null
      if (sb.isNotEmpty()) sb.append('.')
      sb.append(String(d, i + 1, len, Charsets.US_ASCII))
      i += 1 + len
    }
    return null
  }

  /** Answer "this name does not exist" (NXDOMAIN) to a query. */
  fun notFound(q: ByteArray): ByteArray? {
    val end = questionEnd(q)
    if (end < 0) return null
    val r = q.copyOf(end)
    r[2] = (0x80 or (q[2].toInt() and 0x01)).toByte() // response, keep "recursion desired"
    r[3] = 0x83.toByte() // recursion available, NXDOMAIN
    put16(r, 4, 1)
    put16(r, 6, 0)
    put16(r, 8, 0)
    put16(r, 10, 0)
    return r
  }

  /** Wraps a DNS answer into an IPv4/UDP packet going back to the app that asked. */
  fun udpReply(req: ByteArray, ihl: Int, payload: ByteArray): ByteArray {
    val total = 28 + payload.size
    val p = ByteArray(total)
    p[0] = 0x45
    put16(p, 2, total)
    put16(p, 6, 0x4000) // don't fragment
    p[8] = 64
    p[9] = 17
    System.arraycopy(req, 16, p, 12, 4) // from: the address the app asked
    System.arraycopy(req, 12, p, 16, 4) // to: the app
    var sum = 0
    for (i in 0 until 20 step 2) sum += u16(p, i)
    while (sum shr 16 != 0) sum = (sum and 0xFFFF) + (sum shr 16)
    put16(p, 10, sum.inv() and 0xFFFF)
    put16(p, 20, u16(req, ihl + 2)) // from port 53
    put16(p, 22, u16(req, ihl)) // to the app's port
    put16(p, 24, 8 + payload.size)
    // UDP checksum 0 = "not used" (allowed for IPv4)
    System.arraycopy(payload, 0, p, 28, payload.size)
    return p
  }
}
