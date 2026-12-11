package online.capitalai.vocabulary

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.net.URI
import java.util.UUID
import javax.net.ssl.HttpsURLConnection

internal fun endpoint(op: String, data: JSONObject, device: String): JSONObject {
    require(BuildConfig.ONLINE && device.matches(Regex("vc_[0-9a-f]{64}")))
    val c = URI.create("https://capital-ai.online/api/vocabulary/v1/$op").toURL().openConnection() as HttpsURLConnection
    try {
        c.instanceFollowRedirects = false
        c.useCaches = false
        c.connectTimeout = 5000
        c.readTimeout = 20000
        c.requestMethod = "POST"
        c.doOutput = true
        c.setRequestProperty("Content-Type","application/json")
        c.setRequestProperty("Authorization","Bearer $device")
        c.outputStream.use { it.write(data.toString().toByteArray()) }
        check(c.responseCode == 200)
        return JSONObject(c.inputStream.bufferedReader().use { it.readText() })
    } finally { c.disconnect() }
}

internal class Deck(context: Context, private val device: String) {
    private val prefs = context.getSharedPreferences("personal", Context.MODE_PRIVATE)
    val cloud = device.isNotEmpty()
    fun read(): List<JSONObject> {
        val cards = mutableListOf<JSONObject>()
        var cursor: String? = null
        do {
            val response = if (cloud) endpoint("list",JSONObject().put("after",cursor),device) else null
            val rows = response?.getJSONArray("cards") ?: JSONArray(prefs.getString("cards","[]"))
            for (i in 0 until rows.length()) cards.add(rows.getJSONObject(i))
            cursor = if (response == null || response.isNull("after")) null else response.getString("after")
        } while (cursor != null)
        return cards.sortedBy { it.getLong("nextReviewAt") }
    }

    @Synchronized fun add(front: String, back: String, deck: String) {
        require(front.isNotBlank() && front.length <= 180 && back.isNotBlank() && back.length <= 1600)
        val card = JSONObject().put("front",front.trim()).put("back",back.trim())
            .put("deck",if (cloud) deck.trim() else "Meine Karten")
        if (cloud) endpoint("add",card,device) else synchronized(Session) {
            val current = read()
            require(current.none { it.getString("front") == front.trim() })
            card.put("box",1).put("nextReviewAt",0).put("id",UUID.randomUUID().toString())
            check(prefs.edit().putString("cards",JSONArray(current + card).toString()).commit())
        }
    }
    fun review(item: JSONObject, correct: Boolean) {
        if (cloud) {
            endpoint("review",JSONObject().put("correct",correct).put("id",item.getString("id"))
                .put("rev",item.getInt("rev")),device)
        } else synchronized(Session) {
            val cards = read()
            val current = cards.single { it.getString("id") == item.getString("id") }
            val now = System.currentTimeMillis()
            require(current.getLong("nextReviewAt") <= now)
            val (box, next) = nextReview(current.getInt("box"),current.getLong("nextReviewAt"),correct,now)
            current.put("box",box).put("nextReviewAt",next)
            check(prefs.edit().putString("cards",JSONArray(cards).toString()).commit())
        }
    }
}
