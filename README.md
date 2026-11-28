# TechGestor

Protótipo de app para técnico de informática autônomo: clientes, horas trabalhadas, estoque e cofre de senhas. HTML/CSS/JS puro + casca Android (WebView).

## Versão atual: 2.0.3

- **Baixar o APK:** [TechGestor-2.0.3.apk](https://github.com/lobatex-luc/techgestor/releases/download/v2.0.3/TechGestor-2.0.3.apk)
- **Release:** [v2.0.3](https://github.com/lobatex-luc/techgestor/releases/tag/v2.0.3)
- Android 7+ (`com.techgestor.app`, versionCode 5), dados salvos no próprio aparelho.

Novidades da 2.0.3:

- o envio do comprovante gera também o PDF e o anexa ao e-mail (texto no corpo + arquivo);
- a barra inferior ficou fixa e acompanha o teclado;
- o cabeçalho voltou ao formato das versões de teste, com o botão de tema e a engrenagem de Ajustes no lado direito.

## Estrutura

- `techgestor/` — protótipo web (abrir `index.html`);
- `apk/` — casca Android e `build-apk.sh`;
- `.github/workflows/build-apk.yml` — compila o APK e o anexa à release quando uma tag `v*` é enviada.
