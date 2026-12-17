package online.capitalai.vocabulary

import android.content.ClipboardManager
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.*
import org.json.JSONObject

@Composable
internal fun Trainer(initial: String, main: Boolean, start: () -> Unit, stop: () -> Unit, close: () -> Unit) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var device by remember { mutableStateOf(Session.device) }
    var candidate by remember { mutableStateOf("") }
    val repo = remember(device) { Deck(context.applicationContext,device) }
    var cards by remember(device) { mutableStateOf(emptyList<JSONObject>()) }
    var deck by remember(device) { mutableStateOf("Meine Karten") }
    var front by remember { mutableStateOf(initial.take(180)) }
    var back by remember { mutableStateOf("") }
    var input by remember { mutableStateOf(initial) }
    var answer by remember(device) { mutableStateOf<JSONObject?>(null) }
    var status by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var visible by remember { mutableStateOf(false) }
    fun runTask(work: () -> Unit) {
        if (busy) return
        busy = true
        scope.launch {
            try {
                withContext(Dispatchers.IO) { work() }
                cards = withContext(Dispatchers.IO) { repo.read() }
                visible = false
                status = "Aktualisiert"
            } catch (e: CancellationException) { throw e }
            catch (_: Exception) { status = "Bitte Karte, Verbindung und Freigabe prüfen." }
            finally { busy = false }
        }
    }
    LaunchedEffect(device) { runTask {} }
    val item = cards.firstOrNull { it.getString("deck") == deck && it.getLong("nextReviewAt") <= System.currentTimeMillis() }
    Column(Modifier.fillMaxWidth().safeDrawingPadding().verticalScroll(rememberScrollState()).padding(18.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text("VOCABULARY  /  " + if (repo.cloud) "Cloud" else "Lokal",color = MaterialTheme.colorScheme.primary)
        Text(if (busy) "Lädt …" else status)
        if (main) {
            Text("Anzeige über anderen Apps und Benachrichtigungen erlauben. Danach erneut starten.")
            Row {
                Button(onClick = start) { Text("Bubble starten") }
                TextButton(onClick = stop) { Text("Stoppen") }
            }
        } else TextButton(onClick = close) { Text("Schließen") }

        if (BuildConfig.ONLINE) {
            if (repo.cloud) {
                OutlinedTextField(input,{input=it.take(1200);answer=null},label={Text("Englischer Text")},enabled=!busy)
                TextButton(onClick={
                    val clip = context.getSystemService(ClipboardManager::class.java)?.primaryClip
                    if (clip != null && clip.itemCount > 0) input = clip.getItemAt(0).text?.take(1200)?.toString().orEmpty()
                    answer=null
                },enabled=!busy) { Text("Aus Zwischenablage einfügen") }
                Text("Keine vertraulichen Daten. KI kann irren. Kosten über deinen OpenAI-Schlüssel möglich.")
                Button(enabled=!busy && input.isNotBlank(),onClick={
                    busy=true
                    answer=null
                    scope.launch {
                        try {
                            answer=withContext(Dispatchers.IO) {
                                endpoint("interpret",JSONObject().put("text",input).put("consent",true),device)
                            }
                            status="KI-Ergebnis prüfen"
                        } catch (e: CancellationException) { throw e }
                        catch (_: Exception) { status="Keine Antwort. Freigabe, Schlüssel und Limit prüfen." }
                        finally { busy=false }
                    }
                }) { Text("An OpenAI senden und erklären") }
                answer?.let { result ->
                    val simple = result.getString("simple_de")
                    Text(simple)
                    val terms = result.getJSONArray("terms")
                    for (i in 0 until maxOf(1,terms.length())) {
                        val term = terms.optJSONObject(i)
                        val word = term?.getString("term") ?: result.getString("flashcard_front")
                        val explanation = term?.getString("explanation") ?: result.getString("flashcard_back")
                        Text(word,style=MaterialTheme.typography.titleMedium)
                        Text(explanation)
                        Button(onClick={ runTask { repo.add(word,explanation+"\n"+simple,deck) } },enabled=!busy) {
                            Text("+ In Fach 1 speichern")
                        }
                    }
                }
                OutlinedTextField(deck,{deck=it.take(60);visible=false},label={Text("Deck")},enabled=!busy)
                cards.map { it.getString("deck") }.distinct().forEach { name ->
                    TextButton(onClick={deck=name;visible=false},enabled=!busy) { Text(name) }
                }
                TextButton(onClick={Session.device="";device=""},enabled=!busy) { Text("Trennen") }
            } else {
                Text("Pro auf capital-ai.online/vocabulary/bubble aktivieren. Geräteschlüssel bleibt im Arbeitsspeicher.")
                OutlinedTextField(candidate,{candidate=it.take(67)},label={Text("Geräteschlüssel")},
                    keyboardOptions=KeyboardOptions(keyboardType=KeyboardType.Password),
                    visualTransformation=PasswordVisualTransformation())
                Button(enabled=!busy && candidate.matches(Regex("vc_[0-9a-f]{64}")),onClick={
                    Session.device=candidate; device=candidate; candidate=""
                }) { Text("Cloud laden") }
            }
        }
        HorizontalDivider()
        if (item != null) {
            Text("Fach "+item.getInt("box")+" / 5")
            Text(item.getString("front"),style=MaterialTheme.typography.headlineSmall)
            if (!visible) Button(onClick={visible=true}) { Text("Antwort zeigen") }
            else {
                Text(item.getString("back"))
                Row {
                    Button(enabled=!busy,onClick={ runTask { repo.review(item,false) } }) { Text("Nochmal") }
                    Button(enabled=!busy,onClick={ runTask { repo.review(item,true) } }) { Text("Gewusst") }
                }
            }
        } else Text("Keine Karte fällig")
        TextButton(onClick={runTask {}},enabled=!busy) { Text("Neu laden") }
        OutlinedTextField(front,{front=it.take(180)},label={Text("Begriff")},enabled=!busy)
        OutlinedTextField(back,{back=it.take(1600)},label={Text("Deutsch und Erklärung")},enabled=!busy)
        Button(enabled=!busy && front.isNotBlank() && back.isNotBlank() && deck.isNotBlank(),
            onClick={runTask {repo.add(front,back,deck)}}) { Text("In Fach 1 speichern") }
    }
}
