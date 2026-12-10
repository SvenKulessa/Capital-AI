# Wann ist ein Release wirklich live?
Universe 7 · Podcast-Manuskript · ca. 5 Minuten · fünf fiktive Fachstimmen aus der Fintech-Entwicklung. Regie: trockenes Konferenzgespräch, kurze Pausen vor den Gegenfragen. Keine dokumentierte Originalaufnahme.

## 1 · Der grüne Haken
**Mira, Produktleitung und Moderation** — Stellt euch vor, wir öffnen morgen den News Hub. Auf der Titelseite steht: „Das Sicherheitsupdate ist live.“ Der Code ist gemergt, alle 1.696 lokalen Tests bestanden. Wer von euch würde diese Zeile unterschreiben?

**Jo, Plattformbetrieb** — Ich würde „gemergt“ unterschreiben. Unser getestetes Image kann seine Herkunft ausweisen. Aber als wir die laufende Anwendung fragten, hat unser Cloud-Proxy schon den Tunnel mit 403 abgelehnt. Die Anwendung hat unsere Frage nie gehört. Das kleine Wort „live“ würde aus einer Beobachtung zwei machen.

**Ada, Security Engineering** — Ich würde sogar zwei Karten daraus machen. Karte eins nennt die geprüfte Bibliothek, die Version und den Scan. Karte zwei fragt nach der ausgelieferten Version. Sonst genügt beim nächsten Release ein altes Bildschirmfoto, um eine aktuelle Freigabe vorzutäuschen.

**Lea, Finanzredaktion** — Zwei Karten sind teuer, wenn ich nur eine Zeile Platz habe. Wie wäre es mit „Fix gemergt · Live-Version offen“? Das ist eine brauchbare Überschrift. Und wer wissen will, warum das offen ist, landet direkt beim Beleg.

**Sam, quantitative Forschung** — Einverstanden. Ich würde außerdem die Uhr daneben setzen. Selbst eine vor einer Woche korrekt gelesene Version beantwortet die Frage nach der heutigen Version nur sehr eingeschränkt.

## 2 · Der erste Widerspruch
**Mira** — Jetzt haben wir einen Slot im Sprint. Jo will einen funktionierenden Readback, Lea will eine öffentliche Demo. Wer bekommt den Slot?

**Lea** — Die Demo. Ein neuer Entwickler braucht einen Einstieg, an dem er etwas tun kann. Gib ihm eine Datenreihe, einen Befehl und ein Ergebnis, das er mit unserem vergleichen kann. Ein Dashboard mit acht grünen Lämpchen bringt ihm weniger.

**Jo** — Dann machen wir deinen Einstieg zum Test. Eine neue Person läuft das Beispiel auf einem frischen Checkout durch. Wir messen bis zum ersten korrekten Ergebnis und notieren den ersten Stolperstein. Den Live-Status blenden wir als eigenen Befund ein. So können wir die Demo liefern, während der Netzwerkzugang geklärt wird.

**Ada** — Unter einer Bedingung: Eine Wiederholung darf keinen zweiten Webhook-Effekt auslösen. Ich möchte sehen, wie das System zwischen „Aktion ausgeführt“ und „Antwort verloren“ unterscheidet. Das ist bei einer Pressemitteilung peinlich und bei einer Order teuer.

## 3 · Der verführerisch gute Backtest
**Sam** — Genau deshalb beginne ich Paper Trading mit einem schlechten Handelstag. Nehmen wir eine simulierte Strategie, die vor Kosten acht Basispunkte verdient. Bei je drei Basispunkten Gebühren und zwei Basispunkten Slippage pro Seite bleiben nach Kauf und Verkauf minus zwei. Die Demo muss diese Rechnung zeigen können.

**Lea** — Acht minus zehn versteht jeder. Aber woher weiß ich, dass du den schlechten Tag nicht sorgfältig ausgesucht hast?

**Sam** — Gar nicht, wenn ich nur die Grafik zeige. Deshalb lege ich das Zeitfenster vor dem Lauf fest, versiegele den Datensatz per Hash und halte die zeitliche Trennung zwischen Training und Auswertung fest. Eine zweite Person muss denselben Verlust reproduzieren können. Das Beispiel gerade ist eine Annahme für die Diskussion.

**Mira** — Und welche Rolle spielt der CAI-Token in diesem Versuch?

**Ada** — Zuerst eine Frage nach Rechten. Welche überprüfbare Funktion würde der Token erfüllen, wer darf sie auslösen, und wie widerrufen wir sie? Lässt sich derselbe Versuch mit einem gewöhnlichen signierten Beleg lösen, gehört dieses Ergebnis in den Forschungsbericht. Ein eigener Token braucht einen nachweisbaren Grund.

## 4 · Welche Nachricht verdient den Ticker?
**Jo** — Für den News-Ticker brauche ich drei Zeitpunkte: Quelle, Eingang und Anzeige. Sonst sieht eine nach einem Ausfall nachgelieferte Meldung genauso frisch aus wie eine neue. Für den NATS-Replay würde ich genau diesen Rückstau isoliert üben.

**Lea** — Ich ergänze einen vierten Punkt: Darf ich diesen Text in diesem Kanal zeigen? Ein interner Forschungszugang kann zum Nachrechnen reichen, während für Social Media nur eine selbst geschriebene Einordnung in Frage kommt.

**Ada** — Das gilt auch für PocketDefend. Ein Institut wäre eine organisatorische Entscheidung. Unser erster Forschungsgegenstand kann viel kleiner sein: Verliert ein ausdrücklich zugelassenes Testgerät beim Widerruf zuverlässig den Zugriff? Der Bericht kann die Prüfmethode offenlegen und die Gerätekennung privat halten.

**Mira** — Mein Vorschlag für Tag 80: Die Redaktion zeigt einen nachspielbaren Erfolg, einen nachspielbaren Fehlschlag und eine offene Frage. Jede Aussage bekommt Quelle, Zeitpunkt und Geltungsbereich. Welchen Nachweis würdet ihr für die erste Ausgabe wählen?

**Sam** — Den Verlust nach Kosten.
**Jo** — Den Readback der tatsächlich laufenden Version.
**Ada** — Den verweigerten zweiten Schreibzugriff.
**Lea** — Ich stelle die drei Vorschläge nebeneinander und bitte die Leser um ihren vierten. Welche Entscheidung würdet ihr aufgrund eures Belegs anders treffen?
