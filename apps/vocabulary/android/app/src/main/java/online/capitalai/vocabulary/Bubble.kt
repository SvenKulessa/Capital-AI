package online.capitalai.vocabulary

import android.animation.ObjectAnimator
import android.app.*
import android.content.*
import android.content.pm.ServiceInfo
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.*
import android.provider.Settings
import android.view.*
import android.widget.TextView
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.material3.*

private const val PULSE = "online.capitalai.vocabulary.PULSE"
private const val STOP = "online.capitalai.vocabulary.STOP"
internal object Session {
    var device = ""
    var selected = ""
    var expires = 0L
    fun consume(): String {
        val text = if (SystemClock.elapsedRealtime() < expires) selected else ""
        selected = ""
        return text
    }
}

class CaptureActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
        setResult(RESULT_CANCELED)
    }
    override fun onResume() {
        super.onResume()
        val field = when (intent.action) {
            Intent.ACTION_PROCESS_TEXT -> Intent.EXTRA_PROCESS_TEXT
            Intent.ACTION_SEND -> Intent.EXTRA_TEXT
            else -> null
        }
        val text = runCatching {
            if (field == null || intent.type != "text/plain") "" else
                intent.getCharSequenceExtra(field)?.take(1200)?.toString()?.trim().orEmpty()
        }.getOrDefault("")
        if (text.isNotBlank()) {
            Session.selected = text
            Session.expires = SystemClock.elapsedRealtime() + 60000
            Handler(Looper.getMainLooper()).postDelayed({ if (SystemClock.elapsedRealtime() >= Session.expires) Session.selected = "" }, 61000)
            if (BubbleService.active && Settings.canDrawOverlays(this)) {
                startService(Intent(this, BubbleService::class.java).setAction(PULSE))
            } else startActivity(Intent(this, TrainerActivity::class.java))
        }
        finish()
    }
}

open class TrainerActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
        val main = this is MainActivity
        val initial = if (main) "" else Session.consume()
        setContent {
            MaterialTheme(colorScheme = darkColorScheme(primary = androidx.compose.ui.graphics.Color(0xFF67E8F9))) {
                Surface { Trainer(initial, main, ::startBubble, {
                    stopService(Intent(this, BubbleService::class.java))
                }, { finish() }) }
            }
        }
    }
    private fun startBubble() {
        if (!Settings.canDrawOverlays(this)) {
            startActivity(Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:$packageName")))
            return
        }
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS)
            != android.content.pm.PackageManager.PERMISSION_GRANTED) {
            requestPermissions(arrayOf(android.Manifest.permission.POST_NOTIFICATIONS), 7)
            return
        }
        startForegroundService(Intent(this, BubbleService::class.java))
    }
}
class MainActivity : TrainerActivity()

class BubbleService : Service() {
    companion object { var active = false; private set }
    private var bubble: TextView? = null
    private val manager by lazy { requireNotNull(getSystemService(WindowManager::class.java)) }
    override fun onBind(intent: Intent?): IBinder? = null
    override fun onStartCommand(intent: Intent?, flags: Int, id: Int): Int {
        if (intent?.action == STOP || !Settings.canDrawOverlays(this)) {
            stopSelf()
            return START_NOT_STICKY
        }
        if (bubble == null) {
            val channel = "learning"
            val notifications = requireNotNull(getSystemService(NotificationManager::class.java))
            notifications.createNotificationChannel(NotificationChannel(channel, "Lernblase", NotificationManager.IMPORTANCE_LOW))
            val stop = PendingIntent.getService(this, 1, Intent(this, javaClass).setAction(STOP), PendingIntent.FLAG_IMMUTABLE)
            val notice = Notification.Builder(this, channel).setSmallIcon(android.R.drawable.ic_menu_edit)
                .setContentTitle("Vocabulary ist am Bildschirmrand aktiv").setOngoing(true)
                .addAction(Notification.Action.Builder(null, "Beenden", stop).build()).build()
            if (Build.VERSION.SDK_INT >= 34) startForeground(1, notice, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
            else startForeground(1, notice)
            val size = (54 * resources.displayMetrics.density).toInt()
            val params = WindowManager.LayoutParams(size, size, WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL,
                PixelFormat.TRANSLUCENT).apply { gravity = Gravity.END or Gravity.CENTER_VERTICAL }
            val view = TextView(this).apply {
                text = "Aa"
                setTextColor(Color.rgb(249,191,33))
                textSize = 20f
                gravity = Gravity.CENTER
                contentDescription = "Karteikasten öffnen. Lang drücken zum Beenden."
                background = GradientDrawable().apply {
                    shape = GradientDrawable.OVAL
                    setColor(Color.rgb(13,29,45))
                    setStroke(4, Color.rgb(103,232,249))
                }
                setOnClickListener {
                    text = "Aa"
                    startActivity(Intent(this@BubbleService, TrainerActivity::class.java)
                        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK))
                }
                setOnLongClickListener { stopSelf(); true }
            }
            try {
                manager.addView(view, params)
                bubble = view
                active = true
            } catch (_: RuntimeException) { stopSelf() }
        }
        if (intent?.action == PULSE) bubble?.let {
            it.text = "EN"
            ObjectAnimator.ofFloat(it, "alpha", 1f, 0.6f, 1f).apply { duration = 700; repeatCount = 1; start() }
        }
        return START_NOT_STICKY
    }
    override fun onDestroy() {
        bubble?.let { runCatching { manager.removeView(it) } }
        bubble = null
        active = false
        Session.selected = ""
        stopForeground(STOP_FOREGROUND_REMOVE)
        super.onDestroy()
    }
}
