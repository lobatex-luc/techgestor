# TechGestor

App para técnico de informática autônomo: clientes, horas trabalhadas, estoque e
cofre de senhas. HTML/CSS/JS puro (sem build, sem dependências) + casca Android
(WebView).

## Versão atual: 2.0.3

- **Baixar o APK:** [TechGestor-2.0.3.apk](https://github.com/lobatex-luc/techgestor/releases/download/v2.0.3/TechGestor-2.0.3.apk)
- **Release:** [v2.0.3](https://github.com/lobatex-luc/techgestor/releases/tag/v2.0.3)
- Android 7+ (`com.techgestor.app`, versionCode 5), dados salvos no próprio aparelho

A versão fica em [`VERSION`](VERSION): linha 1 é o nome, linha 2 o `versionCode`.
O script do APK e o workflow leem daí — não repita o número em outros arquivos.
No app, a versão exibida em Ajustes vem de `APP_VERSION` em `techgestor/app.js`.

## Rodar no navegador

Não há bundler: basta servir a pasta `techgestor/` (não abra por `file://`, o
`localStorage` e o `crypto.subtle` precisam de uma origem http).

```sh
cd techgestor
python -m http.server 8080
# abra http://127.0.0.1:8080
```

## Segurança do cofre

O PIN não é guardado. Dele é derivada uma chave (PBKDF2-SHA256, 150 mil
iterações, salt aleatório) usada para cifrar cada senha com AES-GCM. O
`localStorage` só guarda `salt`, o verificador e os blocos cifrados; as senhas em
claro existem apenas na memória, enquanto o cofre está desbloqueado.

- Sem o PIN, as senhas não podem ser lidas — nem por quem tem o arquivo de backup.
- Trocar o PIN recifra tudo com uma chave nova.
- A "biometria" foi removida: era só um botão que abria o cofre sem verificar nada.
- Se o WebView for antigo demais para `crypto.subtle`, o app avisa e cai no modo
  sem criptografia (PIN comparado direto) em vez de fingir que cifra.
- `allowBackup="false"` no manifest: os dados não vão para o backup do Google.
- Sem permissão de `INTERNET` e com CSP restringindo scripts a arquivos locais.

## Backup

Ajustes → Backup → **Exportar backup (.json)** gera um arquivo com tudo. No APK o
arquivo vai pelo compartilhamento do Android; no navegador é baixado. **Importar
backup** substitui os dados do aparelho. As senhas do cofre seguem cifradas no
arquivo: para lê-las depois é preciso o mesmo PIN.

## Compilar o APK

Requisitos: JDK 17 e Android SDK com `platforms;android-34` e `build-tools;34.0.0`.

```sh
export ANDROID_SDK_ROOT=/caminho/do/sdk
export JAVA_HOME=/caminho/do/jdk-17
bash apk/build-apk.sh        # gera TechGestor-<versão>.apk na raiz
```

### Assinatura (importante)

Para atualizar o app sem desinstalar, todos os APKs precisam da **mesma chave**.
Crie um keystore de release uma vez e guarde fora do repositório:

```sh
keytool -genkeypair -keystore apk/release.keystore -alias techgestor \
  -keyalg RSA -keysize 2048 -validity 10000
base64 -w0 apk/release.keystore    # conteúdo para o secret do GitHub
```

Cadastre em **Settings → Secrets and variables → Actions**:

| Secret | Conteúdo |
| --- | --- |
| `TECHGESTOR_KEYSTORE_B64` | keystore em base64 |
| `TECHGESTOR_KEYSTORE_PASSWORD` | senha do keystore |
| `TECHGESTOR_KEY_ALIAS` | alias (ex.: `techgestor`) |
| `TECHGESTOR_KEY_PASSWORD` | senha da chave (pode ser a mesma) |

Sem esses secrets o script avisa e assina com o keystore de debug — o APK gerado
então **não instala por cima** de uma versão de release.

O workflow `Build APK` roda com tag `v*` (ou manualmente), confere a sintaxe de
todos os scripts, compila e anexa o APK à release.

## Verificações rápidas

```sh
for f in techgestor/*.js; do node --check "$f"; done
```

O CI roda isso antes de compilar; não há suíte de testes automatizados.

## Onde fica cada coisa

| O que | Onde |
| --- | --- |
| Estado, cálculos, comprovante em texto | `techgestor/app.js` |
| Cofre cifrado (PBKDF2/AES-GCM) | `techgestor/app.cripto.js` |
| Telas do cofre | `techgestor/app.cofre.js` |
| Ações, navegação, backup | `techgestor/app.acoes.js` |
| Início e clientes | `techgestor/app.telas.js` |
| Estoque | `techgestor/app.estoque.js` |
| Comprovantes e ajustes | `techgestor/app.faturas.js` |
| PDF gerado à mão | `techgestor/app.pdf.js` |
| Compartilhamento e teclado | `techgestor/app.envio.js` |
| Estilos | `techgestor/*.css` |
| Casca Android | `apk/src/com/techgestor/app/MainActivity.java` |
| Manifest e build | `apk/AndroidManifest.xml`, `apk/build-apk.sh` |

## Dados e formato

Tudo em `localStorage` na chave `techgestor.v2`, com `normalize()` validando cada
registro na leitura. Horas guardam o `rate` da época e movimentações guardam
`itemName`/`salePrice`, então mudar preços não altera comprovantes antigos.
Comprovantes gerados são um retrato congelado do mês.

## Privacidade

Nada é enviado para servidor algum. O app não pede internet e não coleta nada;
o backup só sai do aparelho quando você escolhe exportar.
