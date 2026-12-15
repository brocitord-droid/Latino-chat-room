# Juegos de mesa: integración con el monedero de la app

Cuatro juegos independientes. Cada carpeta funciona sola (abre su `index.html`):

| Carpeta | Juego | Premio por defecto |
|---|---|---|
| `parchis/` | Parchís, 4 jugadores, 2 dados | entrada × 3.5 |
| `domino/` | Dominó en parejas a 200 puntos | entrada × 1.9 |
| `uno/` | Uno, 4 jugadores | entrada × 3.5 |
| `ajedrez/` | Ajedrez contra la máquina | entrada × 1.9 (tablas: devuelve la entrada) |

Si el juego no detecta tu app, funciona en **modo DEMO** con 10 000 monedas de prueba, para que puedas probarlo en el navegador.

## 1. Abrir un juego

```
https://tudominio.com/juegos/parchis/index.html?wallet=app&balance=2500
```

Parámetros opcionales de la URL:

- `wallet=app`: fuerza el modo app (se activa solo si existe el puente).
- `balance=2500`: saldo inicial que se muestra mientras la app responde.
- `entradas=0,100,500,1000`: entradas que puede elegir el jugador (0 = gratis).
- `premio=3.5`: multiplicador del premio sobre la entrada.

## 2. Mensajes del juego a la app

Todos llegan como texto JSON por el puente (ver el punto 4). Todos llevan `game` (`parchis`, `domino`, `uno` o `ajedrez`).

| `type` | Cuándo | Campos |
|---|---|---|
| `wallet:get` | Al abrir el juego | (sin campos) |
| `wallet:debit` | Al elegir una entrada mayor que 0 | `id`, `amount`, `reason:"entrada"` |
| `wallet:credit` | Al ganar, o en tablas de ajedrez | `id`, `amount`, `reason:"premio"` o `"devolucion"` |
| `partida:inicio` | Empieza la partida | `entrada` |
| `partida:fin` | Termina la partida | `resultado` (`win`, `lose`, `draw`), `entrada`, `premio` |

## 3. Respuestas de la app al juego

Responde llamando a JavaScript dentro del WebView:

```js
WalletReply({"id":"<el id recibido>","ok":true,"balance":2400})   // cobro o pago aceptado
WalletReply({"id":"<el id recibido>","ok":false,"balance":2400}) // rechazado (sin saldo, error)
WalletReply({"balance":2500})                                     // respuesta a wallet:get
setBalance(3000)                                                  // en cualquier momento, p. ej. tras una recarga
```

Reglas:

- Si la app no responde en 15 segundos, el juego toma el cobro como rechazado.
- Si un pago falla, el juego lo reintenta 3 veces con el **mismo `id`**. Tu servidor debe ignorar un `id` que ya procesó, para no pagar dos veces.

## 4. Puente según la tecnología de tu app

### Android (Kotlin)

```kotlin
webView.settings.javaScriptEnabled = true
webView.settings.domStorageEnabled = true
webView.setBackgroundColor(Color.TRANSPARENT)
webView.addJavascriptInterface(object {
    @JavascriptInterface fun postMessage(json: String) {
        val m = JSONObject(json)
        when (m.getString("type")) {
            "wallet:get" -> reply("""{"balance":${miSaldo()}}""")
            "wallet:debit" -> servidor.cobrar(m.getString("id"), m.getInt("amount")) { ok, saldo ->
                reply("""{"id":"${m.getString("id")}","ok":$ok,"balance":$saldo}""") }
            "wallet:credit" -> servidor.pagar(m.getString("id"), m.getInt("amount")) { ok, saldo ->
                reply("""{"id":"${m.getString("id")}","ok":$ok,"balance":$saldo}""") }
        }
    }
    fun reply(js: String) = webView.post { webView.evaluateJavascript("WalletReply($js)", null) }
}, "Android")
webView.loadUrl("https://tudominio.com/juegos/parchis/index.html")
```

### Flutter (webview_flutter)

```dart
controller
  ..setJavaScriptMode(JavaScriptMode.unrestricted)
  ..setBackgroundColor(Colors.transparent)
  ..addJavaScriptChannel('AppBridge', onMessageReceived: (msg) async {
      final m = jsonDecode(msg.message);
      if (m['type'] == 'wallet:get') {
        controller.runJavaScript('WalletReply({"balance": ${await miSaldo()}})');
      } else if (m['type'] == 'wallet:debit' || m['type'] == 'wallet:credit') {
        final r = await servidor.mover(m['type'], m['id'], m['amount']); // {ok, balance}
        controller.runJavaScript('WalletReply(${jsonEncode({'id': m['id'], 'ok': r.ok, 'balance': r.balance})})');
      }
    })
  ..loadRequest(Uri.parse('https://tudominio.com/juegos/parchis/index.html'));
```

### React Native (react-native-webview)

```jsx
<WebView ref={ref} source={{ uri: 'https://tudominio.com/juegos/uno/index.html' }}
  style={{ backgroundColor: 'transparent' }}
  onMessage={async e => {
    const m = JSON.parse(e.nativeEvent.data);
    if (m.type === 'wallet:get') ref.current.injectJavaScript(`WalletReply({balance:${await miSaldo()}});true;`);
    if (m.type === 'wallet:debit' || m.type === 'wallet:credit') {
      const r = await servidor.mover(m.type, m.id, m.amount);
      ref.current.injectJavaScript(`WalletReply(${JSON.stringify({ id: m.id, ok: r.ok, balance: r.balance })});true;`);
    }
  }} />
```

### iOS (Swift, WKWebView)

Registra `userContentController.add(self, name: "app")`. En `didReceive message` lee `message.body` (llega como diccionario, no como texto) y responde con `webView.evaluateJavaScript("WalletReply({...})")`. Para el fondo transparente: `webView.isOpaque = false` y `webView.backgroundColor = .clear`.

## 5. Seguridad (importante)

- Los bots y las reglas corren en el teléfono. Un usuario experto podría manipular el juego para "ganar". El servidor nunca debe confiar ciegamente en el juego:
  - acepta solo entradas de tu lista;
  - el premio nunca puede superar `entrada × multiplicador`;
  - paga como máximo un premio por cada entrada cobrada (relaciona el `partida:inicio` con su `partida:fin`);
  - pon límites diarios de premios por usuario.
- En el Ajedrez, "Deshacer" se desactiva en las partidas con entrada.
- "UNO" es marca registrada de Mattel. Antes de publicar en las tiendas, cámbiale el nombre al juego.
